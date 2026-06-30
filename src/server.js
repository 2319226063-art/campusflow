import { createServer } from "node:http";

import { createConfiguredRuntime } from "./runtime.js";

const { config, handler } = createConfiguredRuntime();
const server = createServer(handler);

server.listen(config.port, () => {
  console.log(`CampusFlow listening at http://localhost:${config.port}`);
});
