'use client';

import { useState } from 'react';
import { CATEGORIES } from '@/domain/budget';
import { newSpace, SPACE_LABEL, SPACE_ORDER } from '@/domain/factory';
import { dateKey, fmt, monthKey, newId } from '@/domain/money';
import type { Category, Member, SpaceKind } from '@/domain/types';
import { myMember, useStore } from '@/state/store';
import Onboarding, { KindOption, OthersForm } from './Onboarding';
import Expenses from './screens/Expenses';
import Home from './screens/Home';
import ImportStatement from './screens/ImportStatement';
import Plan from './screens/Plan';
import Savings from './screens/Savings';
import { Icon, MoneyInput, Sheet, ToastProvider, useToast } from './ui';

export type Tab = 'inicio' | 'gastos' | 'importar' | 'plan' | 'ahorra';

export interface ScreenProps {
  month: string;
  setMonth: (m: string) => void;
  currentMonth: string;
  today: string;
  go: (t: Tab) => void;
}

export default function LukaApp({ onSignOut }: { onSignOut: () => void }) {
  const { state, mode, sync, syncError, refresh } = useStore();
  if (mode.kind === 'cloud' && sync === 'loading') return <div className="empty" style={{ paddingTop: 80 }}>Cargando tus datos…</div>;
  if (mode.kind === 'cloud' && sync === 'error' && !state.spaces.length) {
    return (
      <main className="onb">
        <div className="brand">luka<i>.</i></div>
        <h1>No pudimos cargar tus datos</h1>
        <p className="sub">{syncError || 'Revisa tu conexión a internet.'}</p>
        <button className="btn" type="button" onClick={refresh}>Reintentar</button>
        <button className="linkbtn" type="button" style={{ justifySelf: 'center' }} onClick={onSignOut}>Cerrar sesión</button>
      </main>
    );
  }
  if (!state.onboarded || !state.spaces.length) return <Onboarding />;
  return (
    <ToastProvider>
      <Shell onSignOut={onSignOut} />
    </ToastProvider>
  );
}

const SYNC_LABEL = { loading: 'Cargando…', saving: 'Guardando…', saved: 'Guardado', error: 'Sin guardar' } as const;

