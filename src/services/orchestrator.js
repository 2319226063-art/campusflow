import { buildCanonicalFacts } from "../domain/activity.js";

async function callWithOneRetry(call) {
  try {
    return await call(false);
  } catch (error) {
    if (error?.retryable !== true) {
      throw error;
    }
    return call(true);
  }
}

export async function runCampusFlow(rawInput, gateway) {
  const facts = buildCanonicalFacts(rawInput);
  const drafts = await callWithOneRetry((retry) => gateway.generate(facts, retry));
  const review = await callWithOneRetry((retry) => gateway.review(facts, drafts, retry));

  return { facts, drafts, review, final: review.revised };
}
