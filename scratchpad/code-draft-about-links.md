# Code draft: About links + Falsedge naming + About text

Last updated: 2026-12-08 19:33

Falsedge's bottom button goes to About instead of Aulists; About links back to Falsedge; the tab title and the installed app name say Falsedge; the About placeholder gets real text. The Hex 2^ lockout's `Go to Aulists` stays until the text box replaces it (A1).

---

### Block 1: Replace [index.html line 52](../index.html#L52)

```html
<div class="page-nav-bottom">
  <a class="btn" href="aulists.html">&darr; Go to Aulists &darr;</a>
</div>
```

With:

```html
<div class="page-nav-bottom">
  <a class="btn" href="about.html">&darr; Go to About &darr;</a>
</div>
```

---

### Block 2: Replace [about.html line 6](../about.html#L6)

```html
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
<title>About · Aulists</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
```

With:

```html
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
<title>About · Falsedge</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
```

---

### Block 3: Replace [about.html line 19](../about.html#L19)

```html
<header>
  <a class="back-link" href="aulists.html">&larr; back to lists</a>
</header>
```

With:

```html
<header>
  <a class="back-link" href="index.html">&larr; back to Falsedge</a>
</header>
```

---

### Block 4: Replace [about.html line 24](../about.html#L24)

```html
<div class="card about-card">
  <h2>About</h2>
  <p>(placeholder text)</p>
</div>
```

With:

```html
<div class="card about-card">
  <h2>About</h2>
  <p><strong>Consequences.</strong> The ADHD brain needs deadlines with real consequences, or it can't function. A messy room has no deadline, so it just keeps getting messier. The trash cans pile up. Appointments can always be booked later.</p>
  <p>Falsedge is that False Edge: a deadline you set yourself, made real. Every task has a window, with a built-in leniency scale for procrastination. You don't have to do the task. But miss the window and the points are gone, and you can't set it again until the cooldown ends.</p>
  <p>And of course there's a streak. Keep setting and finishing tasks and it grows. Let it lapse and it breaks, and you can't set anything for 36 hours. You can still do whatever you need to do. You just won't get points for it. That's the consequence.</p>
  <p>So get to it.</p>
  <p><strong>The Hex 2^ game is bait.</strong> If you never open the app, you can pretend your tasks don't exist, right? So come play Hex 2^ instead. You totally don't have to look at your tasks. They're just right there, one tap away. Here's an ad. Think about what you're doing. There we go. Back to your tasks.</p>
  <p><strong>What are points for?</strong> Up to you. I use them as a budget: I'm saving up for a new phone, and when I treat myself, I've earned it.</p>
  <hr>
  <p>A mobile-first web app. It runs only on the local device for now; cross-device sync is planned.</p>
  <p>Built with Claude Code. As of v2.20.5, all updates are made with code drafts first: a markdown file with every block of code that will be changed in a before and after, so I can easily review everything that it does and adjust changes myself before allowing Claude to apply the draft.</p>
</div>
```

---

### Block 4b: Replace [style-about.css line 16](../style-about.css#L16)

Styles the `<hr>` above as one thin faint line (the browser default is a chunky grey double line).

```css
.about-card p {
  color: var(--muted); font-size: 14px; line-height: 1.6;
}

.changelog-entry {
```

With:

```css
.about-card p {
  color: var(--muted); font-size: 14px; line-height: 1.6;
}
.about-card hr {
  border: none;
  border-top: 1px solid var(--line-soft);
  margin: 16px 0;
}

.changelog-entry {
```

---

### Block 5: Replace [manifest.json lines 2-3](../manifest.json#L2-L3)

```json
{
  "name": "Aulists",
  "short_name": "Aulists",
  "start_url": "./index.html",
```

With:

```json
{
  "name": "Falsedge",
  "short_name": "Falsedge",
  "start_url": "./index.html",
```

---

### Block 6: changelog

increment: +0.0.1 (v2.31 → v2.31.1)

- The About page finally says what Falsedge is for.
- Falsedge's bottom button goes to the About page now instead of Aulists, and About links back to Falsedge.
- The app is called Falsedge when installed, instead of Aulists.
