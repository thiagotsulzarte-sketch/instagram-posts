-- Murph com colete (tempo), para as conquistas de Murph com colete.
insert into movements (name, category, unit)
select 'Murph com colete', 'Hero WOD', 'tempo'
where not exists (select 1 from movements where lower(name) = 'murph com colete');
