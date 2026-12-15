-- Butterfly: PR de máx. reps unbroken e complex de ginástica com butterfly.
insert into movements (name, category, unit)
select v.name, v.category, v.unit from (values
  ('Butterfly Pull-up (máx. reps unbroken)', 'Ginástica', 'reps'),
  ('3 Butterfly + 3 Toes to Bar (máx. rounds unbroken)', 'Complex de ginástica', 'rounds'),
  ('2 Toes to Bar + 2 Butterfly (máx. rounds unbroken)', 'Complex de ginástica', 'rounds'),
  ('3 Butterfly + 1 Bar Muscle-up (máx. rounds unbroken)', 'Complex de ginástica', 'rounds')
) as v(name, category, unit)
where not exists (select 1 from movements m where lower(m.name) = lower(v.name));
