# Code draft: cancel cooldowns on everything + dailies quick times

Last updated: 2026-12-04 20:18

Redrafted against current code (the 09-28 version was stale: streak replaced combo, bypassers exist, tasks carry `edits`, etc.).

## Part 1: cancel cooldowns (blocks 1, 3-12, 17)

Cancelling any task now locks the row it came from:

| case | cooldown | today |
| --- | --- | --- |
| dailies cancel | 18h | none |
| `others` cancel, dated | 36h | 36h (unchanged) |
| `others` cancel, undated | 24h | none, unless the row is non-recurring (then 36h) |

- A SET-box task still takes nothing, since it has no row to stamp.
- **Bypassers override it.** A row on cooldown (dailies now included) can still be activated by spending a bypasser, the same way `others` rows already work. A lockdown's bypasser still covers the cooldown too, so you never pay twice.
- `nonRecurring` leaves the cooldown entirely. Completing one still deletes the row.
- Dailies tasks lose `daily: true` (nothing reads it) and gain `sourceRowId` + `sourceKind`. Every `rowIsOut` call is already gated on `kind === "others"`, so dailies don't suddenly become "already out".
- No migration: an old daily task with no `sourceRowId` takes no cooldown, and a `templates` row with no `cooldownUntil` reads as off cooldown.

## Part 2: dailies quick times (blocks 1, 2, 10-18)

- Every daily row gets a new line under its time/mode/☰ line, always visible: five buttons at **+20, +30, +42, +60** (each rounded up to the next 10-minute mark), then the next whole hour after the fourth.
- Tapping one **holds** that time rather than activating anything or saving it to the row: the row's time select shows it and the button lights up, and the next swipe-left (or ☰ Activate) uses it. The row's saved time is untouched. Tapping the lit button again lets it go, and the row shows its usual time again.
- The held time is never saved. Activating, reloading, or picking a time by hand in the row's select all drop it. Picking by hand saves that time for real, as it does today.
- SET's buttons stay +30/+40/+50/+60. Both now share one function fed a different list of offsets.
- **Dailies lose swipe-to-SET, for now** (the quick times replace its only use; may come back later). Their ☰ menu loses `Prefill SET` too (block 16), since it's the desktop twin of that swipe. Bringing it back later means undoing blocks 15, 16 and the `else if` in block 18. A right swipe on a daily still tints green, then just snaps back and does nothing.
- A held time that has already passed behaves like a row time that has passed today: it resolves to the next occurrence, i.e. tomorrow.
- Block 19's spacing is a guess; needs a look on the phone.

---

### Block 1: Replace [falsedge.js lines 12-15](../falsedge.js#L12-L15)

```js
  var WEEK_MS = 7 * DAY_MS;
  // cancelling a dated `others` activation locks that row out this long
  var COOLDOWN_MS = 36 * 60 * 60 * 1000;
  // Streak: lives in `state`, so undo rewinds it with everything else. Setting
```

With:

```js
  var WEEK_MS = 7 * DAY_MS;
  // cancelling a task locks the row it came from out this long, picked by which
  // list the row is in and whether its activation carried a date
  var COOLDOWN_DATED_MS = 36 * 60 * 60 * 1000;
  var COOLDOWN_UNDATED_MS = 24 * 60 * 60 * 1000;
  var COOLDOWN_DAILY_MS = 18 * 60 * 60 * 1000;
  // quick-time button offsets, in minutes
  var SET_TIME_OFFSETS = [30, 40, 50, 60];
  var DAILY_TIME_OFFSETS = [20, 30, 42, 60];
  // Streak: lives in `state`, so undo rewinds it with everything else. Setting
```

---

### Block 2: Replace [falsedge.js lines 84-89](../falsedge.js#L84-L89)

