const SEVERITY_LABELS = {
  blocking: "阻断",
  warning: "警告",
  info: "提示",
};

const DOCUMENT_LABELS = {
  plan: "策划案",
  notice: "活动通知",
  news: "新闻稿",
  all: "全部材料",
};

const CATEGORY_LABELS = {
  missing: "信息缺失",
  conflict: "事实冲突",
  unsupported: "缺少依据",
  tone: "语气",
  length: "长度",
  tense: "时态",
};

const TAB_NAMES = ["plan", "notice", "news", "review"];

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isNonBlankString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function isValidScore(value) {
  return Number.isInteger(value) && value >= 0 && value <= 100;
}

function isValidReviewIssue(issue) {
  return isRecord(issue)
    && Object.hasOwn(SEVERITY_LABELS, issue.severity)
    && Object.hasOwn(DOCUMENT_LABELS, issue.document)
    && Object.hasOwn(CATEGORY_LABELS, issue.category)
    && isNonBlankString(issue.message)
    && isNonBlankString(issue.correction);
}

export function isValidWorkflowResult(value) {
  if (!isRecord(value) || !isRecord(value.final) || !isRecord(value.review)) {
    return false;
  }

  const { final, review } = value;
  if (
    !isNonBlankString(final.plan)
    || !isNonBlankString(final.notice)
    || !isNonBlankString(final.news)
    || !Array.isArray(final.pendingConfirmations)
    || !final.pendingConfirmations.every(isNonBlankString)
  ) {
    return false;
  }

  if (
    (review.status !== "pass" && review.status !== "needs_revision")
    || !isRecord(review.scores)
    || !isValidScore(review.scores.factConsistency)
    || !isValidScore(review.scores.completeness)
    || !isValidScore(review.scores.groundedness)
    || !Array.isArray(review.issues)
    || !review.issues.every(isValidReviewIssue)
  ) {
    return false;
  }

  return true;
}

function formValue(formData, name) {
  return String(formData.get(name) ?? "");
}

export function activityInputFromFormData(formData) {
  return {
    title: formValue(formData, "title"),
    purpose: formValue(formData, "purpose"),
    organizer: formValue(formData, "organizer"),
    coorganizer: formValue(formData, "coorganizer"),
    audience: formValue(formData, "audience"),
    date: formValue(formData, "date"),
    time: formValue(formData, "time"),
    location: formValue(formData, "location"),
    agenda: formValue(formData, "agenda"),
    registration: formValue(formData, "registration"),
    notes: formValue(formData, "notes"),
    tone: formValue(formData, "tone"),
    eventStatus: formValue(formData, "eventStatus"),
    lengths: {
      plan: Number(formValue(formData, "planLength")),
      notice: Number(formValue(formData, "noticeLength")),
      news: Number(formValue(formData, "newsLength")),
    },
  };
}

function localizedLabel(labels, value, fallback) {
  return labels[value] ?? fallback;
}

export function reviewAsText(review) {
  const status = review?.status === "pass" ? "审核通过" : "已提供修正版";
  const scores = review?.scores ?? {};
  const issues = Array.isArray(review?.issues) ? review.issues : [];
  const lines = [
    `审核状态：${status}`,
    "",
    "审核评分",
    `事实一致性：${String(scores.factConsistency ?? "—")}`,
    `信息完整性：${String(scores.completeness ?? "—")}`,
    `有据可依：${String(scores.groundedness ?? "—")}`,
    "",
    "问题明细",
  ];

  if (issues.length === 0) {
    lines.push("未发现需要处理的问题。");
  } else {
    issues.forEach((issue, index) => {
      const severity = localizedLabel(SEVERITY_LABELS, issue?.severity, "提示");
      const documentLabel = localizedLabel(DOCUMENT_LABELS, issue?.document, "材料");
      const category = localizedLabel(CATEGORY_LABELS, issue?.category, "其他");
      lines.push(
        `问题 ${index + 1}：[${severity} · ${documentLabel} · ${category}]`,
        String(issue?.message ?? ""),
        `建议：${String(issue?.correction ?? "")}`,
        "",
      );
    });
  }

  return lines.join("\n").trim();
}

