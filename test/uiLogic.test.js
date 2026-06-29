import test from "node:test";
import assert from "node:assert/strict";

const {
  activityInputFromFormData,
  initApp,
  isValidWorkflowResult,
  reviewAsText,
} = await import("../src/public/app.js");

function fakeFormData(values) {
  return {
    get(name) {
      return values[name] ?? null;
    },
  };
}

function validWorkflowResult(status = "pass") {
  return {
    facts: { title: "春日共读分享会" },
    drafts: { ignored: true },
    final: {
      plan: "策划案正文",
      notice: "活动通知正文",
      news: "新闻稿正文",
      pendingConfirmations: ["联系人待确认"],
      extra: "ignored",
    },
    review: {
      status,
      scores: {
        factConsistency: 100,
        completeness: 95,
        groundedness: 98,
        extra: 0,
      },
      issues: status === "pass" ? [] : [{
        severity: "warning",
        document: "notice",
        category: "missing",
        message: "缺少联系人。",
        correction: "补充联系人或标注待确认。",
        extra: "ignored",
      }],
      extra: "ignored",
    },
    extra: "ignored",
  };
}

test("isValidWorkflowResult accepts complete pass and revision payloads with extra keys", () => {
  assert.equal(isValidWorkflowResult(validWorkflowResult("pass")), true);
  assert.equal(isValidWorkflowResult(validWorkflowResult("needs_revision")), true);
});

test("isValidWorkflowResult rejects empty or missing final documents", () => {
  for (const field of ["plan", "notice", "news"]) {
    const blank = validWorkflowResult();
    blank.final[field] = " \n ";
    assert.equal(isValidWorkflowResult(blank), false, `blank ${field}`);

    const missing = validWorkflowResult();
    delete missing.final[field];
    assert.equal(isValidWorkflowResult(missing), false, `missing ${field}`);
  }
});

test("isValidWorkflowResult rejects invalid statuses, scores, issues, and confirmations", () => {
  const invalidPayloads = [];

  for (const status of ["approved", "", null]) {
    const value = validWorkflowResult();
    value.review.status = status;
    invalidPayloads.push(value);
  }

  for (const [score, field] of [
    [null, "scores object"],
    [-1, "negative score"],
    [101, "oversized score"],
    [99.5, "decimal score"],
    ["100", "string score"],
  ]) {
    const value = validWorkflowResult();
    if (score === null) {
      value.review.scores = null;
    } else {
      value.review.scores.factConsistency = score;
    }
    invalidPayloads.push([value, field]);
  }
  const missingScore = validWorkflowResult();
  delete missingScore.review.scores.completeness;
  invalidPayloads.push([missingScore, "missing score"]);

  for (const [field, invalid] of [
    ["severity", "critical"],
    ["document", "summary"],
    ["category", "grammar"],
    ["message", "   "],
    ["correction", ""],
  ]) {
    const value = validWorkflowResult("needs_revision");
    value.review.issues[0][field] = invalid;
    invalidPayloads.push([value, `invalid issue ${field}`]);
  }
  const invalidIssues = validWorkflowResult();
  invalidIssues.review.issues = null;
  invalidPayloads.push([invalidIssues, "issues array"]);

  const invalidConfirmations = validWorkflowResult();
  invalidConfirmations.final.pendingConfirmations = "待确认";
  invalidPayloads.push([invalidConfirmations, "confirmations array"]);
  const blankConfirmation = validWorkflowResult();
  blankConfirmation.final.pendingConfirmations = ["有效", "   "];
  invalidPayloads.push([blankConfirmation, "blank confirmation"]);

  invalidPayloads.forEach((entry, index) => {
    const [value, label] = Array.isArray(entry) ? entry : [entry, `case ${index}`];
    assert.equal(isValidWorkflowResult(value), false, label);
  });
});

test("isValidWorkflowResult rejects non-objects without mutating valid input", () => {
  for (const value of [null, [], "result", 42]) {
    assert.equal(isValidWorkflowResult(value), false);
  }

  const value = validWorkflowResult("needs_revision");
  const snapshot = structuredClone(value);
  assert.equal(isValidWorkflowResult(value), true);
  assert.deepEqual(value, snapshot);
});

