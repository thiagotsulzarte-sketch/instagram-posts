-- Uso do app: o app lê as tabelas ordenando por created_at; sem essa coluna a leitura falhava e a contagem aparecia como 1.
alter table public.app_usage add column if not exists created_at timestamptz not null default now();
notify pgrst, 'reload schema';