export function initHeroInteraction() {
  const hero = document.querySelector(".brand-hero--interactive");
  const character = document.querySelector(".campus-character:not(.campus-character--mirror)");
  if (!hero || !character) {
    return;
  }

  const hoverQuery = window.matchMedia?.("(hover: hover) and (pointer: fine)");
  const motionQuery = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  let toggledByTouch = false;

  const setActive = (active) => {
    hero.setAttribute("data-spotlight-active", String(active));
    character.setAttribute("aria-pressed", String(active));
  };

  const toggleActive = () => {
    const active = hero.getAttribute("data-spotlight-active") !== "true";
    toggledByTouch = active;
    setActive(active);
  };

  hero.addEventListener("pointermove", (event) => {
    const bounds = hero.getBoundingClientRect();
    const x = Math.max(0, Math.min(bounds.width, event.clientX - bounds.left));
    const y = Math.max(0, Math.min(bounds.height, event.clientY - bounds.top));
    hero.style.setProperty("--pointer-x", `${x}px`);
    hero.style.setProperty("--pointer-y", `${y}px`);

    if (hoverQuery?.matches && !motionQuery?.matches) {
      const offsetX = ((x / bounds.width) - 0.5) * 12;
      const offsetY = ((y / bounds.height) - 0.5) * 8;
      hero.style.setProperty("--parallax-x", `${offsetX.toFixed(2)}px`);
      hero.style.setProperty("--parallax-y", `${offsetY.toFixed(2)}px`);
    }
  });

  hero.addEventListener("pointerenter", () => {
    hero.setAttribute("data-pointer-inside", "true");
  });

  hero.addEventListener("pointerleave", () => {
    hero.removeAttribute("data-pointer-inside");
    hero.style.setProperty("--parallax-x", "0px");
    hero.style.setProperty("--parallax-y", "0px");
    toggledByTouch = false;
    setActive(false);
  });

  character.addEventListener("pointerenter", () => {
    if (hoverQuery?.matches) {
      setActive(true);
    }
  });

  character.addEventListener("pointerleave", () => {
    if (hoverQuery?.matches && !toggledByTouch) {
      setActive(false);
    }
  });

  character.addEventListener("click", () => {
    if (!hoverQuery?.matches) {
      toggleActive();
    }
  });

  character.addEventListener("focus", () => setActive(true));
  character.addEventListener("blur", () => {
    if (!toggledByTouch) {
      setActive(false);
    }
  });
  character.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      toggleActive();
    }
  });
}

