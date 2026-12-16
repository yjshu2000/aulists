# Code draft: idle grass 120s → 150s

Last updated: 2026-12-15 22:22

Idle grass pays every 150s instead of every 120s. The number now lives only in `IDLE_GRASS_MS`: the comments stop naming it, and the button's label starts empty in `index.html` (the tick writes it on its first frame), so the next change is one line. Line counts don't change, so the deadline panel draft's line numbers stay valid.

---

### Block 1: Replace [falsedge.js lines 44-46](../falsedge.js#L44-L46)

```js
  // Idle grass: +1 grass every 2 minutes. Its start is saved so a refresh keeps
  // it, and leaving stamps when, so a load long after leaving starts fresh.
  var IDLE_GRASS_MS = 2 * 60 * 1000;
```

With:

```js
  // Idle grass: +1 grass per countdown. Its start is saved so a refresh keeps
  // it, and leaving stamps when, so a load long after leaving starts fresh.
  var IDLE_GRASS_MS = 150 * 1000;
```

---

### Block 2: Replace [falsedge.js line 3985](../falsedge.js#L3985)

```js
   * Starts the 2 minutes over from now.
```

With:

```js
   * Starts the countdown over from now.
```

---

### Block 3: Replace [falsedge.js lines 4059-4060](../falsedge.js#L4059-L4060)

```js
   * Pays the +1, pops the new total the way Hex 2^ does, and starts the next 2
   * minutes straight away.
```

With:

```js
   * Pays the +1, pops the new total the way Hex 2^ does, and starts the next
   * countdown straight away.
```

---

### Block 4: Replace [index.html line 25](../index.html#L25)

```html
  <button class="btn idle-grass" id="idleGrass"><span class="ig-fill"></span><span class="ig-lbl" id="idleGrassLbl"><span id="idleGrassNum">+1</span> <img src="assets/icon-grass.svg" alt="grass"> <span id="idleGrassIn">in 120s</span></span></button>
```

With:

```html
  <button class="btn idle-grass" id="idleGrass"><span class="ig-fill"></span><span class="ig-lbl" id="idleGrassLbl"><span id="idleGrassNum">+1</span> <img src="assets/icon-grass.svg" alt="grass"> <span id="idleGrassIn"></span></span></button>
```

---

### Block 5: Replace [style-falsedge.css line 869](../style-falsedge.css#L869)

```css
  /* Fixed width, sized to the widest label, "+1 [icon] in 120s": 9 monospace
```

With:

```css
  /* Fixed width, sized to the widest label, "+1 [icon] in 999s": 9 monospace
```

---

### Block 6: Replace [about.md line 45](../about.md#L45)

> - **Idle grass**: a button under Go to Hex 2^ pays +1 grass every 2 minutes. Leaving or hiding the page starts it over; a refresh doesn't.

With:

> - **Idle grass**: a button under Go to Hex 2^ pays +1 grass each time its countdown (`IDLE_GRASS_MS`) runs out. Leaving or hiding the page starts it over; a refresh doesn't.

---

### Block 7: changelog

increment: +0.0.1 (v2.34 → v2.34.1)

- Idle grass pays every 150s instead of every 2 minutes.

---
