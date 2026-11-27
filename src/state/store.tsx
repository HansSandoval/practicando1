'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import type { LukaState, Space } from '@/domain/types';
import { acceptInvite, applyOps, loadSpaces, subscribe } from '@/sync/cloud';
import { diffSpace } from '@/sync/diff';

const STORAGE_KEY = 'luka:v1';
const ACTIVE_KEY = 'luka:active-space';
export const PENDING_INVITE_KEY = 'luka:pending-invite';

const initial: LukaState = { version: 1, onboarded: false, spaces: [], activeSpaceId: null, isDemo: false };

type Action =
  | { type: 'load'; spaces: Space[] }
  | { type: 'onboard'; spaces: Space[]; isDemo: boolean }
  | { type: 'reset' }
  | { type: 'setActive'; id: string }
  | { type: 'addSpace'; space: Space }
  | { type: 'updateSpace'; id: string; recipe: (s: Space) => Space };

function reducer(state: LukaState, action: Action): LukaState {
  switch (action.type) {
    case 'load': {
      const active = action.spaces.some((s) => s.id === state.activeSpaceId) ? state.activeSpaceId : action.spaces[0]?.id ?? null;
      return { ...state, spaces: action.spaces, onboarded: action.spaces.length > 0, activeSpaceId: active, isDemo: false };
    }
    case 'onboard':
      return { ...state, onboarded: true, spaces: action.spaces, activeSpaceId: action.spaces[0]?.id ?? null, isDemo: action.isDemo };
    case 'reset':
      return initial;
    case 'setActive':
      return { ...state, activeSpaceId: action.id };
    case 'addSpace':
      return { ...state, spaces: [...state.spaces, action.space], activeSpaceId: action.space.id };
    case 'updateSpace':
      return { ...state, spaces: state.spaces.map((s) => (s.id === action.id ? action.recipe(structuredClone(s)) : s)) };
  }
}

function readStored(): LukaState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LukaState;
    return parsed?.version === 1 ? parsed : null;
  } catch {
    return null;
  }
}

function safeStorage(fn: () => void) {
  try {
    fn();
  } catch {
    // Sin almacenamiento disponible (modo privado): la app sigue funcionando.
  }
}

// Evita repetir la carga inicial (y la subida de datos locales) si el efecto corre dos veces en desarrollo.
const initialLoads = new Map<string, Promise<Space[]>>();

export type Mode = { kind: 'local' } | { kind: 'cloud'; userId: string; email: string };
export type SyncStatus = 'loading' | 'saved' | 'saving' | 'error';

interface StoreValue {
  state: LukaState;
  space: Space | null;
  mode: Mode;
  sync: SyncStatus;
  syncError: string;
  dispatch: (a: Action) => void;
  /** Modifica el espacio activo sobre una copia. */
  update: (recipe: (s: Space) => void) => void;
  /** Vuelve a leer los datos desde la nube. */
  refresh: () => void;
}

const StoreContext = createContext<StoreValue | null>(null);

/** Acepta una invitación pendiente y, si la cuenta está vacía, sube los datos locales de la v0.4. */
async function initialLoad(userId: string, onInviteError: (m: string) => void): Promise<Space[]> {
  let code: string | null = null;
  safeStorage(() => { code = sessionStorage.getItem(PENDING_INVITE_KEY); });
  if (code) {
    safeStorage(() => sessionStorage.removeItem(PENDING_INVITE_KEY));
    try {
      await acceptInvite(code);
    } catch (e) {
      onInviteError(e instanceof Error ? e.message : 'No se pudo aceptar la invitación.');
    }
  }
  const spaces = await loadSpaces();
  const local = readStored();
  if (spaces.length || !local?.onboarded || local.isDemo || !local.spaces.length) return spaces;
  for (const s of local.spaces) await applyOps(diffSpace(null, s, userId));
  safeStorage(() => {
    localStorage.setItem(`${STORAGE_KEY}:subido`, JSON.stringify(local));
    localStorage.removeItem(STORAGE_KEY);
  });
  return loadSpaces();
}

