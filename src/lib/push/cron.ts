/*
 * Push cron (called every minute by an external scheduler):
 *   for every subscription's teams that are at a LIVE event →
 *     "result": a match of the team got a score → "2989A Q38: W 135–40"
 *     "next":   the team's next match is ≤ 15 min away (ETA incl. delay)
 * Teams are grouped per event so one event = one cached monitor build.
 * Each (device, match, kind) is claimed once in vexhub_push_sent — by a
 * STABLE key (stableMatchId), never the RobotEvents match id, which changes
 * on every sync.
 */
import { getTeamEvents } from "@/lib/robotevents/events";
import { lookupTeamsByNumbers } from "@/lib/robotevents/teams";
import { findCurrentSeason } from "@/lib/robotevents/season";
import { findProgram } from "@/lib/robotevents/programs";
import type { EventRef, Match } from "@/lib/robotevents/schemas";
import { getSchoolEvent } from "@/lib/school-monitor";
import { isCoop, matchLabel, matchStarted, sideOf, timingOf } from "@/lib/school-match";
import { claimSend, listSubscriptions, type PushSubRow } from "./store";
import { sendPush } from "./send";

const NEXT_WINDOW_MIN = 15;
// Only fresh results: a score that shows up later than this (data delay) is skipped,
// and a first run / key change never floods old results.
const RESULT_MAX_AGE_MS = 45 * 60 * 1000;

const key = (n: string, p: string) => `${p}:${n.toUpperCase()}`;

/**
 * Stable id of a match for the send log. RobotEvents re-creates match rows on
 * every sync (new `id` each time — 4,000+ repeat pushes on 19 Dec 2026), so
 * the claim uses event + division + round + instance + match number instead.
 * Fits a JS-safe bigint: event ≤ 9e6 · div/round/instance ≤ 99 · matchnum ≤ 999.
 */
const stableMatchId = (eventId: number, m: Match) =>
  eventId * 1e9 + (m.division?.id ?? 0) * 1e7 + m.round * 1e5 + (m.instance ?? 0) * 1e3 + (m.matchnum ?? 0);

/** Same for awards (ids may be re-created too): event + a hash of the title. */
const stableAwardId = (eventId: number, title: string) => {
  let h = 0;
  for (const c of title) h = (h * 31 + c.charCodeAt(0)) % 1_000_000;
  return eventId * 1e6 + h;
};

// Server runs in UTC (Vercel) — always format for Thai users explicitly.
const timeOf = (iso: string, lang: string) =>
  new Date(iso).toLocaleTimeString(lang === "en" ? "en-GB" : "th-TH", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Bangkok",
  });

/** Push copy per device language (subscription.lang, set from Settings). */
const PUSH_TEXT = {
  th: {
    pts: "คะแนน",
    award: (team: string) => `🏆 ${team} ได้รางวัล`,
    queue: (n: number) => `อีก ${n} คิว`,
    soon: (team: string, mins: number) => `${team} แข่งอีก ~${mins} นาที`,
  },
  en: {
    pts: "pts",
    award: (team: string) => `🏆 ${team} won an award`,
    queue: (n: number) => `${n} ahead`,
    soon: (team: string, mins: number) => `${team} plays in ~${mins} min`,
  },
} as const;
const textOf = (lang: string) => (lang === "en" ? PUSH_TEXT.en : PUSH_TEXT.th);

async function liveEventOf(number: string, program: string): Promise<EventRef | null> {
  const def = findProgram(program);
  if (!def) return null;
  const [team] = await lookupTeamsByNumbers([number], def.id);
  if (!team) return null;
  const season = await findCurrentSeason(def.id);
  const events = await getTeamEvents(team.id, season.id).catch(() => [] as EventRef[]);
  return events.find((e) => timingOf(e) === "live") ?? null;
}

