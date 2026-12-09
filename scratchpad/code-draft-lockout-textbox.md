# Code draft: choice list text box on the lockout + tap grass for total

Last updated: 2026-12-08 20:41

**Text box**

- **Already applied on its own (12-08 20:40, not pushed):** the dial's centre moved from 50% to 40% of the screen height, with the Falsedge/Aulists buttons following it (`--pl-top`, `--pl-d` on `.lockout`, `.lockout-card` pinned to the dial). The blocks below are against the file after that.
- "Go to Aulists" becomes **open text box**, which flips to **close text box** while the box is open.
- The text box sits just under the dial. Below it is `lines: N` (non-blank lines only) and a **cut** button.
- **Cut** copies the text to the clipboard and empties the box, but only once the copy has worked. If the clipboard is blocked, it toasts and keeps the text. An empty box toasts "nothing to cut".
- The text and whether the box was open are both saved (`hex2.choices`, `hex2.choices.open`), so the next lockout looks the way you left it.
- Pressing inside the box, its count or the cut button doesn't start a peek. While peeking, the whole thing fades to 25% like everything else.
- The dial's 1-12 picks a line. More than 12 lines, or a number past the last line: too bad.

**Tap the grass**

- Tapping the grass count (the `+1 🌱`) shows your current grass total with the same pop the ✕ uses (now .5s, and the ✕ waits 400ms instead of 380ms), holds it 1 second after the pop, then puts back `+1`, or `+2` if the dial hit.
- Tapping it again while the total's up restarts the pop and the second.
- Pressing it doesn't start a peek either.

**Magic numbers** (no behaviour change, except the pop)

- Hex: the dial's degrees per mark is `JACKPLOCK_DEG` (360 / 12) instead of `30` written 5 times. The grass pop's length lives in JS (`EARN_ANIM_MS`) and reaches the CSS as `--earn-pop`. The toast's 3200ms is `HEX_TOAST_MS`.
- Falsedge: the Hex 2^ link's 10s cooldown is one number (`HEX_COOL_MS` in `index.html`), which the CSS's three animations read as `--hex-cool`. Both toasts share `TOAST_MS`. The undo/redo cooldown is `PILL_COOLDOWN_MS`, and the swipe's click swallow is `SWALLOW_MS`.
- The `60 * 60 * 1000`s are left alone on purpose.

---

### Block 1: Replace [hex2.html lines 83-86](../hex2.html#L83-L86)

```html
  <div class="lockout-card">
    <a class="hexbtn navaway" id="go-falsedge" href="index.html">Go to Falsedge</a>
    <a class="hexbtn navaway" href="aulists.html">Go to Aulists</a>
  </div>
```

With:

```html
  <div class="lockout-card">
    <a class="hexbtn navaway" id="go-falsedge" href="index.html">Go to Falsedge</a>
    <button class="hexbtn" id="choice-toggle">open text box</button>
  </div>
  <div class="choice-wrap" id="choice-wrap">
    <textarea class="choice-box" id="choice-box" rows="6"></textarea>
    <div class="choice-bar">
      <span class="choice-count" id="choice-count">lines: 0</span>
      <button class="hexbtn" id="choice-cut">cut</button>
    </div>
  </div>
```

---

### Block 2: Replace [hex2-core.js lines 29-31](../hex2-core.js#L29-L31)

```js
  // the fake ad's roll while it's up, so a reload can't skip or reroll it
  const AD_KEY = "hex2.ad.active";
  const GRASS_KEY = "grass.count";
```

With:

```js
  // the fake ad's roll while it's up, so a reload can't skip or reroll it
  const AD_KEY = "hex2.ad.active";
  // the lockout's choice list, and whether its text box was left open
  const CHOICES_KEY = "hex2.choices";
  const CHOICES_OPEN_KEY = "hex2.choices.open";
  const GRASS_KEY = "grass.count";
```

---

### Block 3: Replace [hex2-core.js lines 47-48](../hex2-core.js#L47-L48)

