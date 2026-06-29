import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";

import { createApp } from "../src/app.js";
import { startTestServer } from "./helpers/server.js";

async function startApp(t, runWorkflow) {
  const { server, baseUrl } = await startTestServer(createApp({ runWorkflow }));
  t.after(async () => {
    server.close();
    await once(server, "close");
  });
  return baseUrl;
}

test("GET / and /index.html serve the UTF-8 CampusFlow interface", async (t) => {
  const baseUrl = await startApp(t);

  for (const path of ["/", "/index.html"]) {
    const response = await fetch(`${baseUrl}${path}`);
    const html = await response.text();

    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), "text/html; charset=utf-8");
    assert.match(html, /<html lang="zh-CN">/);
    assert.match(html, /青稿/);
    assert.match(html, /把一场活动，写成三份一致材料/);
  }
});

test("static CSS and JavaScript use exact UTF-8 MIME types", async (t) => {
  const baseUrl = await startApp(t);
  const assets = [
    ["/styles.css", "text/css; charset=utf-8", /--color-primary:\s*#0A6F62/i],
    ["/app.js", "text/javascript; charset=utf-8", /activityInputFromFormData/],
  ];

  for (const [path, contentType, contentPattern] of assets) {
    const response = await fetch(`${baseUrl}${path}`);
    const body = await response.text();

    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), contentType);
    assert.match(body, contentPattern);
  }
});

test("selected tabs do not add decorative elevation", async (t) => {
  const baseUrl = await startApp(t);
  const response = await fetch(`${baseUrl}/styles.css`);
  const css = await response.text();

  assert.doesNotMatch(
    css,
    /\.tabs\s+button\[aria-selected="true"\]\s*\{[^}]*\bbox-shadow\s*:/s,
  );
});

test("form controls do not transition border color", async (t) => {
  const baseUrl = await startApp(t);
  const response = await fetch(`${baseUrl}/styles.css`);
  const css = await response.text();

  assert.doesNotMatch(
    css,
    /input,\s*select,\s*textarea\s*\{[^}]*\btransition\s*:[^;}]*border-color/s,
  );
});

test("query variants serve the same exact static routes", async (t) => {
  const baseUrl = await startApp(t);

  for (const [path, contentType] of [
    ["/?preview=1", "text/html; charset=utf-8"],
    ["/index.html?preview=1", "text/html; charset=utf-8"],
    ["/styles.css?v=1", "text/css; charset=utf-8"],
    ["/app.js?v=1", "text/javascript; charset=utf-8"],
  ]) {
    const response = await fetch(`${baseUrl}${path}`);
    assert.equal(response.status, 200, path);
    assert.equal(response.headers.get("content-type"), contentType, path);
  }
});

test("HTML exposes landmarks, labels, and every canonical input control", async (t) => {
  const baseUrl = await startApp(t);
  const response = await fetch(baseUrl);
  const html = await response.text();

  assert.match(html, /<a[^>]+class="skip-link"[^>]+href="#main-content"/);
  assert.match(html, /<header\b/);
  assert.match(html, /<main[^>]+id="main-content"/);
  assert.match(html, /<form[^>]+id="activity-form"/);
  assert.match(html, /<section[^>]+aria-labelledby="result-title"/);
  assert.match(html, /<div[^>]+role="tablist"/);

  for (const id of [
    "title", "purpose", "organizer", "coorganizer", "audience",
    "date", "time", "location", "eventStatus", "agenda",
    "registration", "notes", "tone", "planLength", "noticeLength",
    "newsLength",
  ]) {
    assert.match(html, new RegExp(`id="${id}"`), id);
    assert.match(html, new RegExp(`<label[^>]+for="${id}"`), id);
  }

  for (const legend of ["01 活动事实", "02 时间地点", "03 材料补充", "04 输出要求"]) {
    assert.match(html, new RegExp(`<legend[^>]*>\\s*${legend}`), legend);
  }
});

test("unknown static-looking routes remain JSON 404s", async (t) => {
  const baseUrl = await startApp(t);

  for (const path of ["/favicon.ico", "/public/app.js", "/nested/styles.css", "/app.js/extra"]) {
    const response = await fetch(`${baseUrl}${path}`);
    assert.equal(response.status, 404, path);
    assert.equal(response.headers.get("content-type"), "application/json; charset=utf-8", path);
    assert.deepEqual(await response.json(), { error: "Not found" }, path);
  }
});

test("health and generation APIs remain available beside the interface", async (t) => {
  const calls = [];
  const result = { facts: {}, drafts: {}, review: {}, final: {} };
  const baseUrl = await startApp(t, async (input) => {
    calls.push(input);
    return result;
  });

  const healthResponse = await fetch(`${baseUrl}/api/health?source=ui`);
  const generationResponse = await fetch(`${baseUrl}/api/generate?source=ui`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "校园读书会" }),
  });

  assert.equal(healthResponse.status, 200);
  assert.deepEqual(await healthResponse.json(), { ok: true, service: "campusflow" });
  assert.equal(generationResponse.status, 200);
  assert.deepEqual(await generationResponse.json(), result);
  assert.deepEqual(calls, [{ title: "校园读书会" }]);
});
