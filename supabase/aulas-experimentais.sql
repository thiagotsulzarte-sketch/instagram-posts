-- Aulas experimentais: quem veio conhecer o box (só os coaches veem).
-- Guarda nome e telefone para chamar depois (promoções, "já faz 1 mês que você veio"...).
create table if not exists public.trials (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  trial_date date not null default current_date,
  time text,
  note text,
  member_id uuid references public.members(id) on delete set null,
  last_contact date,
  created_at timestamptz not null default now()
);
alter table public.trials enable row level security;
drop policy if exists admin_all on public.trials;
create policy admin_all on public.trials for all using (is_admin()) with check (is_admin());
grant select, insert, update, delete on public.trials to authenticated;
-- Mensagem padrão de WhatsApp para quem fez aula experimental (o coach pode mudar no app)
alter table public.app_settings add column if not exists trial_msg text;
