-- Desafio de dia fixo (ex.: correr 2 km na segunda-feira): só vale lançamento feito naquele dia da semana,
-- e completa quem fizer a meta DE UMA VEZ (conta o maior lançamento, não a soma).
alter table public.challenges add column if not exists weekday smallint check (weekday between 0 and 6);

create or replace function public.guard_challenge_entry() returns trigger
language plpgsql security definer set search_path = public as $$
declare c challenges%rowtype;
begin
  select * into c from challenges where id = new.challenge_id;
  if new.date < c.start_date or new.date > c.end_date then raise exception 'A data precisa estar dentro do desafio'; end if;
  if c.weekday is not null and extract(dow from new.date) <> c.weekday then
    raise exception 'Este desafio só vale às %', (array['domingos','segundas','terças','quartas','quintas','sextas','sábados'])[c.weekday + 1];
  end if;
  if is_admin() then
    if new.status <> 'pending' and (tg_op = 'INSERT' or old.status is distinct from new.status) then new.validated_at := now(); end if;
    return new;
  end if;
  if tg_op = 'UPDATE' and old.status <> 'pending' then raise exception 'Este lançamento já foi validado pelo coach'; end if;
  new.status := 'pending'; new.validated_at := null;
  return new;
end $$;

create or replace function public.challenge_board() returns table (challenge_id uuid, member_id uuid, name text, ok numeric, pending numeric)
language sql stable security definer set search_path = public as $$
  select e.challenge_id, m.id, m.name,
         coalesce(case when c.weekday is null then sum(e.amount) filter (where e.status = 'ok') else max(e.amount) filter (where e.status = 'ok') end, 0),
         coalesce(case when c.weekday is null then sum(e.amount) filter (where e.status = 'pending') else max(e.amount) filter (where e.status = 'pending') end, 0)
  from challenge_entries e join challenges c on c.id = e.challenge_id join members m on m.id = e.member_id and m.active
  where exists (select 1 from members me where me.id = my_member_id() and me.active)
  group by e.challenge_id, c.weekday, m.id, m.name
$$;
revoke execute on function public.challenge_board() from public, anon;
grant execute on function public.challenge_board() to authenticated;

create or replace function public.is_diamond() returns boolean
language sql stable security definer set search_path = public as $$
  with cs as (
    select c.id, c.goal,
      (select coalesce(case when c.weekday is null then sum(e.amount) else max(e.amount) end, 0) from challenge_entries e
        where e.challenge_id = c.id and e.member_id = my_member_id() and e.status = 'ok') as ok
    from challenges c
    where (now() at time zone 'America/Sao_Paulo')::date between c.start_date and c.end_date)
  select count(*) > 0 and count(*) filter (where ok >= goal) >= greatest(1, ceil(count(*) * 0.9)) from cs
$$;
revoke execute on function public.is_diamond() from public, anon;
grant execute on function public.is_diamond() to authenticated;
