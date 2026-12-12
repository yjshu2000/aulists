# Code draft: "streak broke?" — the real break time, with backdated rescues

Last updated: 2026-12-11 20:27

**How it works**

- When the streak's end passes but there are still active tasks, it doesn't break: the streak row turns into **"streak broke?"** with a **yea** button. (Every task still out was set before the end, since setting is blocked from the moment it passes.)
- Completing one at a time **at or before the end** (on time, or backdated) adds its +2h onto the end. If that pushes the end past now, the streak's just alive again.
- A completion whose time is **after** the end can't extend it, but it's held (`streak.late`). If another completion later rescues the streak far enough to reach it, it counts after all, oldest first, and each can push the end further. So the order you tick tasks off in doesn't matter.
- Once no active tasks are left (completed, cancelled, or completed too late), the break is **confirmed, dated to the real end**: lockdown from then, high score dated to that day.
- **yea** → **yea?** → confirms the break the same way, whatever's still pending. A tap anywhere else puts it back to **yea**. It's undoable, like the manual "streak broke" button.
- While it's "streak broke?", **setting is refused outright, bypassers included** (SET and swiping a row). The toast wording is a placeholder.
- Completions still held in `late` when the break is confirmed belong to the **next** run: their score stays in `scr` instead of being banked. Points (`pts`) were already paid when they were completed, as always.
- The empty-list "streak broke" button is unchanged.
- **`clean up old tasks` is gone:** the original-spec rule that refused any new task while one sat 24h+ past its deadline. Leaving a task out already costs its points and keeps its row out; cancelling puts the row on cooldown.


---

### Block 1: Replace [falsedge.js lines 513-517](../falsedge.js#L513-L517)

`late` holds completions that landed after the streak's end while it was "streak broke?" (see Block 4).

```js
    if (raw.streak && typeof raw.streak === "object" &&
      typeof raw.streak.startDay === "string" &&
      typeof raw.streak.end === "number") {
      s.streak = { startDay: raw.streak.startDay, end: raw.streak.end };
    }
```

With:

```js
    if (raw.streak && typeof raw.streak === "object" &&
      typeof raw.streak.startDay === "string" &&
      typeof raw.streak.end === "number") {
      s.streak = {
        startDay: raw.streak.startDay,
        end: raw.streak.end,
        late: []
      };
      if (Array.isArray(raw.streak.late)) {
        s.streak.late = raw.streak.late;
      }
    }
```

---

### Block 2: Replace [falsedge.js lines 1301-1316](../falsedge.js#L1301-L1316)

```js
  /**
   * Breaks the streak: banks the run, zeroes `scr`, ends the streak, starts the
   * lockdown. Pushes no undo entry because that'd be stupid.
   * @param {Date} now - the moment it happens.
   */
  function breakStreak(now) {
    if (state.scr > 0) {
      insertHighScore(state.scr, dayKey(now));
    }
    state.scr = 0;
    state.streak = null;
    state.lockdownEnd =
      new Date(now.getTime() + STREAK_LOCKDOWN_MS).toISOString();
    save();
    redToast("streak broke");
  }
```

With:

```js
  /**
   * Breaks the streak: banks the run, ends the streak, starts the lockdown.
   * Completions that landed after the streak's end belong to the next run, so
   * their score stays in `scr` instead of being banked. Pushes no undo entry
   * because that'd be stupid.
   * @param {Date} at - the moment it broke.
   */
  function breakStreak(at) {
    var carry = 0;
    if (state.streak) {
      state.streak.late.forEach(function (l) {
        carry += l.scr;
      });
    }
    carry = roundScr(carry);
    var run = roundScr(state.scr - carry);
    if (run > 0) {
      insertHighScore(run, dayKey(at));
    }
    state.scr = carry;
    state.streak = null;
    state.lockdownEnd =
      new Date(at.getTime() + STREAK_LOCKDOWN_MS).toISOString();
    save();
    redToast("streak broke");
  }

  /**
   * Whether a lapsed streak is waiting on active tasks: "streak broke?". Any of
   * them could still be completed (backdated) in time to rescue it. Setting is
   * refused outright until it settles, bypassers included, so every task still
   * out was set before the end.
   * @param {Date} now - the reference moment.
   * @returns {boolean} true while it's undecided.
   */
  function streakPending(now) {
    return streakLapsed(now) && state.activeTasks.length > 0;
  }
```

