# CampusFlow MiMo-Style Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将 CampusFlow 正式页面改造成已验收的黑白编辑式界面，同时完整保留表单、生成、审核、复制和 Word 导出功能。

**Architecture:** 保留现有无框架 HTML/CSS/ESM 架构和全部业务 DOM id。先用静态界面测试锁定结构与样式契约，再改造 `index.html` 的页面骨架，最后用 `styles.css` 完成视觉系统，并在 `app.js` 中只增加两个进入工作区按钮的滚动行为。

**Tech Stack:** Node.js ESM、原生 HTML/CSS/JavaScript、`node:test`、内置浏览器视觉检查

---

## 文件职责

- `test/staticUi.test.js`：锁定正式页面的品牌结构、删除项、滚动控件、分数排版和响应式契约。
- `src/public/index.html`：提供顶部提示条、简洁导航、品牌首屏、工作区标题和原有业务区 DOM。
- `src/public/styles.css`：实现黑白编辑视觉、品牌首屏、低圆角面板、分数对齐和移动端布局。
- `src/public/app.js`：为“开始工作”和首屏“青稿”绑定可访问的滚动行为，不改变生成工作流。

### Task 1: 用失败测试锁定改版契约

**Files:**
- Modify: `test/staticUi.test.js`

- [ ] **Step 1: 更新首页文案断言并添加正式结构测试**

将第一个界面测试中的旧标题断言替换为品牌首屏断言，并添加以下测试：

```js
test("approved editorial shell replaces the old process header and intro", async (t) => {
  const baseUrl = await startApp(t);
  const response = await fetch(baseUrl);
  const html = await response.text();

  assert.match(html, /class="notice-bar"/);
  assert.match(html, /id="start-work-button"/);
  assert.match(html, /class="brand-hero"/);
  assert.match(html, /id="hero-start-button"/);
  assert.match(html, /class="workspace-section"[^>]+id="workspace"/);
  assert.match(html, /class="workspace-title-main">青稿</);
  assert.match(html, /class="workspace-title-sub">CAMPUSFLOW</);
  assert.doesNotMatch(html, /process-rail--header/);
  assert.doesNotMatch(html, /把一场活动，写成三份一致材料/);
  assert.doesNotMatch(html, /黑白编辑感/);
});

test("approved score layout uses centered tabular numerals", async (t) => {
  const baseUrl = await startApp(t);
  const response = await fetch(`${baseUrl}/styles.css`);
  const css = await response.text();

  assert.match(css, /\.score-list\s*>\s*div\s*\{[^}]*text-align:\s*center\s*;/s);
  assert.match(css, /\.score-list\s+dd\s*\{[^}]*font-variant-numeric:\s*tabular-nums\s*;/s);
  assert.match(css, /\.workspace-title\s+h2\s*\{[^}]*align-items:\s*flex-end\s*;/s);
});

test("formal page contains no continuous decorative animation", async (t) => {
  const baseUrl = await startApp(t);
  const [htmlResponse, cssResponse] = await Promise.all([
    fetch(baseUrl),
    fetch(`${baseUrl}/styles.css`),
  ]);
  const html = await htmlResponse.text();
  const css = await cssResponse.text();

  assert.doesNotMatch(html, /orbit-stage|motion-control|暂停动画/);
  assert.doesNotMatch(css, /@keyframes\s+(orbitSpin|globeFloat)/);
});
```

- [ ] **Step 2: 运行静态界面测试并确认失败**

Run: `node --test test/staticUi.test.js`

Expected: FAIL，失败项应指出缺少 `notice-bar`、`brand-hero`、`workspace-title-main` 或新的分数样式。

- [ ] **Step 3: 提交测试契约**

```powershell
git add test/staticUi.test.js
git commit -m "test: lock editorial redesign contract"
```

### Task 2: 改造正式页面结构并接入滚动交互

**Files:**
- Modify: `src/public/index.html`
- Modify: `src/public/app.js`
- Test: `test/staticUi.test.js`
- Test: `test/uiLogic.test.js`

- [ ] **Step 1: 用已验收结构替换顶部和旧介绍区**

在 `index.html` 中保留 skip link，使用以下顶部结构替换旧 `app-header` 和 `process-rail--header`：

```html
<div class="notice-bar">事实只录入一次 · 缺失信息明确待确认 · 发布前仍需人工复核</div>
<header class="app-header">
  <div class="masthead">
    <a class="brand" href="/" aria-label="青稿 CampusFlow 首页">
      <strong>青稿</strong>
      <small>CAMPUSFLOW</small>
    </a>
    <button id="start-work-button" class="start-work-button" type="button">开始工作</button>
  </div>
</header>
```

