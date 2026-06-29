# CampusFlow interface system

> Synthesized override based on UI/UX, product-design, and frontend-design guidance. This file is authoritative for the first CampusFlow preview.

## Product thesis

- **Subject:** 青稿 CampusFlow，校园学生组织的活动材料工作台。
- **Audience:** 时间紧张、需要快速交付可靠材料的学生组织者。
- **Single job:** 一次填写可信事实，获得三份经过一致性审核的材料。
- **Direction:** “校园简报工作台 / editorial utility”。冷色复印纸画布、白色工作纸、玉绿色机构墨水、一处校对橙。
- **Signature:** 真实流程轨 `01 事实卡 → 02 生成 → 03 审核`。只在头部、空态、加载态强化；其余界面保持安静。

## Tokens

```css
--color-canvas: #EEF3F2;
--color-surface: #FFFFFF;
--color-surface-subtle: #F7FAF9;
--color-ink: #13211D;
--color-muted: #586761;
--color-faint: #62706B;
--color-line: #CBD8D4;
--color-primary: #0A6F62;
--color-primary-strong: #07584E;
--color-primary-soft: #DCECE8;
--color-on-primary: #FFFFFF;
--color-proof: #A84427;
--color-proof-soft: #F7E8E1;
--color-success: #176B48;
--color-danger: #A43A35;
--color-warning: #8A570B;
--color-focus: #0A6F62;
--space-1: 4px; --space-2: 8px; --space-3: 12px; --space-4: 16px;
--space-6: 24px; --space-8: 32px; --space-12: 48px;
--radius-sm: 6px; --radius-md: 10px; --radius-lg: 14px; --radius-xl: 18px;
```

Use shadows only on the two main work sheets. Do not add decorative shadows elsewhere.

## Typography

- UI and body: `system-ui, -apple-system, "Segoe UI", "Microsoft YaHei", "PingFang SC", sans-serif`.
- Brand character only: `STSong, SimSun, "Songti SC", serif`.
- Body input size is at least 16px; support copy uses comfortable 1.6 line-height.
- Do not import network fonts. Do not use serif type for headings or body copy.

## Layout

- Compact masthead with brand, descriptor, local-key reassurance, and the process rail.
- Work intro is concise, never a giant hero.
- Desktop work grid is approximately 45% form / 55% result with a 24px gap. The result sheet may stick near the viewport top.
- At 960px and below, use one column and remove sticky positioning. At 375px, all controls remain within the viewport.
- The form is one sheet with four real fieldsets and quiet dividers, not a stack of unrelated cards.

## States and interaction

- Empty, loading, error, and success are explicit and mutually exclusive.
- Loading is indeterminate and honest; animate only process opacity, never fake progress.
- Success always names the review outcome: `审核通过` or `已提供修正版`.
- Model/API text is inserted only as text, never interpreted as HTML.
- One filled primary action: `生成三份材料并审核`. Copy is outlined; Word export is visibly disabled until acceptance.
- Motion lasts 150–250ms and uses opacity or transform only. Respect reduced motion.

## Accessibility

- Provide a skip link, semantic landmarks, real legends, visible labels, required explanation, and helpers.
- Controls and tabs are at least 44px high. Use visible `:focus-visible` rings.
- Server issues set `aria-invalid`, attach inline errors, and focus the first affected field.
- Tabs support ArrowLeft, ArrowRight, Home, and End with synchronized `aria-selected` and `tabindex`.
- Loading and copy feedback use live regions; errors use an alert. Never rely on color alone.

## Anti-patterns

- No AI purple or pink, cream/terracotta editorial styling, glassmorphism, floating gradients, giant hero, ornamental blobs, excess cards, pill overload, or decorative icons.
- No fake backend progress, invented facts, hidden material-quality fields, sample-fill/reset controls, or second primary CTA.
- No horizontal scrolling, tiny inputs, placeholder-only labels, or hover-only meaning.

## Preview checklist

- [ ] Exact canonical API input mapping, including nested lengths.
- [ ] Three documents, review status, scores, issues, and pending confirmations render safely.
- [ ] Empty/loading/error/success and keyboard tabs work without new API requests.
- [ ] 960px single-column and 375px overflow checks pass.
- [ ] Native and server validation remain understandable.
- [ ] This is a reviewable preview; final polish and Word export wait for acceptance.
