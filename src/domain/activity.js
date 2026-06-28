const REQUIRED_TEXT_FIELDS = [
  "title",
  "purpose",
  "organizer",
  "audience",
  "time",
  "location",
];
const OPTIONAL_TEXT_FIELDS = ["coorganizer", "agenda", "registration", "notes"];
const ALLOWED_TONES = new Set(["正式", "亲切", "简洁"]);
const ALLOWED_EVENT_STATUSES = new Set(["planned", "completed"]);
const LENGTH_LIMITS = {
  plan: [300, 3000],
  notice: [150, 1200],
  news: [300, 2000],
};

export class ActivityValidationError extends Error {
  constructor(issues) {
    super("Invalid activity input");
    this.name = "ActivityValidationError";
    this.issues = issues;
  }
}

function isRealIsoDate(value) {
  if (typeof value !== "string") {
    return false;
  }

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return false;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysByMonth = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

  return year >= 1 && month >= 1 && month <= 12 && day >= 1 && day <= daysByMonth[month - 1];
}

function normalizeLength(value) {
  if (typeof value === "number") {
    return Number.isSafeInteger(value) ? value : null;
  }

  if (typeof value === "string") {
    const digits = value.trim();
    if (/^\d+$/.test(digits)) {
      const number = Number(digits);
      return Number.isSafeInteger(number) ? number : null;
    }
  }

  return null;
}

function validate(raw) {
  const input = raw !== null && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const issues = [];
  const facts = {};

  for (const field of REQUIRED_TEXT_FIELDS) {
    const value = typeof input[field] === "string" ? input[field].trim() : "";
    if (!value) {
      issues.push({ path: field, message: `${field} is required` });
    } else {
      facts[field] = value;
    }
  }

  for (const field of OPTIONAL_TEXT_FIELDS) {
    const value = input[field];
    if (value === undefined || value === null) {
      facts[field] = null;
    } else if (typeof value !== "string") {
      issues.push({ path: field, message: `${field} must be text` });
    } else {
      facts[field] = value.trim() || null;
    }
  }

  const date = input.date;
  if (!isRealIsoDate(date)) {
    issues.push({
      path: "date",
      message: "date must be a real calendar date in YYYY-MM-DD format",
    });
  } else {
    facts.date = date;
  }

  const tone = input.tone;
  if (!ALLOWED_TONES.has(tone)) {
    issues.push({ path: "tone", message: "tone must be 正式, 亲切, or 简洁" });
  } else {
    facts.tone = tone;
  }

  const eventStatus = input.eventStatus;
  if (!ALLOWED_EVENT_STATUSES.has(eventStatus)) {
    issues.push({ path: "eventStatus", message: "eventStatus must be planned or completed" });
  } else {
    facts.eventStatus = eventStatus;
  }

  const lengths = input.lengths;
  if (lengths === null || typeof lengths !== "object" || Array.isArray(lengths)) {
    issues.push({ path: "lengths", message: "lengths must be an object" });
  } else {
    facts.lengths = {};
    for (const [field, [minimum, maximum]] of Object.entries(LENGTH_LIMITS)) {
      const value = normalizeLength(lengths[field]);
      if (value === null || value < minimum || value > maximum) {
        issues.push({
          path: `lengths.${field}`,
          message: `lengths.${field} must be an integer from ${minimum} to ${maximum}`,
        });
      } else {
        facts.lengths[field] = value;
      }
    }
  }

  if (issues.length > 0) {
    return { issues };
  }

  return {
    data: {
      title: facts.title,
      purpose: facts.purpose,
      organizer: facts.organizer,
      coorganizer: facts.coorganizer,
      audience: facts.audience,
      date: facts.date,
      time: facts.time,
      location: facts.location,
      agenda: facts.agenda,
      registration: facts.registration,
      notes: facts.notes,
      tone: facts.tone,
      eventStatus: facts.eventStatus,
      lengths: facts.lengths,
    },
  };
}

export const ActivityInputSchema = {
  safeParse(raw) {
    const result = validate(raw);
    if (result.issues) {
      return {
        success: false,
        error: new ActivityValidationError(result.issues),
      };
    }

    return { success: true, data: result.data };
  },

  parse(raw) {
    const result = ActivityInputSchema.safeParse(raw);
    if (!result.success) {
      throw result.error;
    }

    return result.data;
  },
};

export function buildCanonicalFacts(raw) {
  return ActivityInputSchema.parse(raw);
}
