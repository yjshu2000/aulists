# Code draft: streak fed by setting AND completing

Last updated: 2026-12-06 18:36

| | before | after |
| --- | --- | --- |
| setting a task | +6h while under 24h left, +2h at 24h or more | +4h, always |
| completing a task | nothing | +2h, always |
| cap | 36h left | 48h left |
| fresh streak | a set opens 6h | a set opens 4h |

- Only a set can start a streak. Completing a task while no streak is running does nothing to the streak.
- Any completion feeds it: on time, late, backdated or via a tier button. Cancelling doesn't.
- The streak bonus (+0.1 per streak day, up to +1.0 at day 10) is now split between set and completion: half each, in whole tenths, with set taking the odd tenth. So on day 1 set +0.1 and completion +0, on day 7 set +0.4 and completion +0.3, and on day 10 onwards +0.5 each.
- Each half uses the streak day at its own moment: the set's half from the day it's set, the completion's half from the day it's completed. Set on day 3 (+0.2) and completed on day 8 (+0.4) pays 0.6 in total. Decided that's fine; the halves don't need to add up to one day's bonus.
- A backdated completion feeds the streak from *now*, not from the backdated time, since the streak window is about the present.
- Like the set bonus today, the completion bonus writes no ledger line of its own. The task's ledger entry still shows only the task's own points.
- The streak bar's full width now means 48h instead of 36h, so the same hours left will look shorter on the bar.

---

### Block 1: Replace [falsedge.js lines 22-29](../falsedge.js#L22-L29)

```js
  // Streak: lives in `state`, so undo rewinds it with everything else. Setting
  // a task adds +6h to the streak window while under 24h remaining, +2h once
  // 24h or over, capping at +36h. Pays +0.1 pts per calendar day of active
  // streak, capping at +1.0 (day 10). Running out breaks the streak.
  var STREAK_STEP_MS = 6 * 60 * 60 * 1000;
  var STREAK_SLOW_STEP_MS = 2 * 60 * 60 * 1000;
  var STREAK_SLOW_THRESHOLD_MS = 24 * 60 * 60 * 1000;
  var STREAK_MAX_MS = 36 * 60 * 60 * 1000;
```

With:

```js
  // Streak: lives in `state`, so undo rewinds it with everything else. Setting
  // a task adds +4h to the streak window and completing one +2h, capping at
  // 48h left; only a set can start a streak. Pays +0.1 pts per calendar day of
  // active streak, capping at +1.0 (day 10), split between the set and the
  // completion. Running out breaks the streak.
  var STREAK_SET_STEP_MS = 4 * 60 * 60 * 1000;
  var STREAK_DONE_STEP_MS = 2 * 60 * 60 * 1000;
  var STREAK_MAX_MS = 48 * 60 * 60 * 1000;
```

---

### Block 2: Replace [falsedge.js lines 1518-1526](../falsedge.js#L1518-L1526)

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

With:

```js
  /**
   * Resolves an active task: awards points, writes its ledger entry, drops it
   * from `activeTasks`, and stamps whatever its source row is owed. Every
   * cancel stamps a cooldown, whose length `cancelCooldownMs` picks. A
   * completion stamps `lastDone` instead, on `others` rows only. A source row
   * that has since been deleted takes no stamp at all. A completion also feeds
   * the streak.
   *
   * A non-recurring row is the exception on the completion path only:
   * completing it deletes the row outright rather than stamping it.
```

---

### Block 3: Replace [falsedge.js lines 1545-1547](../falsedge.js#L1545-L1547)

```js
    state.scr = newScr;
    state.pts = state.pts + delta;
    var row = sourceRowOf(task);
```

With:

```js
    state.scr = newScr;
    state.pts = state.pts + delta;
    if (kind === "complete") {
      awardStreakDone(getNow());
    }
    var row = sourceRowOf(task);
```

---

### Block 4: Replace [falsedge.js lines 2019-2062](../falsedge.js#L2019-L2062)

```js
  /**
   * Bonus points for setting a task right now.
   * @param {Date} now - the reference moment.
   * @returns {number} 0.1 on day 1, up to 1.0 on day 10.
   */
  function streakAward(now) {
    return roundScr(
      Math.min(STREAK_MAX_AWARD,
        streakDays(now) * STREAK_DAY_AWARD));
  }

  /**
   * Advances the streak window on task set: +6h while under 24h remaining, +2h
   * once 24h or over, capped at +36h. Updates the calendar start day, awards
   * the bonus. Rides the caller's undo entry.
   * @param {Date} now - the reference moment.
   */
  function awardStreakSet(now) {
    var c = state.streak;
    var award = STREAK_DAY_AWARD;
    if (c && now.getTime() < c.end) {
      award = streakAward(now);
      var remainingMs = c.end - now.getTime();
      var step = STREAK_STEP_MS;
      if (remainingMs >= STREAK_SLOW_THRESHOLD_MS) {
        step = STREAK_SLOW_STEP_MS;
      }
      state.streak = {
        startDay: c.startDay,
        end: Math.min(
          c.end + step,
          now.getTime() + STREAK_MAX_MS)
      };
    } else {
      state.streak = {
        startDay: dayKey(now),
        end: now.getTime() + STREAK_STEP_MS
      };
    }
    var before = Math.floor(state.scr);
    state.scr = roundScr(state.scr + award);
    state.pts =
      state.pts + (Math.floor(state.scr) - before);
  }
```

With:

```js
  /**
   * The full streak bonus right now, before it's split between set and
   * completion.
   * @param {Date} now - the reference moment.
   * @returns {number} 0.1 on day 1, up to 1.0 on day 10.
   */
  function streakAward(now) {
    return roundScr(
      Math.min(STREAK_MAX_AWARD,
        streakDays(now) * STREAK_DAY_AWARD));
  }

  /**
   * A set's or a completion's half of the streak bonus, in whole tenths; the
   * set takes the odd tenth.
   * @param {Date} now - the reference moment.
   * @param {boolean} isSet - true for a set, false for a completion.
   * @returns {number} the share, to one decimal.
   */
  function streakShare(now, isSet) {
    var tenths = Math.round(streakAward(now) * 10);
    var share = Math.floor(tenths / 2);
    if (isSet) {
      share = tenths - share;
    }
    return share / 10;
  }

  /**
   * Adds a streak bonus to `scr`, carrying any whole point over into `pts`.
   * @param {number} award - the bonus, to one decimal.
   */
  function payStreakBonus(award) {
    var before = Math.floor(state.scr);
    state.scr = roundScr(state.scr + award);
    state.pts =
      state.pts + (Math.floor(state.scr) - before);
  }

  /**
   * Advances the streak window on task set: +4h, capped at 48h left, or opens a
   * fresh 4h window. Awards the set's share of the bonus. Rides the caller's
   * undo entry.
   * @param {Date} now - the reference moment.
   */
  function awardStreakSet(now) {
    var c = state.streak;
    var award = streakShare(now, true);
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
    payStreakBonus(award);
  }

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

---

### Block 5: changelog

increment: +0.1 (v2.29 → v2.30)

- The streak is now fed by both setting and completing tasks: +4h per set and +2h per completion, up to 48h left. The old "worth less past 24h" slowdown is gone.
- A fresh streak opens with 4h, and only setting a task can start one.
- The streak bonus is split between the two: the set gets the bigger half and the completion the rest (day 7: +0.4 and +0.3; day 10: +0.5 each).

---
