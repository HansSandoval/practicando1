import { TEMPLATES } from './budget';
import { DEFAULT_LIST } from './grocery';
import { dateKey, monthKey, newId, shiftMonth } from './money';
import type { Member, Space, SpaceKind, Transaction } from './types';

export const SPACE_LABEL: Record<SpaceKind, string> = { personal: 'Personal', pareja: 'Pareja', casa: 'Casa' };
export const SPACE_ORDER: SpaceKind[] = ['personal', 'pareja', 'casa'];

export function newSpace(kind: SpaceKind, members: Omit<Member, 'id'>[]): Space {
  const template = kind === 'pareja' ? 'pareja' : '503020';
  return {
    id: newId(),
    kind,
    members: members.map((m) => ({ ...m, id: newId() })),
    fixed: [],
    transactions: [],
    transfers: [],
    plan: { template, buckets: TEMPLATES[template].buckets.map((b) => ({ ...b })) },
    goals: [],
    shopping: DEFAULT_LIST.map((i) => ({ ...i })),
    challenges: { noDeliverySince: null, roundUpSince: null, roundUpMoved: 0 },
  };
}

/** Datos de ejemplo para mostrar la app funcionando. Se marcan como demo en el estado. */
export function demoSpaces(kinds: SpaceKind[], now = new Date()): Space[] {
  const m = monthKey(now);
  const prev = shiftMonth(m, -1);
  const day = (d: number, month = m) => `${month}-${String(Math.min(d, 28)).padStart(2, '0')}`;
  const today = now.getDate();
  const recent = (back: number) => day(Math.max(1, today - back));

  const build: Record<SpaceKind, () => Space> = {
    personal: () => {
      const s = newSpace('personal', [{ name: 'Hans', income: 550000 }]);
      const h = s.members[0].id;
      s.fixed = [
        { id: newId(), name: 'Plan celular', amount: 15000, dueDay: 28, payments: { [prev]: 15000 } },
        { id: newId(), name: 'Gimnasio', amount: 25000, dueDay: 5, payments: { [prev]: 25000, [m]: 25000 } },
        { id: newId(), name: 'Streaming', amount: 8990, dueDay: 30, payments: { [prev]: 8990 } },
      ];
      s.transactions = tx(h, [
        [recent(1), 'Almuerzo', 'comida', 6500], [recent(2), 'Bencina', 'transporte', 30000],
        [recent(5), 'Cine', 'ocio', 9800], [recent(9), 'Farmacia', 'salud', 12400],
        [day(12, prev), 'Almuerzo', 'comida', 4200],
      ]);
      s.plan = { template: 'personalizado', buckets: [{ name: 'Gustos', pct: 30 }, { name: 'Ahorro', pct: 50 }, { name: 'Inversión', pct: 20 }] };
      s.goals = [
        { id: newId(), name: 'Fondo de emergencia', target: 1500000, saved: 640000, deadline: shiftMonth(m, 7) },
        { id: newId(), name: 'Notebook nuevo', target: 700000, saved: 210000, deadline: shiftMonth(m, 4) },
      ];
      return s;
    },
    pareja: () => {
      const s = newSpace('pareja', [{ name: 'Hans', income: 550000 }, { name: 'Deylin', income: 850000 }]);
      const [h, d] = s.members.map((x) => x.id);
      s.fixed = [
        { id: newId(), name: 'Arriendo', amount: 450000, dueDay: 5, payments: { [prev]: 450000, [m]: 450000 } },
        { id: newId(), name: 'Luz', amount: 35000, dueDay: 28, payments: { [shiftMonth(m, -2)]: 34000, [prev]: 36000, [m]: 42000 } },
        { id: newId(), name: 'Agua', amount: 18000, dueDay: 29, payments: { [prev]: 18000 } },
        { id: newId(), name: 'Internet', amount: 25000, dueDay: 2, payments: { [prev]: 25000, [m]: 25000 } },
      ];
      s.transactions = [
        ...tx(d, [[recent(1), 'Supermercado Lider', 'super', 64300], [recent(7), 'Uber al aeropuerto', 'transporte', 14200]]),
        ...tx(h, [[recent(1), 'Sushi viernes', 'comida', 21800], [recent(4), 'Feria', 'super', 18500], [recent(12), 'Regalo cumpleaños', 'otros', 35000], [day(20, prev), 'Pizza', 'comida', 16000]]),
      ];
      s.goals = [
        { id: newId(), name: 'Vacaciones en el sur', target: 1800000, saved: 980000, deadline: shiftMonth(m, 3) },
        { id: newId(), name: 'Pie departamento', target: 12000000, saved: 3200000, deadline: shiftMonth(m, 25) },
      ];
      return s;
    },
    casa: () => {
      const s = newSpace('casa', [{ name: 'Hans', income: 550000 }, { name: 'Deylin', income: 850000 }, { name: 'Martín', income: 600000 }]);
      const [h, d, mt] = s.members.map((x) => x.id);
      s.fixed = [
        { id: newId(), name: 'Gastos comunes', amount: 85000, dueDay: 10, payments: { [prev]: 85000, [m]: 85000 } },
        { id: newId(), name: 'Gas', amount: 26000, dueDay: 28, payments: { [prev]: 26000 } },
        { id: newId(), name: 'Aseo y limpieza', amount: 20000, dueDay: 30, payments: {} },
      ];
      s.transactions = [
        ...tx(mt, [[recent(2), 'Supermercado Jumbo', 'super', 92000]]),
        ...tx(h, [[recent(6), 'Ampolletas y pilas', 'otros', 11900]]),
        ...tx(d, [[recent(10), 'Gasfiter', 'cuentas', 45000]]),
      ];
      s.goals = [{ id: newId(), name: 'Sillón nuevo', target: 450000, saved: 150000, deadline: shiftMonth(m, 2) }];
      return s;
    },
  };
  return kinds.map((k) => build[k]());

  function tx(paidBy: string, rows: [string, string, Transaction['category'], number][]): Transaction[] {
    return rows.map(([date, title, category, amount]) => ({ id: newId(), date, title, category, amount, paidBy, source: 'manual' }));
  }
}

export const todayKey = () => dateKey(new Date());
