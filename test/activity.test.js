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
  assert.ok(result.error instanceof ActivityValidationError);
  return result.error.issues.map((issue) => issue.path);
}

function assertRejected(input, path) {
  assert.ok(issuePaths(ActivityInputSchema.safeParse(input)).includes(path));
}

test("valid canonical input parses exactly and drops unknown keys", () => {
  const input = {
    ...validInput,
    coOrganizer: "wrong casing is unknown",
    venue: "obsolete",
    startDate: "2026-09-18",
    endDate: "2026-09-20",
    expectedParticipants: 250,
    contact: "obsolete",
    inventedDetail: "drop me",
    lengths: { ...validInput.lengths, extra: 42 },
  };

  assert.deepEqual(ActivityInputSchema.parse(input), validInput);
  assert.deepEqual(buildCanonicalFacts(input), validInput);
});

test("missing or blank required free text is rejected", () => {
  for (const field of ["title", "purpose", "organizer", "audience", "time", "location"]) {
    const missing = { ...validInput };
    delete missing[field];

    assertRejected(missing, field);
    assertRejected({ ...validInput, [field]: "   " }, field);
  }
});

test("required and optional free text trims surrounding whitespace", () => {
  const facts = ActivityInputSchema.parse({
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

test("optional text normalizes omitted, null, or blank values to null", () => {
  const omitted = { ...validInput };
  for (const field of ["coorganizer", "agenda", "registration", "notes"]) {
    delete omitted[field];
  }

  for (const input of [
    omitted,
    {
      ...validInput,
      coorganizer: null,
      agenda: null,
      registration: null,
      notes: null,
    },
    {
      ...validInput,
      coorganizer: " ",
      agenda: "\t",
      registration: "",
      notes: " \n ",
    },
  ]) {
    const facts = ActivityInputSchema.parse(input);
    assert.equal(facts.coorganizer, null);
    assert.equal(facts.agenda, null);
    assert.equal(facts.registration, null);
    assert.equal(facts.notes, null);
  }
});

test("optional text rejects non-string non-null values", () => {
  for (const field of ["coorganizer", "agenda", "registration", "notes"]) {
    assertRejected({ ...validInput, [field]: 42 }, field);
  }
});

test("date rejects missing, malformed, impossible, padded, and year-zero values", () => {
  for (const date of [
    undefined,
    "",
    "2026-9-18",
    "2026-02-30",
    " 2026-09-18",
    "2026-09-18 ",
    "0000-01-01",
  ]) {
    assertRejected({ ...validInput, date }, "date");
  }

  assert.equal(
    ActivityInputSchema.safeParse({ ...validInput, date: "2028-02-29" }).success,
    true,
  );
});

test("tone and eventStatus accept only exact enum values", () => {
  for (const tone of ["正式", "亲切", "简洁"]) {
    assert.equal(ActivityInputSchema.safeParse({ ...validInput, tone }).success, true);
  }
  for (const eventStatus of ["planned", "completed"]) {
    assert.equal(ActivityInputSchema.safeParse({ ...validInput, eventStatus }).success, true);
  }

  for (const tone of [" 正式", "正式 ", "formal", "活泼"]) {
    assertRejected({ ...validInput, tone }, "tone");
  }
  for (const eventStatus of [" planned", "completed ", "PLANNED", "cancelled"]) {
    assertRejected({ ...validInput, eventStatus }, "eventStatus");
  }
});

test("lengths is a required object with all three required members", () => {
  for (const lengths of [undefined, null, [], "1200"]) {
    assertRejected({ ...validInput, lengths }, "lengths");
  }

  for (const field of ["plan", "notice", "news"]) {
    const lengths = { ...validInput.lengths };
    delete lengths[field];
    assertRejected({ ...validInput, lengths }, `lengths.${field}`);
  }
});

test("lengths accept in-range integer numbers and whitespace-padded digit strings", () => {
  for (const [lengths, expected] of [
    [
      { plan: 300, notice: 150, news: 300 },
      { plan: 300, notice: 150, news: 300 },
    ],
    [
      { plan: 3000, notice: 1200, news: 2000 },
      { plan: 3000, notice: 1200, news: 2000 },
    ],
    [
      { plan: " 0300 ", notice: " 1200 ", news: "2000" },
      { plan: 300, notice: 1200, news: 2000 },
    ],
  ]) {
    assert.deepEqual(ActivityInputSchema.parse({ ...validInput, lengths }).lengths, expected);
  }
});

test("lengths reject blank, decimal, exponent, non-number, unsafe, and out-of-range values", () => {
  const invalidByField = {
    plan: [
      "",
      "   ",
      "300.5",
      "3e2",
      "many",
      {},
      Number.MAX_SAFE_INTEGER + 1,
      String(Number.MAX_SAFE_INTEGER + 1),
      299,
      3001,
      -300,
    ],
    notice: [149, 1201],
    news: [299, 2001],
  };

  for (const [field, values] of Object.entries(invalidByField)) {
    for (const value of values) {
      assertRejected(
        {
          ...validInput,
          lengths: { ...validInput.lengths, [field]: value },
        },
        `lengths.${field}`,
      );
    }
  }
});

test("safeParse returns a success union and structured validation errors", () => {
  assert.deepEqual(ActivityInputSchema.safeParse(validInput), {
    success: true,
    data: validInput,
  });

  const result = ActivityInputSchema.safeParse({ ...validInput, title: "" });
  assert.equal(result.success, false);
  assert.ok(result.error instanceof ActivityValidationError);
  assert.ok(
    result.error.issues.every(
      (issue) => typeof issue.path === "string" && typeof issue.message === "string",
    ),
  );
  assert.throws(
    () => ActivityInputSchema.parse({ ...validInput, title: "" }),
    ActivityValidationError,
  );
});

test("building canonical facts does not mutate the caller input", () => {
  const input = {
    ...validInput,
    title: "  校园阅读分享会  ",
    lengths: { plan: "1200", notice: " 600 ", news: "900", extra: 42 },
  };
  const snapshot = structuredClone(input);

  buildCanonicalFacts(input);

  assert.deepEqual(input, snapshot);
});
