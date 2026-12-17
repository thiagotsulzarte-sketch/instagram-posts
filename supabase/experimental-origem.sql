-- Aula experimental: como a pessoa conheceu o box (indicação de aluno, Instagram, passou na rua...) e quem indicou
alter table public.trials add column if not exists source text;
alter table public.trials add column if not exists referrer_id uuid references public.members(id) on delete set null;
