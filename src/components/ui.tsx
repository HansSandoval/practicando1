'use client';

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { CATEGORIES } from '@/domain/budget';
import { monthLabel, shiftMonth } from '@/domain/money';
import type { Bucket, Category, MonthKey } from '@/domain/types';

const PATHS: Record<string, ReactNode> = {
  cart: <><path d="M3 4h2l2.4 11.2a1 1 0 0 0 1 .8h9.2a1 1 0 0 0 1-.8L20 8H6" /><circle cx="9" cy="20" r="1.4" /><circle cx="17" cy="20" r="1.4" /></>,
  food: <path d="M7 3v8a2 2 0 0 0 2 2v8M11 3v6M3 3v6a4 4 0 0 0 4 4M17 21V3c2.5 1 4 3.5 4 7h-4" />,
  car: <><path d="M5 17h14M6 17v2M18 17v2M4 13l2-6h12l2 6v4H4z" /><circle cx="8" cy="14" r=".8" /><circle cx="16" cy="14" r=".8" /></>,
  bolt: <path d="M13 2 4 14h7l-1 8 9-12h-7z" />,
  star: <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" />,
  health: <path d="M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7z" />,
  dots: <><circle cx="5" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="19" cy="12" r="1.6" /></>,
  home: <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  list: <path d="M4 6h16M4 12h16M4 18h10" />,
  plus: <path d="M12 5v14M5 12h14" />,
  pie: <><circle cx="12" cy="12" r="9" /><path d="M12 3v9l6.5 6.2" /></>,
  spark: <path d="M12 3l2.2 5.3L20 9l-4.4 3.8L17 18.5 12 15.6 7 18.5l1.4-5.7L4 9l5.8-.7z" />,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></>,
  heart: <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />,
  upload: <path d="M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />,
  gear: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>,
};

export function Icon({ name, size = 20 }: { name: keyof typeof PATHS | string; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[name]}
    </svg>
  );
}

const CAT_ICON: Record<Category, string> = { super: 'cart', comida: 'food', transporte: 'car', cuentas: 'bolt', ocio: 'star', salud: 'health', otros: 'dots' };
export const catColor = (c: Category) => `var(--c-${c})`;

export function CatIcon({ category }: { category: Category }) {
  return (
    <span className="ico" style={{ ['--cc' as string]: catColor(category) }} aria-hidden="true">
      <Icon name={CAT_ICON[category]} />
    </span>
  );
}

export const catName = (c: Category) => CATEGORIES[c].name;

const AVATAR_COLORS = ['#2563eb', '#db2777', '#d97706', '#059669', '#7c3aed', '#0891b2'];
export function Avatar({ name, index }: { name: string; index: number }) {
  return (
    <span className="avatar" style={{ ['--av' as string]: AVATAR_COLORS[index % AVATAR_COLORS.length] }} aria-hidden="true">
      {name.charAt(0).toUpperCase() || '?'}
    </span>
  );
}

export const BUCKET_COLORS = ['var(--space)', 'var(--good)', 'var(--c-ocio)', 'var(--c-salud)', 'var(--c-cuentas)'];

export function Donut({ buckets }: { buckets: Bucket[] }) {
  const r = 40;
  const C = 2 * Math.PI * r;
  const arcs = buckets.map((b, i) => ({
    len: (b.pct / 100) * C,
    start: buckets.slice(0, i).reduce((sum, x) => sum + (x.pct / 100) * C, 0),
  }));
  return (
    <svg viewBox="0 0 108 108" role="img" aria-label={`Reparto: ${buckets.map((b) => `${b.name} ${b.pct}%`).join(', ')}`}>
      <circle cx="54" cy="54" r={r} fill="none" stroke="var(--surface-2)" strokeWidth="16" />
      {arcs.map((a, i) => (
        <circle key={i} cx="54" cy="54" r={r} fill="none" stroke={BUCKET_COLORS[i % BUCKET_COLORS.length]} strokeWidth="16"
          strokeDasharray={`${Math.max(a.len - 2, 0)} ${C}`} strokeDashoffset={-a.start} transform="rotate(-90 54 54)" />
      ))}
    </svg>
  );
}

export function MonthNav({ month, onChange, max }: { month: MonthKey; onChange: (m: MonthKey) => void; max: MonthKey }) {
  return (
    <div className="month-nav">
      <button type="button" onClick={() => onChange(shiftMonth(month, -1))} aria-label="Mes anterior">‹</button>
      <span>{monthLabel(month)}</span>
      <button type="button" onClick={() => onChange(shiftMonth(month, 1))} disabled={month >= max} aria-label="Mes siguiente">›</button>
    </div>
  );
}

/** Campo de monto en pesos: muestra "$12.345" y entrega el número. */
export function MoneyInput({ value, onChange, className = 'input', ...rest }: { value: number; onChange: (n: number) => void; className?: string } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  return (
    <input
      {...rest}
      className={className}
      inputMode="numeric"
      autoComplete="off"
      value={value ? new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 }).format(value) : ''}
      onChange={(e) => onChange(Number(e.target.value.replace(/\D/g, '')) || 0)}
    />
  );
}

/* ---------- Avisos ---------- */
const ToastContext = createContext<(msg: string) => void>(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const show = useCallback((m: string) => {
    setMsg(m);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMsg(null), 2200);
  }, []);
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div role="status" aria-live="polite">{msg && <div className="toast">{msg}</div>}</div>
    </ToastContext.Provider>
  );
}

export function Sheet({ onClose, label, children }: { onClose: () => void; label: string; children: ReactNode }) {
  return (
    <>
      <div className="sheet-bg" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true" aria-label={label} onKeyDown={(e) => e.key === 'Escape' && onClose()}>
        <div className="grab" />
        {children}
      </div>
    </>
  );
}
