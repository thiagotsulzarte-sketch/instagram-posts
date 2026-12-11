-- Desafios do mês: o nível vem de quantos desafios a pessoa completou (bateu a meta, validado pelo coach).
-- Diamante = 90% dos desafios do mês (9 de 10), Ouro 70% (7), Prata 50% (5), Bronze 30% (3).
create or replace function public.is_diamond() returns boolean
language sql stable security definer set search_path = public as $$
  with cs as (
    select c.id, c.goal,
      (select coalesce(sum(e.amount), 0) from challenge_entries e
        where e.challenge_id = c.id and e.member_id = my_member_id() and e.status = 'ok') as ok
    from challenges c
    where (now() at time zone 'America/Sao_Paulo')::date between c.start_date and c.end_date)
  select count(*) > 0 and count(*) filter (where ok >= goal) >= greatest(1, ceil(count(*) * 0.9)) from cs
$$;
revoke execute on function public.is_diamond() from public, anon;
grant execute on function public.is_diamond() to authenticated;
