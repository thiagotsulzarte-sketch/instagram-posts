-- Complex de LPO (carga) e complex de ginástica (máx. rounds unbroken) como movimentos de PR.
insert into movements (name, category, unit)
select v.name, v.category, v.unit from (values
  ('Deadlift + Front Squat + Clean and Jerk', 'Complex de LPO', 'kg'),
  ('Deadlift + Clean + Jerk', 'Complex de LPO', 'kg'),
  ('Hang Power Clean + Power Clean', 'Complex de LPO', 'kg'),
  ('Power Clean + Front Squat + Push Jerk', 'Complex de LPO', 'kg'),
  ('Clean + Front Squat + Split Jerk', 'Complex de LPO', 'kg'),
  ('Clean Pull + Hang Clean + Clean', 'Complex de LPO', 'kg'),
  ('Hang Power Snatch + Power Snatch', 'Complex de LPO', 'kg'),
  ('Power Snatch + Overhead Squat', 'Complex de LPO', 'kg'),
  ('Snatch Balance + Overhead Squat', 'Complex de LPO', 'kg'),
  ('Hang Snatch + Squat Snatch', 'Complex de LPO', 'kg'),
  ('Snatch Pull + Hang Snatch + Snatch', 'Complex de LPO', 'kg'),
  ('Bear Complex', 'Complex de LPO', 'kg'),
  ('2 Toes to Bar + 1 Pull-up (máx. rounds unbroken)', 'Complex de ginástica', 'rounds'),
  ('2 Pull-ups + 1 Bar Muscle-up (máx. rounds unbroken)', 'Complex de ginástica', 'rounds'),
  ('1 Toes to Bar + 1 Chest to Bar (máx. rounds unbroken)', 'Complex de ginástica', 'rounds'),
  ('3 Pull-ups + 3 Toes to Bar (máx. rounds unbroken)', 'Complex de ginástica', 'rounds'),
  ('1 Ring Muscle-up + 1 Ring Dip (máx. rounds unbroken)', 'Complex de ginástica', 'rounds')
) as v(name, category, unit)
where not exists (select 1 from movements m where lower(m.name) = lower(v.name));
