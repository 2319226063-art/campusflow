import { handleGeneration } from "./routes/generation.js";

function unavailableWorkflow() {
  throw new Error("Generation workflow is not configured");
}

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

export function createApp({ runWorkflow = unavailableWorkflow } = {}) {
  return function handleRequest(request, response) {
    response.setHeader("content-type", "application/json; charset=utf-8");
    const pathname = originFormPath(request.url);

    if (request.method === "GET" && pathname === "/api/health") {
      response.statusCode = 200;
      response.end(JSON.stringify({ ok: true, service: "campusflow" }));
      return;
    }

    if (request.method === "POST" && pathname === "/api/generate") {
      void handleGeneration(request, response, runWorkflow).catch(() => {
        finishGenerationFailure(response);
      });
      return;
    }

    response.statusCode = 404;
    response.end(JSON.stringify({ error: "Not found" }));
  };
}
