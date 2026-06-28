import test from "node:test";
import assert from "node:assert/strict";

import {
  DraftBundleSchema,
  OutputValidationError,
  ReviewBundleSchema,
  ReviewIssueSchema,
} from "../src/domain/outputs.js";

const validDraft = {
  plan: "活动背景\n推动校园阅读交流。",
  notice: "请于9月18日14:00到场。",
  news: "新闻稿预案\n活动将于9月18日举行。",
  pendingConfirmations: ["联系人待确认", "报名截止时间待确认"],
};

const validIssue = {
  severity: "warning",
  document: "notice",
  category: "missing",
  message: "通知缺少联系人。",
  correction: "补充联系人；未提供时标注待确认。",
};

const validReview = {
  status: "needs_revision",
  issues: [validIssue],
  scores: {
    factConsistency: 92,
    completeness: 85,
    groundedness: 100,
  },
  revised: validDraft,
};

function issuePaths(result) {
  assert.equal(result.success, false);
  assert.ok(result.error instanceof OutputValidationError);
  return result.error.issues.map((issue) => issue.path);
}

function assertRejected(schema, input, path) {
  assert.ok(issuePaths(schema.safeParse(input)).includes(path));
  assert.throws(() => schema.parse(input), OutputValidationError);
}

test("DraftBundle parses valid content without rewriting it and returns fresh arrays", () => {
  const input = {
    ...validDraft,
    plan: "  保留文档首尾空白  ",
    pendingConfirmations: [...validDraft.pendingConfirmations],
  };
  const parsed = DraftBundleSchema.parse(input);

  assert.deepEqual(parsed, input);
  assert.notStrictEqual(parsed, input);
  assert.notStrictEqual(parsed.pendingConfirmations, input.pendingConfirmations);
  assert.equal(parsed.plan, "  保留文档首尾空白  ");
  assert.deepEqual(DraftBundleSchema.safeParse(input), { success: true, data: parsed });
});

test("DraftBundle rejects missing fields, extra keys, and non-object inputs with useful paths", () => {
  for (const field of ["plan", "notice", "news", "pendingConfirmations"]) {
    const input = { ...validDraft };
    delete input[field];
    assertRejected(DraftBundleSchema, input, field);
  }

  assertRejected(DraftBundleSchema, { ...validDraft, extra: true }, "extra");
  for (const input of [null, [], "draft"]) {
    assertRejected(DraftBundleSchema, input, "$");
  }
});

test("DraftBundle rejects wrong types and blank document or confirmation strings", () => {
  for (const field of ["plan", "notice", "news"]) {
    assertRejected(DraftBundleSchema, { ...validDraft, [field]: 42 }, field);
    assertRejected(DraftBundleSchema, { ...validDraft, [field]: " \n\t " }, field);
  }

  assertRejected(DraftBundleSchema, { ...validDraft, pendingConfirmations: "待确认" }, "pendingConfirmations");
  assertRejected(
    DraftBundleSchema,
    { ...validDraft, pendingConfirmations: ["有效", "   "] },
    "pendingConfirmations[1]",
  );
  assertRejected(
    DraftBundleSchema,
    { ...validDraft, pendingConfirmations: ["有效", 3] },
    "pendingConfirmations[1]",
  );
});

test("ReviewIssue accepts only the exact required shape and enum values", () => {
  const parsed = ReviewIssueSchema.parse(validIssue);
  assert.deepEqual(parsed, validIssue);
  assert.notStrictEqual(parsed, validIssue);

  for (const field of ["severity", "document", "category", "message", "correction"]) {
    const input = { ...validIssue };
    delete input[field];
    assertRejected(ReviewIssueSchema, input, field);
  }

  assertRejected(ReviewIssueSchema, { ...validIssue, extra: true }, "extra");
  assertRejected(ReviewIssueSchema, { ...validIssue, severity: "critical" }, "severity");
  assertRejected(ReviewIssueSchema, { ...validIssue, document: "summary" }, "document");
  assertRejected(ReviewIssueSchema, { ...validIssue, category: "grammar" }, "category");
  assertRejected(ReviewIssueSchema, { ...validIssue, message: "  " }, "message");
  assertRejected(ReviewIssueSchema, { ...validIssue, correction: 7 }, "correction");
});