在 `main#main-content` 起始处使用以下首屏与工作区标题替换旧 `.work-intro`：

```html
<section class="brand-hero" aria-labelledby="page-title">
  <div class="brand-hero-copy">
    <h1 id="page-title">
      <button id="hero-start-button" class="hero-start-button" type="button" aria-label="青稿，进入工作区">
        <span>青</span><span>稿</span>
      </button>
    </h1>
    <p>CAMPUSFLOW</p>
  </div>
</section>

<section class="workspace-section" id="workspace" aria-labelledby="workspace-title">
  <div class="workspace-title">
    <h2 id="workspace-title">
      <span class="workspace-title-main">青稿</span>
      <span class="workspace-title-sub">CAMPUSFLOW</span>
    </h2>
  </div>
  <div class="workspace-grid">
```

在原 `.workspace-grid`、结果 announcer 之后闭合 `workspace-section`，保持现有表单、结果面板、id、name、ARIA 和按钮不变。

- [ ] **Step 2: 在应用初始化中绑定两个滚动按钮**

在 `initApp()` 获取 DOM 节点的位置添加：

```js
const workspace = document.getElementById("workspace");
const startWorkButton = document.getElementById("start-work-button");
const heroStartButton = document.getElementById("hero-start-button");
```

将三个节点加入 `requiredNodes`，并在节点校验通过后添加：

```js
const scrollToWorkspace = () => {
  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  workspace.scrollIntoView({
    behavior: reducedMotion ? "auto" : "smooth",
    block: "start",
  });
};

startWorkButton.addEventListener("click", scrollToWorkspace);
heroStartButton.addEventListener("click", scrollToWorkspace);
```

- [ ] **Step 3: 运行结构和逻辑测试**

Run: `node --test test/staticUi.test.js test/uiLogic.test.js`

Expected: 新结构测试不再因 HTML 缺失而失败；现有 UI 逻辑测试全部 PASS。分数 CSS 测试可以继续失败，留给 Task 3。

- [ ] **Step 4: 提交页面结构和滚动交互**

```powershell
git add src/public/index.html src/public/app.js
git commit -m "feat: add editorial page shell"
```

### Task 3: 落地黑白编辑视觉与精确排版

**Files:**
- Modify: `src/public/styles.css`
- Test: `test/staticUi.test.js`

- [ ] **Step 1: 调整基础 token 和页面框架**

将基础色彩、圆角和阴影 token 调整为：

```css
:root {
  --color-canvas: #f7f7f4;
  --color-surface: #ffffff;
  --color-ink: #0b0b0b;
  --color-muted: #595956;
  --color-faint: #666662;
  --color-line: #d1d1cc;
  --color-primary: #087867;
  --color-primary-strong: #056456;
  --color-primary-soft: #edf7f4;
  --color-focus: #087867;
  --radius-md: 5px;
  --radius-lg: 6px;
  --radius-xl: 8px;
  --sheet-shadow: none;
}

body {
  background: var(--color-canvas);
  color: var(--color-ink);
}

.notice-bar {
  display: flex;
  min-height: 38px;
  align-items: center;
  justify-content: center;
  padding: 8px 24px;
  background: #050505;
  color: #fff;
  font-size: 12px;
  text-align: center;
}
```

- [ ] **Step 2: 实现简洁导航和品牌首屏**

加入或替换为以下关键规则：

```css
.app-header {
  border-bottom: 1px solid var(--color-line);
  background: rgba(255, 255, 252, 0.97);
}

.masthead {
  min-height: 76px;
}

.brand {
  gap: 9px;
  color: var(--color-ink);
}

.brand strong {
  font-size: 22px;
  letter-spacing: -0.04em;
}

.brand small {
  margin: 0;
  color: var(--color-ink);
  font-size: 11px;
  letter-spacing: 0.12em;
}

.start-work-button {
  border: 1px solid #080808;
  border-radius: 7px;
  background: #080808;
  color: #fff;
  padding: 13px 22px;
  font-weight: 700;
}

.brand-hero {
  display: flex;
  min-height: 680px;
  align-items: center;
  border-bottom: 1px solid var(--color-line);
  background: #fff;
  padding: clamp(72px, 9vw, 118px) clamp(24px, 7vw, 92px);
}

.brand-hero h1,
.brand-hero p {
  margin: 0;
}

.hero-start-button {
  display: inline-flex;
  width: max-content;
  border: 0;
  background: transparent;
  color: #090909;
  padding: 0;
  font: 500 clamp(112px, 16vw, 224px) / 0.78 Georgia, "Songti SC", STSong, serif;
  letter-spacing: -0.11em;
  cursor: pointer;
}

.brand-hero p {
  margin-top: 38px;
  font: 500 clamp(42px, 4.6vw, 62px) / 1.02 Georgia, "Times New Roman", serif;
  letter-spacing: 0.008em;
}
```

