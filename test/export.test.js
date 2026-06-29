import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";

import { createApp } from "../src/app.js";
import { exportBundleToWord } from "../src/services/wordExporter.js";
import { startTestServer } from "./helpers/server.js";

const bundle = {
  facts: {
    title: "校园旧物交换活动",
    organizer: "西南科技大学学生会",
    date: "2026-07-04",
    time: "14:00—17:00",
    location: "东八演播大厅外广场",
  },
  final: {
    plan: "策划案正文",
    notice: "活动通知正文",
    news: "新闻稿正文",
    pendingConfirmations: ["雨天备用场地"],
  },
  review: {
    status: "needs_revision",
    scores: { factConsistency: 98, completeness: 91, groundedness: 100 },
    issues: [{
      severity: "warning",
      document: "all",
      category: "missing",
      message: "联系人待确认",
      correction: "补充联系人后重新生成",
    }],
  },
};

async function startApp(t, exportBundle) {
  const { server, baseUrl } = await startTestServer(createApp({ exportBundle }));
  t.after(async () => {
    server.close();
    await once(server, "close");
  });
  return baseUrl;
}

test("Word-compatible HTML contains UTF-8 metadata and every reviewed section", () => {
  const document = exportBundleToWord(bundle).toString("utf8");

  assert.match(document, /<meta charset="utf-8">/);
  assert.match(document, /校园旧物交换活动/);
  assert.match(document, /活动策划案/);
  assert.match(document, /活动通知/);
  assert.match(document, /校园新闻稿/);
  assert.match(document, /审核摘要/);
  assert.match(document, /雨天备用场地/);
});

test("Word exporter escapes user and model supplied HTML", () => {
  const unsafe = structuredClone(bundle);
  unsafe.facts.title = "<script>alert(1)</script>";
  unsafe.final.plan = "A&B <b>not markup</b>";
  const document = exportBundleToWord(unsafe).toString("utf8");

  assert.doesNotMatch(document, /<script>/);
  assert.doesNotMatch(document, /<b>not markup<\/b>/);
  assert.match(document, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(document, /A&amp;B &lt;b&gt;not markup&lt;\/b&gt;/);
});

test("Word exporter rejects incomplete bundles instead of producing a corrupt document", () => {
  assert.throws(
    () => exportBundleToWord({ facts: { title: "只有标题" } }),
    /Invalid export bundle/,
  );
});

test("POST /api/export downloads one .doc from the injected exporter", async (t) => {
  const calls = [];
  const baseUrl = await startApp(t, (input) => {
    calls.push(input);
    return Buffer.from("word-document", "utf8");
  });

  const response = await fetch(`${baseUrl}/api/export`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(bundle),
  });

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "application/msword; charset=utf-8");
  assert.match(response.headers.get("content-disposition"), /filename="campusflow-materials\.doc"/);
  assert.equal(await response.text(), "word-document");
  assert.deepEqual(calls, [bundle]);
});

test("export route rejects invalid JSON without invoking the exporter", async (t) => {
  let calls = 0;
  const baseUrl = await startApp(t, () => {
    calls += 1;
    return Buffer.from("unexpected");
  });

  const response = await fetch(`${baseUrl}/api/export`, {
    method: "POST",
    body: "{",
  });

  assert.equal(response.status, 400);
  assert.equal(response.headers.get("content-type"), "application/json; charset=utf-8");
  assert.equal((await response.json()).code, "INVALID_EXPORT_INPUT");
  assert.equal(calls, 0);
});

test("export failures return a generic response without leaking secrets", async (t) => {
  const secret = "private-export-secret";
  const baseUrl = await startApp(t, () => {
    throw new Error(secret);
  });

  const response = await fetch(`${baseUrl}/api/export`, {
    method: "POST",
    body: JSON.stringify(bundle),
  });
  const text = await response.text();

  assert.equal(response.status, 400);
  assert.equal(JSON.parse(text).code, "EXPORT_FAILED");
  assert.equal(text.includes(secret), false);
});

test("export route enforces the same 64 KiB request limit", async (t) => {
  let calls = 0;
  const baseUrl = await startApp(t, () => {
    calls += 1;
    return Buffer.from("unexpected");
  });
  const prefix = '{"padding":"';
  const suffix = '"}';
  const body = `${prefix}${"x".repeat(65537 - Buffer.byteLength(prefix + suffix))}${suffix}`;

  const response = await fetch(`${baseUrl}/api/export`, {
    method: "POST",
    body,
  });

  assert.equal(response.status, 413);
  assert.equal((await response.json()).code, "PAYLOAD_TOO_LARGE");
  assert.equal(calls, 0);
});
