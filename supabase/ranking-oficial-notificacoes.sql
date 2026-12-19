-- Ranking oficial: +1 ponto para quem está com as notificações ligadas (coluna nt)
drop function if exists public.participation_ranking(date, text, date);
CREATE OR REPLACE FUNCTION public.participation_ranking(p_from date DEFAULT NULL::date, p_sex text DEFAULT NULL::text, p_to date DEFAULT NULL::date)
 RETURNS TABLE(member_id uuid, name text, ci integer, ev integer, sc integer, ch integer, pr integer, nt integer, pts integer, pos integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with today as (select (now() at time zone 'America/Sao_Paulo')::date d),
  evd as (select distinct event_date d from news where event_date is not null),
  m as (select id, name from members where active and (p_sex is null or sex = p_sex)),
  cc as (select c.member_id, c.date, exists (select 1 from evd where evd.d = c.date) is_ev
           from checkins c, today
          where c.date <= today.d and not c.no_show and (p_from is null or c.date >= p_from) and (p_to is null or c.date <= p_to)),
  c as (select member_id, count(*) filter (where not is_ev and extract(isodow from date) <= 5)::int n,
               count(*) filter (where is_ev)::int e from cc group by 1),
  s as (select r.member_id, count(*)::int n from wod_results r join wods w on w.id = r.wod_id
         where (p_from is null or w.date >= p_from) and (p_to is null or w.date <= p_to) group by 1),
  days as (select e.challenge_id, e.member_id, e.date, sum(e.amount) tot
             from challenge_entries e where e.status = 'ok' group by 1, 2, 3),
  done as (select d.member_id, d.challenge_id, min(d.date) dt from days d join challenges x on x.id = d.challenge_id
            where d.tot >= x.goal group by 1, 2),
  h as (select member_id, count(*)::int n from done where (p_from is null or dt >= p_from) and (p_to is null or dt <= p_to) group by 1),
  p as (select r.member_id, count(*)::int n from pr_results r join pr_events e on e.id = r.event_id
         where (p_from is null or e.date >= p_from) and (p_to is null or e.date <= p_to) group by 1),
  t as (select m.id, m.name, coalesce(c.n, 0) ci, coalesce(c.e, 0) ev, coalesce(s.n, 0) sc, coalesce(h.n, 0) ch, coalesce(p.n, 0) pr,
                (exists (select 1 from push_subscriptions ps where ps.member_id = m.id))::int nt
          from m left join c on c.member_id = m.id left join s on s.member_id = m.id
                 left join h on h.member_id = m.id left join p on p.member_id = m.id)
  select id, name, ci, ev, sc, ch, pr, nt, (ci + 2 * ev + sc + ch + pr + nt) pts,
         dense_rank() over (order by ci + 2 * ev + sc + ch + pr + nt desc)::int
    from t where auth.uid() is not null
   order by ci + 2 * ev + sc + ch + pr + nt desc, name;
$function$
;
grant execute on function public.participation_ranking(date, text, date) to authenticated;
