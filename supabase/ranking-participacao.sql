-- Ranking oficial de participação: 1 ponto por check-in, por score lançado, por desafio completo
-- e por PR lançado num dia de PR marcado pelo coach. Mostra todos os alunos ativos (nome e pontos).
create or replace function public.participation_ranking(p_from date default null, p_sex text default null)
returns table (member_id uuid, name text, ci int, sc int, ch int, pr int, pts int, pos int)
language sql stable security definer set search_path = public as $$
  with today as (select (now() at time zone 'America/Sao_Paulo')::date d),
  m as (select id, name from members where active and not is_admin and (p_sex is null or sex = p_sex)),
  c as (select member_id, count(*)::int n from checkins, today
         where date <= today.d and (p_from is null or date >= p_from) group by 1),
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
