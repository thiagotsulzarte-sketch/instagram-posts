-- Só 1 check-in por dia, e o aluno não pode desfazer depois que a aula começou
-- (fecha a brecha: treinar às 18h, desfazer e marcar às 20h).
create unique index if not exists checkins_one_per_day on checkins (member_id, date);

create or replace function public.guard_checkin_cancel() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(is_admin(), false)
     and old.date + old.time::time - interval '10 minutes' <= now() at time zone 'America/Sao_Paulo' then
    raise exception 'O check-in fecha 10 minutos antes da aula. Não dá mais para desfazer: avise o coach.';
  end if;
  return old;
end $$;
drop trigger if exists checkin_cancel_guard on checkins;
create trigger checkin_cancel_guard before delete on checkins for each row execute function public.guard_checkin_cancel();
