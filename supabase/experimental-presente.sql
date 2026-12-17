-- Aula experimental: dia em que o aluno que indicou ganhou presente por essa indicação
alter table public.trials add column if not exists gift_at date;
