-- Luka: instalación completa de la base de datos.
-- Se puede ejecutar más de una vez: primero borra lo que haya quedado de una instalación anterior
-- (incluidos los datos de Luka, si los hubiera) y luego crea todo de nuevo.

drop table if exists public.invitations, public.shopping_items, public.goals, public.transfers,
  public.transactions, public.fixed_payments, public.fixed_expenses, public.space_members, public.spaces cascade;
drop function if exists public.accept_invitation(text);
drop function if exists public.is_member(uuid);

-- Luka: esquema inicial para cuentas y sincronización (se conecta en la v0.5).
-- Cada espacio (personal, pareja o casa) tiene miembros; solo los miembros con cuenta pueden ver y editar sus datos.

create extension if not exists pgcrypto;

create table public.spaces (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('personal', 'pareja', 'casa')),
  plan jsonb not null default '{"template":"503020","buckets":[]}',
  challenges jsonb not null default '{"noDeliverySince":null,"roundUpSince":null,"roundUpMoved":0}',
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Una persona del espacio. user_id queda vacío mientras la persona no acepta la invitación.
create table public.space_members (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  name text not null check (char_length(name) between 1 and 60),
  income bigint not null default 0 check (income >= 0),
  role text not null default 'member' check (role in ('owner', 'member')),
  created_at timestamptz not null default now(),
  unique (space_id, user_id),
  -- Permite exigir que quien paga o transfiere pertenezca al mismo espacio.
  unique (id, space_id)
);

create table public.fixed_expenses (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  amount bigint not null check (amount >= 0),
  due_day smallint not null check (due_day between 1 and 31)
);

create table public.fixed_payments (
  fixed_id uuid not null references public.fixed_expenses (id) on delete cascade,
  month text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  amount bigint not null check (amount >= 0),
  primary key (fixed_id, month)
);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces (id) on delete cascade,
  date date not null,
  title text not null check (char_length(title) between 1 and 120),
  category text not null check (category in ('super', 'comida', 'transporte', 'cuentas', 'ocio', 'salud', 'otros')),
  amount bigint not null check (amount > 0),
  paid_by uuid not null,
  source text not null default 'manual' check (source in ('manual', 'import', 'grocery')),
  created_at timestamptz not null default now(),
  foreign key (paid_by, space_id) references public.space_members (id, space_id) on delete cascade
);
create index transactions_space_date on public.transactions (space_id, date desc);

create table public.transfers (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces (id) on delete cascade,
  date date not null,
  from_member uuid not null,
  to_member uuid not null,
  amount bigint not null check (amount > 0),
  foreign key (from_member, space_id) references public.space_members (id, space_id) on delete cascade,
  foreign key (to_member, space_id) references public.space_members (id, space_id) on delete cascade
);

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  target bigint not null check (target > 0),
  saved bigint not null default 0 check (saved >= 0),
  deadline text not null check (deadline ~ '^\d{4}-(0[1-9]|1[0-2])$')
);

create table public.shopping_items (
  space_id uuid not null references public.spaces (id) on delete cascade,
  product_key text not null,
  qty integer not null check (qty > 0),
  primary key (space_id, product_key)
);

-- Invitaciones por enlace para sumar a la pareja o a la casa.
create table public.invitations (
  code text primary key default encode(gen_random_bytes(12), 'hex'),
  space_id uuid not null references public.spaces (id) on delete cascade,
  member_id uuid not null,
  expires_at timestamptz not null default now() + interval '7 days',
  foreign key (member_id, space_id) references public.space_members (id, space_id) on delete cascade
);

-- ¿La persona conectada pertenece al espacio?
create or replace function public.is_member(target uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from space_members where space_id = target and user_id = auth.uid());
$$;

alter table public.spaces enable row level security;
alter table public.space_members enable row level security;
alter table public.fixed_expenses enable row level security;
alter table public.fixed_payments enable row level security;
alter table public.transactions enable row level security;
alter table public.transfers enable row level security;
alter table public.goals enable row level security;
alter table public.shopping_items enable row level security;
alter table public.invitations enable row level security;

create policy "miembros ven su espacio" on public.spaces for select using (public.is_member(id) or created_by = auth.uid());
create policy "crear espacio propio" on public.spaces for insert with check (created_by = auth.uid());
create policy "miembros editan su espacio" on public.spaces for update using (public.is_member(id));
create policy "dueño borra su espacio" on public.spaces for delete using (created_by = auth.uid());

-- Quien crea el espacio se agrega como dueño; después, los miembros administran a los demás.
create policy "miembros ven miembros" on public.space_members for select using (public.is_member(space_id) or user_id = auth.uid());
create policy "agregar miembros" on public.space_members for insert with check (
  public.is_member(space_id)
  or (user_id = auth.uid() and exists (select 1 from public.spaces s where s.id = space_id and s.created_by = auth.uid()))
);
create policy "editar miembros" on public.space_members for update using (public.is_member(space_id));
create policy "quitar miembros" on public.space_members for delete using (public.is_member(space_id));

create policy "datos del espacio" on public.fixed_expenses for all using (public.is_member(space_id)) with check (public.is_member(space_id));
create policy "datos del espacio" on public.transactions for all using (public.is_member(space_id)) with check (public.is_member(space_id));
create policy "datos del espacio" on public.transfers for all using (public.is_member(space_id)) with check (public.is_member(space_id));
create policy "datos del espacio" on public.goals for all using (public.is_member(space_id)) with check (public.is_member(space_id));
create policy "datos del espacio" on public.shopping_items for all using (public.is_member(space_id)) with check (public.is_member(space_id));
create policy "datos del espacio" on public.invitations for all using (public.is_member(space_id)) with check (public.is_member(space_id));
create policy "pagos del espacio" on public.fixed_payments for all
  using (exists (select 1 from public.fixed_expenses f where f.id = fixed_id and public.is_member(f.space_id)))
  with check (exists (select 1 from public.fixed_expenses f where f.id = fixed_id and public.is_member(f.space_id)));

-- Aceptar una invitación: vincula la cuenta al miembro invitado. Corre con permisos elevados porque
-- quien acepta todavía no es miembro del espacio.
create or replace function public.accept_invitation(invite_code text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  inv invitations;
begin
  select * into inv from invitations where code = invite_code and expires_at > now();
  if not found then
    raise exception 'La invitación no existe o expiró';
  end if;
  update space_members set user_id = auth.uid() where id = inv.member_id and user_id is null;
  delete from invitations where code = invite_code;
  return inv.space_id;
end;
$$;
revoke all on function public.accept_invitation(text) from public;
grant execute on function public.accept_invitation(text) to authenticated;

-- Tiempo real: avisa a la app cuando otra persona del espacio cambia algo.
alter publication supabase_realtime add table
  public.spaces, public.space_members, public.fixed_expenses, public.fixed_payments,
  public.transactions, public.transfers, public.goals, public.shopping_items;

-- Permisos para usuarios con sesión iniciada (algunos proyectos no los dan automáticamente).
grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.spaces, public.space_members, public.fixed_expenses, public.fixed_payments,
  public.transactions, public.transfers, public.goals, public.shopping_items, public.invitations
  to authenticated;
grant execute on function public.is_member(uuid) to authenticated;
grant execute on function public.accept_invitation(text) to authenticated;

-- Avisa a la API que hay tablas nuevas.
notify pgrst, 'reload schema';
