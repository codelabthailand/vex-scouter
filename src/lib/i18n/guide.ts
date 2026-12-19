import type { Lang } from "@/lib/i18n/monitor";

/*
 * "What do these numbers mean?" — the Guide page (/guide), one list per
 * language. Each term has an id so other screens can deep-link (#opr).
 */

export type GuideTerm = { id: string; term: string; body: string; use?: string };
export type GuideSection = { title: string; terms: GuideTerm[] };

const th: GuideSection[] = [
  {
    title: "อันดับในรายการแข่ง",
    terms: [
      {
        id: "rank",
        term: "อันดับ (Rank)",
        body: "อันดับจากรอบคัดเลือก (Qualification) ที่ทางงานประกาศ ใช้ตัดสินว่าใครได้เลือกพันธมิตรก่อนเข้ารอบน็อกเอาต์",
      },
      {
        id: "wlt",
        term: "ชนะ-แพ้-เสมอ (W-L-T)",
        body: "จำนวนแมตช์รอบคัดเลือกที่ชนะ แพ้ และเสมอ เช่น 5-2-0 = ชนะ 5 แพ้ 2 ไม่เคยเสมอ (เฉพาะ V5 เพราะ VEX IQ ไม่มีแพ้ชนะ)",
      },
      {
        id: "wp",
        term: "WP · AP · SP",
        body: "ค่าที่ใช้ตัดสินอันดับเมื่อแต้มเท่ากัน เรียงตามลำดับ: WP (Win Points) ได้จากชนะ/เสมอ · AP (Autonomous Points) ได้จากชนะช่วงอัตโนมัติ · SP (Strength of Schedule) วัดว่าเจอคู่แข่งแข็งแค่ไหน",
      },
      {
        id: "avg",
        term: "คะแนนเฉลี่ย (VEX IQ)",
        body: "VEX IQ แข่งแบบจับคู่ร่วมมือกัน ไม่มีแพ้ชนะ อันดับจึงดูจากคะแนนเฉลี่ยของแมตช์รอบคัดเลือก",
      },
    ],
  },
  {
    title: "ค่าวัดฝีมือ (คำนวณจากคะแนนรอบคัดเลือก)",
    terms: [
      {
        id: "opr",
        term: "OPR — ฝีมือฝั่งบุก",
        body: "ประมาณว่าทีมนี้ทำคะแนนให้ฝั่งตัวเองได้กี่แต้มต่อแมตช์ คิดจากคะแนนทุกแมตช์แล้วแยกส่วนของแต่ละทีมออกมา (เพราะคะแนนจริงเป็นของทั้งฝั่งรวมกัน)",
        use: "ใช้หาทีมที่ทำคะแนนเก่งจริง ถึงอันดับจะไม่สูงเพราะเคยจับคู่กับทีมอ่อน — เหมาะกับการเลือกพันธมิตร",
      },
      {
        id: "dpr",
        term: "DPR — แต้มที่ปล่อยให้คู่แข่ง",
        body: "ประมาณว่าเวลาทีมนี้ลงแข่ง ฝั่งตรงข้ามทำคะแนนได้กี่แต้ม ยิ่งต่ำยิ่งดี (แปลว่าเล่นเกมรับหรือกวนคู่แข่งเก่ง)",
        use: "ใช้ดูว่าทีมไหนเล่นเกมรับดี (V5 เท่านั้น)",
      },
      {
        id: "ccwm",
        term: "CCWM — ส่วนต่างที่ช่วยให้ชนะ",
        body: "OPR ลบ DPR = ทีมนี้ทำให้ฝั่งตัวเองได้เปรียบคู่แข่งกี่แต้มต่อแมตช์ รวมทั้งฝีมือบุกและรับไว้ในตัวเลขเดียว",
        use: "ตัวเลขเดียวที่ดีที่สุดสำหรับเทียบว่าทีมไหนช่วยให้ชนะมากที่สุด (V5 เท่านั้น)",
      },
      {
        id: "opr-note",
        term: "ข้อควรรู้",
        body: "เป็นค่าประมาณทางสถิติ ช่วงต้นรายการ (แข่งไปไม่กี่แมตช์) ตัวเลขยังแกว่งมาก ควรดูหลังแต่ละทีมแข่งไปแล้ว 4–5 แมตช์ขึ้นไป · ใช้กับ V5 เท่านั้น — VEX IQ สองทีมได้คะแนนเดียวกัน แยกส่วนของแต่ละทีมไม่ได้ จึงดูคะแนนเฉลี่ยแทน",
      },
    ],
  },
  {
    title: "เกณฑ์รางวัล Excellence (VEX)",
    terms: [
      {
        id: "excellence",
        term: "ต้องติด 40% แรก ครบทั้ง 3 ข้อ",
        body: "ข้อ 1) อันดับรอบคัดเลือก (alliance match) ข้อ 2) อันดับ Skills รวม (Driver + Programming) ข้อ 3) อันดับ Coding (Programming อย่างเดียว) และต้องได้มากกว่า 0 คะแนน — ใช้อันดับสุดท้ายตอนจบรอบคัดเลือกและ Skills (รอบน็อกเอาต์ไม่นับ) เช่น 25 ทีม × 40% = ต้องอยู่ใน 10 อันดับแรก (แอปปัดเศษขึ้น เพราะเกณฑ์ไม่ได้ระบุวิธีปัด)",
        use: "ดูได้ที่แท็บรางวัล → ลุ้น Excellence ว่าทีมเราผ่านข้อไหนแล้ว และ Skills ขาดอีกกี่คะแนน",
      },
      {
        id: "excellence-grade",
        term: "งานที่รวมหลายระดับชั้น",
        body: "ถ้างานมี Excellence รางวัลเดียว เทียบกับทุกทีมในงาน ถ้ามีแยก 2 รางวัลตามระดับ (เช่น ประถม / มัธยมต้น) เทียบเฉพาะทีมระดับเดียวกัน",
      },
      {
        id: "excellence-judged",
        term: "ส่วนที่กรรมการตัดสิน",
        body: "ผ่านตัวเลขแล้วยังต้องมี: สมุด Engineering Notebook ติดอันดับต้น ๆ (ลุ้น Design Award ได้) สัมภาษณ์ดี ถูกเสนอชื่อรางวัลอื่นหลายรางวัล และมารยาทดี — ส่วนนี้แอปเช็คไม่ได้",
      },
    ],
  },
  {
    title: "Skills",
    terms: [
      {
        id: "skills",
        term: "Driver · Programming",
        body: "Skills คือการทำคะแนนคนเดียวบนสนาม Driver = บังคับเอง Programming = หุ่นยนต์วิ่งเองตามโปรแกรม อันดับ Skills = คะแนนสูงสุดของ Driver + Programming รวมกัน",
      },
      {
        id: "quota",
        term: "D 2/3 · P 1/3",
        body: "จำนวนครั้งที่ใช้ไปแล้วจากโควตา 3 ครั้งต่อประเภท (ส่วนใหญ่ของรายการให้ 3 ครั้ง)",
      },
    ],
  },
  {
    title: "ชื่อแมตช์",
    terms: [
      { id: "q", term: "P · Q", body: "P = แมตช์ซ้อม (Practice) · Q = รอบคัดเลือก (Qualification) เช่น Q12" },
      {
        id: "elim",
        term: "R16 · QF · SF · F",
        body: "รอบน็อกเอาต์: R16 = 16 ทีมสุดท้าย · QF = ก่อนรองชนะเลิศ · SF = รองชนะเลิศ · F = ชิงชนะเลิศ เช่น QF2-1 = คู่ที่ 2 ของรอบ QF แมตช์ที่ 1",
      },
    ],
  },
];

