-- Aula experimental cancelada pelo coach: sai do check-in, continua no histórico
alter table public.trials add column if not exists canceled boolean not null default false;
