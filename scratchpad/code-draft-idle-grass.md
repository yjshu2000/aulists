# Code draft: idle grass

Last updated: 2026-12-15 21:01

A button on the Grass Shop row, right-aligned under Go to Hex 2^, that pays +1 grass every 2 minutes. Look is V4 from the preview: a light 10% green fill sweeping left to right while it counts (label dimmed, "+1 [grass] in 120s"), then the jackplock dial's green outline and glow with green text when it's ready. Tapping it pays the grass, pops the new total like Hex 2^'s grass count, and starts the next 2 minutes straight away. Same rules as Hex 2^'s fake ad: hiding the page, switching away, losing focus, following a link or closing the tab starts it over; a refresh keeps it going. `shopCount` is renamed `readStoredInt`, since it's now used for the grass count and the timestamps too.

---

### Block 1: Replace [index.html lines 23-25](../index.html#L23-L25)

```html
<div class="page-nav-grass">
  <a class="btn" href="grass.html">&larr; Go to Grass Shop &larr;</a>
</div>
```

With:

```html
<div class="page-nav-grass">
  <a class="btn" href="grass.html">&larr; Go to Grass Shop &larr;</a>
  <button class="btn idle-grass" id="idleGrass"><span class="ig-fill"></span><span class="ig-lbl" id="idleGrassLbl"><span id="idleGrassNum">+1</span> <img src="assets/icon-grass.svg" alt="grass"> <span id="idleGrassIn">in 120s</span></span></button>
</div>
```

---

### Block 2: Replace [style-falsedge.css lines 857-864](../style-falsedge.css#L857-L864)

```css
  /* ---------------------------------- footer ------------------------------ */
  /* Its own row under the header, held to the left, arrows pointing the
     opposite way to the Hex 2^ link above it. */
  .page-nav-grass {
    display: flex;
    justify-content: flex-start;
    margin-top: 14px;
  }
```

With:

```css
  /* ---------------------------------- footer ------------------------------ */
  /* Its own row under the header: the shop link held left, arrows pointing the
     opposite way to the Hex 2^ link above it, and idle grass held right, just
     under that link. */
  .page-nav-grass {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-top: 14px;
  }

  /* ------------------------------- idle grass ----------------------------- */
  /* Fixed width, sized to the widest label, "+1 [icon] in 120s": 9 monospace
     characters, the 16px icon, two 4px gaps, 14px padding and 1px border on
     each side, plus 1ch of slack. Every label is centred inside it. */
  .idle-grass {
    /* the jackplock dial's green: --hex-green in style-hex2.css */
    --ig-glow: #2fad6a;
    position: relative;
    overflow: hidden;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: calc(10ch + 54px);
    min-height: 44px;
    font-variant-numeric: tabular-nums;
  }
  /* the left-to-right fill; falsedge.js runs --ig-p from 0% to 100% */
  .ig-fill {
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    width: var(--ig-p, 0%);
    background: color-mix(in srgb, var(--c-green) 10%, transparent);
    pointer-events: none;
  }
  /* dimmed while counting, like the Hex 2^ link's cooldown label */
  .ig-lbl {
    position: relative;
    z-index: 1;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    opacity: .38;
  }
  .ig-lbl img {
    display: block;
    width: 16px;
    height: 16px;
  }
  .idle-grass.ready {
    border-color: var(--ig-glow);
    box-shadow:
      0 0 0 1px color-mix(in srgb, var(--ig-glow) 35%, transparent),
      0 0 18px -2px color-mix(in srgb, var(--ig-glow) 70%, transparent);
  }
  .idle-grass.ready .ig-lbl {
    opacity: 1;
    color: var(--c-green);
  }
  /* Hex 2^'s earnpop, same curve; falsedge.js sets --ig-pop */
  .ig-lbl.pop {
    animation: igpop var(--ig-pop) cubic-bezier(.2, 1.4, .4, 1);
  }
  @keyframes igpop {
    0% { transform: scale(1); }
    35% { transform: scale(1.45); }
    100% { transform: scale(1); }
  }
```