const en: GuideSection[] = [
  {
    title: "Event rankings",
    terms: [
      {
        id: "rank",
        term: "Rank",
        body: "The event's official qualification ranking. It decides who picks alliance partners first for eliminations.",
      },
      {
        id: "wlt",
        term: "W-L-T",
        body: "Qualification wins, losses and ties, e.g. 5-2-0. V5 only — VEX IQ teamwork has no win or loss.",
      },
      {
        id: "wp",
        term: "WP · AP · SP",
        body: "Tie-breakers, in order: WP (Win Points, from wins/ties) · AP (Autonomous Points, from winning the autonomous period) · SP (Strength of Schedule, how strong your opponents were).",
      },
      {
        id: "avg",
        term: "Average score (VEX IQ)",
        body: "VEX IQ is cooperative teamwork with no win or loss, so teams are ranked by their average qualification score.",
      },
    ],
  },
  {
    title: "Power ratings (from qualification scores)",
    terms: [
      {
        id: "opr",
        term: "OPR — offensive power",
        body: "An estimate of how many points this team adds to its own alliance per match. Scores belong to the whole alliance, so every match is combined to split out each team's share.",
        use: "Find the teams that really score, even if a weak schedule kept their rank low — useful for alliance selection.",
      },
      {
        id: "dpr",
        term: "DPR — points allowed",
        body: "An estimate of how many points the opposing alliance scores when this team plays. Lower is better (good defence or disruption).",
        use: "Spot strong defenders (V5 only).",
      },
      {
        id: "ccwm",
        term: "CCWM — winning margin",
        body: "OPR minus DPR: how many points per match this team swings in its alliance's favour, offence and defence in one number.",
        use: "The best single number for who helps win the most (V5 only).",
      },
      {
        id: "opr-note",
        term: "Good to know",
        body: "These are statistical estimates. Early in an event (few matches played) they jump around — trust them once teams have played 4–5 matches. V5 only: VEX IQ teams share one score, so a per-team share can't be split out — use the average instead.",
      },
    ],
  },
  {
    title: "Excellence Award criteria (VEX)",
    terms: [
      {
        id: "excellence",
        term: "Top 40% on all three",
        body: "1) qualification (alliance match) rankings, 2) overall Robot Skills rankings (driver + programming), 3) coding rankings (programming only) with a score above 0. Final qualification and skills rankings count (eliminations don't), e.g. 25 teams × 40% = top 10 (the app rounds up; the criteria don't say how to round).",
        use: "Open the Awards tab → Excellence watch to see which criteria our teams meet and how many skills points are missing.",
      },
      {
        id: "excellence-grade",
        term: "Events with several grade levels",
        body: "One Excellence Award: compare with every team at the event. Two grade-specific Excellence Awards: compare only with teams of the same grade.",
      },
      {
        id: "excellence-judged",
        term: "The judged part",
        body: "Beyond the numbers: an engineering notebook at or near the top (a Design Award contender), a strong interview, nominations for other judged awards and good conduct — the app can't check these.",
      },
    ],
  },
  {
    title: "Skills",
    terms: [
      {
        id: "skills",
        term: "Driver · Programming",
        body: "Skills runs are solo: Driver = driven by the team, Programming = the robot runs on its own code. Skills rank = best driver + best programming score.",
      },
      {
        id: "quota",
        term: "D 2/3 · P 1/3",
        body: "Attempts used out of the quota of 3 per type (most events allow 3).",
      },
    ],
  },
  {
    title: "Match names",
    terms: [
      { id: "q", term: "P · Q", body: "P = practice match · Q = qualification match, e.g. Q12." },
      {
        id: "elim",
        term: "R16 · QF · SF · F",
        body: "Eliminations: R16 = round of 16 · QF = quarterfinal · SF = semifinal · F = final. QF2-1 = quarterfinal pairing 2, match 1.",
      },
    ],
  },
];

export const GUIDE: Record<Lang, GuideSection[]> = { th, en };
