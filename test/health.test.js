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
