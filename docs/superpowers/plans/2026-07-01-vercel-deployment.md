# CampusFlow Vercel Deployment Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deploy the existing CampusFlow UI and APIs on Vercel Hobby without changing the approved interface or the local `npm start` workflow.

**Architecture:** Extract the current production dependency wiring into one `createConfiguredRuntime` factory. The local server and a new Vercel function both consume that factory, so routing, access-code protection, rate limiting, OpenAI calls, Word export, and static assets keep one implementation. A root rewrite sends every deployed request to the function, while explicit Vercel configuration packages the preloaded static assets and caps execution time.

**Tech Stack:** Node.js ES modules, built-in `node:http`, Node test runner, Vercel Node.js Functions, OpenAI Responses API.

---

## File map

- Create `src/runtime.js`: build the configured CampusFlow request handler once for local and serverless use.
- Modify `src/server.js`: keep only local port listening and delegate dependency wiring to `src/runtime.js`.
- Create `api/index.js`: export the configured request handler as the Vercel function.
- Create `vercel.json`: route all requests to the function, include static assets, and set the function duration.
- Create `test/runtime.test.js`: prove configured runtime behavior without calling OpenAI.
- Create `test/vercelDeployment.test.js`: lock down the serverless entry and Vercel configuration contract.
- Modify `README.md`: replace the Render-first instructions with Vercel dashboard deployment steps.

### Task 1: Shared configured runtime

**Files:**
- Create: `test/runtime.test.js`
- Create: `src/runtime.js`
- Modify: `src/server.js`

- [ ] **Step 1: Write the failing runtime test**

```js
import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";

import { createConfiguredRuntime } from "../src/runtime.js";
import { startTestServer } from "./helpers/server.js";

test("configured runtime exposes the shared CampusFlow health handler", async (t) => {
  const runtime = createConfiguredRuntime({
    env: {
      OPENAI_API_KEY: "test-key",
      ACCESS_CODE: "test-access",
      OPENAI_MODEL: "gpt-5.4-mini",
    },
  });
  const { server, baseUrl } = await startTestServer(runtime.handler);
  t.after(async () => {
    server.close();
    await once(server, "close");
  });

  const response = await fetch(`${baseUrl}/api/health`);

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true, service: "campusflow" });
  assert.equal(runtime.config.model, "gpt-5.4-mini");
});
```

- [ ] **Step 2: Run the focused test and verify RED**

Run: `node --test test/runtime.test.js`

Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `src/runtime.js`.

- [ ] **Step 3: Implement the runtime factory**

Create `src/runtime.js`:

```js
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
```

Replace `src/server.js` with:

```js
import { createServer } from "node:http";

import { createConfiguredRuntime } from "./runtime.js";

const { config, handler } = createConfiguredRuntime();
const server = createServer(handler);

server.listen(config.port, () => {
  console.log(`CampusFlow listening at http://localhost:${config.port}`);
});
```

- [ ] **Step 4: Run the focused test and verify GREEN**

Run: `node --test test/runtime.test.js`

Expected: 1 test passes and no test fails.

- [ ] **Step 5: Run local-server regression tests**

Run: `node --test test/health.test.js test/config.test.js test/generationGuard.test.js`

Expected: all selected tests pass.

- [ ] **Step 6: Commit the shared runtime**

```powershell
git add src/runtime.js src/server.js test/runtime.test.js
git commit -m "refactor: share configured runtime"
```

### Task 2: Vercel function and routing configuration

**Files:**
- Create: `test/vercelDeployment.test.js`
- Create: `api/index.js`
- Create: `vercel.json`

- [ ] **Step 1: Write the failing Vercel deployment test**

```js
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("Vercel entry exports the configured CampusFlow handler", async () => {
  const previous = {
    OPENAI_API_KEY: process.env.OPENAI_API_KEY,
    ACCESS_CODE: process.env.ACCESS_CODE,
  };
  process.env.OPENAI_API_KEY = "test-key";
  process.env.ACCESS_CODE = "test-access";
  try {
    const module = await import(`../api/index.js?test=${Date.now()}`);
    assert.equal(typeof module.default, "function");
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("Vercel routes every request through the CampusFlow function", async () => {
  const config = JSON.parse(await readFile("vercel.json", "utf8"));

  assert.deepEqual(config.rewrites, [
    { source: "/(.*)", destination: "/api" },
  ]);
  assert.equal(config.functions["api/index.js"].maxDuration, 60);
  assert.equal(config.functions["api/index.js"].includeFiles, "src/public/**");
});
```

- [ ] **Step 2: Run the focused test and verify RED**

Run: `node --test test/vercelDeployment.test.js`

Expected: FAIL because `api/index.js` and `vercel.json` do not exist.

- [ ] **Step 3: Implement the Vercel entry and configuration**

Create `api/index.js`:

```js
import { createConfiguredRuntime } from "../src/runtime.js";

const { handler } = createConfiguredRuntime();

export default handler;
```

Create `vercel.json`:

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "version": 2,
  "rewrites": [
    { "source": "/(.*)", "destination": "/api" }
  ],
  "functions": {
    "api/index.js": {
      "includeFiles": "src/public/**",
      "maxDuration": 60
    }
  }
}
```

- [ ] **Step 4: Run the focused test and verify GREEN**

Run: `node --test test/vercelDeployment.test.js`

Expected: 2 tests pass and no test fails.

- [ ] **Step 5: Commit the Vercel adapter**

```powershell
git add api/index.js vercel.json test/vercelDeployment.test.js
git commit -m "feat: add Vercel deployment adapter"
```

### Task 3: Deployment documentation and full verification

**Files:**
- Modify: `README.md`

- [ ] **Step 1: Replace the Render deployment section**

Document these exact Vercel dashboard settings:

```markdown
## 公网部署（Vercel Hobby）

1. 使用 GitHub 登录 Vercel，导入 `2319226063-art/campusflow`。
2. Framework Preset 选择 `Other`，Root Directory 保持仓库根目录，不填写 Build Command。
3. 在 Project Settings → Environment Variables 添加：

   ```dotenv
   OPENAI_API_KEY=你的_OpenAI_API_Key
   ACCESS_CODE=你提供给体验者的访问码
   OPENAI_MODEL=gpt-5.4-mini
   RATE_LIMIT_MAX=5
   RATE_LIMIT_WINDOW_MS=3600000
   ```

4. 点击 Deploy。不要把真实值写入仓库、截图或聊天。

Vercel Hobby 仅用于本项目的个人、非商业求职展示。云函数可能有多个实例，因此内存限流只能降低误用风险，不能保证跨实例精确计数。AI 调用费用仍由 OpenAI API Key 所属账户承担。
```

- [ ] **Step 2: Run the complete automated suite**

Run: `npm test`

Expected: every test passes, including `runtime.test.js` and `vercelDeployment.test.js`.

- [ ] **Step 3: Check repository hygiene**

Run:

```powershell
git diff --check
git status --short
git ls-files .env
rg -n "sk-[A-Za-z0-9_-]{20,}|OPENAI_API_KEY\s*=\s*[^你]" --glob '!node_modules/**' --glob '!.git/**'
```

Expected: no whitespace errors; `.env` is not tracked; no real API key is found; only the already-known unrelated untracked files remain.

- [ ] **Step 4: Commit deployment documentation**

```powershell
git add README.md
git commit -m "docs: explain Vercel deployment"
```

- [ ] **Step 5: Push the implementation**

Run: `git push origin codex/campusflow:main`

Expected: GitHub reports the new commits on `main`. If the execution environment cannot reach GitHub, run the same command in the user's PowerShell.

- [ ] **Step 6: Perform the Vercel production smoke test**

After the user imports the repository and sets secrets, verify:

```text
GET  /api/health                 → 200 {"ok":true,"service":"campusflow"}
GET  /                           → 200 and the approved CampusFlow UI
POST /api/generate, wrong code   → 401 INVALID_ACCESS_CODE
POST /api/generate, valid input  → 200 reviewed material bundle
```

Expected: the production `vercel.app` URL serves the UI and all four paths behave as specified.
