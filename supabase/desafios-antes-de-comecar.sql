-- Desafios lançados antes de começar: aviso de que já dá para ver; no dia, aviso de que começaram.
CREATE OR REPLACE FUNCTION public.push_outbox()
 RETURNS TABLE(member_id uuid, title text, body text, url text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare
  v_now timestamp := now() at time zone 'America/Sao_Paulo';
  v_today date := v_now::date;
  v_h int := extract(hour from v_now);
begin
  create temp table if not exists _o (member_id uuid, kind text, key text, title text, body text, url text) on commit drop;
  truncate _o;

  -- Coach: resumo da aula ~30 min antes
  insert into _o
  select a.id, 'class', v_today || ' ' || s.time, 'Aula das ' || s.time,
         case count(c.id) when 0 then 'Nenhum check-in até agora' when 1 then '1 pessoa confirmada'
              else count(c.id) || ' pessoas confirmadas' end, './#checkin'
  from class_times(v_today) s
  cross join members a
  left join checkins c on c.date = v_today and c.time = s.time
  where a.is_admin and a.active
    and (v_today + s.time::time) - v_now > interval '0' and (v_today + s.time::time) - v_now <= interval '30 minutes'
  group by a.id, s.time;

  -- Coach: aluno voltou depois de 5 dias ou mais sem vir
  insert into _o
  select a.id, 'return', c.id::text, m.name || ' voltou! 💪',
         'Fez check-in para ' || case when c.date = v_today then 'hoje' else to_char(c.date, 'DD/MM') end || ' às ' || c.time
           || ', depois de ' || (c.date - p.last) || ' dias sem vir.', './#checkin'
  from checkins c
  join members m on m.id = c.member_id
  cross join lateral (select max(c2.date) as last from checkins c2 where c2.member_id = c.member_id and c2.date < c.date) p
  cross join members a
  where c.created_at > now() - interval '2 hours' and p.last is not null and c.date - p.last >= 5
    and a.is_admin and a.active and a.id <> m.id;

  -- Aluno: check-in bloqueado manualmente pelo coach (uma vez por bloqueio, das 7h às 22h)
  if v_h between 7 and 22 then
    insert into _o
    select m.id, 'blocked', m.blocked_at::text, 'Seu acesso ao check-in está bloqueado',
           'Sua mensalidade está em dia? Já enviou o comprovante? Se não enviou ou tem qualquer problema, toque aqui e fale com a administração.', './#checkin'
    from members m
    where m.active and not m.is_admin and m.checkin_blocked and m.blocked_at is not null and m.blocked_at > now() - interval '1 day';
  end if;

  if v_h between 9 and 21 then
    -- Aluno: mensalidade (amanhã, hoje e todo dia depois de vencida até pagar)
    insert into _o
    select m.id, 'due', v_today::text,
           case when m.paid_until = v_today + 1 then 'Sua mensalidade vence amanhã'
                when m.paid_until = v_today then 'Sua mensalidade vence hoje'
                else 'Sua mensalidade está vencida' end,
           coalesce((select 'Valor: R$ ' || replace(trim_scale(fee)::text, '.', ',') || '. ' from app_settings where id = 1 and fee is not null), '') ||
           case when m.paid_until >= v_today then 'Faça o pagamento para não perder o acesso ao treino e ao check-in.'
                else 'Sua mensalidade está em dia? Já enviou o comprovante? Se não enviou ou tem qualquer problema, toque aqui e fale com a administração.' end, './'
    from members m
    where m.active and not m.is_admin and m.paid_until is not null and m.paid_until <= v_today + 1;

    -- Aluno: 4 dias sem vir (uma vez por sumiço)
    insert into _o
    select m.id, 'away', l.last::text, 'Faz ' || (v_today - l.last) || ' dias que você não vem',
           'Bora treinar! 💪 Assinado: seu coach', './#checkin'
    from members m
    cross join lateral (select max(c.date) as last from checkins c where c.member_id = m.id) l
    where m.active and not m.is_admin and not m.checkin_blocked
      and l.last is not null and l.last < v_today and v_today - l.last >= 4
      and (m.paid_until is null or m.paid_until >= v_today);
  end if;

  -- Coach: aluno disse que fez um desafio (uma vez por lançamento, das 6h às 22h)
  if v_h between 6 and 22 then
    insert into _o
    select a.id, 'challenge', e.id::text, '🙋 ' || split_part(m.name, ' ', 1) || ' fez um desafio',
           trim_scale(e.amount)::text || ' ' || c.unit || ' de ' || lower(c.title) || '. Toque para confirmar.', './#desafios'
    from challenge_entries e
    join challenges c on c.id = e.challenge_id
    join members m on m.id = e.member_id
    cross join members a
    where e.status = 'pending' and e.created_at > now() - interval '2 hours'
      and a.is_admin and a.active and a.id <> m.id;
  end if;

  -- Coach: aluno pediu para marcar avaliação física (uma vez por pedido, das 6h às 22h)
  if v_h between 6 and 22 then
    insert into _o
    select a.id, 'eval', r.id::text, '📏 ' || split_part(m.name, ' ', 1) || ' quer marcar avaliação física',
           'Toque para ver e chamar no WhatsApp.', './#avaliacao'
    from eval_requests r
    join members m on m.id = r.member_id
    cross join members a
    where r.done_at is null and r.created_at > now() - interval '2 hours'
      and a.is_admin and a.active and a.id <> m.id;
  end if;

  -- Alunos: dia sem aula, aula cancelada ou aula extra lançada pelo coach (avisa uma vez, das 7h às 22h)
  if v_h between 7 and 22 then
    insert into _o
    select m.id, 'xcp', x.id::text,
           case when x.kind = 'extra' then '🆕 Aula extra ' || case when x.date = v_today then 'hoje' when x.date = v_today + 1 then 'amanhã' else 'dia ' || to_char(x.date, 'DD/MM') end || ' às ' || x.time
                when x.time is not null then '⏰ Aula das ' || x.time || ' cancelada ' || case when x.date = v_today then 'hoje' when x.date = v_today + 1 then 'amanhã' else 'dia ' || to_char(x.date, 'DD/MM') end
                else '😴 ' || case when x.date = v_today then 'Hoje' when x.date = v_today + 1 then 'Amanhã' else 'Dia ' || to_char(x.date, 'DD/MM') end || ' não tem aula' end,
           coalesce(nullif(x.note, ''), case when x.kind = 'extra' then 'Faça seu check-in no app 💪' else 'Programe seu treino 💪' end), './#checkin'
    from class_exceptions x
    cross join members m
    where x.notify and x.date >= v_today and x.created_at > now() - interval '12 hours'
      and m.active and not m.is_admin;
  end if;

  -- Alunos: na véspera (ao meio-dia), se amanhã não tem aula ou tem poucas aulas (ex.: domingo, sábado só às 9h). Liga/desliga em Horários.
  if v_h between 12 and 14 and coalesce((select notify_eve from app_settings where id = 1), false)
     and not exists (select 1 from class_exceptions x where x.notify and x.date = v_today + 1 and x.created_at > now() - interval '36 hours') then
    insert into _o
    select m.id, 'eve', (v_today + 1)::text,
           case when t.n = 0 then '😴 Amanhã não tem aula' else '📅 Amanhã só tem aula às ' || t.times end,
           coalesce((select nullif(x.note, '') from class_exceptions x where x.date = v_today + 1 and x.kind = 'closed' and x.time is null limit 1),
                    case when t.n = 0 then 'Descanse e volte com tudo 💪' else 'Faça seu check-in no app 💪' end), './#checkin'
    from (select count(*) n, string_agg(time, ' e ' order by time) times from class_times(v_today + 1)) t
    cross join members m
    where t.n <= 2 and t.n < (select count(*) from class_times(v_today))
      and m.active and not m.is_admin;
  end if;

  -- Alunos: lembrete de check-in às 6h, ao meio-dia e às 18h30 (só em dia com aula pela frente e para quem ainda não fez check-in hoje)
  if v_h in (6, 12) or v_now::time >= '18:30' and v_h = 18 then
    insert into _o
    select m.id, 'ci' || v_h, v_today::text,
           case v_h when 6 then '☀️ Bom dia! Já fez seu check-in?' when 12 then '⏰ Não esquece do check-in!' else '🌙 Ainda dá tempo de treinar hoje!' end,
           case v_h when 6 then 'Garanta sua vaga no treino de hoje: faça o check-in no app até 10 minutos antes da aula. 💪'
                    when 12 then 'Vai treinar hoje? Faça o check-in no app até 10 minutos antes da aula. 💪'
                    else 'Ainda tem aula hoje à noite. Faça o check-in no app até 10 minutos antes da aula. 💪' end, './#checkin'
    from members m
    where m.active and not m.is_admin and not m.checkin_blocked
      and (m.paid_until is null or pay_grace_until(m.paid_until) >= v_today)
      and exists (select 1 from class_times(v_today) s where (v_today + s.time::time) - v_now > interval '10 minutes')
      and not exists (select 1 from checkins c where c.member_id = m.id and c.date = v_today);
  end if;


  -- Alunos: às 21h avisa que o check-in de amanhã já está liberado (só se amanhã tem aula e a pessoa ainda não marcou)
  if v_h = 21 then
    insert into _o
    select m.id, 'ci21', (v_today + 1)::text, '🌙 Check-in de amanhã liberado!',
           'Já dá para garantir sua vaga no treino de amanhã. Faça o check-in no app. 💪', './#checkin'
    from members m
    where m.active and not m.is_admin and not m.checkin_blocked
      and (m.paid_until is null or pay_grace_until(m.paid_until) >= v_today + 1)
      and exists (select 1 from class_times(v_today + 1))
      and not exists (select 1 from checkins c where c.member_id = m.id and c.date = v_today + 1);
  end if;


  -- Alunos: "treino lançado" quando o treino fica visível (23h da véspera). Se o coach lançar depois das 23h,
  -- o aviso sai no dia, das 5h às 20h. Aproveita e lembra do check-in para quem ainda não marcou.
  if v_now::time >= time '23:00' or (v_now::time >= time '05:00' and v_now::time < time '20:00') then
    insert into _o
    select m.id, 'wod', w.date::text,
           case when w.date > v_today then '🏋️ Treino de amanhã lançado!' else '🏋️ Treino de hoje lançado!' end,
           case when exists (select 1 from checkins c where c.member_id = m.id and c.date = w.date)
                then 'Vem ver o que te espera. Seu check-in já está feito. 💪'
                else 'Vem ver o que te espera e já aproveita para fazer seu check-in. 💪' end,
           './'
    from (select distinct x.date from wods x
           where (v_now::time >= time '23:00' and x.date = v_today + 1)
              or (v_now::time < time '23:00' and x.date = v_today and x.created_at at time zone 'America/Sao_Paulo' >= (v_today - 1) + time '23:00')) w
    join members m on not m.is_admin and (m.active or m.left_at >= v_today - 90)
    where exists (select 1 from class_times(w.date));
  end if;


  -- Alunos: retrospectiva do ano pronta (31/12 a partir das 18h; a de 2026 sai assim que foi liberada).
  -- Só para quem treinou no ano e ainda não abriu; uma vez por ano (push_log).
  declare v_y int := case when to_char(v_today, 'MM-DD') = '12-31' and v_h >= 18 then extract(year from v_today)::int else extract(year from v_today)::int - 1 end;
  begin
    if v_y >= 2026 and v_today <= make_date(v_y + 1, 1, 30) and (v_h between 9 and 21 or to_char(v_today, 'MM-DD') = '12-31') then
      insert into _o
      select m.id, 'yr', v_y::text, '🎬 Seu ' || v_y || ' na família MyCross',
             split_part(regexp_replace(m.name, '^\s*\([^)]*\)\s*', ''), ' ', 1) || ', seu ' || v_y || ' na família MyCross está pronto. Vem ver o que você construiu.', './#yr'
      from members m
      where (m.active or m.left_at >= v_today - 90)
        and exists (select 1 from checkins c where c.member_id = m.id and not coalesce(c.no_show, false) and extract(year from c.date) = v_y)
        and not exists (select 1 from year_reviews y where y.member_id = m.id and y.year = v_y);
    end if;
  end;

  -- Alunos: desafios do mês. Se o coach lança antes de começar (e não tem outro ciclo rolando), avisa que já dá
  -- para ver; no dia em que começam, avisa que já dá para fazer. Das 7h às 21h. Vai também para quem está com a
  -- mensalidade vencida e para inativos há até 3 meses, para dar curiosidade de abrir o app.
  if v_h between 7 and 21 then
    insert into _o
    select m.id, 'chprev', c.start_date::text,
           '🎯 Desafios de ' || (array['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'])[extract(month from c.start_date)::int] || ' já estão no app!',
           'São ' || c.n || ' desafios novos. Já dá para ver; para fazer, é a partir de ' || to_char(c.start_date, 'DD/MM') || '. 👀', './'
    from (select start_date, count(*) n from challenges where start_date = (select min(start_date) from challenges where start_date > v_today) group by start_date) c
    cross join members m
    where not exists (select 1 from challenges x where x.start_date <= v_today and x.end_date >= v_today)
      and not m.is_admin and (m.active or m.left_at >= v_today - 90);

    insert into _o
    select m.id, 'chnew', c.start_date::text,
           '🎯 Começaram os desafios de ' || (array['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'])[extract(month from c.start_date)::int] || '!',
           'São ' || c.n || ' desafios esperando por você. Bora fazer! 💪', './'
    from (select start_date, count(*) n from challenges where start_date = v_today group by start_date) c
    cross join members m
    where not m.is_admin and (m.active or m.left_at >= v_today - 90);
  end if;

  -- Alunos: ~15 min antes da aula, quem fez check-in recebe com quantas pessoas vai treinar
  insert into _o
  select c.member_id, 'pre', v_today || ' ' || s.time, '⏰ Treino das ' || s.time || ' daqui a pouco!',
         case when coalesce(cardinality(o.a), 0) = 0 then 'Hoje é só você e o coach. Bora! 💪'
              else 'Você e mais ' || cardinality(o.a) || case when cardinality(o.a) = 1 then ' pessoa' else ' pessoas' end || '. Bora! 💪' end, './#checkin'
  from class_times(v_today) s
  join checkins c on c.date = v_today and c.time = s.time and not c.no_show
  join members me on me.id = c.member_id and me.active and not me.is_admin
  cross join lateral (
    select array_agg(x.nm order by x.nm) a from (
      select split_part(m2.name, ' ', 1) nm from checkins c2 join members m2 on m2.id = c2.member_id
       where c2.date = v_today and c2.time = s.time and not c2.no_show and c2.member_id <> c.member_id
      union all
      select split_part(t2.name, ' ', 1) from trials t2 where t2.trial_date = v_today and t2.time = s.time and not t2.canceled) x
  ) o
  where (v_today + s.time::time) - v_now > interval '9 minutes' and (v_today + s.time::time) - v_now <= interval '16 minutes';

  return query
  with novos as (
    insert into push_log (member_id, kind, key)
    select distinct o.member_id, o.kind, o.key from _o o
    where exists (select 1 from push_subscriptions s where s.member_id = o.member_id)
    on conflict do nothing
    returning push_log.member_id, push_log.kind, push_log.key
  )
  select o.member_id, o.title, o.body, o.url from _o o join novos n on n.member_id = o.member_id and n.kind = o.kind and n.key = o.key;
end $function$;