---

### Block 3: Replace [falsedge.js lines 43-44](../falsedge.js#L43-L44)

```js
  var SHOP_BYPASS_KEY = "grass.shop.bypassers";
  var TIER_POINTS = [6, 3, 2, 1];
```

With:

```js
  var SHOP_BYPASS_KEY = "grass.shop.bypassers";
  // Idle grass: +1 grass every 2 minutes. Its start is saved so a refresh keeps
  // it, and leaving stamps when, so a load long after leaving starts fresh.
  var IDLE_GRASS_MS = 2 * 60 * 1000;
  var IDLE_START_KEY = "falsedge.idle.start";
  var IDLE_LEFT_KEY = "falsedge.idle.left";
  var IDLE_RELOAD_GRACE_MS = 1000;
  // Hex 2^'s pop: the scale-up, then the new total held a second more
  var IDLE_POP_MS = 500;
  var IDLE_TOTAL_MS = IDLE_POP_MS + 1000;
  var TIER_POINTS = [6, 3, 2, 1];
```

---

### Block 4: Replace [falsedge.js lines 2005-2010](../falsedge.js#L2005-L2010)

```js
  /**
   * Reads one of Grass Shop's purchase counters.
   * @param {string} key - the storage key.
   * @returns {number} the count, or 0 if unset or unreadable.
   */
  function shopCount(key) {
```

With:

```js
  /**
   * Reads a whole number from storage: a Grass Shop counter, the grass count or
   * an idle grass timestamp.
   * @param {string} key - the storage key.
   * @returns {number} the value, or 0 if unset or unreadable.
   */
  function readStoredInt(key) {
```

---

### Block 5: Replace [falsedge.js line 2023](../falsedge.js#L2023)

```js
    return state.pts + shopCount(SHOP_PTS_KEY);
```

With:

```js
    return state.pts + readStoredInt(SHOP_PTS_KEY);
```

---

### Block 6: Replace [falsedge.js line 2031](../falsedge.js#L2031)

```js
    return shopCount(SHOP_BYPASS_KEY) - state.bypassUsed;
```

With:

```js
    return readStoredInt(SHOP_BYPASS_KEY) - state.bypassUsed;
```

---

### Block 7: Replace [falsedge.js lines 3935-3937](../falsedge.js#L3935-L3937)

```js
  }

  // ---------------------------------- toast ----------------------------------
```

With:

```js
  }

  // -------------------------------- idle grass -------------------------------
  // The button under Go to Hex 2^. It plays by the Hex 2^ fake ad's rules:
  // hiding the page, losing focus or leaving starts it over, and only a refresh
  // keeps it going. The grass goes straight into GRASS_KEY, outside `state`, so
  // undo never takes it back.
  var idleBtn = document.getElementById("idleGrass");
  var idleLbl = document.getElementById("idleGrassLbl");
  var idleNum = document.getElementById("idleGrassNum");
  var idleIn = document.getElementById("idleGrassIn");
  var idleStart = 0;
  // true while the new total is popping, so the tick leaves the label alone
  var idlePopping = false;

  /**
   * Writes a whole number to storage.
   * @param {string} key - the storage key.
   * @param {number} n - the value.
   */
  function writeStoredInt(key, n) {
    try {
      localStorage.setItem(key, String(n));
    } catch (e) {
      // storage blocked; it just won't outlive the page
    }
  }

  /**
   * Forgets when the page last left.
   */
  function clearIdleLeft() {
    try {
      localStorage.removeItem(IDLE_LEFT_KEY);
    } catch (e) {
      // storage blocked; nothing was stamped
    }
  }

  /**
   * Starts the 2 minutes over from now.
   */
  function restartIdleGrass() {
    idleStart = Date.now();
    writeStoredInt(IDLE_START_KEY, idleStart);
    clearIdleLeft();
  }

  /**
   * Stamps when the page was hidden or lost focus, for the next load to see.
   */
  function leaveIdleGrass() {
    writeStoredInt(IDLE_LEFT_KEY, Date.now());
  }

  /**
   * Back on the page after leaving it: always a restart.
   */
  function returnIdleGrass() {
    if (!readStoredInt(IDLE_LEFT_KEY)) {
      return;
    }
    restartIdleGrass();
  }

  /**
   * Whether this page load was a refresh.
   * @returns {boolean}
   */
  function pageWasReloaded() {
    var nav = null;
    if (window.performance && performance.getEntriesByType) {
      nav = performance.getEntriesByType("navigation")[0];
    }
    if (!nav) {
      return false;
    }
    return nav.type === "reload";
  }

  /**
   * Sets an element's text, skipping the write when nothing changed.
   * @param {Element} el - the element.
   * @param {string} text - the new text.
   */
  function setText(el, text) {
    if (el.textContent !== text) {
      el.textContent = text;
    }
  }

  /**
   * Redraws the fill and the countdown, every frame.
   */
  function tickIdleGrass() {
    if (!idlePopping) {
      var elapsed = Date.now() - idleStart;
      setText(idleNum, "+1");
      if (elapsed >= IDLE_GRASS_MS) {
        idleBtn.classList.add("ready");
        idleBtn.style.setProperty("--ig-p", "100%");
        idleIn.hidden = true;
      } else {
        var secs = Math.ceil((IDLE_GRASS_MS - elapsed) / 1000);
        idleBtn.classList.remove("ready");
        idleBtn.style.setProperty(
          "--ig-p", (elapsed / IDLE_GRASS_MS * 100) + "%");
        setText(idleIn, "in " + secs + "s");
        idleIn.hidden = false;
      }
    }
    requestAnimationFrame(tickIdleGrass);
  }

  /**
   * Pays the +1, pops the new total the way Hex 2^ does, and starts the next 2
   * minutes straight away.
   */
  function collectIdleGrass() {
    if (idlePopping || !idleBtn.classList.contains("ready")) {
      return;
    }
    writeStoredInt(GRASS_KEY, readStoredInt(GRASS_KEY) + 1);
    restartIdleGrass();
    idlePopping = true;
    setText(idleNum, String(grassBalance()));
    idleLbl.classList.add("pop");
    setTimeout(function () {
      idleLbl.classList.remove("pop");
      idlePopping = false;
    }, IDLE_TOTAL_MS);
  }

  /**
   * Keeps the saved start on a refresh and starts fresh on any other load, then
   * wires the button, the leave and return events, and the tick.
   */
  function initIdleGrass() {
    if (!idleBtn) {
      return;
    }
    idleBtn.style.setProperty("--ig-pop", IDLE_POP_MS + "ms");
    idleStart = readStoredInt(IDLE_START_KEY);
    var left = readStoredInt(IDLE_LEFT_KEY);
    var keep = pageWasReloaded() && idleStart > 0;
    if (left && Date.now() - left > IDLE_RELOAD_GRACE_MS) {
      keep = false;
    }
    if (keep) {
      clearIdleLeft();
    } else {
      restartIdleGrass();
    }
    idleBtn.addEventListener("click", collectIdleGrass);
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) {
        leaveIdleGrass();
        return;
      }
      returnIdleGrass();
    });
    window.addEventListener("blur", leaveIdleGrass);
    window.addEventListener("focus", returnIdleGrass);
    requestAnimationFrame(tickIdleGrass);
  }

  // ---------------------------------- toast ----------------------------------
```

---

### Block 8: Replace [falsedge.js lines 4016-4018](../falsedge.js#L4016-L4018)

```js
  render();
  refreshUndoRedoButtons();
})();
```

With:

```js
  render();
  refreshUndoRedoButtons();
  initIdleGrass();
})();
```

---

### Block 9: changelog

increment: +0.1 (v2.33 → v2.34)

- New **idle grass** button under Go to Hex 2^: +1 grass every 2 minutes. Tap it when it glows to collect.
- It follows Hex 2^'s ad rules: leaving the page, switching apps or tabs, or locking the screen starts it over. A refresh doesn't.

---