function Shell({ onSignOut }: { onSignOut: () => void }) {
  const { state, space, dispatch, mode, sync } = useStore();
  const toast = useToast();
  const now = new Date();
  const currentMonth = monthKey(now);
  const [tab, setTab] = useState<Tab>('inicio');
  const [month, setMonth] = useState(currentMonth);
  const [sheet, setSheet] = useState<null | 'add' | 'space' | 'settings'>(null);

  if (!space) return null;
  const go = (t: Tab) => {
    setTab(t);
    window.scrollTo({ top: 0 });
  };
  const props: ScreenProps = { month, setMonth, currentMonth, today: dateKey(now), go };
  const navTab = tab === 'importar' ? 'gastos' : tab;
  const missing = SPACE_ORDER.filter((k) => !state.spaces.some((s) => s.kind === k));

  return (
    <div className="app" data-space={space.kind}>
      <header className="topbar">
        <div className="brand">luka<i>.</i></div>
        <div className={`spaces ${state.spaces.length === 1 ? 'single' : ''}`} role="group" aria-label="Espacio">
          {state.spaces.length > 1 &&
            state.spaces.map((s) => (
              <button key={s.id} type="button" aria-pressed={s.id === space.id} onClick={() => dispatch({ type: 'setActive', id: s.id })}>
                {SPACE_LABEL[s.kind]}
              </button>
            ))}
        </div>
        {missing.length > 0 && (
          <button type="button" className="icon-btn" aria-label="Agregar espacio" title="Agregar espacio" onClick={() => setSheet('space')}>
            <Icon name="plus" />
          </button>
        )}
        <button type="button" className="icon-btn" aria-label="Ajustes" title="Ajustes" onClick={() => setSheet('settings')}>
          <Icon name="gear" />
        </button>
        {mode.kind === 'cloud' && <span className={`sync-dot ${sync}`} role="status" title={SYNC_LABEL[sync]} aria-label={SYNC_LABEL[sync]} />}
      </header>

      <main className="main">
        {state.isDemo && (
          <div className="demo-banner">
            <span>Estás viendo datos de ejemplo.</span>
            <button type="button" onClick={() => dispatch({ type: 'reset' })}>Empezar con mis datos</button>
          </div>
        )}
        {tab === 'inicio' && <Home {...props} />}
        {tab === 'gastos' && <Expenses {...props} />}
        {tab === 'importar' && <ImportStatement {...props} />}
        {tab === 'plan' && <Plan {...props} />}
        {tab === 'ahorra' && <Savings {...props} />}
      </main>

      <nav className="tabs" aria-label="Secciones">
        <div className="tabs-in">
          <button type="button" aria-current={navTab === 'inicio' ? 'page' : undefined} onClick={() => go('inicio')}><Icon name="home" size={22} />Inicio</button>
          <button type="button" aria-current={navTab === 'gastos' ? 'page' : undefined} onClick={() => go('gastos')}><Icon name="list" size={22} />Gastos</button>
          <button type="button" className="fab" aria-label="Registrar gasto" onClick={() => setSheet('add')}><Icon name="plus" size={26} /></button>
          <button type="button" aria-current={navTab === 'plan' ? 'page' : undefined} onClick={() => go('plan')}><Icon name="pie" size={22} />Plan</button>
          <button type="button" aria-current={navTab === 'ahorra' ? 'page' : undefined} onClick={() => go('ahorra')}><Icon name="spark" size={22} />Ahorra</button>
        </div>
      </nav>

      {sheet === 'add' && <QuickAdd onClose={() => setSheet(null)} onImport={() => { setSheet(null); go('importar'); }} onSaved={(a) => { setSheet(null); setMonth(currentMonth); toast(`Gasto de ${fmt(a)} guardado`); }} />}
      {sheet === 'space' && <AddSpace kinds={missing} onClose={() => setSheet(null)} onDone={(k) => { setSheet(null); go('inicio'); toast(`Espacio ${SPACE_LABEL[k]} creado`); }} />}
      {sheet === 'settings' && <Settings onClose={() => setSheet(null)} onSignOut={onSignOut} />}
    </div>
  );
}

function QuickAdd({ onClose, onImport, onSaved }: { onClose: () => void; onImport: () => void; onSaved: (amount: number) => void }) {
  const { space, update, mode } = useStore();
  const [amount, setAmount] = useState(0);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<Category>('super');
  const [paidBy, setPaidBy] = useState(myMember(space!, mode).id);
  const [error, setError] = useState('');

  function save(e: React.FormEvent) {
    e.preventDefault();
    if (!amount) return setError('Escribe un monto.');
    update((s) => {
      s.transactions.unshift({ id: newId(), date: dateKey(new Date()), title: title.trim() || CATEGORIES[category].name, category, amount, paidBy, source: 'manual' });
    });
    onSaved(amount);
  }

  return (
    <Sheet onClose={onClose} label="Registrar gasto">
      <form onSubmit={save} style={{ display: 'grid', gap: 12 }}>
        <MoneyInput className="amount-in num" value={amount} onChange={(n) => { setAmount(n); setError(''); }} placeholder="$0" aria-label="Monto" autoFocus />
        <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="¿En qué? (ej. Supermercado)" aria-label="Descripción" />
        <span className="field-label">Categoría</span>
        <div className="chips">
          {(Object.keys(CATEGORIES) as Category[]).map((c) => (
            <button key={c} type="button" className="chip" aria-pressed={c === category} onClick={() => setCategory(c)}>{CATEGORIES[c].name}</button>
          ))}
        </div>
        {space!.members.length > 1 && (
          <>
            <span className="field-label">Pagó</span>
            <div className="chips">
              {space!.members.map((m) => (
                <button key={m.id} type="button" className="chip" aria-pressed={m.id === paidBy} onClick={() => setPaidBy(m.id)}>{m.name}</button>
              ))}
            </div>
          </>
        )}
        {error && <p className="err" role="alert">{error}</p>}
        <button className="btn space" type="submit">Guardar gasto</button>
        <button className="linkbtn" type="button" style={{ justifySelf: 'center' }} onClick={onImport}>¿Muchos gastos? Importa tu cartola</button>
      </form>
    </Sheet>
  );
}

