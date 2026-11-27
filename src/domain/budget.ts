import type { Bucket, Category, FixedExpense, MonthKey, PlanTemplate, Space, Transaction } from './types';

export const CATEGORIES: Record<Category, { name: string }> = {
  super: { name: 'Súper' },
  comida: { name: 'Comida' },
  transporte: { name: 'Transporte' },
  cuentas: { name: 'Cuentas' },
  ocio: { name: 'Ocio' },
  salud: { name: 'Salud' },
  otros: { name: 'Otros' },
};

export const TEMPLATES: Record<Exclude<PlanTemplate, 'personalizado'>, { label: string; buckets: Bucket[] }> = {
  pareja: { label: '20 / 20 / 60', buckets: [{ name: 'Plata propia', pct: 20 }, { name: 'Mancomunada', pct: 20 }, { name: 'Ahorro', pct: 60 }] },
  '503020': { label: '50 / 30 / 20', buckets: [{ name: 'Necesidades', pct: 50 }, { name: 'Gustos', pct: 30 }, { name: 'Ahorro', pct: 20 }] },
};

export const inMonth = (date: string, m: MonthKey) => date.startsWith(m);

export const fixedAmountFor = (f: FixedExpense, m: MonthKey) => f.payments[m] ?? f.amount;

export const isPaid = (f: FixedExpense, m: MonthKey) => m in f.payments;

export function monthTransactions(space: Space, m: MonthKey): Transaction[] {
  return space.transactions.filter((t) => inMonth(t.date, m));
}

export interface MonthSummary {
  income: number;
  fixed: number;
  spent: number;
  /** Ingresos menos gastos fijos: lo que se reparte con el plan. */
  surplus: number;
  /** Lo que queda para gastar este mes. */
  available: number;
  /** Sobrante de cada persona, después de pagar su parte de los fijos. */
  perMember: { id: string; name: string; income: number; fixedShare: number; surplus: number }[];
  byCategory: Partial<Record<Category, number>>;
}

/** Parte de cada persona en lo compartido, proporcional a lo que gana (o igual si nadie tiene sueldo). */
export function shares(space: Space): Record<string, number> {
  const total = space.members.reduce((s, m) => s + m.income, 0);
  return Object.fromEntries(
    space.members.map((m) => [m.id, total > 0 ? m.income / total : 1 / space.members.length]),
  );
}

export function summarize(space: Space, m: MonthKey): MonthSummary {
  const share = shares(space);
  const income = space.members.reduce((s, x) => s + x.income, 0);
  const fixed = space.fixed.reduce((s, f) => s + fixedAmountFor(f, m), 0);
  const txs = monthTransactions(space, m);
  const spent = txs.reduce((s, t) => s + t.amount, 0);
  const byCategory: MonthSummary['byCategory'] = {};
  for (const t of txs) byCategory[t.category] = (byCategory[t.category] ?? 0) + t.amount;
  const surplus = income - fixed;
  return {
    income,
    fixed,
    spent,
    surplus,
    available: surplus - spent,
    perMember: space.members.map((x) => ({
      id: x.id,
      name: x.name,
      income: x.income,
      fixedShare: fixed * share[x.id],
      surplus: x.income - fixed * share[x.id],
    })),
    byCategory,
  };
}

/**
 * Saldo acumulado de cada persona por gastos variables: positivo si adelantó plata,
 * negativo si debe. Cada gasto se reparte según lo que gana cada uno.
 */
export function balances(space: Space): Record<string, number> {
  const share = shares(space);
  const bal: Record<string, number> = Object.fromEntries(space.members.map((m) => [m.id, 0]));
  for (const t of space.transactions) {
    if (!(t.paidBy in bal)) continue;
    bal[t.paidBy] += t.amount;
    for (const m of space.members) bal[m.id] -= t.amount * share[m.id];
  }
  for (const tr of space.transfers) {
    if (tr.from in bal) bal[tr.from] += tr.amount;
    if (tr.to in bal) bal[tr.to] -= tr.amount;
  }
  return bal;
}

/** Pagos mínimos que dejan a todos a mano. */
export function settleUp(bal: Record<string, number>): { from: string; to: string; amount: number }[] {
  const debtors = Object.entries(bal).filter(([, v]) => v < -1).map(([k, v]) => [k, -v] as [string, number]);
  const creditors = Object.entries(bal).filter(([, v]) => v > 1).map(([k, v]) => [k, v] as [string, number]);
  debtors.sort((a, b) => b[1] - a[1]);
  creditors.sort((a, b) => b[1] - a[1]);
  const out: { from: string; to: string; amount: number }[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const x = Math.min(debtors[i][1], creditors[j][1]);
    out.push({ from: debtors[i][0], to: creditors[j][0], amount: Math.round(x) });
    debtors[i][1] -= x;
    creditors[j][1] -= x;
    if (debtors[i][1] < 1) i++;
    if (creditors[j][1] < 1) j++;
  }
  return out;
}

export function planTotal(buckets: Bucket[]) {
  return buckets.reduce((s, b) => s + b.pct, 0);
}
