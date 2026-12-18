# Code draft: drawer blocks taps, swipe right to close

Last updated: 2026-12-17 21:58

While the drawer is open, the dimmed page takes taps and does nothing with them, so nothing underneath can be hit. Swiping right on the open drawer, anywhere but the text box or a button, drags it shut the same way the tab does: it follows the finger, closes past the snap point, slides back open short of it. The closed tab no longer opens on a tap, only on a drag; the open tab's ✕ still closes on a tap. A tap on the drawer itself does nothing. Swiping up and down still scrolls the drawer (`touch-action: pan-y`). The listeners move from the tab to the whole drawer, which the tab is inside. Also: every drawer font size drops 1px, and the days go in one column, set by a new `DRAWER_COLUMNS` (2 brings back the two-column layout).

---

### Block 1: Replace [style-falsedge.css lines 1055-1057](../style-falsedge.css#L1055-L1057)

```css
  .drw-scrim.show {
    opacity: 1;
  }
```

With:

```css
  .drw-scrim.show {
    opacity: 1;
    pointer-events: auto;
  }
```

---

### Block 2: Replace [style-falsedge.css lines 1081-1084](../style-falsedge.css#L1081-L1084)

```css
  .drw-scroll {
    overflow-y: auto;
    padding: 14px 14px 12px;
  }
```

With:

```css
  .drw-scroll {
    overflow-y: auto;
    padding: 14px 14px 12px;
    touch-action: pan-y;
  }
```

---

### Block 3: Replace [style-falsedge.css lines 1134-1137](../style-falsedge.css#L1134-L1137)

```css
  .drw-list {
    display: grid;
    grid-template-columns: 1fr 1fr;
  }
```

With:

```css
  .drw-list {
    display: grid;
  }
```

---

### Block 4: Replace [style-falsedge.css line 1171](../style-falsedge.css#L1171)

```css
    font-size: 13px;
```

With:

```css
    font-size: 12px;
```

---

### Block 5: Replace [style-falsedge.css line 1179](../style-falsedge.css#L1179)

```css
    font-size: 13px;
```

With:

```css
    font-size: 12px;
```

---

### Block 6: Replace [style-falsedge.css line 1195](../style-falsedge.css#L1195)

```css
    font-size: 12px;
```

With:

```css
    font-size: 11px;
```

---

### Block 7: Replace [style-falsedge.css line 1213](../style-falsedge.css#L1213)

```css
    font-size: 14px;
```

With:

```css
    font-size: 13px;
```

---

### Block 8: Replace [style-falsedge.css line 1222](../style-falsedge.css#L1222)

```css
    font-size: 13px;
```

With:

```css
    font-size: 12px;
```

---

### Block 9: Replace [falsedge.js line 55](../falsedge.js#L55)

```js
  var DRAWER_TAP_SLOP = 6;
```

With:

```js
  var DRAWER_TAP_SLOP = 6;
  var DRAWER_COLUMNS = 1;
```

---

### Block 10: Replace [falsedge.js line 4035](../falsedge.js#L4035)

```js
    drwList.innerHTML = "";
```

With:

```js
    drwList.innerHTML = "";
    drwList.style.gridTemplateColumns = "repeat(" + DRAWER_COLUMNS + ", 1fr)";
```

---

### Block 11: Replace [falsedge.js line 4043](../falsedge.js#L4043)

```js
    var rows = Math.ceil(week.length / 2);
```

With:

```js
    var rows = Math.ceil(week.length / DRAWER_COLUMNS);
```

---

### Block 12: Replace [falsedge.js lines 4088-4107](../falsedge.js#L4088-L4107)

```js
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
```

With:

```js
  /**
   * Starts a drag on the tab, or on the open drawer itself (but not its text
   * box or buttons).
   * @param {PointerEvent} e - the pointerdown.
   */
  function startDrawerDrag(e) {
    var fromTab = Boolean(e.target.closest(".drw-tab"));
    if (!fromTab) {
      if (!drwOpen || e.target.closest("textarea, button")) {
        return;
      }
    }
    drwEl.setPointerCapture(e.pointerId);
    drwEl.classList.remove("anim");
    if (!drwOpen) {
      buildDrawerDeadlines();
    }
    drwDrag = {
      x0: e.clientX,
      w: drwEl.offsetWidth,
      fromX: 0,
      fromTab: fromTab,
      moved: false
    };
    if (!drwOpen) {
      drwDrag.fromX = drwDrag.w;
    }
  }
```

---

### Block 13: Replace [falsedge.js lines 4128-4145](../falsedge.js#L4128-L4145)

```js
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
```

With:

```js
  /**
   * Ends a drag: a tap on the open tab's x closes the drawer, a drag snaps open
   * past DRAWER_SNAP_OPEN and shut otherwise.
   * @param {PointerEvent} e - the pointerup.
   */
  function endDrawerDrag(e) {
    if (!drwDrag) {
      return;
    }
    var drag = drwDrag;
    drwDrag = null;
    if (!drag.moved) {
      if (drag.fromTab && drwOpen) {
        setDrawerOpen(false);
      }
      return;
    }
    var x = drawerDragX(drag, e.clientX);
    setDrawerOpen(x < drag.w * (1 - DRAWER_SNAP_OPEN));
  }
```

---

### Block 14: Replace [falsedge.js lines 4211-4217](../falsedge.js#L4211-L4217)

```js
    drwTab.addEventListener("pointerdown", startDrawerDrag);
    drwTab.addEventListener("pointermove", moveDrawerDrag);
    drwTab.addEventListener("pointerup", endDrawerDrag);
    drwTab.addEventListener("pointercancel", function () {
      drwDrag = null;
      setDrawerOpen(drwOpen);
    });
```

With:

```js
    drwEl.addEventListener("pointerdown", startDrawerDrag);
    drwEl.addEventListener("pointermove", moveDrawerDrag);
    drwEl.addEventListener("pointerup", endDrawerDrag);
    drwEl.addEventListener("pointercancel", function () {
      drwDrag = null;
      setDrawerOpen(drwOpen);
    });
```

---

### Block 15: changelog

increment: +0.0.1 (v2.35.1 → v2.35.2)

- Tapping the dimmed page while the drawer is open no longer taps what's underneath.
- Swipe right on the drawer to close it.
- The closed tab opens by dragging only, not tapping.
- The drawer's days are in one column for now, and its text is 1px smaller.

---
