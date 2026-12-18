"use client";

import { useCallback, useEffect, useState } from "react";

/*
 * Coach-monitor copy — ONE dictionary per language. Thai is the default;
 * English is ready for the language switch. Add a key here, never inline text.
 */

export type Lang = "th" | "en";

const th = {
  locale: "th-TH",
  title: "มอนิเตอร์ทีม CodeLab",
  subtitle: "เลือกงานแข่ง แล้วติดตามทีมเราแบบสด — แมตช์ถัดไป คิว สนาม และคะแนน",
  updated: "อัปเดต",
  refresh: "รีเฟรช",
  myTeam: "ทีมของฉัน",
  wholeSchool: "ทั้งโรงเรียน",
  pickTeam: "เลือกทีมของคุณด้านบน",
  loadingEvents: "กำลังโหลดงานแข่ง…",
  loadingEvent: "กำลังโหลดข้อมูลงานแข่ง…",
  noEvents: "ยังไม่มีงานแข่งที่กำลังแข่งหรือกำลังจะมาถึง",
  showPast: "ดูงานที่ผ่านมา",
  hidePast: "ซ่อนงานที่ผ่านมา",
  live: "กำลังแข่ง",
  events: "งานแข่ง",
  fullEvent: "ดูงานแข่งทั้งหมด →",
  fieldNow: "สนามแข่งถึง",
  notStarted: "ยังไม่เริ่ม",
  behind: (m: number) => `ช้ากว่ากำหนด ${m} นาที`,
  ahead: (m: number) => `เร็วกว่ากำหนด ${m} นาที`,
  onTime: "ตรงเวลา",
  matchesDone: (d: number, t: number) => `แข่งแล้ว ${d}/${t} แมตช์`,
  noOurTeams: "ไม่มีทีมเราในงานนี้",
  rank: "อันดับ",
  next: "ถัดไป",
  last: "ล่าสุด",
  upNext: "คิวต่อไป!",
  matchesAhead: (n: number) => `อีก ${n} คิว`,
  noMoreMatches: "แข่งครบทุกแมตช์แล้ว",
  scheduleNotOut: "ยังไม่ประกาศตารางแข่ง",
  waitingScore: "รอคะแนน",
  pts: "คะแนน",
  partner: "คู่ทีม",
  with: "ฝั่งเรา",
  vs: "คู่แข่ง",
  played: "M",
  wlt: "ชนะ-แพ้-เสมอ",
  avg: "Avg",
  allMatches: (n: number) => `ตารางแข่งทั้งหมด · ${n} แมตช์`,
  seeAllTeams: "ดูทีมเราทั้งหมดในงานนี้ →",
  win: "W",
  loss: "L",
  tie: "T",
  inMin: (m: number) => `อีก ${m} นาที`,
  inHour: (h: number, m: number) => `อีก ${h}:${String(m).padStart(2, "0")} ชม.`,
  now: "ตอนนี้",
  minAgo: (m: number) => `${m} นาทีที่แล้ว`,
  best: "Max",
  thisEvent: "งานนี้",
  wholeSeason: "ทั้งซีซั่น",
  back: "ย้อนกลับ",
  noMatchesYet: "ยังไม่มีแมตช์ในงานนี้",
  loading: "กำลังโหลด…",
  wins: "ชนะ",
  losses: "แพ้",
  ties: "เสมอ",
  skills: "Skills",
  skillsTries: (n: number) => `ทำ ${n} ครั้ง`,
  groupPlayed: (n: number) => `แข่งแล้ว · ${n}`,
  groupLater: (n: number) => `ยังไม่ถึง · ${n}`,
  all: "ทั้งหมด",
  findTitle: "ค้นหาทีม",
  findPlaceholder: "พิมพ์เลขทีม เช่น 2989A",
  recent: "ล่าสุด",
  tabTeams: "ทีมเรา",
  tabTime: "ตามเวลา",
  tabRank: "Ranking",
  tabSkills: "Skills",
  noRankings: "ยังไม่มีอันดับ",
  findOurs: "ทีมเรา",
  favorites: "ทีมโปรด",
  favoritesEmpty: "ยังไม่มีทีมโปรด — เปิดหน้าทีมแล้วกดดาว ☆",
  bestRank: "อันดับดีสุด",
  pastEvents: (n: number) => `งานที่ผ่านมา (${n})`,
  pastEventsTitle: "งานที่ผ่านมา",
  liveNow: "กำลังแข่ง",
  wholeEvent: "ดูทั้งงาน (Ranking · Skills · ทีมอื่น)",
  nextEvents: "งานถัดไป",
  matchesLabel: "แมตช์",
  fieldOn: (label: string) => `ตอนนี้ ${label}`,
  awards: "รางวัล",
  skillsNotYet: "ยังไม่ทำ",
  noSkills: "ยังไม่มีคะแนน Skills",
  rankHintIQ: "อันดับ · ทีม · คะแนนเฉลี่ย",
  rankHintV5: "อันดับ · ทีม · ชนะ-แพ้-เสมอ",
  skillsHint: "D = Driver · P = Programming · คะแนนสูงสุด/จำนวนครั้งที่ทำ (โควตา 3)",
  settings: "ตั้งค่า",
  myTeams: "ทีมที่ดูแล",
  myTeamsHint: "เลือกทีมที่คุณดูแล — โหมด “ทีมของฉัน” จะแสดงเฉพาะทีมเหล่านี้",
  fontSize: "ขนาดตัวอักษร",
  fontNormal: "ปกติ",
  fontSmall: "เล็ก",
  theme: "ธีม",
  themeDark: "มืด",
  themeLight: "สว่าง",
  language: "ภาษา",
  noMyTeams: "ยังไม่ได้เลือกทีมที่ดูแล",
  openSettings: "ไปที่ตั้งค่า",
};

