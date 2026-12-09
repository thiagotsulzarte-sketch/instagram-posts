-- PROGRESSO DO ALUNO: campos opcionais no score do treino (pode rodar quantas vezes quiser)
alter table public.wod_results add column if not exists rpe smallint check (rpe between 1 and 10);   -- esforço 1 a 10
alter table public.wod_results add column if not exists feel smallint check (feel between 1 and 4); -- 1 cansado, 2 normal, 3 bem, 4 voando
