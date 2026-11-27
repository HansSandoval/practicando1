'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, type ReactNode } from 'react';
import type { LukaState, Space } from '@/domain/types';

const STORAGE_KEY = 'luka:v1';

const initial: LukaState = { version: 1, onboarded: false, spaces: [], activeSpaceId: null, isDemo: false };

type Action =
  | { type: 'onboard'; spaces: Space[]; isDemo: boolean }
  | { type: 'reset' }
  | { type: 'setActive'; id: string }
  | { type: 'addSpace'; space: Space }
  | { type: 'updateSpace'; id: string; recipe: (s: Space) => Space };

function reducer(state: LukaState, action: Action): LukaState {
  switch (action.type) {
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

interface StoreValue {
  state: LukaState;
  space: Space | null;
  dispatch: (a: Action) => void;
  /** Modifica el espacio activo sobre una copia. */
  update: (recipe: (s: Space) => void) => void;
}

const StoreContext = createContext<StoreValue | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  // El proveedor solo se monta en el navegador (ver ClientRoot), así que puede leer lo guardado al iniciar.
  const [state, dispatch] = useReducer(reducer, undefined, () => readStored() ?? initial);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Sin almacenamiento disponible (modo privado): la app sigue funcionando en memoria.
    }
  }, [state]);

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

  const value = useMemo(() => ({ state, space, dispatch, update }), [state, space, update]);
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreValue {
  const v = useContext(StoreContext);
  if (!v) throw new Error('useStore debe usarse dentro de StoreProvider');
  return v;
}