export function initApp() {
  const form = document.getElementById("activity-form");
  const workspace = document.getElementById("workspace");
  const startWorkButton = document.getElementById("start-work-button");
  const heroStartButton = document.getElementById("hero-start-button");
  const generateButton = document.getElementById("generate-button");
  const accessCode = document.getElementById("accessCode");
  const accessCodeError = document.getElementById("accessCode-error");
  const resultSheet = document.querySelector(".result-sheet");
  const resultTitle = document.getElementById("result-title");
  const resultStatusLabel = document.getElementById("result-status-label");
  const announcer = document.getElementById("result-announcer");
  const errorMessage = document.getElementById("error-message");
  const copyButton = document.getElementById("copy-button");
  const exportButton = document.getElementById("export-button");
  const states = {
    empty: document.getElementById("empty-state"),
    loading: document.getElementById("loading-state"),
    error: document.getElementById("error-state"),
    success: document.getElementById("success-state"),
  };
  const tabButtons = Array.from(document.querySelectorAll('[role="tab"]'));
  const panels = {
    plan: document.getElementById("panel-plan"),
    notice: document.getElementById("panel-notice"),
    news: document.getElementById("panel-news"),
    review: document.getElementById("panel-review"),
  };
  const reviewStatus = document.getElementById("review-status");
  const scoreConsistency = document.getElementById("score-consistency");
  const scoreCompleteness = document.getElementById("score-completeness");
  const scoreGroundedness = document.getElementById("score-groundedness");
  const documentPlan = document.getElementById("document-plan");
  const documentNotice = document.getElementById("document-notice");
  const documentNews = document.getElementById("document-news");
  const pendingPanel = document.getElementById("pending-panel");
  const pendingList = document.getElementById("pending-list");
  const reviewIssues = document.getElementById("review-issues");
  const requiredNodes = [
    form,
    workspace,
    startWorkButton,
    heroStartButton,
    generateButton,
    accessCode,
    accessCodeError,
    resultSheet,
    resultTitle,
    resultStatusLabel,
    announcer,
    errorMessage,
    copyButton,
    exportButton,
    reviewStatus,
    scoreConsistency,
    scoreCompleteness,
    scoreGroundedness,
    documentPlan,
    documentNotice,
    documentNews,
    pendingPanel,
    pendingList,
    reviewIssues,
    ...Object.values(states),
    ...Object.values(panels),
  ];
  if (requiredNodes.some((node) => !node) || tabButtons.length !== TAB_NAMES.length) {
    return;
  }

  const tabsAreValid = TAB_NAMES.every((name) => {
    const button = tabButtons.find((candidate) => candidate?.dataset?.tab === name);
    const panel = panels[name];
    return button
      && typeof button.getAttribute === "function"
      && typeof panel.getAttribute === "function"
      && button.getAttribute("aria-controls") === panel.id
      && panel.getAttribute("aria-labelledby") === button.id;
  });
  if (!tabsAreValid) {
    return;
  }

  const scrollToWorkspace = () => {
    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    workspace.scrollIntoView({
      behavior: reducedMotion ? "auto" : "smooth",
      block: "start",
    });
  };

  startWorkButton.addEventListener("click", scrollToWorkspace);
  heroStartButton.addEventListener("click", scrollToWorkspace);

  const pathToFieldId = {
    title: "title",
    purpose: "purpose",
    organizer: "organizer",
    coorganizer: "coorganizer",
    audience: "audience",
    date: "date",
    time: "time",
    location: "location",
    agenda: "agenda",
    registration: "registration",
    notes: "notes",
    tone: "tone",
    eventStatus: "eventStatus",
    lengths: "planLength",
    "lengths.plan": "planLength",
    "lengths.notice": "noticeLength",
    "lengths.news": "newsLength",
  };
  let activeTab = "plan";
  let latestResult = null;

  function updateHeaderRail(state) {
    const processState = state === "loading"
      ? { facts: "complete", generate: "current", review: "upcoming" }
      : state === "success"
        ? { facts: "complete", generate: "complete", review: "complete" }
        : { facts: "current", generate: "upcoming", review: "upcoming" };

    document.querySelectorAll("[data-process-step]").forEach((step) => {
      step.dataset.state = processState[step.dataset.processStep];
    });
  }

  function setState(state) {
    Object.entries(states).forEach(([name, element]) => {
      element.hidden = name !== state;
    });
    resultSheet.setAttribute("aria-busy", String(state === "loading"));
    updateHeaderRail(state);

    const labels = {
      empty: "等待事实卡",
      loading: "生成与审核中",
      error: "需要处理",
      success: "审核已完成",
    };
    resultStatusLabel.textContent = labels[state];
  }

  function setBusy(isBusy) {
    generateButton.disabled = isBusy;
    generateButton.setAttribute("aria-busy", String(isBusy));
  }

  function clearServerErrors() {
    form.querySelectorAll("[aria-invalid]").forEach((field) => {
      field.removeAttribute("aria-invalid");
    });
    form.querySelectorAll(".field-error").forEach((message) => {
      message.textContent = "";
    });
  }

  function applyServerIssues(issues) {
    let firstInvalidField = null;
    if (!Array.isArray(issues)) {
      return;
    }

    issues.forEach((issue) => {
      const fieldId = pathToFieldId[issue?.path];
      const field = fieldId ? document.getElementById(fieldId) : null;
      const message = fieldId ? document.getElementById(`${fieldId}-error`) : null;
      if (!field || !message) {
        return;
      }

      field.setAttribute("aria-invalid", "true");
      message.textContent = typeof issue.message === "string"
        ? issue.message
        : "请检查此项。";
      firstInvalidField ??= field;
    });

    firstInvalidField?.focus();
  }

  function showError(message) {
    errorMessage.textContent = message;
    setState("error");
    resultTitle.focus();
  }

  function selectTab(tabName, moveFocus = false) {
    if (!Object.hasOwn(panels, tabName)) {
      return;
    }

    activeTab = tabName;
    tabButtons.forEach((button) => {
      const isSelected = button.dataset.tab === tabName;
      button.setAttribute("aria-selected", String(isSelected));
      button.tabIndex = isSelected ? 0 : -1;
      if (isSelected && moveFocus) {
        button.focus();
      }
    });
    Object.entries(panels).forEach(([name, panel]) => {
      panel.hidden = name !== tabName;
    });
  }

  function renderReviewIssues(review) {
    const issues = Array.isArray(review.issues) ? review.issues : [];
    reviewIssues.replaceChildren();

    if (issues.length === 0) {
      const empty = document.createElement("p");
      empty.className = "review-empty";
      empty.textContent = "审核通过，未发现需要处理的问题。";
      reviewIssues.append(empty);
      return;
    }

    issues.forEach((issue, index) => {
      const card = document.createElement("div");
      card.className = "issue-card";
      card.dataset.severity = issue.severity;

      const meta = document.createElement("p");
      meta.className = "issue-meta";
      const severity = localizedLabel(SEVERITY_LABELS, issue.severity, "提示");
      const documentLabel = localizedLabel(DOCUMENT_LABELS, issue.document, "材料");
      const category = localizedLabel(CATEGORY_LABELS, issue.category, "其他");
      meta.textContent = `问题 ${index + 1} · ${severity} · ${documentLabel} · ${category}`;

      const message = document.createElement("p");
      message.className = "issue-message";
      message.textContent = issue.message;

      const correction = document.createElement("p");
      correction.className = "issue-correction";
      correction.textContent = `建议：${issue.correction}`;

      card.append(meta, message, correction);
      reviewIssues.append(card);
    });
  }

  function renderPendingConfirmations(confirmations) {
    pendingList.replaceChildren();

    const items = Array.isArray(confirmations) ? confirmations : [];
    pendingPanel.hidden = items.length === 0;
    items.forEach((confirmation) => {
      const item = document.createElement("li");
      item.textContent = confirmation;
      pendingList.append(item);
    });
  }

  function renderSuccess(result) {
    if (!isValidWorkflowResult(result)) {
      throw new TypeError("Unexpected generation response");
    }

    latestResult = result;
    const { final, review } = result;
    const statusText = review.status === "pass" ? "审核通过" : "已提供修正版";
    reviewStatus.textContent = statusText;
    resultStatusLabel.textContent = statusText;
    scoreConsistency.textContent = String(review.scores.factConsistency);
    scoreCompleteness.textContent = String(review.scores.completeness);
    scoreGroundedness.textContent = String(review.scores.groundedness);
    documentPlan.textContent = final.plan;
    documentNotice.textContent = final.notice;
    documentNews.textContent = final.news;
    renderPendingConfirmations(final.pendingConfirmations);
    renderReviewIssues(review);
    selectTab("plan");
    setState("success");
    resultStatusLabel.textContent = statusText;
  }

  tabButtons.forEach((button) => {
    button.addEventListener("click", () => {
      selectTab(button.dataset.tab);
    });

    button.addEventListener("keydown", (event) => {
      const currentIndex = tabButtons.indexOf(button);
      let nextIndex = currentIndex;
      if (event.key === "ArrowRight") {
        nextIndex = (currentIndex + 1) % tabButtons.length;
      } else if (event.key === "ArrowLeft") {
        nextIndex = (currentIndex - 1 + tabButtons.length) % tabButtons.length;
      } else if (event.key === "Home") {
        nextIndex = 0;
      } else if (event.key === "End") {
        nextIndex = tabButtons.length - 1;
      } else {
        return;
      }

      event.preventDefault();
      selectTab(tabButtons[nextIndex].dataset.tab, true);
    });
  });

  copyButton.addEventListener("click", async () => {
    if (!latestResult) {
      return;
    }

    const content = activeTab === "review"
      ? reviewAsText(latestResult.review)
      : String(latestResult.final?.[activeTab] ?? "");

    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard unavailable");
      }
      await navigator.clipboard.writeText(content);
      announcer.textContent = "当前内容已复制。";
    } catch {
      announcer.textContent = "复制失败，请选中文稿后手动复制。";
    }
  });

  exportButton.addEventListener("click", async () => {
    if (!latestResult || exportButton.disabled) {
      return;
    }

    exportButton.disabled = true;
    exportButton.textContent = "正在导出…";
    try {
      const response = await fetch("/api/export", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(latestResult),
      });
      if (!response.ok) {
        throw new Error("Export failed");
      }

      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = "CampusFlow-校园活动材料.doc";
      document.body.append(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      announcer.textContent = "Word 文档已开始下载。";
    } catch {
      announcer.textContent = "Word 导出失败，请先复制页面内容或稍后重试。";
    } finally {
      exportButton.disabled = false;
      exportButton.textContent = "导出 Word";
    }
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearServerErrors();
    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    setBusy(true);
    setState("loading");
    announcer.textContent = "正在生成三份材料并执行一致性审核。";

    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-campusflow-access-code": accessCode.value,
        },
        body: JSON.stringify(activityInputFromFormData(new FormData(form))),
      });
      let payload = null;
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }

      if (!response.ok) {
        const safeMessage = typeof payload?.message === "string"
          ? payload.message
          : "材料暂时无法生成。";
        if (payload?.code === "INVALID_ACCESS_CODE") {
          accessCode.setAttribute("aria-invalid", "true");
          accessCodeError.textContent = safeMessage;
          showError(safeMessage);
          accessCode.focus();
          return;
        }
        if (payload?.code === "RATE_LIMITED") {
          showError(safeMessage);
          return;
        }
        showError(safeMessage);
        if (payload?.code === "INVALID_ACTIVITY_INPUT") {
          applyServerIssues(payload.issues);
        }
        return;
      }

      try {
        renderSuccess(payload);
        announcer.textContent = "三份材料已生成，一致性审核已完成。";
      } catch {
        showError("服务返回的材料格式不完整，请稍后重试。");
      }
    } catch {
      showError("无法连接到本地服务，请确认服务正在运行。");
    } finally {
      setBusy(false);
    }
  });
}

if (typeof document !== "undefined") {
  initHeroInteraction();
  initApp();
}
