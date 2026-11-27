'use client';

import { useState } from 'react';
import { compareList, findProduct, price, PRODUCTS, STORES } from '@/domain/grocery';
import { insights, monthlyForGoal, noDeliveryProgress, roundUpPending } from '@/domain/insights';
import { fmt, monthLabel, newId, shiftMonth } from '@/domain/money';
import { myMember, useStore } from '@/state/store';
import type { ScreenProps } from '../LukaApp';
import { CatIcon, MoneyInput, useToast } from '../ui';

export default function Savings(props: ScreenProps) {
  const [view, setView] = useState<'main' | 'grocery'>('main');
  return view === 'grocery' ? <Grocery {...props} back={() => setView('main')} /> : <SavingsMain {...props} openGrocery={() => setView('grocery')} />;
}

function SavingsMain({ currentMonth, today, openGrocery }: ScreenProps & { openGrocery: () => void }) {
  const { space, update } = useStore();
  const toast = useToast();
  if (!space) return null;
  const tips = insights(space, currentMonth, Number(today.slice(8)));
  const noDelivery = noDeliveryProgress(space, today);
  const roundUp = roundUpPending(space);
  const firstGoal = space.goals.find((g) => g.saved < g.target);

  return (
    <>
      <div><h1>Ahorra</h1><p className="sub">Recomendaciones según tus gastos de {monthLabel(currentMonth).toLowerCase()}.</p></div>
      <button type="button" className="entry" onClick={openGrocery}>
        <CatIcon category="super" />
        <span><b>Comparar supermercados</b><small>Tu lista de compras en {STORES.length} supermercados</small></span>
        <span aria-hidden="true">›</span>
      </button>

      <div className="section-label">Para ti este mes</div>
      {tips.length === 0 && <div className="card empty">Cuando registres gastos, aquí verás recomendaciones para ahorrar.</div>}
      {tips.map((t) => (
        <section key={t.id} className="card tip">
          <CatIcon category={t.category} />
          <div>
            <b>{t.title}</b>
            <p>{t.detail}</p>
            {t.action && (
              <button type="button" className="btn soft sm" onClick={() => {
                if (t.action!.kind === 'open-grocery') openGrocery();
                else { update((s) => { s.challenges.noDeliverySince = today; }); toast('Reto "Semana sin delivery" iniciado'); }
              }}>{t.action.label}</button>
            )}
          </div>
        </section>
      ))}

      <div className="section-label">Retos</div>
      <section className="card challenge">
        <div className="top">
          <b>Semana sin delivery</b>
          {noDelivery ? (
            noDelivery.broken ? <span className="pill warn">Se cortó</span>
              : noDelivery.day >= 7 ? <span className="pill ok">¡Logrado!</span>
              : <span className="pill ok">Día {noDelivery.day} de 7</span>
          ) : <span className="pill">No iniciado</span>}
        </div>
        <p>Siete días sin pedir comida a domicilio. Se corta si aparece un gasto de Rappi, PedidosYa o Uber Eats.</p>
        {noDelivery && !noDelivery.broken && <div className="bar"><span style={{ width: `${(noDelivery.day / 7) * 100}%` }} /></div>}
        <button type="button" className={`btn sm ${noDelivery ? 'soft' : ''}`} style={{ justifySelf: 'start' }}
          onClick={() => update((s) => { s.challenges.noDeliverySince = noDelivery && !noDelivery.broken ? null : today; })}>
          {noDelivery && !noDelivery.broken ? 'Dejar el reto' : noDelivery ? 'Volver a intentarlo' : 'Unirme'}
        </button>
      </section>
      <section className="card challenge">
        <div className="top">
          <b>Redondeo a la luca</b>
          {space.challenges.roundUpSince ? <span className="pill ok">{fmt(roundUp)} por mover</span> : <span className="pill">Apagado</span>}
        </div>
        <p>Cada gasto se redondea a los mil pesos y la diferencia se junta para {firstGoal ? `"${firstGoal.name}"` : 'una meta'}.</p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className={`btn sm ${space.challenges.roundUpSince ? 'soft' : ''}`}
            onClick={() => update((s) => { s.challenges.roundUpSince = s.challenges.roundUpSince ? null : today; s.challenges.roundUpMoved = 0; })}>
            {space.challenges.roundUpSince ? 'Apagar' : 'Activar'}
          </button>
          {roundUp > 0 && firstGoal && (
            <button type="button" className="btn sm" onClick={() => {
              update((s) => { const g = s.goals.find((x) => x.id === firstGoal.id)!; g.saved += roundUp; s.challenges.roundUpMoved += roundUp; });
              toast(`${fmt(roundUp)} movidos a "${firstGoal.name}"`);
            }}>Mover a la meta</button>
          )}
        </div>
      </section>

      <Goals currentMonth={currentMonth} />
    </>
  );
}