---

### Block 3: Replace [falsedge.js lines 1331-1342](../falsedge.js#L1331-L1342)

```js
  /**
   * Breaks the streak if its window has run out, dated to when it ran out
   * rather than to when it's noticed.
   * No undo OBVIOUSLY because tIME ISN'T UNDOABLE. this line is only here
   * bcuz claude is a fCKING IDIOT WHO THINKS UNDO CAN MEAN TIME TRAVELING.
   */
  function confirmStreakBreak() {
    var now = getNow();
    if (streakLapsed(now)) {
      breakStreak(new Date(state.streak.end));
    }
  }
```

With:

```js
  /**
   * Breaks the streak if its window has run out and no active task is left to
   * rescue it, dated to when it ran out rather than to when it's noticed. While
   * any remain it's "streak broke?" instead.
   * No undo OBVIOUSLY because tIME ISN'T UNDOABLE. this line is only here
   * bcuz claude is a fCKING IDIOT WHO THINKS UNDO CAN MEAN TIME TRAVELING.
   */
  function confirmStreakBreak() {
    var now = getNow();
    if (streakLapsed(now) && state.activeTasks.length === 0) {
      breakStreak(new Date(state.streak.end));
    }
  }

  /**
   * Answers "streak broke?" with yea: breaks it now, dated to when it ran out,
   * whatever older tasks are still pending.
   */
  function streakYea() {
    if (!state.streak) return;
    pushUndo("streak broke");
    breakStreak(new Date(state.streak.end));
    render();
  }
```

---

### Block 4: Replace [falsedge.js lines 1371-1373](../falsedge.js#L1371-L1373)

Drops a leftover argument `breakStreak` hasn't taken since September.

```js
    pushUndo("streak broke");
    breakStreak(getNow(), []);
    render();
```

With:

```js
    pushUndo("streak broke");
    breakStreak(getNow());
    render();
```

---

### Block 5: Replace [falsedge.js lines 1557-1560](../falsedge.js#L1557-L1560)

The streak now goes by the completion's own time (backdated or not), not by when it was ticked off.

```js
    var late = when.getTime() - new Date(task.deadline).getTime();
    if (kind === "complete" && late <= DAY_MS) {
      awardStreakDone(getNow());
    }
```

With:

```js
    var late = when.getTime() - new Date(task.deadline).getTime();
    if (kind === "complete" && late <= DAY_MS) {
      awardStreakDone(when, award);
    }
```

---

### Block 6: Replace [falsedge.js lines 1885-1911](../falsedge.js#L1885-L1911)

Removes the original-spec rule that refused any new task while one was 24h+ past its deadline (`clean up old tasks`). Leaving a task out already costs its points and keeps its row out; cancelling puts the row on cooldown.

```js
  /**
   * The two stack-level rules any new task has to clear, whichever route it
   * arrives by: no two tasks on the same instant, and nothing new while a
   * day-old task is still sitting unresolved. Toasts the reason on refusal.
   * The 20-minute lead floor is deliberately not here - SET answers a stale
   * dropdown by re-rendering, and a swipe has no dropdown to re-render.
   * @param {Date} deadline - the proposed deadline.
   * @param {Date} now - the reference moment.
   * @returns {boolean} true if a task may be created on that instant.
   */
  function deadlineClear(deadline, now) {
    var clash = state.activeTasks.some(function (t) {
      return new Date(t.deadline).getTime() === deadline.getTime();
    });
    if (clash) {
      toast(hhmm(deadline) + " overlaps");
      return false;
    }
    var stale = state.activeTasks.some(function (t) {
      return now.getTime() - new Date(t.deadline).getTime() > DAY_MS;
    });
    if (stale) {
      toast("clean up old tasks");
      return false;
    }
    return true;
  }
```

With:

