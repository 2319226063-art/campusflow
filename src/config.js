import { readFileSync } from "node:fs";

export function parseEnv(text) {
  const values = Object.create(null);

  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }

    const separator = trimmed.indexOf("=");
    if (separator < 0) {
      continue;
    }

    const key = trimmed.slice(0, separator).trim();
    if (!key) {
      continue;
    }

    let value = trimmed.slice(separator + 1).trim();
    if (
      value.length >= 2
      && ((value.startsWith('"') && value.endsWith('"'))
        || (value.startsWith("'") && value.endsWith("'")))
    ) {
      value = value.slice(1, -1);
    }
    values[key] = value;
  }

  return values;
}

function ownValue(values, key) {
  return Object.hasOwn(values, key) ? values[key] : undefined;
}

function positiveInteger(values, key, fallback) {
  const rawValue = ownValue(values, key);
  if (rawValue === undefined || rawValue === null || String(rawValue).trim() === "") {
    return fallback;
  }

  const valueText = String(rawValue).trim();
  if (!/^\d+$/.test(valueText)) {
    throw new Error(`Invalid ${key}: expected a positive integer`);
  }
  const value = Number(valueText);
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new Error(`Invalid ${key}: expected a positive integer`);
  }
  return value;
}

export function loadConfig(env = process.env, envFilePath = ".env") {
  let fileValues = Object.create(null);
  try {
    fileValues = parseEnv(readFileSync(envFilePath, "utf8"));
  } catch (error) {
    if (error?.code !== "ENOENT") {
      throw error;
    }
  }

  const values = Object.create(null);
  for (const [key, value] of Object.entries(fileValues)) {
    values[key] = value;
  }
  for (const [key, value] of Object.entries(env)) {
    if (value !== undefined) {
      values[key] = value;
    }
  }

  const rawApiKey = ownValue(values, "OPENAI_API_KEY");
  const apiKey = typeof rawApiKey === "string"
    ? rawApiKey.trim()
    : "";
  if (!apiKey) {
    throw new Error("Missing required OPENAI_API_KEY");
  }

  const rawAccessCode = ownValue(values, "ACCESS_CODE");
  const accessCode = typeof rawAccessCode === "string"
    ? rawAccessCode.trim()
    : "";
  if (!accessCode) {
    throw new Error("Missing required ACCESS_CODE");
  }

  const rawModel = ownValue(values, "OPENAI_MODEL");
  const configuredModel = typeof rawModel === "string"
    ? rawModel.trim()
    : "";
  const model = configuredModel || "gpt-5.4-mini";

  const rawPort = ownValue(values, "PORT");
  let port = 3000;
  if (!(rawPort === undefined || rawPort === null || String(rawPort).trim() === "")) {
    const portText = String(rawPort).trim();
    if (!/^\d+$/.test(portText)) {
      throw new Error("Invalid PORT: expected an integer from 1 to 65535");
    }
    port = Number(portText);
    if (!Number.isSafeInteger(port) || port < 1 || port > 65535) {
      throw new Error("Invalid PORT: expected an integer from 1 to 65535");
    }
  }

  const rateLimitMax = positiveInteger(values, "RATE_LIMIT_MAX", 5);
  const rateLimitWindowMs = positiveInteger(values, "RATE_LIMIT_WINDOW_MS", 3_600_000);

  return { apiKey, accessCode, model, port, rateLimitMax, rateLimitWindowMs };
}
