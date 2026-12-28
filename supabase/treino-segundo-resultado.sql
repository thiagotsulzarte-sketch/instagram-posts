-- Treino com 2 resultados (ex.: máximo de repetições + tempo).
alter table public.wods add column if not exists score2_type text;
alter table public.wods add column if not exists score2_label text;
alter table public.wods drop constraint if exists wods_score2_type_check;
alter table public.wods add constraint wods_score2_type_check check (score2_type is null or score2_type in ('tempo','rounds','reps','kg'));
alter table public.wod_results add column if not exists value2 numeric;
notify pgrst, 'reload schema';
