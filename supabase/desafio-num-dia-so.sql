-- Desafio vale feito num dia só: conta o melhor DIA de cada aluno (soma do dia), não a soma do mês.
create or replace function public.challenge_board()
returns table(challenge_id uuid, member_id uuid, name text, ok numeric, pending numeric)
language sql stable security definer set search_path to 'public' as $$
  with d as (
    select e.challenge_id, e.member_id, e.date,
           sum(e.amount) filter (where e.status = 'ok') ok, sum(e.amount) filter (where e.status = 'pending') pend
    from challenge_entries e group by 1, 2, 3)
  select d.challenge_id, m.id, m.name, coalesce(max(d.ok), 0), coalesce(max(d.pend), 0)
  from d join members m on m.id = d.member_id and m.active
  where exists (select 1 from members me where me.id = my_member_id() and me.active)
  group by d.challenge_id, m.id, m.name
$$;

CREATE OR REPLACE FUNCTION public.close_challenge_cycles()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare n int;
begin
  with cyc as (
    select start_date, max(end_date) as end_date, count(*)::int as total from challenges group by start_date
    having max(end_date) < (now() at time zone 'America/Sao_Paulo')::date),
  dia as (
    select c.start_date, e.member_id, c.id, c.goal, e.date, sum(e.amount) as amt
    from challenge_entries e join challenges c on c.id = e.challenge_id join cyc on cyc.start_date = c.start_date
    where e.status = 'ok' group by c.start_date, e.member_id, c.id, c.goal, e.date),
  per as (select start_date, member_id, id, goal, max(amt) as ok from dia group by start_date, member_id, id, goal)
  insert into challenge_results (member_id, start_date, end_date, done, total)
  select p.member_id, p.start_date, cyc.end_date, count(*) filter (where p.ok >= p.goal), cyc.total
  from per p join cyc on cyc.start_date = p.start_date group by p.member_id, p.start_date, cyc.end_date, cyc.total
  on conflict (member_id, start_date) do update set done = excluded.done, total = excluded.total, end_date = excluded.end_date;

  perform set_config('mycross.purge', '1', true);
  delete from challenge_entries e using challenges c
  where c.id = e.challenge_id and c.start_date in (select start_date from challenges group by start_date
    having max(end_date) < (now() at time zone 'America/Sao_Paulo')::date);
  get diagnostics n = row_count;
  perform set_config('mycross.purge', '', true);
  return n;
end $function$;

CREATE OR REPLACE FUNCTION public.is_diamond()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with cs as (
    select c.id, c.goal,
      (select coalesce(max(d.amt), 0) from (select sum(e.amount) as amt from challenge_entries e
        where e.challenge_id = c.id and e.member_id = my_member_id() and e.status = 'ok' group by e.date) d) as ok
    from challenges c
    where (now() at time zone 'America/Sao_Paulo')::date between c.start_date and c.end_date)
  select count(*) > 0 and count(*) filter (where ok >= goal) >= greatest(1, ceil(count(*) * 0.9)) from cs
$function$;
