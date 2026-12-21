-- Aula experimental cancelada pelo coach: sai do check-in, continua no histórico
alter table public.trials add column if not exists canceled boolean not null default false;
-- Histórico dos cancelamentos (dia e horário que estava marcado, e quando cancelou)
alter table public.trials add column if not exists cancels jsonb not null default '[]'::jsonb;
