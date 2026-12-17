-- Aluno só lança score do treino se fez check-in naquele dia (e até as 23h do dia seguinte). Coach sem limite.
create or replace function public.wod_result_deadline() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() then return new; end if;
  if now() > public.score_deadline(new.wod_id, new.member_id) then
    raise exception 'Só dá para lançar o score até as 23h do dia seguinte ao treino.';
  end if;
  if not exists (select 1 from checkins c join wods w on w.date = c.date
                  where w.id = new.wod_id and c.member_id = new.member_id) then
    raise exception 'Só lança o score quem fez check-in na aula desse dia. Veio e esqueceu? Fale com o coach.';
  end if;
  return new;
end $$;
