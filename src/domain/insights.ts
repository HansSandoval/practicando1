import { fixedAmountFor, isPaid, monthTransactions, summarize } from './budget';
import { compareList } from './grocery';
import { daysInMonth, fmt, monthsBetween, shiftMonth } from './money';
import type { Category, Goal, MonthKey, Space } from './types';

export interface Insight {
  id: string;
  category: Category;
  title: string;
  detail: string;
  action?: { label: string; kind: 'start-no-delivery' | 'open-grocery' };
}

const SUBSCRIPTION = /netflix|spotify|disney|hbo|max\.com|prime video|youtube|streaming|gimnasio|gym/i;
export const DELIVERY = /rappi|pedidos ?ya|uber ?eats|delivery|domicilio/i;

/** Cuánto hay que juntar al mes para llegar a la meta a tiempo. */
export function monthlyForGoal(goal: Goal, current: MonthKey): number {
  const months = Math.max(1, monthsBetween(current, goal.deadline));
  return Math.max(0, (goal.target - goal.saved) / months);
}

/**
 * Recomendaciones del mes. `today` es el día del mes actual (1-31) si `month` es el mes en curso;
 * para meses pasados se usa el mes completo.
 */
export function insights(space: Space, month: MonthKey, today: number): Insight[] {
  const out: Insight[] = [];
  const s = summarize(space, month);
  const prevMonth = shiftMonth(month, -1);
  const solo = space.members.length === 1;
  const goal = space.goals.find((g) => g.saved < g.target);

  // Comida fuera vs el mes anterior.
  const food = s.byCategory.comida ?? 0;
  const prevFood = monthTransactions(space, prevMonth)
    .filter((t) => t.category === 'comida')
    .reduce((sum, t) => sum + t.amount, 0);
  if (prevFood > 0 && food > prevFood * 1.1) {
    out.push({
      id: 'food',
      category: 'comida',
      title: `Comida fuera: ${Math.round((food / prevFood - 1) * 100)}% más que el mes pasado`,
      detail: `${solo ? 'Llevas' : 'Llevan'} ${fmt(food)} este mes.${goal ? ` Con la mitad, "${goal.name}" recibiría ${fmt(food / 2)} más.` : ''}`,
      action: space.challenges.noDeliverySince ? undefined : { label: 'Empezar una semana sin delivery', kind: 'start-no-delivery' },
    });
  }

  // Cuentas que subieron respecto de su promedio.
  for (const f of space.fixed) {
    if (!isPaid(f, month)) continue;
    const previous = Object.entries(f.payments).filter(([m]) => m < month).map(([, v]) => v);
    if (!previous.length) continue;
    const avg = previous.reduce((a, b) => a + b, 0) / previous.length;
    const now = fixedAmountFor(f, month);
    if (now > avg * 1.1) {
      out.push({
        id: `bill-${f.id}`,
        category: 'cuentas',
        title: `${f.name} subió ${Math.round((now / avg - 1) * 100)}%`,
        detail: `Este mes ${fmt(now)}; el promedio era ${fmt(avg)}. Revisa el consumo o si hubo un cobro extra.`,
      });
    }
  }

  // Suscripciones.
  const subs = [
    ...space.fixed.filter((f) => SUBSCRIPTION.test(f.name)).map((f) => ({ name: f.name, amount: fixedAmountFor(f, month) })),
    ...monthTransactions(space, month).filter((t) => SUBSCRIPTION.test(t.title)).map((t) => ({ name: t.title, amount: t.amount })),
  ];
  if (subs.length) {
    const total = subs.reduce((a, x) => a + x.amount, 0);
    out.push({
      id: 'subs',
      category: 'ocio',
      title: `${subs.length} ${subs.length > 1 ? 'suscripciones' : 'suscripción'}: ${fmt(total)} al mes`,
      detail: `Son ${fmt(total * 12)} al año (${subs.map((x) => x.name).join(', ')}). ¿${solo ? 'Las usas' : 'Las usan'} todas?`,
    });
  }

  // Proyección de fin de mes.
  if (s.income > 0 && s.spent > 0) {
    const days = daysInMonth(month);
    const elapsed = Math.min(Math.max(today, 1), days);
    const perDay = s.spent / elapsed;
    const projected = s.surplus - perDay * days;
    if (projected >= 0) {
      out.push({
        id: 'projection',
        category: 'super',
        title: `A este ritmo ${solo ? 'terminas' : 'terminan'} el mes con ${fmt(projected)}`,
        detail: `Promedio de ${fmt(perDay)} al día en gastos variables.${goal ? ` Lo que sobre puede ir a "${goal.name}".` : ''}`,
      });
    } else if (elapsed < days) {
      out.push({
        id: 'projection',
        category: 'otros',
        title: 'A este ritmo el mes no alcanza',
        detail: `Para cerrar en cero, el resto del mes el gasto debería ser de ${fmt(Math.max(0, s.available / (days - elapsed)))} al día como máximo.`,
      });
    }
  }

  const cmp = compareList(space.shopping);
  if (cmp && cmp.priciest.total - cmp.cheapest.total > 0) {
    out.push({
      id: 'grocery',
      category: 'super',
      title: 'Compara tu lista del súper',
      detail: `Con tu lista, ${cmp.cheapest.store} sale ${fmt(cmp.priciest.total - cmp.cheapest.total)} más barato que ${cmp.priciest.store}.`,
      action: { label: 'Ver comparación', kind: 'open-grocery' },
    });
  }
  return out;
}

/** Días cumplidos del reto "Semana sin delivery" (0-7) y si se rompió. */
export function noDeliveryProgress(space: Space, todayKey: string): { day: number; broken: boolean } | null {
  const since = space.challenges.noDeliverySince;
  if (!since) return null;
  const broken = space.transactions.some((t) => t.date >= since && DELIVERY.test(t.title));
  const day = Math.min(7, Math.floor((Date.parse(todayKey) - Date.parse(since)) / 864e5));
  return { day: Math.max(0, day), broken };
}

/** Redondeo a la luca acumulado desde que se activó, menos lo ya movido a metas. */
export function roundUpPending(space: Space): number {
  const since = space.challenges.roundUpSince;
  if (!since) return 0;
  const total = space.transactions
    .filter((t) => t.date >= since)
    .reduce((s, t) => s + (Math.ceil(t.amount / 1000) * 1000 - t.amount), 0);
  return Math.max(0, total - space.challenges.roundUpMoved);
}
