'use client';

/* FormSelect — dropdown เลือก 1 ค่า (aoo-techstack/ui/DROPDOWNS.md)
 * ต้นทาง: aoocommerce `components/ui/FormSelect.tsx`
 *
 * ⛔ ห้ามใช้ <select> ของเบราว์เซอร์ — แต่งสไตล์ไม่ได้ · มือถือหน้าตาคนละแบบ · ค้นหาไม่ได้
 *  - รายการยาวกว่า 7 = มีช่องค้นหาเอง (กติกาเดียวทุก dropdown — ผู้เรียกปิดไม่ได้)
 *  - คีย์บอร์ด: Enter/Space/↓ เปิด · ↑/↓ เลื่อน · Enter เลือก · Esc ปิด
 *  - วาดที่ body (FloatingPanel) — การ์ด/ตาราง/โมดัลตัดไม่ได้ · กว้างอย่างน้อยเท่าช่อง ขยายตามป้ายยาวสุด ≤420px
 *  - ตัวเลือก `disabled` = เห็นแต่กดไม่ได้ (ใส่เหตุผลใน subtitle) — ห้ามซ่อนทิ้ง
 *  - `clearLabel` = แถว "ทั้งหมด" บนสุด (ช่องกรอง)
 *  - สีเน้น = ตัวแปร CSS `--ui-accent` (default amber) — ตั้งที่ :root ของโปรเจกต์
 * deps: lucide-react · ./floating-panel · ./search-match
 *
 * <FormSelect value={status} onChange={setStatus} options={[{ id: 'a', label: 'เปิด' }]} />
 */

import { useState, useRef, useEffect, useCallback, type ReactNode } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import FloatingPanel from './floating-panel';
import { filterBySearch } from '@/lib/search-match';

export interface FormSelectOption {
  id: string;
  label: string;
  /** บรรทัดรองใต้ป้าย */
  subtitle?: string;
  icon?: ReactNode;
  /** ระดับย่อหน้าของรายการแบบต้นไม้ (0 = บนสุด) */
  level?: number;
  /** ป้ายในช่องเท่านั้น (รายการยังโชว์ label) เช่น breadcrumb "เสื้อผ้า > เสื้อยืด" */
  triggerLabel?: string;
  /** เห็นแต่กดไม่ได้ — ใส่เหตุผลไว้ใน subtitle */
  disabled?: boolean;
}

export type FormSelectSize = 'sm' | 'md' | 'lg';

/** ความสูงช่อง — ต้องเท่าปุ่มขนาดเดียวกัน (วางคู่ในแถบเครื่องมือแล้วตรงกัน) · md 42px = ช่องกรอกทั่วไป */
const TRIGGER_SIZE: Record<FormSelectSize, string> = {
  sm: 'h-8 text-sm',
  md: 'h-[42px] text-base',
  lg: 'h-11 text-base',
};

export interface FormSelectLabels {
  placeholder: string;
  searchPlaceholder: string;
  noResults: string;
}

export const DEFAULT_FORM_SELECT_LABELS: FormSelectLabels = {
  placeholder: '-- เลือก --',
  searchPlaceholder: 'ค้นหา...',
  noResults: 'ไม่พบผลลัพธ์',
};

export interface FormSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: FormSelectOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  /** ไอคอนซ้ายในช่อง */
  icon?: ReactNode;
  disabled?: boolean;
  size?: FormSelectSize;
  /** แถวล้างค่าบนสุด (เช่น "ทั้งหมด") */
  clearLabel?: string;
  /** ค่าที่ตั้งเมื่อเลือกแถวล้างค่า (default '') */
  clearValue?: string;
  /** กางทันทีที่ mount — ช่องแก้ค่าในตารางที่เพิ่งเปิดมาเพื่อเลือกโดยเฉพาะ */
  autoOpen?: boolean;
  /** รายการยาวกว่านี้มีช่องค้นหา (default 7) */
  searchAbove?: number;
  labels?: Partial<FormSelectLabels>;
  /** ตัวแปรธีมที่ต้องพกไป body */
  inheritVars?: readonly string[];
  className?: string;
}

