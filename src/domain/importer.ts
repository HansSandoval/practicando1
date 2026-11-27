import { parseAmount } from './money';
import type { Category, MonthKey } from './types';

export interface ImportedRow {
  date: string;
  title: string;
  amount: number;
  category: Category;
  /** true si la categoría la reconoció una regla; false si queda para revisar. */
  recognized: boolean;
}

/** Comercios comunes en Chile. Lo que no calza queda como "Otros" para que la persona lo revise. */
const RULES: [RegExp, Category][] = [
  [/lider|jumbo|unimarc|santa isabel|tottus|acuenta|supermercado|mayorista|ok market|feria/i, 'super'],
  [/rappi|pedidos ?ya|uber ?eats|mcdonald|burger|starbucks|juan maestro|doggis|restaurant|sushi|cafe|pizza|kfc/i, 'comida'],
  [/uber|cabify|didi|copec|shell|petrobras|aramco|\bbip\b|metro|peaje|autopista|estacionamiento|bencina/i, 'transporte'],
  [/enel|\bcge\b|aguas|essbio|esval|metrogas|abastible|lipigas|gasco|vtr|entel|movistar|\bwom\b|claro|mundo|gtd|gastos comunes|arriendo/i, 'cuentas'],
  [/netflix|spotify|disney|hbo|max\.com|prime video|youtube|steam|playstation|cine|cinemark|ticketmaster|puntoticket/i, 'ocio'],
  [/farmacia|cruz verde|salcobrand|ahumada|isapre|fonasa|clinica|dental|medic|laboratorio/i, 'salud'],
];

/** Movimientos que no son gastos: sueldos, abonos y traspasos recibidos. */
const NOT_EXPENSE = /sueldo|remuneraci|abono|traspaso de|transferencia de|deposito|devoluci|pago tarjeta|pago tc/i;

export function categorize(description: string): Category | null {
  for (const [re, c] of RULES) if (re.test(description)) return c;
  return null;
}

const norm = (x: unknown) =>
  String(x ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

const pad = (n: number) => String(n).padStart(2, '0');

/** Convierte la fecha de una celda a "AAAA-MM-DD"; si no trae año o mes, usa los del mes por defecto. */
export function parseDate(v: unknown, fallbackMonth: MonthKey): string {
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    return `${v.getUTCFullYear()}-${pad(v.getUTCMonth() + 1)}-${pad(v.getUTCDate())}`;
  }
  if (typeof v === 'number' && v > 30000) {
    // Fecha serial de Excel.
    const d = new Date(Math.round((v - 25569) * 864e5));
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  }
  const s = String(v ?? '');
  const iso = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) return `${iso[1]}-${pad(+iso[2])}-${pad(+iso[3])}`;
  const dmy = s.match(/(\d{1,2})[/\-.](\d{1,2})(?:[/\-.](\d{2,4}))?/);
  const [fy, fm] = fallbackMonth.split('-');
  if (dmy) {
    const year = dmy[3] ? (dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3]) : fy;
    return `${year}-${pad(+dmy[2])}-${pad(+dmy[1])}`;
  }
  return `${fy}-${fm}-01`;
}

/**
 * Lee una tabla (filas de celdas) de una cartola o planilla: busca la fila de encabezados,
 * detecta las columnas de fecha, descripción y monto (o cargo), y devuelve solo los gastos.
 */
export function rowsToExpenses(table: unknown[][], fallbackMonth: MonthKey): ImportedRow[] {
  const header = table.findIndex(
    (r) => r.some((c) => /fecha/.test(norm(c))) && r.some((c) => /monto|cargo|debito|importe|valor/.test(norm(c))),
  );
  if (header < 0) return [];
  const head = table[header].map(norm);
  const col = (re: RegExp) => head.findIndex((c) => re.test(c));
  const cDate = col(/fecha/);
  const cDesc = col(/descrip|detalle|glosa|concepto|comercio|movimiento/);
  const cCharge = col(/cargo|debito|egreso|giro/);
  const cAmount = col(/monto|importe|valor/);
  if (cDesc < 0 || (cCharge < 0 && cAmount < 0)) return [];

  const out: ImportedRow[] = [];
  for (const r of table.slice(header + 1)) {
    const title = String(r[cDesc] ?? '').trim();
    if (!title || NOT_EXPENSE.test(title)) continue;
    const raw = parseAmount(cCharge >= 0 ? r[cCharge] : r[cAmount]);
    if (!raw || Number.isNaN(raw)) continue;
    // Con una sola columna de monto se toma el valor absoluto; los abonos ya se filtraron por su descripción.
    const category = categorize(title);
    out.push({
      date: parseDate(r[cDate], fallbackMonth),
      title,
      amount: Math.abs(raw),
      category: category ?? 'otros',
      recognized: category !== null,
    });
  }
  return out;
}

export function parseCSV(text: string): string[][] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const first = lines.find((l) => /fecha/i.test(l)) ?? lines[0] ?? '';
  const sep = (first.match(/;/g) ?? []).length > (first.match(/,/g) ?? []).length ? ';' : ',';
  return lines.map((line) => {
    const cells: string[] = [];
    let cur = '';
    let quoted = false;
    for (const ch of line) {
      if (ch === '"') quoted = !quoted;
      else if (ch === sep && !quoted) {
        cells.push(cur);
        cur = '';
      } else cur += ch;
    }
    cells.push(cur);
    return cells;
  });
}
