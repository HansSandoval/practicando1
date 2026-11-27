import { describe, expect, it } from 'vitest';
import { balances, settleUp, shares, summarize } from './budget';
import { newSpace } from './factory';
import { compareList, price, STORES } from './grocery';
import { categorize, parseCSV, parseDate, rowsToExpenses } from './importer';
import { insights, monthlyForGoal, noDeliveryProgress, roundUpPending } from './insights';
import { parseAmount, shiftMonth } from './money';
import type { Space } from './types';

const M = '2026-11';

function couple(): Space {
  const s = newSpace('pareja', [{ name: 'Hans', income: 550000 }, { name: 'Deylin', income: 850000 }]);
  s.fixed = [{ id: 'f1', name: 'Arriendo', amount: 500000, dueDay: 5, payments: {} }];
  return s;
}

describe('money', () => {
  it('reads Chilean amounts', () => {
    expect(parseAmount('$12.345')).toBe(12345);
    expect(parseAmount('-15.300')).toBe(-15300);
    expect(parseAmount('(1.000)')).toBe(-1000);
    expect(parseAmount(9990)).toBe(9990);
    expect(parseAmount('')).toBeNaN();
  });
  it('shifts months across years', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-11', 3)).toBe('2027-02');
  });
});

describe('budget', () => {
  it('splits shared costs by income, like the original 20/20/60 app', () => {
    const s = couple();
    const sum = summarize(s, M);
    expect(sum.income).toBe(1400000);
    expect(sum.surplus).toBe(900000);
    const [h, d] = sum.perMember;
    expect(Math.round(h.fixedShare)).toBe(196429);
    expect(Math.round(h.surplus)).toBe(353571);
    expect(Math.round(d.surplus)).toBe(546429);
  });

  it('uses the paid amount for a fixed expense when it differs from the usual one', () => {
    const s = couple();
    s.fixed[0].payments[M] = 520000;
    expect(summarize(s, M).fixed).toBe(520000);
    expect(summarize(s, shiftMonth(M, 1)).fixed).toBe(500000);
  });

  it('splits equally when nobody has an income set', () => {
    const s = newSpace('casa', [{ name: 'A', income: 0 }, { name: 'B', income: 0 }]);
    expect(Object.values(shares(s))).toEqual([0.5, 0.5]);
  });

  it('computes who owes whom and settles to zero', () => {
    const s = couple();
    const [h, d] = s.members.map((m) => m.id);
    s.transactions = [
      { id: '1', date: `${M}-03`, title: 'Súper', category: 'super', amount: 100000, paidBy: h, source: 'manual' },
    ];
    const bal = balances(s);
    // Deylin gana el 60,7% y debe esa parte del gasto que pagó Hans.
    expect(Math.round(bal[d])).toBe(-60714);
    const pays = settleUp(bal);
    expect(pays).toEqual([{ from: d, to: h, amount: 60714 }]);
    s.transfers.push({ id: 't', date: `${M}-04`, from: d, to: h, amount: 60714 });
    expect(settleUp(balances(s))).toEqual([]);
  });
});

describe('importer', () => {
  it('categorizes common Chilean merchants', () => {
    expect(categorize('COMPRA LIDER EXPRESS')).toBe('super');
    expect(categorize('UBER *TRIP')).toBe('transporte');
    expect(categorize('UBER EATS')).toBe('comida');
    expect(categorize('PAGO ENEL')).toBe('cuentas');
    expect(categorize('TIENDA RARA SPA')).toBeNull();
  });

  it('reads a statement with separate charge and credit columns, skipping credits', () => {
    const rows = rowsToExpenses(
      [
        ['Cartola'],
        ['Fecha', 'Descripción', 'Cargos', 'Abonos'],
        ['03/11/2026', 'JUMBO COSTANERA', '67.820', ''],
        ['05/11/2026', 'ABONO SUELDO', '', '850.000'],
        ['07/11/2026', 'NETFLIX.COM', '9.490', ''],
      ],
      M,
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ date: '2026-11-03', title: 'JUMBO COSTANERA', amount: 67820, category: 'super', recognized: true });
    expect(rows[1].category).toBe('ocio');
  });

  it('reads a semicolon CSV with a single signed amount column', () => {
    const table = parseCSV('Banco\nFecha;Detalle;Monto\n02-11-2026;UNIMARC;-15.300\n03-11-2026;SUELDO;900.000\n04-11-2026;TIENDA X;-9.990\n');
    const rows = rowsToExpenses(table, M);
    expect(rows.map((r) => [r.title, r.amount, r.recognized])).toEqual([
      ['UNIMARC', 15300, true],
      ['TIENDA X', 9990, false],
    ]);
  });

  it('returns nothing when there is no recognizable header', () => {
    expect(rowsToExpenses([['a', 'b'], ['1', '2']], M)).toEqual([]);
  });

  it('parses dates in several formats', () => {
    expect(parseDate('2026-11-05', M)).toBe('2026-11-05');
    expect(parseDate('5/11/26', M)).toBe('2026-11-05');
    expect(parseDate('5/11', M)).toBe('2026-11-05');
    expect(parseDate(45973, M)).toBe('2025-11-12');
    expect(parseDate(new Date(Date.UTC(2026, 10, 9)), M)).toBe('2026-11-09');
  });
});

