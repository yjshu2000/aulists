# Code draft: dates on past-deadline tasks' tier lines

Last updated: 2026-12-03 00:04

- As soon as **every** leniency tier of a task has passed (the last `by` time included), every one of its tier lines gets that tier's date, `(Nov27)`, no space (A2). No 24h wait.
- That includes today: a last tier that passed an hour ago shows today's date.
- Single-digit days get a leading zero, `(Dec03)`, via the existing `pad2`.
- Further tasks keep the weekday-only `(Sun)` tag. Everything else (any tier still ahead) stays bare, same as now.
- Uses the existing `live` tier index (-1 once all tiers are past), so no new helper or flag is needed.

---

### Block 1: Replace [falsedge.js lines 47-49](../falsedge.js#L47-L49)

```js
  var DAYLATE_AWARD = 0.1;
  var DAY_ABBR = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

```

With:

```js
  var DAYLATE_AWARD = 0.1;
  var DAY_ABBR = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  var MONTH_ABBR = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
  ];

```

---

### Block 2: Replace [falsedge.js lines 3002-3006](../falsedge.js#L3002-L3006)

`live` is already worked out a few lines up (`liveTierIndex`), and it's -1 exactly when every tier has passed. Each tier is tagged with its own date, so a task whose tiers cross midnight shows both days.

```js
        if (further) {
          line.appendChild(document.createTextNode(
            " (" + DAY_ABBR[tier.at.getDay()] + ")"));
        }
        line.appendChild(document.createTextNode(" for " + tier.pts + " pts"));
```

With:

```js
        if (further) {
          line.appendChild(document.createTextNode(
            " (" + DAY_ABBR[tier.at.getDay()] + ")"));
        } else if (live === -1) {
          line.appendChild(document.createTextNode(
            " (" + MONTH_ABBR[tier.at.getMonth()] + pad2(tier.at.getDate()) +
            ")"));
        }
        line.appendChild(document.createTextNode(" for " + tier.pts + " pts"));
```

---

### Block 3: changelog

increment: +0.0.1 (v2.28 → v2.28.1)

- Once every tier of a task has passed, each tier line shows its date, like `(Nov27)`, so you can tell how old it is.

---
