-- Máx. de repetições com halter/KB passa a ser no próprio movimento (kg), com a carga usada.
-- Os resultados dos movimentos "(máx. reps)" vão para o movimento com carga; a carga sai da observação.
insert into public.movements (name, category, unit)
select 'Kettlebell Swing', 'Halteres e Kettlebell', 'kg' where not exists (select 1 from public.movements where lower(name) = 'kettlebell swing');
with mp(old_name, new_name) as (values ('Dumbbell Snatch (máx. reps)', 'Dumbbell Snatch'), ('Dumbbell Thruster (máx. reps)', 'Dumbbell Thruster'), ('Kettlebell Swing (máx. reps)', 'Kettlebell Swing'), ('Devil Press (máx. reps)', 'Devil Press')),
     ids as (select o.id old_id, n.id new_id from mp join public.movements o on o.name = mp.old_name join public.movements n on n.name = mp.new_name)
update public.pr_results r set movement_id = ids.new_id, kind = 'reps', pct = null, rm_reps = 1,
  load = nullif(substring(lower(r.notes) from '^\s*(\d+(?:[.,]\d+)?)\s*(?:kg)?\s*$'), '')::numeric,
  notes = case when r.notes ~* '^\s*\d+(?:[.,]\d+)?\s*(?:kg)?\s*$' then null else r.notes end
from ids where r.movement_id = ids.old_id and r.event_id is null;
delete from public.movements m where m.name in ('Dumbbell Snatch (máx. reps)', 'Dumbbell Thruster (máx. reps)', 'Kettlebell Swing (máx. reps)', 'Devil Press (máx. reps)')
  and not exists (select 1 from public.pr_results r where r.movement_id = m.id) and not exists (select 1 from public.pr_events e where e.movement_id = m.id);
