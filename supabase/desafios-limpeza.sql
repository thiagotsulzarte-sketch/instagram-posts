-- Lançamentos dos desafios só ficam salvos durante o mês do desafio.
-- Quando o período acaba, o resultado de cada aluno (quantos completou e o nível) vai para challenge_results
-- e os lançamentos daquele mês são apagados. Roda sozinho todo dia de madrugada.
create table if not exists public.challenge_results (
  member_id uuid not null references public.members(id) on delete cascade,
  start_date date not null,
  end_date date not null,
  done int not null,
  total int not null,
  created_at timestamptz not null default now(),
  primary key (member_id, start_date)
);
alter table public.challenge_results enable row level security;
drop policy if exists own on public.challenge_results;
create policy own on public.challenge_results for select using (member_id = my_member_id() or is_admin());
grant select on public.challenge_results to authenticated;

create or replace function public.guard_challenge_entry_del() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if current_setting('mycross.purge', true) = '1' then return old; end if;
  if not is_admin() and old.status <> 'pending' then raise exception 'Este lançamento já foi validado pelo coach'; end if;
  return old;
end $$;

create or replace function public.close_challenge_cycles() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  with cyc as (
    select start_date, max(end_date) as end_date, count(*)::int as total from challenges group by start_date
    having max(end_date) < (now() at time zone 'America/Sao_Paulo')::date),
  per as (
    select c.start_date, e.member_id, c.id, c.goal,
      case when c.weekday is null then sum(e.amount) else max(e.amount) end as ok
    from challenge_entries e join challenges c on c.id = e.challenge_id join cyc on cyc.start_date = c.start_date
    where e.status = 'ok' group by c.start_date, e.member_id, c.id, c.goal, c.weekday)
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
end $$;
revoke execute on function public.close_challenge_cycles() from public, anon, authenticated;

-- Todo dia às 3h15 (horário de Brasília).
select cron.unschedule('mycross-desafios-limpeza') where exists (select 1 from cron.job where jobname = 'mycross-desafios-limpeza');
select cron.schedule('mycross-desafios-limpeza', '15 6 * * *', 'select public.close_challenge_cycles()');
