-- Cardio que o aluno faz por conta (corrida, bike, caminhada...): dia, minutos e tipo.
-- Cada aluno vê e lança só o dele; os coaches veem de todos.
create table if not exists public.cardio_logs (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  date date not null default current_date,
  minutes int not null check (minutes > 0 and minutes <= 600),
  kind text,
  created_at timestamptz not null default now()
);
create index if not exists cardio_logs_m on public.cardio_logs(member_id, date);
alter table public.cardio_logs enable row level security;
drop policy if exists own on public.cardio_logs;
create policy own on public.cardio_logs for all
  using (member_id = my_member_id() or is_admin()) with check (member_id = my_member_id() or is_admin());
grant select, insert, update, delete on public.cardio_logs to authenticated;