- [ ] **Step 3: 实现工作区标题、面板和分数对齐**

```css
.workspace-section {
  padding: 70px clamp(24px, 7vw, 92px) 88px;
  background: #fafaf7;
  scroll-margin-top: 20px;
}

.workspace-title {
  margin-bottom: 28px;
}

.workspace-title h2 {
  display: flex;
  align-items: flex-end;
  margin: 0;
  font: italic 500 clamp(34px, 4vw, 54px) / 1 Georgia, "Songti SC", serif;
}

.workspace-title-sub {
  margin-left: 0.18em;
  font-size: 0.64em;
  line-height: 1;
  letter-spacing: 0.025em;
}

.sheet {
  border: 1px solid var(--color-line);
  border-radius: 0;
  background: #fff;
  box-shadow: none;
}

.score-list > div {
  display: grid;
  grid-template-rows: 16px 30px;
  align-content: center;
  text-align: center;
}

.score-list dt {
  display: flex;
  min-height: 16px;
  align-items: flex-start;
  justify-content: center;
}

.score-list dd {
  display: flex;
  height: 30px;
  align-items: flex-end;
  justify-content: center;
  margin: 0;
  font-variant-numeric: tabular-nums;
  font-feature-settings: "tnum" 1;
  line-height: 1;
}
```

保留审核状态卡的青绿色弱背景，主要操作按钮改为黑底白字，次级操作改为白底黑边；不要移除现有状态、错误和焦点选择器。

- [ ] **Step 4: 添加移动端和减少动态规则**

```css
@media (max-width: 760px) {
  .brand-hero {
    min-height: 620px;
    align-items: flex-start;
    padding-top: 70px;
  }

  .hero-start-button {
    font-size: clamp(94px, 30vw, 150px);
  }

  .brand-hero p {
    margin-top: 28px;
    font-size: 38px;
  }

  .workspace-section {
    padding-top: 52px;
  }

  .workspace-grid {
    grid-template-columns: 1fr;
  }
}

@media (prefers-reduced-motion: reduce) {
  html {
    scroll-behavior: auto;
  }
}
```

- [ ] **Step 5: 运行静态界面测试**

Run: `node --test test/staticUi.test.js`

Expected: PASS，包含品牌结构、无动画、分数对齐、现有可访问性和静态路由测试。

- [ ] **Step 6: 提交正式视觉改版**

```powershell
git add src/public/styles.css test/staticUi.test.js
git commit -m "feat: apply editorial visual system"
```

### Task 4: 全量回归与浏览器验收

**Files:**
- Modify only if verification exposes a defect: `src/public/index.html`, `src/public/styles.css`, `src/public/app.js`, `test/staticUi.test.js`

- [ ] **Step 1: 运行全部自动化测试**

Run: `npm test`

Expected: 全部测试 PASS；当前基线为 141 个测试，若新增 3 个静态测试则总数应至少为 144。

- [ ] **Step 2: 在正式服务刷新页面并检查桌面视图**

打开 `http://127.0.0.1:3000/`，确认：

```text
顶部：黑色提示条；白色导航；只含品牌与“开始工作”
首屏：仅“青稿”和“CAMPUSFLOW”；无动画和说明文字
工作区标题：“青稿 CAMPUSFLOW”；英文较小且底部对齐
评分：三项数字居中、等宽、同一基线
面板：白底细边框、无重阴影
```

- [ ] **Step 3: 检查交互**

依次验证：

```text
“开始工作”滚动到工作区
首屏“青稿”滚动到工作区
填写必填项后可生成
四个结果标签页可以切换
复制按钮可用
导出 Word 按钮可用
```

- [ ] **Step 4: 检查移动端视图**

在 390px 宽度确认首屏文字不裁切、工作区为单栏、分数区可读、所有按钮可操作。

- [ ] **Step 5: 检查控制台和最终差异**

Run: `git diff --check && git status --short`

Expected: `git diff --check` 无输出；只出现本次改版的预期文件，`.env` 不得进入版本控制。

- [ ] **Step 6: 提交验证修正（仅在产生修正时）**

```powershell
git add src/public/index.html src/public/styles.css src/public/app.js test/staticUi.test.js
git commit -m "fix: polish editorial redesign"
```
