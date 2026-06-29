import { mkdir, writeFile } from "node:fs/promises";

import { evaluationCases } from "./cases.js";
import { calculateFactConsistency } from "./metrics.js";

const configuredBaseUrl = process.env.CAMPUSFLOW_BASE_URL || "http://127.0.0.1:3000";
const baseUrl = new URL(configuredBaseUrl);
const results = [];

for (const item of evaluationCases) {
  const startedAt = Date.now();
  try {
    const response = await fetch(new URL("/api/generate", baseUrl), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(item.input),
    });
    let payload = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
    if (!response.ok || !payload?.facts || !payload?.final || !payload?.review) {
      throw new Error(`HTTP ${response.status}`);
    }

    results.push({
      id: item.id,
      durationMs: Date.now() - startedAt,
      outcome: "completed",
      reviewStatus: payload.review.status,
      factConsistency: calculateFactConsistency(payload.facts, payload.final),
      issues: payload.review.issues,
      output: payload.final,
    });
  } catch (error) {
    results.push({
      id: item.id,
      durationMs: Date.now() - startedAt,
      outcome: "error",
      reviewStatus: null,
      factConsistency: null,
      issues: [],
      error: error instanceof Error ? error.message : "Unknown evaluation error",
    });
  }
}

const completed = results.filter((item) => item.outcome === "completed");
const summary = {
  total: results.length,
  completed: completed.length,
  failed: results.length - completed.length,
  averageFactConsistency: completed.length === 0
    ? null
    : Math.round(completed.reduce((sum, item) => sum + item.factConsistency, 0) / completed.length),
};

const resultsDirectory = new URL("./results/", import.meta.url);
await mkdir(resultsDirectory, { recursive: true });
const timestamp = new Date().toISOString().replaceAll(":", "-");
const outputFile = new URL(`${timestamp}.json`, resultsDirectory);
await writeFile(outputFile, JSON.stringify({ summary, results }, null, 2), "utf8");

console.log(JSON.stringify(summary, null, 2));
console.log(`评测结果：${outputFile.pathname}`);
