import { readFileSync } from "node:fs";

import { handleGeneration } from "./routes/generation.js";
import { handleExport } from "./routes/export.js";

function preloadAsset(relativePath, contentType) {
  try {
    return {
      content: readFileSync(new URL(relativePath, import.meta.url)),
      contentType,
    };
  } catch {
    return { content: null, contentType };
  }
}

const INDEX_ASSET = preloadAsset("./public/index.html", "text/html; charset=utf-8");
const STATIC_ASSETS = new Map([
  ["/", INDEX_ASSET],
  ["/index.html", INDEX_ASSET],
  ["/styles.css", preloadAsset("./public/styles.css", "text/css; charset=utf-8")],
  ["/app.js", preloadAsset("./public/app.js", "text/javascript; charset=utf-8")],
  ["/assets/campus-student.png", preloadAsset("./public/assets/campus-student.png", "image/png")],
]);

function unavailableWorkflow() {
  throw new Error("Generation workflow is not configured");
}

function unavailableExporter() {
  throw new Error("Word export is not configured");
}

const permissiveGenerationGuard = Object.freeze({
  check() {
    return { allowed: true };
  },
});

function finishGenerationFailure(response) {
  if (response.destroyed || response.writableEnded) {
    return;
  }

  if (response.headersSent) {
    response.destroy();
    return;
  }

  try {
    response.statusCode = 502;
    response.setHeader("content-type", "application/json; charset=utf-8");
    response.end(JSON.stringify({
      code: "GENERATION_FAILED",
      message: "AI生成或审核失败，请稍后重试。",
    }));
  } catch {
    response.destroy();
  }
}

function originFormPath(requestTarget) {
  if (
    typeof requestTarget !== "string"
    || !requestTarget.startsWith("/")
    || requestTarget.startsWith("//")
    || requestTarget.includes("#")
  ) {
    return "";
  }

  const queryStart = requestTarget.indexOf("?");
  const path = queryStart === -1 ? requestTarget : requestTarget.slice(0, queryStart);
  return path.includes("\\") ? "" : path;
}

function sendStatic(response, asset) {
  if (asset.content === null) {
    response.statusCode = 503;
    response.setHeader("content-type", "text/plain; charset=utf-8");
    response.end("Interface unavailable");
    return;
  }

  response.statusCode = 200;
  response.setHeader("content-type", asset.contentType);
  response.end(asset.content);
}

function sendGenerationGuardFailure(response, result) {
  response.statusCode = result.statusCode;
  response.setHeader("content-type", "application/json; charset=utf-8");
  if (result.statusCode === 429 && Number.isSafeInteger(result.retryAfter)) {
    response.setHeader("retry-after", String(result.retryAfter));
  }
  response.end(JSON.stringify({ code: result.code, message: result.message }));
}

export function createApp({
  runWorkflow = unavailableWorkflow,
  exportBundle = unavailableExporter,
  generationGuard = permissiveGenerationGuard,
} = {}) {
  return function handleRequest(request, response) {
    response.setHeader("content-type", "application/json; charset=utf-8");
    const pathname = originFormPath(request.url);

    if (request.method === "GET" && pathname === "/api/health") {
      response.statusCode = 200;
      response.end(JSON.stringify({ ok: true, service: "campusflow" }));
      return;
    }

    if (request.method === "GET" && STATIC_ASSETS.has(pathname)) {
      sendStatic(response, STATIC_ASSETS.get(pathname));
      return;
    }

    if (request.method === "POST" && pathname === "/api/generate") {
      const guardResult = generationGuard.check(request);
      if (!guardResult.allowed) {
        sendGenerationGuardFailure(response, guardResult);
        return;
      }
      void handleGeneration(request, response, runWorkflow).catch(() => {
        finishGenerationFailure(response);
      });
      return;
    }

    if (request.method === "POST" && pathname === "/api/export") {
      void handleExport(request, response, exportBundle).catch(() => {
        if (!response.writableEnded) {
          response.destroy();
        }
      });
      return;
    }

    response.statusCode = 404;
    response.end(JSON.stringify({ error: "Not found" }));
  };
}
