import type { Space } from '@/domain/types';

/**
 * Traduce un cambio en un espacio (antes → después) a operaciones sobre las tablas de Supabase.
 * Es una función pura: no toca la red, así se puede probar sola.
 */

export type Table =
  | 'spaces'
  | 'space_members'
  | 'fixed_expenses'
  | 'fixed_payments'
  | 'transactions'
  | 'transfers'
  | 'goals'
  | 'shopping_items';

export type Row = Record<string, unknown>;

export type Op =
  | { kind: 'insert'; table: Table; rows: Row[] }
  | { kind: 'upsert'; table: Table; rows: Row[]; onConflict: string }
  | { kind: 'update'; table: Table; values: Row; match: Row }
  | { kind: 'delete'; table: Table; match: Row };

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Recorta textos al largo máximo que acepta la base de datos; un texto vacío queda como "Sin nombre". */
const clip = (s: string, max: number) => s.trim().slice(0, max) || 'Sin nombre';

/** Filas nuevas o modificadas, y claves de las eliminadas, comparando por clave. */
function changes<T>(prev: T[], next: T[], key: (x: T) => string) {
  const before = new Map(prev.map((x) => [key(x), x]));
  const after = new Map(next.map((x) => [key(x), x]));
  const changed = next.filter((x) => !same(before.get(key(x)), x));
  const removed = prev.filter((x) => !after.has(key(x)));
  return { changed, removed };
}

/**
 * @param prev  estado ya guardado (null si el espacio es nuevo)
 * @param next  estado actual
 * @param me    id de la cuenta conectada; en un espacio nuevo, el primer miembro queda vinculado a ella como dueño
 */
export function diffSpace(prev: Space | null, next: Space, me: string): Op[] {
  const ops: Op[] = [];
  const later: Op[] = []; // borrados: van al final, de hijos a padres
  const sid = next.id;
  const isNew = prev === null;
  const p: Space = prev ?? { ...next, members: [], fixed: [], transactions: [], transfers: [], goals: [], shopping: [] };

  if (isNew) {
    ops.push({ kind: 'insert', table: 'spaces', rows: [{ id: sid, kind: next.kind, plan: next.plan, challenges: next.challenges, created_by: me }] });
  } else if (!same(p.plan, next.plan) || !same(p.challenges, next.challenges) || p.kind !== next.kind) {
    ops.push({ kind: 'update', table: 'spaces', values: { kind: next.kind, plan: next.plan, challenges: next.challenges }, match: { id: sid } });
  }

  // Miembros. En un espacio nuevo, el dueño se inserta solo y primero: las reglas de acceso
  // exigen que ya sea miembro para poder agregar a los demás.
  const memberRow = (m: Space['members'][number]) => ({ id: m.id, space_id: sid, name: clip(m.name, 60), income: m.income });
  const comparable = (list: Space['members']) => list.map(({ id, name, income }) => ({ id, name: clip(name, 60), income }));
  const members = changes(comparable(p.members), comparable(next.members), (m) => m.id);
  if (isNew && next.members.length) {
    const [owner, ...rest] = next.members;
    ops.push({ kind: 'insert', table: 'space_members', rows: [{ ...memberRow(owner), user_id: me, role: 'owner' }] });
    if (rest.length) ops.push({ kind: 'upsert', table: 'space_members', rows: rest.map(memberRow), onConflict: 'id' });
  } else if (members.changed.length) {
    ops.push({ kind: 'upsert', table: 'space_members', rows: members.changed.map((m) => ({ ...m, space_id: sid })), onConflict: 'id' });
  }
  for (const m of members.removed) later.push({ kind: 'delete', table: 'space_members', match: { id: m.id } });

  // Gastos fijos y sus pagos por mes.
  const fixedRow = (f: Space['fixed'][number]) => ({ id: f.id, space_id: sid, name: clip(f.name, 80), amount: f.amount, due_day: f.dueDay });
  const fixed = changes(p.fixed.map(fixedRow), next.fixed.map(fixedRow), (f) => f.id);
  if (fixed.changed.length) ops.push({ kind: 'upsert', table: 'fixed_expenses', rows: fixed.changed, onConflict: 'id' });
  const payments = (list: Space['fixed']) => list.flatMap((f) => Object.entries(f.payments).map(([month, amount]) => ({ fixed_id: f.id, month, amount })));
  const pay = changes(payments(p.fixed), payments(next.fixed), (x) => `${x.fixed_id}|${x.month}`);
  if (pay.changed.length) ops.push({ kind: 'upsert', table: 'fixed_payments', rows: pay.changed, onConflict: 'fixed_id,month' });
  const removedFixed = new Set(fixed.removed.map((f) => f.id));
  for (const x of pay.removed) if (!removedFixed.has(x.fixed_id)) later.push({ kind: 'delete', table: 'fixed_payments', match: { fixed_id: x.fixed_id, month: x.month } });

  // Movimientos, pagos entre personas y metas.
  const txRow = (t: Space['transactions'][number]) => ({ id: t.id, space_id: sid, date: t.date, title: clip(t.title, 120), category: t.category, amount: t.amount, paid_by: t.paidBy, source: t.source });
  const tx = changes(p.transactions.map(txRow), next.transactions.map(txRow), (t) => t.id);
  if (tx.changed.length) ops.push({ kind: 'upsert', table: 'transactions', rows: tx.changed, onConflict: 'id' });
  for (const t of tx.removed) later.unshift({ kind: 'delete', table: 'transactions', match: { id: t.id } });

  const trRow = (t: Space['transfers'][number]) => ({ id: t.id, space_id: sid, date: t.date, from_member: t.from, to_member: t.to, amount: t.amount });
  const tr = changes(p.transfers.map(trRow), next.transfers.map(trRow), (t) => t.id);
  if (tr.changed.length) ops.push({ kind: 'upsert', table: 'transfers', rows: tr.changed, onConflict: 'id' });
  for (const t of tr.removed) later.unshift({ kind: 'delete', table: 'transfers', match: { id: t.id } });

  const goalRow = (g: Space['goals'][number]) => ({ id: g.id, space_id: sid, name: clip(g.name, 80), target: g.target, saved: g.saved, deadline: g.deadline });
  const goals = changes(p.goals.map(goalRow), next.goals.map(goalRow), (g) => g.id);
  if (goals.changed.length) ops.push({ kind: 'upsert', table: 'goals', rows: goals.changed, onConflict: 'id' });
  for (const g of goals.removed) later.unshift({ kind: 'delete', table: 'goals', match: { id: g.id } });

  // Lista de compras.
  const shopRow = (i: Space['shopping'][number]) => ({ space_id: sid, product_key: i.key, qty: i.qty });
  const shop = changes(p.shopping.map(shopRow), next.shopping.map(shopRow), (i) => i.product_key);
  if (shop.changed.length) ops.push({ kind: 'upsert', table: 'shopping_items', rows: shop.changed, onConflict: 'space_id,product_key' });
  for (const i of shop.removed) later.unshift({ kind: 'delete', table: 'shopping_items', match: { space_id: sid, product_key: i.product_key } });

  // Gastos fijos eliminados: sus pagos se borran en cascada.
  for (const f of fixed.removed) later.push({ kind: 'delete', table: 'fixed_expenses', match: { id: f.id } });

  // Los miembros se borran al final porque los movimientos los referencian.
  later.sort((a, b) => Number(a.table === 'space_members') - Number(b.table === 'space_members'));
  return [...ops, ...later];
}
