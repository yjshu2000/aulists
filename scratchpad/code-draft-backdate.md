# Code draft: backdate completions ([i47])

Last updated: 2026-11-24 22:55

- `completed before:` becomes an underlined button. The tier-time buttons beside it stay exactly as they are (A1).
- Tapping it opens a modal: date (starts on today) + time (starts empty, `--:--`), then **cancel** and **complete task** (right). ✕ and tapping outside also close it.
- The picked moment is scored exactly like "complete now" would have scored it then: live tier + early bonus, 0.1 within 24h past the deadline, else 0 (B1). `completeNow` becomes a one-liner over a shared `completeAt`.
- Any moment up to now is allowed (C1). **complete task** stays greyed out until both fields are filled and the moment isn't in the future (F1). No extra note.
- Native date and time inputs (E1). The date one is the same kind SET already uses. The time one follows the phone's own 12h/24h setting, which can't be forced from the page; if that's unbearable, swap to `buildTimeSelects` (the SET dropdowns).
- The modal lives on `body`, like the high-scores panel, so nothing underneath reflows.

Not asked for, flagging: the modal has a small `completed at` heading above the fields. Cut it in Block 1 if you'd rather not.

---

### Block 1: Replace [falsedge.js lines 1566-1590](../falsedge.js#L1566-L1590)

`completeNow`'s body moves into `completeAt`, which takes the moment and the undo label. `openBackdate` builds the modal.

```js
  /**
   * Completes a task at the present moment, awarding whatever tier is live
   * right now. Past every tier it still pays 0.1 within 24h of the deadline.
   * @param {string} id - the task id.
   */
  function completeNow(id) {
    var task = findTask(id);
    if (!task) return;
    var now = getNow();
    var tiers = tierList(task);
    var idx = liveTierIndex(tiers, now);
    var award = 0;
    var byText = "none (failed)";
    var late = now.getTime() - new Date(task.deadline).getTime();
    if (idx !== -1) {
      award = tiers[idx].pts + earlyBonus(task, now);
      byText = completedByText(task, now);
    } else if (late <= DAY_MS) {
      award = DAYLATE_AWARD;
      byText = formatDateTime(now);
    }
    resolveTask(id, now, award, byText, "complete", "complete now");
  }

  /**
```

With:

```js
  /**
   * Completes a task as of a given moment, awarding whatever tier was live
   * then. Past every tier it still pays 0.1 within 24h of the deadline.
   * @param {string} id - the task id.
   * @param {Date} when - the completion moment.
   * @param {string} label - the undo entry's name.
   */
  function completeAt(id, when, label) {
    var task = findTask(id);
    if (!task) return;
    var tiers = tierList(task);
    var idx = liveTierIndex(tiers, when);
    var award = 0;
    var byText = "none (failed)";
    var late = when.getTime() - new Date(task.deadline).getTime();
    if (idx !== -1) {
      award = tiers[idx].pts + earlyBonus(task, when);
      byText = completedByText(task, when);
    } else if (late <= DAY_MS) {
      award = DAYLATE_AWARD;
      byText = formatDateTime(when);
    }
    resolveTask(id, when, award, byText, "complete", label);
  }

  /**
   * Completes a task at the present moment.
   * @param {string} id - the task id.
   */
  function completeNow(id) {
    completeAt(id, getNow(), "complete now");
  }

  /**
   * Opens the backdate modal: pick when a task was really finished, and it's
   * scored as "complete now" would have scored it then.
   * @param {string} id - the task id.
   */
  function openBackdate(id) {
    var now = getNow();
    var scrim = el("div", "bd-scrim");
    var panel = el("div", "bd-panel");
    var close = function () {
      scrim.remove();
      panel.remove();
    };
    scrim.addEventListener("click", close);

    var x = el("button", "bd-x", "✕");
    x.setAttribute("aria-label", "Close");
    x.addEventListener("click", close);
    panel.appendChild(x);
    panel.appendChild(el("div", "bd-title", "completed at"));

    var date = el("input", "date-input");
    date.type = "date";
    date.max = dayKey(now);
    date.value = dayKey(now);
    var time = el("input", "date-input");
    time.type = "time";
    var fields = el("div", "bd-fields");
    fields.appendChild(date);
    fields.appendChild(time);
    panel.appendChild(fields);

    var actions = el("div", "bd-actions");
    var cancel = el("button", "btn", "cancel");
    cancel.addEventListener("click", close);
    var ok = el("button", "btn", "complete task");
    actions.appendChild(cancel);
    actions.appendChild(ok);
    panel.appendChild(actions);

    // null until both fields are filled with a moment that isn't still ahead
    var picked = function () {
      if (!date.value || !time.value) {
        return null;
      }
      var when = new Date(date.value + "T" + time.value);
      if (when.getTime() > getNow().getTime()) {
        return null;
      }
      return when;
    };
    var refresh = function () {
      ok.disabled = !picked();
    };
    date.addEventListener("input", refresh);
    time.addEventListener("input", refresh);
    refresh();
    ok.addEventListener("click", function () {
      var when = picked();
      if (!when) {
        return;
      }
      close();
      completeAt(id, when, "completed at");
    });

    document.body.appendChild(scrim);
    document.body.appendChild(panel);
  }

  /**
```

---

### Block 2: Replace [falsedge.js lines 2940-2942](../falsedge.js#L2940-L2942)

```js
    var before = el("div", "before-row");
    before.appendChild(el("span", "before-label", "completed before:"));
    tiers.forEach(function (tier, i) {
```

