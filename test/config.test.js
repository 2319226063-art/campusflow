import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { loadConfig, parseEnv } from "../src/config.js";

test("parseEnv handles comments, quotes, duplicates, and malformed lines", () => {
  const parsed = parseEnv(`
    # comment
    PLAIN = outer whitespace
    DOUBLE=" keep inner whitespace "
    SINGLE='single value'
    EQUALS=a=b=c
    DUPLICATE=first
    malformed
    =missing-key
    DUPLICATE=second
  `);

  assert.equal(Object.getPrototypeOf(parsed), null);
  assert.deepEqual({ ...parsed }, {
    PLAIN: "outer whitespace",
    DOUBLE: " keep inner whitespace ",
    SINGLE: "single value",
    EQUALS: "a=b=c",
    DUPLICATE: "second",
  });
});

test("parseEnv keeps __proto__ as inert own data", () => {
  const parsed = parseEnv("__proto__=literal-value\nOPENAI_API_KEY=own-key\n");

  assert.equal(Object.getPrototypeOf(parsed), null);
  assert.equal(Object.hasOwn(parsed, "__proto__"), true);
  assert.equal(parsed.__proto__, "literal-value");
  assert.equal(parsed.OPENAI_API_KEY, "own-key");
});

test("loadConfig lets process environment values override an env file", () => {
  const directory = mkdtempSync(join(tmpdir(), "campusflow-config-"));
  const path = join(directory, ".env");
  writeFileSync(
    path,
    "OPENAI_API_KEY=file-key\nOPENAI_MODEL=file-model\nPORT=4100\n",
    "utf8",
  );

  try {
    assert.deepEqual(
      loadConfig(
        {
          OPENAI_API_KEY: "  process-key  ",
          OPENAI_MODEL: "process-model",
          PORT: "4200",
        },
        path,
      ),
      { apiKey: "process-key", model: "process-model", port: 4200 },
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("loadConfig ignores a missing env file and supplies defaults", () => {
  const missing = join(tmpdir(), `campusflow-missing-${process.pid}-${Date.now()}`, ".env");

  assert.deepEqual(loadConfig({ OPENAI_API_KEY: "test-key" }, missing), {
    apiKey: "test-key",
    model: "gpt-5.4-mini",
    port: 3000,
  });
});

test("loadConfig requires a nonblank API key without exposing its value", () => {
  for (const env of [{}, { OPENAI_API_KEY: "   " }]) {
    assert.throws(
      () => loadConfig(env, join(tmpdir(), "definitely-missing-campusflow.env")),
      (error) => {
        assert.match(error.message, /OPENAI_API_KEY/);
        assert.doesNotMatch(error.message, /secret|sk-/i);
        return true;
      },
    );
  }
});

test("loadConfig uses only a nonblank model override", () => {
  const path = join(tmpdir(), "definitely-missing-campusflow.env");

  assert.equal(loadConfig({ OPENAI_API_KEY: "key", OPENAI_MODEL: "  custom-model " }, path).model, "custom-model");
  assert.equal(loadConfig({ OPENAI_API_KEY: "key", OPENAI_MODEL: "  " }, path).model, "gpt-5.4-mini");
});

test("loadConfig accepts exact in-range integer ports", () => {
  const path = join(tmpdir(), "definitely-missing-campusflow.env");

  for (const [value, expected] of [["1", 1], [" 8080 ", 8080], ["65535", 65535]]) {
    assert.equal(loadConfig({ OPENAI_API_KEY: "key", PORT: value }, path).port, expected);
  }
  assert.equal(loadConfig({ OPENAI_API_KEY: "key", PORT: " " }, path).port, 3000);
});

test("loadConfig rejects invalid ports without exposing the API key", () => {
  const secret = "sk-sample-secret";
  const path = join(tmpdir(), "definitely-missing-campusflow.env");

  for (const port of ["0", "65536", "3000.5", "3e3", "+3000", "not-a-port"]) {
    assert.throws(
      () => loadConfig({ OPENAI_API_KEY: secret, PORT: port }, path),
      (error) => {
        assert.match(error.message, /PORT/);
        assert.doesNotMatch(error.message, new RegExp(secret));
        return true;
      },
    );
  }
});

test("loadConfig ignores inherited and __proto__-derived configuration", () => {
  const path = join(tmpdir(), "definitely-missing-campusflow.env");
  const inherited = Object.create({
    OPENAI_API_KEY: "inherited-key",
    OPENAI_MODEL: "inherited-model",
    PORT: "4444",
  });
  assert.throws(() => loadConfig(inherited, path), /OPENAI_API_KEY/);

  const pollutedKey = JSON.parse(
    '{"__proto__":{"OPENAI_API_KEY":"polluted-key","PORT":"4444"}}',
  );
  assert.throws(() => loadConfig(pollutedKey, path), /OPENAI_API_KEY/);

  const pollutedPort = JSON.parse(
    '{"OPENAI_API_KEY":"own-key","__proto__":{"PORT":"4444"}}',
  );
  assert.deepEqual(loadConfig(pollutedPort, path), {
    apiKey: "own-key",
    model: "gpt-5.4-mini",
    port: 3000,
  });
});
