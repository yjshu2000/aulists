(function () {
  "use strict";

  var STORAGE_KEY = "falsedge.data";
  var UNDO_SLOT_PREFIX = "falsedge.undo.slot.";
  var UNDO_INDEX_KEY = "falsedge.undo.index";
  var UNDO_CAP = 60;
  var UNDO_RING_SIZE = UNDO_CAP + 1;
  var UNDO_BYTE_BUDGET = 2 * 1024 * 1024;
  var EXPORT_LIMIT = 2000;
  var COPY_WINDOW_MS = 10 * 60 * 1000;
  // how long a toast, plain or red, stays up
  var TOAST_MS = 2200;
  // undo and redo both grey out this long after either is tapped
  var PILL_COOLDOWN_MS = 500;
  var DAY_MS = 24 * 60 * 60 * 1000;
  var WEEK_MS = 7 * DAY_MS;
  // cancelling a task locks the row it came from out this long, picked by which
  // list the row is in and whether its activation carried a date
  var COOLDOWN_DATED_MS = 36 * 60 * 60 * 1000;
  var COOLDOWN_UNDATED_MS = 24 * 60 * 60 * 1000;
  var COOLDOWN_DAILY_MS = 18 * 60 * 60 * 1000;
  // quick-time button offsets, in minutes
  var SET_TIME_OFFSETS = [30, 40, 50, 60];
  var DAILY_TIME_OFFSETS = [20, 30, 42, 60];
  // Streak: lives in `state`, so undo rewinds it with everything else. Setting
  // a task adds +4h to the streak window and completing one +2h, capping at
  // 48h left; only a set can start a streak. Pays +0.1 pts per calendar day of
  // active streak, capping at +1.0 (day 10), split between the set and the
  // completion. Running out breaks the streak.
  var STREAK_SET_STEP_MS = 4 * 60 * 60 * 1000;
  var STREAK_DONE_STEP_MS = 2 * 60 * 60 * 1000;
  var STREAK_MAX_MS = 48 * 60 * 60 * 1000;
  var STREAK_DAY_AWARD = 0.1;
  var STREAK_MAX_AWARD = 1.0;
  // a broken streak locks task setting out this long
  var STREAK_LOCKDOWN_MS = 36 * 60 * 60 * 1000;
  // grass on hand is this stored count less `state.grassSpent`
  var GRASS_KEY = "grass.count";
  // Grass Shop's purchases. Kept outside `state` so undo never touches them;
  // pts on hand add the bought ones, bypassers less `state.bypassUsed`.
  var SHOP_PTS_KEY = "grass.shop.pts";
  var SHOP_BYPASS_KEY = "grass.shop.bypassers";
  // Idle grass: +1 grass per countdown. Its start is saved so a refresh keeps
  // it, and leaving stamps when, so a load long after leaving starts fresh.
  var IDLE_GRASS_MS = 150 * 1000;
  var IDLE_START_KEY = "falsedge.idle.start";
  var IDLE_LEFT_KEY = "falsedge.idle.left";
  var IDLE_RELOAD_GRACE_MS = 1000;
  // Hex 2^'s pop: the scale-up, then the new total held a second more
  var IDLE_POP_MS = 500;
  var IDLE_TOTAL_MS = IDLE_POP_MS + 1000;
  // how far a drag must move the drawer to open or close it
  var DRAWER_SNAP = 0.2;
  var DRAWER_TAP_SLOP = 6;
  var DRAWER_COLUMNS = 1;
  // the choice list, shared with Hex 2^'s lockout
  var CHOICES_KEY = "hex2.choices";
  var TIER_POINTS = [6, 3, 2, 1];
  // Leniency: minutes past the deadline that still score, one entry per tier.
  // DL = double leniency
  // WL = whole leniency
  // HL = half leniency
  // MT = micro task
  var DL_OFFSETS = [0, 20, 60, 120];
  var WL_OFFSETS = [0, 10, 30, 60];
  var HL_OFFSETS = [0, 5, 15, 30];
  var MT_OFFSETS = [0, 60];
  var MT_POINTS = [2, 1];
  var MODES = ["DL", "WL", "HL", "MT"];
  // completing past the last tier but within 24h of the deadline pays this
  var DAYLATE_AWARD = 0.1;
  var DAY_ABBR = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  var MONTH_ABBR = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
  ];

  // the active-task stack walks the page ramp's blue stretch backwards
  var TASK_HUE_SOONEST = 224;
  var TASK_HUE_LATEST = 207;

  var COPY_ICON =
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" ' +
    'stroke="currentColor" stroke-width="2" stroke-linecap="round" ' +
    'stroke-linejoin="round" aria-hidden="true">' +
    '<rect x="9" y="9" width="11" height="11" rx="2"></rect>' +
    '<path d="M5 15V5a2 2 0 0 1 2-2h10"></path>' +
    '</svg>';

  var state = load();
  var undoRing = new Array(UNDO_RING_SIZE);
  var undoLabels = new Array(UNDO_RING_SIZE);
  var undoSlotBytes = new Array(UNDO_RING_SIZE).fill(0);
  var undoBytesUsed = 0;
  // timeline positions, never wrapped; a position's slot is n % UNDO_RING_SIZE
  var undoOldest = 0;
  var undoPointer = 0;
  var undoNewest = 0;

  // view-only state: deliberately not in `state`, so it never reaches undo
  // and never survives an actual page load.
  var spendOpen = false;
  var scoresOpen = false;
  // id of the active task whose deadline/mode editor is open, if any, and the
  // unsaved {clock, date, heldDate, mode} it holds until it closes
  var timeEditId = null;
  var timeEditDraft = null;
  // neither ACTIVATE adder is draft-backed in storage, but both do have to
  // survive a re-render triggered from elsewhere on the page.
  var adderDrafts = {
    dailies: { text: "", time: "", mode: null },
    others: { text: "", time: "", mode: null, date: "" }
  };

  // daily rows' held quick times, by row id; never saved
  var heldTimes = {};

  // ------------------------------- primitives --------------------------------
  /**
   * Returns the current moment. Falsedge has no debug clock override - every
   * calculation reads this fresh at tap time.
   * @returns {Date} a fresh Date instance.
   */
  function getNow() {
    return new Date();
  }

  /**
   * Generates a short, collision-resistant id for a task or template.
   * @returns {string} an id like "f8k2p3q7x" (timestamp + random, base36).
   */
  function uid() {
    return "f" + Date.now().toString(36) +
      Math.random().toString(36).slice(2, 7);
  }

  /**
   * Zero-pads a number below 10 to two digits.
   * @param {number} n - the number to pad.
   * @returns {string} the padded value, e.g. "05".
   */
  function pad2(n) {
    var prefix = "";
    if (n < 10) {
      prefix = "0";
    }
    return prefix + n;
  }

  /**
   * Formats a Date as a local day key.
   * @param {Date} d - the moment to format.
   * @returns {string} "YYYY-MM-DD".
   */
  function dayKey(d) {
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" +
      pad2(d.getDate());
  }

  /**
   * Formats a Date as a bare 24-hour clock time.
   * @param {Date} d - the moment to format.
   * @returns {string} "HH:MM".
   */
  function hhmm(d) {
    return pad2(d.getHours()) + ":" + pad2(d.getMinutes());
  }

  /**
   * Formats a Date as a full local date + clock time, for ledger `by` lines.
   * @param {Date} d - the moment to format.
   * @returns {string} "YYYY-MM-DD HH:MM".
   */
  function formatDateTime(d) {
    return dayKey(d) + " " + hhmm(d);
  }

  /**
   * Formats an elapsed duration, for a row's last-done stamp.
   * @param {number} ms - milliseconds since.
   * @returns {string} e.g. "just now", "42m ago", "5h ago", "3d ago".
   */
  function formatAgo(ms) {
    if (ms < 60 * 1000) {
      return "just now";
    }
    if (ms < 60 * 60 * 1000) {
      return Math.floor(ms / (60 * 1000)) + "m ago";
    }
    if (ms < DAY_MS) {
      return Math.floor(ms / (60 * 60 * 1000)) + "h ago";
    }
    return Math.floor(ms / DAY_MS) + "d ago";
  }

  /**
   * Adds whole minutes to a moment without mutating the original.
   * @param {Date} d - the base moment.
   * @param {number} m - minutes to add.
   * @returns {Date} the shifted moment.
   */
  function addMinutes(d, m) {
    return new Date(d.getTime() + m * 60000);
  }

  /**
   * Rounds a moment up to the next 10-minute mark, dropping seconds. A moment
   * already sitting exactly on a 10-minute mark is returned unchanged.
   * @param {Date} d - the moment to round.
   * @returns {Date} the rounded moment.
   */
  function ceil10(d) {
    var out = new Date(d.getTime());
    out.setSeconds(0, 0);
    var rem = out.getMinutes() % 10;
    if (rem !== 0) {
      out.setMinutes(out.getMinutes() + (10 - rem));
    }
    return out;
  }

  /**
   * Resolves a bare "HH:MM" clock time to its next settable occurrence -
   * today's if it is still ahead of now, tomorrow's otherwise.
   * @param {string} t - a clock time, "HH:MM".
   * @param {Date} now - the reference moment.
   * @returns {Date} the resolved absolute instant.
   */
  function resolveClockTime(t, now) {
    var parts = String(t).split(":");
    var d = new Date(now.getTime());
    d.setHours(parseInt(parts[0], 10), parseInt(parts[1], 10), 0, 0);
    if (d.getTime() <= now.getTime()) {
      d.setDate(d.getDate() + 1);
    }
    return d;
  }

  /**
   * Resolves a stored time plus optional date into an absolute deadline. With
   * no date the clock time takes its next occurrence within 24h; with a date
   * the two pair directly and no next-occurrence rule applies.
   * @param {string} time - a clock time, "HH:MM".
   * @param {string} date - a day key, "YYYY-MM-DD", or "" for none.
   * @param {Date} now - the reference moment.
   * @returns {Date} the resolved absolute instant.
   */
  function resolveDeadline(time, date, now) {
    if (!date) {
      return resolveClockTime(time, now);
    }
    var d = String(date).split("-");
    var t = String(time).split(":");
    return new Date(
      parseInt(d[0], 10), parseInt(d[1], 10) - 1, parseInt(d[2], 10),
      parseInt(t[0], 10), parseInt(t[1], 10), 0, 0);
  }

  /**
   * The date picker's bounds: today through one week out.
   * @param {Date} now - the reference moment.
   * @returns {{min: string, max: string}} two day keys.
   */
  function dateBounds(now) {
    return {
      min: dayKey(now),
      max: dayKey(new Date(now.getTime() + WEEK_MS))
    };
  }

  /**
   * Tests whether a chosen date falls inside the picker's bounds. Checked again
   * here at submit time because `min`/`max` only grey the native picker's days
   * out - they don't make an out-of-range value impossible to hold.
   * @param {string} date - a day key, "YYYY-MM-DD".
   * @param {Date} now - the reference moment.
   * @returns {boolean} true if the date is today through one week out.
   */
  function dateInRange(date, now) {
    var b = dateBounds(now);
    return date >= b.min && date <= b.max;
  }

  /**
   * Tests whether a deadline is far enough out to count as a "further" task.
   * A rolling 24h window, not a calendar-day boundary: at 17:00 today, 09:00
   * tomorrow is 16h out and so is not further, despite being another day.
   * @param {string} deadline - the task's deadline, ISO string.
   * @param {Date} now - the reference moment.
   * @returns {boolean} true if the deadline is more than 24 hours away.
   */
  function isFurther(deadline, now) {
    return new Date(deadline).getTime() - now.getTime() > DAY_MS;
  }

  /**
   * Formats a remaining duration, for an on-cooldown row's inline countdown.
   * @param {number} ms - milliseconds remaining.
   * @returns {string} e.g. "31h 12m", or "44m" once under an hour.
   */
  function formatLeft(ms) {
    var mins = Math.max(0, Math.ceil(ms / 60000));
    var h = Math.floor(mins / 60);
    var m = mins % 60;
    if (h > 0) {
      return h + "h " + m + "m";
    }
    return m + "m";
  }

  /**
   * Formats a points value. `pts` is always a whole number.
   * @param {number} n - the value to format.
   * @returns {string} the formatted value, e.g. "-5".
   */
  function formatPts(n) {
    return String(Math.round(n));
  }

  /**
   * Formats a score value, displayed up to one decimal place - 130 renders as
   * "130", 10.9 as "10.9".
   * @param {number} n - the value to format.
   * @returns {string} the formatted value.
   */
  function formatScr(n) {
    var r = Math.round(n * 10) / 10;
    if (r % 1 === 0) {
      return String(r);
    }
    return r.toFixed(1);
  }

  /**
   * Rounds `scr` to one decimal, since ten float 0.1s sum to 0.9999...
   * @param {number} n - the raw sum.
   * @returns {number} the rounded sum.
   */
  function roundScr(n) {
    return Math.round(n * 10) / 10;
  }

  /**
   * Tests whether a raw input value is a positive whole number.
   * @param {*} v - the raw value (typically an input's string value).
   * @returns {boolean} true if it parses as an integer of 1 or more.
   */
  function positiveInt(v) {
    var s = String(v).trim();
    if (!/^\d+$/.test(s)) {
      return false;
    }
    return parseInt(s, 10) > 0;
  }

  /**
   * The queue line: a fake entry in `state.others`; marks where queue ends
   * @returns {Object} a fresh line entry.
   */
  function lineRow() {
    return { line: true };
  }

  /**
   * @param {*} r - an entry from `state.others`.
   * @returns {boolean} true when it is the line rather than a row.
   */
  function isLine(r) {
    return !!r && r.line === true;
  }

  /**
   * @param {*} m - a stored or proposed mode.
   * @returns {boolean} true for "DL", "WL", "HL" or "MT".
   */
  function isMode(m) {
    return MODES.indexOf(m) !== -1;
  }

  /**
   * Creates an element with an optional class and text content.
   * @param {string} tag - the tag name.
   * @param {string} [cls] - a class name (or a space-separated list).
   * @param {string} [text] - text content.
   * @returns {Element} the new element.
   */
  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) {
      node.className = cls;
    }
    if (text !== undefined && text !== null) {
      node.textContent = text;
    }
    return node;
  }

  // -------------------------------- storage ----------------------------------
  /**
   * Builds a brand-new, empty state object - the baseline used on first run,
   * and the starting point `normalize` fills in from parsed JSON.
   *
   * A few things about the shape that the fields themselves don't record:
   *
   * `templates` holds the ACTIVATE (dailies) rows - disposable presets, {id,
   * text, time, mode, cooldownUntil}. It's called templates bcuz that's what it
   * used to be called and there's already user data.
   *
   * `others` holds the ACTIVATE (others) rows - persistent records where the
   * row *is* the item, {id, text, time, mode, date, lastDone, cooldownUntil}.
   *
   * An active task is {id, text, deadline, mode, edits, sourceRowId,
   * sourceKind, hadDate}. `sourceRowId` points at the row it was spawned from
   * and `sourceKind` names its list. Deleting that row is deliberately never
   * blocked, so the id may point at nothing; a miss is the documented case, not
   * a bug to guard against. A task set through SET has neither field.
   *
   * `edits` counts an active task's paid edits; the next one costs edits + 1
   * grass. `grassSpent` totals every such payment, inside `state` so that undo
   * refunds it. `bypassUsed` counts bypassers spent, for the same reason.
   *
   * @returns {Object} an empty-but-well-formed state object.
   */
  function freshState() {
    return {
      version: 1,
      pts: 0,
      scr: 0,
      highScores: [],
      ledger: [],
      activeTasks: [],
      templates: [],
      others: [lineRow()],
      setDraft: { text: "", time: null, mode: null, date: "" },
      spendDraft: { text: "", cost: null, count: null, date: "" },
      spendCostCounts: {},
      lastCopyAt: null,
      ledgerCollapsed: true,
      lockdownEnd: null,
      streak: null,
      grassSpent: 0,
      bypassUsed: 0
    };
  }

  /**
   * Guarantees exactly one line in an `others` array: extras are dropped, and
   * a list with none gets one at the bottom, so existing rows all start in the
   * queue.
   * @param {Object[]} rows - the parsed array.
   * @returns {Object[]} the same rows with exactly one line.
   */
  function withOneLine(rows) {
    var out = rows.filter(function (r) {
      return !isLine(r);
    });
    var at = rows.findIndex(isLine);
    if (at === -1) {
      at = out.length;
    }
    out.splice(at, 0, lineRow());
    return out;
  }

  /**
   * Copies parsed JSON onto a fresh state field by field, keeping only values
   * of the right type, so malformed or partial data degrades one field at a
   * time instead of taking the whole blob down.
   * @param {*} raw - whatever `JSON.parse` produced.
   * @returns {Object} a fully-formed state object.
   */
  function normalize(raw) {
    var s = freshState();
    if (!raw || typeof raw !== "object") {
      return s;
    }
    if (typeof raw.pts === "number") s.pts = raw.pts;
    if (typeof raw.scr === "number") s.scr = raw.scr;
    if (Array.isArray(raw.highScores)) s.highScores = raw.highScores;
    if (Array.isArray(raw.ledger)) s.ledger = raw.ledger;
    if (Array.isArray(raw.activeTasks)) s.activeTasks = raw.activeTasks;
    if (Array.isArray(raw.templates)) s.templates = raw.templates;
    if (Array.isArray(raw.others)) s.others = withOneLine(raw.others);
    if (raw.setDraft && typeof raw.setDraft === "object") {
      if (typeof raw.setDraft.text === "string") {
        s.setDraft.text = raw.setDraft.text;
      }
      if (typeof raw.setDraft.time === "string") {
        s.setDraft.time = raw.setDraft.time;
      }
      if (isMode(raw.setDraft.mode)) {
        s.setDraft.mode = raw.setDraft.mode;
      }
      if (typeof raw.setDraft.date === "string") {
        s.setDraft.date = raw.setDraft.date;
      }
    }
    if (raw.spendDraft && typeof raw.spendDraft === "object") {
      if (typeof raw.spendDraft.text === "string") {
        s.spendDraft.text = raw.spendDraft.text;
      }
      if (typeof raw.spendDraft.cost === "number") {
        s.spendDraft.cost = raw.spendDraft.cost;
      }
      if (typeof raw.spendDraft.count === "number") {
        s.spendDraft.count = raw.spendDraft.count;
      }
      if (typeof raw.spendDraft.date === "string") {
        s.spendDraft.date = raw.spendDraft.date;
      }
    }
    if (raw.spendCostCounts && typeof raw.spendCostCounts === "object") {
      Object.keys(raw.spendCostCounts).forEach(function (k) {
        var n = raw.spendCostCounts[k];
        if (/^\d+$/.test(k) && typeof n === "number" && n > 0) {
          s.spendCostCounts[k] = n;
        }
      });
    }
    if (typeof raw.lastCopyAt === "string") s.lastCopyAt = raw.lastCopyAt;
    if (typeof raw.ledgerCollapsed === "boolean") {
      s.ledgerCollapsed = raw.ledgerCollapsed;
    }
    if (typeof raw.lockdownEnd === "string") {
      s.lockdownEnd = raw.lockdownEnd;
    }
    if (raw.streak && typeof raw.streak === "object" &&
      typeof raw.streak.startDay === "string" &&
      typeof raw.streak.end === "number") {
      s.streak = {
        startDay: raw.streak.startDay,
        end: raw.streak.end,
        late: []
      };
      if (Array.isArray(raw.streak.late)) {
        s.streak.late = raw.streak.late;
      }
    }
    if (typeof raw.grassSpent === "number") {
      s.grassSpent = raw.grassSpent;
    }
    if (typeof raw.bypassUsed === "number") {
      s.bypassUsed = raw.bypassUsed;
    }
    return s;
  }

  /**
   * Loads Falsedge's own state from localStorage, falling back to a fresh
   * state if nothing is stored or the stored JSON can't be parsed.
   * @returns {Object} a state object.
   */
  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return freshState();
      return normalize(JSON.parse(raw));
    } catch (e) {
      return freshState();
    }
  }

  /**
   * Persists Falsedge's in-memory state to its own localStorage key, evicting
   * undo history to make room before it gives up.
   */
  function save() {
    while (true) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        return;
      } catch (e) {}
      if (undoOldest >= undoPointer) break;
      dropOldestUndo();
    }
    toast("Could not save to this browser's storage.");
  }

  // ---------------------------------- undo -----------------------------------
  /**
   * Deep-clones the whole state object for the undo ring.
   * @returns {Object} a detached copy of `state`.
   */
  function snapshotState() {
    return JSON.parse(JSON.stringify(state));
  }

  /**
   * localStorage key for a position's ring slot.
   * @param {number} n - timeline position.
   * @returns {string} the slot key.
   */
  function undoSlotKey(n) {
    return UNDO_SLOT_PREFIX + (n % UNDO_RING_SIZE);
  }

  /**
   * Writes a snapshot to a position's slot, updating the byte figures.
   * @param {number} n - timeline position.
   * @param {Object} snapshot - state clone to store.
   * @returns {boolean} false if storage threw.
   */
  function writeUndoSlot(n, snapshot) {
    var slot = n % UNDO_RING_SIZE;
    var raw = JSON.stringify(snapshot);
    try {
      localStorage.setItem(undoSlotKey(n), raw);
    } catch (e) {
      return false;
    }
    undoBytesUsed += raw.length - undoSlotBytes[slot];
    undoSlotBytes[slot] = raw.length;
    return true;
  }

  /**
   * Reads a position's slot back, refreshing its byte figure.
   * @param {number} n - timeline position.
   * @returns {Object|null} the snapshot, or null on a miss.
   */
  function readUndoSlot(n) {
    var slot = n % UNDO_RING_SIZE;
    try {
      var raw = localStorage.getItem(undoSlotKey(n));
      if (raw) {
        var obj = JSON.parse(raw);
        undoBytesUsed += raw.length - undoSlotBytes[slot];
        undoSlotBytes[slot] = raw.length;
        return obj;
      }
    } catch (e) {}
    undoBytesUsed -= undoSlotBytes[slot];
    undoSlotBytes[slot] = 0;
    return null;
  }

  /**
   * Persists the counters and labels.
   * @returns {boolean} false if storage threw.
   */
  function writeUndoIndex() {
    try {
      localStorage.setItem(UNDO_INDEX_KEY, JSON.stringify({
        undoOldest: undoOldest,
        undoPointer: undoPointer,
        undoNewest: undoNewest,
        undoLabels: undoLabels
      }));
    } catch (e) {
      return false;
    }
    return true;
  }

  /**
   * Retires the oldest position. Never drops the one the app sits on.
   */
  function dropOldestUndo() {
    if (undoOldest >= undoPointer) return;
    var slot = undoOldest % UNDO_RING_SIZE;
    undoRing[slot] = null;
    undoLabels[slot] = null;
    undoBytesUsed -= undoSlotBytes[slot];
    undoSlotBytes[slot] = 0;
    try {
      localStorage.removeItem(undoSlotKey(undoOldest));
    } catch (e) {}
    undoOldest += 1;
  }

  /**
   * Clears every slot key and zeroes the byte figures.
   */
  function wipeAllUndoSlots() {
    for (var i = 0; i < UNDO_RING_SIZE; i++) {
      try {
        localStorage.removeItem(UNDO_SLOT_PREFIX + i);
      } catch (e) {}
      undoSlotBytes[i] = 0;
    }
    undoBytesUsed = 0;
  }

  /**
   * Snapshot for a position, from RAM if present, else from disk.
   * @param {number} n - timeline position.
   * @returns {Object|null} the snapshot, or null when neither has it.
   */
  function undoStateAt(n) {
    var cached = undoRing[n % UNDO_RING_SIZE];
    if (cached) return cached;
    return readUndoSlot(n);
  }

  /**
   * Runs a ring write, dropping history and retrying when storage is full.
   * @param {Function} write - returns false if storage threw.
   */
  function undoWriteWithRetry(write) {
    while (!write()) {
      if (undoOldest >= undoPointer) return;
      dropOldestUndo();
    }
  }

  /**
   * Drops history until the ring is back under its byte ceiling.
   */
  function trimUndoToBudget() {
    while (undoBytesUsed > UNDO_BYTE_BUDGET && undoOldest < undoPointer) {
      dropOldestUndo();
    }
  }

  /**
   * @param {*} v - value to test.
   * @returns {boolean} true when `v` is a non-negative integer.
   */
  function isUndoCounter(v) {
    return typeof v === "number" && isFinite(v)
      && Math.floor(v) === v && v >= 0;
  }

  /**
   * Whether a parsed index can be trusted to describe the ring.
   * @param {Object|null} idx - the parsed index.
   * @returns {boolean} true when the counters and labels all check out.
   */
  function undoIndexIsTrusted(idx) {
    if (!idx) return false;
    if (!isUndoCounter(idx.undoOldest)) return false;
    if (!isUndoCounter(idx.undoPointer)) return false;
    if (!isUndoCounter(idx.undoNewest)) return false;
    if (idx.undoOldest > idx.undoPointer) return false;
    if (idx.undoPointer > idx.undoNewest) return false;
    if (idx.undoNewest - idx.undoOldest > UNDO_CAP) return false;
    if (!Array.isArray(idx.undoLabels)) return false;
    return idx.undoLabels.length === UNDO_RING_SIZE;
  }

  /**
   * Records the pre-mutation state. Must be called before the mutation.
   * @param {string} label - the label the toast renders after "Undid: ".
   */
  function pushUndo(label) {
    var snapshot = snapshotState();
    var at = undoPointer;
    undoRing[at % UNDO_RING_SIZE] = snapshot;
    undoLabels[at % UNDO_RING_SIZE] = label;
    trimUndoToBudget();
    undoWriteWithRetry(function () {
      return writeUndoSlot(at, snapshot);
    });
    undoPointer += 1;
    undoNewest = undoPointer;
    if (undoPointer - undoOldest > UNDO_CAP) {
      dropOldestUndo();
    }
    undoWriteWithRetry(writeUndoIndex);
    refreshUndoRedoButtons();
  }

  /**
   * Moves the timeline one position, storing the position being left.
   * @param {number} delta - -1 to undo, +1 to redo.
   * @returns {boolean} false if the target slot was unrecoverable.
   */
  function stepUndoTo(delta) {
    var current = snapshotState();
    var at = undoPointer;
    undoRing[at % UNDO_RING_SIZE] = current;
    undoWriteWithRetry(function () {
      return writeUndoSlot(at, current);
    });
    var target = undoStateAt(undoPointer + delta);
    if (!target) return false;
    undoPointer += delta;
    undoRing[undoPointer % UNDO_RING_SIZE] = target;
    state = JSON.parse(JSON.stringify(target));
    save();
    undoWriteWithRetry(writeUndoIndex);
    // an open time editor's draft belongs to the state just left
    timeEditId = null;
    timeEditDraft = null;
    confirmStreakBreak();
    render();
    refreshUndoRedoButtons();
    return true;
  }

  /**
   * Rebuilds the ring from localStorage at boot.
   */
  function loadUndoRing() {
    var i;
    for (i = 0; i < UNDO_RING_SIZE; i++) {
      undoRing[i] = null;
      undoLabels[i] = null;
      undoSlotBytes[i] = 0;
    }
    undoBytesUsed = 0;
    undoOldest = 0;
    undoPointer = 0;
    undoNewest = 0;

    var idx = null;
    try {
      var raw = localStorage.getItem(UNDO_INDEX_KEY);
      if (raw) idx = JSON.parse(raw);
    } catch (e) {}

    if (!undoIndexIsTrusted(idx)) {
      wipeAllUndoSlots();
      undoRing[0] = snapshotState();
      return;
    }
    undoOldest = idx.undoOldest;
    undoPointer = idx.undoPointer;
    undoNewest = idx.undoNewest;
    for (i = 0; i < UNDO_RING_SIZE; i++) {
      undoLabels[i] = idx.undoLabels[i];
    }
    for (i = undoOldest; i <= undoNewest; i++) {
      if (i !== undoPointer) {
        undoRing[i % UNDO_RING_SIZE] = readUndoSlot(i);
      }
    }
    undoRing[undoPointer % UNDO_RING_SIZE] = snapshotState();

    // narrow to the contiguous run around the pointer, so no hole is steppable
    var lo = undoPointer;
    while (lo > undoOldest && undoRing[(lo - 1) % UNDO_RING_SIZE]) {
      lo -= 1;
    }
    undoOldest = lo;
    var hi = undoPointer;
    while (hi < undoNewest && undoRing[(hi + 1) % UNDO_RING_SIZE]) {
      hi += 1;
    }
    undoNewest = hi;
  }

  /**
   * Steps one entry backwards.
   */
  function undo() {
    if (undoPointer <= undoOldest) return;
    var label = undoLabels[(undoPointer - 1) % UNDO_RING_SIZE];
    if (stepUndoTo(-1)) {
      toast("Undid: " + label);
    }
  }

  /**
   * Steps one entry forwards.
   */
  function redo() {
    if (undoPointer >= undoNewest) return;
    var label = undoLabels[undoPointer % UNDO_RING_SIZE];
    if (stepUndoTo(1)) {
      toast("Redid: " + label);
    }
  }

  // ------------------------------ state lookups ------------------------------
  /**
   * Finds an active task by id. Handlers must call this inside the callback -
   * an object captured while building an element is a detached orphan after
   * any undo.
   * @param {string} id - the task id.
   * @returns {Object|undefined} the task, if it still exists.
   */
  function findTask(id) {
    return state.activeTasks.find(function (t) {
      return t.id === id;
    });
  }

  /**
   * Finds an active task's index in `state.activeTasks`.
   * @param {string} id - the task id.
   * @returns {number} the index, or -1.
   */
  function indexOfTask(id) {
    var i;
    for (i = 0; i < state.activeTasks.length; i++) {
      if (state.activeTasks[i].id === id) return i;
    }
    return -1;
  }

  /**
   * Returns the array backing one ACTIVATE section.
   * @param {string} kind - "dailies" or "others".
   * @returns {Object[]} the live array, not a copy.
   */
  function rowList(kind) {
    if (kind === "others") {
      return state.others;
    }
    return state.templates;
  }

  /**
   * Finds an ACTIVATE row by id.
   * @param {string} kind - "dailies" or "others".
   * @param {string} id - the row id.
   * @returns {Object|undefined} the row, if it still exists.
   */
  function findRow(kind, id) {
    return rowList(kind).find(function (r) {
      return r.id === id;
    });
  }

  /**
   * Finds an ACTIVATE row's index in its own section's array.
   * @param {string} kind - "dailies" or "others".
   * @param {string} id - the row id.
   * @returns {number} the index, or -1.
   */
  function indexOfRow(kind, id) {
    var list = rowList(kind);
    var i;
    for (i = 0; i < list.length; i++) {
      if (list[i].id === id) return i;
    }
    return -1;
  }

  /**
   * Resolves a task's `sourceRowId` back to its row, in the list `sourceKind`
   * names. A miss is the normal case rather than an error - deleting a row is
   * never blocked, so a live task routinely outlives the row it came from.
   * @param {Object} task - the active task.
   * @returns {Object|undefined} the row, if there is one and it still exists.
   */
  function sourceRowOf(task) {
    if (!task.sourceRowId) return undefined;
    return findRow(task.sourceKind, task.sourceRowId);
  }

  /**
   * How long a cancel locks the row the task came from.
   * @param {Object} task - the task being cancelled.
   * @returns {number} the cooldown length in ms.
   */
  function cancelCooldownMs(task) {
    if (task.sourceKind === "dailies") {
      return COOLDOWN_DAILY_MS;
    }
    if (task.hadDate) {
      return COOLDOWN_DATED_MS;
    }
    return COOLDOWN_UNDATED_MS;
  }

  /**
   * Milliseconds left on a row's cancel cooldown.
   * @param {Object} row - the row.
   * @param {Date} now - the reference moment.
   * @returns {number} the remainder, or 0 if the row isn't on cooldown.
   */
  function cooldownLeft(row, now) {
    if (!row.cooldownUntil) return 0;
    var until = new Date(row.cooldownUntil).getTime();
    if (isNaN(until)) return 0;
    return Math.max(0, until - now.getTime());
  }

  /**
   * The live task an `others` row spawned, if it still has one out.
   * @param {string} id - the row id.
   * @returns {Object|undefined} the task, if there is one.
   */
  function activeTaskOfRow(id) {
    return state.activeTasks.find(function (t) {
      return t.sourceRowId === id;
    });
  }

  /**
   * Whether an `others` row already has a task of its own out, which is what
   * `activateRow` refuses on.
   * @param {string} id - the row id.
   * @returns {boolean} true if a live task came from this row.
   */
  function rowIsOut(id) {
    return activeTaskOfRow(id) !== undefined;
  }

  /**
   * Builds a task's leniency tiers from its stored deadline
   * @param {Object} task - the active task.
   * @returns {{at: Date, pts: number}[]} the tiers, soonest first.
   */
  function tierList(task) {
    var offsets = WL_OFFSETS;
    var points = TIER_POINTS;
    if (task.mode === "DL") {
      offsets = DL_OFFSETS;
    } else if (task.mode === "HL") {
      offsets = HL_OFFSETS;
    } else if (task.mode === "MT") {
      offsets = MT_OFFSETS;
      points = MT_POINTS;
    }
    var base = new Date(task.deadline).getTime();
    return offsets.map(function (off, i) {
      return { at: new Date(base + off * 60000), pts: points[i] };
    });
  }

  /**
   * Finds the live tier at a given moment, resolved inclusively - completing
   * at exactly a tier's time (floored to the minute) still awards that tier.
   * @param {{at: Date}[]} tiers - the task's tiers.
   * @param {Date} now - the moment to resolve against.
   * @returns {number} the tier's index, or -1 once every tier has passed.
   */
  function liveTierIndex(tiers, now) {
    var floored = new Date(now.getTime());
    floored.setSeconds(0, 0);
    var i;
    for (i = 0; i < tiers.length; i++) {
      if (tiers[i].at.getTime() >= floored.getTime()) return i;
    }
    return -1;
  }

  /**
   * Whether a task's deadline has passed, which shuts its time editor. Floors
   * `now` to the minute like `liveTierIndex`, so the editor stays open for as
   * long as completing still counts as on time.
   * @param {Object} task - the active task.
   * @param {Date} now - the reference moment.
   * @returns {boolean} true once the deadline's minute is over.
   */
  function deadlinePassed(task, now) {
    var floored = new Date(now.getTime());
    floored.setSeconds(0, 0);
    return new Date(task.deadline).getTime() < floored.getTime();
  }

  /**
   * Answers a tap on a shut time editor, closing it if it was open.
   */
  function refuseTimeEdit() {
    toast("too late >:p");
    timeEditId = null;
    timeEditDraft = null;
    render();
  }

  /**
   * Returns the dailies rows in display order: purely by clock time, ascending
   * from 00:00. An absolute order, so it never shifts as the day passes.
   * Creation order breaks ties for free, since `sort` is stable.
   * @returns {Object[]} a sorted shallow copy of the dailies array.
   */
  function sortedDailies() {
    return state.templates.slice().sort(function (a, b) {
      if (a.time < b.time) return -1;
      if (a.time > b.time) return 1;
      return 0;
    });
  }

  /**
   * Returns the `others` rows in display order, in two groups. Rows whose
   * task is currently out come first, sorted by that task's live deadline -
   * the same order the active stack itself uses, not the time stored on the
   * row. Everything else follows in manual order, which is simply the order
   * `state.others` holds them in.
   * @returns {Object[]} a sorted shallow copy of `state.others`.
   */
  function sortedOthers() {
    var out = [];
    var manual = [];
    state.others.forEach(function (r) {
      if (!isLine(r) && rowIsOut(r.id)) {
        out.push(r);
      } else {
        manual.push(r);
      }
    });
    out.sort(function (a, b) {
      var ta = activeTaskOfRow(a.id);
      var tb = activeTaskOfRow(b.id);
      return new Date(ta.deadline).getTime() -
        new Date(tb.deadline).getTime();
    });
    return out.concat(manual);
  }

  // --------------------------------- ledger ----------------------------------
  /**
   * Pre-renders a resolved task's ledger entry. Built once, at the moment the
   * task resolves, and never recomputed afterwards.
   * @param {Object} task - the task being resolved.
   * @param {string} byText - what the "completed by:" line reads.
   * @param {number} oldPts - `pts` before the award.
   * @param {number} ptsDelta - whole points gained.
   * @param {number} oldScr - `scr` before the award.
   * @param {number} award - the tier award applied to `scr`.
   * @returns {string} the finished entry.
   */
  function taskEntryText(task, byText, oldPts, ptsDelta, oldScr, award) {
    var mode = task.mode;
    if (!mode) {
      mode = "-";
    }
    var lines = [];
    lines.push(task.text);
    lines.push("by " + formatDateTime(new Date(task.deadline)) +
      " (" + mode + ")");
    lines.push("completed by: " + byText);
    if (award > 0 && ptsDelta === 0) {
      lines.push("pts = " + formatPts(oldPts));
    } else {
      lines.push("pts = " + formatPts(oldPts) + " + " + formatPts(ptsDelta) +
        " = " + formatPts(oldPts + ptsDelta));
    }
    lines.push("scr = " + formatScr(oldScr) + " + " + formatScr(award) +
      " = " + formatScr(oldScr + award));
    return lines.join("\n");
  }

  /**
   * Pre-renders a spend's ledger entry. No `scr` line, since nothing else
   * moved. The multiplier is omitted entirely at a count of 1.
   * @param {string} text - what the points were spent on.
   * @param {number} cost - points spent per unit.
   * @param {number} count - units bought.
   * @param {string} day - the date the spend is stamped with, "YYYY-MM-DD".
   * @param {number} oldPts - `pts` before the spend.
   * @returns {string} the finished entry.
   */
  function spendEntryText(text, cost, count, day, oldPts) {
    var head = text;
    var owed = cost;
    if (count > 1) {
      head = text + " ×" + count;
      owed = cost + "×" + count;
    }
    return head + "\non " + day + "\npts = " + formatPts(oldPts) + " - " +
      owed + " = " + formatPts(oldPts - cost * count);
  }

  /**
   * Fills forward from the oldest ledger entry, adding whole entries until the
   * next one would push the finished clipboard string past 2000 characters.
   * The fences and blank lines count, since 2000 is a limit on what gets
   * pasted somewhere else.
   * @returns {{text: string, count: number}} the batch and its entry count.
   */
  function exportBatch() {
    var out = "";
    var count = 0;
    var i;
    for (i = 0; i < state.ledger.length; i++) {
      var block = "```\n" + state.ledger[i] + "\n```";
      var next = out;
      if (next) {
        next = next + "\n";
      }
      next = next + block;
      if (next.length > EXPORT_LIMIT) break;
      out = next;
      count++;
    }
    return { text: out, count: count };
  }

  /**
   * Whether `[Delete exported]` is currently armed - i.e. a copy landed within
   * the last 10 minutes. Recomputed from `getNow()`, never trusted from the
   * rendered DOM.
   * @returns {boolean} true if a delete is allowed right now.
   */
  function deleteArmed() {
    if (!state.lastCopyAt) return false;
    var t = new Date(state.lastCopyAt).getTime();
    if (isNaN(t)) return false;
    return getNow().getTime() - t <= COPY_WINDOW_MS;
  }

  /**
   * Copies the oldest batch to the clipboard. `lastCopyAt` and the undo entry
   * land in the resolve handler, so a rejected copy writes nothing and arms
   * nothing.
   */
  function copyOldest() {
    var batch = exportBatch();
    if (!navigator.clipboard) {
      toast("copy failed");
      return;
    }
    navigator.clipboard.writeText(batch.text).then(function () {
      pushUndo("copy ledger");
      state.lastCopyAt = getNow().toISOString();
      save();
      render();
      toast("Copied " + batch.count + " entries");
    }).catch(function () {
      toast("copy failed");
    });
  }

  /**
   * Deletes exactly the batch `Copy from oldest` produces, then disarms itself
   * so the rhythm stays copy, delete, copy, delete.
   */
  function deleteExported() {
    if (!deleteArmed()) {
      toast("Delete available after exporting");
      return;
    }
    var batch = exportBatch();
    pushUndo("delete exported");
    state.ledger.splice(0, batch.count);
    state.lastCopyAt = null;
    save();
    render();
    toast("Deleted " + batch.count + " entries");
  }

  /**
   * Flips the ledger's collapsed flag and pays for "growing upward" with
   * scroll: the region's height delta is added to the page scroll, so the
   * toggle stays put and nothing below the ledger visually moves. Writes view
   * state only, so it pushes no undo entry.
   */
  function toggleLedger() {
    var region = document.getElementById("ledgerRegion");
    var before = 0;
    if (region) {
      before = region.getBoundingClientRect().height;
    }
    state.ledgerCollapsed = !state.ledgerCollapsed;
    save();
    render();
    var after = 0;
    region = document.getElementById("ledgerRegion");
    if (region) {
      after = region.getBoundingClientRect().height;
    }
    window.scrollTo(0, Math.max(0, window.scrollY + (after - before)));
  }

  // ------------------------------ scores / spend -----------------------------
  /**
   * Inserts a finished run into the high-scores table, sorted descending and
   * capped at 10. A tie sits above the existing equal entry; a score that
   * doesn't beat the current 10th falls off the end and is discarded.
   * @param {number} score - the score to record.
   * @param {string} date - the day key it was reset on.
   */
  function insertHighScore(score, date) {
    var at = state.highScores.length;
    var i;
    for (i = 0; i < state.highScores.length; i++) {
      if (score >= state.highScores[i].score) {
        at = i;
        break;
      }
    }
    state.highScores.splice(at, 0, { score: score, date: date });
    if (state.highScores.length > 10) {
      state.highScores.length = 10;
    }
  }

  // ---------------------------------- streak ---------------------------------
  /* Auto streak breaker. A streak window (see the streak window section) that
   * runs out breaks the streak and locks task setting for 36h.

  THE TERM "STREAK BREAK" REFERS TO THIS SECTION AND ONLY THE FULL TERM —
  *STREAK BREAK*. ABSOLUTELY NEVER USE JUST "BREAK" TO REFER TO ANYTHING 
  RELATING TO STREAKS. THAT'S LIKE CALLING A SEA HORSE JUST "HORSE" DOESN'T MAKE
  ANY FCKING SENSE YOU ASININE BOT
  */


  /**
   * Milliseconds left on the lockdown a streak break started.
   * @param {Date} now - the reference moment.
   * @returns {number} the remainder, or 0 if no lockdown is running.
   */
  function lockdownLeft(now) {
    if (!state.lockdownEnd) return 0;
    var until = new Date(state.lockdownEnd).getTime();
    if (isNaN(until)) return 0;
    return Math.max(0, until - now.getTime());
  }

  /**
   * The toast a running lockdown refuses task creation with. Every route that
   * makes an active task checks this first.
   * @param {Date} now - the reference moment.
   * @returns {string} the message, or "" when no lockdown is running.
   */
  function lockdownMsg(now) {
    var left = lockdownLeft(now);
    if (left > 0) {
      return "streak broke lockdown - " + formatLeft(left) + " left";
    }
    return "";
  }

  /**
   * Whether the streak window has run out. With no streak nothing can, so a
   * lockdown can never chain into another one on its own.
   * @param {Date} now - the reference moment.
   * @returns {boolean} true once a streak exists and its end has passed.
   */
  function streakLapsed(now) {
    if (!state.streak) return false;
    return now.getTime() >= state.streak.end;
  }

  /**
   * Breaks the streak: banks the run, ends the streak, starts the lockdown.
   * Completions that landed after the streak's end belong to the next run, so
   * their score stays in `scr` instead of being banked. Pushes no undo entry
   * because that'd be stupid.
   * @param {Date} at - the moment it broke.
   */
  function breakStreak(at) {
    var carry = 0;
    if (state.streak) {
      state.streak.late.forEach(function (l) {
        carry += l.scr;
      });
    }
    carry = roundScr(carry);
    var run = roundScr(state.scr - carry);
    if (run > 0) {
      insertHighScore(run, dayKey(at));
    }
    state.scr = carry;
    state.streak = null;
    state.lockdownEnd =
      new Date(at.getTime() + STREAK_LOCKDOWN_MS).toISOString();
    save();
    redToast("streak broke");
  }

  /**
   * Whether a lapsed streak is waiting on active tasks: "streak broke?". Any of
   * them could still be completed (backdated) in time to rescue it. Setting is
   * refused outright until it settles, bypassers included, so every task still
   * out was set before the end.
   * @param {Date} now - the reference moment.
   * @returns {boolean} true while it's undecided.
   */
  function streakPending(now) {
    return streakLapsed(now) && state.activeTasks.length > 0;
  }

  /**
   * The red indicator's text, worked out fresh at every draw.
   * @param {Date} now - the reference moment.
   * @returns {string} the lockdown countdown, or "" when none is running.
   */
  function streakIndicatorText(now) {
    var left = lockdownLeft(now);
    if (left > 0) {
      return "streak broken. (" + Math.floor(left / (60 * 60 * 1000)) + "h)";
    }
    return "";
  }

  /**
   * Breaks the streak if its window has run out and no active task is left to
   * rescue it, dated to when it ran out rather than to when it's noticed. While
   * any remain it's "streak broke?" instead.
   * No undo OBVIOUSLY because tIME ISN'T UNDOABLE. this line is only here
   * bcuz claude is a fCKING IDIOT WHO THINKS UNDO CAN MEAN TIME TRAVELING.
   */
  function confirmStreakBreak() {
    var now = getNow();
    if (streakLapsed(now) && state.activeTasks.length === 0) {
      breakStreak(new Date(state.streak.end));
    }
  }

  /**
   * Answers "streak broke?" with yea: breaks it now, dated to when it ran out,
   * whatever older tasks are still pending.
   */
  function streakYea() {
    if (!state.streak) return;
    pushUndo("streak broke");
    breakStreak(new Date(state.streak.end));
    render();
  }

  // its own element and timer, so an ordinary toast cannot overwrite it
  var redToastEl = document.getElementById("redToast");
  var redToastTimer = null;

  /**
   * The streak-break announcement red toast.
   * @param {string} msg - the message to show.
   */
  function redToast(msg) {
    redToastEl.textContent = msg;
    redToastEl.classList.add("show");
    if (redToastTimer) clearTimeout(redToastTimer);
    redToastTimer = setTimeout(function () {
      redToastEl.classList.remove("show");
    }, TOAST_MS);
  }

  /**
   * The manual streak break. Banks the run, zeroes `scr` and starts the same
   * lockdown the automatic path does. Refuses at zero, since there'd be
   * nothing to record.
   */
  function streakBroke() {
    if (state.scr <= 0) {
      toast("nothing to break");
      return;
    }
    pushUndo("streak broke");
    breakStreak(getNow());
    render();
  }

  /**
   * Renders one high-scores line, the same way the panel and its Copy button
   * both need it.
   * @param {Object} h - a `{score, date}` record.
   * @param {number} i - its zero-based rank.
   * @returns {string} the formatted line.
   */
  function highScoreLine(h, i) {
    return (i + 1) + ". " + formatScr(h.score) + "  " + h.date;
  }

  /**
   * Copies the displayed high-scores list verbatim. The empty placeholder is a
   * rendering of emptiness, not a line of the list, so it's never copied.
   */
  function copyHighScores() {
    var lines = state.highScores.map(highScoreLine);
    if (!navigator.clipboard) {
      toast("copy failed");
      return;
    }
    navigator.clipboard.writeText(lines.join("\n")).then(function () {
      toast("Copied " + lines.length + " scores");
    }).catch(function () {
      toast("copy failed");
    });
  }

  /**
   * Reads a raw `×N` input, treating anything invalid as a single unit.
   * @param {*} raw - the raw input value.
   * @returns {number} the count, at least 1.
   */
  function spendCount(raw) {
    if (!positiveInt(raw)) {
      return 1;
    }
    return parseInt(String(raw).trim(), 10);
  }

  /**
   * Subtracts cost × count from `pts`, leaves `scr` alone, and appends a spend
   * entry to the ledger. `pts` is allowed to go negative. A blank date means
   * today, resolved here rather than when the field was filled in.
   * @param {string} rawText - what the points were spent on.
   * @param {*} rawCost - the raw per-unit cost input value.
   * @param {*} rawCount - the raw `×N` input value.
   * @param {string} rawDate - "YYYY-MM-DD", or "" for today.
   */
  function doSpend(rawText, rawCost, rawCount, rawDate) {
    var text = rawText.trim();
    if (!text) return;
    if (!positiveInt(rawCost)) return;
    var cost = parseInt(String(rawCost).trim(), 10);
    var count = spendCount(rawCount);
    var day = rawDate;
    if (!day) {
      day = dayKey(getNow());
    }
    pushUndo("spend");
    state.ledger.push(spendEntryText(text, cost, count, day, ptsOnHand()));
    state.pts = state.pts - cost * count;
    bumpSpendCost(cost);
    state.spendDraft = { text: "", cost: null, count: null, date: "" };
    save();
    render();
  }

  /**
   * Counts one use of a cost value, for the `pts cost` suggestion list.
   * @param {number} cost - the per-unit cost just spent.
   */
  function bumpSpendCost(cost) {
    var key = String(cost);
    if (!state.spendCostCounts[key]) {
      state.spendCostCounts[key] = 0;
    }
    state.spendCostCounts[key] += 1;
  }

  /**
   * The 10 most-used cost values, sorted numerically rather than by frequency.
   * @returns {number[]} the suggestions.
   */
  function topSpendCosts() {
    var keys = Object.keys(state.spendCostCounts);
    keys.sort(function (a, b) {
      return state.spendCostCounts[b] - state.spendCostCounts[a];
    });
    var top = keys.slice(0, 10).map(function (k) {
      return parseInt(k, 10);
    });
    top.sort(function (a, b) {
      return a - b;
    });
    return top;
  }

  /**
   * Wipes all four spend draft fields at once. Undoable, so no confirmation.
   */
  function clearSpendDraft() {
    pushUndo("clear spend draft");
    state.spendDraft = { text: "", cost: null, count: null, date: "" };
    save();
    render();
  }

  /**
   * Writes one field of the SET draft, pushing undo only when the value
   * actually changed - tapping into a field and back out shouldn't burn an
   * undo slot.
   * @param {string} field - "text", "time", "mode" or "date".
   * @param {*} value - the new value.
   */
  function writeSetDraft(field, value) {
    if (state.setDraft[field] === value) return;
    pushUndo("edit SET draft");
    state.setDraft[field] = value;
    save();
  }

  /**
   * Writes one field of the spend draft, on the same changed-only rule as the
   * SET draft.
   * @param {string} field - "text", "cost", "count" or "date".
   * @param {*} value - the new value.
   */
  function writeSpendDraft(field, value) {
    if (state.spendDraft[field] === value) return;
    pushUndo("edit spend draft");
    state.spendDraft[field] = value;
    save();
  }

  /**
   * Saves whatever is currently typed into the two draft-backed text fields.
   * Called on blur and on `visibilitychange`.
   */
  function flushDrafts() {
    var setText = document.getElementById("setText");
    if (setText) {
      writeSetDraft("text", setText.value);
    }
    var spendText = document.getElementById("spendText");
    if (spendText) {
      writeSpendDraft("text", spendText.value);
    }
  }

  // ------------------------------ task lifecycle -----------------------------
  /**
   * Resolves an active task: awards points, writes its ledger entry, drops it
   * from `activeTasks`, and stamps whatever its source row is owed. Every
   * cancel stamps a cooldown, whose length `cancelCooldownMs` picks. A
   * completion stamps `lastDone` instead, on `others` rows only. A source row
   * that has since been deleted takes no stamp at all. A completion no more
   * than 24h past the deadline also feeds the streak.
   *
   * A non-recurring row is the exception on the completion path only:
   * completing it deletes the row outright rather than stamping it.
   * @param {string} id - the task id.
   * @param {Date} when - the effective completion time.
   * @param {number} award - points awarded (0 for cancelled, and for
   *   anything more than 24h late).
   * @param {string} byText - what the "completed by:" line reads.
   * @param {string} kind - "complete" or "cancel".
   * @param {string} label - the undo label.
   */
  function resolveTask(id, when, award, byText, kind, label) {
    var task = findTask(id);
    if (!task) return;
    pushUndo(label);
    var oldPts = ptsOnHand();
    var oldScr = state.scr;
    var newScr = roundScr(oldScr + award);
    var delta = Math.floor(newScr) - Math.floor(oldScr);
    state.ledger.push(
      taskEntryText(task, byText, oldPts, delta, oldScr, award));
    state.scr = newScr;
    state.pts = state.pts + delta;
    var late = when.getTime() - new Date(task.deadline).getTime();
    if (kind === "complete" && late <= DAY_MS) {
      awardStreakDone(when, award);
    }
    var row = sourceRowOf(task);
    if (row && kind === "cancel") {
      row.cooldownUntil = new Date(
        getNow().getTime() + cancelCooldownMs(task)).toISOString();
    } else if (row && task.sourceKind === "others") {
      if (row.nonRecurring) {
        var rowAt = indexOfRow("others", row.id);
        if (rowAt !== -1) {
          state.others.splice(rowAt, 1);
        }
      } else {
        row.lastDone = when.toISOString();
      }
    }
    var at = indexOfTask(id);
    if (at !== -1) {
      state.activeTasks.splice(at, 1);
    }
    save();
    render();
  }

  /**
   * Bonus for finishing a further task early: +2 per whole 24h remaining.
   * @param {Object} task - the task.
   * @param {Date} now - the completion moment.
   * @returns {number} the bonus, 0 for anything not further.
   */
  function earlyBonus(task, now) {
    var early = new Date(task.deadline).getTime() - now.getTime();
    if (early <= DAY_MS) return 0;
    return 2 * Math.floor(early / DAY_MS);
  }

  /**
   * The "completed by:" text: a bare clock time, or a full date and time when
   * the completion fell on a different day than the deadline.
   * @param {Object} task - the task being resolved.
   * @param {Date} when - the effective completion moment.
   * @returns {string} the formatted moment.
   */
  function completedByText(task, when) {
    if (dayKey(when) === dayKey(new Date(task.deadline))) {
      return hhmm(when);
    }
    return formatDateTime(when);
  }

  /**
   * Completes a task as of a given moment, awarding whatever tier was live
   * then. Past every tier it still pays 0.1 within 24h of the deadline.
   * @param {string} id - the task id.
   * @param {Date} when - the completion moment.
   * @param {string} label - the undo entry's name.
   */
  function completeAt(id, when, label) {
    var task = findTask(id);
    if (!task) return;
    var tiers = tierList(task);
    var idx = liveTierIndex(tiers, when);
    var award = 0;
    var byText = "none (failed)";
    var late = when.getTime() - new Date(task.deadline).getTime();
    if (idx !== -1) {
      award = tiers[idx].pts + earlyBonus(task, when);
      byText = completedByText(task, when);
    } else if (late <= DAY_MS) {
      award = DAYLATE_AWARD;
      byText = formatDateTime(when);
    }
    resolveTask(id, when, award, byText, "complete", label);
  }

  /**
   * Completes a task at the present moment.
   * @param {string} id - the task id.
   */
  function completeNow(id) {
    completeAt(id, getNow(), "complete now");
  }

  /**
   * Opens the backdate modal: pick when a task was really finished, and it's
   * scored as "complete now" would have scored it then.
   * @param {string} id - the task id.
   */
  function openBackdate(id) {
    var now = getNow();
    var scrim = el("div", "bd-scrim");
    var panel = el("div", "bd-panel");
    var close = function () {
      scrim.remove();
      panel.remove();
    };
    scrim.addEventListener("click", close);

    var x = el("button", "bd-x", "✕");
    x.setAttribute("aria-label", "Close");
    x.addEventListener("click", close);
    panel.appendChild(x);
    panel.appendChild(el("div", "bd-title", "completed at"));

    var date = el("input", "date-input");
    date.type = "date";
    date.max = dayKey(now);
    date.value = dayKey(now);
    var timeValue = "";
    var time = buildTimeSelects("", function (v) {
      timeValue = v;
      refresh();
    });
    var fields = el("div", "bd-fields");
    fields.appendChild(date);
    fields.appendChild(time);
    panel.appendChild(fields);

    var actions = el("div", "bd-actions");
    var cancel = el("button", "btn", "cancel");
    cancel.addEventListener("click", close);
    var ok = el("button", "btn", "complete task");
    actions.appendChild(cancel);
    actions.appendChild(ok);
    panel.appendChild(actions);

    // null until both fields are filled with a moment that isn't still ahead
    var picked = function () {
      if (!date.value || !timeValue) {
        return null;
      }
      var when = new Date(date.value + "T" + timeValue);
      if (when.getTime() > getNow().getTime()) {
        return null;
      }
      return when;
    };
    var refresh = function () {
      ok.disabled = !picked();
    };
    date.addEventListener("input", refresh);
    refresh();
    ok.addEventListener("click", function () {
      var when = picked();
      if (!when) {
        return;
      }
      close();
      completeAt(id, when, "completed at");
    });

    document.body.appendChild(scrim);
    document.body.appendChild(panel);
  }

  /**
   * Completes a task against an already-passed tier, for a task finished
   * earlier than it's being reported. The effective completion time is that
   * tier's clock time, not now.
   * @param {string} id - the task id.
   * @param {number} tierIndex - which tier was tapped.
   */
  function completeBefore(id, tierIndex) {
    var task = findTask(id);
    if (!task) return;
    var tier = tierList(task)[tierIndex];
    if (!tier) return;
    resolveTask(id, tier.at, tier.pts, completedByText(task, tier.at),
      "complete", "completed before");
  }

  /**
   * Cancels a task: no points, a "none (cancelled)" ledger entry, no
   * `lastDone`, and a cooldown on the row it came from - 36h dated, 24h
   * undated, 18h for a daily.
   * @param {string} id - the task id.
   */
  function cancelTask(id) {
    resolveTask(id, getNow(), 0, "none (cancelled)", "cancel", "cancel task");
  }

  /**
   * Renames an active task, for grass. An empty or unchanged value cancels
   * rather than saving, and costs nothing.
   * @param {string} id - the task id.
   * @param {string} raw - the proposed replacement text, untrimmed.
   */
  function editTaskText(id, raw) {
    var task = findTask(id);
    if (!task) return;
    var v = raw.trim();
    if (v === "" || v === task.text) {
      render();
      return;
    }
    if (!canAffordEdit(task)) {
      render();
      return;
    }
    pushUndo("edit task text");
    chargeEdit(task);
    task.text = v;
    save();
    render();
  }

  /**
   * The furthest day a task's deadline may be moved to: one day past where it
   * already sits, and never beyond the picker's own week.
   * @param {Object} task - the active task.
   * @param {Date} now - the reference moment.
   * @returns {string} a day key, "YYYY-MM-DD".
   */
  function taskDateCeiling(task, now) {
    var d = new Date(task.deadline);
    d.setDate(d.getDate() + 1);
    var key = dayKey(d);
    var max = dateBounds(now).max;
    if (key > max) {
      return max;
    }
    return key;
  }

  /**
   * Opens a task's deadline/leniency editor, holding its current values as an
   * unsaved draft.
   * @param {Object} task - the active task.
   * @param {Date} now - the reference moment.
   */
  function openTimeEdit(task, now) {
    // an overdue deadline sits outside the picker's bounds, so it holds empty
    var held = dayKey(new Date(task.deadline));
    if (!dateInRange(held, now)) {
      held = "";
    }
    timeEditId = task.id;
    timeEditDraft = {
      clock: hhmm(new Date(task.deadline)),
      date: held,
      heldDate: held,
      mode: task.mode
    };
  }

  /**
   * Resolves the draft's clock and date into a deadline. An untouched date
   * keeps the task's own day if it's further, since re-resolving a clock time
   * against `now` would drag it back inside 24h. Otherwise the clock takes its
   * next occurrence, and a changed date pairs with it directly.
   * @param {Object} task - the active task.
   * @param {Object} draft - the editor's draft.
   * @param {Date} now - the reference moment.
   * @returns {Date} the proposed deadline.
   */
  function draftDeadline(task, draft, now) {
    if (draft.date !== draft.heldDate) {
      return resolveDeadline(draft.clock, draft.date, now);
    }
    if (isFurther(task.deadline, now)) {
      return resolveDeadline(draft.clock,
        dayKey(new Date(task.deadline)), now);
    }
    return resolveClockTime(draft.clock, now);
  }

  /**
   * Closes the time editor and commits its draft as one edit, paid unless it
   * moves the deadline earlier. A draft that changes nothing closes for free;
   * one that's invalid toasts why and is thrown away, also for free.
   */
  function closeTimeEdit() {
    var task = findTask(timeEditId);
    var draft = timeEditDraft;
    timeEditId = null;
    timeEditDraft = null;
    if (!task || !draft) {
      render();
      return;
    }
    var now = getNow();
    var deadline = draftDeadline(task, draft, now);
    var iso = deadline.toISOString();
    if (iso === task.deadline && draft.mode === task.mode) {
      render();
      return;
    }
    if (deadlinePassed(task, now)) {
      refuseTimeEdit();
      return;
    }
    if (draft.date && !dateInRange(draft.date, now)) {
      toast("invalid date");
      render();
      return;
    }
    if (deadline.getTime() <= now.getTime()) {
      toast("invalid datetime");
      render();
      return;
    }
    // a task can hardly clash with itself, so its own deadline is skipped
    var clash = state.activeTasks.some(function (t) {
      return t.id !== task.id &&
        new Date(t.deadline).getTime() === deadline.getTime();
    });
    if (clash) {
      toast(hhmm(deadline) + " overlaps");
      render();
      return;
    }
    var earlier = deadline.getTime() < new Date(task.deadline).getTime();
    if (!earlier && !canAffordEdit(task)) {
      render();
      return;
    }
    pushUndo("edit task time");
    if (!earlier) {
      chargeEdit(task);
    }
    task.deadline = iso;
    task.mode = draft.mode;
    save();
    render();
  }

  /**
   * The stack-level rule any new task has to clear, whichever route it arrives
   * by: no two tasks on the same instant. Toasts on refusal. The 20-minute lead
   * floor is deliberately not here - SET answers a stale dropdown by
   * re-rendering, and a swipe has no dropdown to re-render.
   * @param {Date} deadline - the proposed deadline.
   * @returns {boolean} true if a task may be created on that instant.
   */
  function deadlineClear(deadline) {
    var clash = state.activeTasks.some(function (t) {
      return new Date(t.deadline).getTime() === deadline.getTime();
    });
    if (clash) {
      toast(hhmm(deadline) + " overlaps");
      return false;
    }
    return true;
  }

  /**
   * Wipes all four SET draft fields at once - text, time, WL/HL and date. No
   * confirmation step: it pushes onto the undo stack, so a mis-tap is one undo
   * away.
   */
  function clearSetDraft() {
    pushUndo("clear draft");
    state.setDraft = { text: "", time: null, mode: null, date: "" };
    save();
    render();
  }

  // ---------------------------------- grass ----------------------------------
  /**
   * The grass on hand: Hex 2^'s stored count less what Falsedge has spent.
   * @returns {number} the balance, which a redo can leave negative.
   */
  function grassBalance() {
    var stored = 0;
    try {
      stored = parseInt(localStorage.getItem(GRASS_KEY) || "0", 10) || 0;
    } catch (e) {
      // storage blocked; nothing is on hand
    }
    return stored - state.grassSpent;
  }

  /**
   * What a task's next edit costs: one more than the edit before it.
   * @param {Object} task - the active task.
   * @returns {number} the price in grass.
   */
  function editCost(task) {
    return task.edits + 1;
  }

  /**
   * Refuses an edit the balance can't cover, toasting the price.
   * @param {Object} task - the active task.
   * @returns {boolean} true if the edit may go ahead.
   */
  function canAffordEdit(task) {
    var cost = editCost(task);
    if (grassBalance() < cost) {
      toast("need " + cost + " grass");
      return false;
    }
    return true;
  }

  /**
   * Pays for an edit. Both counters live in `state`, so the edit's own undo
   * entry refunds it.
   * @param {Object} task - the active task.
   */
  function chargeEdit(task) {
    state.grassSpent += editCost(task);
    task.edits += 1;
  }

  /**
   * Reads a whole number from storage: a Grass Shop counter, the grass count or
   * an idle grass timestamp.
   * @param {string} key - the storage key.
   * @returns {number} the value, or 0 if unset or unreadable.
   */
  function readStoredInt(key) {
    try {
      return parseInt(localStorage.getItem(key) || "0", 10) || 0;
    } catch (e) {
      return 0;
    }
  }

  /**
   * Pts on hand: `state.pts` plus those bought in Grass Shop.
   * @returns {number}
   */
  function ptsOnHand() {
    return state.pts + readStoredInt(SHOP_PTS_KEY);
  }

  /**
   * Bypassers on hand: those bought in Grass Shop less those spent.
   * @returns {number} the count, which a redo can leave negative.
   */
  function bypassersLeft() {
    return readStoredInt(SHOP_BYPASS_KEY) - state.bypassUsed;
  }

  /**
   * Whether a blocked activation has a bypasser to spend. Toasts the block
   * when it doesn't.
   * @param {string} msg - the block's own toast.
   * @returns {boolean} true if a bypasser is on hand.
   */
  function canBypass(msg) {
    if (bypassersLeft() > 0) {
      return true;
    }
    toast(msg);
    return false;
  }

  // ------------------------------ streak window ------------------------------
  /**
   * Calendar day count of the active streak (1–10).
   * @param {Date} now - the reference moment.
   * @returns {number}
   */
  function streakDays(now) {
    var c = state.streak;
    if (!c || now.getTime() >= c.end) return 1;
    var startD = new Date(c.startDay + "T00:00:00");
    var todayD = new Date(dayKey(now) + "T00:00:00");
    var diff = Math.round(
      (todayD.getTime() - startD.getTime()) / DAY_MS);
    if (diff < 0) diff = 0;
    return Math.min(10, Math.max(1, diff + 1));
  }

  /**
   * The full streak bonus right now, before it's split between set and
   * completion.
   * @param {Date} now - the reference moment.
   * @returns {number} 0.1 on day 1, up to 1.0 on day 10.
   */
  function streakAward(now) {
    return roundScr(
      Math.min(STREAK_MAX_AWARD,
        streakDays(now) * STREAK_DAY_AWARD));
  }

  /**
   * A set's or a completion's half of the streak bonus, in whole tenths; the
   * set takes the odd tenth.
   * @param {Date} now - the reference moment.
   * @param {boolean} isSet - true for a set, false for a completion.
   * @returns {number} the share, to one decimal.
   */
  function streakShare(now, isSet) {
    var tenths = Math.round(streakAward(now) * 10);
    var share = Math.floor(tenths / 2);
    if (isSet) {
      share = tenths - share;
    }
    return share / 10;
  }

  /**
   * Adds a streak bonus to `scr`, carrying any whole point over into `pts`.
   * @param {number} award - the bonus, to one decimal.
   */
  function payStreakBonus(award) {
    var before = Math.floor(state.scr);
    state.scr = roundScr(state.scr + award);
    state.pts =
      state.pts + (Math.floor(state.scr) - before);
  }

  /**
   * Advances the streak window on task set: +4h, capped at 48h left, or opens a
   * fresh 4h window. Awards the set's share of the bonus. Rides the caller's
   * undo entry.
   * @param {Date} now - the reference moment.
   */
  function awardStreakSet(now) {
    var c = state.streak;
    var award = streakShare(now, true);
    if (c && now.getTime() < c.end) {
      c.end = Math.min(
        c.end + STREAK_SET_STEP_MS,
        now.getTime() + STREAK_MAX_MS);
    } else {
      state.streak = {
        startDay: dayKey(now),
        end: now.getTime() + STREAK_SET_STEP_MS,
        late: []
      };
    }
    payStreakBonus(award);
  }

  /**
   * Feeds the streak from a completion at its own time, backdated or not. Never
   * starts a streak. One at or before the end adds +2h to the end; one after it
   * can't, but is held in `late` in case a rescue later moves the end past it.
   * Rides the caller's undo entry.
   * @param {Date} when - the completion's time.
   * @param {number} scr - what the completion added to `scr`.
   */
  function awardStreakDone(when, scr) {
    var c = state.streak;
    if (!c) return;
    var t = when.getTime();
    if (t > c.end) {
      c.late.push({ at: t, scr: scr });
      return;
    }
    extendStreakDone(t);
    absorbLate();
  }

  /**
   * +2h onto the streak's end from a completion at `t`, capped at 48h past it,
   * plus the completion's share of the bonus.
   * @param {number} t - the completion's time, in ms.
   */
  function extendStreakDone(t) {
    var c = state.streak;
    c.end = Math.min(c.end + STREAK_DONE_STEP_MS, t + STREAK_MAX_MS);
    payStreakBonus(streakShare(new Date(t), false));
  }

  /**
   * Counts held completions after all, oldest first, once the end has moved
   * past them. Each one can move the end further and reach the next.
   */
  function absorbLate() {
    var c = state.streak;
    c.late.sort(function (a, b) {
      return a.at - b.at;
    });
    while (c.late.length && c.late[0].at <= c.end) {
      extendStreakDone(c.late.shift().at);
    }
  }

  /**
   * Builds the streak indicator above the active tasks card, counting down to
   * the window's end.
   * @param {Date} now - the reference moment.
   * @returns {Element|null} null while there's no streak.
   */
  function buildStreakRow(now) {
    var c = state.streak;
    if (!c) return null;
    // render() breaks a lapsed streak with nothing left to rescue it, so a
    // lapsed one here is "streak broke?"
    if (now.getTime() >= c.end) {
      return buildStreakPendingRow();
    }
    var leftMs = c.end - now.getTime();
    var h = Math.floor(leftMs / (60 * 60 * 1000));
    var m = Math.floor(
      (leftMs % (60 * 60 * 1000)) / (60 * 1000));
    var row = el("div", "streak-row");
    var bar = el("div", "streak-bar");
    var p = Math.min(1, leftMs / STREAK_MAX_MS);
    bar.style.width = (p * 100).toFixed(1) + "%";
    row.appendChild(bar);
    row.appendChild(el("span", "streak-text", "SE: in " + h + "h" +
      pad2(m) + "m at " + hhmm(new Date(c.end))));
    return row;
  }

  /**
   * The "streak broke?" row, with its yea button: one tap arms it as "yea?", a
   * second confirms, and a tap anywhere else disarms it.
   * @returns {Element} the row.
   */
  function buildStreakPendingRow() {
    var row = el("div", "streak-row streak-pending");
    row.appendChild(el("span", "streak-text", "streak broke?"));
    var yea = el("button", "btn streak-yea", "yea");
    yea.addEventListener("click", function (e) {
      e.stopPropagation();
      if (yea.textContent === "yea?") {
        streakYea();
        return;
      }
      yea.textContent = "yea?";
      document.addEventListener("click", function () {
        yea.textContent = "yea";
      }, { once: true });
    });
    row.appendChild(yea);
    return row;
  }

  /**
   * Validates and commits the SET box. Every failure is a hard block with its
   * own toast; nothing is set and nothing silently defaults.
   */
  function submitSet() {
    var now = getNow();
    confirmStreakBreak();
    if (streakPending(now)) {
      toast("streak broke? - settle it first");
      return;
    }
    // non-empty means a lockdown is running and a bypasser pays for this set
    var bypass = lockdownMsg(now);
    if (bypass && !canBypass(bypass)) return;
    var textEl = document.getElementById("setText");
    if (!textEl) return;
    var text = textEl.value.trim();
    if (!text) {
      toast("Task needs text");
      return;
    }
    var mode = state.setDraft.mode;
    if (!isMode(mode)) {
      toast("Pick leniency mode");
      return;
    }
    var date = state.setDraft.date;
    if (date && !dateInRange(date, now)) {
      toast("invalid date");
      return;
    }
    var deadline = resolveDeadline(setChosenTime(now), date, now);
    if (deadline.getTime() <= now.getTime()) {
      toast("refreshed");
      render();
      return;
    }
    if (!deadlineClear(deadline)) return;
    pushUndo("set task");
    if (bypass) {
      state.bypassUsed += 1;
    }
    awardStreakSet(now);
    state.activeTasks.push({
      id: uid(),
      text: text,
      deadline: deadline.toISOString(),
      mode: mode,
      edits: 0
    });
    state.setDraft = { text: "", time: null, mode: null, date: "" };
    save();
    render();
    if (bypass) {
      toast("bypassed - " + bypassersLeft() + " left");
    }
  }

  // ------------------------------ row lifecycle ------------------------------
  /**
   * Adds a row from its section's adder. The dailies adder is gated on text
   * and time together; the `others` adder only on text, since an `others` row
   * is a real record that can sit there half-filled until it's wanted.
   * @param {string} kind - "dailies" or "others".
   */
  function addRow(kind) {
    var draft = adderDrafts[kind];
    var text = draft.text.trim();
    if (!text) return;
    if (kind === "dailies" && !draft.time) return;
    pushUndo("add " + kind + " row");
    if (kind === "others") {
      state.others.splice(state.others.findIndex(isLine), 0, {
        id: uid(),
        text: text,
        time: draft.time,
        mode: draft.mode,
        date: draft.date,
        lastDone: null,
        cooldownUntil: null
      });
      adderDrafts.others = { text: "", time: "", mode: null, date: "" };
    } else {
      state.templates.push({
        id: uid(),
        text: text,
        time: draft.time,
        mode: draft.mode,
        cooldownUntil: null
      });
      adderDrafts.dailies = { text: "", time: "", mode: null };
    }
    save();
    render();
  }

  /**
   * Writes one field of a row.
   * @param {string} kind - "dailies" or "others".
   * @param {string} id - the row id.
   * @param {string} field - "text", "time", "mode" or "date".
   * @param {*} value - the new value.
   */
  function editRow(kind, id, field, value) {
    var row = findRow(kind, id);
    if (!row) return;
    if (row[field] === value) return;
    pushUndo("edit row");
    row[field] = value;
    save();
    render();
  }

  /**
   * Clears an `others` row's stored date and time together. One menu entry
   * rather than two, since a row holding a date but no time can't be activated
   * anyway.
   * @param {string} id - the row id.
   */
  function clearRowDatetime(id) {
    var row = findRow("others", id);
    if (!row) return;
    if (!row.time && !row.date) return;
    pushUndo("clear datetime");
    row.time = "";
    row.date = "";
    save();
    render();
  }

  /**
   * Flips an `others` row between recurring and non-recurring. Recurring is
   * the default, so a row with no flag is recurring.
   * @param {string} id - the row id.
   */
  function toggleRecurring(id) {
    var row = findRow("others", id);
    if (!row) return;
    pushUndo("mark row");
    row.nonRecurring = !row.nonRecurring;
    save();
    render();
  }

  /**
   * Deletes a row. Never blocked, even on a row with a live task still out:
   * that task keeps running with a `sourceRowId` pointing at nothing, and
   * resolves later without stamping anything.
   * @param {string} kind - "dailies" or "others".
   * @param {string} id - the row id.
   */
  function deleteRow(kind, id) {
    var at = indexOfRow(kind, id);
    if (at === -1) return;
    pushUndo("delete row");
    rowList(kind).splice(at, 1);
    save();
    render();
  }

  /**
   * The array index Shift up / Shift down would move a row to: the nearest
   * neighbour in that direction that is not currently out as a task. Rows
   * that are out sit in their own deadline-sorted group, so swapping with one
   * would move nothing anybody can see.
   * @param {string} id - the row id.
   * @param {number} delta - -1 for up, +1 for down.
   * @returns {number} the target index, or -1 when there is nowhere to go.
   */
  function moveTargetIndex(id, delta) {
    var at = indexOfRow("others", id);
    if (at === -1) return -1;
    var to = at + delta;
    while (to >= 0 && to < state.others.length &&
      !isLine(state.others[to]) && rowIsOut(state.others[to].id)) {
      to = to + delta;
    }
    if (to < 0 || to >= state.others.length) return -1;
    return to;
  }

  /**
   * Swaps an `others` row with that neighbour. `state.others` is itself the
   * manual order, so there is no separate index field to hold in step. Rows
   * skipped over keep their own places in the array.
   * @param {string} id - the row id.
   * @param {number} delta - -1 to move up, +1 to move down.
   */
  function moveRow(id, delta) {
    var to = moveTargetIndex(id, delta);
    if (to === -1) return;
    var at = indexOfRow("others", id);
    pushUndo("move row");
    var moved = state.others[at];
    state.others[at] = state.others[to];
    state.others[to] = moved;
    save();
    render();
  }

  /**
   * @param {string} id - the row id.
   * @param {string} end - "top" or "bottom".
   * @returns {boolean} true when the row already sits at that end.
   */
  function rowAtEnd(id, end) {
    var at = indexOfRow("others", id);
    if (at === -1) return true;
    if (end === "bottom") {
      return at === state.others.length - 1;
    }
    return at === 0;
  }

  /**
   * Sends an `others` row to one end of the list.
   * @param {string} id - the row id.
   * @param {string} end - "top" for the head of the queue, "bottom" for the
   *   last place below the line.
   */
  function moveRowToEnd(id, end) {
    if (rowAtEnd(id, end)) return;
    var at = indexOfRow("others", id);
    pushUndo("move row");
    var moved = state.others.splice(at, 1)[0];
    if (end === "bottom") {
      state.others.push(moved);
    } else {
      state.others.unshift(moved);
    }
    save();
    render();
  }

  /**
   * Prefills SET from a row, leaving the row itself untouched and creating
   * nothing. An `others` row's date rides along with the rest.
   * @param {string} kind - "dailies" or "others".
   * @param {string} id - the row id.
   */
  function prefillFromRow(kind, id) {
    var row = findRow(kind, id);
    if (!row) return;
    pushUndo("edit SET draft");
    state.setDraft.text = row.text;
    state.setDraft.time = row.time;
    state.setDraft.date = row.date || "";
    if (isMode(row.mode)) {
      state.setDraft.mode = row.mode;
    }
    save();
    render();
    scrollToSet();
    toast("prefilled SET");
  }

  /**
   * Creates an active task straight from a row, bypassing SET entirely. Text,
   * WL/HL and a time are all required in both sections, and a row on cooldown
   * needs a bypasser in both. A daily uses its held quick time, if it has one,
   * over its own. The date is optional and only exists on `others` rows, which
   * additionally must have no live task already out.
   * @param {string} kind - "dailies" or "others".
   * @param {string} id - the row id.
   */
  function activateRow(kind, id) {
    var row = findRow(kind, id);
    if (!row) return;
    var now = getNow();
    confirmStreakBreak();
    if (streakPending(now)) {
      toast("streak broke? - settle it first");
      return;
    }
    // non-empty means a lockdown or cooldown is running and a bypasser pays
    var bypass = lockdownMsg(now);
    if (bypass && !canBypass(bypass)) return;
    var text = String(row.text).trim();
    if (!text) {
      toast("Task needs text");
      return;
    }
    if (!isMode(row.mode)) {
      toast("Pick DL, WL, HL or MT");
      return;
    }
    var time = row.time;
    if (heldTimes[id]) {
      time = heldTimes[id];
    }
    if (!time) {
      toast("Task needs a time");
      return;
    }
    var left = cooldownLeft(row, now);
    // a lockdown's bypasser already covers the cooldown too
    if (left > 0 && !bypass) {
      bypass = "on cooldown - " + formatLeft(left) + " left";
      if (!canBypass(bypass)) return;
    }
    var date = "";
    if (kind === "others") {
      if (rowIsOut(id)) {
        toast("already out as a task");
        return;
      }
      date = row.date || "";
      if (date && !dateInRange(date, now)) {
        toast("invalid date");
        return;
      }
    }
    var deadline = resolveDeadline(time, date, now);
    if (deadline.getTime() <= now.getTime()) {
      toast("invalid time");
      return;
    }
    if (!deadlineClear(deadline)) return;
    var iso = deadline.toISOString();
    pushUndo("activate row");
    if (bypass) {
      state.bypassUsed += 1;
    }
    awardStreakSet(now);
    var task = {
      id: uid(),
      text: text,
      deadline: iso,
      mode: row.mode,
      edits: 0,
      sourceRowId: id,
      sourceKind: kind
    };
    if (kind === "others") {
      // the cancel cooldown keys off this, not off the deadline: a dated
      // activation may still land inside 24h and so never look "further"
      task.hadDate = date !== "";
      row.date = "";
    }
    state.activeTasks.push(task);
    delete heldTimes[id];
    save();
    render();
    // the swipe leaves the row where it is and the task appears somewhere
    // further up the page, quite possibly offscreen - so say what happened
    var stamp = hhmm(deadline);
    if (isFurther(iso, now)) {
      stamp = stamp + " (" + DAY_ABBR[deadline.getDay()] + ")";
    }
    if (bypass) {
      stamp = stamp + " - bypassed, " + bypassersLeft() + " left";
    }
    toast("task set for " + stamp);
  }

  /**
   * Scrolls the SET box into view. SET sits below both ACTIVATE sections, so
   * on a phone a prefill would otherwise land offscreen and look like nothing
   * happened.
   */
  function scrollToSet() {
    var card = document.getElementById("setCard");
    if (!card) return;
    card.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  // --------------------------------- gestures --------------------------------
  /**
   * Attaches the shared horizontal-swipe-to-commit gesture to a row: tracks
   * touch movement, applies a live drag transform/opacity/tint once past a
   * small deadzone, and on release either snaps back or commits (calling
   * `onCommit` with "left"/"right") if the drag passed the commit threshold.
   * @param {Element} node - the row element to attach the gesture to.
   * @param {Function} onCommit - called with `"left"` or `"right"` when a swipe
   *   is committed.
   */
  function swipeCore(node, onCommit) {
    var startX = 0;
    var startY = 0;
    var dx = 0;
    var dy = 0;
    var tracking = false;
    var axis = null;
    var THRESH = 80;
    var DEADZONE = 10;
    var BIAS = 1.5;
    // after a swipe, a tap landing on a button is swallowed for this long
    var SWALLOW_MS = 350;
    var origBg = "";
    node.addEventListener("touchstart", function (e) {
      if (e.touches.length !== 1) return;
      if (e.target.closest(".inline-edit")) {
        tracking = false;
        return;
      }
      tracking = true;
      axis = null;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      dx = 0;
      dy = 0;
      origBg = node.style.backgroundColor;
    }, { passive: true });
    node.addEventListener("touchmove", function (e) {
      if (!tracking) return;
      dx = e.touches[0].clientX - startX;
      dy = e.touches[0].clientY - startY;
      if (!axis) {
        if (Math.hypot(dx, dy) < DEADZONE) return;
        if (Math.abs(dx) <= Math.abs(dy) * BIAS) {
          tracking = false;
          return;
        }
        axis = "x";
      }
      // the row owns the gesture now, so the page must not scroll under it
      e.preventDefault();
      node.style.transform = "translateX(" + dx * 0.5 + "px)";
      node.style.opacity = String(Math.max(0.4, 1 - Math.abs(dx) / 300));
      if (Math.abs(dx) > THRESH) {
        node.style.backgroundColor =
          "color-mix(in srgb, var(--c-green) 30%, transparent)";
      } else {
        node.style.backgroundColor = origBg;
      }
    });
    node.addEventListener("touchend", function (e) {
      if (!tracking) return;
      tracking = false;
      node.style.transform = "";
      node.style.opacity = "";
      node.style.backgroundColor = origBg;
      if (axis !== "x" || Math.abs(dx) <= THRESH) return;
      // a real swipe happened: stop the underlying button's click firing
      var btn = e.target.closest("button");
      if (btn) {
        var swallow = function (ev) {
          ev.stopPropagation();
          ev.preventDefault();
          btn.removeEventListener("click", swallow, true);
        };
        btn.addEventListener("click", swallow, true);
        setTimeout(function () {
          btn.removeEventListener("click", swallow, true);
        }, SWALLOW_MS);
      }
      var swipeDir = "right";
      if (dx < 0) {
        swipeDir = "left";
      }
      onCommit(swipeDir);
    });
  }

  // ------------------------------- menus / edit ------------------------------
  var menuOpenBtn = null;

  /**
   * Closes any open template hamburger menu. Safe to call when none is open.
   */
  function closeAllMenus() {
    document.querySelectorAll(".item-menu").forEach(function (m) {
      m.remove();
    });
    menuOpenBtn = null;
  }

  /**
   * Removes any open `edit?` overlay sitting on a task's text.
   */
  function closeEditOverlays() {
    document.querySelectorAll(".edit-overlay").forEach(function (o) {
      o.remove();
    });
  }

  /**
   * Resizes a textarea to fit its content. Height is cleared first so the box
   * can shrink as well as grow - scrollHeight never reports less than the
   * height already set.
   * @param {Element} box - the textarea to fit.
   */
  function autoGrow(box) {
    box.style.height = "auto";
    box.style.height = box.scrollHeight + "px";
  }

  /**
   * Builds an auto-growing textarea. Every text field in Falsedge is one of
   * these rather than an <input>, so long text wraps into view instead of
   * scrolling sideways out of it.
   * @param {string} cls - the element's class.
   * @param {string} value - the starting text.
   * @returns {Element} the textarea.
   */
  function buildTextArea(cls, value) {
    var box = el("textarea", cls);
    box.rows = 1;
    box.maxLength = 1000;
    box.value = value;
    box.addEventListener("input", function () {
      autoGrow(box);
    });
    return box;
  }

  /**
   * Swaps a piece of text for an inline textarea, wired to commit on blur.
   * Enter inserts a newline instead of committing, so blur is the only way out.
   * The `committed` flag guards against blur firing more than once.
   * @param {Element} target - the element to replace.
   * @param {string} value - the textarea's starting value.
   * @param {Function} onCommit - called once with the raw value.
   */
  function inlineEdit(target, value, onCommit) {
    var box = buildTextArea("inline-edit", value);
    target.replaceWith(box);
    autoGrow(box);
    box.focus();
    box.setSelectionRange(box.value.length, box.value.length);
    var committed = false;
    /**
     * Saves the edit exactly once.
     */
    function commit() {
      if (committed) return;
      committed = true;
      onCommit(box.value);
    }
    box.addEventListener("blur", commit);
  }

  // --------------------------------- builders --------------------------------
  /**
   * Builds one ledger entry's outlined box.
   * @param {string} text - the pre-rendered entry.
   * @returns {Element} the entry box.
   */
  function buildLedgerEntry(text) {
    return el("div", "ledger-entry", text);
  }

  /**
   * Builds the data-export block: pinned below the scrolling entries, above
   * the toggle, and only present while the ledger is expanded.
   * @returns {Element} the export block.
   */
  function buildExportBlock() {
    var wrap = el("div", "ledger-export");
    wrap.appendChild(el("div", "export-title",
      "Export data at 2000 char limits:"));
    if (!state.ledger.length) {
      wrap.appendChild(el("div", "export-none", "(nothing to export)"));
    }
    var row = el("div", "export-row");
    var copyBtn = el("button", "btn", "Copy from oldest");
    copyBtn.addEventListener("click", copyOldest);
    row.appendChild(copyBtn);
    var delBtn = el("button", "btn", "Delete exported");
    if (!deleteArmed()) {
      // greyed by class, not `disabled` - a tap still has to toast.
      delBtn.classList.add("off");
    }
    delBtn.addEventListener("click", deleteExported);
    row.appendChild(delBtn);
    wrap.appendChild(row);
    return wrap;
  }

  /**
   * Builds the ledger region: the entry list, the export block, and the
   * bottom toggle that doubles as the region's only label.
   * @returns {Element} the ledger region.
   */
  function buildLedger() {
    var region = el("div", "card ledger-region");
    region.id = "ledgerRegion";
    var list = el("div", "ledger-list");
    if (!state.ledger.length) {
      list.appendChild(el("div", "ledger-empty", "(no entries yet)"));
    } else if (state.ledgerCollapsed) {
      list.appendChild(
        buildLedgerEntry(state.ledger[state.ledger.length - 1]));
    } else {
      state.ledger.forEach(function (text) {
        list.appendChild(buildLedgerEntry(text));
      });
    }
    region.appendChild(list);
    if (!state.ledgerCollapsed) {
      region.appendChild(buildExportBlock());
    }
    var toggle = el("button", "ledger-toggle",
      "ledger (" + state.ledger.length + ")");
    toggle.addEventListener("click", toggleLedger);
    region.appendChild(toggle);
    return region;
  }

  /**
   * Builds the spend row that opens between the two score boxes.
   * @returns {Element} the spend row.
   */
  function buildSpendRow() {
    var row = el("div", "spend-row");
    row.appendChild(el("div", "spend-label", "log spent points"));

    var controls = el("div", "spend-controls");
    var text = buildTextArea("spend-text", state.spendDraft.text);
    text.id = "spendText";
    text.placeholder = "spent on";
    var cost = buildSuggestInput("spend-cost", "pts cost",
      state.spendDraft.cost, topSpendCosts(), "spendCostList", controls);
    var count = buildSuggestInput("spend-count", "×N",
      state.spendDraft.count, [1, 2, 3, 4, 5, 6, 7, 8, 9], "spendCountList",
      controls);
    controls.appendChild(text);
    controls.appendChild(cost);
    controls.appendChild(count);
    row.appendChild(controls);

    var second = el("div", "spend-controls");
    var date = el("input", "spend-date");
    date.type = "date";
    date.max = dayKey(getNow());
    date.value = state.spendDraft.date;
    var clearBtn = el("button", "btn", "clear draft");
    var btn = el("button", "btn", "spend");

    /**
     * Greys `[spend]` unless the row holds text and a positive integer cost.
     * `×N` never gates it - a blank one just means one.
     */
    function refresh() {
      btn.disabled = !(text.value.trim() !== "" && positiveInt(cost.value));
    }
    text.addEventListener("input", refresh);
    cost.addEventListener("input", refresh);
    text.addEventListener("blur", function () {
      writeSpendDraft("text", text.value);
    });
    cost.addEventListener("change", function () {
      writeSpendDraft("cost", intOrNull(cost.value));
    });
    count.addEventListener("change", function () {
      writeSpendDraft("count", intOrNull(count.value));
    });
    date.addEventListener("change", function () {
      writeSpendDraft("date", date.value);
    });
    clearBtn.addEventListener("click", clearSpendDraft);
    btn.addEventListener("click", function () {
      doSpend(text.value, cost.value, count.value, date.value);
    });
    refresh();
    second.appendChild(date);
    second.appendChild(clearBtn);
    second.appendChild(btn);
    row.appendChild(second);
    return row;
  }

  /**
   * Parses an input's value as a positive integer.
   * @param {*} v - the raw value.
   * @returns {number|null} the integer, or null if it isn't one.
   */
  function intOrNull(v) {
    if (!positiveInt(v)) {
      return null;
    }
    return parseInt(String(v).trim(), 10);
  }

  /**
   * Builds a number field backed by a `<datalist>`, so it takes a free-typed
   * value or one picked off the dropdown.
   * @param {string} cls - the input's class.
   * @param {string} placeholder - placeholder text.
   * @param {number|null} value - the starting value.
   * @param {number[]} options - the suggestions, in display order.
   * @param {string} listId - id shared by the input and its datalist.
   * @param {Element} parent - node the datalist is appended to; an <input> is
   *   void and cannot hold it.
   * @returns {Element} the input.
   */
  function buildSuggestInput(cls, placeholder, value, options, listId,
    parent) {
    var box = el("input", cls);
    box.type = "number";
    box.min = "1";
    box.step = "1";
    box.placeholder = placeholder;
    box.setAttribute("list", listId);
    if (value !== null) {
      box.value = value;
    }
    var list = el("datalist");
    list.id = listId;
    options.forEach(function (n) {
      var opt = el("option");
      opt.value = n;
      list.appendChild(opt);
    });
    parent.appendChild(list);
    return box;
  }

  /**
   * Builds the two score boxes and, while it's open, the spend row between
   * them. Both boxes sit in the wrapper's max-content column, so they share
   * the wider one's width and their chevrons line up in a column.
   * @returns {Element} the scores block.
   */
  function buildScores() {
    var wrap = el("div", "scores-wrap");
    var ptsBox = el("button", "score-box");
    ptsBox.appendChild(el("span", "score-label",
      "Current pts: " + formatPts(ptsOnHand())));
    var ptsChev = ">";
    if (spendOpen) {
      ptsChev = "^";
    }
    ptsBox.appendChild(el("span", "score-chev", ptsChev));
    ptsBox.addEventListener("click", function () {
      spendOpen = !spendOpen;
      render();
    });
    wrap.appendChild(ptsBox);
    if (spendOpen) {
      wrap.appendChild(buildSpendRow());
    }
    var scrBox = el("button", "score-box");
    scrBox.id = "scrBox";
    scrBox.appendChild(el("span", "score-label",
      "Current scr: " + formatScr(state.scr)));
    scrBox.appendChild(el("span", "score-chev", ">"));
    scrBox.addEventListener("click", function () {
      scoresOpen = true;
      render();
    });
    wrap.appendChild(scrBox);
    var indicator = streakIndicatorText(getNow());
    if (indicator) {
      wrap.appendChild(
        el("div", "streak-indicator", indicator));
    }
    return wrap;
  }

  /**
   * Builds and mounts the floating high-scores panel plus its dimming scrim.
   * Both live on `body`, out of document flow, so nothing underneath reflows.
   */
  function openScoresPanel() {
    var scrim = el("div", "hs-scrim");
    scrim.addEventListener("click", function () {
      scoresOpen = false;
      render();
    });
    var panel = el("div", "hs-panel");
    var copyBtn = el("button", "hs-copy");
    copyBtn.setAttribute("aria-label", "Copy high scores");
    copyBtn.innerHTML = COPY_ICON;
    copyBtn.addEventListener("click", copyHighScores);
    panel.appendChild(copyBtn);
    if (!state.highScores.length) {
      panel.appendChild(el("div", "hs-empty", "(no high scores yet)"));
    } else {
      state.highScores.forEach(function (h, i) {
        panel.appendChild(el("div", "hs-row", highScoreLine(h, i)));
      });
    }
    document.body.appendChild(scrim);
    document.body.appendChild(panel);
    var box = document.getElementById("scrBox");
    if (box) {
      var boxRect = box.getBoundingClientRect();
      var colRect = appEl.getBoundingClientRect();
      panel.style.top = Math.max(8, boxRect.top) + "px";
      panel.style.right =
        Math.max(8, window.innerWidth - colRect.right) + "px";
    }
  }

  /**
   * Wires the `edit?` overlay onto a piece of text: tapping the text shows the
   * overlay, tapping the overlay swaps it for an inline editor, and tapping
   * anywhere else dismisses it.
   * @param {Element} host - the text's positioning parent, which the overlay
   *   is appended to.
   * @param {string} sel - selector for the text element inside `host`.
   * @param {Function} onCommit - called once with the raw edited value.
   * @param {Function} [pricedTask] - returns the active task the edit is
   *   charged to, which puts its price on the overlay and gates the editor.
   */
  function attachTextEdit(host, sel, onCommit, pricedTask) {
    var textEl = host.querySelector(sel);
    textEl.addEventListener("click", function (e) {
      e.stopPropagation();
      closeEditOverlays();
      var label = "edit?";
      if (pricedTask && pricedTask()) {
        label = "edit? (" + editCost(pricedTask()) + " grass)";
      }
      var overlay = el("button", "edit-overlay", label);
      overlay.addEventListener("click", function (ev) {
        ev.stopPropagation();
        closeEditOverlays();
        if (pricedTask) {
          var task = pricedTask();
          if (!task || !canAffordEdit(task)) return;
        }
        var live = host.querySelector(sel);
        if (!live) return;
        inlineEdit(live, live.textContent, onCommit);
      });
      host.appendChild(overlay);
    });
  }

  /**
   * Picks an active task block's glow. The stack runs against the page's
   * ramp - the soonest task is the deepest blue and the latest the palest
   * azure - and a lone task sits at the midpoint, so the page stays evenly
   * spaced however many tasks there are.
   * @param {number} i - the block's position in the sorted stack.
   * @param {number} n - how many blocks the stack holds.
   * @returns {string} an `hsl()` colour.
   */
  function taskGlow(i, n) {
    var hue = (TASK_HUE_SOONEST + TASK_HUE_LATEST) / 2;
    if (n > 1) {
      hue = TASK_HUE_SOONEST -
        (TASK_HUE_SOONEST - TASK_HUE_LATEST) * (i / (n - 1));
    }
    return "hsl(" + hue.toFixed(1) + ", 70%, 56%)";
  }

  /**
   * Wires the `edit time? (N grass)` overlay onto a task's tier rows, the same
   * shape as the `edit?` overlay on its text. Once the deadline has passed,
   * tapping it toasts instead of opening the editor, and so does a balance
   * short of the price.
   * @param {Element} wrap - the tier-row wrapper (the positioning parent).
   * @param {string} id - the task id.
   */
  function attachTimeEdit(wrap, id) {
    wrap.addEventListener("click", function (e) {
      e.stopPropagation();
      closeEditOverlays();
      var shown = findTask(id);
      if (!shown) return;
      var overlay = el("button", "edit-overlay",
        "edit time? (" + editCost(shown) + " grass)");
      overlay.addEventListener("click", function (ev) {
        ev.stopPropagation();
        closeEditOverlays();
        // this tap never reaches the page handler, so another task's open
        // editor has to be closed (and its draft committed) here
        if (timeEditId) {
          closeTimeEdit();
        }
        var task = findTask(id);
        if (!task) return;
        if (deadlinePassed(task, getNow())) {
          refuseTimeEdit();
          return;
        }
        if (!canAffordEdit(task)) return;
        openTimeEdit(task, getNow());
        render();
      });
      wrap.appendChild(overlay);
    });
  }

  /**
   * Builds the deadline/leniency editor that replaces a task's tier rows while
   * it's open. Every control writes to the unsaved draft, which only commits as
   * one edit once the editor closes, free if it moves the deadline earlier.
   * @param {string} id - the task id.
   * @param {Date} now - the moment the dropdown is built against.
   * @returns {Element} the editor rows.
   */
  function buildTaskTimeEditor(id, now) {
    var task = findTask(id);
    var draft = timeEditDraft;
    var wrap = el("div", "task-edit-rows");
    var row = el("div", "task-time-edit");
    row.appendChild(buildTimeSelects(draft.clock, function (v) {
      if (!v) return;
      draft.clock = v;
    }));
    row.appendChild(buildModeToggles(function () {
      return draft.mode;
    }, function (next) {
      // an active task always has a mode, so tapping the lit one does nothing
      if (!next) return;
      draft.mode = next;
      render();
    }));
    wrap.appendChild(row);

    var dateRow = el("div", "task-time-edit");
    dateRow.appendChild(buildDateInput(draft.date, now, function (v) {
      draft.date = v;
    }, taskDateCeiling(task, now)));
    wrap.appendChild(dateRow);
    return wrap;
  }

  /**
   * Builds one active task's block: cancel, text, the four tier rows, and the
   * two completion controls.
   * @param {string} id - the task id.
   * @param {number} i - the block's position in the sorted stack.
   * @param {number} n - how many blocks the stack holds.
   * @returns {Element} the task block.
   */
  function buildTaskBlock(id, i, n) {
    var task = findTask(id);
    var block = el("div", "task-block");
    block.style.setProperty("--glow", taskGlow(i, n));
    var top = el("div", "task-top");
    var cancelBtn = el("button", "btn", "cancel task");
    cancelBtn.addEventListener("click", function () {
      cancelTask(id);
    });
    top.appendChild(cancelBtn);
    block.appendChild(top);

    var textRow = el("div", "task-text-row");
    textRow.appendChild(el("span", "task-text", task.text));
    attachTextEdit(textRow, ".task-text", function (value) {
      editTaskText(id, value);
    }, function () {
      return findTask(id);
    });
    block.appendChild(textRow);

    var now = getNow();
    var further = isFurther(task.deadline, now);
    if (further) {
      block.classList.add("task-further");
    }
    var tiers = tierList(task);
    var live = liveTierIndex(tiers, now);
    if (timeEditId === id && !deadlinePassed(task, now)) {
      block.appendChild(buildTaskTimeEditor(id, now));
    } else {
      var tierWrap = el("div", "tier-rows");
      tiers.forEach(function (tier, i) {
        var cls = "tier tier-faint";
        if (i === live) {
          cls = "tier tier-live";
        }
        var line = el("div", cls);
        line.appendChild(document.createTextNode("by " + hhmm(tier.at)));
        if (further) {
          line.appendChild(document.createTextNode(
            " (" + DAY_ABBR[tier.at.getDay()] + ")"));
        } else if (live === -1) {
          line.appendChild(document.createTextNode(
            " (" + MONTH_ABBR[tier.at.getMonth()] + pad2(tier.at.getDate()) +
            ")"));
        }
        line.appendChild(document.createTextNode(" for " + tier.pts + " pts"));
        tierWrap.appendChild(line);
      });
      attachTimeEdit(tierWrap, id);
      block.appendChild(tierWrap);
    }

    var actions = el("div", "task-actions");
    var nowBtn = el("button", "btn", "complete now");
    nowBtn.addEventListener("click", function () {
      completeNow(id);
    });
    actions.appendChild(nowBtn);
    block.appendChild(actions);

    var before = el("div", "before-row");
    var beforeLabel = el("button", "before-label", "completed before:");
    beforeLabel.addEventListener("click", function () {
      openBackdate(id);
    });
    before.appendChild(beforeLabel);
    tiers.forEach(function (tier, i) {
      if (tier.at.getTime() >= now.getTime()) return;
      var b = el("button", "btn before-btn", hhmm(tier.at));
      b.addEventListener("click", function () {
        completeBefore(id, i);
      });
      before.appendChild(b);
    });
    block.appendChild(before);
    return block;
  }

  /**
   * Builds the ACTIVE TASKS section: a labelled card wrapping the task stack,
   * or the empty state with `[streak broke]`. The card is the only thing that
   * glows - the blocks inside keep their per-position border colour but have no
   * halo of their own.
   *
   * Sorting by deadline puts the further tasks at the end for free, so the
   * divider is simply the seam where the first of them starts. A stack that is
   * all further has no seam to draw, and neither does one with none.
   * @returns {Element} the section wrapper.
   */
  function buildTasks() {
    var now = getNow();
    var section = buildSection("ACTIVE TASKS", "tasksCard", "sec-tasks");
    var streak = buildStreakRow(now);
    if (streak) {
      section.wrap.insertBefore(streak, section.card);
    }
    var wrap = el("div", "tasks");
    section.card.appendChild(wrap);
    if (!state.activeTasks.length) {
      wrap.appendChild(el("div", "empty-tasks", "(no active tasks)"));
      var brk = el("button", "btn streak-btn", "streak broke");
      brk.addEventListener("click", streakBroke);
      wrap.appendChild(brk);
      return section.wrap;
    }
    var sorted = state.activeTasks.slice().sort(function (a, b) {
      return new Date(a.deadline).getTime() - new Date(b.deadline).getTime();
    });
    var drawn = false;
    sorted.forEach(function (task, i) {
      if (!drawn && isFurther(task.deadline, now)) {
        drawn = true;
        if (i > 0) {
          wrap.appendChild(el("div", "task-divider"));
        }
      }
      wrap.appendChild(buildTaskBlock(task.id, i, sorted.length));
    });
    return section.wrap;
  }

  /**
   * Builds a section label + card pair, for SET / ACTIVATE / LINK.
   * @param {string} label - the section label, rendered in caps.
   * @param {string} cardId - the card's element id.
   * @param {string} modifier - the section's own class, which is where its
   *   `--glow` colour is set.
   * @returns {{wrap: Element, card: Element}} the wrapper and its card.
   */
  function buildSection(label, cardId, modifier, extra) {
    var wrap = el("div", "fd-section " + modifier);
    var head = el("h2", "fd-label", label);
    if (extra) {
      head.appendChild(extra);
    }
    wrap.appendChild(head);
    var card = el("div", "card");
    card.id = cardId;
    wrap.appendChild(card);
    return { wrap: wrap, card: card };
  }

  /**
   * The clock times for a row of quick-time buttons: each offset in minutes
   * rounded up to the next 10-minute mark, then the smallest whole hour
   * strictly after the last.
   * @param {Date} now - the reference moment.
   * @param {number[]} offsets - minutes ahead, ascending.
   * @returns {string[]} clock times, "HH:MM", one more than `offsets`.
   */
  function timeButtonTimes(now, offsets) {
    var out = [];
    var last = null;
    offsets.forEach(function (m) {
      last = ceil10(addMinutes(now, m));
      out.push(hhmm(last));
    });
    var hour = new Date(last.getTime());
    hour.setMinutes(0, 0, 0);
    hour.setHours(hour.getHours() + 1);
    out.push(hhmm(hour));
    return out;
  }

  /**
   * Builds one half of an H : M pair: a "--" placeholder, then zero-padded
   * numbers from 0 up to `limit` in steps of `step`.
   * @param {string} cls - a second class, naming which half this is.
   * @param {number} limit - one past the highest value.
   * @param {number} step - the gap between options.
   * @param {string} value - the held value, or "".
   * @returns {Element} the select.
   */
  function buildTimeUnit(cls, limit, step, value) {
    var sel = el("select", "time-select " + cls);
    var ph = el("option", "", "--");
    ph.value = "";
    sel.appendChild(ph);
    var n;
    for (n = 0; n < limit; n += step) {
      var o = el("option", "", pad2(n));
      o.value = pad2(n);
      sel.appendChild(o);
    }
    sel.value = value;
    return sel;
  }

  /**
   * Builds an H : M pair covering the whole day, unrelated to `now`. Both
   * halves start at "--" when there is no time. Picking an hour fills the
   * minutes to "00" only when they are still blank, so minutes chosen first
   * are kept.
   *
   * `onChange` fires with "HH:MM" once an hour is set, or "" when the hour is
   * cleared. A minute on its own reports nothing, because a lone minute is not
   * a time and the callers turn every report into an undo entry.
   * @param {string} value - the held "HH:MM", or "".
   * @param {Function} onChange - called with the new value.
   * @returns {Element} the two selects and their separator, in a wrapper.
   */
  function buildTimeSelects(value, onChange) {
    var wrap = el("div", "time-pair");
    var parts = String(value || "").split(":");
    var hSel = buildTimeUnit("hour-select", 24, 1, parts[0] || "");
    var mSel = buildTimeUnit("min-select", 60, 10, parts[1] || "");
    /**
     * Reports the pair's combined value, or "" when no hour is set.
     */
    function report() {
      if (!hSel.value) {
        onChange("");
        return;
      }
      onChange(hSel.value + ":" + mSel.value);
    }
    hSel.addEventListener("change", function () {
      if (hSel.value && !mSel.value) {
        mSel.value = "00";
      }
      report();
    });
    mSel.addEventListener("change", function () {
      if (!hSel.value) return;
      report();
    });
    wrap.appendChild(hSel);
    wrap.appendChild(el("span", "time-colon", ":"));
    wrap.appendChild(mSel);
    return wrap;
  }

  /**
   * The same pair behind a "by" caption
   * @param {string} value - the held "HH:MM", or "".
   * @param {Function} onChange - called with the new value.
   * @returns {Element} the caption and the pair in their wrapper.
   */
  function buildByTime(value, onChange) {
    var wrap = el("div", "field-pair");
    wrap.appendChild(el("span", "field-label", "by"));
    wrap.appendChild(buildTimeSelects(value, onChange));
    return wrap;
  }

  /**
   * The clock time SET is working with: the draft's, or the next 10-minute mark
   * 20 minutes out. Both the dropdown and the submit read this.
   * @param {Date} now - the reference moment.
   * @returns {string} a clock time, "HH:MM".
   */
  function setChosenTime(now) {
    var held = state.setDraft.time;
    if (held) {
      return held;
    }
    return hhmm(ceil10(addMinutes(now, 20)));
  }

  /**
   * Builds an optional date control: an "on" caption, then a native date
   * picker bounded to today through one week out. The bounds only grey the
   * picker's own days out, so `dateInRange` re-checks at submit time.
   * @param {string} value - the currently held day key, or "".
   * @param {Date} now - the reference moment, for the bounds.
   * @param {Function} onChange - called with the new value.
   * @param {string} [maxDay] - a tighter ceiling than the week, if any.
   * @returns {Element} the caption and input in their wrapper.
   */
  function buildDateInput(value, now, onChange, maxDay) {
    var wrap = el("div", "field-pair");
    wrap.appendChild(el("span", "field-label", "on"));
    var input = el("input", "date-input");
    input.type = "date";
    var bounds = dateBounds(now);
    input.min = bounds.min;
    input.max = bounds.max;
    if (maxDay && maxDay < input.max) {
      input.max = maxDay;
    }
    input.value = value || "";
    input.addEventListener("change", function () {
      onChange(input.value);
    });
    wrap.appendChild(input);
    return wrap;
  }

  /**
   * Builds the DL/WL/HL/MT toggle row. Tapping the lit one deselects it back to
   * unset; unset is none being lit.
   * @param {Function} getMode - returns the currently selected mode, or null.
   * @param {Function} onPick - called with the new mode (or null).
   * @returns {Element} the toggle row.
   */
  function buildModeToggles(getMode, onPick) {
    var row = el("div", "mode-row");
    MODES.forEach(function (m) {
      var b = el("button", "mode-btn", m);
      if (getMode() === m) {
        b.classList.add("on");
      }
      b.addEventListener("click", function () {
        var next = m;
        if (getMode() === m) {
          next = null;
        }
        onPick(next);
      });
      row.appendChild(b);
    });
    return row;
  }

  /**
   * Builds the SET box.
   * @returns {Element} the SET section.
   */
  function buildSet() {
    var section = buildSection("SET", "setCard", "sec-set");
    var card = section.card;
    var now = getNow();

    var textRow = el("div", "set-text-row");
    var input = buildTextArea("set-text", state.setDraft.text);
    input.id = "setText";
    input.placeholder = "task text";
    input.addEventListener("blur", function () {
      writeSetDraft("text", input.value);
    });
    textRow.appendChild(input);
    card.appendChild(textRow);

    // a time button lights only while it agrees with the pair
    var chosen = setChosenTime(now);

    var btnRow = el("div", "time-btns");
    btnRow.appendChild(el("span", "time-btns-label", "by"));
    timeButtonTimes(now, SET_TIME_OFFSETS).forEach(function (t) {
      var b = el("button", "time-btn", t);
      if (t === chosen) {
        b.classList.add("on");
      }
      b.addEventListener("click", function () {
        writeSetDraft("time", t);
        render();
      });
      btnRow.appendChild(b);
    });
    card.appendChild(btnRow);

    var selRow = el("div", "set-select-row");
    selRow.appendChild(el("span", "set-select-label", "or select"));
    selRow.appendChild(buildTimeSelects(chosen, function (v) {
      if (!v) return;
      writeSetDraft("time", v);
      render();
    }));
    card.appendChild(selRow);

    // an independent control, not a modifier on the two above it: with no date
    // the time resolves to its next occurrence within 24h exactly as it always
    // has, and with one the two simply pair.
    card.appendChild(buildDateInput(state.setDraft.date, now, function (v) {
      writeSetDraft("date", v);
      render();
    }));

    card.appendChild(buildModeToggles(function () {
      return state.setDraft.mode;
    }, function (next) {
      writeSetDraft("mode", next);
      render();
    }));

    var submitRow = el("div", "set-submit-row");
    var clearBtn = el("button", "btn", "clear draft");
    clearBtn.addEventListener("click", clearSetDraft);
    submitRow.appendChild(clearBtn);
    var setBtn = el("button", "btn", "set task");
    setBtn.addEventListener("click", submitSet);
    submitRow.appendChild(setBtn);
    card.appendChild(submitRow);
    return section.wrap;
  }

  /**
   * Builds a row's hamburger button and its dropdown menu. The menu is built
   * lazily on tap and torn down by `closeAllMenus`. `Activate` and `Prefill
   * SET` duplicate the two swipes so the app is testable on desktop. `Prefill
   * SET` is `others` only.
   * @param {string} kind - "dailies" or "others".
   * @param {string} id - the row id.
   * @param {Element} row - the row, for the inline text editor.
   * @returns {Element} the `.menu-anchor` wrapper.
   */
  function buildRowMenu(kind, id, row) {
    var wrap = el("div", "menu-anchor");
    var btn = el("button", "mini", "☰");
    btn.setAttribute("aria-label", "More options");
    btn.addEventListener("click", function (e) {
      e.stopPropagation();
      if (menuOpenBtn === btn) {
        closeAllMenus();
        return;
      }
      closeAllMenus();
      menuOpenBtn = btn;
      var menu = el("div", "item-menu");

      if (kind === "others") {
        var rec = el("button", "", "Mark non-recurring");
        if (findRow("others", id).nonRecurring) {
          rec.textContent = "Mark recurring";
        }
        rec.addEventListener("click", function () {
          closeAllMenus();
          toggleRecurring(id);
        });
        menu.appendChild(rec);

        var clr = el("button", "", "Clear datetime");
        clr.addEventListener("click", function () {
          closeAllMenus();
          clearRowDatetime(id);
        });
        menu.appendChild(clr);

        [["Shift up", -1], ["Shift down", 1]].forEach(function (spec) {
          var s = el("button", "", spec[0]);
          s.addEventListener("click", function () {
            closeAllMenus();
            moveRow(id, spec[1]);
          });
          menu.appendChild(s);
        });
      }

      var act = el("button", "", "Activate");
      act.addEventListener("click", function () {
        closeAllMenus();
        activateRow(kind, id);
      });
      menu.appendChild(act);

      if (kind === "others") {
        var pre = el("button", "", "Prefill SET");
        pre.addEventListener("click", function () {
          closeAllMenus();
          prefillFromRow(kind, id);
        });
        menu.appendChild(pre);
      }

      var edit = el("button", "", "Edit");
      edit.addEventListener("click", function () {
        closeAllMenus();
        var textEl = row.querySelector(".tpl-text");
        if (!textEl) return;
        inlineEdit(textEl, textEl.textContent, function (value) {
          var v = value.trim();
          if (v === "") {
            render();
            return;
          }
          editRow(kind, id, "text", v);
        });
      });
      menu.appendChild(edit);

      var del = el("button", "danger", "Delete");
      del.addEventListener("click", function () {
        closeAllMenus();
        deleteRow(kind, id);
      });
      menu.appendChild(del);

      var rect = btn.getBoundingClientRect();
      menu.style.top = (rect.bottom + 4) + "px";
      menu.style.right = (window.innerWidth - rect.right) + "px";
      document.body.appendChild(menu);
    });
    wrap.appendChild(btn);
    return wrap;
  }

  /**
   * Builds the chevrons that throw an `others` row to one end of the list.
   * Greyed only on the row already at that end.
   * @param {string} id - the row id.
   * @returns {Element} the chevron pair in their wrapper.
   */
  function buildRowChevrons(id) {
    var wrap = el("div", "row-chevs");
    var specs = [
      ["▲", "top", "Move to top of queue"],
      ["▼", "bottom", "Move to bottom"]
    ];
    specs.forEach(function (spec) {
      var b = el("button", "mini", spec[0]);
      b.setAttribute("aria-label", spec[2]);
      b.disabled = rowAtEnd(id, spec[1]);
      b.addEventListener("click", function () {
        moveRowToEnd(id, spec[1]);
      });
      wrap.appendChild(b);
    });
    return wrap;
  }

  /**
   * Builds one ACTIVATE row: its text, then the control row of time dropdown,
   * optional date picker, mode toggles, sort chevrons and hamburger. Swipe left
   * activates it outright, swipe right prefills SET. An `others` row on
   * cooldown dims and carries its remaining time inline, but stays fully
   * editable - only activation is blocked.
   * @param {string} kind - "dailies" or "others".
   * @param {string} id - the row id.
   * @returns {Element} the row.
   */
  function buildRow(kind, id, below) {
    var r = findRow(kind, id);
    var now = getNow();
    var row = el("div", "tpl-row");
    if (kind === "others") {
      if (rowIsOut(id)) {
        row.classList.add("row-isout");
      } else if (below) {
        row.classList.add("row-belowline");
      } else {
        row.classList.add("row-queued");
      }
    }
    var textRow = el("div", "tpl-text-row");
    textRow.appendChild(el("div", "tpl-text", r.text));
    attachTextEdit(textRow, ".tpl-text", function (value) {
      var v = value.trim();
      if (v === "") {
        render();
        return;
      }
      editRow(kind, id, "text", v);
    });
    row.appendChild(textRow);
    var left = cooldownLeft(r, now);
    if (left > 0) {
      row.classList.add("row-oncooldown");
      row.appendChild(el("div", "row-oncooldown-note",
        "on cooldown - " + formatLeft(left) + " left"));
    }
    var controls = el("div", "tpl-controls");
    var shownTime = r.time || "";
    if (heldTimes[id]) {
      shownTime = heldTimes[id];
    }
    controls.appendChild(buildByTime(shownTime, function (v) {
      delete heldTimes[id];
      editRow(kind, id, "time", v);
      render();
    }));
    // only `others` splits; dailies doesn't split line
    if (kind === "others") {
      controls.appendChild(buildDateInput(r.date || "", now, function (v) {
        editRow(kind, id, "date", v);
      }));
      if (r.nonRecurring) {
        controls.appendChild(el("span", "row-nonrec", "⊫"));
      }
      row.appendChild(controls);
      if (r.lastDone) {
        var done = new Date(r.lastDone);
        if (!isNaN(done.getTime())) {
          row.appendChild(el("div", "row-lastdone-note",
            "last done: " + formatDateTime(done) + " · " +
            formatAgo(now.getTime() - done.getTime())));
        }
      }
      controls = el("div", "tpl-controls");
    }
    controls.appendChild(buildModeToggles(function () {
      var live = findRow(kind, id);
      if (!live) return null;
      return live.mode;
    }, function (next) {
      editRow(kind, id, "mode", next);
    }));
    // a row that is out is sorted by its task's deadline, not by hand
    if (kind === "others" && !rowIsOut(id)) {
      controls.appendChild(buildRowChevrons(id));
    }
    controls.appendChild(buildRowMenu(kind, id, row));
    row.appendChild(controls);
    if (kind === "dailies") {
      row.appendChild(buildQuickTimes(id, now));
    }
    swipeCore(row, function (dir) {
      if (dir === "left") {
        activateRow(kind, id);
      } else if (kind === "others") {
        prefillFromRow(kind, id);
      }
    });
    return row;
  }

  /**
   * Builds a daily row's quick-time buttons. Tapping one holds that time for
   * the row's next activation without saving it to the row; tapping the lit one
   * again lets it go.
   * @param {string} id - the row id.
   * @param {Date} now - the reference moment.
   * @returns {Element} the button line.
   */
  function buildQuickTimes(id, now) {
    var btnRow = el("div", "time-btns");
    timeButtonTimes(now, DAILY_TIME_OFFSETS).forEach(function (t) {
      var b = el("button", "time-btn", t);
      if (t === heldTimes[id]) {
        b.classList.add("on");
      }
      b.addEventListener("click", function () {
        if (heldTimes[id] === t) {
          delete heldTimes[id];
        } else {
          heldTimes[id] = t;
        }
        render();
      });
      btnRow.appendChild(b);
    });
    return btnRow;
  }

  /**
   * Builds a section's pinned adder, mirroring that section's row shape.
   * @param {string} kind - "dailies" or "others".
   * @returns {Element} the adder.
   */
  function buildAdder(kind) {
    var draft = adderDrafts[kind];
    var now = getNow();
    var wrap = el("div", "tpl-adder");
    var input = buildTextArea("tpl-adder-text", draft.text);
    input.placeholder = "Add other...";
    if (kind === "dailies") {
      input.placeholder = "Add daily...";
    }
    var controls = el("div", "tpl-controls");
    var sel = buildByTime(draft.time, function (v) {
      draft.time = v;
      refresh();
    });
    var modes = el("div", "mode-row");
    var addBtn = el("button", "btn", "add");
    /**
     * Greys `[add]` unless the adder holds what its section demands: text
     * alone for `others`, text and a time together for dailies.
     */
    function refresh() {
      var ok = draft.text.trim() !== "";
      if (kind === "dailies" && draft.time === "") {
        ok = false;
      }
      addBtn.disabled = !ok;
    }
    MODES.forEach(function (m) {
      var b = el("button", "mode-btn", m);
      if (draft.mode === m) {
        b.classList.add("on");
      }
      b.addEventListener("click", function () {
        var next = m;
        if (draft.mode === m) {
          next = null;
        }
        draft.mode = next;
        modes.querySelectorAll(".mode-btn").forEach(function (x) {
          x.classList.toggle("on", x.textContent === draft.mode);
        });
      });
      modes.appendChild(b);
    });
    input.addEventListener("input", function () {
      draft.text = input.value;
      refresh();
    });
    addBtn.addEventListener("click", function () {
      addRow(kind);
    });
    refresh();
    controls.appendChild(sel);
    if (kind === "others") {
      controls.appendChild(buildDateInput(draft.date, now, function (v) {
        draft.date = v;
      }));
    }
    controls.appendChild(modes);
    controls.appendChild(addBtn);
    wrap.appendChild(input);
    wrap.appendChild(controls);
    return wrap;
  }

  /**
   * Builds the ACTIVATE (dailies) box: disposable presets, ordered purely by
   * clock time, plus the pinned adder.
   * @returns {Element} the section.
   */
  function buildDailies() {
    var section = buildSection("ACTIVATE (dailies)", "dailiesCard",
      "sec-dailies");
    var list = el("div", "tpl-list");
    sortedDailies().forEach(function (r) {
      list.appendChild(buildRow("dailies", r.id));
    });
    section.card.appendChild(list);
    section.card.appendChild(buildAdder("dailies"));
    return section.wrap;
  }

  /**
   * Builds the ACTIVATE (others) box: persistent records, rows currently out as
   * tasks first, the rest in manual order, plus the pinned adder.
   * @returns {Element} the section.
   */
  function buildOthers() {
    var section = buildSection("ACTIVATE (others)", "othersCard",
      "sec-others");
    var list = el("div", "tpl-list");
    var below = false;
    sortedOthers().forEach(function (r) {
      if (isLine(r)) {
        below = true;
        list.appendChild(el("div", "queue-line"));
        return;
      }
      list.appendChild(buildRow("others", r.id, below));
    });
    section.card.appendChild(list);
    section.card.appendChild(buildAdder("others"));
    return section.wrap;
  }

  // --------------------------------- render ----------------------------------
  var appEl = document.getElementById("app");

  /**
   * Rebuilds the entire #app DOM tree from the current in-memory state, in
   * page order: scores, active tasks, ACTIVATE (dailies), ACTIVATE (others),
   * SET, ledger.
   */
  function render() {
    confirmStreakBreak();
    closeAllMenus();
    document.querySelectorAll(".hs-scrim, .hs-panel").forEach(function (n) {
      n.remove();
    });
    appEl.innerHTML = "";
    appEl.appendChild(buildScores());
    appEl.appendChild(buildTasks());
    appEl.appendChild(buildDailies());
    appEl.appendChild(buildOthers());
    appEl.appendChild(buildSet());
    appEl.appendChild(buildLedger());
    var list = appEl.querySelector(".ledger-list");
    if (list) {
      list.scrollTop = list.scrollHeight;
    }
    if (scoresOpen) {
      openScoresPanel();
    }
    // scrollHeight only reads true once the element is in the document, so
    // every textarea is sized after the tree is built rather than on creation
    appEl.querySelectorAll("textarea").forEach(autoGrow);
    var st = appEl.querySelector(".streak-text");
    if (st) {
      var sr = st.closest(".streak-row");
      var sb = null;
      if (sr) {
        sb = sr.querySelector(".streak-bar");
      }
      if (sb) {
        var barR = sb.getBoundingClientRect().right;
        var stR = st.getBoundingClientRect();
        var covered = Math.max(0, barR - stR.left);
        var uncov = Math.max(0, stR.width - covered);
        st.style.setProperty("--streak-clip-r", uncov.toFixed(1) + "px");
      }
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
   * Builds one drawer day: its title, then a line per task, or "- none".
   * @param {string} title - the day's title.
   * @param {Array} tasks - the day's tasks, sorted by deadline.
   * @param {Date} now - the reference moment.
   * @param {boolean} isToday - true to colour the title as today's.
   * @returns {Element} the day.
   */
  function buildDrawerDay(title, tasks, now, isToday) {
    var day = el("div", "drw-day");
    var head = el("div", "drw-day-title", title);
    if (isToday) {
      head.classList.add("today");
    }
    if (!tasks.length) {
      head.appendChild(el("span", "drw-none", " - none"));
    }
    day.appendChild(head);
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
      var day = buildDrawerDay(drawerDayTitle(off, d), mine, now, off === 0);
      if (off === -1) {
        if (mine.length) {
          yesterday = day;
        }
      } else {
        week.push(day);
      }
    }
    drwList.innerHTML = "";
    drwList.style.gridTemplateColumns = "repeat(" + DRAWER_COLUMNS + ", 1fr)";
    var first = 0;
    if (yesterday) {
      yesterday.classList.add("full", "top");
      yesterday.style.gridRow = "1";
      drwList.appendChild(yesterday);
      first = 1;
    }
    var rows = Math.ceil(week.length / DRAWER_COLUMNS);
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
   * Ends a drag: a tap on the open tab's x closes the drawer, and a drag that
   * moved it at least DRAWER_SNAP of its width flips it open or shut.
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
    if (Math.abs(x - drag.fromX) >= drag.w * DRAWER_SNAP) {
      setDrawerOpen(!drwOpen);
      return;
    }
    setDrawerOpen(drwOpen);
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
    drwEl.addEventListener("pointerdown", startDrawerDrag);
    drwEl.addEventListener("pointermove", moveDrawerDrag);
    drwEl.addEventListener("pointerup", endDrawerDrag);
    drwEl.addEventListener("pointercancel", function () {
      drwDrag = null;
      setDrawerOpen(drwOpen);
    });
  }

  // -------------------------------- idle grass -------------------------------
  // The button at the top of the drawer. It plays by the Hex 2^ fake ad's
  // rules: hiding the page, losing focus or leaving starts it over, and only a
  // refresh keeps it going. The grass goes straight into GRASS_KEY, outside
  // `state`, so undo never takes it back.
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
   * Starts the countdown over from now.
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
   * Pays the +1, pops the new total the way Hex 2^ does, and starts the next
   * countdown straight away.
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
  /**
   * Shows a transient toast message, replacing and resetting the timer on any
   * prior toast still showing.
   * @param {string} msg - the message to display.
   */
  var toastEl = document.getElementById("toast");
  var toastTimer = null;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.remove("show");
    }, TOAST_MS);
  }

  // ----------------------------------- boot ----------------------------------
  var undoBtn = document.getElementById("undoBtn");
  var redoBtn = document.getElementById("redoBtn");

  /**
   * Greys out whichever of the two pill buttons has nothing left to do.
   */
  function refreshUndoRedoButtons() {
    if (!undoBtn) return;
    undoBtn.disabled = undoPointer <= undoOldest;
    redoBtn.disabled = undoPointer >= undoNewest;
  }

  /**
   * Wraps a pill handler in the shared 500ms cooldown: a tap on either button
   * greys both out and swallows further taps, since rapid alternating taps are
   * the same footgun as rapid same-button taps.
   * @param {Function} fn - the handler to wrap.
   * @returns {Function} the wrapped handler.
   */
  function withCooldown(fn) {
    return function () {
      if (undoBtn.classList.contains("cooldown")) return;
      fn();
      undoBtn.classList.add("cooldown");
      redoBtn.classList.add("cooldown");
      setTimeout(function () {
        undoBtn.classList.remove("cooldown");
        redoBtn.classList.remove("cooldown");
      }, PILL_COOLDOWN_MS);
    };
  }

  undoBtn.addEventListener("click", withCooldown(undo));
  redoBtn.addEventListener("click", withCooldown(redo));

  document.addEventListener("click", function (e) {
    if (!e.target.closest(".menu-anchor")) {
      closeAllMenus();
    }
    if (!e.target.closest(".task-text-row")
      && !e.target.closest(".tpl-text-row")
      && !e.target.closest(".tier-rows")) {
      closeEditOverlays();
    }
    if (timeEditId && !e.target.closest(".task-time-edit")) {
      closeTimeEdit();
    }
  });

  document.addEventListener("visibilitychange", function () {
    flushDrafts();
    if (document.hidden) {
      return;
    }
    confirmStreakBreak();
    render();
    refreshUndoRedoButtons();
  });

  loadUndoRing();
  confirmStreakBreak();
  render();
  refreshUndoRedoButtons();
  initIdleGrass();
  initDrawer();
})();
