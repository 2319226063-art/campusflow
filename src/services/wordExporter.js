function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isNonBlankString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function assertExportBundle(bundle) {
  if (
    !isRecord(bundle)
    || !isRecord(bundle.facts)
    || !isRecord(bundle.final)
    || !isRecord(bundle.review)
    || !isNonBlankString(bundle.facts.title)
    || !isNonBlankString(bundle.facts.organizer)
    || !isNonBlankString(bundle.facts.date)
    || !isNonBlankString(bundle.facts.time)
    || !isNonBlankString(bundle.facts.location)
    || !isNonBlankString(bundle.final.plan)
    || !isNonBlankString(bundle.final.notice)
    || !isNonBlankString(bundle.final.news)
    || !Array.isArray(bundle.final.pendingConfirmations)
    || !bundle.final.pendingConfirmations.every(isNonBlankString)
    || !Array.isArray(bundle.review.issues)
  ) {
    throw new TypeError("Invalid export bundle");
  }
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function textAsParagraphs(text) {
  return String(text)
    .split(/\r?\n/)
    .map((line) => `<p>${line.length > 0 ? escapeHtml(line) : "&nbsp;"}</p>`)
    .join("\n");
}

function list(items, emptyText) {
  if (items.length === 0) {
    return `<p>${escapeHtml(emptyText)}</p>`;
  }
  return `<ul>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`;
}

function reviewSummary(review) {
  const status = review.status === "pass" ? "审核通过" : "已提供修正版";
  const scores = isRecord(review.scores) ? review.scores : {};
  const scoreText = [
    `事实一致性：${String(scores.factConsistency ?? "—")}/100`,
    `信息完整性：${String(scores.completeness ?? "—")}/100`,
    `有据可依：${String(scores.groundedness ?? "—")}/100`,
  ];
  const issues = review.issues.map((issue) => (
    `${String(issue.message ?? "审核问题")}；处理建议：${String(issue.correction ?? "待处理")}`
  ));
  return `<p><strong>审核状态：</strong>${escapeHtml(status)}</p>${list(scoreText, "暂无评分")}${list(issues, "审核通过，未发现需要处理的问题。")}`;
}

export function exportBundleToWord(bundle) {
  assertExportBundle(bundle);
  const pending = bundle.final.pendingConfirmations;
  const html = `<!doctype html>
<html lang="zh-CN" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word">
<head>
  <meta charset="utf-8">
  <meta name="ProgId" content="Word.Document">
  <title>${escapeHtml(bundle.facts.title)} · CampusFlow</title>
  <style>
    @page { size: A4; margin: 2.4cm 2.2cm; }
    body { color:#1d2925; font:12pt/1.75 "Microsoft YaHei", "SimSun", sans-serif; }
    h1 { margin:0 0 18pt; font-size:22pt; color:#0f4f43; }
    h2 { margin:24pt 0 10pt; padding-bottom:6pt; border-bottom:1pt solid #b9ccc5; font-size:16pt; color:#146b52; page-break-after:avoid; }
    h3 { margin:16pt 0 8pt; font-size:13pt; color:#1d2925; page-break-after:avoid; }
    p { margin:0 0 7pt; }
    li { margin-bottom:4pt; }
    .meta { padding:12pt; background:#edf4f1; border-left:3pt solid #168a70; }
    .section { page-break-before:always; }
    .pending { padding:10pt 12pt; background:#fff2ea; border-left:3pt solid #c55632; }
    .footer { margin-top:28pt; color:#62706b; font-size:9pt; }
  </style>
</head>
<body>
  <h1>${escapeHtml(bundle.facts.title)}</h1>
  <div class="meta">
    <p><strong>主办方：</strong>${escapeHtml(bundle.facts.organizer)}</p>
    <p><strong>时间：</strong>${escapeHtml(bundle.facts.date)} ${escapeHtml(bundle.facts.time)}</p>
    <p><strong>地点：</strong>${escapeHtml(bundle.facts.location)}</p>
  </div>
  <h2>待确认信息</h2>
  <div class="pending">${list(pending, "无待确认信息")}</div>
  <div class="section"><h2>活动策划案</h2>${textAsParagraphs(bundle.final.plan)}</div>
  <div class="section"><h2>活动通知</h2>${textAsParagraphs(bundle.final.notice)}</div>
  <div class="section"><h2>校园新闻稿</h2>${textAsParagraphs(bundle.final.news)}</div>
  <div class="section"><h2>审核摘要</h2>${reviewSummary(bundle.review)}</div>
  <p class="footer">由青稿 CampusFlow 生成并完成一致性审核。请在正式发布前人工确认全部事实。</p>
</body>
</html>`;

  return Buffer.from(`\ufeff${html}`, "utf8");
}