```js
  const JACKPLOCK_MARKS = 12;
  const JACKPLOCK_ODDS = [12, 6, 4];
```

With:

```js
  const JACKPLOCK_MARKS = 12;
  const JACKPLOCK_DEG = 360 / JACKPLOCK_MARKS;
  const JACKPLOCK_ODDS = [12, 6, 4];
```

---

### Block 4: Replace [hex2-core.js lines 73-75](../hex2-core.js#L73-L75)

```js
  const BREAK_MS = 30 * 1000;
  const EARN_POP_MS = 380;
  const FAKE_AD_MIN_S = 30;
```

With:

```js
  const BREAK_MS = 30 * 1000;
  // the grass count's pop, which the CSS reads from --earn-pop; the ✕ closes
  // the lockout this far into it
  const EARN_ANIM_MS = 500;
  const EARN_POP_MS = 400;
  // a tapped grass count shows the total through the pop, then 1s more
  const EARN_TOTAL_MS = EARN_ANIM_MS + 1000;
  const HEX_TOAST_MS = 3200;
  const FAKE_AD_MIN_S = 30;
```

---

### Block 5: Replace [hex2-core.js lines 1468-1470](../hex2-core.js#L1468-L1470)

```js
  const earn = document.getElementById("earn");
  const earnNum = document.getElementById("earnNum");
  let fakeAdTotal = 0;
```

With:

```js
  const earn = document.getElementById("earn");
  const earnNum = document.getElementById("earnNum");
  let earnTotalTimer = 0;
  const choiceToggle = document.getElementById("choice-toggle");
  const choiceWrap = document.getElementById("choice-wrap");
  const choiceBox = document.getElementById("choice-box");
  const choiceCount = document.getElementById("choice-count");
  const choiceCut = document.getElementById("choice-cut");
  let fakeAdTotal = 0;
```

---

### Block 6: Replace [hex2-core.js line 1491](../hex2-core.js#L1491)

```js
      m.style.setProperty("--a", (h * 30) + "deg");
```

With:

```js
      m.style.setProperty("--a", (h * JACKPLOCK_DEG) + "deg");
```

---

### Block 7: Replace [hex2-core.js lines 1520-1530](../hex2-core.js#L1520-L1530)

```js
    const end = 360 + hour * 30;
    const start = performance.now();
    plRing.classList.add("show");
    function frame(now) {
      const t = Math.min(1, (now - start) / JACKPLOCK_SWEEP_MS);
      const a = end * jackplockEase(t);
      plHand.style.transform =
        "rotate(" + a.toFixed(2) + "deg)";
      marks.forEach(function (m, i) {
        m.classList.toggle(
          "lit", a >= 360 + (i + 1) * 30);
```

With:

```js
    const end = 360 + hour * JACKPLOCK_DEG;
    const start = performance.now();
    plRing.classList.add("show");
    function frame(now) {
      const t = Math.min(1, (now - start) / JACKPLOCK_SWEEP_MS);
      const a = end * jackplockEase(t);
      plHand.style.transform =
        "rotate(" + a.toFixed(2) + "deg)";
      marks.forEach(function (m, i) {
        m.classList.toggle(
          "lit", a >= 360 + (i + 1) * JACKPLOCK_DEG);
```

---

### Block 8: Replace [hex2-core.js line 1544](../hex2-core.js#L1544)

```js
    plHand.style.transform = "rotate(" + (360 + hour * 30) + "deg)";
```

With:

```js
    plHand.style.transform =
      "rotate(" + (360 + hour * JACKPLOCK_DEG) + "deg)";
```

---

### Block 9: Replace [hex2-core.js lines 1561-1564](../hex2-core.js#L1561-L1564)

```js
    const end = 360 + hour * 30;
    const start = performance.now();
    plRing.classList.add("show");
    marks.forEach(function (m, i) {
```

With:

```js
    const end = 360 + hour * JACKPLOCK_DEG;
    const start = performance.now();
    plRing.classList.add("show");
    marks.forEach(function (m, i) {
```

---

