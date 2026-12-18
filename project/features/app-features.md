# App features
> What users can do, in customer wording, with date.

<!-- toc -->
**Contents** (1)
- Monitor PWA for coaches — 2026-12-18
<!-- /toc -->

---

## Monitor PWA for coaches — 2026-12-18
- Follow any VEX IQ / V5 teams (favorites); Monitor shows their events (Live / Next / Past) with next match, queue ("N matches ahead"), ETA with field delay, results, rankings and skills.
- Teams tab: look up any team number → its events → single-team screen. Favorites tab: today's live status per team.
- Installable app (PWA) with push notifications: match result, and ~15 min before the next match. Thai/English, dark/light, font size.
- Uses RobotEvents API; push via Supabase (CodeLab project) + cron-job.org. Live at https://vex.codelabthailand.com/monitor.
