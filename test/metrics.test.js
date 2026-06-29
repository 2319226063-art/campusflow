import test from "node:test";
import assert from "node:assert/strict";

import { buildCanonicalFacts } from "../src/domain/activity.js";
import { evaluationCases } from "../evaluation/cases.js";
import { calculateFactConsistency } from "../evaluation/metrics.js";

const facts = {
  organizer: "西南科技大学学生会",
  date: "2026-07-04",
  time: "14:00—17:00",
  location: "东八演播大厅外广场",
};

function allDocuments(text) {
  return { plan: text, notice: text, news: text };
}

test("fact consistency is 100 when all shared facts appear in every document", () => {
  const text = "西南科技大学学生会 2026-07-04 14:00—17:00 东八演播大厅外广场";
  assert.equal(calculateFactConsistency(facts, allDocuments(text)), 100);
});

test("date matching accepts the common Chinese long-date rendering", () => {
  const text = "西南科技大学学生会 2026年7月4日 14:00—17:00 东八演播大厅外广场";
  assert.equal(calculateFactConsistency(facts, allDocuments(text)), 100);
});

test("one missing shared fact in one of twelve checks scores 92", () => {
  const complete = "西南科技大学学生会 2026-07-04 14:00—17:00 东八演播大厅外广场";
  const missingLocation = "西南科技大学学生会 2026-07-04 14:00—17:00";
  assert.equal(calculateFactConsistency(facts, {
    plan: complete,
    notice: complete,
    news: missingLocation,
  }), 92);
});

test("metric rejects incomplete inputs without mutating valid inputs", () => {
  const before = structuredClone(facts);
  assert.throws(() => calculateFactConsistency(facts, { plan: "only one" }), /Invalid metric input/);
  assert.deepEqual(facts, before);
});

test("evaluation suite contains twenty unique valid canonical activities", () => {
  assert.equal(evaluationCases.length, 20);
  assert.equal(new Set(evaluationCases.map((item) => item.id)).size, 20);

  for (const item of evaluationCases) {
    assert.match(item.id, /^C\d{2}-[a-z0-9-]+$/);
    assert.doesNotThrow(() => buildCanonicalFacts(item.input), item.id);
  }
});
