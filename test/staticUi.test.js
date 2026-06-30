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
    assert.match(html, /CAMPUSFLOW/);
  }
});

test("approved editorial shell replaces the old process header and intro", async (t) => {
  const baseUrl = await startApp(t);
  const response = await fetch(baseUrl);
  const html = await response.text();

  assert.match(html, /class="notice-bar"/);
  assert.match(html, /id="start-work-button"/);
  assert.match(html, /class="brand-hero(?:\s[^"]*)?"/);
  assert.match(html, /id="hero-start-button"/);
  assert.match(html, /class="workspace-section"[^>]+id="workspace"/);
  assert.match(html, /class="workspace-title-main">青稿</);
  assert.match(html, /class="workspace-title-sub">CAMPUSFLOW</);
  assert.doesNotMatch(html, /process-rail--header/);
  assert.doesNotMatch(html, /把一场活动，写成三份一致材料/);
  assert.doesNotMatch(html, /黑白编辑感/);
});

test("header wordmark aligns Chinese and English on one bottom edge", async (t) => {
  const baseUrl = await startApp(t);
  const response = await fetch(`${baseUrl}/styles.css`);
  const css = await response.text();

  assert.match(css, /\.brand\s*\{[^}]*align-items:\s*flex-end\s*;/s);
  assert.match(css, /\.brand strong,\s*\.brand small\s*\{[^}]*line-height:\s*1\s*;/s);
});

test("workspace wordmark uses one line box bottom without an English offset", async (t) => {
  const baseUrl = await startApp(t);
  const response = await fetch(`${baseUrl}/styles.css`);
  const css = await response.text();

  assert.match(
    css,
    /\.workspace-title-main,\s*\.workspace-title-sub\s*\{[^}]*line-height:\s*1\s*;/s,
  );
  assert.match(css, /\.workspace-title-sub\s*\{[^}]*padding-bottom:\s*0\s*;/s);
});

