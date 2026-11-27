'use client';

import { balances, fixedAmountFor, isPaid, settleUp, summarize } from '@/domain/budget';
import { fmt, monthLabel, newId } from '@/domain/money';
import { myMember, useStore } from '@/state/store';
import type { ScreenProps } from '../LukaApp';
import { Avatar, BUCKET_COLORS, CatIcon, Donut, MonthNav, useToast } from '../ui';

export default function Home({ month, setMonth, currentMonth, today, go }: ScreenProps) {
  const { space, update, mode } = useStore();
  const toast = useToast();
  if (!space) return null;
  const s = summarize(space, month);
  const solo = space.members.length === 1;
  const used = s.surplus > 0 ? Math.min(100, (s.spent / s.surplus) * 100) : s.spent > 0 ? 100 : 0;
  const debts = solo ? [] : settleUp(balances(space));
  const memberIndex = (id: string) => space.members.findIndex((m) => m.id === id);
  const name = (id: string) => space.members.find((m) => m.id === id)?.name ?? '';
  const todayDay = Number(today.slice(8));
  const pending = space.fixed.filter((f) => !isPaid(f, month)).sort((a, b) => a.dueDay - b.dueDay);
  const greeting = solo ? `Hola, ${myMember(space, mode).name}` : new Intl.ListFormat('es', { type: 'conjunction' }).format(space.members.map((m) => m.name));
  const noIncome = s.income === 0;

  function settle() {
    update((sp) => {
      for (const d of settleUp(balances(sp))) sp.transfers.push({ id: newId(), date: today, ...d });
    });
    toast('Cuentas saldadas. Quedaron a mano.');
  }

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'end', gap: 8, flexWrap: 'wrap' }}>
        <div><h1>{greeting}</h1><p className="sub">{monthLabel(month)}</p></div>
        <MonthNav month={month} onChange={setMonth} max={currentMonth} />
      </div>

      <section className="card hero" aria-label="Disponible del mes">
        <span className="lbl">{solo ? 'Te queda' : 'Les queda'} {month === currentMonth ? 'este mes' : 'ese mes'} para gastar</span>
        <span className="big num">{fmt(s.available)}</span>
        <div className="meter" aria-hidden="true"><span style={{ width: `${used}%` }} /></div>
        <div className="row"><span>Gastado {fmt(s.spent)}</span><span>Disponible del mes {fmt(s.surplus)}</span></div>
      </section>

      {noIncome && (
        <section className="card">
          <b>Agrega {solo ? 'tu sueldo' : 'los sueldos'} para calcular cuánto queda</b>
          <p className="sub">Con los sueldos y los gastos fijos, Luka reparte el sobrante según tu plan.</p>
          <button className="btn sm" type="button" onClick={() => go('plan')} style={{ justifySelf: 'start' }}>Ir a Plan</button>
        </section>
      )}

      {!noIncome && (
        <section className="card">
          <div className="card-h"><h2>Plan del sobrante</h2><span>{space.plan.buckets.map((b) => b.pct).join(' / ')}</span></div>
          <div className="plan">
            <Donut buckets={space.plan.buckets} />
            <div className="legend">
              {space.plan.buckets.map((b, i) => (
                <div key={b.name + i}><i style={{ background: BUCKET_COLORS[i % BUCKET_COLORS.length] }} /><span>{b.name}</span><b>{fmt((Math.max(0, s.surplus) * b.pct) / 100)}</b></div>
              ))}
            </div>
          </div>
        </section>
      )}

      {!solo && (
        <section className="card">
          <div className="card-h"><h2>Cuentas entre ustedes</h2><span>Según sueldos</span></div>
          {debts.length ? (
            <>
              {debts.map((d, i) => (
                <div key={i} className="owe">
                  <Avatar name={name(d.from)} index={memberIndex(d.from)} />
                  <span style={{ flex: 1 }}>{name(d.from)} le debe a {name(d.to)}</span>
                  <strong className="num">{fmt(d.amount)}</strong>
                </div>
              ))}
              <button className="btn sm" type="button" style={{ justifySelf: 'start' }} onClick={settle}>Marcar como pagado</button>
            </>
          ) : (
            <p className="sub">Están a mano. Nadie le debe a nadie.</p>
          )}
        </section>
      )}

      <section className="card">
        <div className="card-h"><h2>Próximos pagos</h2><span>{pending.length ? `${pending.length} ${pending.length === 1 ? 'pendiente' : 'pendientes'}` : ''}</span></div>
        {space.fixed.length === 0 ? (
          <div className="empty">
            <span>Agrega tus gastos fijos (arriendo, luz, internet) para ver lo que queda de verdad.</span>
            <button className="btn sm" type="button" onClick={() => go('gastos')}>Agregar gastos fijos</button>
          </div>
        ) : pending.length === 0 ? (
          <p className="sub">Todo pagado este mes.</p>
        ) : (
          <div className="list">
            {pending.map((f) => {
              const days = f.dueDay - todayDay;
              const current = month === currentMonth;
              const pill = !current ? <span className="pill">Día {f.dueDay}</span>
                : days < 0 ? <span className="pill warn">Vencido</span>
                : days <= 3 ? <span className="pill warn">{days === 0 ? 'Vence hoy' : `Vence en ${days} día${days > 1 ? 's' : ''}`}</span>
                : <span className="pill">Día {f.dueDay}</span>;
              return (
                <div key={f.id} className="item">
                  <CatIcon category="cuentas" />
                  <div><span className="t">{f.name}</span><small>{pill}</small></div>
                  <span className="amt">{fmt(fixedAmountFor(f, month))}</span>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}
