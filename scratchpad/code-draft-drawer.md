# Code draft: drawer

Last updated: 2026-12-17 20:41

A pull tab on the right edge (24px wide, 128px tall, vertically centred; it takes taps 12px past its edges). Drag it left and the drawer follows; let go before 40% of the way and it slides back. Tapping it opens it too. Open, the tab widens to 52px with a ✕: tap the ✕ or drag the tab back right to close. The page behind dims.

Inside: every active deadline by day. Yesterday across the top only when a task is still due there, then today through a week out (the most the date picker allows) in two columns, down the left then down the right. Bold day titles (today's in sky blue), one line per task as `16:00 - text…`, times bright and bold, text dimmed, passed times a little dimmer, `-` for an empty day. 1px lines between days, a brighter 1px middle line. Under that, the choice list: the same `hex2.choices` list Hex 2^'s lockout shows, with `lines: N` and a **cut** that only empties the box once the copy worked.

It's rebuilt on every `render()` and on every open, so it always matches the active tasks. Drawer width is the preview's "widest" (`min(420px, 92vw)`), the box is 6 rows. It sits above the undo pill and under the toasts.

---

### Block 1: Replace [index.html lines 63-64](../index.html#L63-L64)

```html
<div class="toast" id="toast" role="status" aria-live="polite"></div>
<div class="red-toast" id="redToast" role="alert" aria-live="assertive"></div>
```

With:

```html
<div class="toast" id="toast" role="status" aria-live="polite"></div>
<div class="red-toast" id="redToast" role="alert" aria-live="assertive"></div>

<div class="drw-scrim" id="drwScrim"></div>
<div class="drw" id="drw">
  <button class="drw-tab" id="drwTab" aria-label="Deadlines"><span class="drw-grip"></span><span class="drw-x">&#10005;</span></button>
  <div class="drw-scroll">
    <div class="drw-list" id="drwList"></div>
    <div class="drw-choices">
      <textarea class="drw-choice-box" id="drwChoiceBox" rows="6"></textarea>
      <div class="drw-choice-bar">
        <span class="drw-choice-count" id="drwChoiceCount">lines: 0</span>
        <button class="btn" id="drwCut">cut</button>
      </div>
    </div>
  </div>
</div>
```

---

### Block 2: Replace [style-falsedge.css lines 1040-1043](../style-falsedge.css#L1040-L1043)

```css
  .ur-btn.cooldown {
    opacity: .35;
    pointer-events: none;
  }
```

With:

```css
  .ur-btn.cooldown {
    opacity: .35;
    pointer-events: none;
  }

  /* ------------------------------- drawer --------------------------------- */
  .drw-scrim {
    position: fixed;
    inset: 0;
    z-index: 71;
    background: rgba(8, 9, 13, .6);
    opacity: 0;
    pointer-events: none;
    transition: opacity .2s ease;
  }
  .drw-scrim.show {
    opacity: 1;
  }
  .drw {
    --drw-x: 100%;
    --tab-h: 128px;
    position: fixed;
    top: 50%;
    right: 0;
    z-index: 72;
    width: min(420px, 92vw);
    max-height: 86vh;
    transform: translate(var(--drw-x), -50%);
    display: flex;
    flex-direction: column;
    background: rgba(26, 29, 39, .97);
    border: 1px solid color-mix(in srgb, var(--c-sky) 40%, var(--line));
    border-right: none;
    border-radius: 14px 0 0 14px;
    box-shadow:
      0 0 22px -6px color-mix(in srgb, var(--c-sky) 50%, transparent),
      0 10px 30px rgba(0, 0, 0, .5);
  }
  .drw.anim {
    transition: transform .22s ease;
  }
  .drw-scroll {
    overflow-y: auto;
    padding: 14px 14px 12px;
  }
  .drw-tab {
    position: absolute;
    top: 50%;
    right: 100%;
    width: 24px;
    height: var(--tab-h);
    margin-top: calc(var(--tab-h) / -2);
    margin-right: -1px;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    background: var(--panel-2);
    border: 1px solid color-mix(in srgb, var(--c-sky) 55%, var(--line));
    border-right: none;
    border-radius: 10px 0 0 10px;
    color: var(--c-sky);
    font-size: 15px;
    touch-action: none;
    transition: width .22s ease;
  }
  /* bigger tap area */
  .drw-tab::before {
    content: "";
    position: absolute;
    top: -12px;
    bottom: -12px;
    left: -12px;
    right: 0;
  }
  .drw-grip {
    width: 3px;
    height: 40%;
    border-radius: 2px;
    background: color-mix(in srgb, var(--c-sky) 70%, transparent);
  }
  .drw-x {
    display: none;
  }
  .drw.open .drw-tab {
    width: 52px;
  }
  .drw.open .drw-grip {
    display: none;
  }
  .drw.open .drw-x {
    display: block;
  }

  .drw-list {
    display: grid;
    grid-template-columns: 1fr 1fr;
  }
  .drw-day {
    position: relative;
    min-width: 0;
    padding: 8px 10px 6px;
  }
  .drw-day::before {
    content: "";
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 1px;
    background: color-mix(in srgb, var(--line) 50%, var(--faint));
  }
  .drw-day.top {
    padding-top: 0;
  }
  .drw-day.top::before {
    display: none;
  }
  .drw-day.left {
    padding-left: 0;
  }
  .drw-day.right {
    border-left: 1px solid var(--muted);
    padding-right: 0;
  }
  .drw-day.full {
    grid-column: 1 / -1;
    padding-left: 0;
    padding-right: 0;
  }
  .drw-day-title {
    font-size: 13px;
    font-weight: 700;
    letter-spacing: .04em;
  }
  .drw-day-title.today {
    color: var(--c-sky);
  }
  .drw-task {
    font-size: 13px;
    line-height: 1.6;
    color: var(--muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .drw-time {
    color: var(--text);
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
  .drw-task.past .drw-time {
    color: color-mix(in srgb, var(--text) 60%, var(--muted));
  }
  .drw-none {
    font-size: 12px;
    color: var(--faint);
    line-height: 1.6;
  }

  .drw-choices {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 14px;
    padding-top: 12px;
    border-top: 1px solid var(--line-soft);
  }
  .drw-choice-box {
    width: 100%;
    overflow-y: auto;
    border-radius: 12px;
    padding: 10px 12px;
    font-size: 14px;
  }
  .drw-choice-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .drw-choice-count {
    color: var(--muted);
    font-size: 13px;
  }
  .drw-choice-bar .btn {
    min-height: 36px;
  }
```

---

### Block 3: Replace [falsedge.js lines 52-53](../falsedge.js#L52-L53)

```js
  var IDLE_TOTAL_MS = IDLE_POP_MS + 1000;
  var TIER_POINTS = [6, 3, 2, 1];
```

With:

```js
  var IDLE_TOTAL_MS = IDLE_POP_MS + 1000;
  // how far out a drag must get to open the drawer
  var DRAWER_SNAP_OPEN = 0.4;
  var DRAWER_TAP_SLOP = 6;
  // the choice list, shared with Hex 2^'s lockout
  var CHOICES_KEY = "hex2.choices";
  var TIER_POINTS = [6, 3, 2, 1];
```

---

### Block 4: Replace [falsedge.js lines 3944-3947](../falsedge.js#L3944-L3947)

```js
    }
  }

  // -------------------------------- idle grass -------------------------------
```

With:

```js
    }
    buildDrawerDeadlines();
  }

  // ---------------------------------- drawer ---------------------------------
  var drwEl = document.getElementById("drw");
  var drwTab = document.getElementById("drwTab");
  var drwScrim = document.getElementById("drwScrim");
  var drwList = document.getElementById("drwList");
  var drwChoiceBox = document.getElementById("drwChoiceBox");
  var drwChoiceCount = document.getElementById("drwChoiceCount");
  var drwOpen = false;
  var drwDrag = null;

  /**
   * A drawer day's title.
   * @param {number} offset - days from today, -1 to 7.
   * @param {Date} d - the day.
   * @returns {string} "Yesterday (Mon)", "Today (Tue)" or "Dec 16 (Wed)".
   */
  function drawerDayTitle(offset, d) {
    var tail = " (" + DAY_ABBR[d.getDay()] + ")";
    if (offset === -1) {
      return "Yesterday" + tail;
    }
    if (offset === 0) {
      return "Today" + tail;
    }
    return MONTH_ABBR[d.getMonth()] + " " + d.getDate() + tail;
  }

  /**
   * Builds one drawer day: its title, then a line per task, or "-" if none.
   * @param {string} title - the day's title.
   * @param {Array} tasks - the day's tasks, sorted by deadline.
   * @param {Date} now - the reference moment.
   * @returns {Element} the day.
   */
  function buildDrawerDay(title, tasks, now) {
    var day = el("div", "drw-day");
    day.appendChild(el("div", "drw-day-title", title));
    if (!tasks.length) {
      day.appendChild(el("div", "drw-none", "-"));
    }
    tasks.forEach(function (t) {
      var at = new Date(t.deadline);
      var row = el("div", "drw-task");
      if (at < now) {
        row.classList.add("past");
      }
      row.appendChild(el("span", "drw-time", hhmm(at)));
      row.appendChild(document.createTextNode(" - " + t.text));
      day.appendChild(row);
    });
    return day;
  }

  /**
   * Rebuilds the drawer's days: yesterday across the top if it has a task, then
   * today through a week out, down the left column and on down the right.
   */
  function buildDrawerDeadlines() {
    if (!drwList) {
      return;
    }
    var now = getNow();
    var sorted = state.activeTasks.slice().sort(function (a, b) {
      return new Date(a.deadline).getTime() - new Date(b.deadline).getTime();
    });
    var yesterday = null;
    var week = [];
    for (var off = -1; off <= 7; off++) {
      var d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + off);
      var key = dayKey(d);
      var mine = sorted.filter(function (t) {
        return dayKey(new Date(t.deadline)) === key;
      });
      var day = buildDrawerDay(drawerDayTitle(off, d), mine, now);
      if (off === -1) {
        if (mine.length) {
          yesterday = day;
        }
      } else {
        week.push(day);
      }
    }
    drwList.innerHTML = "";
    var first = 0;
    if (yesterday) {
      yesterday.classList.add("full", "top");
      yesterday.style.gridRow = "1";
      drwList.appendChild(yesterday);
      first = 1;
    }
    var rows = Math.ceil(week.length / 2);
    week.forEach(function (day, i) {
      var row = i % rows;
      var col = Math.floor(i / rows);
      day.style.gridRow = String(row + first + 1);
      day.style.gridColumn = String(col + 1);
      if (row === 0 && !yesterday) {
        day.classList.add("top");
      }
      if (col === 0) {
        day.classList.add("left");
      } else {
        day.classList.add("right");
      }
      drwList.appendChild(day);
    });
  }

  /**
   * Slides the drawer open or shut, refreshing its days on the way open.
   * @param {boolean} open - true to open.
   */
  function setDrawerOpen(open) {
    drwOpen = open;
    drwEl.classList.add("anim");
    drwEl.classList.toggle("open", open);
    drwScrim.classList.toggle("show", open);
    if (open) {
      buildDrawerDeadlines();
      drwEl.style.setProperty("--drw-x", "0px");
      return;
    }
    drwEl.style.setProperty("--drw-x", "100%");
  }

  /**
   * Where a drag would leave the drawer, clamped to fully open or fully shut.
   * @param {Object} drag - the drag in progress.
   * @param {number} x - the pointer's current clientX.
   * @returns {number} px pushed right, 0 to the drawer's width.
   */
  function drawerDragX(drag, x) {
    return Math.min(drag.w, Math.max(0, drag.fromX + x - drag.x0));
  }

  /**
   * Starts a drag on the tab.
   * @param {PointerEvent} e - the pointerdown.
   */
  function startDrawerDrag(e) {
    drwTab.setPointerCapture(e.pointerId);
    drwEl.classList.remove("anim");
    if (!drwOpen) {
      buildDrawerDeadlines();
    }
    drwDrag = {
      x0: e.clientX,
      w: drwEl.offsetWidth,
      fromX: 0,
      moved: false
    };
    if (!drwOpen) {
      drwDrag.fromX = drwDrag.w;
    }
  }

  /**
   * Moves the drawer with the finger, once it's moved far enough to be a drag.
   * @param {PointerEvent} e - the pointermove.
   */
  function moveDrawerDrag(e) {
    if (!drwDrag) {
      return;
    }
    if (Math.abs(e.clientX - drwDrag.x0) > DRAWER_TAP_SLOP) {
      drwDrag.moved = true;
    }
    if (!drwDrag.moved) {
      return;
    }
    var x = drawerDragX(drwDrag, e.clientX);
    drwEl.style.setProperty("--drw-x", x + "px");
    drwScrim.classList.toggle("show", x < drwDrag.w);
  }

  /**
   * Ends a drag: a tap toggles the drawer, a drag snaps open past
   * DRAWER_SNAP_OPEN and shut otherwise.
   * @param {PointerEvent} e - the pointerup.
   */
  function endDrawerDrag(e) {
    if (!drwDrag) {
      return;
    }
    var drag = drwDrag;
    drwDrag = null;
    if (!drag.moved) {
      setDrawerOpen(!drwOpen);
      return;
    }
    var x = drawerDragX(drag, e.clientX);
    setDrawerOpen(x < drag.w * (1 - DRAWER_SNAP_OPEN));
  }

  /**
   * Shows how many non-blank lines the choice list has.
   */
  function updateDrawerChoiceCount() {
    var lines = drwChoiceBox.value.split("\n").filter(function (l) {
      return l.trim() !== "";
    });
    drwChoiceCount.textContent = "lines: " + lines.length;
  }

  /**
   * Saves the choice list where Hex 2^'s lockout reads it.
   */
  function saveChoices() {
    try {
      localStorage.setItem(CHOICES_KEY, drwChoiceBox.value);
    } catch (e) {
      // storage blocked; the list just won't outlive the page
    }
  }

  /**
   * Copies the list to the clipboard and empties it, but only once the copy has
   * worked, so a blocked clipboard can't eat the list. Same as Hex 2^'s.
   */
  function cutDrawerChoices() {
    var text = drwChoiceBox.value;
    if (text.trim() === "") {
      toast("nothing to cut");
      return;
    }
    if (!navigator.clipboard) {
      toast("couldn't copy - text kept");
      return;
    }
    navigator.clipboard.writeText(text).then(function () {
      drwChoiceBox.value = "";
      saveChoices();
      updateDrawerChoiceCount();
      toast("cut");
    }, function () {
      toast("couldn't copy - text kept");
    });
  }

  /**
   * Loads the shared choice list and wires the tab and the box.
   */
  function initDrawer() {
    if (!drwEl) {
      return;
    }
    try {
      drwChoiceBox.value = localStorage.getItem(CHOICES_KEY) || "";
    } catch (e) {
      // storage blocked; the box starts empty
    }
    updateDrawerChoiceCount();
    drwChoiceBox.addEventListener("input", function () {
      saveChoices();
      updateDrawerChoiceCount();
    });
    document.getElementById("drwCut").addEventListener("click",
      cutDrawerChoices);
    drwTab.addEventListener("pointerdown", startDrawerDrag);
    drwTab.addEventListener("pointermove", moveDrawerDrag);
    drwTab.addEventListener("pointerup", endDrawerDrag);
    drwTab.addEventListener("pointercancel", function () {
      drwDrag = null;
      setDrawerOpen(drwOpen);
    });
  }

  // -------------------------------- idle grass -------------------------------
```

---

### Block 5: Replace [falsedge.js lines 4191-4193](../falsedge.js#L4191-L4193)

```js
  refreshUndoRedoButtons();
  initIdleGrass();
})();
```

With:

```js
  refreshUndoRedoButtons();
  initIdleGrass();
  initDrawer();
})();
```

---

### Block 6: changelog

increment: +0.1 (v2.34 → v2.35)

- New **drawer** UI feature: pull the little tab on the right edge (or tap it) to see every active deadline from today to a week out, laid out by day, with times up front so it's easy to see what's taken. Close it with the ✕ or drag it back.
- Hex 2^'s choice list is in the drawer too. It's the same list in both places.

---
