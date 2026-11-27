'use client';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Space } from '@/domain/types';
import type { Op, Table } from './diff';
import { rowsToSpaces, type DbRows } from './mapping';

// La URL y la clave publicable de Supabase son públicas por diseño (la seguridad la dan las reglas de acceso
// de la base de datos). Se pueden reemplazar con variables de entorno.
const URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://hpjxnzbxgchnfdiogdgg.supabase.co';
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_XkKndzg6ypHb7rFjXM_Ryg_hwAgNV6R';

let client: SupabaseClient | null = null;

export function supabase(): SupabaseClient {
  client ??= createClient(URL, KEY, {
    // "implicit" permite confirmar la cuenta abriendo el correo en otro dispositivo.
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit' },
  });
  return client;
}

const TABLES: Table[] = ['spaces', 'space_members', 'fixed_expenses', 'fixed_payments', 'transactions', 'transfers', 'goals', 'shopping_items'];

/** Trae todos los espacios a los que pertenece la cuenta. Las reglas de acceso filtran el resto. */
export async function loadSpaces(): Promise<Space[]> {
  const sb = supabase();
  const results = await Promise.all(TABLES.map((t) => sb.from(t).select('*')));
  const db = {} as Record<Table, unknown[]>;
  results.forEach((r, i) => {
    if (r.error) throw new Error(r.error.message);
    db[TABLES[i]] = r.data ?? [];
  });
  return rowsToSpaces(db as unknown as DbRows);
}

export async function applyOps(ops: Op[]): Promise<void> {
  const sb = supabase();
  for (const op of ops) {
    const q = sb.from(op.table);
    const { error } =
      op.kind === 'insert' ? await q.insert(op.rows)
      : op.kind === 'upsert' ? await q.upsert(op.rows, { onConflict: op.onConflict })
      : op.kind === 'update' ? await q.update(op.values).match(op.match)
      : await q.delete().match(op.match);
    if (error) throw new Error(`${op.table}: ${error.message}`);
  }
}

/** Crea un enlace de invitación para que una persona del espacio entre con su propia cuenta. */
export async function createInvite(spaceId: string, memberId: string): Promise<string> {
  const { data, error } = await supabase().from('invitations').insert({ space_id: spaceId, member_id: memberId }).select('code').single();
  if (error) throw new Error(error.message);
  return data.code as string;
}

export async function acceptInvite(code: string): Promise<void> {
  const { error } = await supabase().rpc('accept_invitation', { invite_code: code });
  if (error) throw new Error(error.message.includes('expir') ? 'La invitación no existe o ya expiró. Pide un enlace nuevo.' : error.message);
}

/** Avisa cuando cambia algo en cualquier tabla de los espacios de la cuenta. */
export function subscribe(onChange: () => void): () => void {
  const sb = supabase();
  const channel = sb.channel('luka-changes');
  for (const table of TABLES) channel.on('postgres_changes', { event: '*', schema: 'public', table }, onChange);
  channel.subscribe();
  return () => {
    sb.removeChannel(channel);
  };
}

export const INVITE_PARAM = 'invitacion';
