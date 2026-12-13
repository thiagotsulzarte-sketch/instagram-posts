-- Complexos de LPO (carga) e complexos de ginástica (máx. rounds unbroken) como movimentos de PR.
insert into movements (name, category, unit)
select v.name, v.category, v.unit from (values
  ('Deadlift + Front Squat + Clean and Jerk', 'Complexos de LPO', 'kg'),
  ('Deadlift + Clean + Jerk', 'Complexos de LPO', 'kg'),
  ('Hang Power Clean + Power Clean', 'Complexos de LPO', 'kg'),
  ('Power Clean + Front Squat + Push Jerk', 'Complexos de LPO', 'kg'),
  ('Clean + Front Squat + Split Jerk', 'Complexos de LPO', 'kg'),
  ('Clean Pull + Hang Clean + Clean', 'Complexos de LPO', 'kg'),
  ('Hang Power Snatch + Power Snatch', 'Complexos de LPO', 'kg'),
  ('Power Snatch + Overhead Squat', 'Complexos de LPO', 'kg'),
  ('Snatch Balance + Overhead Squat', 'Complexos de LPO', 'kg'),
  ('Hang Snatch + Squat Snatch', 'Complexos de LPO', 'kg'),
  ('Snatch Pull + Hang Snatch + Snatch', 'Complexos de LPO', 'kg'),
  ('Bear Complex', 'Complexos de LPO', 'kg'),
  ('2 Toes to Bar + 1 Pull-up (máx. rounds unbroken)', 'Complexos de ginástica', 'rounds'),
  ('2 Pull-ups + 1 Bar Muscle-up (máx. rounds unbroken)', 'Complexos de ginástica', 'rounds'),
  ('1 Toes to Bar + 1 Chest to Bar (máx. rounds unbroken)', 'Complexos de ginástica', 'rounds'),
  ('3 Pull-ups + 3 Toes to Bar (máx. rounds unbroken)', 'Complexos de ginástica', 'rounds'),
  ('1 Ring Muscle-up + 1 Ring Dip (máx. rounds unbroken)', 'Complexos de ginástica', 'rounds')
) as v(name, category, unit)
where not exists (select 1 from movements m where lower(m.name) = lower(v.name));
