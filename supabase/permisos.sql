-- Luka: permisos para usuarios con sesión iniciada.
-- Algunos proyectos de Supabase no dan permisos automáticos sobre tablas nuevas. Las reglas de acceso (RLS)
-- siguen decidiendo qué filas ve y edita cada persona; los visitantes sin sesión (anon) no reciben acceso.
grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.spaces, public.space_members, public.fixed_expenses, public.fixed_payments,
  public.transactions, public.transfers, public.goals, public.shopping_items, public.invitations
  to authenticated;
grant execute on function public.is_member(uuid) to authenticated;
grant execute on function public.accept_invitation(text) to authenticated;

notify pgrst, 'reload schema';
