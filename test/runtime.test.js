import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";

import { createConfiguredRuntime } from "../src/runtime.js";
import { startTestServer } from "./helpers/server.js";

test("configured runtime exposes the shared CampusFlow health handler", async (t) => {
  const runtime = createConfiguredRuntime({
    env: {
      OPENAI_API_KEY: "test-key",
      ACCESS_CODE: "test-access",
      OPENAI_MODEL: "gpt-5.4-mini",
    },
  });
  const { server, baseUrl } = await startTestServer(runtime.handler);
  t.after(async () => {
    server.close();
    await once(server, "close");
  });

  const response = await fetch(`${baseUrl}/api/health`);

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true, service: "campusflow" });
  assert.equal(runtime.config.model, "gpt-5.4-mini");
});
