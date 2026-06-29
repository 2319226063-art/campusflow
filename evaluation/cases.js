const baseActivity = {
  title: "校园旧物交换活动",
  purpose: "促进校园闲置物品循环利用，倡导节约、共享与低碳生活",
  organizer: "西南科技大学学生会",
  coorganizer: "青年志愿者协会",
  audience: "全校在校学生",
  date: "2026-09-18",
  time: "14:00—17:00",
  location: "东八演播大厅外广场",
  agenda: "13:30签到与物品登记；14:00旧物展示；14:30自由交换；16:40整理场地",
  registration: "无需提前报名，参与者携带可正常使用的闲置物品现场登记",
  notes: "食品、药品及存在安全风险的物品不得参与交换",
  tone: "正式",
  eventStatus: "planned",
  lengths: { plan: 900, notice: 350, news: 600 },
};

function activityCase(id, changes = {}) {
  return {
    id,
    input: {
      ...baseActivity,
      ...changes,
      lengths: { ...baseActivity.lengths, ...(changes.lengths ?? {}) },
    },
  };
}

export const evaluationCases = [
  activityCase("C01-standard-planned"),
  activityCase("C02-completed-event", {
    eventStatus: "completed",
    notes: "活动已按计划完成物品登记、旧物展示和自由交换，未提供参与人数",
  }),
  activityCase("C03-no-coorganizer", { coorganizer: "" }),
  activityCase("C04-no-agenda", { agenda: "" }),
  activityCase("C05-no-registration", { registration: "" }),
  activityCase("C06-no-notes", { notes: "" }),
  activityCase("C07-multiple-organizers", { organizer: "西南科技大学学生会、研究生会" }),
  activityCase("C08-multiple-locations", { location: "东八演播大厅外广场及大学生活动中心" }),
  activityCase("C09-long-agenda", {
    agenda: "13:00工作人员签到；13:20场地检查；13:30参与者登记；14:00开场说明；14:15旧物展示；14:30自由交换；16:20环保倡议；16:40成果登记；17:00离场",
  }),
  activityCase("C10-short-notice", { lengths: { notice: 150 } }),
  activityCase("C11-long-plan", { lengths: { plan: 1800 } }),
  activityCase("C12-friendly-tone", { tone: "亲切" }),
  activityCase("C13-concise-tone", { tone: "简洁" }),
  activityCase("C14-online-event", {
    title: "校园低碳生活线上分享会",
    location: "腾讯会议",
    registration: "填写线上报名表后获取会议号",
  }),
  activityCase("C15-cross-day-event", {
    title: "校园创意工作坊",
    date: "2026-09-19",
    time: "09:00—次日12:00",
    location: "大学生活动中心三楼",
  }),
  activityCase("C16-limited-audience", { audience: "环境设计专业2026级学生" }),
  activityCase("C17-safety-heavy", {
    notes: "须携带学生证；禁止使用明火；服从现场疏导；发现安全风险立即联系工作人员",
  }),
  activityCase("C18-competition", {
    title: "校园创意提案赛",
    purpose: "提升学生策划、表达与团队协作能力",
    registration: "由学院统一收集报名信息",
    notes: "评审规则、奖项设置和评委名单均待确认",
  }),
  activityCase("C19-volunteer-event", {
    title: "社区环保志愿服务",
    organizer: "西南科技大学青年志愿者协会",
    audience: "已报名志愿者",
    location: "青义镇社区服务中心",
  }),
  activityCase("C20-formal-ceremony", {
    title: "优秀学生表彰仪式",
    purpose: "表彰优秀学生并展示阶段性育人成果",
    eventStatus: "completed",
    notes: "仪式已按议程完成，获奖名单和现场人数未提供",
    tone: "正式",
  }),
];