### Block 10: Replace [hex2-core.js lines 1719-1729](../hex2-core.js#L1719-L1729)

The pop moves into `popEarn` so the tap can share it. `popEarn` also cancels a pending switch-back, so an ad closing mid-display can't flip its total back to `+1`.

```js
    addGrass(award);
    if (!earn) {
      return;
    }
    earnNum.textContent = String(grassBalance());
    earn.classList.remove("pop");
    // reflow, so a second payout restarts the animation instead of ignoring it
    void earn.offsetWidth;
    earn.classList.add("pop");
  }

```

With:

```js
    addGrass(award);
    if (!earn) {
      return;
    }
    popEarn(String(grassBalance()));
  }

  // Swaps the grass count's number and replays its pop
  function popEarn(text) {
    clearTimeout(earnTotalTimer);
    earnNum.textContent = text;
    earn.classList.remove("pop");
    // reflow, so a second pop restarts the animation instead of ignoring it
    void earn.offsetWidth;
    earn.classList.add("pop");
  }

  // A tap on the grass count shows the current total for a moment, then puts
  // back the +1 or +2 this ad is worth
  function showGrassTotal() {
    popEarn(String(grassBalance()));
    earnTotalTimer = setTimeout(function () {
      let back = "+1";
      if (jackplockPending) {
        back = "+2";
      }
      earnNum.textContent = back;
    }, EARN_TOTAL_MS);
  }

  // Non-blank lines in the choice list, so the dial's 1-12 can pick one
  function updateChoiceCount() {
    const lines = choiceBox.value.split("\n").filter(function (l) {
      return l.trim() !== "";
    });
    choiceCount.textContent = "lines: " + lines.length;
  }

  // Opens or closes the choice list's text box and remembers which
  function setChoiceOpen(open) {
    choiceWrap.classList.toggle("open", open);
    if (open) {
      choiceToggle.textContent = "close text box";
      store.set(CHOICES_OPEN_KEY, "1");
      return;
    }
    choiceToggle.textContent = "open text box";
    store.remove(CHOICES_OPEN_KEY);
  }

  // Copies the list to the clipboard and empties the box, but only once the
  // copy has worked, so a blocked clipboard can't eat the list
  function cutChoices() {
    const text = choiceBox.value;
    if (text.trim() === "") {
      hexToast("nothing to cut");
      return;
    }
    if (!navigator.clipboard) {
      hexToast("couldn't copy - text kept");
      return;
    }
    navigator.clipboard.writeText(text).then(function () {
      choiceBox.value = "";
      store.remove(CHOICES_KEY);
      updateChoiceCount();
      hexToast("cut");
    }, function () {
      hexToast("couldn't copy - text kept");
    });
  }

```

---

### Block 11: Replace [hex2-core.js lines 1759-1761](../hex2-core.js#L1759-L1761)

```js
    hexToastTimer = setTimeout(function () {
      hexToastEl.classList.remove("show");
    }, 3200);
```

With:

```js
    hexToastTimer = setTimeout(function () {
      hexToastEl.classList.remove("show");
    }, HEX_TOAST_MS);
```

---

### Block 12: Replace [hex2-core.js lines 1825-1828](../hex2-core.js#L1825-L1828)

```js
  function startPeek(e) {
    if (e.target.closest(".fake-ad, .lockout-card .hexbtn")) {
      return;
    }
```

With:

```js
  function startPeek(e) {
    // the grass count and the choice list are controls, not places to peek
    if (e.target.closest(
      ".fake-ad, .lockout-card .hexbtn, .earn, .choice-wrap")) {
      return;
    }
```

---

### Block 13: Replace [hex2-core.js lines 2036-2042](../hex2-core.js#L2036-L2042)

```js
    if (lockout) {
      lockout.addEventListener("pointerdown", startPeek);
      lockout.addEventListener("pointerup", endPeek);
      lockout.addEventListener("pointercancel", endPeek);
      // a finger dragged off-screen would otherwise leave the board visible
      lockout.addEventListener("pointerleave", endPeek);
    }
```

