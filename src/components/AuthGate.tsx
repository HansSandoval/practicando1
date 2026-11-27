'use client';

import { useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { INVITE_PARAM, supabase } from '@/sync/cloud';
import { PENDING_INVITE_KEY, StoreProvider, type Mode } from '@/state/store';
import LukaApp from './LukaApp';

const LOCAL_MODE_KEY = 'luka:sin-cuenta';

function storageGet(store: 'local' | 'session', key: string): string | null {
  try {
    return (store === 'local' ? localStorage : sessionStorage).getItem(key);
  } catch {
    return null;
  }
}
function storageSet(store: 'local' | 'session', key: string, value: string | null) {
  try {
    const s = store === 'local' ? localStorage : sessionStorage;
    if (value === null) s.removeItem(key);
    else s.setItem(key, value);
  } catch {
    // Sin almacenamiento disponible.
  }
}

/** Guarda el código de invitación del enlace y lo quita de la dirección. */
function captureInvite(): boolean {
  const url = new URL(window.location.href);
  const code = url.searchParams.get(INVITE_PARAM);
  if (code) {
    storageSet('session', PENDING_INVITE_KEY, code);
    url.searchParams.delete(INVITE_PARAM);
    window.history.replaceState(null, '', url.pathname + url.search + url.hash);
  }
  return !!storageGet('session', PENDING_INVITE_KEY);
}

export default function AuthGate() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [localMode, setLocalMode] = useState(() => storageGet('local', LOCAL_MODE_KEY) === '1');
  const [invited] = useState(captureInvite);

  useEffect(() => {
    const sb = supabase();
    sb.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = sb.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = session?.user.id;
  const email = session?.user.email ?? '';
  const mode = useMemo<Mode | null>(() => {
    if (userId) return { kind: 'cloud', userId, email };
    if (localMode && !invited) return { kind: 'local' };
    return null;
  }, [userId, email, localMode, invited]);

  if (session === undefined) return <div className="empty" style={{ paddingTop: 80 }}>Cargando…</div>;
  if (!mode) {
    return (
      <AuthScreen
        invited={invited}
        onLocal={() => {
          storageSet('local', LOCAL_MODE_KEY, '1');
          setLocalMode(true);
        }}
      />
    );
  }
  return (
    <StoreProvider key={mode.kind === 'cloud' ? mode.userId : 'local'} mode={mode}>
      <LukaApp
        onSignOut={async () => {
          if (mode.kind === 'cloud') await supabase().auth.signOut();
          storageSet('local', LOCAL_MODE_KEY, null);
          setLocalMode(false);
        }}
      />
    </StoreProvider>
  );
}

function translate(message: string): string {
  if (/invalid login credentials/i.test(message)) return 'Correo o contraseña incorrectos.';
  if (/email not confirmed/i.test(message)) return 'Todavía no confirmas tu correo. Revisa tu bandeja de entrada (y la de spam).';
  if (/already registered|already been registered/i.test(message)) return 'Ese correo ya tiene cuenta. Usa "Entrar".';
  if (/password should be at least/i.test(message)) return 'La contraseña debe tener al menos 6 caracteres.';
  if (/rate limit|too many/i.test(message)) return 'Demasiados intentos. Espera unos minutos y vuelve a probar.';
  if (/invalid email|unable to validate email/i.test(message)) return 'Revisa que el correo esté bien escrito.';
  return message;
}

function AuthScreen({ invited, onLocal }: { invited: boolean; onLocal: () => void }) {
  const [tab, setTab] = useState<'signup' | 'signin'>('signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!email.trim() || password.length < 6) return setError('Escribe tu correo y una contraseña de al menos 6 caracteres.');
    setBusy(true);
    const sb = supabase();
    const { data, error: err } =
      tab === 'signup'
        ? await sb.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: window.location.origin } })
        : await sb.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (err) return setError(translate(err.message));
    if (tab === 'signup' && !data.session) setSent(true);
  }

  if (sent) {
    return (
      <main className="onb">
        <div className="brand">luka<i>.</i></div>
        <h1>Revisa tu correo</h1>
        <p className="sub">Te enviamos un enlace a <b>{email}</b> para confirmar tu cuenta. Ábrelo y vuelve aquí.</p>
        <p className="sub">Si no aparece en unos minutos, revisa la carpeta de spam.</p>
        <button className="btn soft" type="button" onClick={() => { setSent(false); setTab('signin'); }}>Ya confirmé, quiero entrar</button>
      </main>
    );
  }

  return (
    <main className="onb">
      <div className="brand">luka<i>.</i></div>
      <h1>{invited ? 'Te invitaron a un espacio en Luka' : 'Ordena la plata de quien tú elijas'}</h1>
      <p className="sub">
        {invited
          ? 'Crea tu cuenta (o entra si ya tienes una) para unirte y ver los mismos datos.'
          : 'Con tu cuenta, tus datos se sincronizan entre tus dispositivos y con tu pareja o tu casa.'}
      </p>
      <div className="chips" role="group" aria-label="Cuenta">
        <button type="button" className="chip" aria-pressed={tab === 'signup'} onClick={() => { setTab('signup'); setError(''); }}>Crear cuenta</button>
        <button type="button" className="chip" aria-pressed={tab === 'signin'} onClick={() => { setTab('signin'); setError(''); }}>Entrar</button>
      </div>
      <form className="card" onSubmit={submit}>
        <label className="field">Correo<input className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        <label className="field">Contraseña<input className="input" type="password" autoComplete={tab === 'signup' ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} minLength={6} required /></label>
        {error && <p className="err" role="alert">{error}</p>}
        <button className="btn" type="submit" disabled={busy}>{busy ? 'Un momento…' : tab === 'signup' ? 'Crear cuenta' : 'Entrar'}</button>
      </form>
      {!invited && (
        <div className="foot">
          <button className="linkbtn" type="button" style={{ justifySelf: 'center' }} onClick={onLocal}>Probar sin cuenta (los datos quedan en este dispositivo)</button>
          <span className="trial">14 días gratis. Después $3.990 al mes.</span>
        </div>
      )}
    </main>
  );
}