```js
  // neither ACTIVATE adder is draft-backed in storage, but both do have to
  // survive a re-render triggered from elsewhere on the page.
  var adderDrafts = {
    dailies: { text: "", time: "", mode: null },
    others: { text: "", time: "", mode: null, date: "" }
  };
```

With:

```js
  // neither ACTIVATE adder is draft-backed in storage, but both do have to
  // survive a re-render triggered from elsewhere on the page.
  var adderDrafts = {
    dailies: { text: "", time: "", mode: null },
    others: { text: "", time: "", mode: null, date: "" }
  };

  // daily rows' held quick times, by row id; never saved
  var heldTimes = {};
```

---

### Block 3: Replace [falsedge.js lines 378-389](../falsedge.js#L378-L389)

```js
   * `templates` holds the ACTIVATE (dailies) rows - disposable presets, {id,
   * text, time, mode}. It's called templates bcuz that's what it used to be 
   * called and there's already user data.
   *
   * `others` holds the ACTIVATE (others) rows - persistent records where the
   * row *is* the item, {id, text, time, mode, date, lastDone, cooldownUntil}.
   *
   * An active task is {id, text, deadline, mode, edits, sourceRowId, hadDate},
   * and `sourceRowId` points at the `others` row it was spawned from. Deleting
   * that row is deliberately never blocked, so the id may point at nothing; a
   * miss is the documented case, not a bug to guard against.
   *
```

With:

```js
   * `templates` holds the ACTIVATE (dailies) rows - disposable presets, {id,
   * text, time, mode, cooldownUntil}. It's called templates bcuz that's what it
   * used to be called and there's already user data.
   *
   * `others` holds the ACTIVATE (others) rows - persistent records where the
   * row *is* the item, {id, text, time, mode, date, lastDone, cooldownUntil}.
   *
   * An active task is {id, text, deadline, mode, edits, sourceRowId,
   * sourceKind, hadDate}. `sourceRowId` points at the row it was spawned from
   * and `sourceKind` names its list. Deleting that row is deliberately never
   * blocked, so the id may point at nothing; a miss is the documented case, not
   * a bug to guard against. A task set through SET has neither field.
   *
```

---

### Block 4: Replace [falsedge.js lines 896-919](../falsedge.js#L896-L919)

```js
  /**
   * Resolves a task's `sourceRowId` back to its `others` row. A miss is the
   * normal case rather than an error - deleting a row is never blocked, so a
   * live task routinely outlives the row it was spawned from.
   * @param {Object} task - the active task.
   * @returns {Object|undefined} the row, if there is one and it still exists.
   */
  function sourceRowOf(task) {
    if (!task.sourceRowId) return undefined;
    return findRow("others", task.sourceRowId);
  }

  /**
   * Milliseconds left on an `others` row's cancel cooldown.
   * @param {Object} row - the row.
   * @param {Date} now - the reference moment.
   * @returns {number} the remainder, or 0 if the row isn't on cooldown.
   */
  function cooldownLeft(row, now) {
    if (!row.cooldownUntil) return 0;
    var until = new Date(row.cooldownUntil).getTime();
    if (isNaN(until)) return 0;
    return Math.max(0, until - now.getTime());
  }
```

With:

```js
  /**
   * Resolves a task's `sourceRowId` back to its row, in the list `sourceKind`
   * names. A miss is the normal case rather than an error - deleting a row is
   * never blocked, so a live task routinely outlives the row it came from.
   * @param {Object} task - the active task.
   * @returns {Object|undefined} the row, if there is one and it still exists.
   */
  function sourceRowOf(task) {
    if (!task.sourceRowId) return undefined;
    return findRow(task.sourceKind, task.sourceRowId);
  }

  /**
   * How long a cancel locks the row the task came from.
   * @param {Object} task - the task being cancelled.
   * @returns {number} the cooldown length in ms.
   */
  function cancelCooldownMs(task) {
    if (task.sourceKind === "dailies") {
      return COOLDOWN_DAILY_MS;
    }
    if (task.hadDate) {
      return COOLDOWN_DATED_MS;
    }
    return COOLDOWN_UNDATED_MS;
  }

  /**
   * Milliseconds left on a row's cancel cooldown.
   * @param {Object} row - the row.
   * @param {Date} now - the reference moment.
   * @returns {number} the remainder, or 0 if the row isn't on cooldown.
   */
  function cooldownLeft(row, now) {
    if (!row.cooldownUntil) return 0;
    var until = new Date(row.cooldownUntil).getTime();
    if (isNaN(until)) return 0;
    return Math.max(0, until - now.getTime());
  }
```

