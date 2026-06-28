const DRAFT_KEYS = ["plan", "notice", "news", "pendingConfirmations"];
const REVIEW_ISSUE_KEYS = ["severity", "document", "category", "message", "correction"];
const REVIEW_KEYS = ["status", "issues", "scores", "revised"];
const SCORE_KEYS = ["factConsistency", "completeness", "groundedness"];

const SEVERITIES = new Set(["blocking", "warning", "info"]);
const DOCUMENTS = new Set(["plan", "notice", "news", "all"]);
const CATEGORIES = new Set([
  "missing",
  "conflict",
  "unsupported",
  "tone",
  "length",
  "tense",
]);
const REVIEW_STATUSES = new Set(["pass", "needs_revision"]);

export class OutputValidationError extends Error {
  constructor(issues) {
    super("Invalid structured output");
    this.name = "OutputValidationError";
    this.issues = issues;
  }
}

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function hasOwn(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key);
}

function fieldPath(prefix, field) {
  return prefix ? `${prefix}.${field}` : field;
}

function validateObjectKeys(raw, expectedKeys, prefix, issues) {
  if (!isObject(raw)) {
    issues.push({ path: prefix || "$", message: "must be an object" });
    return false;
  }

  const expected = new Set(expectedKeys);
  for (const key of expectedKeys) {
    if (!hasOwn(raw, key)) {
      issues.push({ path: fieldPath(prefix, key), message: "is required" });
    }
  }
  for (const key of Object.keys(raw)) {
    if (!expected.has(key)) {
      issues.push({ path: fieldPath(prefix, key), message: "is not allowed" });
    }
  }

  return true;
}

function validateText(value, path, issues) {
  if (typeof value !== "string" || value.trim().length === 0) {
    issues.push({ path, message: "must be a nonempty string" });
    return false;
  }
  return true;
}

function validateDraft(raw, prefix = "") {
  const issues = [];
  if (!validateObjectKeys(raw, DRAFT_KEYS, prefix, issues)) {
    return { issues };
  }

  let valid = true;
  for (const field of ["plan", "notice", "news"]) {
    if (hasOwn(raw, field)) {
      valid = validateText(raw[field], fieldPath(prefix, field), issues) && valid;
    } else {
      valid = false;
    }
  }

  let pendingConfirmations;
  if (!hasOwn(raw, "pendingConfirmations")) {
    valid = false;
  } else if (!Array.isArray(raw.pendingConfirmations)) {
    issues.push({
      path: fieldPath(prefix, "pendingConfirmations"),
      message: "must be an array",
    });
    valid = false;
  } else {
    pendingConfirmations = [];
    for (const [index, value] of raw.pendingConfirmations.entries()) {
      const path = `${fieldPath(prefix, "pendingConfirmations")}[${index}]`;
      if (validateText(value, path, issues)) {
        pendingConfirmations.push(value);
      } else {
        valid = false;
      }
    }
  }

  if (!valid || issues.length > 0) {
    return { issues };
  }

  return {
    data: {
      plan: raw.plan,
      notice: raw.notice,
      news: raw.news,
      pendingConfirmations,
    },
  };
}

function validateReviewIssue(raw, prefix = "") {
  const issues = [];
  if (!validateObjectKeys(raw, REVIEW_ISSUE_KEYS, prefix, issues)) {
    return { issues };
  }

  if (hasOwn(raw, "severity") && !SEVERITIES.has(raw.severity)) {
    issues.push({
      path: fieldPath(prefix, "severity"),
      message: "must be blocking, warning, or info",
    });
  }
  if (hasOwn(raw, "document") && !DOCUMENTS.has(raw.document)) {
    issues.push({
      path: fieldPath(prefix, "document"),
      message: "must be plan, notice, news, or all",
    });
  }
  if (hasOwn(raw, "category") && !CATEGORIES.has(raw.category)) {
    issues.push({
      path: fieldPath(prefix, "category"),
      message: "must be missing, conflict, unsupported, tone, length, or tense",
    });
  }
  for (const field of ["message", "correction"]) {
    if (hasOwn(raw, field)) {
      validateText(raw[field], fieldPath(prefix, field), issues);
    }
  }

  if (issues.length > 0) {
    return { issues };
  }

  return {
    data: {
      severity: raw.severity,
      document: raw.document,
      category: raw.category,
      message: raw.message,
      correction: raw.correction,
    },
  };
}

function validateReview(raw) {
  const issues = [];
  if (!validateObjectKeys(raw, REVIEW_KEYS, "", issues)) {
    return { issues };
  }

  if (hasOwn(raw, "status") && !REVIEW_STATUSES.has(raw.status)) {
    issues.push({ path: "status", message: "must be pass or needs_revision" });
  }

  const issueCopies = [];
  if (hasOwn(raw, "issues")) {
    if (!Array.isArray(raw.issues)) {
      issues.push({ path: "issues", message: "must be an array" });
    } else {
      for (const [index, issue] of raw.issues.entries()) {
        const result = validateReviewIssue(issue, `issues[${index}]`);
        if (result.issues) {
          issues.push(...result.issues);
        } else {
          issueCopies.push(result.data);
        }
      }
    }
  }

  let scores;
  if (hasOwn(raw, "scores")) {
    const scoreIssues = [];
    if (validateObjectKeys(raw.scores, SCORE_KEYS, "scores", scoreIssues)) {
      scores = {};
      for (const field of SCORE_KEYS) {
        if (!hasOwn(raw.scores, field)) {
          continue;
        }
        const value = raw.scores[field];
        if (!Number.isInteger(value) || value < 0 || value > 100) {
          scoreIssues.push({
            path: fieldPath("scores", field),
            message: "must be an integer from 0 to 100",
          });
        } else {
          scores[field] = value;
        }
      }
    }
    issues.push(...scoreIssues);
  }

  let revised;
  if (hasOwn(raw, "revised")) {
    const result = validateDraft(raw.revised, "revised");
    if (result.issues) {
      issues.push(...result.issues);
    } else {
      revised = result.data;
    }
  }

  if (issues.length > 0) {
    return { issues };
  }

  return {
    data: {
      status: raw.status,
      issues: issueCopies,
      scores,
      revised,
    },
  };
}

export const DraftBundleSchema = {
  safeParse(raw) {
    const result = validateDraft(raw);
    if (result.issues) {
      return { success: false, error: new OutputValidationError(result.issues) };
    }
    return { success: true, data: result.data };
  },

  parse(raw) {
    const result = DraftBundleSchema.safeParse(raw);
    if (!result.success) {
      throw result.error;
    }
    return result.data;
  },
};

export const ReviewIssueSchema = {
  safeParse(raw) {
    const result = validateReviewIssue(raw);
    if (result.issues) {
      return { success: false, error: new OutputValidationError(result.issues) };
    }
    return { success: true, data: result.data };
  },

  parse(raw) {
    const result = ReviewIssueSchema.safeParse(raw);
    if (!result.success) {
      throw result.error;
    }
    return result.data;
  },
};

export const ReviewBundleSchema = {
  safeParse(raw) {
    const result = validateReview(raw);
    if (result.issues) {
      return { success: false, error: new OutputValidationError(result.issues) };
    }
    return { success: true, data: result.data };
  },

  parse(raw) {
    const result = ReviewBundleSchema.safeParse(raw);
    if (!result.success) {
      throw result.error;
    }
    return result.data;
  },
};
