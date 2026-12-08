-- MyCross PRs — banco de dados
-- Cole TUDO isto no Supabase: menu "SQL Editor" > "New query" > colar > "Run".
-- Pode rodar de novo sem problema (não apaga dados).

create extension if not exists pgcrypto;

-- ============ TABELAS ============

create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null unique check (email = lower(email)),
  sex text check (sex in ('M','F')),
  is_admin boolean not null default false,
  active boolean not null default true,
  user_id uuid unique references auth.users(id) on delete set null,
  invite_code text not null default upper(substr(md5(gen_random_uuid()::text), 1, 6)),
  created_at timestamptz not null default now()
);

create table if not exists public.movements (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  category text not null,
  unit text not null check (unit in ('kg','tempo','reps','rounds','metros')),
  created_at timestamptz not null default now()
);

create table if not exists public.pr_events (
  id uuid primary key default gen_random_uuid(),
  movement_id uuid not null references public.movements(id) on delete cascade,
  date date not null,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.pr_results (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.pr_events(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete cascade,
  value numeric not null,
  notes text,
  created_at timestamptz not null default now(),
  unique (event_id, member_id)
);

-- PR lançado pelo próprio aluno (sem dia de PR marcado): usa movement_id + date.
alter table public.pr_results alter column event_id drop not null;
alter table public.pr_results add column if not exists movement_id uuid references public.movements(id) on delete cascade;
alter table public.pr_results add column if not exists date date;
alter table public.pr_results drop constraint if exists pr_results_origem;
alter table public.pr_results add constraint pr_results_origem
  check (event_id is not null or (movement_id is not null and date is not null));

-- Tipo de PR em movimentos de carga: RM (1RM, 3RM...) ou máximo de repetições (com % do 1RM e carga usada).
alter table public.pr_events add column if not exists kind text not null default 'rm';
alter table public.pr_events add column if not exists rm_reps int not null default 1;
alter table public.pr_events add column if not exists pct int;
alter table public.pr_results add column if not exists kind text not null default 'rm';
alter table public.pr_results add column if not exists rm_reps int not null default 1;
alter table public.pr_results add column if not exists pct int;
alter table public.pr_results add column if not exists load numeric;
alter table public.pr_events drop constraint if exists pr_events_kind;
alter table public.pr_events add constraint pr_events_kind check (kind in ('rm','reps'));
alter table public.pr_results drop constraint if exists pr_results_kind;
alter table public.pr_results add constraint pr_results_kind check (kind in ('rm','reps'));

create table if not exists public.wods (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  title text not null,
  description text,
  score_type text not null check (score_type in ('tempo','rounds','reps','kg')),
  cap_minutes int,
  created_at timestamptz not null default now()
);

create table if not exists public.wod_results (
  id uuid primary key default gen_random_uuid(),
  wod_id uuid not null references public.wods(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete cascade,
  value numeric not null,
  rx boolean not null default true,
  finished boolean not null default true,
  notes text,
  created_at timestamptz not null default now(),
  unique (wod_id, member_id)
);

-- ============ FUNÇÕES DE ACESSO ============

create or replace function public.my_member_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from members where user_id = auth.uid() and active
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from members where user_id = auth.uid() and active), false)
$$;

create or replace function public.admin_exists() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where is_admin)
$$;

