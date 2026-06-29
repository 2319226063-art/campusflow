import { TextDecoder } from "node:util";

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
    request.once("end", () => settle({ body: Buffer.concat(chunks, byteLength) }));
    request.once("error", () => settle({ invalid: true }));
    request.once("aborted", () => settle({ invalid: true }));
  });
}

export async function handleExport(request, response, exportBundle) {
  const bodyResult = await readRequestBody(request);
  if (bodyResult.tooLarge) {
    sendJson(response, 413, {
      code: "PAYLOAD_TOO_LARGE",
      message: "导出内容过大，请缩短材料后重试。",
    });
    return;
  }

  let bundle;
  try {
    if (bodyResult.invalid || bodyResult.body.length === 0) {
      throw new SyntaxError("Invalid JSON body");
    }
    bundle = JSON.parse(UTF8_DECODER.decode(bodyResult.body));
    if (bundle === null || typeof bundle !== "object" || Array.isArray(bundle)) {
      throw new SyntaxError("Expected a JSON object");
    }
  } catch {
    sendJson(response, 400, {
      code: "INVALID_EXPORT_INPUT",
      message: "导出内容格式无效，请重新生成材料后再试。",
    });
    return;
  }

  try {
    const document = await exportBundle(bundle);
    if (!Buffer.isBuffer(document) || document.length === 0) {
      throw new TypeError("Exporter returned no document");
    }
    response.statusCode = 200;
    response.setHeader("content-type", "application/msword; charset=utf-8");
    response.setHeader("content-disposition", 'attachment; filename="campusflow-materials.doc"');
    response.setHeader("content-length", String(document.length));
    response.end(document);
  } catch {
    sendJson(response, 400, {
      code: "EXPORT_FAILED",
      message: "Word 导出失败，请先复制页面内容或稍后重试。",
    });
  }
}
