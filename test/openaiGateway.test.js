import test from "node:test";
import assert from "node:assert/strict";

import {
  OpenAIGateway,
  OpenAIGatewayError,
  createOpenAIGateway,
} from "../src/services/openaiGateway.js";
import {
  factsAsInput,
  generationInstructions,
  reviewInstructions,
} from "../src/domain/prompts.js";

const SECRET = "sk-sample-secret";
const facts = { title: "Campus reading event", eventStatus: "planned" };
const validDraft = {
  plan: "Complete plan",
  notice: "Complete notice",
  news: "Complete news draft",
  pendingConfirmations: ["Contact person pending"],
};
const validReview = {
  status: "needs_revision",
  issues: [
    {
      severity: "warning",
      document: "notice",
      category: "missing",
      message: "A contact is missing",
      correction: "Mark the contact as pending",
    },
  ],
  scores: { factConsistency: 95, completeness: 80, groundedness: 100 },
  revised: validDraft,
};

function responseWith(payload, { ok = true, status = 200 } = {}) {
  return { ok, status, async json() { return payload; } };
}

function completedOutput(value, contentPrefix = []) {
  return {
    status: "completed",
    output: [
      {
        type: "message",
        content: [...contentPrefix, { type: "output_text", text: JSON.stringify(value) }],
      },
    ],
  };
}

function recordingFetch(responses) {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    const response = responses[calls.length - 1];
    return typeof response === "function" ? response() : response;
  };
  return { calls, fetchImpl };
}

function assertStrictObjects(schema) {
  if (schema.type === "object") {
    assert.equal(schema.additionalProperties, false);
    assert.deepEqual([...schema.required].sort(), Object.keys(schema.properties).sort());
    for (const property of Object.values(schema.properties)) {
      assertStrictObjects(property);
    }
  } else if (schema.type === "array") {
    assertStrictObjects(schema.items);
  }
}

function assertNonblankStringSchema(schema) {
  assert.equal(schema.type, "string");
  assert.equal(schema.minLength, 1);
  assert.equal(schema.pattern, "\\S");
}

function assertSafeError(error, expected) {
  assert.ok(error instanceof OpenAIGatewayError);
  assert.equal(error.code, expected.code);
  assert.equal(error.retryable, expected.retryable);
  if (expected.status === undefined) {
    assert.equal(Object.hasOwn(error, "status"), false);
  } else {
    assert.equal(error.status, expected.status);
  }
  const exposed = `${error.message} ${JSON.stringify(error)}`;
  assert.doesNotMatch(exposed, new RegExp(SECRET));
  for (const key of ["apiKey", "headers", "requestBody", "rawResponse"]) {
    assert.equal(Object.hasOwn(error, key), false);
  }
  return true;
}

test("generate sends one strict Responses API request and parses a draft", async () => {
  const { calls, fetchImpl } = recordingFetch([responseWith(completedOutput(validDraft))]);
  const gateway = new OpenAIGateway({ apiKey: SECRET, model: "test-model", fetchImpl });

  assert.deepEqual(await gateway.generate(facts), validDraft);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.openai.com/v1/responses");
  assert.equal(calls[0].options.method, "POST");
  assert.deepEqual(calls[0].options.headers, {
    "Content-Type": "application/json",
    Authorization: `Bearer ${SECRET}`,
  });

  const body = JSON.parse(calls[0].options.body);
  assert.equal(body.model, "test-model");
  assert.equal(body.instructions, generationInstructions);
  assert.equal(body.input, factsAsInput(facts));
  assert.equal(body.text.format.type, "json_schema");
  assert.equal(body.text.format.name, "campus_material_drafts");
  assert.equal(body.text.format.strict, true);
  assertStrictObjects(body.text.format.schema);
  for (const field of ["plan", "notice", "news"]) {
    assertNonblankStringSchema(body.text.format.schema.properties[field]);
  }
  assertNonblankStringSchema(body.text.format.schema.properties.pendingConfirmations.items);
});

test("gateway serialization never exposes its API key while requests stay authorized", async () => {
  const { calls, fetchImpl } = recordingFetch([responseWith(completedOutput(validDraft))]);
  const gateway = new OpenAIGateway({ apiKey: SECRET, model: "test-model", fetchImpl });

  for (const serialized of [
    JSON.stringify(Object.keys(gateway)),
    JSON.stringify(gateway),
    JSON.stringify({ ...gateway }),
  ]) {
    assert.doesNotMatch(serialized, new RegExp(SECRET));
  }

  await gateway.generate(facts);

  assert.equal(calls[0].options.headers.Authorization, `Bearer ${SECRET}`);
});