---

### Block 5: Replace [falsedge.js lines 1493-1503](../falsedge.js#L1493-L1503)

```js
  /**
   * Resolves an active task: awards points, writes its ledger entry, drops it
   * from `activeTasks`, and stamps whatever its source `others` row is owed -
   * `lastDone` on any completion, on time or late, and a 36h cancel cooldown
   * on a cancel that was activated with a date. A cancel never stamps
   * `lastDone`, and a source row that has since been deleted takes neither
   * stamp.
   *
   * A non-recurring row is the exception: completing it deletes the row
   * outright, and cancelling it takes the cooldown whether it carried a date
   * or not.
```

With:

```js
  /**
   * Resolves an active task: awards points, writes its ledger entry, drops it
   * from `activeTasks`, and stamps whatever its source row is owed. Every
   * cancel stamps a cooldown, whose length `cancelCooldownMs` picks. A
   * completion stamps `lastDone` instead, on `others` rows only. A source row
   * that has since been deleted takes no stamp at all.
   *
   * A non-recurring row is the exception on the completion path only:
   * completing it deletes the row outright rather than stamping it.
```

---

### Block 6: Replace [falsedge.js lines 1524-1535](../falsedge.js#L1524-L1535)

```js
    var row = sourceRowOf(task);
    if (row && kind === "complete" && row.nonRecurring) {
      var rowAt = indexOfRow("others", row.id);
      if (rowAt !== -1) {
        state.others.splice(rowAt, 1);
      }
    } else if (row && kind === "complete") {
      row.lastDone = when.toISOString();
    } else if (row && (task.hadDate || row.nonRecurring)) {
      row.cooldownUntil =
        new Date(getNow().getTime() + COOLDOWN_MS).toISOString();
    }
```

With:

```js
    var row = sourceRowOf(task);
    if (row && kind === "cancel") {
      row.cooldownUntil = new Date(
        getNow().getTime() + cancelCooldownMs(task)).toISOString();
    } else if (row && task.sourceKind === "others") {
      if (row.nonRecurring) {
        var rowAt = indexOfRow("others", row.id);
        if (rowAt !== -1) {
          state.others.splice(rowAt, 1);
        }
      } else {
        row.lastDone = when.toISOString();
      }
    }
```

---

### Block 7: Replace [falsedge.js lines 1691-1696](../falsedge.js#L1691-L1696)

```js
  /**
   * Cancels a task: no points, a "none (cancelled)" ledger entry, no
   * `lastDone`, and - only if it was activated with a date set - a 36h
   * cooldown on the `others` row it came from.
   * @param {string} id - the task id.
   */
```

With:

```js
  /**
   * Cancels a task: no points, a "none (cancelled)" ledger entry, no
   * `lastDone`, and a cooldown on the row it came from - 36h dated, 24h
   * undated, 18h for a daily.
   * @param {string} id - the task id.
   */
```

---

### Block 8: Replace [falsedge.js lines 2142-2147](../falsedge.js#L2142-L2147)

```js
      state.templates.push({
        id: uid(),
        text: text,
        time: draft.time,
        mode: draft.mode
      });
```

With:

```js
      state.templates.push({
        id: uid(),
        text: text,
        time: draft.time,
        mode: draft.mode,
        cooldownUntil: null
      });
```

