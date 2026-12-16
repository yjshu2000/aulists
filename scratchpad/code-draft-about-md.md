# Code draft: about.md catch-up

Last updated: 2026-12-15 21:45

about.md had no mention of the one-week deadline limit, still described the pre-v2.30 streak, and was missing "streak broke?", cancel cooldowns, idle grass and the Hex 2^ lockout (jackplock dial, choice text box). Every fact below was checked against the code: `dateBounds`/`dateInRange`, `deadlineClear`, `isFurther`/`earlyBonus`, the streak functions and constants, `cancelCooldownMs`, and `hex2-core.js`'s `BREAK_MS`, `FAKE_AD_MIN_S`/`FAKE_AD_MAX_S`, `payGrass` and `GRASS_PER_TILE`.

---

### Block 1: Replace [about.md line 16](../about.md#L16)

> - `index.html` → **Falsedge** — the homepage. Points, deadlines, streaks, ledger.

With:

> - `index.html` → **Falsedge** — the homepage. Points, deadlines, streaks, ledger, idle grass.

---

### Block 2: Replace [about.md line 30](../about.md#L30)

> - `grass.html` → **Grass Shop** — spends the "grass" currency earned in Hex 2^ on pts and bypassers. Its script is inline in the page.

With:

> - `grass.html` → **Grass Shop** — spends the "grass" currency (earned in Hex 2^ and from Falsedge's idle grass) on pts and bypassers. Its script is inline in the page.

---

### Block 3: Replace [about.md lines 34-41](../about.md#L34-L41)

> ## Falsedge, in brief
>
> - A task is set with a deadline and a leniency tier: **DL** (double leniency, twice WL's tolerance), **WL** (whole leniency), **HL** (half leniency, tighter tolerance), **MT** (micro task — a newer, simpler class: flat 2 pts on time / 1 pt if up to an hour late, no ladder).
> - Completing on time or within a leniency tier pays a scaled point award that decays the later it's finished; completing very late (but within 24h of deadline) pays a flat 0.1 consolation; cancelling pays nothing.
> - A **streak** is a window that setting tasks extends: +6h while under 24h left, +2h once 24h or over, capped at 36h. Each set pays a small bonus that grows with each day of streak. When the window runs out the streak breaks: the score is banked and zeroed, and task setting locks for 36h. No streak means nothing can break.
> - Editing an active task costs grass: 1, then 2, then 3… per task. Text is one edit; time, date and mode in one editor session are one edit. Undo refunds it.
> - A **bypasser** (bought in Grass Shop) lets one task through a lockdown or an `others` row's cancel cooldown — one bypasser per activation even if both apply. It's spent only once the task actually sets; undoing that set refunds it. A bypassed set during lockdown still starts a streak as normal.
> - A **ledger** records completed/spent point history and can be exported as text.

With:

> ## Falsedge, in brief
>
> - The page, top to bottom: **ACTIVE TASKS**, **ACTIVATE (dailies)** and **ACTIVATE (others)** (saved rows that each turn into a task), then **SET** (a one-off task).
> - A task is set with a deadline and a leniency tier: **DL** (double leniency, twice WL's tolerance), **WL** (whole leniency), **HL** (half leniency, tighter tolerance), **MT** (micro task — a newer, simpler class: flat 2 pts on time / 1 pt if up to an hour late, no ladder).
> - **Deadlines can only be set from today to one week out** (`dateBounds`, re-checked at submit by `dateInRange`), so no active task is ever more than 7 days away. Two active tasks can't share the exact same deadline ("overlaps").
> - Completing on time or within a leniency tier pays a scaled point award that decays the later it's finished; a task more than 24h out ("further") also pays +2 per whole 24h left if finished early. Completing very late (but within 24h of deadline) pays a flat 0.1 consolation; cancelling pays nothing.
> - Cancelling a task puts the row it came from on a **cooldown**: dailies 18h, others 36h if the activation had a date and 24h if not.
> - A **streak** is a window: each set adds +4h, each completion within 24h of its deadline adds +2h, capped at 48h left. Only a set can start one. The bonus is +0.1 pts per calendar day of streak, up to +1.0 on day 10, split between the set and the completion.
> - When the window runs out with tasks still active, it shows **streak broke?** and blocks setting (bypassers included) until it's settled: completing a task in time (backdating counts) rescues it, and tapping **yea** twice confirms the break. A break banks the score and locks task setting for 36h. No streak means nothing can break.
> - Editing an active task costs grass: 1, then 2, then 3… per task. Text is one edit; time, date and mode in one editor session are one edit. Undo refunds it.
> - A **bypasser** (bought in Grass Shop) lets one task through a lockdown or an `others` row's cancel cooldown — one bypasser per activation even if both apply. It's spent only once the task actually sets; undoing that set refunds it. A bypassed set during lockdown still starts a streak as normal.
> - **Idle grass**: a button under Go to Hex 2^ pays +1 grass every 2 minutes. Leaving or hiding the page starts it over; a refresh doesn't.
> - A **ledger** records completed/spent point history and can be exported as text.

---

### Block 4: Replace [about.md lines 43-47](../about.md#L43-L47)

> ## Hex 2^
>
> - 2048 variant on a hex grid, reached from Falsedge as a deliberate "break": locked behind a fake-ad countdown that gates how long you can stay.
> - Sitting through that countdown earns **grass** (the secondary currency spent in Grass Shop and on Falsedge task edits), and so does every 2048 tile made: +2 each, once per tile.
> - Four modes, each with its own save slot and its own place on a shared high-score table.

With:

> ## Hex 2^
>
> - 2048 variant on a hex grid, reached from Falsedge as a deliberate "break": 30s of play, then a **lockout** with a fake-ad countdown (30–120s, random), a 1–12 dial (the **jackplock**), and an optional **choice list** text box.
> - Closing the fake ad earns **grass** (the secondary currency spent in Grass Shop and on Falsedge task edits): +1, or +2 if the jackplock landed on 12. Every 2048 tile made also pays +2, once per tile.
> - Four modes, each with its own save slot and its own place on a shared high-score table.

---

### Block 5: changelog

None: about.md is git-ignored, so this never ships or gets a version.

---
