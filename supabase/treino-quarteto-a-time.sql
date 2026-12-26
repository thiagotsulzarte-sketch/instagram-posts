-- Treino em quarteto, quinteto, sexteto ou time (7 ou mais): team_size até 7
alter table public.wods drop constraint if exists wods_team_size_check;
alter table public.wods add constraint wods_team_size_check check (team_size between 1 and 7);