export function StoreProvider({ mode, children }: { mode: Mode; children: ReactNode }) {
  const cloud = mode.kind === 'cloud';
  const [state, dispatch] = useReducer(reducer, undefined, () => {
    if (!cloud) return readStored() ?? initial;
    let active: string | null = null;
    safeStorage(() => { active = localStorage.getItem(ACTIVE_KEY); });
    return { ...initial, activeSpaceId: active };
  });
  const [sync, setSync] = useState<SyncStatus>(cloud ? 'loading' : 'saved');
  const [syncError, setSyncError] = useState('');

  // Estado de la sincronización: lo último guardado en la nube, la cola de escrituras y un contador de cambios locales.
  const synced = useRef<Map<string, Space>>(new Map());
  const queue = useRef<Promise<void>>(Promise.resolve());
  const pending = useRef(0);
  const localVersion = useRef(0);
  const loaded = useRef(false);

  const refreshRef = useRef<() => Promise<void>>(async () => {});
  const refresh = useCallback(async () => {
    if (!cloud) return;
    if (pending.current > 0) {
      // Hay escrituras en curso: se vuelve a leer cuando terminen, para no pisar cambios locales.
      queue.current = queue.current.then(() => refreshRef.current());
      return;
    }
    const version = localVersion.current;
    try {
      const spaces = await loadSpaces();
      if (version !== localVersion.current || pending.current > 0) return;
      synced.current = new Map(spaces.map((s) => [s.id, structuredClone(s)]));
      dispatch({ type: 'load', spaces });
      setSync('saved');
      setSyncError('');
    } catch (e) {
      setSync('error');
      setSyncError(e instanceof Error ? e.message : 'No se pudo conectar.');
    }
  }, [cloud]);
  useEffect(() => {
    refreshRef.current = refresh;
  }, [refresh]);

  // Carga inicial en modo nube: acepta una invitación pendiente y sube los datos locales de la v0.4 si la cuenta está vacía.
  useEffect(() => {
    if (mode.kind !== 'cloud') return;
    let cancelled = false;
    (async () => {
      try {
        const userId = mode.userId;
        if (!initialLoads.has(userId)) initialLoads.set(userId, initialLoad(userId, setSyncError));
        const spaces = await initialLoads.get(userId)!.finally(() => initialLoads.delete(userId));
        if (cancelled) return;
        synced.current = new Map(spaces.map((s) => [s.id, structuredClone(s)]));
        loaded.current = true;
        dispatch({ type: 'load', spaces });
        setSync('saved');
      } catch (e) {
        if (cancelled) return;
        setSync('error');
        setSyncError(e instanceof Error ? e.message : 'No se pudo conectar con el servidor.');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [mode]);

  // Modo local: guarda todo en el navegador.
  useEffect(() => {
    if (!cloud) safeStorage(() => localStorage.setItem(STORAGE_KEY, JSON.stringify(state)));
    else if (state.activeSpaceId) safeStorage(() => localStorage.setItem(ACTIVE_KEY, state.activeSpaceId!));
  }, [state, cloud]);

  // Modo nube: cada cambio se traduce a operaciones y se envía en orden.
  useEffect(() => {
    if (mode.kind !== 'cloud' || !loaded.current) return;
    const ops = state.spaces.flatMap((s) => diffSpace(synced.current.get(s.id) ?? null, s, mode.userId));
    if (!ops.length) return;
    synced.current = new Map(state.spaces.map((s) => [s.id, structuredClone(s)]));
    localVersion.current += 1;
    pending.current += 1;
    setSync('saving');
    queue.current = queue.current
      .then(() => applyOps(ops))
      .then(() => {
        pending.current -= 1;
        if (pending.current === 0) setSync('saved');
      })
      .catch((e) => {
        pending.current -= 1;
        setSync('error');
        setSyncError(e instanceof Error ? e.message : 'No se pudo guardar.');
        // Vuelve al estado del servidor para no mostrar datos que no se guardaron.
        localVersion.current += 1;
        void refresh();
      });
  }, [state.spaces, mode, refresh]);

  // Cambios de otras personas: tiempo real y al volver a la pestaña.
  useEffect(() => {
    if (!cloud) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void refresh(), 400);
    };
    const unsubscribe = subscribe(soon);
    const onVisible = () => document.visibilityState === 'visible' && soon();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearTimeout(timer);
      unsubscribe();
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [cloud, refresh]);

  const space = state.spaces.find((s) => s.id === state.activeSpaceId) ?? state.spaces[0] ?? null;

  const update = useCallback(
    (recipe: (s: Space) => void) => {
      if (!space) return;
      dispatch({
        type: 'updateSpace',
        id: space.id,
        recipe: (s) => {
          recipe(s);
          return s;
        },
      });
    },
    [space],
  );

  const value = useMemo(
    () => ({ state, space, mode, sync, syncError, dispatch, update, refresh: () => void refresh() }),
    [state, space, mode, sync, syncError, update, refresh],
  );
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

/** La persona de un espacio que corresponde a quien usa la app: la vinculada a su cuenta o, sin cuenta, la primera. */
export function myMember(space: Space, mode: Mode): Space['members'][number] {
  return (mode.kind === 'cloud' && space.members.find((m) => m.userId === mode.userId)) || space.members[0];
}

export function useStore(): StoreValue {
  const v = useContext(StoreContext);
  if (!v) throw new Error('useStore debe usarse dentro de StoreProvider');
  return v;
}
