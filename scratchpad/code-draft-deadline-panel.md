# Code draft: deadline panel

Last updated: 2026-12-15 22:30

A pull tab on the right edge (24px wide, 128px tall, vertically centred; it takes taps 12px past its edges). Drag it left and the panel follows; let go before 40% of the way and it slides back. Tapping it opens it too. Open, the tab widens to 52px with a ✕: tap the ✕ or drag the tab back right to close. The page behind dims.

Inside: every active deadline by day. Yesterday across the top only when a task is still due there, then today through a week out (the most the date picker allows) in two columns, down the left then down the right. Bold day titles (today's in sky blue), one line per task as `16:00 - text…`, times bright and bold, text dimmed, passed times a little dimmer, `-` for an empty day. 1px lines between days, a brighter 1px middle line. Under that, the choice list: the same `hex2.choices` list Hex 2^'s lockout shows, with `lines: N` and a **cut** that only empties the box once the copy worked.

It's rebuilt on every `render()` and on every open, so it always matches the active tasks. Panel width is the preview's "widest" (`min(420px, 92vw)`), the box is 6 rows. It sits above the undo pill and under the toasts.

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

<div class="dp-scrim" id="dpScrim"></div>
<div class="dp" id="dp">
  <button class="dp-tab" id="dpTab" aria-label="Deadlines"><span class="dp-grip"></span><span class="dp-x">&#10005;</span></button>
  <div class="dp-scroll">
    <div class="dp-list" id="dpList"></div>
    <div class="dp-choices">
      <textarea class="dp-choice-box" id="dpChoiceBox" rows="6"></textarea>
      <div class="dp-choice-bar">
        <span class="dp-choice-count" id="dpChoiceCount">lines: 0</span>
        <button class="btn" id="dpCut">cut</button>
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

  /* ----------------------------- deadline panel --------------------------- */
  /* Pulled out from the right edge by its tab. --dp-x is how far right it sits:
     100% is closed with only the tab showing, 0 is open. Above the undo pill,
     under the toasts. */
  .dp-scrim {
    position: fixed;
    inset: 0;
    z-index: 71;
    background: rgba(8, 9, 13, .6);
    opacity: 0;
    pointer-events: none;
    transition: opacity .2s ease;
  }
  .dp-scrim.show {
    opacity: 1;
  }
  .dp {
    --dp-x: 100%;
    --tab-h: 128px;
    position: fixed;
    top: 50%;
    right: 0;
    z-index: 72;
    width: min(420px, 92vw);
    max-height: 86vh;
    transform: translate(var(--dp-x), -50%);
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
  /* on while it slides by itself, off while it follows a finger */
  .dp.anim {
    transition: transform .22s ease;
  }
  .dp-scroll {
    overflow-y: auto;
    padding: 14px 14px 12px;
  }
  /* sticks out of the panel's left edge: a grip while closed, the x once open */
  .dp-tab {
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
  /* invisible, but part of the tab, so taps land 12px past what it looks like */
  .dp-tab::before {
    content: "";
    position: absolute;
    top: -12px;
    bottom: -12px;
    left: -12px;
    right: 0;
  }
  .dp-grip {
    width: 3px;
    height: 40%;
    border-radius: 2px;
    background: color-mix(in srgb, var(--c-sky) 70%, transparent);
  }
  .dp-x {
    display: none;
  }
  .dp.open .dp-tab {
    width: 52px;
  }
  .dp.open .dp-grip {
    display: none;
  }
  .dp.open .dp-x {
    display: block;
  }

  /* Yesterday (only when it has a task) across the top, then today through a
     week out, down the left column and on down the right. The lines between
     days run up to the middle line, which is brighter. */
  .dp-list {
    display: grid;
    grid-template-columns: 1fr 1fr;
  }
  .dp-day {
    position: relative;
    min-width: 0;
    padding: 8px 10px 6px;
  }
  .dp-day::before {
    content: "";
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 1px;
    background: color-mix(in srgb, var(--line) 50%, var(--faint));
  }
  .dp-day.top {
    padding-top: 0;
  }
  .dp-day.top::before {
    display: none;
  }
  .dp-day.left {
    padding-left: 0;
  }
  .dp-day.right {
    border-left: 1px solid var(--muted);
    padding-right: 0;
  }
  .dp-day.full {
    grid-column: 1 / -1;
    padding-left: 0;
    padding-right: 0;
  }
  .dp-day-title {
    font-size: 13px;
    font-weight: 700;
    letter-spacing: .04em;
  }
  .dp-day-title.today {
    color: var(--c-sky);
  }
  /* the times are the point, so they're bright and the text is dimmed */
  .dp-task {
    font-size: 13px;
    line-height: 1.6;
    color: var(--muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .dp-time {
    color: var(--text);
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
  /* passed: a little dimmer than the live times, brighter than the text */
  .dp-task.past .dp-time {
    color: color-mix(in srgb, var(--text) 60%, var(--muted));
  }
  .dp-none {
    font-size: 12px;
    color: var(--faint);
    line-height: 1.6;
  }

  /* the choice list, Hex 2^'s box in Falsedge's palette */
  .dp-choices {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 14px;
    padding-top: 12px;
    border-top: 1px solid var(--line-soft);
  }
  .dp-choice-box {
    width: 100%;
    overflow-y: auto;
    border-radius: 12px;
    padding: 10px 12px;
    font-size: 14px;
  }
  .dp-choice-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .dp-choice-count {
    color: var(--muted);
    font-size: 13px;
  }
  .dp-choice-bar .btn {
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
  // Deadline panel: a released drag opens it once it's out past this share of
  // its width, and movement under TAP_SLOP px is a tap on the tab, not a drag.
  var PANEL_SNAP_OPEN = 0.4;
  var PANEL_TAP_SLOP = 6;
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
    buildDeadlineList();
  }

  // ------------------------------ deadline panel -----------------------------
  // Pulled out from the right edge by its tab: every active deadline from
  // yesterday to a week out, by day, then the choice list Hex 2^'s lockout
  // shows too.
  var dpEl = document.getElementById("dp");
  var dpTab = document.getElementById("dpTab");
  var dpScrim = document.getElementById("dpScrim");
  var dpList = document.getElementById("dpList");
  var dpChoiceBox = document.getElementById("dpChoiceBox");
  var dpChoiceCount = document.getElementById("dpChoiceCount");
  var dpOpen = false;
  // the drag in progress, if any: {x0, w, fromX, moved}
  var dpDrag = null;

  /**
   * A panel day's title.
   * @param {number} offset - days from today, -1 to 7.
   * @param {Date} d - the day.
   * @returns {string} "Yesterday (Mon)", "Today (Tue)" or "Dec 16 (Wed)".
   */
  function panelDayTitle(offset, d) {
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
   * Builds one panel day: its title, then a line per task, or "-" if none.
   * @param {string} title - the day's title.
   * @param {Array} tasks - the day's tasks, sorted by deadline.
   * @param {Date} now - the reference moment.
   * @returns {Element} the day.
   */
  function buildPanelDay(title, tasks, now) {
    var day = el("div", "dp-day");
    day.appendChild(el("div", "dp-day-title", title));
    if (!tasks.length) {
      day.appendChild(el("div", "dp-none", "-"));
    }
    tasks.forEach(function (t) {
      var at = new Date(t.deadline);
      var row = el("div", "dp-task");
      if (at < now) {
        row.classList.add("past");
      }
      row.appendChild(el("span", "dp-time", hhmm(at)));
      row.appendChild(document.createTextNode(" - " + t.text));
      day.appendChild(row);
    });
    return day;
  }

  /**
   * Rebuilds the panel's days: yesterday across the top if it has a task, then
   * today through a week out, down the left column and on down the right.
   */
  function buildDeadlineList() {
    if (!dpList) {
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
      var day = buildPanelDay(panelDayTitle(off, d), mine, now);
      if (off === -1) {
        if (mine.length) {
          yesterday = day;
        }
      } else {
        week.push(day);
      }
    }
    dpList.innerHTML = "";
    var first = 0;
    if (yesterday) {
      yesterday.classList.add("full", "top");
      yesterday.style.gridRow = "1";
      dpList.appendChild(yesterday);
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
      dpList.appendChild(day);
    });
  }

  /**
   * Slides the panel open or shut, refreshing its days on the way open.
   * @param {boolean} open - true to open.
   */
  function setPanelOpen(open) {
    dpOpen = open;
    dpEl.classList.add("anim");
    dpEl.classList.toggle("open", open);
    dpScrim.classList.toggle("show", open);
    if (open) {
      buildDeadlineList();
      dpEl.style.setProperty("--dp-x", "0px");
      return;
    }
    dpEl.style.setProperty("--dp-x", "100%");
  }

  /**
   * Where a drag would leave the panel, clamped to fully open or fully shut.
   * @param {Object} drag - the drag in progress.
   * @param {number} x - the pointer's current clientX.
   * @returns {number} px pushed right, 0 to the panel's width.
   */
  function panelDragX(drag, x) {
    return Math.min(drag.w, Math.max(0, drag.fromX + x - drag.x0));
  }

  /**
   * Starts a drag on the tab.
   * @param {PointerEvent} e - the pointerdown.
   */
  function startPanelDrag(e) {
    dpTab.setPointerCapture(e.pointerId);
    dpEl.classList.remove("anim");
    if (!dpOpen) {
      buildDeadlineList();
    }
    dpDrag = {
      x0: e.clientX,
      w: dpEl.offsetWidth,
      fromX: 0,
      moved: false
    };
    if (!dpOpen) {
      dpDrag.fromX = dpDrag.w;
    }
  }

  /**
   * Moves the panel with the finger, once it's moved far enough to be a drag.
   * @param {PointerEvent} e - the pointermove.
   */
  function movePanelDrag(e) {
    if (!dpDrag) {
      return;
    }
    if (Math.abs(e.clientX - dpDrag.x0) > PANEL_TAP_SLOP) {
      dpDrag.moved = true;
    }
    if (!dpDrag.moved) {
      return;
    }
    var x = panelDragX(dpDrag, e.clientX);
    dpEl.style.setProperty("--dp-x", x + "px");
    dpScrim.classList.toggle("show", x < dpDrag.w);
  }

  /**
   * Ends a drag: a tap toggles the panel, a drag snaps open past
   * PANEL_SNAP_OPEN and shut otherwise.
   * @param {PointerEvent} e - the pointerup.
   */
  function endPanelDrag(e) {
    if (!dpDrag) {
      return;
    }
    var drag = dpDrag;
    dpDrag = null;
    if (!drag.moved) {
      setPanelOpen(!dpOpen);
      return;
    }
    var x = panelDragX(drag, e.clientX);
    setPanelOpen(x < drag.w * (1 - PANEL_SNAP_OPEN));
  }

  /**
   * Shows how many non-blank lines the choice list has.
   */
  function updatePanelChoiceCount() {
    var lines = dpChoiceBox.value.split("\n").filter(function (l) {
      return l.trim() !== "";
    });
    dpChoiceCount.textContent = "lines: " + lines.length;
  }

  /**
   * Saves the choice list where Hex 2^'s lockout reads it.
   */
  function saveChoices() {
    try {
      localStorage.setItem(CHOICES_KEY, dpChoiceBox.value);
    } catch (e) {
      // storage blocked; the list just won't outlive the page
    }
  }

  /**
   * Copies the list to the clipboard and empties it, but only once the copy has
   * worked, so a blocked clipboard can't eat the list. Same as Hex 2^'s.
   */
  function cutPanelChoices() {
    var text = dpChoiceBox.value;
    if (text.trim() === "") {
      toast("nothing to cut");
      return;
    }
    if (!navigator.clipboard) {
      toast("couldn't copy - text kept");
      return;
    }
    navigator.clipboard.writeText(text).then(function () {
      dpChoiceBox.value = "";
      saveChoices();
      updatePanelChoiceCount();
      toast("cut");
    }, function () {
      toast("couldn't copy - text kept");
    });
  }

  /**
   * Loads the shared choice list and wires the tab and the box.
   */
  function initDeadlinePanel() {
    if (!dpEl) {
      return;
    }
    try {
      dpChoiceBox.value = localStorage.getItem(CHOICES_KEY) || "";
    } catch (e) {
      // storage blocked; the box starts empty
    }
    updatePanelChoiceCount();
    dpChoiceBox.addEventListener("input", function () {
      saveChoices();
      updatePanelChoiceCount();
    });
    document.getElementById("dpCut").addEventListener("click", cutPanelChoices);
    dpTab.addEventListener("pointerdown", startPanelDrag);
    dpTab.addEventListener("pointermove", movePanelDrag);
    dpTab.addEventListener("pointerup", endPanelDrag);
    dpTab.addEventListener("pointercancel", function () {
      dpDrag = null;
      setPanelOpen(dpOpen);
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
  initDeadlinePanel();
})();
```

---

### Block 6: changelog

increment: +0.1 (v2.34 → v2.35)

- New **deadlines panel**: pull the little tab on the right edge (or tap it) to see every active deadline from today to a week out, laid out by day, with times up front so it's easy to see what's taken. Close it with the ✕ or drag it back.
- Hex 2^'s choice list is in the panel too. It's the same list in both places.

---
