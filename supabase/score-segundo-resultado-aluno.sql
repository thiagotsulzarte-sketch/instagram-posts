-- O aluno pode lançar um 2º resultado (ex.: o tempo) mesmo quando o treino não tem o 2º definido pelo coach.
alter table public.wod_results add column if not exists value2_type text;
alter table public.wod_results drop constraint if exists wod_results_value2_type_check;
alter table public.wod_results add constraint wod_results_value2_type_check check (value2_type is null or value2_type in ('tempo','rounds','reps','kg'));
notify pgrst, 'reload schema';
