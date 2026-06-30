import { createHash, timingSafeEqual } from "node:crypto";

const ACCESS_HEADER = "x-campusflow-access-code";
const FORWARDED_FOR_HEADER = "x-forwarded-for";

function digest(value) {
  return createHash("sha256").update(value, "utf8").digest();
}

function headerValue(headers, name) {
  const value = headers?.[name];
  return Array.isArray(value) ? value[0] : value;
}

function clientKey(request) {
  const forwarded = headerValue(request?.headers, FORWARDED_FOR_HEADER);
  const candidate = typeof forwarded === "string"
    ? forwarded.split(",", 1)[0].trim()
    : request?.socket?.remoteAddress;
  const normalized = typeof candidate === "string" ? candidate.trim().slice(0, 128) : "";
  return normalized || "unknown";
}

export function createGenerationGuard({
  accessCode,
  maxRequests = 5,
  windowMs = 3_600_000,
  now = Date.now,
}) {
  if (typeof accessCode !== "string" || accessCode.trim() === "") {
    throw new TypeError("accessCode must be a nonblank string");
  }
  if (!Number.isSafeInteger(maxRequests) || maxRequests < 1) {
    throw new TypeError("maxRequests must be a positive integer");
  }
  if (!Number.isSafeInteger(windowMs) || windowMs < 1) {
    throw new TypeError("windowMs must be a positive integer");
  }
  if (typeof now !== "function") {
    throw new TypeError("now must be a function");
  }

  const expectedDigest = digest(accessCode.trim());
  const requestsByClient = new Map();

  return {
    check(request) {
      const supplied = headerValue(request?.headers, ACCESS_HEADER);
      const suppliedDigest = digest(typeof supplied === "string" ? supplied : "");
      if (!timingSafeEqual(expectedDigest, suppliedDigest)) {
        return {
          allowed: false,
          statusCode: 401,
          code: "INVALID_ACCESS_CODE",
          message: "访问码不正确，请重新输入。",
        };
      }

      const currentTime = now();
      const cutoff = currentTime - windowMs;
      const key = clientKey(request);
      const recent = (requestsByClient.get(key) ?? []).filter((time) => time > cutoff);
      if (recent.length >= maxRequests) {
        requestsByClient.set(key, recent);
        return {
          allowed: false,
          statusCode: 429,
          code: "RATE_LIMITED",
          message: "请求过于频繁，请稍后再试。",
          retryAfter: Math.max(1, Math.ceil((recent[0] + windowMs - currentTime) / 1000)),
        };
      }

      recent.push(currentTime);
      requestsByClient.set(key, recent);
      return { allowed: true };
    },
  };
}
