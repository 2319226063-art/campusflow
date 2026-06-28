export function createApp() {
  return async function handleRequest(request, response) {
    response.setHeader("content-type", "application/json; charset=utf-8");

    if (request.method === "GET" && request.url === "/api/health") {
      response.statusCode = 200;
      response.end(JSON.stringify({ ok: true, service: "campusflow" }));
      return;
    }

    response.statusCode = 404;
    response.end(JSON.stringify({ error: "not_found" }));
  };
}
