-- Treino: formato (For Time, AMRAP, EMOM, WOD), em dupla/trio e nome dos parceiros no score.
alter table public.wods add column if not exists format text check (format in ('fortime','amrap','emom','wod'));
alter table public.wods add column if not exists team_size smallint not null default 1 check (team_size between 1 and 4);
alter table public.wod_results add column if not exists partners text;  -- nome do parceiro(s) quando é dupla/trio
update public.wods set format = case score_type when 'tempo' then 'fortime' when 'rounds' then 'amrap' end where format is null and score_type in ('tempo','rounds');
