import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { connect } from "node:net";

import { createApp } from "../src/app.js";
import { ActivityValidationError } from "../src/domain/activity.js";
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

async function startProtectedApp(t, generationGuard, runWorkflow) {
  const { server, baseUrl } = await startTestServer(createApp({ generationGuard, runWorkflow }));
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

async function sendRawHttp(baseUrl, requestTarget) {
  const url = new URL(baseUrl);
  const socket = connect(Number(url.port), url.hostname);
  socket.setEncoding("utf8");
  socket.setTimeout(1000, () => socket.destroy(new Error("raw HTTP request timed out")));
  let responseText = "";
  socket.on("data", (chunk) => {
    responseText += chunk;
  });

  await once(socket, "connect");
  const ended = once(socket, "end");
  socket.write([
    `POST ${requestTarget} HTTP/1.1`,
    `Host: ${url.host}`,
    "Content-Type: application/json",
    "Content-Length: 2",
    "Connection: close",
    "",
    "{}",
  ].join("\r\n"));
  await ended;
  socket.destroy();
  return responseText;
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

test("generation guard rejects before reading input or calling the workflow", async (t) => {
  let workflowCalls = 0;
  const checks = [];
  const generationGuard = {
    check(request) {
      checks.push(request.headers["x-campusflow-access-code"]);
      return {
        allowed: false,
        statusCode: 401,
        code: "INVALID_ACCESS_CODE",
        message: "访问码不正确，请重新输入。",
      };
    },
  };
  const baseUrl = await startProtectedApp(t, generationGuard, () => {
    workflowCalls += 1;
    return { unexpected: true };
  });

  const response = await fetch(`${baseUrl}/api/generate`, {
    method: "POST",
    headers: { "x-campusflow-access-code": "wrong" },
    body: "not-json",
  });

  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), {
    code: "INVALID_ACCESS_CODE",
    message: "访问码不正确，请重新输入。",
  });
  assert.deepEqual(checks, ["wrong"]);
  assert.equal(workflowCalls, 0);
});

test("rate-limited generation returns Retry-After without calling the workflow", async (t) => {
  let workflowCalls = 0;
  const generationGuard = {
    check() {
      return {
        allowed: false,
        statusCode: 429,
        code: "RATE_LIMITED",
        message: "请求过于频繁，请稍后再试。",
        retryAfter: 120,
      };
    },
  };
  const baseUrl = await startProtectedApp(t, generationGuard, () => {
    workflowCalls += 1;
    return { unexpected: true };
  });

  const response = await fetch(`${baseUrl}/api/generate`, {
    method: "POST",
    body: "{}",
  });

  assert.equal(response.status, 429);
  assert.equal(response.headers.get("retry-after"), "120");
  assert.equal((await response.json()).code, "RATE_LIMITED");
  assert.equal(workflowCalls, 0);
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

test("malformed UTF-8 in a JSON-like byte body is rejected", async (t) => {
  let calls = 0;
  const baseUrl = await startApp(t, () => {
    calls += 1;
    return { unexpected: true };
  });
  const body = Buffer.concat([
    Buffer.from('{"title":"'),
    Buffer.from([0xc3, 0x28]),
    Buffer.from('"}'),
  ]);

  const response = await fetch(`${baseUrl}/api/generate`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
  });

  assert.equal(response.status, 400);
  assertJson(response);
  assert.equal((await response.json()).code, "INVALID_JSON");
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

test("unexpected failures inside error handling receive a terminal generic 502", async (t) => {
  const secret = "hostile-issue-secret";
  const validationError = new ActivityValidationError([]);
  Object.defineProperty(validationError, "issues", {
    get() {
      throw new Error(secret);
    },
  });
  const unhandled = [];
  const captureRejection = (error) => unhandled.push(error);
  process.on("unhandledRejection", captureRejection);
  t.after(() => process.removeListener("unhandledRejection", captureRejection));
  const baseUrl = await startApp(t, () => {
    throw validationError;
  });

  const response = await fetch(`${baseUrl}/api/generate`, {
    method: "POST",
    body: "{}",
    signal: AbortSignal.timeout(250),
  });
  const text = await response.text();

  assert.equal(response.status, 502);
  assertJson(response);
  assert.deepEqual(JSON.parse(text), {
    code: "GENERATION_FAILED",
    message: "AI生成或审核失败，请稍后重试。",
  });
  assert.equal(text.includes(secret), false);
  assert.deepEqual(unhandled, []);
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

test("non-literal request targets cannot normalize into the generation route", async (t) => {
  let calls = 0;
  const baseUrl = await startApp(t, () => {
    calls += 1;
    return { unexpected: true };
  });
  const requestTargets = [
    "//evil.example/api/generate",
    "/api\\generate",
    "http://evil.example/api/generate",
    "/api/%2e%2e/api/generate",
  ];

  for (const target of requestTargets) {
    const rawResponse = await sendRawHttp(baseUrl, target);
    const separator = rawResponse.indexOf("\r\n\r\n");
    const body = rawResponse.slice(separator + 4);

    assert.match(rawResponse, /^HTTP\/1\.1 404 /, target);
    assert.deepEqual(JSON.parse(body), { error: "Not found" }, target);
  }
  assert.equal(calls, 0);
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
