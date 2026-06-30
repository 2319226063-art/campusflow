import test from "node:test";
import assert from "node:assert/strict";

import { createGenerationGuard } from "../src/security/generationGuard.js";

function request(accessCode, ip = "203.0.113.9") {
  return {
    headers: {
      "x-campusflow-access-code": accessCode,
      "x-forwarded-for": `${ip}, 10.0.0.1`,
    },
    socket: { remoteAddress: "127.0.0.1" },
  };
}

test("generation guard accepts only the configured access code", () => {
  const guard = createGenerationGuard({
    accessCode: "portfolio-guest",
    maxRequests: 5,
    windowMs: 3_600_000,
  });

  assert.deepEqual(guard.check(request("portfolio-guest")), { allowed: true });
  const denied = guard.check(request("wrong-code"));
  assert.equal(denied.allowed, false);
  assert.equal(denied.statusCode, 401);
  assert.equal(denied.code, "INVALID_ACCESS_CODE");
  assert.doesNotMatch(JSON.stringify(denied), /portfolio-guest|wrong-code/);
});

test("generation guard limits each IP to five requests in a rolling hour", () => {
  let currentTime = 10_000;
  const guard = createGenerationGuard({
    accessCode: "portfolio-guest",
    maxRequests: 5,
    windowMs: 3_600_000,
    now: () => currentTime,
  });

  for (let index = 0; index < 5; index += 1) {
    assert.deepEqual(guard.check(request("portfolio-guest")), { allowed: true });
  }

  const limited = guard.check(request("portfolio-guest"));
  assert.equal(limited.allowed, false);
  assert.equal(limited.statusCode, 429);
  assert.equal(limited.code, "RATE_LIMITED");
  assert.equal(limited.retryAfter, 3600);

  assert.deepEqual(
    guard.check(request("portfolio-guest", "203.0.113.10")),
    { allowed: true },
  );

  currentTime += 3_600_001;
  assert.deepEqual(guard.check(request("portfolio-guest")), { allowed: true });
});

test("invalid access codes never consume the IP allowance", () => {
  const guard = createGenerationGuard({
    accessCode: "portfolio-guest",
    maxRequests: 1,
    windowMs: 3_600_000,
  });

  assert.equal(guard.check(request("wrong")).statusCode, 401);
  assert.deepEqual(guard.check(request("portfolio-guest")), { allowed: true });
});