```js
  /**
   * The stack-level rule any new task has to clear, whichever route it arrives
   * by: no two tasks on the same instant. Toasts on refusal. The 20-minute lead
   * floor is deliberately not here - SET answers a stale dropdown by
   * re-rendering, and a swipe has no dropdown to re-render.
   * @param {Date} deadline - the proposed deadline.
   * @returns {boolean} true if a task may be created on that instant.
   */
  function deadlineClear(deadline) {
    var clash = state.activeTasks.some(function (t) {
      return new Date(t.deadline).getTime() === deadline.getTime();
    });
    if (clash) {
      toast(hhmm(deadline) + " overlaps");
      return false;
    }
    return true;
  }
```

---

### Block 7: Replace [falsedge.js lines 2081-2093](../falsedge.js#L2081-L2093)

```js
    if (c && now.getTime() < c.end) {
      state.streak = {
        startDay: c.startDay,
        end: Math.min(
          c.end + STREAK_SET_STEP_MS,
          now.getTime() + STREAK_MAX_MS)
      };
    } else {
      state.streak = {
        startDay: dayKey(now),
        end: now.getTime() + STREAK_SET_STEP_MS
      };
    }
```

With:

```js
    if (c && now.getTime() < c.end) {
      c.end = Math.min(
        c.end + STREAK_SET_STEP_MS,
        now.getTime() + STREAK_MAX_MS);
    } else {
      state.streak = {
        startDay: dayKey(now),
        end: now.getTime() + STREAK_SET_STEP_MS,
        late: []
      };
    }
```

---

### Block 8: Replace [falsedge.js lines 2097-2114](../falsedge.js#L2097-L2114)

```js
  /**
   * Advances a running streak window on task completion: +2h, capped at 48h
   * left, plus the completion's share of the bonus. Never starts a streak.
   * Rides the caller's undo entry.
   * @param {Date} now - the reference moment.
   */
  function awardStreakDone(now) {
    var c = state.streak;
    if (!c || now.getTime() >= c.end) return;
    var award = streakShare(now, false);
    state.streak = {
      startDay: c.startDay,
      end: Math.min(
        c.end + STREAK_DONE_STEP_MS,
        now.getTime() + STREAK_MAX_MS)
    };
    payStreakBonus(award);
  }
```

With:

```js
  /**
   * Feeds the streak from a completion at its own time, backdated or not. Never
   * starts a streak. One at or before the end adds +2h to the end; one after it
   * can't, but is held in `late` in case a rescue later moves the end past it.
   * Rides the caller's undo entry.
   * @param {Date} when - the completion's time.
   * @param {number} scr - what the completion added to `scr`.
   */
  function awardStreakDone(when, scr) {
    var c = state.streak;
    if (!c) return;
    var t = when.getTime();
    if (t > c.end) {
      c.late.push({ at: t, scr: scr });
      return;
    }
    extendStreakDone(t);
    absorbLate();
  }

  /**
   * +2h onto the streak's end from a completion at `t`, capped at 48h past it,
   * plus the completion's share of the bonus.
   * @param {number} t - the completion's time, in ms.
   */
  function extendStreakDone(t) {
    var c = state.streak;
    c.end = Math.min(c.end + STREAK_DONE_STEP_MS, t + STREAK_MAX_MS);
    payStreakBonus(streakShare(new Date(t), false));
  }

  /**
   * Counts held completions after all, oldest first, once the end has moved
   * past them. Each one can move the end further and reach the next.
   */
  function absorbLate() {
    var c = state.streak;
    c.late.sort(function (a, b) {
      return a.at - b.at;
    });
    while (c.late.length && c.late[0].at <= c.end) {
      extendStreakDone(c.late.shift().at);
    }
  }
```

---

### Block 9: Replace [falsedge.js lines 2122-2126](../falsedge.js#L2122-L2126)

```js
  function buildStreakRow(now) {
    var c = state.streak;
    if (!c) return null;
    // render() breaks a lapsed streak before drawing, so time is always left
    var leftMs = c.end - now.getTime();
```

With:

```js
  function buildStreakRow(now) {
    var c = state.streak;
    if (!c) return null;
    // render() breaks a lapsed streak with nothing left to rescue it, so a
    // lapsed one here is "streak broke?"
    if (now.getTime() >= c.end) {
      return buildStreakPendingRow();
    }
    var leftMs = c.end - now.getTime();
```