With:

```js
    var before = el("div", "before-row");
    var beforeLabel = el("button", "before-label", "completed before:");
    beforeLabel.addEventListener("click", function () {
      openBackdate(id);
    });
    before.appendChild(beforeLabel);
    tiers.forEach(function (tier, i) {
```

---

### Block 3: Replace [style-falsedge.css lines 329-334](../style-falsedge.css#L329-L334)

Same scrim as the high-scores panel; the panel is centred instead of pinned to the score box.

```css
  .hs-empty {
    font-size: 12.5px;
    color: var(--faint);
  }

  /* ------------------------------- active tasks --------------------------- */
```

With:

```css
  .hs-empty {
    font-size: 12.5px;
    color: var(--faint);
  }

  /* backdate modal: centred over a dimmed page */
  .bd-scrim {
    position: fixed;
    inset: 0;
    background: rgba(8, 9, 13, .6);
    backdrop-filter: blur(3px);
    z-index: 60;
  }
  .bd-panel {
    position: fixed;
    z-index: 61;
    left: 50%;
    top: 50%;
    transform: translate(-50%, -50%);
    width: min(320px, calc(100vw - 32px));
    padding: 36px 16px 16px;
    background: rgba(26, 29, 39, .96);
    border: 1px solid var(--line);
    border-radius: 12px;
    box-shadow: 0 10px 30px rgba(0, 0, 0, .5);
  }
  .bd-x {
    position: absolute;
    top: 6px;
    right: 6px;
    min-width: 36px;
    min-height: 36px;
    padding: 0;
    background: transparent;
    border: none;
    font-size: 16px;
    color: var(--muted);
  }
  .bd-title {
    margin-bottom: 8px;
    font-size: 12px;
    color: var(--muted);
  }
  .bd-fields {
    display: flex;
    gap: 8px;
  }
  .bd-fields .date-input {
    flex: 1;
    min-width: 0;
  }
  .bd-actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 14px;
  }

  /* ------------------------------- active tasks --------------------------- */
```

---

### Block 4: Replace [style-falsedge.css lines 431-434](../style-falsedge.css#L431-L434)

Now a button: strip the button look, add the underline.

```css
  .before-label {
    font-size: 12px;
    color: var(--muted);
  }
```

With:

```css
  .before-label {
    padding: 6px 0;
    background: none;
    border: none;
    font-size: 12px;
    color: var(--muted);
    text-decoration: underline;
    text-underline-offset: 3px;
  }
```

---

### Block 5: changelog

increment: +0.1 (v2.27.2 → v2.28)

If this ships before the ad-lockout draft, that one moves to v2.29.

- Backdate completions: tap the underlined `completed before:` to pick the exact date and time a task was finished. It's scored the way "complete now" would have scored it at that moment. The quick tier-time buttons are still there.

---

## Follow-up (2026-11-29 19:55): SET's time dropdowns instead of the native time input

Blocks 1–5 are applied (uncommitted). The native time input showed AM/PM on the phone, so the modal switches to `buildTimeSelects`: always 24h, both halves start at `--`, 10-minute steps like SET. Written against the file as it stands now.

### Block 6: Replace [falsedge.js lines 1624-1655](../falsedge.js#L1624-L1655)

The dropdown pair reports "HH:MM" (or "" with no hour) through its callback, so the picked time lives in `timeValue` instead of on an input. `refresh` is only called on a change, after it's been assigned, so declaring it further down is fine.

```js
    var time = el("input", "date-input");
    time.type = "time";
    var fields = el("div", "bd-fields");
    fields.appendChild(date);
    fields.appendChild(time);
    panel.appendChild(fields);

    var actions = el("div", "bd-actions");
    var cancel = el("button", "btn", "cancel");
    cancel.addEventListener("click", close);
    var ok = el("button", "btn", "complete task");
    actions.appendChild(cancel);
    actions.appendChild(ok);
    panel.appendChild(actions);

    // null until both fields are filled with a moment that isn't still ahead
    var picked = function () {
      if (!date.value || !time.value) {
        return null;
      }
      var when = new Date(date.value + "T" + time.value);
      if (when.getTime() > getNow().getTime()) {
        return null;
      }
      return when;
    };
    var refresh = function () {
      ok.disabled = !picked();
    };
    date.addEventListener("input", refresh);
    time.addEventListener("input", refresh);
    refresh();
```

With:

```js
    var timeValue = "";
    var time = buildTimeSelects("", function (v) {
      timeValue = v;
      refresh();
    });
    var fields = el("div", "bd-fields");
    fields.appendChild(date);
    fields.appendChild(time);
    panel.appendChild(fields);

    var actions = el("div", "bd-actions");
    var cancel = el("button", "btn", "cancel");
    cancel.addEventListener("click", close);
    var ok = el("button", "btn", "complete task");
    actions.appendChild(cancel);
    actions.appendChild(ok);
    panel.appendChild(actions);

    // null until both fields are filled with a moment that isn't still ahead
    var picked = function () {
      if (!date.value || !timeValue) {
        return null;
      }
      var when = new Date(date.value + "T" + timeValue);
      if (when.getTime() > getNow().getTime()) {
        return null;
      }
      return when;
    };
    var refresh = function () {
      ok.disabled = !picked();
    };
    date.addEventListener("input", refresh);
    refresh();
```

---

No changelog change: v2.28 hasn't shipped, and its entry doesn't mention the picker.

---
