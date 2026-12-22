-- Check-in: a mensalidade precisa cobrir o dia da aula (não só o dia de hoje)
CREATE OR REPLACE FUNCTION public.do_checkin(p_date date, p_time text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_member uuid := my_member_id(); v_now timestamp := now() at time zone 'America/Sao_Paulo'; v_cap int; v_note text;
begin
  if v_member is null then raise exception 'Faça login primeiro'; end if;
  if exists (select 1 from members where id = v_member and checkin_blocked) then
    raise exception 'Seu check-in está bloqueado. Entre em contato com o administrador.';
  end if;
  if not member_ok() then
    raise exception 'Sua mensalidade está vencida. Entre em contato com a administração.';
  end if;
  -- a mensalidade precisa cobrir o dia da aula (check-in das 21h para amanhã)
  if exists (select 1 from members where id = v_member and not is_admin and paid_until is not null and public.pay_grace_until(paid_until) < p_date) then
    raise exception 'Sua mensalidade vence antes dessa aula. Faça o pagamento e envie o comprovante para liberar o check-in.';
  end if;
  -- abre às 21h do dia anterior (depois que fecha o check-in da última aula)
  if not (p_date = v_now::date or (p_date = v_now::date + 1 and v_now::time >= time '21:00')) then
    raise exception 'O check-in abre às 21h do dia anterior à aula'; end if;
  if p_date + p_time::time - interval '9 minutes' <= v_now then raise exception 'O check-in fecha 10 minutos antes da aula (até %).', to_char(p_time::time - interval '10 minutes', 'HH24:MI'); end if;
  select x.note into v_note from class_exceptions x where x.date = p_date and x.kind = 'closed' and (x.time is null or x.time = p_time) limit 1;
  if found then raise exception '%', 'Não tem aula nesse horário' || coalesce(': ' || nullif(v_note, ''), ''); end if;
  select t.capacity into v_cap from class_times(p_date) t where t.time = p_time;
  if not found then raise exception 'Não há aula nesse horário'; end if;
  if exists (select 1 from checkins c where c.member_id = v_member and c.date = p_date and c.time <> p_time) then
    raise exception 'Só pode 1 check-in por dia: você já marcou a aula das %. Para trocar, cancele antes da aula começar.', (select c.time from checkins c where c.member_id = v_member and c.date = p_date limit 1);
  end if;
  if v_cap is not null and (select count(*) from checkins c where c.date = p_date and c.time = p_time) >= v_cap then
    raise exception 'Aula lotada';
  end if;
  insert into checkins (member_id, date, time) values (v_member, p_date, p_time) on conflict do nothing;
end $function$
;