test("workspace canvas uses a restrained low-opacity diagonal line texture", async (t) => {
  const baseUrl = await startApp(t);
  const response = await fetch(`${baseUrl}/styles.css`);
  const css = await response.text();

  assert.match(
    css,
    /\.workspace-section\s*\{[^}]*background-color:\s*var\(--color-canvas\)\s*;/s,
  );
  assert.match(
    css,
    /\.workspace-section\s*\{[^}]*background-image:\s*repeating-linear-gradient\(/s,
  );
  assert.match(css, /\.workspace-section\s*\{[^}]*rgba\(11,\s*11,\s*11,\s*0\.035\)/s);
  assert.match(css, /\.workspace-section\s*\{[^}]*transparent\s*1px\s*22px/s);
});

test("approved score layout uses centered tabular numerals", async (t) => {
  const baseUrl = await startApp(t);
  const response = await fetch(`${baseUrl}/styles.css`);
  const css = await response.text();

  assert.match(css, /\.score-list\s*>\s*div\s*\{[^}]*text-align:\s*center\s*;/s);
  assert.match(css, /\.score-list\s+dd\s*\{[^}]*font-variant-numeric:\s*tabular-nums\s*;/s);
  assert.match(css, /\.workspace-title\s+h2\s*\{[^}]*align-items:\s*flex-end\s*;/s);
});

test("formal page contains no continuous decorative animation", async (t) => {
  const baseUrl = await startApp(t);
  const [htmlResponse, cssResponse] = await Promise.all([
    fetch(baseUrl),
    fetch(`${baseUrl}/styles.css`),
  ]);
  const html = await htmlResponse.text();
  const css = await cssResponse.text();

  assert.doesNotMatch(html, /orbit-stage|motion-control|暂停动画/);
  assert.doesNotMatch(css, /@keyframes\s+(orbitSpin|globeFloat)/);
});

test("hero exposes an accessible campus character and spotlight layers", async (t) => {
  const baseUrl = await startApp(t);
  const response = await fetch(baseUrl);
  const html = await response.text();

  assert.match(html, /class="campus-character"/);
  assert.match(html, /class="campus-character__image"/);
  assert.match(html, /class="hero-spotlight-layer"[^>]+aria-hidden="true"/);
  assert.match(html, /class="campus-character"[^>]+role="button"/);
  assert.match(html, /class="campus-character"[^>]+tabindex="0"/);
  assert.match(html, /class="campus-character"[^>]+aria-label="校园学生交互插画"/);
});

test("hero interaction supports pointer keyboard touch and motion preferences", async (t) => {
  const baseUrl = await startApp(t);
  const response = await fetch(`${baseUrl}/app.js`);
  const script = await response.text();

  for (const contract of [
    "initHeroInteraction",
    "pointermove",
    "pointerenter",
    "pointerleave",
    "keydown",
    "matchMedia",
    "--pointer-x",
    "data-spotlight-active",
  ]) {
    assert.match(script, new RegExp(contract), contract);
  }
});

test("hero styles provide spotlight cursor responsive and reduced-motion states", async (t) => {
  const baseUrl = await startApp(t);
  const response = await fetch(`${baseUrl}/styles.css`);
  const css = await response.text();

  assert.match(css, /\.brand-hero--interactive/);
  assert.match(css, /\.hero-cursor/);
  assert.match(css, /clip-path:\s*circle\(/);
  assert.match(css, /@media\s*\(hover:\s*none\)/);
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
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

test("campus character image is served as a PNG asset", async (t) => {
  const baseUrl = await startApp(t);
  const response = await fetch(`${baseUrl}/assets/campus-student.png`);
  const body = await response.arrayBuffer();

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "image/png");
  assert.ok(body.byteLength > 1000);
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

test("served CSS uses the darker faint-text token", async (t) => {
  const baseUrl = await startApp(t);
  const response = await fetch(`${baseUrl}/styles.css`);
  const css = await response.text();

  assert.match(css, /--color-faint:\s*#62706B\s*;/i);
});

test("semantic green tokens are not used as text colors", async (t) => {
  const baseUrl = await startApp(t);
  const response = await fetch(`${baseUrl}/styles.css`);
  const css = await response.text();

  assert.doesNotMatch(
    css,
    /(?:^|\n)\s*color:\s*var\(--color-(?:primary|primary-strong|success)\)\s*;/,
  );
});

test("process rail status circles use black instead of green", async (t) => {
  const baseUrl = await startApp(t);
  const response = await fetch(`${baseUrl}/styles.css`);
  const css = await response.text();

  assert.match(
    css,
    /\.process-rail li\[data-state="current"\] span\s*\{[^}]*border-color:\s*var\(--color-ink\)\s*;[^}]*background:\s*var\(--color-ink\)\s*;/s,
  );
  assert.match(
    css,
    /\.process-rail li\[data-state="complete"\] span\s*\{[^}]*border-color:\s*var\(--color-ink\)\s*;[^}]*background:\s*var\(--color-ink\)\s*;/s,
  );
});

test("focus indicators use the solid focus token", async (t) => {
  const baseUrl = await startApp(t);
  const response = await fetch(`${baseUrl}/styles.css`);
  const css = await response.text();

  assert.match(
    css,
    /:focus-visible\s*\{[^}]*outline:\s*3px solid var\(--color-focus\)\s*;/s,
  );
  assert.doesNotMatch(css, /:focus-visible\s*\{[^}]*color-mix\(/s);
});

test("secondary model strings wrap without overflowing", async (t) => {
  const baseUrl = await startApp(t);
  const response = await fetch(`${baseUrl}/styles.css`);
  const css = await response.text();

  assert.match(
    css,
    /\.pending-panel li,\s*\.issue-meta,\s*\.issue-message,\s*\.issue-correction\s*\{[^}]*overflow-wrap:\s*anywhere\s*;/s,
  );
});

test("small-phone privacy reassurance stays on one line", async (t) => {
  const baseUrl = await startApp(t);
  const response = await fetch(`${baseUrl}/styles.css`);
  const css = await response.text();

  assert.match(
    css,
    /@media \(max-width: 390px\)[\s\S]*?\.privacy-note\s*\{[^}]*max-width:\s*none\s*;[^}]*white-space:\s*nowrap\s*;/,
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

test("generation form collects a protected access code outside the activity payload", async (t) => {
  const baseUrl = await startApp(t);
  const [htmlResponse, scriptResponse] = await Promise.all([
    fetch(baseUrl),
    fetch(`${baseUrl}/app.js`),
  ]);
  const html = await htmlResponse.text();
  const script = await scriptResponse.text();

  assert.match(
    html,
    /<input[^>]+id="accessCode"[^>]+type="password"[^>]+required[^>]+autocomplete="current-password"/,
  );
  assert.match(html, /<label[^>]+for="accessCode"/);
  assert.match(script, /"x-campusflow-access-code":\s*accessCode\.value/);
  assert.doesNotMatch(script, /accessCode:\s*formValue\(/);
});

test("access-code and rate-limit failures use safe focused feedback", async (t) => {
  const baseUrl = await startApp(t);
  const response = await fetch(`${baseUrl}/app.js`);
  const script = await response.text();

  assert.match(script, /payload\?\.code === "INVALID_ACCESS_CODE"/);
  assert.match(script, /accessCode\.setAttribute\("aria-invalid", "true"\)/);
  assert.match(script, /accessCode\.focus\(\)/);
  assert.match(script, /payload\?\.code === "RATE_LIMITED"/);
});

test("successful results expose an enabled Word export action", async (t) => {
  const baseUrl = await startApp(t);
  const [htmlResponse, scriptResponse] = await Promise.all([
    fetch(baseUrl),
    fetch(`${baseUrl}/app.js`),
  ]);
  const html = await htmlResponse.text();
  const script = await scriptResponse.text();

  assert.match(html, /<button[^>]+id="export-button"[^>]*>导出 Word<\/button>/);
  assert.doesNotMatch(html, /id="export-button"[^>]+disabled/);
  assert.match(script, /fetch\("\/api\/export"/);
  assert.match(script, /CampusFlow-校园活动材料\.doc/);
});

test("enabled Word export is visually distinct from the copy action", async (t) => {
  const baseUrl = await startApp(t);
  const response = await fetch(`${baseUrl}/styles.css`);
  const css = await response.text();

  assert.match(
    css,
    /\.secondary-button\s*\{[^}]*background:\s*var\(--color-primary\)\s*;[^}]*color:\s*var\(--color-surface\)\s*;/s,
  );
  assert.match(css, /\.secondary-button:hover:not\(:disabled\)/);
});

test("live announcements sit outside the busy result sheet but inside main", async (t) => {
  const baseUrl = await startApp(t);
  const response = await fetch(baseUrl);
  const html = await response.text();
  const resultStart = html.indexOf('<section class="sheet result-sheet"');
  const resultClose = html.indexOf("</section>", resultStart);
  const announcer = html.indexOf('id="result-announcer"');
  const mainClose = html.indexOf("</main>");

  assert.ok(resultStart >= 0);
  assert.ok(resultClose > resultStart);
  assert.ok(announcer > resultClose);
  assert.ok(announcer < mainClose);
});

test("unnamed document containers use neutral div semantics", async (t) => {
  const baseUrl = await startApp(t);
  const response = await fetch(baseUrl);
  const html = await response.text();

  for (const id of ["document-plan", "document-notice", "document-news"]) {
    assert.match(html, new RegExp(`<div id="${id}"`), id);
    assert.doesNotMatch(html, new RegExp(`<article id="${id}"`), id);
  }
});

test("dynamic issue cards use neutral div semantics", async (t) => {
  const baseUrl = await startApp(t);
  const response = await fetch(`${baseUrl}/app.js`);
  const script = await response.text();

  assert.match(script, /const card = document\.createElement\("div"\)/);
  assert.doesNotMatch(script, /const card = document\.createElement\("article"\)/);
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