With:

```js
    if (lockout) {
      lockout.addEventListener("pointerdown", startPeek);
      lockout.addEventListener("pointerup", endPeek);
      lockout.addEventListener("pointercancel", endPeek);
      // a finger dragged off-screen would otherwise leave the board visible
      lockout.addEventListener("pointerleave", endPeek);
      earn.style.setProperty("--earn-pop", EARN_ANIM_MS + "ms");
      earn.addEventListener("click", showGrassTotal);
      choiceBox.value = store.get(CHOICES_KEY) || "";
      updateChoiceCount();
      setChoiceOpen(store.get(CHOICES_OPEN_KEY) === "1");
      choiceToggle.addEventListener("click", function () {
        setChoiceOpen(!choiceWrap.classList.contains("open"));
      });
      choiceBox.addEventListener("input", function () {
        store.set(CHOICES_KEY, choiceBox.value);
        updateChoiceCount();
      });
      choiceCut.addEventListener("click", cutChoices);
    }
```

---

### Block 14: Replace [style-hex2.css lines 455-460](../style-hex2.css#L455-L460)

```css
  .lockout.peek .fake-ad,
  .lockout.peek .earn,
  .lockout.peek .pl-ring,
  .lockout.peek .lockout-card .hexbtn {
    opacity: 0.25;
  }
```

With:

```css
  .lockout.peek .fake-ad,
  .lockout.peek .earn,
  .lockout.peek .pl-ring,
  .lockout.peek .lockout-card .hexbtn,
  .lockout.peek .choice-wrap {
    opacity: 0.25;
  }
```

---

### Block 15: Replace [style-hex2.css lines 474-477](../style-hex2.css#L474-L477)

Text box spacing and sizes are guesses.

```css
  .lockout .hexbtn {
    min-width: 180px;
    min-height: 46px;
  }
```

With:

```css
  .lockout .hexbtn {
    min-width: 180px;
    min-height: 46px;
  }
  /* the choice list, just under the dial; the dial's 1-12 picks a line */
  .choice-wrap {
    position: absolute;
    left: 50%;
    top: calc(var(--pl-top) + var(--pl-d) / 2 + 12px);
    transform: translateX(-50%);
    width: min(320px, calc(100% - 32px));
    display: none;
    flex-direction: column;
    gap: 8px;
  }
  .choice-wrap.open {
    display: flex;
  }
  /* 16px, or a phone zooms in on focus. Form controls do not inherit the page
     font, hence font-family. */
  .choice-box {
    width: 100%;
    resize: none;
    background: var(--hex-panel);
    border: 1px solid var(--hex-line);
    border-radius: 12px;
    padding: 10px 12px;
    color: var(--hex-ink);
    font-family: inherit;
    font-size: 16px;
  }
  .choice-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .choice-count {
    color: var(--hex-ink-dim);
    font-size: 13px;
  }
  .lockout .choice-bar .hexbtn {
    min-width: 0;
    min-height: 36px;
  }
```

---

### Block 16: Replace [style-hex2.css lines 543-545](../style-hex2.css#L543-L545)

The pop's length now comes from `EARN_ANIM_MS` (.45s → .5s) via `--earn-pop`. The ✕'s wait goes from 380ms to 400ms in the same constants block.

```css
  .earn.pop {
    animation: earnpop .45s cubic-bezier(.2, 1.4, .4, 1);
  }
```

With:

```css
  .earn.pop {
    animation: earnpop var(--earn-pop) cubic-bezier(.2, 1.4, .4, 1);
  }
```

---

### Block 17: Replace [index.html lines 40-48](../index.html#L40-L48)

```html
// 10s initial block on the button on page loads
// Must match the 10s keyframes in style-falsedge.css.
(function () {
  var link = document.getElementById("hexLink");
  link.classList.add("cooling");
  setTimeout(function () {
    link.classList.remove("cooling");
  }, 10000);
})();
```

With:

