import test from "node:test";
import assert from "node:assert/strict";

import { ActivityValidationError } from "../src/domain/activity.js";
import { runCampusFlow } from "../src/services/orchestrator.js";

const validInput = {
  title: "  校园阅读分享会  ",
  purpose: "  促进师生阅读交流  ",
  organizer: "  校团委  ",
  coorganizer: "  图书馆  ",
  audience: "  全校师生  ",
  date: "2026-09-18",
  time: "  14:00-16:00  ",
  location: "  大学生活动中心  ",
  agenda: "  主题分享与自由交流  ",
  registration: "  通过校园门户报名  ",
  notes: "  请提前十分钟入场  ",
  tone: "正式",
  eventStatus: "planned",
  lengths: {
    plan: "1200",
    notice: " 600 ",
    news: "900",
    ignored: 42,
  },
  ignored: "drop me",
};

const expectedFacts = {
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

const drafts = {
  plan: "Initial plan",
  notice: "Initial notice",
  news: "Initial news",
  pendingConfirmations: [],
};

const revised = {
  plan: "Revised plan",
  notice: "Revised notice",
  news: "Revised news",
  pendingConfirmations: ["Confirm host"],
};

const review = {
  status: "needs_revision",
  issues: [],
  scores: { factConsistency: 100, completeness: 95, groundedness: 100 },
  revised,
};

function fakeGateway({ generate = [drafts], review: reviewResults = [review] } = {}) {
  const calls = [];
  let generateIndex = 0;
  let reviewIndex = 0;

  function resolve(result) {
    if (result instanceof Error) {
      throw result;
    }
    return result;
  }

  return {
    calls,
    async generate(facts, retry) {
      calls.push({ method: "generate", facts, retry });
      return resolve(generate[generateIndex++]);
    },
    async review(facts, generatedDrafts, retry) {
      calls.push({ method: "review", facts, drafts: generatedDrafts, retry });
      return resolve(reviewResults[reviewIndex++]);
    },
  };
}

async function assertRejectsWithSameError(promise, expected) {
  await assert.rejects(promise, (error) => {
    assert.equal(error, expected);
    return true;
  });
}

test("canonicalizes once, generates, reviews, and returns the revised final bundle", async () => {
  const gateway = fakeGateway();

  const result = await runCampusFlow(validInput, gateway);

  assert.deepEqual(gateway.calls, [
    { method: "generate", facts: expectedFacts, retry: false },
    { method: "review", facts: expectedFacts, drafts, retry: false },
  ]);
  assert.deepEqual(result, {
    facts: expectedFacts,
    drafts,
    review,
    final: revised,
  });
  assert.equal(result.drafts, drafts);
  assert.equal(result.review, review);
  assert.equal(result.final, review.revised);
});

test("canonicalization failure preserves ActivityValidationError and makes no gateway calls", async () => {
  const gateway = fakeGateway();

  await assert.rejects(runCampusFlow({ ...validInput, title: "" }, gateway), (error) => {
    assert.ok(error instanceof ActivityValidationError);
    return true;
  });
  assert.deepEqual(gateway.calls, []);
});

test("retries generation once after an explicitly retryable first failure", async () => {
  const firstError = Object.assign(new Error("temporary"), { retryable: true });
  const gateway = fakeGateway({ generate: [firstError, drafts] });

  await runCampusFlow(validInput, gateway);

  assert.deepEqual(gateway.calls.map(({ method, retry }) => [method, retry]), [
    ["generate", false],
    ["generate", true],
    ["review", false],
  ]);
  assert.equal(gateway.calls[0].facts, gateway.calls[1].facts);
});

test("does not retry nonretryable generation failures and propagates the same error", async () => {
  const expectedError = Object.assign(new Error("invalid output"), { retryable: false });
  const gateway = fakeGateway({ generate: [expectedError] });

  await assertRejectsWithSameError(runCampusFlow(validInput, gateway), expectedError);

  assert.deepEqual(gateway.calls.map(({ method, retry }) => [method, retry]), [
    ["generate", false],
  ]);
});

test("preserves nullish generation failures without retrying", async (t) => {
  for (const expectedError of [null, undefined]) {
    await t.test(String(expectedError), async () => {
      const calls = [];
      const gateway = {
        async generate(facts, retry) {
          calls.push({ method: "generate", facts, retry });
          throw expectedError;
        },
        async review() {
          calls.push({ method: "review" });
          return review;
        },
      };

      await assertRejectsWithSameError(runCampusFlow(validInput, gateway), expectedError);

      assert.deepEqual(calls.map(({ method, retry }) => [method, retry]), [
        ["generate", false],
      ]);
    });
  }
});

test("propagates the second generation error and does not review", async () => {
  const firstError = Object.assign(new Error("temporary"), { retryable: true });
  const secondError = Object.assign(new Error("still failed"), { retryable: true });
  const gateway = fakeGateway({ generate: [firstError, secondError] });

  await assertRejectsWithSameError(runCampusFlow(validInput, gateway), secondError);

  assert.deepEqual(gateway.calls.map(({ method, retry }) => [method, retry]), [
    ["generate", false],
    ["generate", true],
  ]);
});

test("retries review once with the original facts and drafts", async () => {
  const firstError = Object.assign(new Error("temporary"), { retryable: true });
  const gateway = fakeGateway({ review: [firstError, review] });

  await runCampusFlow(validInput, gateway);

  assert.deepEqual(gateway.calls.map(({ method, retry }) => [method, retry]), [
    ["generate", false],
    ["review", false],
    ["review", true],
  ]);
  assert.equal(gateway.calls[1].facts, gateway.calls[2].facts);
  assert.equal(gateway.calls[1].drafts, drafts);
  assert.equal(gateway.calls[2].drafts, drafts);
});

test("does not retry nonretryable review failures and propagates the same error", async () => {
  const expectedError = Object.assign(new Error("invalid review"), { retryable: false });
  const gateway = fakeGateway({ review: [expectedError] });

  await assertRejectsWithSameError(runCampusFlow(validInput, gateway), expectedError);

  assert.deepEqual(gateway.calls.map(({ method, retry }) => [method, retry]), [
    ["generate", false],
    ["review", false],
  ]);
});

test("preserves nullish review failures without retrying", async (t) => {
  for (const expectedError of [null, undefined]) {
    await t.test(String(expectedError), async () => {
      const calls = [];
      const gateway = {
        async generate(facts, retry) {
          calls.push({ method: "generate", facts, retry });
          return drafts;
        },
        async review(facts, generatedDrafts, retry) {
          calls.push({ method: "review", facts, drafts: generatedDrafts, retry });
          throw expectedError;
        },
      };

      await assertRejectsWithSameError(runCampusFlow(validInput, gateway), expectedError);

      assert.deepEqual(calls.map(({ method, retry }) => [method, retry]), [
        ["generate", false],
        ["review", false],
      ]);
    });
  }
});

test("propagates the second review error without regenerating drafts", async () => {
  const firstError = Object.assign(new Error("temporary"), { retryable: true });
  const secondError = Object.assign(new Error("review still failed"), { retryable: true });
  const gateway = fakeGateway({ review: [firstError, secondError] });

  await assertRejectsWithSameError(runCampusFlow(validInput, gateway), secondError);

  assert.deepEqual(gateway.calls.map(({ method, retry }) => [method, retry]), [
    ["generate", false],
    ["review", false],
    ["review", true],
  ]);
});

test("does not retry generation errors without retryable true", async (t) => {
  for (const [name, expectedError] of [
    ["missing retryable property", new Error("unknown failure")],
    ["retryable false", Object.assign(new Error("permanent failure"), { retryable: false })],
  ]) {
    await t.test(name, async () => {
      const gateway = fakeGateway({ generate: [expectedError] });

      await assertRejectsWithSameError(runCampusFlow(validInput, gateway), expectedError);

      assert.deepEqual(gateway.calls.map(({ method, retry }) => [method, retry]), [
        ["generate", false],
      ]);
    });
  }
});

test("does not retry synchronously thrown errors with truthy non-boolean retryable values", async (t) => {
  for (const retryable of [1, "true"]) {
    await t.test(JSON.stringify(retryable), async () => {
      const expectedError = Object.assign(new Error("not explicitly retryable"), { retryable });
      const calls = [];
      const gateway = {
        generate(facts, retry) {
          calls.push({ method: "generate", facts, retry });
          throw expectedError;
        },
        async review() {
          calls.push({ method: "review" });
          return review;
        },
      };

      await assertRejectsWithSameError(runCampusFlow(validInput, gateway), expectedError);

      assert.deepEqual(calls.map(({ method, retry }) => [method, retry]), [
        ["generate", false],
      ]);
    });
  }
});

test("does not mutate raw input, drafts, or review objects", async () => {
  const rawInput = structuredClone(validInput);
  const generatedDrafts = structuredClone(drafts);
  const generatedReview = structuredClone(review);
  const rawSnapshot = structuredClone(rawInput);
  const draftsSnapshot = structuredClone(generatedDrafts);
  const reviewSnapshot = structuredClone(generatedReview);
  const gateway = fakeGateway({ generate: [generatedDrafts], review: [generatedReview] });

  await runCampusFlow(rawInput, gateway);

  assert.deepEqual(rawInput, rawSnapshot);
  assert.deepEqual(generatedDrafts, draftsSnapshot);
  assert.deepEqual(generatedReview, reviewSnapshot);
});