const en: typeof th = {
  locale: "en-GB",
  title: "CodeLab team monitor",
  subtitle: "Pick an event to follow our teams live — next match, queue, field and scores.",
  updated: "Updated",
  refresh: "Refresh",
  myTeam: "My team",
  wholeSchool: "Whole school",
  pickTeam: "Pick your team above.",
  loadingEvents: "Loading our events…",
  loadingEvent: "Loading event…",
  noEvents: "No live or upcoming events for our teams.",
  showPast: "Show past events",
  hidePast: "Hide past events",
  live: "LIVE",
  events: "Events",
  fullEvent: "Full event →",
  fieldNow: "Field now",
  notStarted: "Not started",
  behind: (m) => `${m} min behind`,
  ahead: (m) => `${m} min ahead`,
  onTime: "on time",
  matchesDone: (d, t) => `${d}/${t} matches`,
  noOurTeams: "None of our teams is in this event.",
  rank: "Rank",
  next: "Next",
  last: "Last",
  upNext: "UP NEXT",
  matchesAhead: (n) => `${n} match${n !== 1 ? "es" : ""} ahead`,
  noMoreMatches: "No more matches scheduled",
  scheduleNotOut: "Schedule not published yet",
  waitingScore: "waiting for score",
  pts: "pts",
  partner: "Partner",
  with: "With",
  vs: "vs",
  played: "M",
  wlt: "W-L-T",
  avg: "Avg",
  allMatches: (n) => `All matches · ${n}`,
  seeAllTeams: "See all our teams at this event →",
  win: "W",
  loss: "L",
  tie: "T",
  inMin: (m) => `in ${m} min`,
  inHour: (h, m) => `in ${h}:${String(m).padStart(2, "0")} h`,
  now: "now",
  minAgo: (m) => `${m} min ago`,
  best: "Max",
  thisEvent: "This event",
  wholeSeason: "Season",
  back: "Back",
  noMatchesYet: "No matches at this event yet",
  loading: "Loading…",
  wins: "Won",
  losses: "Lost",
  ties: "Tied",
  skills: "Skills",
  skillsTries: (n) => `${n} tries`,
  groupPlayed: (n) => `Played · ${n}`,
  groupLater: (n) => `Coming up · ${n}`,
  all: "All",
  findTitle: "Find a team",
  findPlaceholder: "Team number, e.g. 2989A",
  recent: "Recent",
  tabTeams: "Our teams",
  tabTime: "Timeline",
  tabRank: "Rankings",
  tabSkills: "Skills",
  noRankings: "No rankings yet",
  findOurs: "Our team",
  favorites: "Favorites",
  favoritesEmpty: "No favorites yet — open a team and tap the star ☆",
  bestRank: "Best rank",
  pastEvents: (n) => `Past events (${n})`,
  pastEventsTitle: "Past events",
  liveNow: "Live now",
  wholeEvent: "Whole event (Ranking · Skills · other teams)",
  nextEvents: "Next events",
  matchesLabel: "Matches",
  fieldOn: (label) => `now ${label}`,
  awards: "Awards",
  skillsNotYet: "Not yet",
  noSkills: "No skills runs yet",
  rankHintIQ: "Rank · team · average score",
  rankHintV5: "Rank · team · W-L-T",
  skillsHint: "D = Driver · P = Programming · best score / attempts used (quota 3)",
  settings: "Settings",
  myTeams: "Teams I coach",
  myTeamsHint: "Pick the teams you coach — “My teams” shows only these",
  fontSize: "Text size",
  fontNormal: "Normal",
  fontSmall: "Small",
  theme: "Theme",
  themeDark: "Dark",
  themeLight: "Light",
  language: "Language",
  noMyTeams: "No teams picked yet",
  openSettings: "Open settings",
};

export type MonitorText = typeof th;
const DICT: Record<Lang, MonitorText> = { th, en };

const KEY = "vex-scout:lang";
const EVENT = "vex-scout:lang-changed";

/** Current monitor language (Thai by default) + setter shared across the page. */
export function useMonitorText(): { t: MonitorText; lang: Lang; setLang: (l: Lang) => void } {
  const [lang, setState] = useState<Lang>("th");
  useEffect(() => {
    const read = () => {
      try {
        const v = window.localStorage.getItem(KEY);
        setState(v === "en" ? "en" : "th");
      } catch {
        setState("th");
      }
    };
    read();
    window.addEventListener(EVENT, read);
    return () => window.removeEventListener(EVENT, read);
  }, []);
  const setLang = useCallback((l: Lang) => {
    try {
      window.localStorage.setItem(KEY, l);
    } catch {
      // ignore
    }
    setState(l);
    window.dispatchEvent(new CustomEvent(EVENT));
  }, []);
  return { t: DICT[lang], lang, setLang };
}
