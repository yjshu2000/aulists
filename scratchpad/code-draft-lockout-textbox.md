# Code draft: choice list text box on the lockout + tap grass for total

Last updated: 2026-12-08 18:29

**Text box**

- The dial moves up: its centre goes from 50% to 40% of the screen height. The Falsedge button and the text box button move with it, so they stay on the dial's face. 40% is a guess; needs a look on the phone.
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

### Block 3: Replace [hex2-core.js lines 73-75](../hex2-core.js#L73-L75)

```js
  const BREAK_MS = 30 * 1000;
  const EARN_POP_MS = 380;
  const FAKE_AD_MIN_S = 30;
```

With:

```js
  const BREAK_MS = 30 * 1000;
  const EARN_POP_MS = 400;
  // a tapped grass count shows the total through the .5s pop, then 1s more
  const EARN_TOTAL_MS = 1500;
  const FAKE_AD_MIN_S = 30;
```

---

### Block 4: Replace [hex2-core.js lines 1468-1470](../hex2-core.js#L1468-L1470)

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

### Block 5: Replace [hex2-core.js lines 1719-1729](../hex2-core.js#L1719-L1729)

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

### Block 6: Replace [hex2-core.js lines 1825-1828](../hex2-core.js#L1825-L1828)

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

### Block 7: Replace [hex2-core.js lines 2036-2042](../hex2-core.js#L2036-L2042)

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

### Block 8: Replace [style-hex2.css lines 431-432](../style-hex2.css#L431-L432)

The dial's size moves up here from `.pl-ring` (Block 10), so the buttons and the text box can line up with it.

```css
  .lockout {
    position: fixed;
```

With:

```css
  .lockout {
    /* the dial's centre and size, shared with the buttons on its face and the
       text box under it */
    --pl-top: 40%;
    --pl-d: 320px;
    position: fixed;
```

---

### Block 9: Replace [style-hex2.css lines 451-468](../style-hex2.css#L451-L468)

The card stops being centred by the lockout's flex and pins itself to the dial's centre instead. Text box spacing and sizes are guesses.

```css
  .lockout.peek .fake-ad,
  .lockout.peek .earn,
  .lockout.peek .pl-ring,
  .lockout.peek .lockout-card .hexbtn {
    opacity: 0.25;
  }
  .lockout-card {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    padding: 26px;
    text-align: center;
  }
  .lockout .hexbtn {
    min-width: 180px;
    min-height: 46px;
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
  /* sits on the dial's face, wherever the dial is */
  .lockout-card {
    position: absolute;
    left: 50%;
    top: var(--pl-top);
    transform: translate(-50%, -50%);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    padding: 26px;
    text-align: center;
  }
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

### Block 10: Replace [style-hex2.css lines 534-536](../style-hex2.css#L534-L536)

The pop goes from .45s to .5s (and the ✕'s wait from 380ms to 400ms, in Block 3).

```css
  .earn.pop {
    animation: earnpop .45s cubic-bezier(.2, 1.4, .4, 1);
  }
```

With:

```css
  .earn.pop {
    animation: earnpop .5s cubic-bezier(.2, 1.4, .4, 1);
  }
```

---

### Block 11: Replace [style-hex2.css lines 591-595](../style-hex2.css#L591-L595)

```css
  .pl-ring {
    --pl-d: 320px;
    position: absolute;
    left: 50%;
    top: 50%;
```

With:

```css
  .pl-ring {
    position: absolute;
    left: 50%;
    top: var(--pl-top);
```

---

### Block 12: changelog

increment: +0.1 (v2.31 → v2.32)

- Hex 2^ lockout: "Go to Aulists" is now **open text box**. List your choices one per line, and the dial's 1-12 picks one. It shows how many lines you've got, and **cut** copies the list to your clipboard and empties the box. The list stays between lockouts.
- The dial sits a bit higher to make room.
- Tap the grass count to see your current grass total for a second.

---