```html
// 10s initial block on the button on page loads. The three cooling animations
// in style-falsedge.css read their length from --hex-cool, set here.
(function () {
  var HEX_COOL_MS = 10000;
  var link = document.getElementById("hexLink");
  link.style.setProperty("--hex-cool", HEX_COOL_MS + "ms");
  link.classList.add("cooling");
  setTimeout(function () {
    link.classList.remove("cooling");
  }, HEX_COOL_MS);
})();
```

---

### Block 18: Replace [style-falsedge.css line 46](../style-falsedge.css#L46)

```css
    animation: hexUndim 10s step-end forwards;
```

With:

```css
    animation: hexUndim var(--hex-cool) step-end forwards;
```

---

### Block 19: Replace [style-falsedge.css line 57](../style-falsedge.css#L57)

```css
    animation: hexReveal 10s linear forwards;
```

With:

```css
    animation: hexReveal var(--hex-cool) linear forwards;
```

---

### Block 20: Replace [style-falsedge.css line 68](../style-falsedge.css#L68)

```css
    animation: hexLead 10s linear forwards;
```

With:

```css
    animation: hexLead var(--hex-cool) linear forwards;
```

---

### Block 21: Replace [falsedge.js lines 11-12](../falsedge.js#L11-L12)

```js
  var COPY_WINDOW_MS = 10 * 60 * 1000;
  var DAY_MS = 24 * 60 * 60 * 1000;
```

With:

```js
  var COPY_WINDOW_MS = 10 * 60 * 1000;
  // how long a toast, plain or red, stays up
  var TOAST_MS = 2200;
  // undo and redo both grey out this long after either is tapped
  var PILL_COOLDOWN_MS = 500;
  var DAY_MS = 24 * 60 * 60 * 1000;
```

---

### Block 22: Replace [falsedge.js lines 1352-1354](../falsedge.js#L1352-L1354)

```js
    redToastTimer = setTimeout(function () {
      redToastEl.classList.remove("show");
    }, 2200);
```

With:

```js
    redToastTimer = setTimeout(function () {
      redToastEl.classList.remove("show");
    }, TOAST_MS);
```

---

### Block 23: Replace [falsedge.js lines 2513-2514](../falsedge.js#L2513-L2514)

```js
    var BIAS = 1.5;
    var origBg = "";
```

With:

```js
    var BIAS = 1.5;
    // after a swipe, a tap landing on a button is swallowed for this long
    var SWALLOW_MS = 350;
    var origBg = "";
```

---

### Block 24: Replace [falsedge.js lines 2568-2570](../falsedge.js#L2568-L2570)

```js
        setTimeout(function () {
          btn.removeEventListener("click", swallow, true);
        }, 350);
```

With:

```js
        setTimeout(function () {
          btn.removeEventListener("click", swallow, true);
        }, SWALLOW_MS);
```

---

### Block 25: Replace [falsedge.js lines 3851-3853](../falsedge.js#L3851-L3853)

```js
    toastTimer = setTimeout(function () {
      toastEl.classList.remove("show");
    }, 2200);
```

With:

```js
    toastTimer = setTimeout(function () {
      toastEl.classList.remove("show");
    }, TOAST_MS);
```

---

### Block 26: Replace [falsedge.js lines 3882-3885](../falsedge.js#L3882-L3885)

```js
      setTimeout(function () {
        undoBtn.classList.remove("cooldown");
        redoBtn.classList.remove("cooldown");
      }, 500);
```

With:

```js
      setTimeout(function () {
        undoBtn.classList.remove("cooldown");
        redoBtn.classList.remove("cooldown");
      }, PILL_COOLDOWN_MS);
```

---

### Block 27: changelog

increment: +0.1 (v2.31.1 → v2.32)

- Hex 2^ lockout: "Go to Aulists" is now **open text box**. List your choices one per line, and the dial's 1-12 picks one. It shows how many lines you've got, and **cut** copies the list to your clipboard and empties the box. The list stays between lockouts.
- The dial sits a bit higher to make room.
- Tap the grass count to see your current grass total for a second. Its pop is a touch longer now (.5s).

---
