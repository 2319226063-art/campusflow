import { TextDecoder } from "node:util";

import { ActivityValidationError } from "../domain/activity.js";

const BODY_LIMIT = 65536;
const UTF8_DECODER = new TextDecoder("utf-8", { fatal: true });

function sendJson(response, statusCode, payload) {
  response.statusCode = statusCode;
  response.setHeader("content-type", "application/json; charset=utf-8");
  response.end(JSON.stringify(payload));
}

function readRequestBody(request) {
  return new Promise((resolve) => {
    const chunks = [];
    let byteLength = 0;
    let settled = false;

    function settle(result) {
      if (!settled) {
        settled = true;
        resolve(result);
      }
    }

    request.on("data", (chunk) => {
      if (settled) {
        return;
      }

      byteLength += chunk.length;
      if (byteLength > BODY_LIMIT) {
        chunks.length = 0;
        settle({ tooLarge: true });
        request.resume();
        return;
      }
      chunks.push(chunk);
    });
    request.once("end", () => {
      settle({ body: Buffer.concat(chunks, byteLength) });
    });
    request.once("error", () => {
      settle({ invalid: true });
    });
    request.once("aborted", () => {
      settle({ invalid: true });
    });
  });
}

function safeIssues(error) {
  if (!Array.isArray(error.issues)) {
    return [];
  }

  return error.issues.flatMap((issue) => (
    issue
      && typeof issue.path === "string"
      && typeof issue.message === "string"
      ? [{ path: issue.path, message: issue.message }]
      : []
  ));
}

export async function handleGeneration(request, response, runWorkflow) {
  const bodyResult = await readRequestBody(request);
  if (bodyResult.tooLarge) {
    sendJson(response, 413, {
      code: "PAYLOAD_TOO_LARGE",
      message: "请求内容过大，请缩小后重试。",
    });
    return;
  }

  let input;
  try {
    if (bodyResult.invalid || bodyResult.body.length === 0) {
      throw new SyntaxError("Invalid JSON body");
    }
    input = JSON.parse(UTF8_DECODER.decode(bodyResult.body));
    if (input === null || typeof input !== "object" || Array.isArray(input)) {
      throw new SyntaxError("Expected a JSON object");
    }
  } catch {
    sendJson(response, 400, {
      code: "INVALID_JSON",
      message: "请求内容必须是有效的JSON对象。",
    });
    return;
  }

  try {
    const result = await runWorkflow(input);
    sendJson(response, 200, result);
  } catch (error) {
    if (error instanceof ActivityValidationError) {
      sendJson(response, 400, {
        code: "INVALID_ACTIVITY_INPUT",
        message: "请检查必填项和日期、字数格式。",
        issues: safeIssues(error),
      });
      return;
    }

    sendJson(response, 502, {
      code: "GENERATION_FAILED",
      message: "AI生成或审核失败，请稍后重试。",
    });
  }
}
