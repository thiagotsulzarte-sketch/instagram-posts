-- Coach marca "não veio" num check-in: não conta presença, ponto no ranking oficial nem libera score.
alter table public.checkins add column if not exists no_show boolean not null default false;
drop policy if exists "adm_update" on public.checkins;
create policy "adm_update" on public.checkins for update using (is_admin()) with check (is_admin());

create or replace function public.checkin_names(p_date date)
 returns table(slot text, name text) language sql stable security definer set search_path to 'public' as $$
  select c.time, m.name from checkins c join members m on m.id = c.member_id
  where c.date = p_date and not c.no_show
    and exists (select 1 from members me where me.id = my_member_id() and me.active)
  order by m.name
$$;
create or replace function public.checkin_counts(p_date date)
 returns table(slot text, total integer) language sql stable security definer set search_path to 'public' as $$
  select c.time, count(*)::int from checkins c where c.date = p_date and not c.no_show and my_member_id() is not null group by c.time
$$;
create or replace function public.wod_result_deadline() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() then return new; end if;
  if now() > public.score_deadline(new.wod_id, new.member_id) then
    raise exception 'Só dá para lançar o score até as 23h do dia seguinte ao treino.';
  end if;
  if not exists (select 1 from checkins c join wods w on w.date = c.date
                  where w.id = new.wod_id and c.member_id = new.member_id and not c.no_show) then
    raise exception 'Só lança o score quem fez check-in na aula desse dia. Veio e esqueceu? Fale com o coach.';
  end if;
  return new;
end $$;
create or replace function public.participation_ranking(p_from date default null, p_sex text default null)
returns table (member_id uuid, name text, ci int, sc int, ch int, pr int, pts int, pos int)
language sql stable security definer set search_path = public as $$
  with today as (select (now() at time zone 'America/Sao_Paulo')::date d),
  m as (select id, name from members where active and (p_sex is null or sex = p_sex)),
  c as (select member_id, count(*)::int n from checkins, today
         where date <= today.d and not no_show and (p_from is null or date >= p_from) group by 1),
  s as (select r.member_id, count(*)::int n from wod_results r join wods w on w.id = r.wod_id
         where p_from is null or w.date >= p_from group by 1),
  days as (select e.challenge_id, e.member_id, e.date, sum(e.amount) tot
             from challenge_entries e where e.status = 'ok' group by 1, 2, 3),
  done as (select d.member_id, d.challenge_id, min(d.date) dt from days d join challenges x on x.id = d.challenge_id
            where d.tot >= x.goal group by 1, 2),
  h as (select member_id, count(*)::int n from done where p_from is null or dt >= p_from group by 1),
  p as (select r.member_id, count(*)::int n from pr_results r join pr_events e on e.id = r.event_id
         where p_from is null or e.date >= p_from group by 1),
  t as (select m.id, m.name, coalesce(c.n, 0) ci, coalesce(s.n, 0) sc, coalesce(h.n, 0) ch, coalesce(p.n, 0) pr
          from m left join c on c.member_id = m.id left join s on s.member_id = m.id
                 left join h on h.member_id = m.id left join p on p.member_id = m.id)
  select id, name, ci, sc, ch, pr, (ci + sc + ch + pr) pts, rank() over (order by ci + sc + ch + pr desc)::int
    from t where auth.uid() is not null
   order by ci + sc + ch + pr desc, name;
$$;
grant execute on function public.participation_ranking(date, text) to authenticated;
