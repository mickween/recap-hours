# Recap Hours Planner — spec

A one-page phone app for a solo truck driver running recaps. It turns the last 7 days of on-duty hours into one number, today's target, plus the pay and free time that go with it.

- **The build:** `index.html` in this folder, a single file that implements this whole spec, with `manifest.webmanifest`, `sw.js` and `icons/` beside it for installing and offline use (section 9).
- **Tests:** `core.test.js` checks the math in section 5, the storage rules in section 8 and the hosting files in section 9 (`node core.test.js index.html`).

## 1. Goal

Answer four questions at a glance, with no arithmetic by the driver:

1. How long should I work today so my 70 lasts?
2. What does that pay, and how much free time does it leave?
3. What does the next week look like?
4. If I ran full days instead, when would I run out and need a 34-hour reset?

## 2. User and constraints

- One user, on an iPhone, parked. No accounts, no login, no server.
- The ELD is the legal record. This app plans; it never claims to be a log.
- Inputs must be copyable from the ELD recap screen with wheels and taps, never a keyboard for hours.
- Hosting must cost nothing (GitHub Pages), so all data lives on the phone.

## 3. Rules the app models

| Rule | How it is modelled |
|---|---|
| 70 hours on duty in 8 days | Any 8 consecutive calendar days sum to 70 or less |
| Recap | Hours worked 8 days ago return at midnight |
| Recap pace | 70 ÷ 8 = 8.75 h a day, the most that can be held forever |
| 34-hour reset | A confirmed day with 0 hours wipes everything before it (setting, default on) |
| 11-hour driving limit | Driving per day is capped at 11 h |

Known simplifications, to keep or revisit:

- Days are calendar days ending at local midnight. The ELD counts to the minute.
- A zero-hour day is treated as a full 34-hour reset. That is usually true, not always.
- The 14-hour window and the 30-minute break are not modelled.
- Hours are entered in 15-minute steps.

## 4. Inputs

| Input | When | Control |
|---|---|---|
| On-duty hours for each of the last 7 days | First run, from the ELD recap screen | Two native selects per row: hours 0–16, minutes 00/15/30/45 |
| Yesterday's on-duty hours | Each morning | One card, pre-filled with yesterday's target; **Save** or **Day off** |
| Settings | Rarely | Bottom sheet |

Settings and defaults:

| Setting | Default |
|---|---|
| Pay per mile | $0.42 |
| Pay per on-duty hour when not driving | $15 |
| Miles per driving hour | 50 |
| Non-driving work per day | 1 h |
| Sleep | 8 h |
| Meals and personal | 2 h |
| A day off counts as a 34-hour reset | on |

First run: the last 7 days are filled with random example hours (6–11 h, 15-minute steps), flagged as examples and shown in gray, so every number on the page works immediately. A day turns blue once the driver sets it. **Keep the examples** accepts them all.

## 5. Calculations

### 5.1 The past week `W`

`W[0..6]` is on-duty hours for today−7 … today−1 (index 0 is the oldest).

1. A day on or after `startDate` with no entry is *unconfirmed*. Its value is the target that would have been computed for that day, rounded to 15 minutes. Oldest unconfirmed day is resolved first.
2. Reset rule: if the setting is on, find the most recent confirmed day with exactly 0 hours. Every day before it counts as 0.

### 5.2 The plan

Plan `p[0..7]` is on-duty hours for today and the next 7 days.

- Constraint for each `n` in 0..7: `p[0] + … + p[n] ≤ 70 − (W[n] + … + W[6])`
- Ceiling for every day: 8.75

Solve for the most even plan (max-min fair, "water-filling"):

```
all days unfixed
repeat until every day is fixed:
    level = min over constraints that still contain an unfixed day of
            (bound − sum of fixed days in it) ÷ (unfixed days in it)
    level = clamp(level, 0, 8.75)
    fix at `level` every unfixed day in a constraint that hits that minimum
    (and every unfixed day if the ceiling was the limit)
```

`p[0]` is **today's target**.

### 5.3 Day economics

```
driving = min(11, max(0, p − nonDrivingWork))
other   = p − driving
miles   = driving × milesPerDrivingHour
pay     = miles × payPerMile + other × payPerOnDutyHour
free    = max(0, 24 − p − sleep − personal)
```