---

### Block 9: Replace [falsedge.js lines 2202-2206](../falsedge.js#L2202-L2206)

```js
  /**
   * Deletes a row. Never blocked, even on an `others` row with a live task
   * still out: that task keeps running with a `sourceRowId` pointing at
   * nothing, and resolves later without stamping anything.
   * @param {string} kind - "dailies" or "others".
```

With:

```js
  /**
   * Deletes a row. Never blocked, even on a row with a live task still out:
   * that task keeps running with a `sourceRowId` pointing at nothing, and
   * resolves later without stamping anything.
   * @param {string} kind - "dailies" or "others".
```

---

### Block 10: Replace [falsedge.js lines 2314-2319](../falsedge.js#L2314-L2319)

```js
  /**
   * Creates an active task straight from a row, bypassing SET entirely. Text,
   * WL/HL and a time are all required in both sections; the date is optional
   * and only exists on `others` rows. An `others` row additionally has to be
   * off cooldown and have no live task of its own already out.
   * @param {string} kind - "dailies" or "others".
```

With:

```js
  /**
   * Creates an active task straight from a row, bypassing SET entirely. Text,
   * WL/HL and a time are all required in both sections, and a row on cooldown
   * needs a bypasser in both. A daily uses its held quick time, if it has one,
   * over its own. The date is optional and only exists on `others` rows, which
   * additionally must have no live task already out.
   * @param {string} kind - "dailies" or "others".
```

---

### Block 11: Replace [falsedge.js lines 2339-2361](../falsedge.js#L2339-L2361)

The cooldown check moves out of the `others`-only branch so dailies get it too. The bypasser logic is unchanged. The time now comes from the held quick time when there is one.

```js
    if (!row.time) {
      toast("Task needs a time");
      return;
    }
    var date = "";
    if (kind === "others") {
      var left = cooldownLeft(row, now);
      // a lockdown's bypasser already covers the cooldown too
      if (left > 0 && !bypass) {
        bypass = "on cooldown - " + formatLeft(left) + " left";
        if (!canBypass(bypass)) return;
      }
      if (rowIsOut(id)) {
        toast("already out as a task");
        return;
      }
      date = row.date || "";
      if (date && !dateInRange(date, now)) {
        toast("invalid date");
        return;
      }
    }
    var deadline = resolveDeadline(row.time, date, now);
```

With:

```js
    var time = row.time;
    if (heldTimes[id]) {
      time = heldTimes[id];
    }
    if (!time) {
      toast("Task needs a time");
      return;
    }
    var left = cooldownLeft(row, now);
    // a lockdown's bypasser already covers the cooldown too
    if (left > 0 && !bypass) {
      bypass = "on cooldown - " + formatLeft(left) + " left";
      if (!canBypass(bypass)) return;
    }
    var date = "";
    if (kind === "others") {
      if (rowIsOut(id)) {
        toast("already out as a task");
        return;
      }
      date = row.date || "";
      if (date && !dateInRange(date, now)) {
        toast("invalid date");
        return;
      }
    }
    var deadline = resolveDeadline(time, date, now);
```

---

### Block 12: Replace [falsedge.js lines 2373-2390](../falsedge.js#L2373-L2390)

```js
    var task = {
      id: uid(),
      text: text,
      deadline: iso,
      mode: row.mode,
      edits: 0
    };
    if (kind === "others") {
      task.sourceRowId = id;
      // the cancel cooldown keys off this, not off the deadline: a dated
      // activation may still land inside 24h and so never look "further"
      task.hadDate = date !== "";
      row.date = "";
    } else {
      task.daily = true;
    }
    state.activeTasks.push(task);
    save();
```

With:

```js
    var task = {
      id: uid(),
      text: text,
      deadline: iso,
      mode: row.mode,
      edits: 0,
      sourceRowId: id,
      sourceKind: kind
    };
    if (kind === "others") {
      // the cancel cooldown keys off this, not off the deadline: a dated
      // activation may still land inside 24h and so never look "further"
      task.hadDate = date !== "";
      row.date = "";
    }
    state.activeTasks.push(task);
    delete heldTimes[id];
    save();
```

---

### Block 13: Replace [falsedge.js lines 3111-3122](../falsedge.js#L3111-L3122)

```js
  /**
   * Builds the five SET time buttons: +30/+40/+50/+60 minutes each rounded up
   * to the next 10-minute mark, then the smallest whole hour strictly after
   * the fourth.
   * @param {Date} now - the reference moment.
   * @returns {string[]} five clock times, "HH:MM".
   */
  function timeButtonTimes(now) {
    var out = [];
    var last = null;
    [30, 40, 50, 60].forEach(function (m) {
      last = ceil10(addMinutes(now, m));
```

With:

```js
  /**
   * The clock times for a row of quick-time buttons: each offset in minutes
   * rounded up to the next 10-minute mark, then the smallest whole hour
   * strictly after the last.
   * @param {Date} now - the reference moment.
   * @param {number[]} offsets - minutes ahead, ascending.
   * @returns {string[]} clock times, "HH:MM", one more than `offsets`.
   */
  function timeButtonTimes(now, offsets) {
    var out = [];
    var last = null;
    offsets.forEach(function (m) {
      last = ceil10(addMinutes(now, m));
```

---

### Block 14: Replace [falsedge.js lines 3305-3307](../falsedge.js#L3305-L3307)

```js
    btnRow.appendChild(el("span", "time-btns-label", "by"));
    timeButtonTimes(now).forEach(function (t) {
      var b = el("button", "time-btn", t);
```

With:

```js
    btnRow.appendChild(el("span", "time-btns-label", "by"));
    timeButtonTimes(now, SET_TIME_OFFSETS).forEach(function (t) {
      var b = el("button", "time-btn", t);
```

---

### Block 15: Replace [falsedge.js lines 3355-3358](../falsedge.js#L3355-L3358)

```js
   * Builds a row's hamburger button and its dropdown menu. The menu is built
   * lazily on tap and torn down by `closeAllMenus`. `Activate` and `Prefill
   * SET` duplicate the two swipes so the app is testable on desktop.
   * @param {string} kind - "dailies" or "others".
```

With:

```js
   * Builds a row's hamburger button and its dropdown menu. The menu is built
   * lazily on tap and torn down by `closeAllMenus`. `Activate` and `Prefill
   * SET` duplicate the two swipes so the app is testable on desktop. `Prefill
   * SET` is `others` only.
   * @param {string} kind - "dailies" or "others".
```

---

### Block 16: Replace [falsedge.js lines 3410-3417](../falsedge.js#L3410-L3417)

```js
      menu.appendChild(act);

      var pre = el("button", "", "Prefill SET");
      pre.addEventListener("click", function () {
        closeAllMenus();
        prefillFromRow(kind, id);
      });
      menu.appendChild(pre);
```

With:

```js
      menu.appendChild(act);

      if (kind === "others") {
        var pre = el("button", "", "Prefill SET");
        pre.addEventListener("click", function () {
          closeAllMenus();
          prefillFromRow(kind, id);
        });
        menu.appendChild(pre);
      }
```

---

### Block 17: Replace [falsedge.js lines 3509-3520](../falsedge.js#L3509-L3520)

The cooldown note now shows on dailies too, and the row's time select shows a held quick time while there is one.

```js
    if (kind === "others") {
      var left = cooldownLeft(r, now);
      if (left > 0) {
        row.classList.add("row-oncooldown");
        row.appendChild(el("div", "row-oncooldown-note",
          "on cooldown - " + formatLeft(left) + " left"));
      }
    }
    var controls = el("div", "tpl-controls");
    controls.appendChild(buildByTime(r.time || "", function (v) {
      editRow(kind, id, "time", v);
    }));
```

