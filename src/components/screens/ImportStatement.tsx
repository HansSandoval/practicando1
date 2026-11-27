'use client';

import { useState } from 'react';
import { CATEGORIES } from '@/domain/budget';
import { parseCSV, rowsToExpenses, type ImportedRow } from '@/domain/importer';
import { fmt, newId } from '@/domain/money';
import type { Category } from '@/domain/types';
import { myMember, useStore } from '@/state/store';
import type { ScreenProps } from '../LukaApp';
import { Icon, useToast } from '../ui';

type Row = ImportedRow & { include: boolean };

/** Cartola de ejemplo con el formato típico de un banco chileno (cargos y abonos en columnas separadas). */
function sampleStatement(month: string): string[][] {
  const [y, m] = month.split('-');
  const d = (day: number) => `${String(day).padStart(2, '0')}/${m}/${y}`;
  return [
    ['Cartola Cuenta Corriente'], [],
    ['Fecha', 'Descripción', 'Cargos', 'Abonos'],
    [d(3), 'COMPRA LIDER EXPRESS PROVIDENCIA', '23.480', ''],
    [d(4), 'PAGO ENEL DISTRIBUCION', '41.990', ''],
    [d(5), 'UBER *TRIP', '6.250', ''],
    [d(5), 'ABONO SUELDO EMPRESA SPA', '', '850.000'],
    [d(7), 'NETFLIX.COM', '9.490', ''],
    [d(8), 'COPEC LAS CONDES', '35.000', ''],
    [d(10), 'RAPPI CHILE', '18.900', ''],
    [d(12), 'FARMACIA CRUZ VERDE 123', '12.370', ''],
    [d(14), 'JUMBO COSTANERA', '67.820', ''],
    [d(16), 'ENTEL PCS PLAN', '15.990', ''],
    [d(18), 'TRANSFERENCIA DE M. ROJAS', '', '20.000'],
    [d(19), 'FERRETERIA EL MAESTRO', '14.500', ''],
  ];
}

async function readTable(file: File): Promise<unknown[][]> {
  const ext = file.name.split('.').pop()?.toLowerCase();
  if (ext === 'csv' || ext === 'txt') return parseCSV(await file.text());
  if (ext === 'xlsx') {
    const { readSheet } = await import('read-excel-file/universal');
    return (await readSheet(file)) as unknown[][];
  }
  if (ext === 'xls') throw new Error('Los archivos .xls antiguos no se pueden leer. Ábrelo en Excel y guárdalo como .xlsx o CSV.');
  if (ext === 'pdf') throw new Error('Las cartolas en PDF todavía no se pueden leer. Descárgala en Excel o CSV desde tu banco.');
  throw new Error('Ese formato no se puede leer. Usa un archivo Excel (.xlsx) o CSV.');
}

export default function ImportStatement({ month, go, setMonth, currentMonth }: ScreenProps) {
  const { space, update, mode } = useStore();
  const toast = useToast();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState('');
  const [over, setOver] = useState(false);
  const [paidBy, setPaidBy] = useState(space ? myMember(space, mode).id : '');
  if (!space) return null;

  async function handle(file: File) {
    setError('');
    try {
      const found = rowsToExpenses(await readTable(file), month);
      if (!found.length) return setError('No encontramos gastos en ese archivo. Revisa que tenga columnas de fecha, descripción y monto o cargo.');
      setRows(found.map((r) => ({ ...r, include: true })));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No pudimos leer ese archivo.');
    }
  }

  function add() {
    if (!rows) return;
    const chosen = rows.filter((r) => r.include);
    update((sp) => {
      for (const r of chosen) sp.transactions.push({ id: newId(), date: r.date, title: r.title, category: r.category, amount: r.amount, paidBy, source: 'import' });
    });
    const latest = chosen.map((r) => r.date.slice(0, 7)).sort().pop();
    if (latest && latest <= currentMonth) setMonth(latest);
    toast(`${chosen.length} gastos agregados desde la cartola`);
    go('gastos');
  }

  if (!rows) {
    return (
      <>
        <button className="linkbtn" type="button" onClick={() => go('gastos')}>← Volver a gastos</button>
        <div><h1>Importar cartola</h1><p className="sub">Sube la cartola de tu banco o un Excel con tus gastos. Luka los lee y los clasifica.</p></div>
        <label className={`drop ${over ? 'over' : ''}`}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f) handle(f); }}>
          <Icon name="upload" size={34} />
          <b>Elige o arrastra un archivo</b>
          <span className="sub">Excel (.xlsx) o CSV</span>
          <input type="file" accept=".xlsx,.csv,.txt,.xls,.pdf" aria-label="Archivo de cartola" onChange={(e) => { const f = e.target.files?.[0]; if (f) handle(f); e.target.value = ''; }} />
        </label>
        {error && <p className="err" role="alert">{error}</p>}
        <button className="btn soft" type="button" onClick={() => setRows(rowsToExpenses(sampleStatement(month), month).map((r) => ({ ...r, include: true })))}>
          Probar con una cartola de ejemplo
        </button>
        <p className="sub">El archivo se lee en tu navegador y no se envía a ningún servidor. Luka nunca te pide la clave del banco.</p>
      </>
    );
  }

  const included = rows.filter((r) => r.include);
  const recognized = rows.filter((r) => r.recognized).length;
  const total = included.reduce((s, r) => s + r.amount, 0);
  const set = (i: number, patch: Partial<Row>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  return (
    <>
      <div><h1>Revisa antes de agregar</h1><p className="sub">{rows.length} gastos encontrados. Los sueldos, abonos y transferencias recibidas quedaron fuera.</p></div>
      <section className="card">
        <div className="stat"><span className="dot" style={{ background: 'var(--good)' }} />{recognized} clasificados automáticamente</div>
        {rows.length - recognized > 0 && <div className="stat"><span className="dot" style={{ background: 'var(--warn)' }} />{rows.length - recognized} para revisar (en amarillo)</div>}
      </section>
      <section className="card">
        <div className="list">
          {rows.map((r, i) => (
            <div key={i} className={`imp-row ${r.include ? '' : 'off'}`}>
              <input type="checkbox" checked={r.include} onChange={(e) => set(i, { include: e.target.checked })} aria-label={`Incluir ${r.title}`} />
              <div style={{ minWidth: 0 }}>
                <div className="desc">{r.title}</div>
                <select className={r.recognized ? '' : 'unknown'} value={r.category} aria-label={`Categoría de ${r.title}`}
                  onChange={(e) => set(i, { category: e.target.value as Category, recognized: true })}>
                  {(Object.keys(CATEGORIES) as Category[]).map((c) => <option key={c} value={c}>{CATEGORIES[c].name}</option>)}
                </select>
                <small className="sub"> · {new Date(`${r.date}T12:00:00`).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' })}</small>
              </div>
              <span className="amt">{fmt(r.amount)}</span>
            </div>
          ))}
        </div>
      </section>
      {space.members.length > 1 && (
        <>
          <span className="field-label">¿De quién es esta cartola?</span>
          <div className="chips">
            {space.members.map((m) => <button key={m.id} type="button" className="chip" aria-pressed={m.id === paidBy} onClick={() => setPaidBy(m.id)}>{m.name}</button>)}
          </div>
        </>
      )}
      <button className="btn space" type="button" disabled={!included.length} onClick={add}>Agregar {included.length} gastos · {fmt(total)}</button>
      <button className="linkbtn" type="button" onClick={() => setRows(null)}>Cancelar</button>
    </>
  );
}
