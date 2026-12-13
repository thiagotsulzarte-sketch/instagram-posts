-- Excluir um dia de PR NÃO apaga o que os alunos lançaram:
-- antes de apagar, cada resultado vira um PR "lançado à parte", com o mesmo movimento e a mesma data.
create or replace function public.keep_results_on_event_delete() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update pr_results set movement_id = old.movement_id, date = old.date, event_id = null where event_id = old.id;
  return old;
end $$;
drop trigger if exists keep_results_on_event_delete on pr_events;
create trigger keep_results_on_event_delete before delete on pr_events
  for each row execute function public.keep_results_on_event_delete();
