-- "Como se sentiu?" com opções mais divertidas: 4 Voando, 3 Me sentindo bem, 2 Normal (antigo), 1 Hoje tô morto,
-- 5 Me destruiu, 6 Vontade de vomitar, 7 Passei mal, mas amanhã eu volto
alter table public.wod_results drop constraint if exists wod_results_feel_check;
alter table public.wod_results add constraint wod_results_feel_check check (feel between 1 and 7);
