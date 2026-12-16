-- Prazo do score: até as 23h (horário de Brasília) do dia seguinte ao treino. Coach/admin sem limite.
create or replace function public.score_deadline(p_wod uuid, p_member uuid) returns timestamptz
language sql stable security definer set search_path = public as $$
  select ((w.date + 1 + time '23:00') at time zone 'America/Sao_Paulo') from wods w where w.id = p_wod
$$;
create or replace function public.wod_result_deadline() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() then return new; end if;
  if now() > public.score_deadline(new.wod_id, new.member_id) then
    raise exception 'Só dá para lançar o score até as 23h do dia seguinte ao treino.';
  end if;
  return new;
end $$;
