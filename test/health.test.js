import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";

import { createApp } from "../src/app.js";
import { startTestServer } from "./helpers/server.js";

test("GET /api/health returns the CampusFlow health status", async (t) => {
  const { server, baseUrl } = await startTestServer(createApp());
  t.after(async () => {
    server.close();
    await once(server, "close");
  });

  const response = await fetch(`${baseUrl}/api/health`);

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true, service: "campusflow" });
});

test("GET an unknown route returns a JSON 404", async (t) => {
  const { server, baseUrl } = await startTestServer(createApp());
  t.after(async () => {
    server.close();
    await once(server, "close");
  });

  const response = await fetch(`${baseUrl}/unknown`, {
    signal: AbortSignal.timeout(1000),
  });

  assert.equal(response.status, 404);
  assert.equal(response.headers.get("content-type"), "application/json; charset=utf-8");
  assert.deepEqual(await response.json(), { error: "Not found" });
});

test("POST /api/health returns a JSON 404", async (t) => {
  const { server, baseUrl } = await startTestServer(createApp());
  t.after(async () => {
    server.close();
    await once(server, "close");
  });

  const response = await fetch(`${baseUrl}/api/health`, {
    method: "POST",
    signal: AbortSignal.timeout(1000),
  });

  assert.equal(response.status, 404);
  assert.equal(response.headers.get("content-type"), "application/json; charset=utf-8");
  assert.deepEqual(await response.json(), { error: "Not found" });
});
