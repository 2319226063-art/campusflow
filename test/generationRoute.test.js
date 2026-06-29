import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";

import { createApp } from "../src/app.js";
import { runCampusFlow } from "../src/services/orchestrator.js";
import { startTestServer } from "./helpers/server.js";

async function startApp(t, runWorkflow) {
  const { server, baseUrl } = await startTestServer(createApp({ runWorkflow }));
  t.after(async () => {
    server.close();
    await once(server, "close");
  });
  return baseUrl;
}

function assertJson(response) {
  assert.equal(response.headers.get("content-type"), "application/json; charset=utf-8");
}

function jsonObjectWithByteLength(byteLength) {
  const prefix = '{"padding":"';
  const suffix = '"}';
  const body = `${prefix}${"x".repeat(byteLength - Buffer.byteLength(prefix + suffix))}${suffix}`;
  assert.equal(Buffer.byteLength(body), byteLength);
  return body;
}

test("POST /api/generate passes parsed JSON to the workflow exactly once", async (t) => {
  const calls = [];
  const result = { final: { notice: "已生成" } };
  const baseUrl = await startApp(t, async (input) => {
    calls.push(input);
    return result;
  });
  const input = { title: "校园读书会", lengths: { notice: 600 } };

  const response = await fetch(`${baseUrl}/api/generate`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });

  assert.equal(response.status, 200);
  assertJson(response);
  assert.deepEqual(await response.json(), result);
  assert.deepEqual(calls, [input]);
});

test("canonical activity validation errors return only safe issues", async (t) => {
  const secretInput = "不要回显-敏感活动值";
  const gatewayCalls = [];
  const gateway = {
    async generate(...args) {
      gatewayCalls.push(args);
      throw new Error("must not generate");
    },
    async review(...args) {
      gatewayCalls.push(args);
      throw new Error("must not review");
    },
  };
  const baseUrl = await startApp(t, (input) => runCampusFlow(input, gateway));

  const response = await fetch(`${baseUrl}/api/generate`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: secretInput }),
  });
  const text = await response.text();
  const payload = JSON.parse(text);

  assert.equal(response.status, 400);
  assertJson(response);
  assert.equal(payload.code, "INVALID_ACTIVITY_INPUT");
  assert.equal(payload.message, "请检查必填项和日期、字数格式。");
  assert.ok(payload.issues.length > 0);
  for (const issue of payload.issues) {
    assert.deepEqual(Object.keys(issue).sort(), ["message", "path"]);
    assert.equal(typeof issue.path, "string");
    assert.equal(typeof issue.message, "string");
  }
  assert.equal(text.includes(secretInput), false);
  assert.deepEqual(gatewayCalls, []);
});

test("malformed, empty, and non-object JSON never call the workflow", async (t) => {
  let calls = 0;
  const baseUrl = await startApp(t, () => {
    calls += 1;
    return { unexpected: true };
  });
  const invalidBodies = ["", "{", "null", "[]", '"text"', "42", "true"];

  for (const body of invalidBodies) {
    const response = await fetch(`${baseUrl}/api/generate`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
    });

    assert.equal(response.status, 400, `body: ${JSON.stringify(body)}`);
    assertJson(response);
    assert.equal((await response.json()).code, "INVALID_JSON");
  }
  assert.equal(calls, 0);
});

test("a valid 65536-byte JSON object is accepted", async (t) => {
  let calls = 0;
  const body = jsonObjectWithByteLength(65536);
  const baseUrl = await startApp(t, (input) => {
    calls += 1;
    return { paddingLength: input.padding.length };
  });

  const response = await fetch(`${baseUrl}/api/generate`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
  });

  assert.equal(response.status, 200);
  assertJson(response);
  assert.deepEqual(await response.json(), { paddingLength: JSON.parse(body).padding.length });
  assert.equal(calls, 1);
});

test("a 65537-byte JSON object is rejected before workflow execution", async (t) => {
  let calls = 0;
  const baseUrl = await startApp(t, () => {
    calls += 1;
    return { unexpected: true };
  });

  const response = await fetch(`${baseUrl}/api/generate`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: jsonObjectWithByteLength(65537),
  });

  assert.equal(response.status, 413);
  assertJson(response);
  assert.equal((await response.json()).code, "PAYLOAD_TOO_LARGE");
  assert.equal(calls, 0);
});

test("sync throws and async rejections return a generic 502 without secrets", async (t) => {
  const secret = "sk-live-sample-secret upstream-raw-body";

  await t.test("synchronous throw", async (t) => {
    const baseUrl = await startApp(t, () => {
      throw new Error(secret, { cause: { apiKey: secret } });
    });
    const response = await fetch(`${baseUrl}/api/generate`, {
      method: "POST",
      body: "{}",
    });
    const text = await response.text();

    assert.equal(response.status, 502);
    assertJson(response);
    assert.deepEqual(JSON.parse(text), {
      code: "GENERATION_FAILED",
      message: "AI生成或审核失败，请稍后重试。",
    });
    assert.equal(text.includes(secret), false);
  });

  await t.test("asynchronous rejection", async (t) => {
    const baseUrl = await startApp(t, async () => {
      throw Object.assign(new Error(secret), { rawBody: secret, apiKey: secret });
    });
    const response = await fetch(`${baseUrl}/api/generate`, {
      method: "POST",
      body: "{}",
    });
    const text = await response.text();

    assert.equal(response.status, 502);
    assertJson(response);
    assert.equal(text.includes(secret), false);
  });
});

test("query strings match the generation route", async (t) => {
  let calls = 0;
  const baseUrl = await startApp(t, (input) => {
    calls += 1;
    return { received: input.title };
  });

  const response = await fetch(`${baseUrl}/api/generate?source=form`, {
    method: "POST",
    body: JSON.stringify({ title: "活动" }),
  });

  assert.equal(response.status, 200);
  assertJson(response);
  assert.deepEqual(await response.json(), { received: "活动" });
  assert.equal(calls, 1);
});

test("wrong methods and paths remain JSON 404s without calling the workflow", async (t) => {
  let calls = 0;
  const baseUrl = await startApp(t, () => {
    calls += 1;
    return { unexpected: true };
  });

  for (const [path, init] of [
    ["/api/generate", undefined],
    ["/api/generate/other", { method: "POST", body: "{}" }],
    ["/other", { method: "POST", body: "{}" }],
  ]) {
    const response = await fetch(`${baseUrl}${path}`, init);
    assert.equal(response.status, 404);
    assertJson(response);
    assert.deepEqual(await response.json(), { error: "Not found" });
  }
  assert.equal(calls, 0);
});

test("the default workflow fails safely while health remains available", async (t) => {
  const { server, baseUrl } = await startTestServer(createApp());
  t.after(async () => {
    server.close();
    await once(server, "close");
  });

  const generationResponse = await fetch(`${baseUrl}/api/generate`, {
    method: "POST",
    body: "{}",
  });
  const healthResponse = await fetch(`${baseUrl}/api/health?check=ready`);

  assert.equal(generationResponse.status, 502);
  assertJson(generationResponse);
  assert.deepEqual(await generationResponse.json(), {
    code: "GENERATION_FAILED",
    message: "AI生成或审核失败，请稍后重试。",
  });
  assert.equal(healthResponse.status, 200);
  assertJson(healthResponse);
  assert.deepEqual(await healthResponse.json(), { ok: true, service: "campusflow" });
});