test("ReviewIssue supports every documented enum value", () => {
  for (const severity of ["blocking", "warning", "info"]) {
    assert.equal(ReviewIssueSchema.safeParse({ ...validIssue, severity }).success, true);
  }
  for (const document of ["plan", "notice", "news", "all"]) {
    assert.equal(ReviewIssueSchema.safeParse({ ...validIssue, document }).success, true);
  }
  for (const category of ["missing", "conflict", "unsupported", "tone", "length", "tense"]) {
    assert.equal(ReviewIssueSchema.safeParse({ ...validIssue, category }).success, true);
  }
});

test("ReviewBundle parses valid nested values into fresh objects and arrays", () => {
  const parsed = ReviewBundleSchema.parse(validReview);

  assert.deepEqual(parsed, validReview);
  assert.notStrictEqual(parsed, validReview);
  assert.notStrictEqual(parsed.issues, validReview.issues);
  assert.notStrictEqual(parsed.issues[0], validReview.issues[0]);
  assert.notStrictEqual(parsed.scores, validReview.scores);
  assert.notStrictEqual(parsed.revised, validReview.revised);
  assert.notStrictEqual(parsed.revised.pendingConfirmations, validReview.revised.pendingConfirmations);
});

test("ReviewBundle rejects missing, extra, and wrong top-level values", () => {
  for (const field of ["status", "issues", "scores", "revised"]) {
    const input = { ...validReview };
    delete input[field];
    assertRejected(ReviewBundleSchema, input, field);
  }

  assertRejected(ReviewBundleSchema, { ...validReview, extra: true }, "extra");
  assertRejected(ReviewBundleSchema, { ...validReview, status: "approved" }, "status");
  assertRejected(ReviewBundleSchema, { ...validReview, issues: {} }, "issues");
  assertRejected(ReviewBundleSchema, { ...validReview, scores: [] }, "scores");
  assertRejected(ReviewBundleSchema, { ...validReview, revised: null }, "revised");
});

test("ReviewBundle rejects invalid nested issues and extra nested issue keys", () => {
  assertRejected(
    ReviewBundleSchema,
    { ...validReview, issues: [{ ...validIssue, severity: "critical" }] },
    "issues[0].severity",
  );
  assertRejected(
    ReviewBundleSchema,
    { ...validReview, issues: [{ ...validIssue, note: "extra" }] },
    "issues[0].note",
  );
});

test("ReviewBundle scores require exact keys and integers from zero through one hundred", () => {
  for (const field of ["factConsistency", "completeness", "groundedness"]) {
    const missing = { ...validReview.scores };
    delete missing[field];
    assertRejected(ReviewBundleSchema, { ...validReview, scores: missing }, `scores.${field}`);

    for (const value of [-1, 100.5, 101, "100"]) {
      assertRejected(
        ReviewBundleSchema,
        { ...validReview, scores: { ...validReview.scores, [field]: value } },
        `scores.${field}`,
      );
    }
  }

  assertRejected(
    ReviewBundleSchema,
    { ...validReview, scores: { ...validReview.scores, extra: 50 } },
    "scores.extra",
  );
  assert.equal(
    ReviewBundleSchema.safeParse({
      ...validReview,
      scores: { factConsistency: 0, completeness: 100, groundedness: 50 },
    }).success,
    true,
  );
});

test("ReviewBundle rejects invalid revised drafts at their nested paths", () => {
  assertRejected(
    ReviewBundleSchema,
    { ...validReview, revised: { ...validDraft, plan: " " } },
    "revised.plan",
  );
  assertRejected(
    ReviewBundleSchema,
    { ...validReview, revised: { ...validDraft, extra: true } },
    "revised.extra",
  );
});

test("parsers do not mutate inputs or retain caller-owned nested references", () => {
  const input = structuredClone(validReview);
  const snapshot = structuredClone(input);
  const parsed = ReviewBundleSchema.parse(input);

  assert.deepEqual(input, snapshot);

  input.issues[0].message = "caller changed";
  input.scores.completeness = 0;
  input.revised.pendingConfirmations.push("caller changed");
  assert.deepEqual(parsed, snapshot);

  parsed.issues[0].message = "result changed";
  parsed.revised.pendingConfirmations.push("result changed");
  assert.equal(input.issues[0].message, "caller changed");
  assert.equal(input.revised.pendingConfirmations.at(-1), "caller changed");
});