const ACCENT_TEXT = 'text-[var(--ui-accent,#f59e0b)]';

export default function FormSelect({
  value,
  onChange,
  options,
  placeholder,
  searchPlaceholder,
  icon,
  disabled,
  size = 'md',
  clearLabel,
  clearValue = '',
  autoOpen = false,
  searchAbove = 7,
  labels: labelsProp,
  inheritVars,
  className = '',
}: FormSelectProps) {
  const L = { ...DEFAULT_FORM_SELECT_LABELS, ...labelsProp };
  // autoOpen = ค่าเริ่มต้นของ state ไปเลย ไม่ใช่ setOpen ใน effect
  const [open, setOpen] = useState(autoOpen);
  const [search, setSearch] = useState('');
  const [highlightIdx, setHighlightIdx] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const selected = options.find(o => o.id === value);
  const showSearch = options.length > searchAbove;
  const filtered = filterBySearch(options, search, o => [o.label, o.subtitle]);

  type Item = FormSelectOption & { isClear?: boolean };
  const allItems: Item[] = [];
  if (clearLabel && !search) allItems.push({ id: clearValue, label: clearLabel, isClear: true });
  filtered.forEach(o => allItems.push(o));

  const close = useCallback(() => {
    setOpen(false);
    setSearch('');
  }, []);

  useEffect(() => {
    if (!open || !showSearch) return;
    const id = setTimeout(() => searchRef.current?.focus(), 50);
    return () => clearTimeout(id);
  }, [open, showSearch]);

  // พิมพ์ค้น = ไฮไลต์แถวแรก (Enter เลือกได้เลย)
  const [prevSearch, setPrevSearch] = useState(search);
  if (prevSearch !== search) {
    setPrevSearch(search);
    setHighlightIdx(search ? 0 : -1);
  }

  useEffect(() => {
    if (highlightIdx < 0 || !listRef.current) return;
    listRef.current.querySelectorAll('[data-option]')[highlightIdx]?.scrollIntoView({ block: 'nearest' });
  }, [highlightIdx]);

  const handleSelect = useCallback((id: string) => {
    onChange(id);
    close();
  }, [onChange, close]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!open) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setHighlightIdx(prev => Math.min(prev + 1, allItems.length - 1));
        break;
      case 'ArrowUp':
        e.preventDefault();
        setHighlightIdx(prev => Math.max(prev - 1, 0));
        break;
      case 'Enter': {
        e.preventDefault();
        const item = allItems[highlightIdx];
        if (item && !item.disabled) handleSelect(item.id);
        break;
      }
      case 'Escape':
        e.preventDefault();
        close();
        break;
    }
  };

  // ช่องกรอง: เลือกค่าอื่นที่ไม่ใช่ "ทั้งหมด" = ขอบเข้มขึ้น
  const isActive = clearLabel && value !== clearValue;

  return (
    // onKeyDown อยู่ที่กล่องแม่ — event จากช่องค้นหาใน portal ก็ bubble มาตาม React tree
    <div className={`relative ${className}`} ref={containerRef} onKeyDown={handleKeyDown}>
      <button
        type="button"
        onClick={() => {
          if (disabled) return;
          setOpen(!open);
          setSearch('');
          setHighlightIdx(-1);
        }}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`flex w-full items-center gap-2 rounded-lg border bg-card px-3 text-left transition-colors ${TRIGGER_SIZE[size]} ${
          open
            ? 'border-ring ring-2 ring-ring/40'
            : isActive
              ? 'border-ring'
              : 'border-input hover:border-ring'
        } ${disabled ? 'cursor-not-allowed opacity-50' : ''}`}
      >
        {/* ห่อไอคอนเป็นกล่อง flex — <img>/<svg> inline มีช่องว่างใต้ตัว ดูไม่ตรงกลางกับข้อความ */}
        {icon && <span className="flex flex-shrink-0 items-center leading-none text-muted-foreground [&>img]:block [&>svg]:block">{icon}</span>}
        {selected?.icon && <span className="flex flex-shrink-0 items-center leading-none [&>img]:block [&>svg]:block">{selected.icon}</span>}
        <span className={`flex-1 truncate ${selected ? 'text-foreground' : 'text-muted-foreground'}`}>
          {selected?.triggerLabel || selected?.label || (clearLabel && value === clearValue ? clearLabel : placeholder ?? L.placeholder)}
        </span>
        <ChevronDown className={`h-4 w-4 flex-shrink-0 text-muted-foreground transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      <FloatingPanel
        open={open}
        anchorRef={containerRef}
        onDismiss={close}
        matchWidth="min"
        maxWidth={420}
        scroll="inner"
        stopPropagation={false}
        inheritVars={inheritVars}
        role="listbox"
        className="flex w-max flex-col overflow-hidden rounded-lg border border-border bg-card shadow-lg"
      >
        {showSearch && (
          <div className="flex-shrink-0 border-b border-border px-2 py-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                ref={searchRef}
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder={searchPlaceholder ?? L.searchPlaceholder}
                // text-base (16px) — เล็กกว่านี้ iOS ซูมจอเองตอนโฟกัส
                className="w-full rounded-md border border-border bg-muted py-1.5 pl-8 pr-3 text-base text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-[var(--ui-accent,#f59e0b)]"
              />
            </div>
          </div>
        )}

        <div ref={listRef} className="max-h-[240px] min-h-0 overflow-y-auto overscroll-contain py-1">
          {allItems.map((o, idx) => {
            const level = o.isClear ? 0 : o.level || 0;
            const isSel = o.id === value;
            return (
              <button
                key={o.isClear ? '__clear__' : o.id}
                data-option
                type="button"
                role="option"
                aria-selected={isSel}
                onClick={() => { if (!o.disabled) handleSelect(o.id); }}
                disabled={o.disabled}
                style={level > 0 ? { paddingLeft: `${16 + level * 20}px` } : undefined}
                // hover = CSS ล้วน (ไม่ setState ทุก mouseenter — ไม่ re-render ทั้งรายการ) · คีย์บอร์ดใช้ highlightIdx
                className={`flex w-full items-center gap-2.5 px-4 py-2 pr-8 text-base transition-colors hover:bg-muted ${
                  idx === highlightIdx ? 'bg-muted' : ''
                } ${
                  o.disabled
                    ? 'cursor-not-allowed text-muted-foreground/50 hover:bg-transparent'
                    : isSel
                      ? `${ACCENT_TEXT} font-medium`
                      : 'text-foreground'
                }`}
              >
                {level > 0 && <span className="flex-shrink-0 select-none text-muted-foreground/50">└</span>}
                {o.icon && <span className="flex flex-shrink-0 items-center leading-none [&>img]:block [&>svg]:block">{o.icon}</span>}
                {/* กล่อง w-max = กว้างตามป้ายยาวสุดจนชนเพดาน แล้วค่อยตัดบรรทัด — ⛔ ห้าม nowrap (มือถือป้ายยาวโดนตัดหาย) */}
                <div className="flex-1 text-left">
                  <div>{o.label}</div>
                  {o.subtitle && <div className="text-xs text-muted-foreground">{o.subtitle}</div>}
                </div>
                {isSel && <Check className={`h-4 w-4 flex-shrink-0 ${ACCENT_TEXT}`} />}
              </button>
            );
          })}
          {allItems.length === 0 && (
            <div className="px-3 py-4 text-center text-base text-muted-foreground">{L.noResults}</div>
          )}
        </div>
      </FloatingPanel>
    </div>
  );
}
