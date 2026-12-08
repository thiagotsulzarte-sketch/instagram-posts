-- Aniversário, vencimento e valor da mensalidade (só o coach usa)
alter table public.members add column if not exists birth_date date;
alter table public.members add column if not exists due_day int check (due_day between 1 and 31);
alter table public.members add column if not exists fee numeric;

-- Pagamentos: uma linha por aluno e por mês pago. Só administradores veem e mexem.
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  paid_at date not null default current_date,
  amount numeric,
  created_at timestamptz not null default now(),
  unique (member_id, month)
);
alter table public.payments enable row level security;
drop policy if exists adm on public.payments;
create policy adm on public.payments for all using (is_admin()) with check (is_admin());
grant select, insert, update, delete on public.payments to authenticated;

-- Foto do treino
alter table public.wods add column if not exists photo_url text;
insert into storage.buckets (id, name, public) values ('wod-photos', 'wod-photos', true) on conflict (id) do nothing;
drop policy if exists "wod photos ver" on storage.objects;
drop policy if exists "wod photos enviar" on storage.objects;
drop policy if exists "wod photos apagar" on storage.objects;
create policy "wod photos ver" on storage.objects for select to authenticated using (bucket_id = 'wod-photos');
create policy "wod photos enviar" on storage.objects for insert to authenticated with check (bucket_id = 'wod-photos' and public.is_admin());
create policy "wod photos apagar" on storage.objects for delete to authenticated using (bucket_id = 'wod-photos' and public.is_admin());
