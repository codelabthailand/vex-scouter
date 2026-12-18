/* search-match — ตัวค้นกลางฝั่ง client ของ dropdown ที่ค้นได้ (aoo-techstack/ui/DROPDOWNS.md)
 * ต้นทาง: aoocommerce `lib/search.ts` (ส่วน client — ฝั่ง SQL `search_matches()` ดูในเอกสาร)
 *
 * กติกา: ตัดคำด้วยช่องว่าง · ไม่สนตัวพิมพ์เล็ก/ใหญ่ · เลขยกกำลัง/ห้อย = เลขปกติ (YOYO⁵ = yoyo5) ·
 * ขีดระหว่างตัวเลขหายไป (06-5589-5549 = 0655895549) · ทุกคำต้องเจอที่ไหนก็ได้ในแถว (สลับลำดับได้)
 *   "gb pockit" เจอ "GB - รถเข็นเด็ก … Pockit+" · "สมชาย 0812" เจอลูกค้าชื่อสมชายเบอร์ 0812…
 * ⛔ ห้ามเขียน `.toLowerCase().includes(q)` กับช่องค้นหาเอง — ใช้ matchesSearch / filterBySearch
 * ⛔ ถ้าโปรเจกต์มีค้นฝั่ง DB ด้วย กติกาสองฝั่งต้องตรงกัน (ไม่งั้น DB หาเจอแต่ตัวกรองในเครื่องตัดทิ้ง)
 */

export type SearchField = string | number | null | undefined;

const SUPER_SUB_DIGITS = '⁰¹²³⁴⁵⁶⁷⁸⁹₀₁₂₃₄₅₆₇₈₉';
const SUPER_SUB_RE = /[⁰¹²³⁴⁵⁶⁷⁸⁹₀₁₂₃₄₅₆₇₈₉]/g;

/** ข้อความในแบบที่ตัวค้นเทียบ: ตัวเล็ก · เลขยก/ห้อย → เลขปกติ · ตัดขีดระหว่างตัวเลข */
export function foldSearchText(s: string): string {
  return s.toLowerCase()
    .replace(SUPER_SUB_RE, c => String(SUPER_SUB_DIGITS.indexOf(c) % 10))
    .replace(/([0-9])-(?=[0-9])/g, '$1');
}

/** คำค้น → รายการคำ (ไม่มีคำว่าง) */
export function searchTokens(q: string | null | undefined): string[] {
  return foldSearchText(q ?? '').trim().split(/\s+/).filter(Boolean);
}

/** ทุกคำของ `q` อยู่ในข้อมูลชุดนี้ไหม · คำค้นว่าง = true */
export function matchesSearch(fields: SearchField | readonly SearchField[], q: string | null | undefined): boolean {
  const tokens = searchTokens(q);
  if (tokens.length === 0) return true;
  const hay = (Array.isArray(fields) ? fields : [fields]).filter(f => f != null && f !== '').join(' ');
  const folded = foldSearchText(hay);
  return tokens.every(t => folded.includes(t));
}

/** กรองรายการด้วยคำค้น — `fieldsOf` คืนช่องที่ค้นได้ของแต่ละแถว */
export function filterBySearch<T>(rows: readonly T[], q: string | null | undefined, fieldsOf: (row: T) => readonly SearchField[]): T[] {
  if (searchTokens(q).length === 0) return [...rows];
  return rows.filter(r => matchesSearch(fieldsOf(r), q));
}
