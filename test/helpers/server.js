import { once } from "node:events";
import { createServer } from "node:http";

export async function startTestServer(handler) {
  const server = createServer(handler);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");

  const { port } = server.address();
  return { server, baseUrl: `http://127.0.0.1:${port}` };
}
