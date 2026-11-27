'use client';

import { useState } from 'react';
import { demoSpaces, newSpace, SPACE_ORDER } from '@/domain/factory';
import type { Member, SpaceKind } from '@/domain/types';
import { useStore } from '@/state/store';
import { Icon, MoneyInput } from './ui';

type Person = Omit<Member, 'id'>;

export const KIND_INFO: Record<SpaceKind, { title: string; detail: string; icon: string; color: string }> = {
  personal: { title: 'Solo yo', detail: 'Mi sueldo, mis cuentas, mi ahorro.', icon: 'user', color: 'var(--sp-personal)' },
  pareja: { title: 'Con mi pareja', detail: 'Reparto justo y plata en común.', icon: 'heart', color: 'var(--sp-pareja)' },
  casa: { title: 'Con mi casa', detail: 'Familia o roommates: cuentas y quién debe.', icon: 'home', color: 'var(--sp-casa)' },
};

export function KindOption({ kind, checked, onChange, type = 'checkbox' }: { kind: SpaceKind; checked: boolean; onChange: (v: boolean) => void; type?: 'checkbox' | 'radio' }) {
  const info = KIND_INFO[kind];
  return (
    <label className="opt" style={{ ['--cc' as string]: info.color }}>
      <input type={type} name="kind" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="ico" aria-hidden="true"><Icon name={info.icon} /></span>
      <span><b>{info.title}</b><small>{info.detail}</small></span>
      <span className="tick" aria-hidden="true">✓</span>
    </label>
  );
}

/** Personas adicionales de un espacio compartido (la pareja o quienes viven en la casa). */
export function OthersForm({ kind, others, setOthers }: { kind: SpaceKind; others: Person[]; setOthers: (p: Person[]) => void }) {
  const set = (i: number, patch: Partial<Person>) => setOthers(others.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  return (
    <div className="card">
      <div className="card-h"><h2>{kind === 'pareja' ? 'Tu pareja' : 'Quienes viven contigo'}</h2></div>
      {others.map((p, i) => (
        <div key={i} className="row2">
          <label className="field">Nombre<input className="input" value={p.name} onChange={(e) => set(i, { name: e.target.value })} placeholder={kind === 'pareja' ? 'Ej. Deylin' : 'Ej. Martín'} /></label>
          <label className="field">Sueldo o aporte<MoneyInput value={p.income} onChange={(n) => set(i, { income: n })} placeholder="$0" /></label>
        </div>
      ))}
      {kind === 'casa' && (
        <button type="button" className="linkbtn" onClick={() => setOthers([...others, { name: '', income: 0 }])}>+ Agregar otra persona</button>
      )}
      <p className="sub">El sueldo se usa para repartir los gastos compartidos de forma proporcional. Puedes dejarlo en cero y se reparte en partes iguales.</p>
    </div>
  );
}

export default function Onboarding() {
  const { dispatch, mode } = useStore();
  const [step, setStep] = useState<1 | 2>(1);
  const [kinds, setKinds] = useState<SpaceKind[]>(['pareja']);
  const [me, setMe] = useState<Person>({ name: '', income: 0 });
  const [partner, setPartner] = useState<Person[]>([{ name: '', income: 0 }]);
  const [house, setHouse] = useState<Person[]>([{ name: '', income: 0 }]);
  const [error, setError] = useState('');

  const toggle = (k: SpaceKind, on: boolean) => setKinds((prev) => SPACE_ORDER.filter((x) => (x === k ? on : prev.includes(x))));

  function finish() {
    if (!me.name.trim()) return setError('Escribe tu nombre para continuar.');
    const named = (list: Person[]) => list.filter((p) => p.name.trim()).map((p) => ({ ...p, name: p.name.trim() }));
    if (kinds.includes('pareja') && !named(partner).length) return setError('Escribe el nombre de tu pareja.');
    const you = { ...me, name: me.name.trim() };
    const spaces = kinds.map((k) =>
      newSpace(k, k === 'personal' ? [you] : k === 'pareja' ? [you, ...named(partner)] : [you, ...named(house)]),
    );
    dispatch({ type: 'onboard', spaces, isDemo: false });
  }

  return (
    <main className="onb">
      <div className="brand">luka<i>.</i></div>
      <div className="steps-dots" aria-label={`Paso ${step} de 2`}><span className="on" /><span className={step === 2 ? 'on' : ''} /></div>

      {step === 1 ? (
        <>
          <h1>¿Con quién vas a ordenar la plata?</h1>
          <p className="sub">Elige uno o más. Puedes agregar otro espacio cuando quieras.</p>
          {SPACE_ORDER.map((k) => <KindOption key={k} kind={k} checked={kinds.includes(k)} onChange={(v) => toggle(k, v)} />)}
          <div className="foot">
            <button className="btn" type="button" disabled={!kinds.length} onClick={() => setStep(2)}>Continuar</button>
            {mode.kind === 'local' && (
              <button className="linkbtn" type="button" style={{ justifySelf: 'center' }} disabled={!kinds.length}
                onClick={() => dispatch({ type: 'onboard', spaces: demoSpaces(kinds), isDemo: true })}>
                Ver Luka con datos de ejemplo
              </button>
            )}
          </div>
        </>
      ) : (
        <>
          <h1>Cuéntanos de ti</h1>
          <div className="card">
            <div className="row2">
              <label className="field">Tu nombre<input className="input" value={me.name} onChange={(e) => setMe({ ...me, name: e.target.value })} autoFocus /></label>
              <label className="field">Tu sueldo mensual<MoneyInput value={me.income} onChange={(n) => setMe({ ...me, income: n })} placeholder="$0" /></label>
            </div>
          </div>
          {kinds.includes('pareja') && <OthersForm kind="pareja" others={partner} setOthers={setPartner} />}
          {kinds.includes('casa') && <OthersForm kind="casa" others={house} setOthers={setHouse} />}
          {error && <p className="err" role="alert">{error}</p>}
          <div className="foot">
            <button className="btn" type="button" onClick={finish}>Empezar prueba gratis</button>
            <span className="trial">14 días gratis. Después $3.990 al mes.</span>
            <button className="linkbtn" type="button" style={{ justifySelf: 'center' }} onClick={() => { setError(''); setStep(1); }}>Volver</button>
          </div>
        </>
      )}
    </main>
  );
}
