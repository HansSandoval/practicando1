'use client';

import { useState } from 'react';
import { fixedAmountFor, isPaid, monthTransactions, summarize } from '@/domain/budget';
import { fmt, monthLabel, newId } from '@/domain/money';
import type { Category, FixedExpense } from '@/domain/types';
import { useStore } from '@/state/store';
import type { ScreenProps } from '../LukaApp';
import { CatIcon, catColor, catName, Icon, MoneyInput, MonthNav, useToast } from '../ui';

export default function Expenses({ month, setMonth, currentMonth, go }: ScreenProps) {
  const { space, update } = useStore();
  const toast = useToast();
  const [confirmId, setConfirmId] = useState<string | null>(null);
  if (!space) return null;
  const s = summarize(space, month);
  const txs = monthTransactions(space, month).sort((a, b) => b.date.localeCompare(a.date));
  const days = [...new Set(txs.map((t) => t.date))];
  const name = (id: string) => space.members.find((m) => m.id === id)?.name ?? '';
  const cats = (Object.entries(s.byCategory) as [Category, number][]).sort((a, b) => b[1] - a[1]);
  const dayLabel = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' });

  function remove(id: string) {
    if (confirmId !== id) return setConfirmId(id);
    update((sp) => { sp.transactions = sp.transactions.filter((t) => t.id !== id); });
    setConfirmId(null);
    toast('Gasto eliminado');
  }

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'end', gap: 8, flexWrap: 'wrap' }}>
        <div><h1>Gastos</h1><p className="sub">{monthLabel(month)} · {fmt(s.spent)} en {txs.length} gastos</p></div>
        <MonthNav month={month} onChange={setMonth} max={currentMonth} />
      </div>
      <button className="btn soft" type="button" onClick={() => go('importar')} style={{ display: 'flex', gap: 8, justifyContent: 'center', alignItems: 'center' }}>
        <Icon name="upload" /> Importar cartola o Excel
      </button>

      {s.spent > 0 && (
        <section className="card" aria-label="Gastos por categoría">
          <div className="catbar">{cats.map(([c, a]) => <span key={c} style={{ width: `${(a / s.spent) * 100}%`, background: catColor(c) }} />)}</div>
          <div className="split">{cats.map(([c, a]) => <span key={c}><b style={{ color: catColor(c) }}>●</b> {catName(c)} {fmt(a)}</span>)}</div>
        </section>
      )}

      {txs.length === 0 && (
        <div className="card empty">
          <span>No hay gastos en {monthLabel(month).toLowerCase()}.</span>
          <span className="sub">Usa el botón + para anotar uno, o importa la cartola del banco.</span>
        </div>
      )}

      {days.map((d) => (
        <div key={d} style={{ display: 'grid', gap: 8 }}>
          <div className="section-label">{dayLabel(d)}</div>
          <section className="card">
            <div className="list">
              {txs.filter((t) => t.date === d).map((t) => (
                <div key={t.id} className="item">
                  <CatIcon category={t.category} />
                  <div>
                    <span className="t">{t.title}</span>
                    <small>{catName(t.category)}{space.members.length > 1 ? ` · pagó ${name(t.paidBy)}` : ''}{t.source === 'import' ? ' · de cartola' : ''}</small>
                  </div>
                  <span className="end">
                    <span className="amt">{fmt(t.amount)}</span>
                    {confirmId === t.id ? (
                      <button type="button" className="btn danger sm" onClick={() => remove(t.id)} onBlur={() => setConfirmId(null)} autoFocus>Borrar</button>
                    ) : (
                      <button type="button" className="del" aria-label={`Borrar ${t.title}`} onClick={() => remove(t.id)}>×</button>
                    )}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      ))}

      <FixedExpenses month={month} />
    </>
  );
}

function FixedExpenses({ month }: { month: string }) {
  const { space, update } = useStore();
  const toast = useToast();
  const [form, setForm] = useState({ name: '', amount: 0, dueDay: 5 });
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState('');
  if (!space) return null;
  const shared = space.members.length > 1;

  function add(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim() || !form.amount) return setError('Escribe el nombre y el monto.');
    update((sp) => { sp.fixed.push({ id: newId(), name: form.name.trim(), amount: form.amount, dueDay: form.dueDay, payments: {} }); });
    setForm({ name: '', amount: 0, dueDay: 5 });
    setError('');
    toast('Gasto fijo agregado');
  }

  const patch = (id: string, fn: (f: FixedExpense) => void) =>
    update((sp) => { const f = sp.fixed.find((x) => x.id === id); if (f) fn(f); });

  return (
    <section className="card">
      <div className="card-h"><h2>Gastos fijos</h2><span>Toca el cuadro para marcar pagado</span></div>
      <div className="list">
        {space.fixed.map((f) => (
          <div key={f.id}>
            <div className="item">
              <button type="button" className="check" aria-pressed={isPaid(f, month)} aria-label={`${f.name}: ${isPaid(f, month) ? 'pagado' : 'pendiente'}`}
                onClick={() => patch(f.id, (x) => { if (month in x.payments) delete x.payments[month]; else x.payments[month] = x.amount; })}>
                {isPaid(f, month) ? '✓' : ''}
              </button>
              <div><span className="t">{f.name}</span><small>Vence el día {f.dueDay}{shared ? ' · según sueldos' : ''}</small></div>
              <span className="end">
                <span className="amt">{fmt(fixedAmountFor(f, month))}</span>
                <button type="button" className="del" aria-label={`Editar ${f.name}`} onClick={() => setEditing(editing === f.id ? null : f.id)}>✎</button>
              </span>
            </div>
            {editing === f.id && (
              <div className="card" style={{ background: 'var(--surface-2)', marginBottom: 8 }}>
                <div className="row2">
                  <label className="field">Monto habitual<MoneyInput value={f.amount} onChange={(n) => patch(f.id, (x) => { x.amount = n; })} /></label>
                  <label className="field">Día de vencimiento<input className="input" type="number" min={1} max={31} value={f.dueDay} onChange={(e) => patch(f.id, (x) => { x.dueDay = Math.min(31, Math.max(1, Number(e.target.value) || 1)); })} /></label>
                </div>
                {isPaid(f, month) && (
                  <label className="field">Pagado en {monthLabel(month).toLowerCase()}<MoneyInput value={f.payments[month]} onChange={(n) => patch(f.id, (x) => { x.payments[month] = n; })} /></label>
                )}
                <div className="row2">
                  <button className="btn danger sm" type="button" onClick={() => { update((sp) => { sp.fixed = sp.fixed.filter((x) => x.id !== f.id); }); setEditing(null); toast(`${f.name} eliminado`); }}>Eliminar</button>
                  <button className="btn sm" type="button" onClick={() => setEditing(null)}>Listo</button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
      <form onSubmit={add} style={{ display: 'grid', gap: 8, borderTop: space.fixed.length ? '1px solid var(--line)' : 0, paddingTop: space.fixed.length ? 10 : 0 }}>
        <span className="field-label">Agregar gasto fijo</span>
        <input className="input" placeholder="Ej. Arriendo, luz, internet" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} aria-label="Nombre del gasto fijo" />
        <div className="row2">
          <MoneyInput value={form.amount} onChange={(n) => setForm({ ...form, amount: n })} placeholder="Monto" aria-label="Monto" />
          <input className="input" type="number" min={1} max={31} value={form.dueDay} onChange={(e) => setForm({ ...form, dueDay: Number(e.target.value) || 1 })} aria-label="Día de vencimiento" />
        </div>
        {error && <p className="err" role="alert">{error}</p>}
        <button className="btn soft" type="submit">Agregar</button>
      </form>
    </section>
  );
}
