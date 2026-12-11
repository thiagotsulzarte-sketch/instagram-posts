-- Ranking de conquistas para os alunos: só nome e número, sem abrir as conquistas de ninguém.
-- O app do coach atualiza essa cópia sozinho sempre que abre.
alter table public.app_settings add column if not exists ach_rank jsonb;
notify pgrst, 'reload schema';