test("review sends drafts as input with its exact strict schema and parses the result", async () => {
  const { calls, fetchImpl } = recordingFetch([responseWith(completedOutput(validReview))]);
  const gateway = createOpenAIGateway({ apiKey: SECRET, model: "review-model" }, fetchImpl);

  assert.ok(gateway instanceof OpenAIGateway);
  assert.deepEqual(await gateway.review(facts, validDraft), validReview);
  assert.equal(calls.length, 1);

  const body = JSON.parse(calls[0].options.body);
  assert.equal(body.instructions, reviewInstructions);
  assert.equal(body.input, factsAsInput(facts, validDraft));
  assert.equal(body.text.format.name, "campus_material_review");
  assert.equal(body.text.format.strict, true);
  assertStrictObjects(body.text.format.schema);
  const issue = body.text.format.schema.properties.issues.items;
  assert.deepEqual(issue.properties.severity.enum, ["blocking", "warning", "info"]);
  assert.deepEqual(issue.properties.document.enum, ["plan", "notice", "news", "all"]);
  assert.deepEqual(issue.properties.category.enum, ["missing", "conflict", "unsupported", "tone", "length", "tense"]);
  assertNonblankStringSchema(issue.properties.message);
  assertNonblankStringSchema(issue.properties.correction);
  assert.deepEqual(body.text.format.schema.properties.status.enum, ["pass", "needs_revision"]);
  for (const score of Object.values(body.text.format.schema.properties.scores.properties)) {
    assert.deepEqual({ type: score.type, minimum: score.minimum, maximum: score.maximum }, {
      type: "integer",
      minimum: 0,
      maximum: 100,
    });
  }
  const revised = body.text.format.schema.properties.revised;
  for (const field of ["plan", "notice", "news"]) {
    assertNonblankStringSchema(revised.properties[field]);
  }
  assertNonblankStringSchema(revised.properties.pendingConfirmations.items);
});

test("finds output_text anywhere in message content", async () => {
  const payload = completedOutput(validDraft, [{ type: "annotation", text: "ignored" }]);
  const gateway = new OpenAIGateway({
    apiKey: SECRET,
    model: "test-model",
    fetchImpl: async () => responseWith(payload),
  });

  assert.deepEqual(await gateway.generate(facts), validDraft);
});

test("parses a successful native Response object", {
  skip: typeof Response !== "function",
}, async () => {
  const response = new Response(JSON.stringify(completedOutput(validDraft)), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
  const gateway = new OpenAIGateway({
    apiKey: SECRET,
    model: "test-model",
    fetchImpl: async () => response,
  });

  assert.deepEqual(await gateway.generate(facts), validDraft);
});

test("adds a format-correction instruction only for retry calls", async () => {
  const { calls, fetchImpl } = recordingFetch([
    responseWith(completedOutput(validDraft)),
    responseWith(completedOutput(validDraft)),
    responseWith(completedOutput(validReview)),
    responseWith(completedOutput(validReview)),
  ]);
  const gateway = new OpenAIGateway({ apiKey: SECRET, model: "test-model", fetchImpl });

  await gateway.generate(facts, false);
  await gateway.generate(facts, true);
  await gateway.review(facts, validDraft, false);
  await gateway.review(facts, validDraft, true);

  const instructions = calls.map((call) => JSON.parse(call.options.body).instructions);
  assert.equal(instructions[0], generationInstructions);
  assert.notEqual(instructions[1], generationInstructions);
  assert.ok(instructions[1].startsWith(generationInstructions));
  assert.match(instructions[1], /\u683c\u5f0f/);
  assert.equal(instructions[2], reviewInstructions);
  assert.notEqual(instructions[3], reviewInstructions);
  assert.ok(instructions[3].startsWith(reviewInstructions));
  assert.match(instructions[3], /\u683c\u5f0f/);
});

test("HTTP errors expose only safe status and retryability", async () => {
  for (const [status, retryable] of [[400, false], [408, true], [409, true], [429, true], [500, true]]) {
    const gateway = new OpenAIGateway({
      apiKey: SECRET,
      model: "test-model",
      fetchImpl: async () => responseWith({ upstream: SECRET }, { ok: false, status }),
    });

    await assert.rejects(
      gateway.generate(facts),
      (error) => assertSafeError(error, { code: "http_error", status, retryable }),
    );
  }
});

test("network rejection becomes a safe retryable error", async () => {
  const gateway = new OpenAIGateway({
    apiKey: SECRET,
    model: "test-model",
    fetchImpl: async () => { throw new Error(`network failed for ${SECRET}`); },
  });

  await assert.rejects(
    gateway.generate(facts),
    (error) => assertSafeError(error, { code: "network_error", retryable: true }),
  );
});

test("refusal is non-retryable even when output text is also present", async () => {
  const payload = completedOutput(validDraft, [{ type: "refusal", refusal: `no ${SECRET}` }]);
  const gateway = new OpenAIGateway({
    apiKey: SECRET,
    model: "test-model",
    fetchImpl: async () => responseWith(payload),
  });

  await assert.rejects(
    gateway.generate(facts),
    (error) => assertSafeError(error, { code: "refusal", retryable: false }),
  );
});

test("incomplete responses are retryable and do not parse partial output", async () => {
  const payload = { ...completedOutput(validDraft), status: "incomplete" };
  const gateway = new OpenAIGateway({
    apiKey: SECRET,
    model: "test-model",
    fetchImpl: async () => responseWith(payload),
  });

  await assert.rejects(
    gateway.generate(facts),
    (error) => assertSafeError(error, { code: "incomplete_response", retryable: true }),
  );
});

test("provider response status must be completed before output is consumed", async (t) => {
  const validLookingOutput = completedOutput(validDraft).output;
  const cases = [
    [
      "incomplete content filter",
      { status: "incomplete", incomplete_details: { reason: "content_filter" } },
      "content_filter",
      false,
    ],
    [
      "incomplete max output tokens",
      { status: "incomplete", incomplete_details: { reason: "max_output_tokens" } },
      "incomplete_response",
      true,
    ],
    [
      "incomplete unknown reason",
      { status: "incomplete", incomplete_details: { reason: "provider_specific" } },
      "incomplete_response",
      true,
    ],
    ["queued", { status: "queued" }, "non_terminal_response", true],
    ["in progress", { status: "in_progress" }, "non_terminal_response", true],
    ["failed", { status: "failed", error: { message: SECRET } }, "failed_response", true],
    ["cancelled", { status: "cancelled" }, "cancelled_response", false],
    ["missing", {}, "invalid_response_status", true],
    ["unknown", { status: "provider_specific" }, "invalid_response_status", true],
  ];

  for (const [name, statusFields, code, retryable] of cases) {
    await t.test(name, async () => {
      const gateway = new OpenAIGateway({
        apiKey: SECRET,
        model: "test-model",
        fetchImpl: async () => responseWith({ ...statusFields, output: validLookingOutput }),
      });

      await assert.rejects(
        gateway.generate(facts),
        (error) => assertSafeError(error, { code, retryable }),
      );
    });
  }
});

test("response JSON parse failures are retryable and safe", async () => {
  const gateway = new OpenAIGateway({
    apiKey: SECRET,
    model: "test-model",
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      async json() { throw new SyntaxError(`bad response ${SECRET}`); },
    }),
  });

  await assert.rejects(
    gateway.generate(facts),
    (error) => assertSafeError(error, { code: "response_json_error", retryable: true }),
  );
});

