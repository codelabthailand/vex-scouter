# Excellence tab
> Who can still win the Excellence Award at an event, and the season study behind it.

<!-- toc -->
**Contents** (2)
- 🏆 Excellence tab + season study — 2027-01-01, commits 80690a2 fab9c17 875cee1 cbf6ddb
- Resume note
<!-- /toc -->

---

## 🏆 Excellence tab + season study — 2027-01-01, commits 80690a2 fab9c17 875cee1 cbf6ddb
- [x] Tab with every team that meets the criteria / one short / ours — 80690a2, live
- [x] Section tabs: even room around each word (`seg-row`) — fab9c17, live
- [x] Season study of 1,243 finished events → `knowledge/excellence-study.md`, scripts — 875cee1, live
- [x] Top-3 badge (built by the chat "Flow เริ่มต้นใช้งาน Vex Scout"): type check passes, seen at 390 light and 360 dark with a saved event — cbf6ddb
- [x] cbf6ddb (badge) is on origin/main, pushed by another chat 2027-01-01
- [ ] English section tabs are cut off on phones (390 and 360 wide: "Our teams", "Matches", "Rankings", "Excellence"; fine from 667 up). Shorter English words in `src/lib/i18n/monitor.ts` (`tabTeams`, `tabRank` …) or less side room in `seg-tab`; Thai is fine from 360 up, cut at 320

## Resume note
Resume at: the English tab names, nothing else is open.
### State
Everything up to cbf6ddb is pushed. Another chat works in this repo at the same time: check `git status` before editing.
### Gotchas
The tab row also shows "Skills", "Bracket", "Teams" … in the fourth slot: measure the longest one.
### Read first
`knowledge/excellence-study.md`
