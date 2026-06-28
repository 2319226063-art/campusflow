import { DraftBundleSchema, ReviewBundleSchema } from "../domain/outputs.js";
import {
  factsAsInput,
  generationInstructions,
  reviewInstructions,
} from "../domain/prompts.js";

const DEFAULT_ENDPOINT = "https://api.openai.com/v1/responses";
const RETRY_INSTRUCTION = "重试时请仅纠正输出格式，并严格返回符合合同的 JSON。";

const stringDocument = { type: "string", minLength: 1, pattern: "\\S" };
const draftSchema = {
  type: "object",
  properties: {
    plan: stringDocument,
    notice: stringDocument,
    news: stringDocument,
    pendingConfirmations: {
      type: "array",
      items: stringDocument,
    },
  },
  required: ["plan", "notice", "news", "pendingConfirmations"],
  additionalProperties: false,
};

const reviewSchema = {
  type: "object",
  properties: {
    status: { type: "string", enum: ["pass", "needs_revision"] },
    issues: {
      type: "array",
      items: {
        type: "object",
        properties: {
          severity: { type: "string", enum: ["blocking", "warning", "info"] },
          document: { type: "string", enum: ["plan", "notice", "news", "all"] },
          category: {
            type: "string",
            enum: ["missing", "conflict", "unsupported", "tone", "length", "tense"],
          },
          message: stringDocument,
          correction: stringDocument,
        },
        required: ["severity", "document", "category", "message", "correction"],
        additionalProperties: false,
      },
    },
    scores: {
      type: "object",
      properties: {
        factConsistency: { type: "integer", minimum: 0, maximum: 100 },
        completeness: { type: "integer", minimum: 0, maximum: 100 },
        groundedness: { type: "integer", minimum: 0, maximum: 100 },
      },
      required: ["factConsistency", "completeness", "groundedness"],
      additionalProperties: false,
    },
    revised: draftSchema,
  },
  required: ["status", "issues", "scores", "revised"],
  additionalProperties: false,
};

export class OpenAIGatewayError extends Error {
  constructor(message, { code, status, retryable }) {
    super(message);
    this.name = "OpenAIGatewayError";
    this.code = code;
    if (status !== undefined) {
      this.status = status;
    }
    this.retryable = retryable;
  }
}

function configurationError(message) {
  return new OpenAIGatewayError(message, {
    code: "invalid_configuration",
    retryable: false,
  });
}

function responseError(message, code, retryable = true) {
  return new OpenAIGatewayError(message, { code, retryable });
}

function isRetryableStatus(status) {
  return status === 408
    || status === 409
    || status === 429
    || (status >= 500 && status <= 599);
}

export class OpenAIGateway {
  #apiKey;

  constructor({ apiKey, model, fetchImpl = globalThis.fetch, endpoint = DEFAULT_ENDPOINT }) {
    if (typeof apiKey !== "string" || !apiKey.trim()) {
      throw configurationError("OpenAI API key is required");
    }
    if (typeof model !== "string" || !model.trim()) {
      throw configurationError("OpenAI model is required");
    }
    if (typeof fetchImpl !== "function") {
      throw configurationError("A fetch implementation is required");
    }
    if (typeof endpoint !== "string" || !endpoint.trim()) {
      throw configurationError("OpenAI endpoint is required");
    }
    let endpointUrl;
    try {
      endpointUrl = new URL(endpoint.trim());
    } catch {
      throw configurationError("OpenAI endpoint must be a valid HTTPS URL");
    }
    if (endpointUrl.protocol !== "https:") {
      throw configurationError("OpenAI endpoint must use HTTPS");
    }

    this.#apiKey = apiKey.trim();
    this.model = model.trim();
    this.fetchImpl = fetchImpl;
    this.endpoint = endpointUrl.toString();
  }

  generate(facts, retry = false) {
    return this.#request({
      instructions: generationInstructions,
      input: factsAsInput(facts),
      formatName: "campus_material_drafts",
      schema: draftSchema,
      outputSchema: DraftBundleSchema,
      retry,
    });
  }

  review(facts, drafts, retry = false) {
    return this.#request({
      instructions: reviewInstructions,
      input: factsAsInput(facts, drafts),
      formatName: "campus_material_review",
      schema: reviewSchema,
      outputSchema: ReviewBundleSchema,
      retry,
    });
  }

  async #request({ instructions, input, formatName, schema, outputSchema, retry }) {
    const body = {
      model: this.model,
      instructions: retry ? `${instructions}\n\n${RETRY_INSTRUCTION}` : instructions,
      input,
      text: {
        format: {
          type: "json_schema",
          name: formatName,
          schema,
          strict: true,
        },
      },
    };

    let response;
    try {
      response = await this.fetchImpl(this.endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.#apiKey}`,
        },
        body: JSON.stringify(body),
      });
    } catch {
      throw new OpenAIGatewayError("OpenAI request could not be completed", {
        code: "network_error",
        retryable: true,
      });
    }

    if (!response.ok) {
      throw new OpenAIGatewayError("OpenAI request returned an HTTP error", {
        code: "http_error",
        status: response.status,
        retryable: isRetryableStatus(response.status),
      });
    }

    let payload;
    try {
      payload = await response.json();
    } catch {
      throw responseError("OpenAI response was not valid JSON", "response_json_error");
    }

    switch (payload?.status) {
      case "completed":
        break;
      case "incomplete":
        if (payload.incomplete_details?.reason === "content_filter") {
          throw responseError("OpenAI response was blocked by content filtering", "content_filter", false);
        }
        throw responseError("OpenAI response was incomplete", "incomplete_response");
      case "queued":
      case "in_progress":
        throw responseError("OpenAI response was not complete", "non_terminal_response");
      case "failed":
        throw responseError("OpenAI response failed", "failed_response");
      case "cancelled":
        throw responseError("OpenAI response was cancelled", "cancelled_response", false);
      default:
        throw responseError("OpenAI response status was invalid", "invalid_response_status");
    }

    const messages = Array.isArray(payload?.output)
      ? payload.output.filter((item) => item?.type === "message")
      : [];
    if (messages.length === 0) {
      throw responseError("OpenAI response did not include a message", "missing_message");
    }

    const content = messages.flatMap((message) => (
      Array.isArray(message.content) ? message.content : []
    ));
    if (content.some((item) => item?.type === "refusal")) {
      throw new OpenAIGatewayError("OpenAI refused the request", {
        code: "refusal",
        retryable: false,
      });
    }

    const outputText = content.find(
      (item) => item?.type === "output_text" && typeof item.text === "string",
    );
    if (!outputText) {
      throw responseError("OpenAI response did not include output text", "missing_output_text");
    }

    let rawOutput;
    try {
      rawOutput = JSON.parse(outputText.text);
    } catch {
      throw responseError("OpenAI output text was not valid JSON", "invalid_output_json");
    }

    const parsed = outputSchema.safeParse(rawOutput);
    if (!parsed.success) {
      throw responseError(
        "OpenAI output did not match the required structure",
        "invalid_structured_output",
      );
    }
    return parsed.data;
  }
}

export function createOpenAIGateway(config, fetchImpl = globalThis.fetch) {
  return new OpenAIGateway({
    apiKey: config.apiKey,
    model: config.model,
    fetchImpl,
  });
}