function Goals({ currentMonth }: { currentMonth: string }) {
  const { space, update } = useStore();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ name: '', target: 0, deadline: shiftMonth(currentMonth, 6) });
  const [contrib, setContrib] = useState<Record<string, number>>({});
  const [error, setError] = useState('');
  if (!space) return null;

  function create(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim() || !form.target) return setError('Escribe el nombre y el monto de la meta.');
    update((s) => { s.goals.push({ id: newId(), name: form.name.trim(), target: form.target, saved: 0, deadline: form.deadline }); });
    setForm({ name: '', target: 0, deadline: shiftMonth(currentMonth, 6) });
    setAdding(false);
    setError('');
    toast('Meta creada');
  }

  return (
    <>
      <div className="section-label">Metas</div>
      {space.goals.map((g) => {
        const pct = Math.min(100, (g.saved / g.target) * 100);
        return (
          <section key={g.id} className="card goal">
            <div className="top"><b>{g.name}</b><span className={`pill ${pct >= 100 ? 'ok' : ''}`}>{Math.round(pct)}%</span></div>
            <div className="bar"><span style={{ width: `${pct}%` }} /></div>
            <span className="num" style={{ fontSize: 14 }}>{fmt(g.saved)} de {fmt(g.target)}</span>
            {pct < 100 && <p className="sub">Para llegar en {monthLabel(g.deadline).toLowerCase()}: {fmt(monthlyForGoal(g, currentMonth))} al mes.</p>}
            <div className="row-add">
              <MoneyInput value={contrib[g.id] ?? 0} onChange={(n) => setContrib({ ...contrib, [g.id]: n })} placeholder="Monto a aportar" aria-label={`Aporte a ${g.name}`} />
              <button type="button" className="btn soft sm" disabled={!contrib[g.id]} onClick={() => {
                update((s) => { s.goals.find((x) => x.id === g.id)!.saved += contrib[g.id]; });
                toast(`${fmt(contrib[g.id])} aportados a "${g.name}"`);
                setContrib({ ...contrib, [g.id]: 0 });
              }}>Aportar</button>
            </div>
          </section>
        );
      })}
      {adding ? (
        <form className="card" onSubmit={create}>
          <div className="card-h"><h2>Nueva meta</h2></div>
          <label className="field">Nombre<input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ej. Vacaciones" autoFocus /></label>
          <div className="row2">
            <label className="field">Monto<MoneyInput value={form.target} onChange={(n) => setForm({ ...form, target: n })} placeholder="$0" /></label>
            <label className="field">¿Para cuándo?<input className="input" type="month" min={currentMonth} value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value || form.deadline })} /></label>
          </div>
          {error && <p className="err" role="alert">{error}</p>}
          <div className="row2">
            <button className="btn soft" type="button" onClick={() => { setAdding(false); setError(''); }}>Cancelar</button>
            <button className="btn" type="submit">Crear meta</button>
          </div>
        </form>
      ) : (
        <button className="btn soft" type="button" onClick={() => setAdding(true)}>+ Nueva meta</button>
      )}
    </>
  );
}

