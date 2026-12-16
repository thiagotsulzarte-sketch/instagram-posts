-- Aluno só lança/edita score até 24 h depois do treino (horário do check-in; sem check-in, conta do fim do dia do treino).
-- Coach/admin lança a qualquer momento.
create or replace function public.score_deadline(p_wod uuid, p_member uuid) returns timestamptz
language sql stable security definer set search_path = public as $$
  select ((w.date + coalesce((select min(c.time) from checkins c where c.member_id = p_member and c.date = w.date and c.time ~ '^\d{1,2}:\d{2}$'), '23:59')::time)
          at time zone 'America/Sao_Paulo') + interval '24 hours'
  from wods w where w.id = p_wod
$$;

create or replace function public.wod_result_deadline() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() then return new; end if;
  if now() > public.score_deadline(new.wod_id, new.member_id) then
    raise exception 'O prazo para lançar o score deste treino terminou (até 24 horas depois do treino).';
  end if;
  return new;
end $$;

drop trigger if exists wod_result_deadline on public.wod_results;
create trigger wod_result_deadline before insert or update on public.wod_results
  for each row execute function public.wod_result_deadline();