### 5.4 Derived values

- **Left on the 70** = `70 − sum(W)`. It should match the ELD once the 7 days are real.
- **Back at midnight** = `W[0]`. If it is 0, show the first weekday on which hours start returning.
- **Why line** under the target: for each `n`, `avg = bound[n] ÷ (n+1)`; take the smallest.
  - target ≥ 8.75: "Recap pace: 70 hours over 8 days"
  - smallest is `n = 0`: "All you have left until midnight"
  - otherwise: "`bound[n]` to cover the next `n+1` days"
  - target 0: "Out of hours today"
- **Short day**: a day more than 30 minutes under 8.75. Shown in orange.
- **Week**: sum of pay, hours and miles for `p[0..6]`.

### 5.5 Full-days projection

`full = min(14, 11 + nonDrivingWork)`. Walk forward from today working `full` each day. The first day whose available hours are below `full` is the day the driver runs short; show that weekday, the hours left on it, and that a 34-hour reset follows.

### 5.6 Test cases

With defaults. `W` is oldest to newest.

| Case | `W` | Expected plan `p[0..7]` |
|---|---|---|
| Fresh 70 | 0 ×7 | 8.75 ×8 |
| Steady recaps | 8.75 ×7 | 8.75 ×8 |
| Heavy week | 10,10,10,10,10,10,8 | 2, then 8.75 ×7 |
| Uneven | 0,14,14,14,14,5.25,0 | 4.375, 4.375, then 8.75 ×6 |
| 3 days after a reset | 0,0,0,0,11,11,11 | 7.4 ×5, then 8.75 ×3 |
| Hard week | 0,0,12,12,12,12,12 | 3.333 ×3, then 8.75 ×5 |

Every plan must keep every 8-day window at 70 or less. A day at 8.75 h is 7.75 h driving, 387.5 miles, $177.75 and 5.25 h free; seven of them pay $1,244.25.

## 6. Screen

One column, 460 px max, in this order:

1. **Header**: date in small caps, "Today", settings button.
2. **Question card**, only when needed. One at a time:
   - Home Screen hint: shown first, once, on an iPhone, when the app is open in a Safari tab. It comes first because hours set in a Safari tab do not move to the Home Screen app. **Got it** dismisses it.
   - "These are example hours" while any example day remains: **Set my hours** scrolls to the list, **Keep the examples** accepts them.
   - "Yesterday" (or the weekday) for the oldest unconfirmed day: two wheels, **Save**, **Day off**.
   - Backup reminder: shown after 14 days without a backup. **Back up now** opens Settings, **Later** waits 14 more days.
3. **Today's target**: the big number and the why line as a pill.
4. **Three tiles**: Free time, Pay, Driving.
5. **70-hour clock**: bar of used hours plus today's target, hours left, what comes back at midnight.
6. **Next 7 days**: seven bars with hours above and weekday letter below, week pay, total hours and miles.
7. **If you ran full days**: the day the driver would run short.
8. **Last 7 days**: oldest at the top, yesterday at the bottom, each row "Wed, Nov 25" with two wheels. Changes save at once.
9. **Footer**: save status, "For planning only. Your ELD is the legal record."

Settings is a bottom sheet with four groups: Pay, Your day, 70-hour clock (the day-off switch and "I just finished a 34-hour reset"), and Backup (last backup date, Export, Copy, Import).

## 7. Design and motion

- iOS system look. Font stack `-apple-system, "SF Pro Text", system-ui`; numbers in `ui-rounded`. No web fonts.
- Light: background `#f2f2f7`, cards `#ffffff`, text `#1c1c1e`, secondary `#6e6e73`, accent `#007aff`, warning `#b25000` on `#fff1dc`.
- Dark: background `#000000`, cards `#1c1c1e`, accent `#0a84ff`, warning `#ff9f0a`. Follows `prefers-color-scheme`.
- Cards have a 20 px radius, no borders, no shadows. Duration units ("h", "m") are small and gray beside large digits.
- Motion, all subtle and all off under `prefers-reduced-motion`:
  - Cards rise 10 px into place on load, staggered 40 ms.
  - Numbers ease to a new value over 450 ms (ease-out cubic). The first paint is not animated.
  - Bars and the 70-hour bar ease to new sizes over 600 ms.
  - Buttons shrink to 98% while pressed. The sheet slides up over 340 ms.
