-- O MyCross não tem bike nem esqui: tira esses movimentos da lista.
delete from movements m
 where m.name in ('Ski 1000 m', 'Bike 50 cal')
   and not exists (select 1 from pr_results r where r.movement_id = m.id);
