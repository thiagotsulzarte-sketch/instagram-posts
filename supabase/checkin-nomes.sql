-- Check-in: o aluno vê quem já marcou em cada aula do dia ANTES de fazer o próprio check-in
-- (para escolher o horário e combinar com os amigos). Só para quem é aluno ativo logado.
-- Pode rodar quantas vezes quiser.
create or replace function public.checkin_names(p_date date)
returns table (slot text, name text)
language sql stable security definer set search_path = public as $$
  select c.time, m.name
  from checkins c join members m on m.id = c.member_id
  where c.date = p_date
    and exists (select 1 from members me where me.id = my_member_id() and me.active)
  order by m.name
$$;
revoke execute on function public.checkin_names(date) from public, anon;
grant execute on function public.checkin_names(date) to authenticated;
