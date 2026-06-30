# CampusFlow Campus Character Interaction Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a generated minimalist campus student to the hero and reproduce MiMo-inspired pointer spotlight, black/white inversion, parallax, keyboard, touch, and reduced-motion behavior without changing the material workflow.

**Architecture:** Keep the existing static HTML/CSS/ES module structure. Add one accessible hero figure and two image layers in the HTML, isolate interaction state in a new `initHeroInteraction()` function in `app.js`, and drive rendering through CSS custom properties and state attributes. The generated PNG is a real project asset; tests assert the public structure and behavior contract before implementation.

**Tech Stack:** HTML5, CSS custom properties and `clip-path`, vanilla JavaScript ES modules, Node test runner, built-in ImageGen with local chroma-key removal, in-app browser verification.

---

### Task 1: Lock the hero interaction contract with failing tests

**Files:**
- Modify: `test/staticUi.test.js`

- [ ] **Step 1: Add structure assertions**

Add a test that reads `src/public/index.html` and asserts the presence of `.campus-character`, `.campus-character__image`, `.hero-spotlight-layer`, `tabindex="0"`, `role="button"`, and descriptive `aria-label` text.

- [ ] **Step 2: Add behavior assertions**

Add a test that reads `src/public/app.js` and asserts `initHeroInteraction`, `pointermove`, `pointerenter`, `pointerleave`, `keydown`, `matchMedia`, `--pointer-x`, and `data-spotlight-active` are present.

- [ ] **Step 3: Add reduced-motion and responsive assertions**

Add a test that reads `src/public/styles.css` and asserts `.brand-hero--interactive`, `.hero-cursor`, `clip-path: circle`, `@media (hover: none)`, and `prefers-reduced-motion: reduce` are present.

- [ ] **Step 4: Run the focused test and verify RED**

Run: `node --test test/staticUi.test.js`

Expected: FAIL because the hero figure and interaction contract do not exist yet.

### Task 2: Generate the campus student asset

**Files:**
- Create: `src/public/assets/campus-student-source.png`
- Create: `src/public/assets/campus-student.png`

- [ ] **Step 1: Generate the source illustration**

Use built-in ImageGen with this production prompt:

```text
Use case: stylized-concept
Asset type: responsive website hero character cutout
Primary request: one full-body Chinese university student standing naturally, wearing a simple backpack and holding a thin folder
Scene/backdrop: perfectly flat solid #00ff00 chroma-key background
Style/medium: refined minimalist editorial ink illustration, sparse black linework, subtle warm-gray fills, elegant and contemporary
Composition/framing: vertical full body, centered, generous padding, feet fully visible
Constraints: opaque figure with crisp edges; no shadows, no floor, no text, no logo, no school emblem, no additional people; do not use green in the subject
Avoid: cartoon exaggeration, anime, photorealism, gradients, 3D rendering, clutter
```

- [ ] **Step 2: Remove the chroma-key background**

Run the installed `remove_chroma_key.py` helper with `--auto-key border --soft-matte --transparent-threshold 12 --opaque-threshold 220 --despill` and write `src/public/assets/campus-student.png`.

- [ ] **Step 3: Validate the asset**

Verify the PNG has an alpha channel, transparent corners, a plausible non-transparent subject area, and no visible green fringe. Inspect the image before implementation.

### Task 3: Implement accessible hero structure and layout

**Files:**
- Modify: `src/public/index.html`
- Modify: `src/public/styles.css`

- [ ] **Step 1: Add minimal hero markup**

Add a `.brand-hero__base` layer containing the existing copy and an interactive `.campus-character` with the generated image. Add an `aria-hidden="true"` `.hero-spotlight-layer` that duplicates the visual content for black/white reveal, plus a decorative `.hero-cursor`.

- [ ] **Step 2: Add desktop layout CSS**

Convert the hero into a two-column editorial layout. Keep the wordmark proportions, size the character to fit the right 42%, and use `object-fit: contain` without stretching.

- [ ] **Step 3: Add responsive layout CSS**

Below 768px, stack copy and character, cap the character width at 64vw, retain a minimum 44px interaction target, and prevent horizontal overflow.

- [ ] **Step 4: Run the focused test**

Run: `node --test test/staticUi.test.js`

Expected: behavior assertions still fail; structure assertions pass.

### Task 4: Implement pointer, keyboard, touch, and reduced-motion behavior

**Files:**
- Modify: `src/public/app.js`
- Modify: `src/public/styles.css`

- [ ] **Step 1: Add `initHeroInteraction()`**

Query the hero, character, and cursor; return safely when any required node is missing. Track pointer coordinates relative to the hero using CSS custom properties and update parallax variables with a bounded range.

- [ ] **Step 2: Add activation state**

On character `pointerenter`/focus, set `data-spotlight-active="true"`; on `pointerleave`/blur, clear it. On touch/click and Enter/Space, toggle the same state and update `aria-pressed`.

- [ ] **Step 3: Add MiMo-inspired CSS reveal**

Use the pointer variables to position the custom cursor and the spotlight layer's circular `clip-path`. Active state changes the hero to black/white while the local circular layer reveals the complementary state. Use a 500–650ms cubic-bezier recovery.

- [ ] **Step 4: Add device and accessibility fallbacks**

Hide custom cursor and disable parallax under `(hover: none)`; under reduced motion set transition and transform durations to near-zero while retaining color-state feedback.

- [ ] **Step 5: Run the focused test and verify GREEN**

Run: `node --test test/staticUi.test.js`

Expected: PASS.

### Task 5: Full verification and visual QA

**Files:**
- Create or update: `design-qa.md`

- [ ] **Step 1: Run the complete automated suite**

Run: `npm test`

Expected: all tests pass with zero failures.

- [ ] **Step 2: Verify the desktop default state**

At 1151×1271, confirm the wordmark remains left, the student is fully visible on the right, and the workspace starts below the hero without overlap.

- [ ] **Step 3: Verify desktop interaction state**

Move the pointer across the hero and over the student. Confirm the circular cursor follows, the student parallax remains subtle, the black/white spotlight activates only through user input, and leaving restores the page.

- [ ] **Step 4: Verify keyboard and mobile states**

Confirm focus and Enter/Space operate the figure. At 390px, confirm stacked layout, no horizontal overflow, no custom cursor, and tap toggling works.

- [ ] **Step 5: Verify reduced motion and console**

Confirm reduced-motion disables parallax and long transitions. Read console logs and ensure no new errors.

- [ ] **Step 6: Record QA result**

Write `design-qa.md` with the tested viewports and states. Set `final result: passed` only after all P0/P1/P2 issues are fixed.

- [ ] **Step 7: Commit the verified implementation**

Stage only the plan, tests, public files, generated asset, and QA report. Do not stage the unrelated `.superpowers/` directory.