function AddSpace({ kinds, onClose, onDone }: { kinds: SpaceKind[]; onClose: () => void; onDone: (k: SpaceKind) => void }) {
  const { state, space, dispatch, mode } = useStore();
  const [kind, setKind] = useState<SpaceKind>(kinds[0]);
  const [others, setOthers] = useState<Omit<Member, 'id'>[]>([{ name: '', income: 0 }]);
  const [error, setError] = useState('');
  const me = myMember(space ?? state.spaces[0], mode);

  function create() {
    const named = others.filter((p) => p.name.trim()).map((p) => ({ ...p, name: p.name.trim() }));
    if (kind === 'pareja' && !named.length) return setError('Escribe el nombre de tu pareja.');
    const you = { name: me.name, income: me.income };
    dispatch({ type: 'addSpace', space: newSpace(kind, kind === 'personal' ? [you] : [you, ...named]) });
    onDone(kind);
  }

  return (
    <Sheet onClose={onClose} label="Agregar espacio">
      <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800 }}>Agregar espacio</h2>
      {kinds.map((k) => <KindOption key={k} kind={k} type="radio" checked={kind === k} onChange={() => { setKind(k); setError(''); }} />)}
      {kind !== 'personal' && <OthersForm kind={kind} others={others} setOthers={setOthers} />}
      {error && <p className="err" role="alert">{error}</p>}
      <button className="btn" type="button" onClick={create}>Crear espacio</button>
    </Sheet>
  );
}

function Settings({ onClose, onSignOut }: { onClose: () => void; onSignOut: () => void }) {
  const { dispatch, mode, sync, syncError } = useStore();
  const [confirm, setConfirm] = useState(false);
  return (
    <Sheet onClose={onClose} label="Ajustes">
      <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800 }}>Ajustes</h2>
      {mode.kind === 'cloud' ? (
        <>
          <div className="card">
            <span className="field-label">Tu cuenta</span>
            <b>{mode.email}</b>
            <span className="sub">{sync === 'error' ? `No se pudo guardar: ${syncError}` : 'Tus datos se guardan en la nube y se sincronizan con tu pareja o tu casa.'}</span>
          </div>
          <p className="sub">Para invitar a alguien a un espacio compartido, ve a Plan y toca “Invitar” junto a su nombre.</p>
          <button className="btn soft" type="button" onClick={onSignOut}>Cerrar sesión</button>
        </>
      ) : (
        <>
          <p className="sub">Estás usando Luka sin cuenta: los datos quedan solo en este navegador. Crea una cuenta para sincronizarlos entre dispositivos y con otras personas. Lo que ya ingresaste se sube automáticamente.</p>
          <button className="btn" type="button" onClick={onSignOut}>Crear cuenta o entrar</button>
          {confirm ? (
            <div className="card">
              <b>¿Borrar todos los datos de este dispositivo?</b>
              <p className="sub">Se eliminan espacios, gastos y metas. No se puede deshacer.</p>
              <div className="row2">
                <button className="btn soft" type="button" onClick={() => setConfirm(false)}>Cancelar</button>
                <button className="btn danger" type="button" onClick={() => dispatch({ type: 'reset' })}>Sí, borrar</button>
              </div>
            </div>
          ) : (
            <button className="btn danger" type="button" onClick={() => setConfirm(true)}>Borrar mis datos</button>
          )}
        </>
      )}
      <button className="btn soft" type="button" onClick={onClose}>Cerrar</button>
    </Sheet>
  );
}