With:

```js
    var left = cooldownLeft(r, now);
    if (left > 0) {
      row.classList.add("row-oncooldown");
      row.appendChild(el("div", "row-oncooldown-note",
        "on cooldown - " + formatLeft(left) + " left"));
    }
    var controls = el("div", "tpl-controls");
    var shownTime = r.time || "";
    if (heldTimes[id]) {
      shownTime = heldTimes[id];
    }
    controls.appendChild(buildByTime(shownTime, function (v) {
      delete heldTimes[id];
      editRow(kind, id, "time", v);
      render();
    }));
```

---

### Block 18: Replace [falsedge.js lines 3551-3562](../falsedge.js#L3551-L3562)

The quick-time line goes under the time/mode/☰ line, and the prefill swipe only fires on `others` rows, since dailies lose swipe-to-SET. The new builder lands right after `buildRow`.

```js
    controls.appendChild(buildRowMenu(kind, id, row));
    row.appendChild(controls);
    swipeCore(row, function (dir) {
      if (dir === "left") {
        activateRow(kind, id);
      } else {
        prefillFromRow(kind, id);
      }
    });
    return row;
  }

```

With:

```js
    controls.appendChild(buildRowMenu(kind, id, row));
    row.appendChild(controls);
    if (kind === "dailies") {
      row.appendChild(buildQuickTimes(id, now));
    }
    swipeCore(row, function (dir) {
      if (dir === "left") {
        activateRow(kind, id);
      } else if (kind === "others") {
        prefillFromRow(kind, id);
      }
    });
    return row;
  }

  /**
   * Builds a daily row's quick-time buttons. Tapping one holds that time for
   * the row's next activation without saving it to the row; tapping the lit one
   * again lets it go.
   * @param {string} id - the row id.
   * @param {Date} now - the reference moment.
   * @returns {Element} the button line.
   */
  function buildQuickTimes(id, now) {
    var btnRow = el("div", "time-btns");
    timeButtonTimes(now, DAILY_TIME_OFFSETS).forEach(function (t) {
      var b = el("button", "time-btn", t);
      if (t === heldTimes[id]) {
        b.classList.add("on");
      }
      b.addEventListener("click", function () {
        if (heldTimes[id] === t) {
          delete heldTimes[id];
        } else {
          heldTimes[id] = t;
        }
        render();
      });
      btnRow.appendChild(b);
    });
    return btnRow;
  }

```

---

### Block 19: Replace [style-falsedge.css lines 623-627](../style-falsedge.css#L623-L627)

`.time-btns` has a 12px top margin built for SET; inside a row that's probably too airy. Value is a guess.

```css
  .time-btn.on {
    background: color-mix(in srgb, var(--c-sky) 12%, transparent);
    border-color: var(--c-sky);
    color: var(--c-sky);
  }
```

With:

```css
  .time-btn.on {
    background: color-mix(in srgb, var(--c-sky) 12%, transparent);
    border-color: var(--c-sky);
    color: var(--c-sky);
  }
  .tpl-row .time-btns {
    margin-top: 6px;
  }
```

---

### Block 20: changelog

increment: +0.1 (v2.28.1 → v2.29)

- Cancelling a task now always locks the row it came from: 36h for a dated `others` row, 24h for an undated one, 18h for a dailies row.
- Dailies rows can go on cooldown for the first time, with the same dimmed `on cooldown - Xh left` note. A bypasser still gets you past any cooldown.
- Non-recurring rows no longer get special cooldown treatment, since every cancel takes one now. Completing one still deletes it.
- Dailies rows get their own quick-time buttons (+20, +30, +42, +60, next hour). Tapping one holds that time for the next activation without changing the row's usual time, and tapping it again lets it go.
- Dailies rows no longer swipe into SET (and lose `Prefill SET` from their menu).

---
