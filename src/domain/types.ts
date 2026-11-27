export type SpaceKind = 'personal' | 'pareja' | 'casa';

export type Category = 'super' | 'comida' | 'transporte' | 'cuentas' | 'ocio' | 'salud' | 'otros';

/** Año y mes, en formato "AAAA-MM". */
export type MonthKey = string;

export interface Member {
  id: string;
  name: string;
  /** Sueldo o aporte mensual, en pesos. */
  income: number;
  /** Cuenta vinculada, si la persona ya entró a Luka (solo con sincronización). */
  userId?: string | null;
}

export interface Transaction {
  id: string;
  /** Fecha "AAAA-MM-DD". */
  date: string;
  title: string;
  category: Category;
  amount: number;
  paidBy: string;
  source: 'manual' | 'import' | 'grocery';
}

export interface FixedExpense {
  id: string;
  name: string;
  /** Monto habitual. */
  amount: number;
  /** Día del mes en que vence (1-31). */
  dueDay: number;
  /** Monto pagado por mes; si un mes no aparece, está pendiente. */
  payments: Record<MonthKey, number>;
}

/** Pago entre miembros para saldar cuentas. */
export interface Transfer {
  id: string;
  date: string;
  from: string;
  to: string;
  amount: number;
}

export interface Bucket {
  name: string;
  pct: number;
}

export type PlanTemplate = 'pareja' | '503020' | 'personalizado';

export interface Goal {
  id: string;
  name: string;
  target: number;
  saved: number;
  /** Mes objetivo "AAAA-MM". */
  deadline: MonthKey;
}

export interface ShoppingItem {
  key: string;
  qty: number;
}

export interface Challenges {
  /** Fecha de inicio "AAAA-MM-DD" del reto "Semana sin delivery", o null. */
  noDeliverySince: string | null;
  /** Fecha desde la que se acumula el redondeo, o null si está apagado. */
  roundUpSince: string | null;
  /** Redondeo ya movido a metas. */
  roundUpMoved: number;
}

export interface Space {
  id: string;
  kind: SpaceKind;
  members: Member[];
  fixed: FixedExpense[];
  transactions: Transaction[];
  transfers: Transfer[];
  plan: { template: PlanTemplate; buckets: Bucket[] };
  goals: Goal[];
  shopping: ShoppingItem[];
  challenges: Challenges;
}

export interface LukaState {
  version: 1;
  onboarded: boolean;
  spaces: Space[];
  activeSpaceId: string | null;
  isDemo: boolean;
}