---

### Block 10: Replace [falsedge.js lines 2135-2138](../falsedge.js#L2135-L2138)

```js
    row.appendChild(el("span", "streak-text", "SE: in " + h + "h" +
      pad2(m) + "m at " + hhmm(new Date(c.end))));
    return row;
  }

```

With:

```js
    row.appendChild(el("span", "streak-text", "SE: in " + h + "h" +
      pad2(m) + "m at " + hhmm(new Date(c.end))));
    return row;
  }

  /**
   * The "streak broke?" row, with its yea button: one tap arms it as "yea?", a
   * second confirms, and a tap anywhere else disarms it.
   * @returns {Element} the row.
   */
  function buildStreakPendingRow() {
    var row = el("div", "streak-row streak-pending");
    row.appendChild(el("span", "streak-text", "streak broke?"));
    var yea = el("button", "btn streak-yea", "yea");
    yea.addEventListener("click", function (e) {
      e.stopPropagation();
      if (yea.textContent === "yea?") {
        streakYea();
        return;
      }
      yea.textContent = "yea?";
      document.addEventListener("click", function () {
        yea.textContent = "yea";
      }, { once: true });
    });
    row.appendChild(yea);
    return row;
  }

```

---

### Block 11: Replace [falsedge.js lines 2144-2146](../falsedge.js#L2144-L2146)

Before the lockdown check, so no bypasser can pay past it. Toast wording is a placeholder.

```js
  function submitSet() {
    var now = getNow();
    confirmStreakBreak();
```

With:

```js
  function submitSet() {
    var now = getNow();
    confirmStreakBreak();
    if (streakPending(now)) {
      toast("streak broke? - settle it first");
      return;
    }
```

---

### Block 12: Replace [falsedge.js lines 2173-2174](../falsedge.js#L2173-L2174)

```js
    if (!deadlineClear(deadline, now)) return;
    pushUndo("set task");
```

With:

```js
    if (!deadlineClear(deadline)) return;
    pushUndo("set task");
```

---

### Block 13: Replace [falsedge.js lines 2404-2406](../falsedge.js#L2404-L2406)

```js
    var now = getNow();
    confirmStreakBreak();
    // non-empty means a lockdown or cooldown is running and a bypasser pays
```

With:

```js
    var now = getNow();
    confirmStreakBreak();
    if (streakPending(now)) {
      toast("streak broke? - settle it first");
      return;
    }
    // non-empty means a lockdown or cooldown is running and a bypasser pays
```

---

### Block 14: Replace [falsedge.js lines 2449-2450](../falsedge.js#L2449-L2450)

```js
    if (!deadlineClear(deadline, now)) return;
    var iso = deadline.toISOString();
```

With:

```js
    if (!deadlineClear(deadline)) return;
    var iso = deadline.toISOString();
```

---

### Block 15: Replace [style-falsedge.css lines 564-566](../style-falsedge.css#L564-L566)

Sizes are guesses.

```css
    clip-path: inset(0 var(--streak-clip-r, 0px) 0 0);
    pointer-events: none;
  }

```

With:

```css
    clip-path: inset(0 var(--streak-clip-r, 0px) 0 0);
    pointer-events: none;
  }
  /* "streak broke?": the question on the left, the yea button on the right */
  .streak-pending {
    justify-content: space-between;
    padding-left: 8px;
    border-color: color-mix(in srgb, var(--c-red) 50%, transparent);
  }
  .streak-pending .streak-text {
    color: var(--c-red);
  }
  .streak-yea {
    padding: 2px 10px;
    min-height: 0;
    font-size: 11px;
  }

```

---

### Block 16: changelog

increment: +0.1 (v2.32.1 → v2.33)

- When your streak runs out while tasks are still pending, it shows **streak broke?** instead of breaking. Completing one in time (backdating counts) rescues it; once none are left, it breaks as of when it actually ran out.
- Answer it yourself with **yea** (tap twice). No setting tasks while it's undecided, bypassers included.
- A task sitting a day past its deadline no longer blocks setting new ones ("clean up old tasks" is gone).

---
