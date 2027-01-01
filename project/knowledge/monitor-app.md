# Monitor app (coach PWA)
> How the coach/school monitor works: routes, data flow, push, caches. Rules-of-thumb learned while building it.

<!-- toc -->
**Contents** (4)
- Routes (2026-12-18)
- Data
- Push
- Traps
<!-- /toc -->

---

## Routes (2026-12-18)
- **Tabs (1 Jan 2027)**: ทีมของฉัน `/` (home, `MyTeamsView`: one team = everything on one screen, many = a card each, plays soonest first) · งานแข่ง `/monitor` · ค้นหา `/find` · เพิ่มเติม = bottom sheet (`MoreSheet` in AppShell, rows from `TOOLS_NAV`). No teams → `/teams` (picker: tap CodeLab teams from `/api/school/roster`, other schools by number). Old `/watching`, `/welcome`, `/school` redirect in next.config.ts.
- **Events tab picks the event itself** (owner 1 Jan 2027, `src/lib/followed-events.ts`): while a followed team plays, `/monitor` and the tab open that event, also after closing the app; over → the list again (by date, `timingOf`: from 12 h before the start to 36 h after the end). `/monitor?list=1` = the list itself ("งานอื่น" button). Several live at once → last opened + switcher pills. A whole event always belongs to the Events tab, home = our teams only. Past/next events are never remembered. App never jumps into an event on launch.
- **Results page `/results`** (1 Jan 2027, `ResultsView`, `?team=` opens on one team): awards of CodeLab registered teams this season per event ← `/api/school/results` → `getSchoolResults()`. Awards are read per EVENT through the Supabase event cache (`loadManyAwards`), not per team: RobotEvents rate-limits. An award shared by an alliance counts once. `partial` = something failed → the page says so, never "no award". Links: home, team season tab, เพิ่มเติม sheet. Event lists everywhere = `EventRow` (children = results/awards under the row); a failed number in the season tab is null → "—", never 0.
- **Team links** (`src/lib/team-link.ts`): `/?iq=2999A,2999C&v5=2989A` adds teams (read when `lib/watchlist.ts` loads, before the first render). The CodeLab apps build it (`codelab-school-supa/lib/vex/hub-link.ts`: parent app page + teacher home). `/manifest.webmanifest?iq=…` puts them in `start_url` with `start=1` = only used when the device has no teams (iPhone home-screen app has its own empty storage). Not yet confirmed on a real iPhone.
- **Look** = CodeLab parent app: light by default, red `app-head`, `app-card`, `app-tab`, `app-foot`, `team-pick`, `sheet-panel` in globals.css. Dialogs are bottom sheets on phones. `/teams` has no red bar: `AppTitle` (AppHeader.tsx) = small brand line + big page heading (owner 1 Jan 2027). Loading = `LoadingState` / `BrandLoader` only (logo filling with water; no pulsing skeletons, no plain spinners). Event dates = `DateTile` (parts.tsx, big calendar page). Computer = phone-wide `app-column` on solid `app-stage` sides.
- Event screen `/monitor/<eventId>?track=A,B` · single team `/monitor/<eventId>/team/<number>`.
- Data APIs still live under `/api/school/*` (events, events/[id]?fresh=1&track=, roster, team-search) — only the page URL moved.
- Old pages (Rankings/Scout/Compare) use SQLite → do not work on Vercel; removed from the menu.