export async function runPushCron(now = Date.now()) {
  const subs = await listSubscriptions();
  const stats = { subs: subs.length, events: 0, sent: 0 };
  if (!subs.length) return stats;

  // team → live event
  const teams = new Map<string, { number: string; program: string }>();
  for (const s of subs) for (const t of s.teams ?? []) teams.set(key(t.number, t.program), t);
  const eventOfTeam = new Map<string, EventRef>();
  for (const [k, t] of teams) {
    const ev = await liveEventOf(t.number, t.program).catch(() => null);
    if (ev) eventOfTeam.set(k, ev);
  }

  // event → tracked numbers → one monitor build
  const byEvent = new Map<number, Set<string>>();
  for (const [k, ev] of eventOfTeam) {
    const set = byEvent.get(ev.id) ?? new Set<string>();
    set.add(k.split(":")[1]);
    byEvent.set(ev.id, set);
  }
  stats.events = byEvent.size;

  for (const [eventId, numbers] of byEvent) {
    // fresh: cron is what keeps live events current in the shared cache (lib/event-cache).
    const detail = await getSchoolEvent(eventId, true, [...numbers]).catch(() => null);
    if (!detail) continue;
    for (const x of detail.teams) {
      const k = key(x.team.number, detail.program);
      const followers = subs.filter((s) => (s.teams ?? []).some((t) => key(t.number, t.program) === k));
      if (!followers.length) continue;
      const url = `/monitor/${eventId}/team/${encodeURIComponent(x.team.number)}?program=${detail.program}`;

      // Results: every scored match not pushed yet (recent ones only).
      for (const m of x.matches) {
        const scored = m.scored || m.alliances.some((a) => (a.score ?? 0) > 0);
        if (!scored) continue;
        const at = new Date(m.started ?? m.scheduled ?? 0).getTime();
        const recent = now - at < RESULT_MAX_AGE_MS;
        const side = sideOf(m, x.team.id);
        const bodyOf = (lang: string) =>
          isCoop(m)
            ? `${matchLabel(m)} · ${side.ourScore ?? 0} ${textOf(lang).pts}`
            : `${matchLabel(m)} · ${(side.ourScore ?? 0) > (side.theirScore ?? 0) ? "W" : (side.ourScore ?? 0) < (side.theirScore ?? 0) ? "L" : "T"} ${side.ourScore ?? 0}–${side.theirScore ?? 0}`;
        for (const s of followers) {
          if (!s.notify_results) continue;
          const body = bodyOf(s.lang);
          // Claim even when old so it never fires later; send only if recent.
          if ((await claimSend(s.endpoint, stableMatchId(eventId, m), "result")) && recent) {
            if (await sendPush(s, { title: `${x.team.number} ${x.team.teamName ?? ""}`.trim(), body, url, tag: `r${stableMatchId(eventId, m)}` })) stats.sent++;
          }
        }
      }

      // Awards: once per device per award (rides the "results" switch).
      for (const a of detail.awards ?? []) {
        if (!a.teamIds.includes(x.team.id)) continue;
        for (const s of followers) {
          if (!s.notify_results) continue;
          try {
            if (await claimSend(s.endpoint, stableAwardId(eventId, a.title), "award")) {
              if (await sendPush(s, { title: textOf(s.lang).award(x.team.number), body: a.title, url, tag: `a${stableAwardId(eventId, a.title)}` })) stats.sent++;
            }
          } catch (e) {
            // Table not migrated for "award" yet (check constraint) — skip, never break match pushes.
            console.warn("[push] award", e);
            break;
          }
        }
      }

      // Next match within the window.
      const next = x.matches.find((m) => !matchStarted(m));
      if (next && x.eta) {
        const mins = Math.round((new Date(x.eta).getTime() - now) / 60_000);
        if (mins <= NEXT_WINDOW_MIN && mins >= -2) {
          for (const s of followers) {
            if (!s.notify_next) continue;
            const tx = textOf(s.lang);
            const body = `${matchLabel(next)} · ~${timeOf(x.eta, s.lang)} · ${next.field ?? ""}${x.ahead != null ? ` · ${tx.queue(x.ahead)}` : ""}`;
            if (await claimSend(s.endpoint, stableMatchId(eventId, next), "next")) {
              if (await sendPush(s, { title: tx.soon(x.team.number, Math.max(0, mins)), body, url, tag: `n${stableMatchId(eventId, next)}` })) stats.sent++;
            }
          }
        }
      }
    }
  }
  return stats;
}

export type { PushSubRow };
