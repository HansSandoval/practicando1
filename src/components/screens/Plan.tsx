'use client';

import { useState } from 'react';
import { planTotal, summarize, TEMPLATES } from '@/domain/budget';
import { fmt } from '@/domain/money';
import type { Member } from '@/domain/types';
import { createInvite, INVITE_PARAM } from '@/sync/cloud';
import { useStore } from '@/state/store';
import type { ScreenProps } from '../LukaApp';
import { Avatar, CatIcon, MoneyInput, Sheet } from '../ui';

/** Campo de nombre que solo guarda cuando no está vacío, para no enviar nombres en blanco. */
function NameInput({ value, onCommit, label }: { value: string; onCommit: (v: string) => void; label: string }) {
  const [draft, setDraft] = useState(value);
  const [last, setLast] = useState(value);
  if (value !== last) {
    setLast(value);
    setDraft(value);
  }
  return (
    <input className="input" value={draft} aria-label={label} style={{ padding: '8px 10px' }} maxLength={60}
      onChange={(e) => { setDraft(e.target.value); if (e.target.value.trim()) onCommit(e.target.value.trim()); }}
      onBlur={() => { if (!draft.trim()) setDraft(value); }} />
  );
}

function InviteSheet({ spaceId, member, onClose }: { spaceId: string; member: Member; onClose: () => void }) {
  const [link, setLink] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  async function generate() {
    setBusy(true);
    setError('');
    try {
      const code = await createInvite(spaceId, member.id);
      setLink(`${window.location.origin}/?${INVITE_PARAM}=${code}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo crear la invitación.');
    } finally {
      setBusy(false);
    }
  }
  const message = `Te invito a Luka para que llevemos juntos las cuentas: ${link}`;

  return (
    <Sheet onClose={onClose} label={`Invitar a ${member.name}`}>
      <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800 }}>Invitar a {member.name}</h2>
      <p className="sub">Cuando {member.name} abra el enlace y cree su cuenta, verá los mismos datos de este espacio y podrá registrar gastos. El enlace dura 7 días y sirve una sola vez.</p>
      {!link ? (
        <button className="btn" type="button" onClick={generate} disabled={busy}>{busy ? 'Creando…' : 'Crear enlace de invitación'}</button>
      ) : (
        <>
          <input className="input" readOnly value={link} aria-label="Enlace de invitación" onFocus={(e) => e.target.select()} />
          <div className="row2">
            <button className="btn soft" type="button" onClick={async () => {
              try { await navigator.clipboard.writeText(link); setCopied(true); } catch { setError('No se pudo copiar. Selecciona el enlace y cópialo a mano.'); }
            }}>{copied ? 'Copiado' : 'Copiar enlace'}</button>
            <a className="btn" style={{ textAlign: 'center', textDecoration: 'none' }} href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">Enviar por WhatsApp</a>
          </div>
        </>
      )}
      {error && <p className="err" role="alert">{error}</p>}
      <button className="btn soft" type="button" onClick={onClose}>Cerrar</button>
    </Sheet>
  );
}

export default function Plan({ month }: ScreenProps) {
  const { space, update, mode } = useStore();
  const [inviting, setInviting] = useState<Member | null>(null);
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
              <div style={{ display: 'grid', gap: 4, minWidth: 0 }}>
                <NameInput value={m.name} label={`Nombre de ${m.name}`} onCommit={(v) => update((sp) => { sp.members[i].name = v; })} />
                {mode.kind === 'cloud' && i > 0 && (
                  m.userId ? <span className="pill ok" style={{ justifySelf: 'start' }}>Conectado</span>
                    : <button type="button" className="linkbtn" style={{ padding: 0 }} onClick={() => setInviting(m)}>Invitar a {m.name}</button>
                )}
              </div>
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
      {inviting && <InviteSheet spaceId={space.id} member={inviting} onClose={() => setInviting(null)} />}
    </>
  );
}
