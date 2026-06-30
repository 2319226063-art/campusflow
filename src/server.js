import { createServer } from "node:http";

import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { createOpenAIGateway } from "./services/openaiGateway.js";
import { runCampusFlow } from "./services/orchestrator.js";
import { exportBundleToWord } from "./services/wordExporter.js";
import { createGenerationGuard } from "./security/generationGuard.js";

const config = loadConfig();
const gateway = createOpenAIGateway(config);
const generationGuard = createGenerationGuard({
  accessCode: config.accessCode,
  maxRequests: config.rateLimitMax,
  windowMs: config.rateLimitWindowMs,
});
const server = createServer(createApp({
  runWorkflow: (input) => runCampusFlow(input, gateway),
  exportBundle: exportBundleToWord,
  generationGuard,
}));

server.listen(config.port, () => {
  console.log(`CampusFlow listening at http://localhost:${config.port}`);
});
