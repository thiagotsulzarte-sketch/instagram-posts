-- Notícias do box (card embaixo dos desafios). Todos leem; só o coach cria/edita.
create table if not exists news (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(title) between 1 and 120),
  body text check (length(body) <= 1000),
  emoji text default '📣',
  event_date date,
  created_at timestamptz not null default now()
);
alter table news enable row level security;
drop policy if exists read_all on news;
create policy read_all on news for select using (auth.role() = 'authenticated');
drop policy if exists admin_write on news;
create policy admin_write on news for all using (is_admin()) with check (is_admin());
grant select, insert, update, delete on news to authenticated;
notify pgrst, 'reload schema';
