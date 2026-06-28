const REQUIRED_FREE_TEXT_FIELDS = ["title", "organizer", "venue", "audience"];
const OPTIONAL_FREE_TEXT_FIELDS = ["coOrganizer", "contact"];
const DATE_FIELDS = ["startDate", "endDate"];
const ALLOWED_TONES = new Set(["formal", "youthful", "concise"]);
const ALLOWED_EVENT_STATUSES = new Set(["planned", "completed"]);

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

function validate(raw) {
  const input = raw !== null && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const issues = [];
  const facts = {};

  for (const field of REQUIRED_FREE_TEXT_FIELDS) {
    const value = typeof input[field] === "string" ? input[field].trim() : "";
    if (!value) {
      issues.push({ path: field, message: `${field} is required` });
    } else {
      facts[field] = value;
    }
  }

  for (const field of OPTIONAL_FREE_TEXT_FIELDS) {
    const value = input[field];
    if (value === undefined || value === null) {
      facts[field] = null;
    } else if (typeof value !== "string") {
      issues.push({ path: field, message: `${field} must be text` });
    } else {
      facts[field] = value.trim() || null;
    }
  }

  for (const field of DATE_FIELDS) {
    const value = input[field];
    if (!isRealIsoDate(value)) {
      issues.push({
        path: field,
        message: `${field} must be a real calendar date in YYYY-MM-DD format`,
      });
    } else {
      facts[field] = value;
    }
  }

  if (facts.startDate && facts.endDate && facts.startDate > facts.endDate) {
    issues.push({ path: "endDate", message: "endDate must be on or after startDate" });
  }

  const participants = input.expectedParticipants;
  if (
    participants === undefined ||
    participants === null ||
    (typeof participants === "string" && participants.trim() === "")
  ) {
    facts.expectedParticipants = null;
  } else {
    const normalized =
      typeof participants === "number"
        ? participants
        : typeof participants === "string" && /^\d+$/.test(participants)
          ? Number(participants)
          : Number.NaN;

    if (!Number.isSafeInteger(normalized) || normalized <= 0) {
      issues.push({
        path: "expectedParticipants",
        message: "expectedParticipants must be a positive integer",
      });
    } else {
      facts.expectedParticipants = normalized;
    }
  }

  const tone = input.tone;
  if (!ALLOWED_TONES.has(tone)) {
    issues.push({ path: "tone", message: "tone must be formal, youthful, or concise" });
  } else {
    facts.tone = tone;
  }

  const eventStatus = input.eventStatus;
  if (!ALLOWED_EVENT_STATUSES.has(eventStatus)) {
    issues.push({ path: "eventStatus", message: "eventStatus must be planned or completed" });
  } else {
    facts.eventStatus = eventStatus;
  }

  if (issues.length > 0) {
    return { issues };
  }

  return {
    data: {
      title: facts.title,
      organizer: facts.organizer,
      coOrganizer: facts.coOrganizer,
      venue: facts.venue,
      startDate: facts.startDate,
      endDate: facts.endDate,
      audience: facts.audience,
      expectedParticipants: facts.expectedParticipants,
      tone: facts.tone,
      eventStatus: facts.eventStatus,
      contact: facts.contact,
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
