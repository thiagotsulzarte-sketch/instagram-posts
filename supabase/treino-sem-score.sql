-- Treino sem score: o aluno só marca que fez (score_type 'feito').
alter table public.wods drop constraint if exists wods_score_type_check;
alter table public.wods add constraint wods_score_type_check check (score_type in ('tempo','rounds','reps','kg','feito'));
