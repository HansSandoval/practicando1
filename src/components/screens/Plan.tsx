'use client';

import { planTotal, summarize, TEMPLATES } from '@/domain/budget';
import { fmt } from '@/domain/money';
import { useStore } from '@/state/store';
import type { ScreenProps } from '../LukaApp';
import { Avatar, CatIcon, MoneyInput } from '../ui';

export default function Plan({ month }: ScreenProps) {
  const { space, update } = useStore();
  if (!space) return null;
  const s = summarize(space, month);
  const total = planTotal(space.plan.buckets);
  const shared = space.members.length > 1;

  return (
    <>
      <div><h1>Plan del mes</h1><p className="sub">Lo que sobra después de los gastos fijos se reparte así.</p></div>

      <section className="card">
        <div className="card-h"><h2>{shared ? 'Sueldos' : 'Tu sueldo'}</h2><span>Mensual</span></div>
        <div className="list">
          {space.members.map((m, i) => (
            <div key={m.id} className="item">
              <Avatar name={m.name} index={i} />
              <input className="input" value={m.name} aria-label={`Nombre de ${m.name}`}
                onChange={(e) => update((sp) => { sp.members[i].name = e.target.value; })} style={{ padding: '8px 10px' }} />
              <MoneyInput value={m.income} aria-label={`Sueldo de ${m.name}`} style={{ width: 130, padding: '8px 10px', textAlign: 'right' }}
                onChange={(n) => update((sp) => { sp.members[i].income = n; })} placeholder="$0" />
            </div>
          ))}
          <div className="item"><CatIcon category="cuentas" /><div><span className="t">Gastos fijos</span><small>{space.fixed.length} cuentas</small></div><span className="amt">− {fmt(s.fixed)}</span></div>
          <div className="item"><span /><div><span className="t">Sobrante</span></div><span className="amt" style={{ fontSize: 18, color: s.surplus < 0 ? 'var(--bad)' : undefined }}>{fmt(s.surplus)}</span></div>
        </div>
        {s.surplus < 0 && <p className="err">Los gastos fijos superan los ingresos. No hay sobrante para repartir.</p>}
      </section>

      <section className="card">
        <div className="card-h"><h2>Plantilla</h2></div>
        <div className="chips">
          {(Object.keys(TEMPLATES) as (keyof typeof TEMPLATES)[]).map((k) => (
            <button key={k} type="button" className="chip" aria-pressed={space.plan.template === k}
              onClick={() => update((sp) => { sp.plan = { template: k, buckets: TEMPLATES[k].buckets.map((b) => ({ ...b })) }; })}>
              {TEMPLATES[k].label}
            </button>
          ))}
          <button type="button" className="chip" aria-pressed={space.plan.template === 'personalizado'}
            onClick={() => update((sp) => { sp.plan.template = 'personalizado'; })}>Personalizado</button>
        </div>
        {space.plan.buckets.map((b, i) => (
          <div key={i} className="bucket">
            <div className="top">
              {space.plan.template === 'personalizado' ? (
                <input className="input" value={b.name} aria-label="Nombre del grupo" style={{ padding: '6px 10px', maxWidth: 200 }}
                  onChange={(e) => update((sp) => { sp.plan.buckets[i].name = e.target.value; })} />
              ) : <b>{b.name}</b>}
              <span><b>{b.pct}%</b> · <span className="amt">{fmt((Math.max(0, s.surplus) * b.pct) / 100)}</span></span>
            </div>
            <input type="range" min={0} max={100} step={5} value={b.pct} aria-label={`Porcentaje de ${b.name}`}
              onChange={(e) => update((sp) => { sp.plan.template = 'personalizado'; sp.plan.buckets[i].pct = Number(e.target.value); })} />
            {shared && (
              <div className="split">{s.perMember.map((m) => <span key={m.id}>{m.name}: {fmt((Math.max(0, m.surplus) * b.pct) / 100)}</span>)}</div>
            )}
          </div>
        ))}
        <span style={{ fontSize: 13, fontWeight: 800, color: total === 100 ? 'var(--good)' : 'var(--bad)' }}>
          {total === 100 ? 'Suma 100%. Listo.' : `Suma ${total}%. Ajusta los porcentajes para llegar a 100%.`}
        </span>
      </section>
    </>
  );
}
