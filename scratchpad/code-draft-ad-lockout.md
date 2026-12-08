# Code draft: ad lockout persistence + clover → jackplock rename

Last updated: 2026-12-08 17:58

Redrafted against v2.27.2; rechecked 12-08 against v2.30.2 (hex files unchanged since, every block still matches). The 09-30 version was never applied; its spec carries over, its line numbers didn't.

1. **Ad lockout persistence** (Blocks 1–2, 4–9). While the fake ad is up, its roll (ad length + where the dial lands) is saved in `hex2.ad.active`. A reload or direct visit brings back the same ad and the same landing, so nothing can be rerolled. The break timer is gated on Falsedge data existing, so typing the URL no longer skips it. Falsedge's "Go to Hex 2^" button clears any saved ad. Clicking off the window on desktop pauses/resets the ad, same as switching tabs already does.
2. **Jackplock** (Block 3 + Block 10). Cyno's comment, then a rename script, run **last** so every block above can quote the file as it stands now (clover names). The script also renames the clover names those blocks introduce.

**Intentional, not a bug:** a reload starts a fresh 30s break (for now). Only an ad that's already up survives a reload.

**Settled on 11-22:**

- Saved: ad length + landing hour (A1). The font still changes on reload; cosmetic only.
- After a reload the dial doesn't spin: the hand sits on the saved number and wobbles, so it reads as already spun (B). Wobble size and length are guesses; **needs testing**.
- The ad countdown restarts from the full saved length on reload, same as switching tabs (C1, "I think").

---

### Block 1: Replace [index.html lines 32-34](../index.html#L32-L34)

```html
  try {
    localStorage.setItem("hex2.break.start", String(Date.now()));
  } catch (e) {
```

With:

```html
  try {
    localStorage.setItem("hex2.break.start", String(Date.now()));
    localStorage.removeItem("hex2.ad.active");
  } catch (e) {
```

---

### Block 2: Replace [hex2-core.js lines 28-29](../hex2-core.js#L28-L29)

`FALSEDGE_KEY` already exists (line 40), so only `AD_KEY` is new.

```js
  const BREAK_KEY = "hex2.break.start";
  const GRASS_KEY = "grass.count";
```

With:

```js
  const BREAK_KEY = "hex2.break.start";
  // the fake ad's roll while it's up, so a reload can't skip or reroll it
  const AD_KEY = "hex2.ad.active";
  const GRASS_KEY = "grass.count";
```

---

### Block 3: Replace [hex2-core.js lines 40-45](../hex2-core.js#L40-L45)

Cyno, above the first jackplock variable (`CLOVER_MARKS` until Block 10 renames it). "clover dial" also becomes "jackplock dial" via Block 10. The two wobble constants are new.

```js
  const FALSEDGE_KEY = "falsedge.data";
  // Lockout's clover dial: 12-hour face, +2 grass, every Nth mark wins.
  const CLOVER_MARKS = 12;
  const CLOVER_ODDS = [12, 6, 4];
  const CLOVER_SWEEP_MS = 1000;
  // linear ramp down for no stupid slowness grrr
```

With:

```js
  const FALSEDGE_KEY = "falsedge.data";
  // Cyno: On behalf of our linguistically challenged non-sentient pals here, I
  // will explain the joke. Jackpot, clock, and lockout are one word now. You
  // may now appreciate this excellent demonstration of humour.
  // Lockout's clover dial: 12-hour face, +2 grass, every Nth mark wins.
  const CLOVER_MARKS = 12;
  const CLOVER_ODDS = [12, 6, 4];
  const CLOVER_SWEEP_MS = 1000;
  // a reloaded dial wobbles on its number instead of spinning again
  const CLOVER_WOBBLE_MS = 700;
  const CLOVER_WOBBLE_DEG = 8;
  // linear ramp down for no stupid slowness grrr
```

---

### Block 4: Replace [hex2-core.js lines 101-104](../hex2-core.js#L101-L104)

```js
      }
    },
  };

```

With:

```js
      }
    },
    remove(k) {
      try {
        localStorage.removeItem(k);
      } catch (e) {
        // blocked storage has nothing to remove
      }
    },
  };

```

---

### Block 5: Replace [hex2-core.js lines 1521-1536](../hex2-core.js#L1521-L1536)

The landing (won/lost, +2) moves out of `sweepClover` into `landClover`, so the wobble can share it. `wobbleClover` is new: everything up to the number is lit and won/lost shows straight away; only the hand moves, a decaying wobble around the landed angle.

```js
      clvRaf = 0;
      clvHand.style.transform = "rotate(" + end.toFixed(2) + "deg)";
      if (hour % odds !== 0) {
        marks[hour - 1].classList.add("lost");
        return;
      }
      marks[hour - 1].classList.add("won");
      clvRing.classList.add("won");
      cloverPending = true;
      if (earnNum) {
        earnNum.textContent = "+2";
      }
    }
    clvRaf = requestAnimationFrame(frame);
  }

```

