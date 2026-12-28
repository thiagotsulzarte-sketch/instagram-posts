-- Movimentos com halter (dumbbell) no PR, incluindo os alternados.
update public.movements set name = 'Devil Press Alternado', category = 'Halteres e Kettlebell' where name = 'DEVILPRESS ALTERNADO';
insert into public.movements (name, category, unit)
select v.name, 'Halteres e Kettlebell', 'kg' from (values ('Dumbbell Snatch'), ('Dumbbell Snatch Alternado'), ('Dumbbell Clean and Jerk Alternado'), ('Dumbbell Thruster'), ('Dumbbell Push Press')) v(name)
where not exists (select 1 from public.movements m where lower(m.name) = lower(v.name));