test("missing message and missing output text have distinct retryable errors", async () => {
  const cases = [
    [{ status: "completed", output: [{ type: "reasoning" }] }, "missing_message"],
    [{ status: "completed", output: [{ type: "message", content: [{ type: "annotation" }] }] }, "missing_output_text"],
  ];

  for (const [payload, code] of cases) {
    const gateway = new OpenAIGateway({
      apiKey: SECRET,
      model: "test-model",
      fetchImpl: async () => responseWith(payload),
    });
    await assert.rejects(
      gateway.generate(facts),
      (error) => assertSafeError(error, { code, retryable: true }),
    );
  }
});

test("invalid output JSON is a safe retryable error", async () => {
  const payload = {
    status: "completed",
    output: [{ type: "message", content: [{ type: "output_text", text: `{${SECRET}` }] }],
  };
  const gateway = new OpenAIGateway({
    apiKey: SECRET,
    model: "test-model",
    fetchImpl: async () => responseWith(payload),
  });

  await assert.rejects(
    gateway.generate(facts),
    (error) => assertSafeError(error, { code: "invalid_output_json", retryable: true }),
  );
});

test("Task 3 schema-invalid output is a safe retryable error", async () => {
  const invalidDraft = { ...validDraft, plan: "", extra: SECRET };
  const gateway = new OpenAIGateway({
    apiKey: SECRET,
    model: "test-model",
    fetchImpl: async () => responseWith(completedOutput(invalidDraft)),
  });

  await assert.rejects(
    gateway.generate(facts),
    (error) => assertSafeError(error, { code: "invalid_structured_output", retryable: true }),
  );
});

test("constructor rejects missing dependencies without echoing supplied values", () => {
  for (const options of [
    { apiKey: "", model: "model", fetchImpl: async () => {} },
    { apiKey: SECRET, model: "", fetchImpl: async () => {} },
    { apiKey: SECRET, model: "model", fetchImpl: null },
  ]) {
    assert.throws(
      () => new OpenAIGateway(options),
      (error) => assertSafeError(error, { code: "invalid_configuration", retryable: false }),
    );
  }
});

test("constructor rejects blank, non-string, malformed, and non-HTTPS endpoints", () => {
  for (const endpoint of ["", "   ", 42, "not a URL", "http://example.test/responses"]) {
    assert.throws(
      () => new OpenAIGateway({
        apiKey: SECRET,
        model: "model",
        fetchImpl: async () => {},
        endpoint,
      }),
      (error) => assertSafeError(error, { code: "invalid_configuration", retryable: false }),
    );
  }
});

test("constructor trims a supplied endpoint", async () => {
  const { calls, fetchImpl } = recordingFetch([responseWith(completedOutput(validDraft))]);
  const gateway = new OpenAIGateway({
    apiKey: SECRET,
    model: "model",
    fetchImpl,
    endpoint: "  https://example.test/responses  ",
  });

  await gateway.generate(facts);

  assert.equal(calls[0].url, "https://example.test/responses");
});
