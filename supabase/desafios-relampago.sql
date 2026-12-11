-- Desafio relâmpago: feito uma vez (ex.: 200 m em menos de 1 min), o coach confirma e o aluno ganha a conquista ligada.
alter table public.challenges drop constraint if exists challenges_unit_check;
alter table public.challenges add constraint challenges_unit_check check (unit in ('reps', 'metros', 'cal', 'min', 'vez'));
alter table public.challenges add column if not exists skill text;
