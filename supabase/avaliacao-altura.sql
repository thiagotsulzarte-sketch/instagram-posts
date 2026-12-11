-- Altura (cm) na avaliação física.
alter table public.body_evals add column if not exists height_cm numeric check (height_cm is null or height_cm between 80 and 230);
alter table public.body_evals drop constraint if exists body_evals_check;
alter table public.body_evals add constraint body_evals_check check (weight is not null or fat_pct is not null or muscle_kg is not null or height_cm is not null);
