import test from "node:test";
import assert from "node:assert/strict";

import {
  ActivityInputSchema,
  ActivityValidationError,
  buildCanonicalFacts,
} from "../src/domain/activity.js";

const validInput = {
  title: "Campus Innovation Fair",
  organizer: "Student Affairs Office",
  coOrganizer: "Engineering Society",
  venue: "Central Hall",
  startDate: "2026-09-18",
  endDate: "2026-09-20",
  audience: "All students",
  expectedParticipants: 250,
  tone: "formal",
  eventStatus: "planned",
  contact: "events@example.edu",
};

function issuePaths(result) {
  assert.equal(result.success, false);
  assert.ok(result.error instanceof ActivityValidationError);
  return result.error.issues.map((issue) => issue.path);
}

function assertRejected(input, path) {
  const result = ActivityInputSchema.safeParse(input);
  assert.ok(issuePaths(result).includes(path));
}

test("valid canonical input parses to the exact normalized shape and drops unknown keys", () => {
  const input = {
    ...validInput,
    legacyField: "drop me",
    coorganizer: "wrong casing is unknown",
  };

  assert.deepEqual(ActivityInputSchema.parse(input), validInput);
  assert.deepEqual(buildCanonicalFacts(input), validInput);
});

test("missing or blank required free-text fields are rejected", () => {
  for (const field of ["title", "organizer", "venue", "audience"]) {
    const missing = { ...validInput };
    delete missing[field];

    assertRejected(missing, field);
    assertRejected({ ...validInput, [field]: "   " }, field);
  }
});

test("free-text fields trim surrounding whitespace", () => {
  const facts = ActivityInputSchema.parse({
    ...validInput,
    title: "  Campus Innovation Fair  ",
    organizer: "  Student Affairs Office  ",
    coOrganizer: "  Engineering Society  ",
    venue: "  Central Hall  ",
    audience: "  All students  ",
    contact: "  events@example.edu  ",
  });

  assert.deepEqual(facts, validInput);
});

test("optional coOrganizer and contact normalize missing, null, or blank values to null", () => {
  const omitted = { ...validInput };
  delete omitted.coOrganizer;
  delete omitted.contact;

  for (const input of [
    omitted,
    { ...validInput, coOrganizer: null, contact: null },
    { ...validInput, coOrganizer: "  ", contact: "\t" },
  ]) {
    const facts = ActivityInputSchema.parse(input);
    assert.equal(facts.coOrganizer, null);
    assert.equal(facts.contact, null);
  }
});

test("optional coOrganizer and contact reject non-string non-null values", () => {
  for (const field of ["coOrganizer", "contact"]) {
    assertRejected({ ...validInput, [field]: 42 }, field);
  }
});

test("dates reject missing, malformed, impossible, padded, and year-zero values", () => {
  for (const [field, value] of [
    ["startDate", undefined],
    ["startDate", "2026-2-18"],
    ["startDate", "2026-02-30"],
    ["startDate", " 2026-09-18"],
    ["startDate", "0000-01-01"],
    ["endDate", undefined],
    ["endDate", "2026/09/20"],
    ["endDate", "2026-11-31"],
    ["endDate", "2026-09-20 "],
    ["endDate", "0000-01-01"],
  ]) {
    assertRejected({ ...validInput, [field]: value }, field);
  }

  const leapDay = ActivityInputSchema.safeParse({
    ...validInput,
    startDate: "2028-02-29",
    endDate: "2028-02-29",
  });
  assert.equal(leapDay.success, true);
});

test("a reversed date range is rejected at endDate", () => {
  assertRejected(
    { ...validInput, startDate: "2026-09-21", endDate: "2026-09-20" },
    "endDate",
  );
});

test("expectedParticipants normalizes omitted, null, blank, and digit-string values", () => {
  const omitted = { ...validInput };
  delete omitted.expectedParticipants;

  for (const input of [
    omitted,
    { ...validInput, expectedParticipants: null },
    { ...validInput, expectedParticipants: "" },
    { ...validInput, expectedParticipants: " \t " },
  ]) {
    assert.equal(ActivityInputSchema.parse(input).expectedParticipants, null);
  }

  assert.equal(
    ActivityInputSchema.parse({ ...validInput, expectedParticipants: "00250" })
      .expectedParticipants,
    250,
  );
});

test("expectedParticipants rejects non-positive, decimal, exponent, non-digit, and unsafe values", () => {
  for (const value of [
    0,
    -1,
    1.5,
    "0",
    "-1",
    "1.5",
    "1e3",
    "many",
    " 12 ",
    Number.MAX_SAFE_INTEGER + 1,
    String(Number.MAX_SAFE_INTEGER + 1),
    {},
  ]) {
    assertRejected({ ...validInput, expectedParticipants: value }, "expectedParticipants");
  }
});

test("tone and eventStatus accept only exact enum values", () => {
  for (const tone of ["formal", "youthful", "concise"]) {
    assert.equal(ActivityInputSchema.safeParse({ ...validInput, tone }).success, true);
  }
  for (const eventStatus of ["planned", "completed"]) {
    assert.equal(ActivityInputSchema.safeParse({ ...validInput, eventStatus }).success, true);
  }

  for (const tone of [" formal", "formal ", "Formal", "friendly"]) {
    assertRejected({ ...validInput, tone }, "tone");
  }
  for (const eventStatus of [" planned", "completed ", "PLANNED", "cancelled"]) {
    assertRejected({ ...validInput, eventStatus }, "eventStatus");
  }
});

test("safeParse returns structured issues and parse throws ActivityValidationError", () => {
  const result = ActivityInputSchema.safeParse({ ...validInput, title: "" });

  assert.deepEqual(result.success, false);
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

test("parsing does not mutate the caller input", () => {
  const input = {
    ...validInput,
    title: "  Campus Innovation Fair  ",
    expectedParticipants: "250",
  };
  const snapshot = structuredClone(input);

  ActivityInputSchema.parse(input);

  assert.deepEqual(input, snapshot);
});
