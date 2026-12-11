# Code draft: hex toast looks like Falsedge's + drop the one-time 2048 payout

Last updated: 2026-12-09 02:49

- The hex toast takes Falsedge's look: sky-blue text (`--hex-accent` is the same `#3cc3e2` as Falsedge's `--c-sky`), normal weight, 13px, 10px corners, 66px up from the bottom, .2s fade. Hex's panel and line colours are a shade off Falsedge's (`#232734` vs `#20242f`, `#2c313f` vs `#2b3140`), close enough not to see. How long it stays up (3200ms) is unchanged.
- The one-time payout for 2048s already on the boards is gone: `payRetroGrass`, its boot call, `RETRO_KEY` and `SAVE_KEYS` (only that function used it). Live 2048 payouts (`GRASS_TILE`, `GRASS_PER_TILE`, `paidTiles`) are untouched. The old `grass.retro2048` flag just stays in storage, unused.

---

### Block 1: Replace [hex2-core.js lines 35-44](../hex2-core.js#L35-L44)

```js
  // every merge that makes a 2048 pays this much grass, once per tile
  const GRASS_TILE = 2048;
  const GRASS_PER_TILE = 2;
  // set once the 2048s already on the boards have been paid for
  const RETRO_KEY = "grass.retro2048";
  const SAVE_KEYS = [
    "hex2.base.save", "hex2.jiggly.save",
    "hex2.challenge.save", "hex2.cascading.save"
  ];
  // Falsedge's spending is subtracted from GRASS_KEY, never written to it
```

With:

```js
  // every merge that makes a 2048 pays this much grass, once per tile
  const GRASS_TILE = 2048;
  const GRASS_PER_TILE = 2;
  // Falsedge's spending is subtracted from GRASS_KEY, never written to it
```

---

### Block 2: Replace [hex2-core.js lines 1841-1879](../hex2-core.js#L1841-L1879)

```js

  // One-off: pays for the 2048s already on every saved board, counting a bigger
  // tile as the 2048s it was built from, and marks those tiles paid so their
  // undo history can't pay for them again.
  function payRetroGrass() {
    if (store.get(RETRO_KEY)) {
      return;
    }
    store.set(RETRO_KEY, "1");
    let count = 0;
    for (const key of SAVE_KEYS) {
      let data = null;
      try {
        data = JSON.parse(store.get(key));
      } catch (e) {
        continue;
      }
      if (!data || !Array.isArray(data.tiles)) {
        continue;
      }
      const paid = [];
      for (const row of data.tiles) {
        if (row[1] >= GRASS_TILE) {
          count += row[1] / GRASS_TILE;
          paid.push(row[2]);
        }
      }
      data.paidTiles = paid;
      store.set(key, JSON.stringify(data));
    }
    if (!count) {
      return;
    }
    const award = count * GRASS_PER_TILE;
    addGrass(award);
    hexToast("+" + award + " grass for your 2048s 🌱");
  }

  function closeFakeAd() {
```

With:

```js

  function closeFakeAd() {
```

---

### Block 3: Replace [hex2-core.js lines 2170-2173](../hex2-core.js#L2170-L2173)

```js
    updateScores();
    // before load(), so this mode's board loads with its tiles marked paid
    payRetroGrass();
    if (!load()) {
```

With:

```js
    updateScores();
    if (!load()) {
```

---

### Block 4: Replace [style-hex2.css lines 616-634](../style-hex2.css#L616-L634)

```css
  /* one-off notices, like the retroactive 2048 payout */
  .hex-toast {
    position: fixed;
    left: 50%;
    bottom: calc(24px + env(safe-area-inset-bottom));
    z-index: 110;
    max-width: calc(100vw - 32px);
    padding: 10px 16px;
    border: 1px solid var(--hex-line);
    border-radius: 12px;
    background: var(--hex-panel-2);
    color: #7ed534;
    font-size: 14px;
    font-weight: 700;
    opacity: 0;
    transform: translateX(-50%);
    transition: opacity .25s;
    pointer-events: none;
  }
```

With:

```css
  /* looks like Falsedge's toast */
  .hex-toast {
    position: fixed;
    left: 50%;
    bottom: calc(66px + env(safe-area-inset-bottom));
    z-index: 110;
    max-width: calc(100vw - 32px);
    padding: 10px 16px;
    border: 1px solid var(--hex-line);
    border-radius: 10px;
    background: var(--hex-panel-2);
    color: var(--hex-accent);
    font-size: 13px;
    opacity: 0;
    transform: translateX(-50%);
    transition: opacity .2s ease;
    pointer-events: none;
  }
```

---

### Block 5: changelog

increment: +0.0.1 (v2.32 → v2.32.1)

- Hex 2^'s toasts look like Falsedge's now.
- Removed the one-time payout for 2048s that were already on the boards before grass existed; it's long done.

---
