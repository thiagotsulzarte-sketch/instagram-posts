-- ===================== MENSALIDADES MYCROSS =====================
-- Sistema separado do app de PRs, no mesmo banco. Só quem tem a chave "finance" vê alguma coisa.
-- Pode rodar mais de uma vez sem problema.

alter table public.members add column if not exists finance boolean not null default false;

create or replace function public.is_finance() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where user_id = auth.uid() and is_admin and finance and active)
$$;

-- Ninguém liga/desliga o acesso às mensalidades, a não ser quem já tem acesso.
create or replace function public.fin_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('fin.claim', true), '') = '1' then return new; end if;
  if tg_op = 'INSERT' and new.finance and not is_finance() then raise exception 'Sem permissão'; end if;
  if tg_op = 'UPDATE' and new.finance is distinct from old.finance and not is_finance() then raise exception 'Sem permissão'; end if;
  return new;
end $$;
drop trigger if exists fin_guard on public.members;
create trigger fin_guard before insert or update on public.members for each row execute function public.fin_guard();

-- 'ok' = tem acesso · 'claim' = admin e ninguém ativou ainda · 'denied' = sem acesso
create or replace function public.fin_status() returns text
language sql stable security definer set search_path = public as $$
  select case when is_finance() then 'ok'
              when is_admin() and not exists (select 1 from members where finance) then 'claim'
              else 'denied' end
$$;
create or replace function public.claim_finance() returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Só administradores'; end if;
  if exists (select 1 from members where finance) then raise exception 'O sistema já foi ativado por outra pessoa'; end if;
  perform set_config('fin.claim', '1', true);
  update members set finance = true where user_id = auth.uid();
end $$;

create table if not exists public.fin_plans (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  months int not null check (months between 1 and 24),
  price numeric not null default 0 check (price >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.fin_students (
  id uuid primary key default gen_random_uuid(),
  member_id uuid unique references public.members(id) on delete set null,
  name text not null,
  phone text,
  plan_id uuid references public.fin_plans(id) on delete set null,
  price numeric check (price >= 0),
  due_day int not null default 10 check (due_day between 1 and 31),
  joined_at date not null default current_date,
  bill_from date not null default date_trunc('month', current_date)::date check (extract(day from bill_from) = 1),
  left_at date,
  left_reason text,
  notes text,
  created_at timestamptz not null default now()
);
create table if not exists public.fin_payments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.fin_students(id) on delete cascade,
  period_start date not null check (extract(day from period_start) = 1),
  months int not null default 1 check (months between 1 and 24),
  amount numeric not null check (amount >= 0),
  paid_at date not null default current_date,
  method text,
  notes text,
  created_at timestamptz not null default now()
);
create table if not exists public.fin_settings (
  key text primary key,
  value text,
  created_at timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['fin_plans','fin_students','fin_payments','fin_settings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists fin on public.%I', t);
    execute format('create policy fin on public.%I for all using (is_finance()) with check (is_finance())', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

revoke execute on function public.is_finance(), public.fin_status(), public.claim_finance() from public, anon;
grant execute on function public.is_finance(), public.fin_status(), public.claim_finance() to authenticated;

insert into public.fin_plans (name, months, price)
select n, m, 0 from (values ('Mensal', 1), ('Trimestral', 3), ('Semestral', 6), ('Anual', 12)) v(n, m)
where not exists (select 1 from public.fin_plans);
