-- Movimentos de cardio para as conquistas de tempo/pace.
insert into public.movements (name, category, unit)
select v.name, 'Cardio', v.unit from (values ('Corrida 200 m', 'tempo'), ('Corrida 2 km', 'tempo'), ('Remo 30 min', 'metros'), ('Corrida 30 min', 'metros')) v(name, unit)
where not exists (select 1 from public.movements m where lower(m.name) = lower(v.name));
