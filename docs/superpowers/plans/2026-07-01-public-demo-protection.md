# CampusFlow Public Demo Protection Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Protect public AI generation with a server-only shared access code and a five-requests-per-IP hourly limit.

**Architecture:** Add a focused in-memory generation guard that verifies a hashed access-code comparison and tracks rolling windows by normalized client IP. Inject the guard into the existing HTTP app so route tests remain deterministic, expose configuration through environment variables, and add one password field whose value is sent only in a request header.

**Tech Stack:** Node.js HTTP server, `node:crypto`, vanilla browser JavaScript, Node test runner, Render environment variables.

---

### Task 1: Define server protection behavior with failing tests

**Files:**
- Create: `test/generationGuard.test.js`
- Modify: `test/generationRoute.test.js`
- Modify: `test/config.test.js`

- [ ] Test correct and incorrect access codes without exposing configured values.
- [ ] Test five allowed requests, sixth `429`, `Retry-After`, expiry recovery, and independent IP buckets.
- [ ] Test `ACCESS_CODE`, `RATE_LIMIT_MAX`, and `RATE_LIMIT_WINDOW_MS` parsing and validation.
- [ ] Run focused tests and verify they fail because the feature does not exist.

### Task 2: Implement the server guard and configuration

**Files:**
- Create: `src/security/generationGuard.js`
- Modify: `src/config.js`
- Modify: `src/app.js`
- Modify: `src/server.js`

- [ ] Implement constant-shape SHA-256 access-code comparison.
- [ ] Normalize the first forwarded address or socket address and cap key length.
- [ ] Track request timestamps per IP, remove expired timestamps lazily, and return retry seconds.
- [ ] Reject unauthorized and rate-limited requests before reading the body or calling AI.
- [ ] Inject the configured guard from `server.js` and keep a permissive default for isolated app tests.
- [ ] Run focused server tests and verify they pass.

### Task 3: Add the access-code UI with failing tests first

**Files:**
- Modify: `test/staticUi.test.js`
- Modify: `src/public/index.html`
- Modify: `src/public/styles.css`
- Modify: `src/public/app.js`

- [ ] Test a required password input with `autocomplete="current-password"`.
- [ ] Test that generation sends `x-campusflow-access-code` and never includes the code in the activity payload.
- [ ] Test that `401` focuses the access-code field and `429` uses the existing safe error state.
- [ ] Implement the minimal form markup, styling, request header, and response handling.
- [ ] Run focused UI tests and verify they pass.

### Task 4: Prepare deployment documentation and verify

**Files:**
- Modify: `.env.example`
- Modify: `README.md`

- [ ] Document Render build/start commands and required environment variables without real values.
- [ ] Document the in-memory single-instance limitation and API cost warning.
- [ ] Run `npm test` and require zero failures.
- [ ] Run secret-pattern and tracked-file checks to confirm `.env` and real credentials are absent.
- [ ] Run `git diff --check` and review only intended files.