describe('grocery', () => {
  it('ranks stores and the cheapest beats the priciest', () => {
    const cmp = compareList([{ key: 'leche', qty: 2 }, { key: 'pan', qty: 1 }])!;
    expect(cmp.totals).toHaveLength(STORES.length);
    expect(cmp.cheapest.total).toBeLessThanOrEqual(cmp.priciest.total);
    expect(cmp.split.total).toBeLessThanOrEqual(cmp.cheapest.total);
    expect(cmp.cheapest.total).toBe(price('leche', cmp.cheapest.index) * 2 + price('pan', cmp.cheapest.index));
  });
  it('returns null for an empty list', () => {
    expect(compareList([])).toBeNull();
  });
});

describe('insights and challenges', () => {
  it('flags food spending above last month and bills above their average', () => {
    const s = couple();
    const h = s.members[0].id;
    s.fixed.push({ id: 'luz', name: 'Luz', amount: 35000, dueDay: 28, payments: { '2026-09': 34000, '2026-10': 36000, [M]: 42000 } });
    s.transactions = [
      { id: 'a', date: '2026-10-10', title: 'Pizza', category: 'comida', amount: 16000, paidBy: h, source: 'manual' },
      { id: 'b', date: `${M}-10`, title: 'Sushi', category: 'comida', amount: 21800, paidBy: h, source: 'manual' },
    ];
    const ids = insights(s, M, 20).map((i) => i.id);
    expect(ids).toContain('food');
    expect(ids).toContain('bill-luz');
    expect(ids).toContain('projection');
  });

  it('computes the monthly amount needed for a goal', () => {
    expect(monthlyForGoal({ id: 'g', name: 'Viaje', target: 1000000, saved: 400000, deadline: '2027-02' }, M)).toBe(200000);
  });

  it('tracks the no-delivery challenge and breaks it on a delivery order', () => {
    const s = couple();
    s.challenges.noDeliverySince = '2026-11-01';
    expect(noDeliveryProgress(s, '2026-11-04')).toEqual({ day: 3, broken: false });
    s.transactions.push({ id: 'r', date: '2026-11-03', title: 'RAPPI CHILE', category: 'comida', amount: 9000, paidBy: s.members[0].id, source: 'import' });
    expect(noDeliveryProgress(s, '2026-11-04')?.broken).toBe(true);
  });

  it('accumulates round-ups since activation', () => {
    const s = couple();
    s.challenges.roundUpSince = '2026-11-01';
    s.transactions = [
      { id: '1', date: '2026-10-30', title: 'x', category: 'otros', amount: 1500, paidBy: s.members[0].id, source: 'manual' },
      { id: '2', date: '2026-11-02', title: 'y', category: 'otros', amount: 1200, paidBy: s.members[0].id, source: 'manual' },
      { id: '3', date: '2026-11-03', title: 'z', category: 'otros', amount: 3000, paidBy: s.members[0].id, source: 'manual' },
    ];
    expect(roundUpPending(s)).toBe(800);
    s.challenges.roundUpMoved = 800;
    expect(roundUpPending(s)).toBe(0);
  });
});
