import { createServer } from "node:http";

import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { createOpenAIGateway } from "./services/openaiGateway.js";
import { runCampusFlow } from "./services/orchestrator.js";

const config = loadConfig();
const gateway = createOpenAIGateway(config);
const server = createServer(createApp({
  runWorkflow: (input) => runCampusFlow(input, gateway),
}));

server.listen(config.port, () => {
  console.log(`CampusFlow listening at http://localhost:${config.port}`);
});