-- O primeiro a criar conta vira o administrador (só funciona uma vez).
create or replace function public.claim_admin(p_name text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Faça login primeiro'; end if;
  if exists (select 1 from members where is_admin) then
    raise exception 'Já existe um administrador';
  end if;
  insert into members (name, email, is_admin, user_id)
  values (p_name, lower(auth.jwt() ->> 'email'), true, auth.uid())
  on conflict (email) do update set is_admin = true, user_id = auth.uid(), active = true;
end $$;

-- Aluno liga a conta dele ao cadastro feito pelo administrador, usando o código.
create or replace function public.claim_member(p_code text) returns void
language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  if auth.uid() is null then raise exception 'Faça login primeiro'; end if;
  update members set user_id = auth.uid()
   where invite_code = upper(trim(p_code))
     and email = lower(auth.jwt() ->> 'email')
     and active
     and (user_id is null or user_id = auth.uid())
  returning id into v;
  if v is null then raise exception 'Código não confere com este e-mail'; end if;
end $$;

-- Administrador gera um novo código e solta o vínculo (para o aluno refazer o acesso).
create or replace function public.reset_member_access(p_member uuid) returns text
language plpgsql security definer set search_path = public as $$
declare c text := upper(substr(md5(gen_random_uuid()::text), 1, 6));
begin
  if not is_admin() then raise exception 'Somente o administrador'; end if;
  update members set invite_code = c, user_id = null where id = p_member and not is_admin;
  return c;
end $$;

revoke execute on function public.claim_admin(text), public.claim_member(text),
  public.reset_member_access(uuid) from public, anon;
grant execute on function public.claim_admin(text), public.claim_member(text),
  public.reset_member_access(uuid) to authenticated;

-- Projetos novos do Supabase não liberam as tabelas automaticamente.
-- As regras (RLS) abaixo é que decidem o que cada um vê.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant execute on function public.my_member_id(), public.is_admin(), public.admin_exists() to anon, authenticated;

-- ============ REGRAS (RLS) ============
-- Aluno: vê e lança só o que é dele. Administrador: vê e edita tudo.

alter table public.members     enable row level security;
alter table public.movements   enable row level security;
alter table public.pr_events   enable row level security;
alter table public.pr_results  enable row level security;
alter table public.wods        enable row level security;
alter table public.wod_results enable row level security;

drop policy if exists m_sel on public.members;
drop policy if exists m_adm on public.members;
create policy m_sel on public.members for select using (user_id = auth.uid() or is_admin());
create policy m_adm on public.members for all using (is_admin()) with check (is_admin());

do $$
declare t text;
begin
  foreach t in array array['movements','pr_events','wods'] loop
    execute format('drop policy if exists sel on public.%I', t);
    execute format('drop policy if exists adm on public.%I', t);
    execute format('create policy sel on public.%I for select using (my_member_id() is not null)', t);
    execute format('create policy adm on public.%I for all using (is_admin()) with check (is_admin())', t);
  end loop;
  foreach t in array array['pr_results','wod_results'] loop
    execute format('drop policy if exists own on public.%I', t);
    execute format('create policy own on public.%I for all
      using (member_id = my_member_id() or is_admin())
      with check (member_id = my_member_id() or is_admin())', t);
  end loop;
end $$;

-- ============ MOVIMENTOS JÁ CADASTRADOS ============
-- tempo = menor é melhor · kg / reps / rounds / metros = maior é melhor

insert into public.movements (name, category, unit) values
  ('Back Squat','Levantamento','kg'),
  ('Front Squat','Levantamento','kg'),
  ('Overhead Squat','Levantamento','kg'),
  ('Deadlift','Levantamento','kg'),
  ('Sumo Deadlift','Levantamento','kg'),
  ('Clean','Levantamento','kg'),
  ('Power Clean','Levantamento','kg'),
  ('Squat Clean','Levantamento','kg'),
  ('Hang Clean','Levantamento','kg'),
  ('Hang Power Clean','Levantamento','kg'),
  ('Clean and Jerk','Levantamento','kg'),
  ('Snatch','Levantamento','kg'),
  ('Power Snatch','Levantamento','kg'),
  ('Squat Snatch','Levantamento','kg'),
  ('Hang Snatch','Levantamento','kg'),
  ('Hang Power Snatch','Levantamento','kg'),
  ('Shoulder Press','Levantamento','kg'),
  ('Push Press','Levantamento','kg'),
  ('Push Jerk','Levantamento','kg'),
  ('Split Jerk','Levantamento','kg'),
  ('Bench Press','Levantamento','kg'),
  ('Thruster','Levantamento','kg'),
  ('Cluster','Levantamento','kg'),
  ('Pull-up (máx. reps)','Ginástica','reps'),
  ('Strict Pull-up (máx. reps)','Ginástica','reps'),
  ('Chest to Bar (máx. reps)','Ginástica','reps'),
  ('Bar Muscle-up (máx. reps)','Ginástica','reps'),
  ('Ring Muscle-up (máx. reps)','Ginástica','reps'),
  ('Toes to Bar (máx. reps)','Ginástica','reps'),
  ('Handstand Push-up (máx. reps)','Ginástica','reps'),
  ('Strict HSPU (máx. reps)','Ginástica','reps'),
  ('Double Under (máx. reps)','Ginástica','reps'),
  ('Handstand Walk','Ginástica','metros'),
  ('Wall Ball (máx. reps)','Ginástica','reps'),
  ('Remo 500 m','Cardio','tempo'),
  ('Remo 1000 m','Cardio','tempo'),
  ('Remo 2000 m','Cardio','tempo'),
  ('Corrida 400 m','Cardio','tempo'),
  ('Corrida 1 km','Cardio','tempo'),
  ('Corrida 5 km','Cardio','tempo'),
  ('Ski 1000 m','Cardio','tempo'),
  ('Bike 50 cal','Cardio','tempo'),
  ('Fran','Benchmark (Girls)','tempo'),
  ('Grace','Benchmark (Girls)','tempo'),
  ('Isabel','Benchmark (Girls)','tempo'),
  ('Diane','Benchmark (Girls)','tempo'),
  ('Elizabeth','Benchmark (Girls)','tempo'),
  ('Helen','Benchmark (Girls)','tempo'),
  ('Karen','Benchmark (Girls)','tempo'),
  ('Annie','Benchmark (Girls)','tempo'),
  ('Jackie','Benchmark (Girls)','tempo'),
  ('Nancy','Benchmark (Girls)','tempo'),
  ('Amanda','Benchmark (Girls)','tempo'),
  ('Linda','Benchmark (Girls)','tempo'),
  ('Eva','Benchmark (Girls)','tempo'),
  ('Kelly','Benchmark (Girls)','tempo'),
  ('Cindy','Benchmark (Girls)','rounds'),
  ('Mary','Benchmark (Girls)','rounds'),
  ('Chelsea','Benchmark (Girls)','rounds'),
  ('Murph','Hero WOD','tempo'),
  ('DT','Hero WOD','tempo'),
  ('JT','Hero WOD','tempo'),
  ('Michael','Hero WOD','tempo'),
  ('Randy','Hero WOD','tempo'),
  ('Kalsu','Hero WOD','tempo'),
  ('Bull','Hero WOD','tempo'),
  ('Loredo','Hero WOD','tempo'),
  ('Nate','Hero WOD','rounds'),
  ('Badger','Hero WOD','tempo')
on conflict (name) do nothing;