test("initApp exits safely when required DOM nodes are missing", () => {
  const hadDocument = Object.hasOwn(globalThis, "document");
  const originalDocument = globalThis.document;
  let listenerAttempts = 0;
  globalThis.document = {
    getElementById() {
      return null;
    },
    querySelector() {
      return null;
    },
    querySelectorAll() {
      return [];
    },
    addEventListener() {
      listenerAttempts += 1;
    },
  };

  try {
    assert.doesNotThrow(() => initApp());
    assert.equal(listenerAttempts, 0);
  } finally {
    if (hadDocument) {
      globalThis.document = originalDocument;
    } else {
      delete globalThis.document;
    }
  }
});

test("activityInputFromFormData maps every field to the canonical API contract", () => {
  const values = {
    title: "春日共读分享会",
    purpose: "促进跨院系阅读交流",
    organizer: "校团委",
    coorganizer: "图书馆",
    audience: "全校学生",
    date: "2026-09-18",
    time: "14:00–16:00",
    location: "图书馆报告厅",
    agenda: "主题分享；自由交流",
    registration: "校内小程序报名",
    notes: "联系人待确认",
    tone: "正式",
    eventStatus: "planned",
    planLength: "1200",
    noticeLength: "500",
    newsLength: "800",
  };
  const snapshot = structuredClone(values);

  const result = activityInputFromFormData(fakeFormData(values));

  assert.deepEqual(result, {
    title: "春日共读分享会",
    purpose: "促进跨院系阅读交流",
    organizer: "校团委",
    coorganizer: "图书馆",
    audience: "全校学生",
    date: "2026-09-18",
    time: "14:00–16:00",
    location: "图书馆报告厅",
    agenda: "主题分享；自由交流",
    registration: "校内小程序报名",
    notes: "联系人待确认",
    tone: "正式",
    eventStatus: "planned",
    lengths: { plan: 1200, notice: 500, news: 800 },
  });
  assert.deepEqual(values, snapshot);
});

test("activityInputFromFormData preserves blank optional strings and returns fresh lengths", () => {
  const values = {
    title: "活动", purpose: "目的", organizer: "主办方", coorganizer: "",
    audience: "学生", date: "2026-09-18", time: "14:00", location: "礼堂",
    agenda: "", registration: "", notes: "", tone: "简洁", eventStatus: "completed",
    planLength: "300", noticeLength: "150", newsLength: "300",
  };

  const first = activityInputFromFormData(fakeFormData(values));
  const second = activityInputFromFormData(fakeFormData(values));

  assert.equal(first.coorganizer, "");
  assert.equal(first.agenda, "");
  assert.notStrictEqual(first, second);
  assert.notStrictEqual(first.lengths, second.lengths);
});

test("reviewAsText creates a localized plain-text review summary without mutation", () => {
  const review = {
    status: "needs_revision",
    scores: { factConsistency: 92, completeness: 85, groundedness: 100 },
    issues: [{
      severity: "warning",
      document: "notice",
      category: "missing",
      message: "通知缺少联系人。",
      correction: "补充联系人；未提供时标注待确认。",
    }],
    revised: {
      plan: "策划案修正版",
      notice: "通知修正版",
      news: "新闻稿修正版",
      pendingConfirmations: ["联系人待确认"],
    },
  };
  const snapshot = structuredClone(review);

  const text = reviewAsText(review);

  assert.match(text, /^审核状态：已提供修正版/m);
  assert.match(text, /事实一致性：92/);
  assert.match(text, /信息完整性：85/);
  assert.match(text, /有据可依：100/);
  assert.match(text, /问题 1：\[警告 · 活动通知 · 信息缺失\]/);
  assert.match(text, /通知缺少联系人。/);
  assert.match(text, /建议：补充联系人；未提供时标注待确认。/);
  assert.deepEqual(review, snapshot);
});

test("reviewAsText handles a passing review with no issues", () => {
  const text = reviewAsText({
    status: "pass",
    scores: { factConsistency: 100, completeness: 100, groundedness: 100 },
    issues: [],
  });

  assert.match(text, /^审核状态：审核通过/m);
  assert.match(text, /未发现需要处理的问题。/);
});
