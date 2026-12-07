# Code draft: streak only within 24h + time edit open through the deadline minute

Last updated: 2026-12-07 04:31

- A completion feeds the streak (+2h and its half of the bonus) only if it's no more than 24h past the task's deadline. Later than that, the streak gets nothing.
- "Past the deadline" is measured from the completion's effective time, so a backdated completion counts from the time it was backdated to. This is the same 24h window that already decides whether a late completion still scores 0.1.
- **Time edit fix:** completing counts the whole deadline minute as on time (`liveTierIndex` floors now to the minute), but the time editor shut at the deadline's first millisecond. With a deadline of 10:00, completing at 10:00:40 still scored the first tier while editing was already "too late >:p". The editor now uses the same rule, so it stays open until 10:01.

---

### Block 1: Replace [falsedge.js lines 1005-1013](../falsedge.js#L1005-L1013)

```js
  /**
   * Whether a task's deadline has passed, which shuts its time editor.
   * @param {Object} task - the active task.
   * @param {Date} now - the reference moment.
   * @returns {boolean} true once the deadline is behind `now`.
   */
  function deadlinePassed(task, now) {
    return new Date(task.deadline).getTime() <= now.getTime();
  }
```

With:

```js
  /**
   * Whether a task's deadline has passed, which shuts its time editor. Floors
   * `now` to the minute like `liveTierIndex`, so the editor stays open for as
   * long as completing still counts as on time.
   * @param {Object} task - the active task.
   * @param {Date} now - the reference moment.
   * @returns {boolean} true once the deadline's minute is over.
   */
  function deadlinePassed(task, now) {
    var floored = new Date(now.getTime());
    floored.setSeconds(0, 0);
    return new Date(task.deadline).getTime() < floored.getTime();
  }
```

---

### Block 2: Replace [falsedge.js lines 1522-1524](../falsedge.js#L1522-L1524)

```js
   * completion stamps `lastDone` instead, on `others` rows only. A source row
   * that has since been deleted takes no stamp at all. A completion also feeds
   * the streak.
```

With:

```js
   * completion stamps `lastDone` instead, on `others` rows only. A source row
   * that has since been deleted takes no stamp at all. A completion no more
   * than 24h past the deadline also feeds the streak.
```

---

### Block 3: Replace [falsedge.js lines 1548-1550](../falsedge.js#L1548-L1550)

```js
    if (kind === "complete") {
      awardStreakDone(getNow());
    }
```

With:

```js
    var late = when.getTime() - new Date(task.deadline).getTime();
    if (kind === "complete" && late <= DAY_MS) {
      awardStreakDone(getNow());
    }
```

---

### Block 4: changelog

increment: +0.0.1 (v2.30 → v2.30.1)

- Completing a task only feeds the streak if it's done no more than 24h after its deadline.
- A task's time can now be edited all through its deadline minute, matching how completing during that minute still counts as on time. (FIXED. SHOULD'VE BEEN FCKING LIKE THIS FROM THE START. can't believe this took THIS long to fix smfh)

---
