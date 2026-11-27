import type { Category, Challenges, Space, SpaceKind, Transaction } from '@/domain/types';

/** Filas tal como las devuelve Supabase. */
export interface DbRows {
  spaces: { id: string; kind: SpaceKind; plan: Space['plan']; challenges: Challenges; created_at: string }[];
  space_members: { id: string; space_id: string; user_id: string | null; name: string; income: number; created_at: string; role: string }[];
  fixed_expenses: { id: string; space_id: string; name: string; amount: number; due_day: number }[];
  fixed_payments: { fixed_id: string; month: string; amount: number }[];
  transactions: { id: string; space_id: string; date: string; title: string; category: Category; amount: number; paid_by: string; source: Transaction['source'] }[];
  transfers: { id: string; space_id: string; date: string; from_member: string; to_member: string; amount: number }[];
  goals: { id: string; space_id: string; name: string; target: number; saved: number; deadline: string }[];
  shopping_items: { space_id: string; product_key: string; qty: number }[];
}

const DEFAULT_CHALLENGES: Challenges = { noDeliverySince: null, roundUpSince: null, roundUpMoved: 0 };

const byCreated = <T extends { created_at: string }>(a: T, b: T) => a.created_at.localeCompare(b.created_at);

/** Arma los espacios de la app a partir de las filas de cada tabla. */
export function rowsToSpaces(db: DbRows): Space[] {
  return [...db.spaces].sort(byCreated).map((s) => {
    const members = db.space_members
      .filter((m) => m.space_id === s.id)
      // El dueño primero y luego en orden de creación, para que el orden sea estable.
      .sort((a, b) => Number(b.role === 'owner') - Number(a.role === 'owner') || byCreated(a, b))
      .map((m) => ({ id: m.id, name: m.name, income: Number(m.income), userId: m.user_id }));
    const fixed = db.fixed_expenses
      .filter((f) => f.space_id === s.id)
      .sort((a, b) => a.due_day - b.due_day || a.name.localeCompare(b.name))
      .map((f) => ({
        id: f.id,
        name: f.name,
        amount: Number(f.amount),
        dueDay: f.due_day,
        payments: Object.fromEntries(db.fixed_payments.filter((p) => p.fixed_id === f.id).map((p) => [p.month, Number(p.amount)])),
      }));
    const shopping = db.shopping_items.filter((i) => i.space_id === s.id).map((i) => ({ key: i.product_key, qty: i.qty }));
    return {
      id: s.id,
      kind: s.kind,
      members,
      fixed,
      transactions: db.transactions
        .filter((t) => t.space_id === s.id)
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((t) => ({ id: t.id, date: t.date, title: t.title, category: t.category, amount: Number(t.amount), paidBy: t.paid_by, source: t.source })),
      transfers: db.transfers
        .filter((t) => t.space_id === s.id)
        .map((t) => ({ id: t.id, date: t.date, from: t.from_member, to: t.to_member, amount: Number(t.amount) })),
      plan: s.plan,
      goals: db.goals
        .filter((g) => g.space_id === s.id)
        .map((g) => ({ id: g.id, name: g.name, target: Number(g.target), saved: Number(g.saved), deadline: g.deadline })),
      shopping,
      challenges: { ...DEFAULT_CHALLENGES, ...(s.challenges as Partial<Challenges>) },
    };
  });
}
