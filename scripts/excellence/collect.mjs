// Season results for the Excellence study. Run: node scripts/excellence/collect.mjs
// Finished events never change, so each is fetched once into data/excellence/ev/<id>.json (git-ignored).
// A later run adds only newly finished events, plus stored ones whose awards were not entered yet.
// One request at a time: the token's quota is shared with the live site (a burst gets 429 long before 100/min).
import fs from 'fs';
import { get, all, st } from './api.mjs';
const DIR = import.meta.dirname + '/../../data/excellence', EV = DIR + '/ev';
fs.mkdirSync(EV, { recursive: true });
const now = Date.now();
const seasons = (await get('/seasons', { active: 'true', per_page: 250 })).data.filter((s) => /^(VIQRC|V5RC)$/.test(s.program.code));
let events = [];
for (const s of seasons) events.push(...(await all(`/seasons/${s.id}/events`, { end: new Date(now).toISOString().slice(0, 19) + 'Z' })));
events = events.filter((e) => new Date(e.end).getTime() + 36 * 3600e3 < now);
fs.writeFileSync(DIR + '/events.json', JSON.stringify(events));
const file = (e) => `${EV}/${e.id}.json`;
const stale = (e) => !fs.existsSync(file(e)) || (now - new Date(e.end) < 45 * 86400e3 && !JSON.parse(fs.readFileSync(file(e))).awards.length);
const todo = events.filter(stale);
console.log(`${events.length} finished, ${todo.length} to fetch`);
if (process.argv.includes('--dry')) process.exit();
const failed = [];
for (const [i, e] of todo.entries()) {
  try {
    const awards = (await all(`/events/${e.id}/awards`)).map((x) => ({ t: x.title, teams: (x.teamWinners || []).map((w) => w.team.id) }));
    const o = { id: e.id, name: e.name, program: e.program.code, level: e.level, start: e.start, country: e.location.country, awards };
    if (awards.some((x) => /^excellence/i.test(x.t) && x.teams.length)) {
      o.skills = (await all(`/events/${e.id}/skills`)).map((x) => ({ t: x.team.id, k: x.type, s: x.score, n: x.attempts }));
      o.teams = (await all(`/events/${e.id}/teams`)).map((x) => ({ t: x.id, n: x.number, g: x.grade, o: x.organization, c: x.location?.country }));
      o.rank = [];
      for (const d of e.divisions) o.rank.push((await all(`/events/${e.id}/divisions/${d.id}/rankings`)).map((x) => ({ t: x.team.id, r: x.rank, w: x.wins, l: x.losses, avg: x.average_points, wp: x.wp })));
    }
    fs.writeFileSync(file(e), JSON.stringify(o));
  } catch (x) { failed.push(`${e.id} ${x.message}`); }
  if ((i + 1) % 25 === 0) console.log(i + 1, JSON.stringify(st));
}
console.log('done', todo.length - failed.length, 'failed', failed);
