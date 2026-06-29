import test from "node:test";
import assert from "node:assert/strict";

import {
  factsAsInput,
  generationInstructions,
  reviewInstructions,
} from "../src/domain/prompts.js";

test("generation instructions enforce grounding, consistency, and planned-event tense", () => {
  for (const phrase of [
    "不得虚构",
    "嘉宾",
    "参与人数",
    "奖项",
    "费用",
    "效果",
    "规则",
    "结果",
    "待确认",
    "pendingConfirmations",
    "主办方",
    "协办方",
    "受众",
    "日期",
    "时间",
    "地点",
    "新闻稿预案",
    "尚未发生",
    "既成事实",
    "现场效果",
    "DraftBundle",
  ]) {
    assert.match(generationInstructions, new RegExp(phrase));
  }

  for (const section of ["背景", "目标", "受众", "日期", "时间", "地点", "流程", "职责", "风险", "应急"]) {
    assert.match(generationInstructions, new RegExp(section));
  }

  assert.match(generationInstructions, /通知.*参与者.*行动信息/s);
  assert.match(generationInstructions, /新闻稿.*校园新闻.*不得夸大.*空泛/s);
});

test("review instructions require itemized review, complete corrections, and status rules", () => {
  for (const phrase of [
    "逐项",
    "共享事实",
    "冲突",
    "必要信息遗漏",
    "无依据",
    "语气",
    "长度",
    "材料类型",
    "尚未发生",
    "既成事实",
    "现场效果",
    "document",
    "category",
    "severity",
    "message",
    "correction",
    "blocking",
    "needs_revision",
    "pass",
    "完整修订稿",
    "ReviewBundle",
  ]) {
    assert.match(reviewInstructions, new RegExp(phrase));
  }
});

test("review instructions constrain completed-event news to supported past facts", () => {
  assert.match(reviewInstructions, /eventStatus.*completed.*news/s);
  assert.match(reviewInstructions, /completed.*已完成或过去时态/s);
  assert.match(reviewInstructions, /事实卡支持.*活动过程.*结果/s);
  assert.match(reviewInstructions, /不得虚构.*现场效果.*活动成果/s);
});

test("review instructions keep planned revised news in pre-event tense and resolve every issue", () => {
  assert.match(reviewInstructions, /eventStatus.*planned.*revised\.news/s);
  assert.match(reviewInstructions, /新闻稿预案/);
  assert.match(reviewInstructions, /不得使用.*顺利开展.*圆满结束/s);
  assert.match(reviewInstructions, /issues.*revised.*逐项完成/s);
});

test("factsAsInput pretty-prints exact Unicode facts without drafts when omitted", () => {
  const facts = {
    title: "“春日·共读”分享会",
    organizer: "校团委／图书馆",
  };
  const snapshot = structuredClone(facts);

  const result = factsAsInput(facts);

  assert.equal(result, JSON.stringify({ facts }, null, 2));
  assert.deepEqual(JSON.parse(result), { facts });
  assert.match(result, /“春日·共读”分享会/);
  assert.match(result, /校团委／图书馆/);
  assert.deepEqual(facts, snapshot);
});

test("factsAsInput wraps drafts only when they are provided and does not mutate either input", () => {
  const facts = { title: "校园阅读分享会", organizer: "校团委" };
  const drafts = {
    plan: "方案正文",
    notice: "通知正文",
    news: "新闻稿预案",
    pendingConfirmations: ["联系人待确认"],
  };
  const factsSnapshot = structuredClone(facts);
  const draftsSnapshot = structuredClone(drafts);

  const result = factsAsInput(facts, drafts);

  assert.equal(result, JSON.stringify({ facts, drafts }, null, 2));
  assert.deepEqual(JSON.parse(result), { facts, drafts });
  assert.deepEqual(facts, factsSnapshot);
  assert.deepEqual(drafts, draftsSnapshot);
});
