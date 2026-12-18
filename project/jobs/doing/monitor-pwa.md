<!-- toc -->
**Contents** (2)
- 📡 Monitor PWA + push — 2026-12-18, commits 89ef5b7 a7e6d13 310370e fb7f491 9994cb4 30b85d1 faafdbd
- Resume note
<!-- /toc -->

## 📡 Monitor PWA + push — 2026-12-18, commits 89ef5b7 a7e6d13 310370e fb7f491 9994cb4 30b85d1 faafdbd

- [x] Monitor/Teams/Favorites/Settings app, PWA, web push, cron-job.org — live at vex.codelabthailand.com, cron verified on production
- [x] Monitor URL `/school` → `/monitor` + 308 redirect (faafdbd)
- [x] Push faafdbd + notes 4c30616 — pushed 2026-12-18, production /monitor 200, /school 308
- [x] CRON_SECRET rotation — owner decided no (2026-12-18)
- [x] Old SQLite pages + stale July edits + My Team tab deleted (owner chose delete; My Team = Favorites), deps @vercel/kv/better-sqlite3 removed, "/" → /monitor (f6235ad) — native selects went with them
- [x] Single-team header rank + W/L/T from team-matches API; event cards one-line date/place + chips on one line; W/L above score and time under Q# on phones; side icons replace "คู่แข่ง" (f6235ad, next commit)
- [x] Pushed f6235ad..c1ebd76 2026-12-18 (prod build passed first; /monitor 200, /profile 404, team rank live). Also: card without inner boxes, score colours, ranking M x/y + WP·AP·SP on our rows, Favorites live switch, back = parent screen
- [ ] รอคุณแอม: store finished match results in Supabase instead of re-querying RobotEvents? (owner idea 2026-12-18; Claude's answer in chat: Vercel Data Cache already shares past data — decide)

## Resume note
Resume at: owner decision on storing finished results in Supabase; otherwise only the push is left.
### State
vex-scout working tree clean except notes. tsc + eslint clean. Old pages gone; /profile /scout etc. now 404.
### Gotchas
Repo is PUBLIC — no secrets. Owner uses the large font (html 17.5px): check phone layouts at 375px with it. Dev server on 127.0.0.1:3000.
### Read first
[project/knowledge/monitor-app.md](../../knowledge/monitor-app.md)