With:

```js
      clvRaf = 0;
      landClover(marks, hour, odds);
    }
    clvRaf = requestAnimationFrame(frame);
  }

  // Parks the hand on the landed hour and marks it won or lost
  function landClover(marks, hour, odds) {
    clvHand.style.transform = "rotate(" + (360 + hour * 30) + "deg)";
    if (hour % odds !== 0) {
      marks[hour - 1].classList.add("lost");
      return;
    }
    marks[hour - 1].classList.add("won");
    clvRing.classList.add("won");
    cloverPending = true;
    if (earnNum) {
      earnNum.textContent = "+2";
    }
  }

  // Already spun before a reload: lands at once and wobbles on the number, so
  // it reads as the same result rather than a fresh spin
  function wobbleClover(hour, odds) {
    const marks = clvDial.querySelectorAll(".clv-mark");
    const end = 360 + hour * 30;
    const start = performance.now();
    clvRing.classList.add("show");
    marks.forEach(function (m, i) {
      m.classList.toggle("lit", i < hour);
    });
    landClover(marks, hour, odds);
    function frame(now) {
      const t = Math.min(1, (now - start) / CLOVER_WOBBLE_MS);
      const wob = Math.sin(t * Math.PI * 6) * (1 - t);
      const a = end + wob * CLOVER_WOBBLE_DEG;
      clvHand.style.transform = "rotate(" + a.toFixed(2) + "deg)";
      if (t < 1) {
        clvRaf = requestAnimationFrame(frame);
        return;
      }
      clvRaf = 0;
      clvHand.style.transform = "rotate(" + end + "deg)";
    }
    clvRaf = requestAnimationFrame(frame);
  }

```

---

### Block 6: Replace [hex2-core.js lines 1549-1588](../hex2-core.js#L1549-L1588)

`showLockout` reuses a saved roll if there is one, otherwise rolls and saves a new one. `preRollClover` and `startFakeAd` take their numbers from the roll instead of rolling themselves.

```js
  // Reset and roll the lockout dial animation
  function preRollClover() {
    clearClover();
    cloverPending = false;
    if (!clvRing) {
      return;
    }
    buildCloverDial();
    const face = CLOVER_FONTS[
      Math.floor(Math.random() * CLOVER_FONTS.length)];
    clvDial.style.setProperty("--clv-font", '"' + face + '"');
    const hour = 1 + Math.floor(Math.random() * CLOVER_MARKS);
    sweepClover(hour, cloverOdds());
  }

  // absent on the standalone public build, which is never timed
  function showLockout() {
    if (!lockout) {
      return;
    }
    if (earnNum) {
      earnNum.textContent = "+1";
    }
    lockout.classList.add("show");
    startFakeAd();
    preRollClover();
  }

  function startFakeAd() {
    if (!fakeAd) {
      return;
    }
    const span = FAKE_AD_MAX_S - FAKE_AD_MIN_S;
    const secs = FAKE_AD_MIN_S + Math.floor(Math.random() * (span + 1));
    fakeAdTotal = secs * 1000;
    fakeAdReady = false;
    fakeAd.disabled = true;
    fakeAd.classList.remove("ready");
    restartFakeAd();
  }
```

With:

```js
  // Reset the lockout dial and play this roll on it: a fresh spin, or a wobble
  // on the number when it was already spun before a reload
  function preRollClover(hour, replay) {
    clearClover();
    cloverPending = false;
    if (!clvRing) {
      return;
    }
    buildCloverDial();
    const face = CLOVER_FONTS[
      Math.floor(Math.random() * CLOVER_FONTS.length)];
    clvDial.style.setProperty("--clv-font", '"' + face + '"');
    if (replay) {
      wobbleClover(hour, cloverOdds());
      return;
    }
    sweepClover(hour, cloverOdds());
  }

  // A fresh ad length and dial landing for one lockout
  function newRoll() {
    const span = FAKE_AD_MAX_S - FAKE_AD_MIN_S;
    return {
      secs: FAKE_AD_MIN_S + Math.floor(Math.random() * (span + 1)),
      hour: 1 + Math.floor(Math.random() * CLOVER_MARKS),
    };
  }

  // The roll saved while the ad is up, or null if there isn't one
  function savedRoll() {
    try {
      const roll = JSON.parse(store.get(AD_KEY));
      if (roll && roll.secs && roll.hour) {
        return roll;
      }
    } catch (e) {
      // unreadable counts as no roll
    }
    return null;
  }

  // absent on the standalone public build, which is never timed
  function showLockout() {
    if (!lockout) {
      return;
    }
    if (earnNum) {
      earnNum.textContent = "+1";
    }
    lockout.classList.add("show");
    let roll = savedRoll();
    const replay = Boolean(roll);
    if (!roll) {
      roll = newRoll();
      store.set(AD_KEY, JSON.stringify(roll));
    }
    startFakeAd(roll.secs);
    preRollClover(roll.hour, replay);
  }

  function startFakeAd(secs) {
    if (!fakeAd) {
      return;
    }
    fakeAdTotal = secs * 1000;
    fakeAdReady = false;
    fakeAd.disabled = true;
    fakeAd.classList.remove("ready");
    restartFakeAd();
  }
```

