<!-- toc -->
**Contents** (2)
- 📡 Monitor PWA + push — 2026-12-18, commits 89ef5b7 a7e6d13 310370e fb7f491 9994cb4 30b85d1 faafdbd
- Resume note
<!-- /toc -->

## 📡 Monitor PWA + push — 2026-12-18, commits 89ef5b7 a7e6d13 310370e fb7f491 9994cb4 30b85d1 faafdbd

- [x] Monitor/Teams/Favorites/Settings app, PWA, web push, cron-job.org — live at vex.codelabthailand.com, cron verified on production
- [x] Monitor URL `/school` → `/monitor` + 308 redirect (faafdbd)
- [ ] Push faafdbd (route rename) to codelabthailand/vex-scouter main — owner decides when
- [ ] รอคุณแอม: rotate CRON_SECRET? (part of it was visible in a screenshot) → if yes: new value in Vercel env + cron-job.org URL
- [ ] Stale July uncommitted changes in vex-scout (awards/compare/manual pages, AppShell.tsx, MyEventsFlow, TeamProfileView, CompareView/MyTeamMenu/my-team.ts untracked, nav.ts + globals.css extra hunks) — not from this work; decide commit or discard with the owner
- [ ] Old pages Rankings/Scout/Compare use SQLite → broken on Vercel (hidden from menu); port to RobotEvents API or delete
- [ ] Native `<select>` left in MyEventsFlow, CompareView, TeamProfileView → shared `components/ui/form-select.tsx`

## Resume note
Resume at: ask the owner whether to push faafdbd and whether to rotate CRON_SECRET.
### State
vex-scout working tree still holds stale July edits from another era (listed above) — never `git add -A`; stage only your hunks (blob trick). Typecheck clean at faafdbd.
### Gotchas
Repo is PUBLIC — no secrets in notes or code. Dev server runs on 127.0.0.1:3000 (localhost hits HTTP 431).
### Read first
[project/knowledge/monitor-app.md](../../knowledge/monitor-app.md)
