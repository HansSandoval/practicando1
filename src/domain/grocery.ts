import type { ShoppingItem } from './types';

/**
 * Precios REFERENCIALES DE EJEMPLO. No existe una API pública de precios de los supermercados chilenos;
 * esta tabla se reemplaza por precios reales cuando se defina la fuente de datos.
 */
export const STORES: { name: string; factor: number }[] = [
  { name: 'Acuenta', factor: 0.92 },
  { name: 'Lider', factor: 0.96 },
  { name: 'Tottus', factor: 0.98 },
  { name: 'Unimarc', factor: 1.03 },
  { name: 'Santa Isabel', factor: 1.05 },
  { name: 'Jumbo', factor: 1.09 },
];

export const PRODUCTS: Record<string, { name: string; base: number }> = {
  leche: { name: 'Leche entera 1 L', base: 1190 },
  pan: { name: 'Pan marraqueta 1 kg', base: 2390 },
  huevos: { name: 'Huevos 12 un', base: 3790 },
  arroz: { name: 'Arroz 1 kg', base: 1490 },
  fideos: { name: 'Fideos 400 g', base: 990 },
  aceite: { name: 'Aceite vegetal 1 L', base: 2690 },
  azucar: { name: 'Azúcar 1 kg', base: 1290 },
  pollo: { name: 'Pechuga de pollo 1 kg', base: 5990 },
  carne: { name: 'Carne molida 500 g', base: 4290 },
  tomate: { name: 'Tomate 1 kg', base: 1990 },
  palta: { name: 'Palta 1 kg', base: 4490 },
  papa: { name: 'Papas 2 kg', base: 2490 },
  cafe: { name: 'Café instantáneo 170 g', base: 4990 },
  yogurt: { name: 'Yogurt pack 6', base: 2290 },
  queso: { name: 'Queso laminado 250 g', base: 2990 },
  papel: { name: 'Papel higiénico 12 rollos', base: 6490 },
  detergente: { name: 'Detergente líquido 3 L', base: 8990 },
  lavaloza: { name: 'Lavaloza 750 ml', base: 1890 },
};

export const DEFAULT_LIST: ShoppingItem[] = [
  { key: 'leche', qty: 2 },
  { key: 'pan', qty: 1 },
  { key: 'huevos', qty: 1 },
  { key: 'arroz', qty: 1 },
  { key: 'pollo', qty: 1 },
  { key: 'tomate', qty: 1 },
  { key: 'papel', qty: 1 },
  { key: 'detergente', qty: 1 },
];

/** Precio de un producto en una tienda: base × factor de la tienda, con una variación fija de ±7% por producto. */
export function price(key: string, storeIndex: number): number {
  const product = PRODUCTS[key];
  const store = STORES[storeIndex];
  let h = 0;
  for (const ch of key + store.name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const noise = ((h % 1000) / 1000 - 0.5) * 0.14;
  return Math.round((product.base * store.factor * (1 + noise)) / 10) * 10;
}

export interface Comparison {
  totals: { store: string; index: number; total: number }[];
  cheapest: { store: string; index: number; total: number };
  priciest: { store: string; index: number; total: number };
  /** Comprando cada producto en la más barata de las dos mejores tiendas. */
  split: { stores: [string, string]; total: number };
}

export function compareList(list: ShoppingItem[]): Comparison | null {
  const items = list.filter((it) => it.key in PRODUCTS && it.qty > 0);
  if (!items.length) return null;
  const totals = STORES.map((s, index) => ({
    store: s.name,
    index,
    total: items.reduce((sum, it) => sum + price(it.key, index) * it.qty, 0),
  })).sort((a, b) => a.total - b.total);
  const [a, b] = totals;
  const splitTotal = items.reduce((sum, it) => sum + Math.min(price(it.key, a.index), price(it.key, b.index)) * it.qty, 0);
  return { totals, cheapest: a, priciest: totals[totals.length - 1], split: { stores: [a.store, b.store], total: splitTotal } };
}

export function findProduct(query: string): string | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;
  const keys = Object.keys(PRODUCTS);
  return (
    keys.find((k) => PRODUCTS[k].name.toLowerCase() === q) ??
    keys.find((k) => PRODUCTS[k].name.toLowerCase().includes(q)) ??
    null
  );
}