---

### Block 7: Replace [hex2-core.js lines 1733-1736](../hex2-core.js#L1733-L1736)

Only sitting the ad out clears the saved roll.

```js
    payGrass();
    cloverPending = false;
    clearClover();
    // the pop plays over the lockout, so the break's 30s starts after it
```

With:

```js
    payGrass();
    store.remove(AD_KEY);
    cloverPending = false;
    clearClover();
    // the pop plays over the lockout, so the break's 30s starts after it
```

---

### Block 8: Replace [hex2-core.js lines 1757-1771](../hex2-core.js#L1757-L1771)

Every call (page load, and the re-arm in `closeFakeAd`) grants a fresh 30s unless an ad is saved. `BREAK_KEY` is still written but no longer read for timing.

```js
  }

  function startBreakTimer() {
    const started = parseInt(store.get(BREAK_KEY) || "0", 10);
    if (!started) {
      return;
    }
    const left = started + BREAK_MS - Date.now();
    if (left <= 0) {
      showLockout();
      return;
    }
    setTimeout(showLockout, left);
  }

```

With:

```js
  }

  let breakTimer = 0;

  // Without Falsedge data this is never timed. A reload starts a fresh 30s on
  // purpose (for now); only an ad that's already up survives one.
  function startBreakTimer() {
    if (!store.get(FALSEDGE_KEY)) {
      return;
    }
    if (savedRoll()) {
      showLockout();
      return;
    }
    store.set(BREAK_KEY, String(Date.now()));
    if (breakTimer) {
      clearTimeout(breakTimer);
      breakTimer = 0;
    }
    breakTimer = setTimeout(showLockout, BREAK_MS);
  }

```

---

### Block 9: Replace [hex2-core.js lines 1973-1975](../hex2-core.js#L1973-L1975)

Desktop: clicking off the window pauses the ad and coming back restarts it, matching the `visibilitychange` handler just above.

```js
        restartFakeAd();
      });
    }
```

With:

```js
        restartFakeAd();
      });
      window.addEventListener("blur", function () {
        if (fakeAdReady || !lockout.classList.contains("show")) {
          return;
        }
        if (fakeAdRaf) {
          cancelAnimationFrame(fakeAdRaf);
          fakeAdRaf = 0;
        }
      });
      window.addEventListener("focus", function () {
        if (fakeAdReady || !lockout.classList.contains("show")) {
          return;
        }
        restartFakeAd();
      });
    }
```

---

### Block 10: Script — clover → jackplock (run after Blocks 1–9)

Prefix `pl`. The first rule keeps the section header the same width (it'd otherwise grow by 3); it has to come before the general "clover dial" rule. The new names from Blocks 3, 5 and 6 (`CLOVER_WOBBLE_*`, `landClover`, `wobbleClover`) are covered too.

```sh
cd "c:/Users/Jacen/Documents/piyo/claudecode/mobile1sts/aulists"
sed -i \
  -e 's/--- clover dial pre-roll --/- jackplock dial pre-roll -/' \
  -e 's/clover dial/jackplock dial/g' \
  -e 's/\bCLOVER_/JACKPLOCK_/g' \
  -e 's/\bcloverPending\b/jackplockPending/g' \
  -e 's/\bbuildCloverDial\b/buildJackplockDial/g' \
  -e 's/\bclearClover\b/clearJackplock/g' \
  -e 's/\bcloverEase\b/jackplockEase/g' \
  -e 's/\bsweepClover\b/sweepJackplock/g' \
  -e 's/\blandClover\b/landJackplock/g' \
  -e 's/\bwobbleClover\b/wobbleJackplock/g' \
  -e 's/\bpreRollClover\b/preRollJackplock/g' \
  -e 's/\bcloverOdds\b/jackplockOdds/g' \
  -e 's/\bclv\([A-Z]\)/pl\1/g' \
  -e 's/\bclv-/pl-/g' \
  hex2-core.js style-hex2.css hex2.html
```

Afterwards: grep for any leftover `clover`/`clv` (expect none) and re-check JS line widths.

---

### Block 11: changelog

increment: +0.1 (v2.30.2 → v2.31)

- Hex 2^: the fake ad is harder to dodge. While it's up, it survives reloads and direct visits with the same length and the same dial result, so reloading can't reroll either one. A reloaded dial wobbles on its number instead of spinning again.
- The break timer runs whenever you have Falsedge data, however you got to the game. Going to Hex 2^ from Falsedge always starts a fresh break.
- On desktop, clicking off the window pauses the ad, same as switching tabs.

---
