-- Quem está com as notificações ligadas (para a conquista "Notificações ligadas"). Aluno vê só a si; coach vê todos. Não expõe as chaves.
create or replace function public.push_on() returns table (member_id uuid, since timestamptz)
language sql stable security definer set search_path = public as $$
  select s.member_id, min(s.created_at) from push_subscriptions s
  where is_admin() or s.member_id = my_member_id()
  group by s.member_id
$$;
revoke execute on function public.push_on() from public, anon;
grant execute on function public.push_on() to authenticated;
