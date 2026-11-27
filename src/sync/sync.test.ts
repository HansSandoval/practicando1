import { describe, expect, it } from 'vitest';
import { newSpace } from '@/domain/factory';
import type { Space } from '@/domain/types';
import { diffSpace, type Op } from './diff';
import { rowsToSpaces, type DbRows } from './mapping';

const ME = 'user-me';

function base(): Space {
  const s = newSpace('pareja', [{ name: 'Hans', income: 550000 }, { name: 'Deylin', income: 850000 }]);
  s.shopping = [{ key: 'leche', qty: 2 }];
  return s;
}

const tables = (ops: Op[]) => ops.map((o) => `${o.kind}:${o.table}`);

describe('diffSpace', () => {
  it('creates a new space with its owner first, then the rest', () => {
    const s = base();
    const ops = diffSpace(null, s, ME);
    expect(tables(ops)).toEqual(['insert:spaces', 'insert:space_members', 'upsert:space_members', 'upsert:shopping_items']);
    expect(ops[0]).toMatchObject({ rows: [{ id: s.id, created_by: ME, kind: 'pareja' }] });
    expect(ops[1]).toMatchObject({ rows: [{ id: s.members[0].id, user_id: ME, role: 'owner' }] });
    expect((ops[2] as { rows: unknown[] }).rows).toEqual([{ id: s.members[1].id, space_id: s.id, name: 'Deylin', income: 850000 }]);
  });

  it('produces no operations when nothing changed', () => {
    const s = base();
    expect(diffSpace(structuredClone(s), s, ME)).toEqual([]);
  });

  it('only sends what changed', () => {
    const prev = base();
    const next = structuredClone(prev);
    next.members[1].income = 900000;
    next.transactions.push({ id: 't1', date: '2026-11-03', title: 'Lider', category: 'super', amount: 5000, paidBy: next.members[0].id, source: 'manual' });
    next.plan.buckets[0].pct = 30;
    const ops = diffSpace(prev, next, ME);
    expect(tables(ops)).toEqual(['update:spaces', 'upsert:space_members', 'upsert:transactions']);
    expect(ops[2]).toMatchObject({ rows: [{ id: 't1', paid_by: next.members[0].id, amount: 5000 }] });
  });

  it('handles fixed expense payments and deletions in a safe order', () => {
    const prev = base();
    prev.fixed = [{ id: 'f1', name: 'Luz', amount: 35000, dueDay: 28, payments: { '2026-10': 36000 } }, { id: 'f2', name: 'Agua', amount: 18000, dueDay: 29, payments: { '2026-10': 18000 } }];
    prev.transactions = [{ id: 't1', date: '2026-11-03', title: 'x', category: 'otros', amount: 1, paidBy: prev.members[1].id, source: 'manual' }];
    const next = structuredClone(prev);
    next.fixed[0].payments['2026-11'] = 42000; // nuevo pago
    delete next.fixed[0].payments['2026-10']; // pago desmarcado
    next.fixed = next.fixed.filter((f) => f.id !== 'f2'); // gasto fijo eliminado (sus pagos caen en cascada)
    next.transactions = [];
    next.members = next.members.slice(0, 1);
    const ops = diffSpace(prev, next, ME);
    expect(tables(ops)).toEqual([
      'upsert:fixed_payments',
      'delete:transactions',
      'delete:fixed_payments',
      'delete:fixed_expenses',
      'delete:space_members',
    ]);
    expect(ops[2]).toMatchObject({ match: { fixed_id: 'f1', month: '2026-10' } });
  });

  it('tracks shopping list items by product', () => {
    const prev = base();
    const next = structuredClone(prev);
    next.shopping = [{ key: 'leche', qty: 3 }, { key: 'pan', qty: 1 }];
    const ops = diffSpace(prev, next, ME);
    expect(ops).toEqual([{ kind: 'upsert', table: 'shopping_items', onConflict: 'space_id,product_key', rows: [
      { space_id: prev.id, product_key: 'leche', qty: 3 },
      { space_id: prev.id, product_key: 'pan', qty: 1 },
    ] }]);
    const removed = diffSpace(next, prev, ME).filter((o) => o.kind === 'delete');
    expect(removed).toEqual([{ kind: 'delete', table: 'shopping_items', match: { space_id: prev.id, product_key: 'pan' } }]);
  });
});

describe('rowsToSpaces', () => {
  it('rebuilds a space so that diffing it against itself is a no-op', () => {
    const db: DbRows = {
      spaces: [{ id: 's1', kind: 'pareja', plan: { template: 'pareja', buckets: [{ name: 'Ahorro', pct: 100 }] }, challenges: { noDeliverySince: null, roundUpSince: null, roundUpMoved: 0 }, created_at: '2026-11-01' }],
      space_members: [
        { id: 'm2', space_id: 's1', user_id: null, name: 'Deylin', income: 850000, created_at: '2026-11-01T00:00:02', role: 'member' },
        { id: 'm1', space_id: 's1', user_id: ME, name: 'Hans', income: 550000, created_at: '2026-11-01T00:00:01', role: 'owner' },
      ],
      fixed_expenses: [{ id: 'f1', space_id: 's1', name: 'Luz', amount: 35000, due_day: 28 }],
      fixed_payments: [{ fixed_id: 'f1', month: '2026-11', amount: 42000 }],
      transactions: [{ id: 't1', space_id: 's1', date: '2026-11-03', title: 'Lider', category: 'super', amount: 5000, paid_by: 'm1', source: 'import' }],
      transfers: [],
      goals: [{ id: 'g1', space_id: 's1', name: 'Viaje', target: 1000000, saved: 100000, deadline: '2027-02' }],
      shopping_items: [{ space_id: 's1', product_key: 'leche', qty: 2 }],
    };
    const [s] = rowsToSpaces(db);
    expect(s.members.map((m) => m.name)).toEqual(['Hans', 'Deylin']);
    expect(s.members[0].userId).toBe(ME);
    expect(s.fixed[0].payments).toEqual({ '2026-11': 42000 });
    expect(s.transactions[0].paidBy).toBe('m1');
    expect(diffSpace(structuredClone(s), s, ME)).toEqual([]);
  });
});
