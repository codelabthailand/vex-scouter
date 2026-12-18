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
- Tabs: Teams `/find` · Monitor `/monitor` (was `/school`, 308 redirect in next.config.ts, faafdbd) · Favorites `/watching` · More → Settings `/settings`, first run `/welcome`.
- Event screen `/monitor/<eventId>?track=A,B` · single team `/monitor/<eventId>/team/<number>`.
- Data APIs still live under `/api/school/*` (events, events/[id]?fresh=1&track=, roster, team-search) — only the page URL moved.
- Old pages (Rankings/Scout/Compare) use SQLite → do not work on Vercel; removed from the menu.

## Data
- RobotEvents v2 (rate limit ~85/min). Central age policy `DATA_AGE` in `src/lib/school-match.ts` (live 30s / upcoming 1h / past 1d); server memo in `src/lib/school-monitor.ts` with MIN_FRESH 15s and serve-stale on failure; `lastMatches`/`lastNames` fallbacks when a fresh fetch returns empty.
- `queueFor()` = the one queue/ETA rule: ahead counted from the last started match; division delay applied only on the same day (else tomorrow's match showed today's delay).
- Favorites = the single followed-teams list for the whole app (`src/lib/favorites.ts`); device caches `fav-events`/`fav-live` in localStorage.

## Push
- web-push + VAPID; subscriptions in the CodeLab Supabase project: `public.vexhub_push_subscriptions` + `vexhub_push_sent` (dedupe via `claimSend`), service key only (migration in codelab-school-supa `supabase/migrations/20261218_vexhub_push.sql`).
- cron-job.org every minute → `/api/cron/push?secret=<CRON_SECRET>` → `runPushCron` (`src/lib/push/cron.ts`): results within 3h, next match ≤15 min. Times formatted with `timeZone: Asia/Bangkok` (server is UTC).
- First cron run ~50s (cold caches) — cron-job.org may mark it Failed (timeout); the work still finishes. Verified on production 2026-12-18 with a probe subscription (rows claimed by the automatic tick, probe deleted).
- iPhone: push only from the installed home-screen app.

## Traps
- Tailwind v4 dropped `@layer components` → use `@utility`; utility names must not prefix-clash (`team-card` vs `team-card-head`).
- React Compiler memoizes render reads of module Maps → keep fetched results in state.
- Supabase REST `return=minimal` returns an empty body → parse text, not `res.json()`.
- Building in a git worktree: Turbopack rejects symlinked node_modules → `npm ci` there.