- Nothing is ever hidden waiting for an animation; entrance starts from a visible state.

## 8. Persistence on GitHub Pages

GitHub Pages serves static files only. There is no database, so the phone is the database.

### 8.1 Data model

One JSON object:

```json
{
  "v": 3,
  "settings": { "cpm": 0.42, "hourly": 15, "mph": 50, "nonDrive": 1, "sleep": 8, "personal": 2 },
  "log": { "2026-11-25": 9.5, "2026-11-24": 6.75 },
  "sample": { "2026-11-24": true },
  "startDate": "2026-11-26",
  "dayOffReset": true,
  "updatedAt": 1795729404000
}
```

- `log` keys are local dates; values are hours. Entries older than 21 days are pruned on save.
- `sample` marks example days that the driver has not set.
- `v` is the schema version. On load, run migrations from the stored version up to the current one; never discard data that fails to parse without first keeping a copy under a `-backup` key.

### 8.2 Where it is stored

1. **`localStorage`**, key `recap-hours-planner`. Write on every change, synchronously, inside `try/catch`. Read once at start. Sanitize on read (clamp numbers, drop bad dates).
2. **Ask the browser to keep it**: call `navigator.storage.persist()` once after the first save, where supported.
3. **Backup the driver controls**, in Settings:
   - **Export**: download `recap-hours-backup.json` and also offer Copy.
   - **Import**: pick a file or paste; validate, then replace after an in-page confirm.
4. **Older key and meta key**: the old key `recap-planner-v1` is read once and migrated. `recap-hours-planner-meta` holds the last backup date and dismissed hints; it is not part of a backup.

### 8.3 Things that can lose data, and the guard for each

| Risk | Guard |
|---|---|
| Safari deletes a site's storage after 7 days of Safari use without visiting it | Install to the Home Screen; installed web apps are exempt. Show a one-time "Add to Home Screen" hint when running in a Safari tab. |
| The Home Screen app and the Safari tab keep separate storage on iOS | Tell the driver to use the Home Screen app only. Export from one and import into the other if needed. |
| Clearing Safari website data, or deleting the Home Screen app | Export. Show "Last backup: date" in Settings and nudge after 14 days. |
| Storage is tied to the address | Never change the repo name, username or domain without exporting first. |
| All of one user's project sites share the `username.github.io` origin | Use the unique storage key above. |
| New phone | Export on the old phone, import on the new one. |

### 8.4 Later, optional

Sync across devices with a free-tier backend (Supabase fits the existing stack): one row per user holding the same JSON, newest `updatedAt` wins. Not needed for one phone.

## 9. Hosting on GitHub Pages

Repo layout:

```
index.html              the app, single file
manifest.webmanifest    name, icons, "display": "standalone", "start_url": "./", "scope": "./"
sw.js                   service worker: cache index.html, manifest and icons; cache-first; versioned cache name
icons/icon-180.png      apple-touch-icon
icons/icon-512.png
core.test.js
spec.md
```

- All paths relative, because the site lives at `https://<username>.github.io/<repo>/`.
- `index.html` adds `<link rel="manifest">`, `<link rel="apple-touch-icon">`, `<meta name="theme-color">` and registers `sw.js`.
- The service worker makes the app open with no signal. Bump the cache name on every release so phones pick up the new version.
- Publish: push to a public repo, then Settings → Pages → Deploy from a branch → `main`, root. Pages is free for public repos on the free plan; a private repo needs a paid plan.
- The repo is public, so the code is public. The driver's hours are not in the repo; they never leave the phone.

## 10. Done means

- [ ] `node core.test.js index.html` passes.
- [ ] First open shows a full page from example hours, with no blank state.
- [ ] Changing any of the last 7 days changes the target, pay, week and 70-hour clock.
- [ ] Reload, close and reopen: every number is still there.
- [ ] Works in airplane mode after the first visit.
- [ ] Installed from the Home Screen, data survives 8 days without opening it.
- [ ] Export, clear storage, import: the page is identical.
- [ ] Light and dark both readable; reduced-motion shows no animation.

## 11. Out of scope

- Reading the ELD directly.
- The 14-hour window, the 30-minute break, split sleeper berth.
- Team driving, multiple drivers, accounts.
