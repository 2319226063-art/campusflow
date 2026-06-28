import test from "node:test";
import assert from "node:assert/strict";

import {
  ActivityInputSchema,
  ActivityValidationError,
  buildCanonicalFacts,
} from "../src/domain/activity.js";

const validInput = {
  title: "校园阅读分享会",
  purpose: "促进师生阅读交流",
  organizer: "校团委",
  coorganizer: "图书馆",
  audience: "全校师生",
  date: "2026-09-18",
  time: "14:00-16:00",
  location: "大学生活动中心",
  agenda: "主题分享与自由交流",
  registration: "通过校园门户报名",
  notes: "请提前十分钟入场",
  tone: "正式",
  eventStatus: "planned",
  lengths: {
    plan: 1200,
    notice: 600,
    news: 900,
  },
};

function issuePaths(result) {
  assert.equal(result.success, false);
  return result.error.issues.map((issue) => issue.path);
}

test("missing or blank required text is rejected", () => {
  for (const field of ["title", "purpose", "organizer", "audience", "time", "location"]) {
    const missing = { ...validInput };
    delete missing[field];

    for (const input of [missing, { ...validInput, [field]: "   " }]) {
      const result = ActivityInputSchema.safeParse(input);

      assert.equal(result.success, false);
      assert.ok(issuePaths(result).includes(field));
    }
  }
});

test("malformed or impossible ISO dates are rejected", () => {
  for (const date of ["2026-9-18", "2026-02-30"]) {
    const result = ActivityInputSchema.safeParse({ ...validInput, date });

    assert.equal(result.success, false);
    assert.ok(issuePaths(result).includes("date"));
  }
});

test("leading and trailing whitespace is removed from free text", () => {
  const facts = buildCanonicalFacts({
    ...validInput,
    title: "  校园阅读分享会  ",
    purpose: "  促进师生阅读交流  ",
    organizer: "  校团委  ",
    coorganizer: "  图书馆  ",
    audience: "  全校师生  ",
    time: "  14:00-16:00  ",
    location: "  大学生活动中心  ",
    agenda: "  主题分享与自由交流  ",
    registration: "  通过校园门户报名  ",
    notes: "  请提前十分钟入场  ",
  });

  assert.deepEqual(facts, validInput);
});

test("structural fields reject leading or trailing whitespace", () => {
  for (const [field, value] of [
    ["date", " 2026-09-18 "],
    ["tone", " 正式 "],
    ["eventStatus", " planned "],
  ]) {
    const result = ActivityInputSchema.safeParse({ ...validInput, [field]: value });

    assert.ok(issuePaths(result).includes(field));
  }
});

test("blank optional text becomes null in canonical facts", () => {
  const facts = buildCanonicalFacts({
    ...validInput,
    coorganizer: " ",
    agenda: "\t",
    registration: "",
    notes: "  \n  ",
  });

  assert.equal(facts.coorganizer, null);
  assert.equal(facts.agenda, null);
  assert.equal(facts.registration, null);
  assert.equal(facts.notes, null);
});

test("non-text optional values are rejected instead of silently discarded", () => {
  const result = ActivityInputSchema.safeParse({
    ...validInput,
    coorganizer: 42,
  });

  assert.ok(issuePaths(result).includes("coorganizer"));
});

test("numeric length strings are converted to integers", () => {
  const facts = buildCanonicalFacts({
    ...validInput,
    lengths: { plan: "1200", notice: "600", news: "900" },
  });

  assert.deepEqual(facts.lengths, { plan: 1200, notice: 600, news: 900 });
});

test("invalid tone is rejected", () => {
  const result = ActivityInputSchema.safeParse({ ...validInput, tone: "活泼" });

  assert.ok(issuePaths(result).includes("tone"));
});

test("invalid event status is rejected", () => {
  const result = ActivityInputSchema.safeParse({
    ...validInput,
    eventStatus: "cancelled",
  });

  assert.ok(issuePaths(result).includes("eventStatus"));
});

test("non-integer lengths are rejected", () => {
  for (const [name, value] of [
    ["plan", "500.5"],
    ["notice", "many"],
    ["news", 700.25],
  ]) {
    const result = ActivityInputSchema.safeParse({
      ...validInput,
      lengths: { ...validInput.lengths, [name]: value },
    });

    assert.ok(issuePaths(result).includes(`lengths.${name}`));
  }
});

test("out-of-range lengths are rejected", () => {
  for (const [name, values] of Object.entries({
    plan: [299, 3001],
    notice: [149, 1201],
    news: [299, 2001],
  })) {
    for (const value of values) {
      const result = ActivityInputSchema.safeParse({
        ...validInput,
        lengths: { ...validInput.lengths, [name]: value },
      });

      assert.ok(issuePaths(result).includes(`lengths.${name}`));
    }
  }
});

test("unknown input keys are not copied into canonical facts", () => {
  const facts = buildCanonicalFacts({
    ...validInput,
    inventedDetail: "校长将出席",
    lengths: { ...validInput.lengths, extra: 42 },
  });

  assert.deepEqual(facts, validInput);
  assert.equal("inventedDetail" in facts, false);
  assert.equal("extra" in facts.lengths, false);
});

test("parse throws ActivityValidationError with structured issues", () => {
  assert.throws(
    () => ActivityInputSchema.parse({ ...validInput, location: "" }),
    (error) => {
      assert.ok(error instanceof ActivityValidationError);
      assert.ok(error.issues.some((issue) => issue.path === "location"));
      assert.ok(error.issues.every((issue) => typeof issue.message === "string"));
      return true;
    },
  );
});

test("building canonical facts does not mutate the input", () => {
  const input = structuredClone(validInput);
  const snapshot = structuredClone(input);

  buildCanonicalFacts(input);

  assert.deepEqual(input, snapshot);
});
