import type { MonthKey } from './types';

const CLP = new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 });

export const fmt = (n: number) => CLP.format(Math.round(n));

/** Lee montos escritos como "12.345", "$12.345", "-12.345" o "(12.345)". */
export function parseAmount(v: unknown): number {
  if (typeof v === 'number') return v;
  const s = String(v ?? '').trim();
  if (!s) return NaN;
  const negative = /^-|\(.*\)$/.test(s);
  const n = Number(s.replace(/[^\d,]/g, '').replace(',', '.'));
  return negative ? -n : n;
}

const pad = (n: number) => String(n).padStart(2, '0');

export const monthKey = (d: Date): MonthKey => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
export const dateKey = (d: Date) => `${monthKey(d)}-${pad(d.getDate())}`;

export function shiftMonth(m: MonthKey, delta: number): MonthKey {
  const [y, mo] = m.split('-').map(Number);
  return monthKey(new Date(y, mo - 1 + delta, 1));
}

export function daysInMonth(m: MonthKey): number {
  const [y, mo] = m.split('-').map(Number);
  return new Date(y, mo, 0).getDate();
}

export function monthsBetween(from: MonthKey, to: MonthKey): number {
  const [y1, m1] = from.split('-').map(Number);
  const [y2, m2] = to.split('-').map(Number);
  return (y2 - y1) * 12 + (m2 - m1);
}

export function monthLabel(m: MonthKey, style: 'long' | 'short' = 'long'): string {
  const [y, mo] = m.split('-').map(Number);
  const s = new Date(y, mo - 1, 1).toLocaleDateString('es-CL', { month: style, year: 'numeric' });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export const newId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2);