function Grocery({ back, today }: ScreenProps & { back: () => void }) {
  const { space, update, mode } = useStore();
  const toast = useToast();
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  if (!space) return null;
  const list = space.shopping;
  const cmp = compareList(list);
  const suggestions = Object.keys(PRODUCTS).filter((k) => !list.some((i) => i.key === k)).slice(0, 6);
  const addKey = (key: string) => update((s) => { const it = s.shopping.find((i) => i.key === key); if (it) it.qty += 1; else s.shopping.push({ key, qty: 1 }); });

  return (
    <>
      <button className="linkbtn" type="button" onClick={back}>← Volver a Ahorra</button>
      <div><h1>¿Dónde sale más barato?</h1><p className="sub">Arma tu lista y compara {STORES.length} supermercados.</p></div>

      {cmp && (
        <>
          <section className="card best-box">
            <span className="field-label">Más barato: {cmp.cheapest.store}</span>
            <span className="big2 num">{fmt(cmp.cheapest.total)}</span>
            <p className="sub">
              Ahorras <b>{fmt(cmp.priciest.total - cmp.cheapest.total)}</b> frente a {cmp.priciest.store}.
              {cmp.split.total < cmp.cheapest.total - 500 && ` Si divides la compra entre ${cmp.split.stores[0]} y ${cmp.split.stores[1]}, pagas ${fmt(cmp.split.total)}.`}
            </p>
            <button className="btn sm" type="button" style={{ justifySelf: 'start' }} onClick={() => {
              const i = cmp.cheapest.index;
              const total = list.reduce((sum, it) => sum + price(it.key, i) * it.qty, 0);
              update((s) => { s.transactions.unshift({ id: newId(), date: today, title: `Compra en ${STORES[i].name}`, category: 'super', amount: total, paidBy: myMember(space, mode).id, source: 'grocery' }); });
              toast(`Compra de ${fmt(total)} registrada`);
            }}>Registrar compra en {cmp.cheapest.store}</button>
          </section>
          <section className="card">
            <div className="card-h"><h2>Total por supermercado</h2><span>Precios referenciales de ejemplo</span></div>
            {cmp.totals.map((t, i) => (
              <div key={t.store} className={`store ${i === 0 ? 'best' : ''}`}>
                <b>{t.store} {i === 0 && <span className="pill ok">Más barato</span>}</b>
                <span className="amt">{fmt(t.total)}</span>
                <div className="bar"><span style={{ width: `${(t.total / cmp.priciest.total) * 100}%` }} /></div>
              </div>
            ))}
          </section>
        </>
      )}

      <section className="card">
        <div className="card-h"><h2>Mi lista</h2><span>{list.reduce((s, i) => s + i.qty, 0)} productos</span></div>
        <form className="row-add" onSubmit={(e) => {
          e.preventDefault();
          const key = findProduct(query);
          if (!key) return setError('Ese producto todavía no está en el catálogo.');
          addKey(key); setQuery(''); setError('');
        }}>
          <input className="input" list="catalog" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Agregar producto" aria-label="Agregar producto" autoComplete="off" />
          <datalist id="catalog">{Object.values(PRODUCTS).map((p) => <option key={p.name} value={p.name} />)}</datalist>
          <button className="btn sm" type="submit">Agregar</button>
        </form>
        {error && <p className="err" role="alert">{error}</p>}
        {suggestions.length > 0 && (
          <div className="chips">{suggestions.map((k) => <button key={k} type="button" className="chip" onClick={() => addKey(k)}>+ {PRODUCTS[k].name}</button>)}</div>
        )}
        <div className="list">
          {list.length === 0 && <p className="sub">Tu lista está vacía. Agrega productos para comparar.</p>}
          {list.map((it, i) => (
            <div key={it.key} className="li">
              <span>{PRODUCTS[it.key]?.name ?? it.key}</span>
              <span className="qty">
                <button type="button" aria-label="Menos" onClick={() => update((s) => { s.shopping[i].qty = Math.max(1, s.shopping[i].qty - 1); })}>−</button>
                <span>{it.qty}</span>
                <button type="button" aria-label="Más" onClick={() => update((s) => { s.shopping[i].qty += 1; })}>+</button>
              </span>
              <button type="button" className="del" aria-label={`Quitar ${PRODUCTS[it.key]?.name}`} onClick={() => update((s) => { s.shopping.splice(i, 1); })}>×</button>
            </div>
          ))}
        </div>
      </section>
      <p className="sub">Los precios son referenciales de ejemplo mientras se conecta una fuente de precios reales de cada supermercado.</p>
    </>
  );
}
