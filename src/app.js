import { handleGeneration } from "./routes/generation.js";

function unavailableWorkflow() {
  throw new Error("Generation workflow is not configured");
}

export function createApp({ runWorkflow = unavailableWorkflow } = {}) {
  return function handleRequest(request, response) {
    response.setHeader("content-type", "application/json; charset=utf-8");
    let pathname;
    try {
      pathname = new URL(request.url, "http://localhost").pathname;
    } catch {
      pathname = "";
    }

    if (request.method === "GET" && pathname === "/api/health") {
      response.statusCode = 200;
      response.end(JSON.stringify({ ok: true, service: "campusflow" }));
      return;
    }

    if (request.method === "POST" && pathname === "/api/generate") {
      void handleGeneration(request, response, runWorkflow);
      return;
    }

    response.statusCode = 404;
    response.end(JSON.stringify({ error: "Not found" }));
  };
}
