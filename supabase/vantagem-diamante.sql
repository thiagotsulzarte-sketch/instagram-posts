-- Vantagem do nível Diamante: durante o desafio, vê o treino assim que o coach posta (não espera as 23h da véspera).
create or replace function public.is_diamond() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from challenges c
    where (now() at time zone 'America/Sao_Paulo')::date between c.start_date and c.end_date
      and (select coalesce(sum(e.amount), 0) from challenge_entries e
           where e.challenge_id = c.id and e.member_id = my_member_id() and e.status = 'ok') >= coalesce(c.diamond, c.goal * 2))
$$;
revoke execute on function public.is_diamond() from public, anon;
grant execute on function public.is_diamond() to authenticated;
drop policy if exists sel on public.wods;
create policy sel on public.wods for select using (is_admin() or (member_ok() and (wod_released(date) or is_diamond())));
