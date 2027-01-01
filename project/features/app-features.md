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
- **My teams home** (1 Jan 2027): opens on your own team: next match, queue, field, rank, last result, or days left to the next event. Pick teams by tapping, no number to remember; from the CodeLab parent app or teacher page the right teams are already chosen.
- Installable app (PWA) with push notifications: match result, and ~15 min before the next match. Thai/English, dark/light, font size.
- Uses data from events.vex.com; push via Supabase (CodeLab project) + cron-job.org. Live at https://vex.codelabthailand.com/monitor.
- **Excellence tab** (1 Jan 2027): inside any event, every team that currently meets the Excellence Award performance criteria (top 40% in qualification, Skills and Coding), teams one criterion short, and how many points our own teams still need. Updates every time it is opened and every 30 s while the event is live. The judged parts (notebook, interview) are not covered. Teams that meet all three also show in how many of them they are in the top 3.
- **Results page** (1 Jan 2027): every award CodeLab teams won this season, event by event with the team that won it, totals, and a filter per team. Only teams registered in VEX Hub.
- **Team season** (1 Jan 2027): a team's events this season with rank, Skills and awards per event. Seen once, it opens at once the next time, also after closing the app.
- **Top 3 badge** in the Excellence tab (1 Jan 2027): for teams that meet all three criteria, in how many they are top 3. Not a prediction.
