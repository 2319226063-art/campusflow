const SHARED_FACT_FIELDS = ["organizer", "date", "time", "location"];
const DOCUMENT_FIELDS = ["plan", "notice", "news"];

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function normalized(value) {
  return String(value)
    .normalize("NFKC")
    .toLocaleLowerCase("zh-CN")
    .replace(/[\s，。、“”‘’；;：:·•（）()\[\]【】/\\_.\-–—]/g, "");
}

function dateVariants(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return [value];
  }
  const [, year, paddedMonth, paddedDay] = match;
  const month = String(Number(paddedMonth));
  const day = String(Number(paddedDay));
  return [
    `${year}-${paddedMonth}-${paddedDay}`,
    `${year}/${paddedMonth}/${paddedDay}`,
    `${year}.${paddedMonth}.${paddedDay}`,
    `${year}-${month}-${day}`,
    `${year}/${month}/${day}`,
    `${year}.${month}.${day}`,
    `${year}年${paddedMonth}月${paddedDay}日`,
    `${year}年${month}月${day}日`,
  ];
}

function documentContains(field, value, document) {
  if (field === "date") {
    return dateVariants(value).some((variant) => document.includes(variant));
  }
  return normalized(document).includes(normalized(value));
}

export function calculateFactConsistency(facts, final) {
  if (!isRecord(facts) || !isRecord(final)) {
    throw new TypeError("Invalid metric input");
  }
  for (const field of SHARED_FACT_FIELDS) {
    if (typeof facts[field] !== "string" || facts[field].trim().length === 0) {
      throw new TypeError("Invalid metric input");
    }
  }
  for (const field of DOCUMENT_FIELDS) {
    if (typeof final[field] !== "string" || final[field].trim().length === 0) {
      throw new TypeError("Invalid metric input");
    }
  }

  const checks = SHARED_FACT_FIELDS.flatMap((field) => (
    DOCUMENT_FIELDS.map((documentField) => (
      documentContains(field, facts[field], final[documentField])
    ))
  ));
  const matched = checks.filter(Boolean).length;
  return Math.round((matched / checks.length) * 100);
}
