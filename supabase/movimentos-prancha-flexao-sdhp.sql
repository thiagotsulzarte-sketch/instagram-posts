-- Nova medida "hold" (tempo sustentado: quanto mais, melhor) e novos movimentos de PR.
alter table public.movements drop constraint if exists movements_unit_check;
alter table public.movements add constraint movements_unit_check check (unit in ('kg','tempo','reps','rounds','metros','hold'));
insert into public.movements (name, category, unit) values
  ('Prancha', 'Ginástica', 'hold'),
  ('Flexão (máx. reps)', 'Ginástica', 'reps'),
  ('Sumo Deadlift High Pull (SDHP)', 'Levantamento', 'kg')
on conflict (name) do nothing;
