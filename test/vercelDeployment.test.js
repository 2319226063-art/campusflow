import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("Vercel entry exports the configured CampusFlow handler", async () => {
  const previous = {
    OPENAI_API_KEY: process.env.OPENAI_API_KEY,
    ACCESS_CODE: process.env.ACCESS_CODE,
  };
  process.env.OPENAI_API_KEY = "test-key";
  process.env.ACCESS_CODE = "test-access";
  try {
    const module = await import(`../api/index.js?test=${Date.now()}`);
    assert.equal(typeof module.default, "function");
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("Vercel routes every request through the CampusFlow function", async () => {
  const config = JSON.parse(await readFile("vercel.json", "utf8"));

  assert.deepEqual(config.rewrites, [
    { source: "/(.*)", destination: "/api" },
  ]);
  assert.equal(config.functions["api/index.js"].maxDuration, 60);
  assert.equal(config.functions["api/index.js"].includeFiles, "src/public/**");
});
