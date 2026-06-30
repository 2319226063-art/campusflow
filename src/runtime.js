import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { createGenerationGuard } from "./security/generationGuard.js";
import { createOpenAIGateway } from "./services/openaiGateway.js";
import { runCampusFlow } from "./services/orchestrator.js";
import { exportBundleToWord } from "./services/wordExporter.js";

export function createConfiguredRuntime({
  env = process.env,
  envFilePath = ".env",
} = {}) {
  const config = loadConfig(env, envFilePath);
  const gateway = createOpenAIGateway(config);
  const generationGuard = createGenerationGuard({
    accessCode: config.accessCode,
    maxRequests: config.rateLimitMax,
    windowMs: config.rateLimitWindowMs,
  });
  const handler = createApp({
    runWorkflow: (input) => runCampusFlow(input, gateway),
    exportBundle: exportBundleToWord,
    generationGuard,
  });

  return { config, handler };
}