## Data
- ⛔ The source is now called **events.vex.com** (owner 1 Jan 2027: "RobotEvents" is the old name and confuses). Never write "RobotEvents" on screen or in replies; it stays only in code names (`lib/robotevents`, `ROBOTEVENTS_TOKEN`) and older notes.
- RobotEvents v2 (rate limit ~85/min). Central age policy `DATA_AGE` in `src/lib/school-match.ts` (live 30s / upcoming 1h / past 1d); server memo in `src/lib/school-monitor.ts` with MIN_FRESH 15s and serve-stale on failure; `lastMatches`/`lastNames` fallbacks when a fresh fetch returns empty.
- **Where data is kept (1 Jan 2027)** — user never waits for RobotEvents for something already stored:
  - one event (matches, rankings, skills, awards, teams) → `vexhub_event_cache` via `src/lib/event-cache.ts`; live matches 30 s, past 1 day.
  - the current season, CodeLab roster, a team's season, team search, CodeLab event list → `vexhub_doc_cache` via `cachedDoc()` in `src/lib/doc-cache.ts` (migration codelab-school-supa `20270101_vexhub_doc_cache`). Expired = shown at once + rebuilt after the response (`stale: true`, the screen asks again after 6 s). Partial answers are never stored over a full one. ⛔ Nothing on a read path may ask RobotEvents before the stored row (the season lookup did: screens with stored data hung > 60 s while rate-limited). Season: 5 min while the team plays, else 6 h.
  - `src/lib/warm-cache.ts` runs after the every-minute cron: stores ONE missing/expired CodeLab team or event per tick.
  - device: `useStoredFetch` (team screen) paints the last copy, then updates; live event polls every 30 s while visible.
  - RobotEvents has no "changed since" filter: a refresh always fetches the event's whole match list (server side only).
- `queueFor()` = the one queue/ETA rule: ahead counted from the last started match; division delay applied only on the same day (else tomorrow's match showed today's delay).
- Favorites = the single followed-teams list for the whole app (`src/lib/favorites.ts`); device caches `fav-events`/`fav-live` in localStorage.
- **Excellence tab** (`?tab=excellence`, 1 Jan 2027): `excellenceContenders()` in `src/lib/excellence.ts` checks EVERY team that has played (pass 3 / one short / ours), `components/school/ExcellenceView.tsx` draws it; no extra request, it moves with the event data (30 s live, opening the tab forces fresh). Checked against 7 real winners of 6 finished 2026-27 events: all were in the pass list. Judged parts are not in the data, so never call it a prediction. Badge "Top 3 · n ด้าน" (`top3` in the same file) on teams that pass all three: a count only, no chance level (numbers: `excellence-study.md`).

## Push
- web-push + VAPID; subscriptions in the CodeLab Supabase project: `public.vexhub_push_subscriptions` + `vexhub_push_sent` (dedupe via `claimSend`), service key only (migration in codelab-school-supa `supabase/migrations/20261218_vexhub_push.sql`).
- cron-job.org every minute → `/api/cron/push?secret=<CRON_SECRET>` → `runPushCron` (`src/lib/push/cron.ts`): results within 3h, next match ≤15 min. Times formatted with `timeZone: Asia/Bangkok` (server is UTC).
- First cron run ~50s (cold caches) — cron-job.org may mark it Failed (timeout); the work still finishes. Verified on production 2026-12-18 with a probe subscription (rows claimed by the automatic tick, probe deleted).
- iPhone: push only from the installed home-screen app.

## Traps
- RobotEvents blocks with 429 + `retry-after: 0`: always back off, max 2 retries (client.ts). One zod mismatch silently freezes a stored part: awards with `division.id: null` kept the 21 Dec iSTEMn list without winners for 11 days (3883X's award missing). Background refresh errors are only in the server log → check it after every event.
- `overflow-x: hidden` on body makes it a scroll box and every sticky bar stops sticking → `clip`.
- Class names built with a template (`podium-${n}`) are never generated by Tailwind → list whole names.
- Look at screens without a dev server: esbuild bundle of the view + stubs for next/link, image, navigation + saved API JSON, several 390px iframes in one headless Chrome screenshot.
- Tailwind v4 dropped `@layer components` → use `@utility`; utility names must not prefix-clash (`team-card` vs `team-card-head`).
- React Compiler memoizes render reads of module Maps → keep fetched results in state.
- Supabase REST `return=minimal` returns an empty body → parse text, not `res.json()`.
- Building in a git worktree: Turbopack rejects symlinked node_modules → `npm ci` there.
