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
  score_type text not null check (score_type in ('tempo','rounds','reps','kg','feito')),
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
-- Coach pode bloquear o check-in de um aluno (o aluno não consegue se desbloquear)
alter table public.members add column if not exists checkin_blocked boolean not null default false;

-- WhatsApp do aluno e data em que o coach falou com ele (tira do alerta de faltas por 7 dias)
alter table public.members add column if not exists phone text;
alter table public.members add column if not exists contacted_at date;

-- ============ MENSALIDADE (vencimento) ============
-- paid_until = "pago até". Depois dessa data o aluno não vê o treino e não faz check-in. Vazio = nunca bloqueia. Admin nunca bloqueia.
alter table public.members add column if not exists paid_until date;
-- Data em que o aluno foi desativado (saiu)
alter table public.members add column if not exists left_at date;
create table if not exists public.member_payments (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  paid_at date not null default current_date,
  months int not null default 1 check (months between 1 and 24),
  amount numeric check (amount >= 0),
  prev_until date,
  new_until date not null,
  created_at timestamptz not null default now()
);
alter table public.member_payments enable row level security;
drop policy if exists adm on public.member_payments;
create policy adm on public.member_payments for all using (is_admin()) with check (is_admin());
grant select, insert, update, delete on public.member_payments to authenticated;

create or replace function public.member_ok() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where user_id = auth.uid() and active
    and (is_admin or paid_until is null or paid_until >= (now() at time zone 'America/Sao_Paulo')::date))
$$;
revoke execute on function public.member_ok() from public, anon;
grant execute on function public.member_ok() to authenticated;

-- Treino só para quem está em dia, e o de amanhã só a partir das 23h
create or replace function public.wod_released(d date) returns boolean
language sql stable set search_path = public as $$
  select d <= (now() at time zone 'America/Sao_Paulo')::date
      or (d = (now() at time zone 'America/Sao_Paulo')::date + 1
          and (now() at time zone 'America/Sao_Paulo')::time >= time '23:00')
$$;
grant execute on function public.wod_released(date) to authenticated;
drop policy if exists sel on public.wods;
create policy sel on public.wods for select using (is_admin() or (member_ok() and wod_released(date)));

-- ============ CHECK-IN ============
create table if not exists public.class_slots (
  id uuid primary key default gen_random_uuid(),
  weekday int not null check (weekday between 0 and 6),
  time text not null check (time ~ '^[0-2][0-9]:[0-5][0-9]$'),
  capacity int,
  created_at timestamptz not null default now(),
  unique (weekday, time)
);
create table if not exists public.checkins (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  date date not null,
  time text not null,
  created_at timestamptz not null default now(),
  unique (member_id, date, time)
);
alter table public.class_slots enable row level security;
alter table public.checkins enable row level security;
drop policy if exists sel on public.class_slots;
drop policy if exists adm on public.class_slots;
create policy sel on public.class_slots for select using (my_member_id() is not null);
create policy adm on public.class_slots for all using (is_admin()) with check (is_admin());
drop policy if exists ver on public.checkins;
drop policy if exists cancelar on public.checkins;
drop policy if exists adm on public.checkins;
create policy ver on public.checkins for select using (member_id = my_member_id() or is_admin());
create policy cancelar on public.checkins for delete using (member_id = my_member_id() or is_admin());
create policy adm on public.checkins for insert with check (is_admin());
grant select, insert, update, delete on public.class_slots, public.checkins to authenticated;

-- Aluno faz check-in por aqui: confere horário, vagas e se a aula já começou (horário de Brasília).
create or replace function public.do_checkin(p_date date, p_time text) returns void
language plpgsql security definer set search_path = public as $$
declare v_member uuid := my_member_id(); v_now timestamp := now() at time zone 'America/Sao_Paulo'; v_cap int;
begin
  if v_member is null then raise exception 'Faça login primeiro'; end if;
  if exists (select 1 from members where id = v_member and checkin_blocked) then
    raise exception 'Seu check-in está bloqueado. Entre em contato com o administrador.';
  end if;
  if not member_ok() then
    raise exception 'Sua mensalidade está vencida. Entre em contato com a administração.';
  end if;
  if p_date <> v_now::date then raise exception 'O check-in só pode ser feito no dia da aula'; end if;
  if p_date + p_time::time < v_now - interval '10 minutes' then raise exception 'Essa aula já começou'; end if;
  select s.capacity into v_cap from class_slots s where s.weekday = extract(dow from p_date)::int and s.time = p_time;
  if not found then raise exception 'Não há aula nesse horário'; end if;
  if exists (select 1 from checkins c where c.member_id = v_member and c.date = p_date and c.time <> p_time) then
    raise exception 'Você já fez check-in neste dia. Cancele para trocar de horário.';
  end if;
  if v_cap is not null and (select count(*) from checkins c where c.date = p_date and c.time = p_time) >= v_cap then
    raise exception 'Aula lotada';
  end if;
  insert into checkins (member_id, date, time) values (v_member, p_date, p_time) on conflict do nothing;
end $$;

-- Quantas pessoas confirmaram em cada aula do dia (o aluno vê o número, não os nomes).
drop function if exists public.checkin_counts(date);
create or replace function public.checkin_counts(p_date date) returns table (slot text, total int)
language sql stable security definer set search_path = public as $$
  select c.time, count(*)::int from checkins c where c.date = p_date and my_member_id() is not null group by c.time
$$;
revoke execute on function public.do_checkin(date, text), public.checkin_counts(date) from public, anon;
grant execute on function public.do_checkin(date, text), public.checkin_counts(date) to authenticated;

-- Horários: segunda a sexta 7h, 8h, 9h, 17h, 18h, 19h10, 20h20 · sábado 9h
insert into public.class_slots (weekday, time)
select d, t from unnest(array[1,2,3,4,5]) d, unnest(array['07:00','08:00','09:00','17:00','18:00','19:10','20:20']) t
union all select 6, '09:00'
on conflict (weekday, time) do nothing;

-- ============ ANIVERSÁRIOS E FOTO DO TREINO ============
-- Aniversário do aluno (só o coach usa)
alter table public.members add column if not exists birth_date date;

-- Mensalidades saíram deste app (vão ter um sistema próprio). Limpa o que a versão anterior criou, se existir.
drop table if exists public.payments;
alter table public.members drop column if exists due_day;
alter table public.members drop column if exists fee;

-- Foto do treino
alter table public.wods add column if not exists photo_url text;
insert into storage.buckets (id, name, public) values ('wod-photos', 'wod-photos', true) on conflict (id) do nothing;
drop policy if exists "wod photos ver" on storage.objects;
drop policy if exists "wod photos enviar" on storage.objects;
drop policy if exists "wod photos apagar" on storage.objects;
create policy "wod photos ver" on storage.objects for select to authenticated using (bucket_id = 'wod-photos');
create policy "wod photos enviar" on storage.objects for insert to authenticated with check (bucket_id = 'wod-photos' and public.is_admin());
create policy "wod photos apagar" on storage.objects for delete to authenticated using (bucket_id = 'wod-photos' and public.is_admin());

-- Movimentos que faltavam
insert into public.movements (name, category, unit) values
  ('Devil Press (máx. reps)','Halteres e Kettlebell','reps'),
  ('Devil Press','Halteres e Kettlebell','kg'),
  ('Dumbbell Snatch (máx. reps)','Halteres e Kettlebell','reps'),
  ('Dumbbell Clean and Jerk','Halteres e Kettlebell','kg'),
  ('Dumbbell Thruster (máx. reps)','Halteres e Kettlebell','reps'),
  ('Kettlebell Swing (máx. reps)','Halteres e Kettlebell','reps'),
  ('Turkish Get-up','Halteres e Kettlebell','kg'),
  ('Burpee (máx. reps)','Ginástica','reps'),
  ('Box Jump (máx. reps)','Ginástica','reps'),
  ('Burpee Box Jump Over (máx. reps)','Ginástica','reps'),
  ('Pistol (máx. reps)','Ginástica','reps'),
  ('Wall Walk (máx. reps)','Ginástica','reps'),
  ('Rope Climb (máx. subidas)','Ginástica','reps')
on conflict (name) do nothing;

-- Ranking de PRs para todos os alunos: devolve nome e marcas (só de alunos ativos). O aluno continua sem poder editar o PR dos outros.
create or replace function public.ranking_data() returns table (id uuid, member_id uuid, name text, sex text, movement_id uuid, date date, kind text, rm_reps int, pct int, load numeric, value numeric)
language sql stable security definer set search_path = public as $$
  select r.id, r.member_id, m.name, m.sex, coalesce(e.movement_id, r.movement_id), coalesce(e.date, r.date),
         coalesce(r.kind, 'rm'), coalesce(r.rm_reps, 1), r.pct, r.load, r.value
  from pr_results r
  join members m on m.id = r.member_id and m.active
  left join pr_events e on e.id = r.event_id
  where my_member_id() is not null
$$;
revoke execute on function public.ranking_data() from public, anon;
grant execute on function public.ranking_data() to authenticated;

-- Data em que o aluno entrou no MyCross (tempo de casa)
alter table public.members add column if not exists joined_at date;

-- Ranking de tempo de casa é só do coach (a versão que mostrava para alunos foi removida)
drop function if exists public.tenure_ranking();

-- Nomes de quem fez check-in, só da aula em que o próprio aluno fez check-in naquele dia.
create or replace function public.checkin_names(p_date date) returns table (slot text, name text)
language sql stable security definer set search_path = public as $$
  select c.time, m.name
  from checkins c join members m on m.id = c.member_id
  where c.date = p_date
    and c.time in (select x.time from checkins x where x.member_id = my_member_id() and x.date = p_date)
  order by m.name
$$;
revoke execute on function public.checkin_names(date) from public, anon;
grant execute on function public.checkin_names(date) to authenticated;
-- Devolve só o telefone do primeiro coach cadastrado que tem telefone.
create or replace function public.coach_whatsapp() returns text
language sql stable security definer set search_path = public as $$
  select phone from members where is_admin and active and coalesce(phone, '') <> '' order by created_at limit 1
$$;
revoke execute on function public.coach_whatsapp() from public, anon;
grant execute on function public.coach_whatsapp() to authenticated;
alter table public.members add column if not exists is_owner boolean not null default false;
-- Só o dono pode marcar/desmarcar alguém como dono
create or replace function public.guard_owner() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null
     and (tg_op = 'INSERT' and new.is_owner or tg_op = 'UPDATE' and new.is_owner is distinct from old.is_owner)
     and not exists (select 1 from members where user_id = auth.uid() and is_owner) then
    raise exception 'Só o dono pode mudar isso';
  end if;
  return new;
end $$;
drop trigger if exists guard_owner on public.members;
create trigger guard_owner before insert or update on public.members for each row execute function public.guard_owner();
alter table public.wod_results add column if not exists rpe smallint check (rpe between 1 and 10);   -- esforço 1 a 10
alter table public.wod_results add column if not exists feel smallint check (feel between 1 and 4); -- 1 cansado, 2 normal, 3 bem, 4 voando
alter table public.members add column if not exists last_seen_at timestamptz;
create or replace function public.touch_seen() returns void
language sql security definer set search_path = public as $$
  update members set last_seen_at = now() where user_id = auth.uid();
$$;
revoke execute on function public.touch_seen() from public, anon;
grant execute on function public.touch_seen() to authenticated;

-- Excluir aluno de vez: o app apaga a linha em members e o banco apaga junto
-- (on delete cascade) PRs, scores, check-ins, pagamentos e notificações dele.
-- Trava: administradores/dono nunca podem ser excluídos (tire o admin antes).
create or replace function public.guard_member_delete() returns trigger
language plpgsql as $$
begin
  if old.is_admin or coalesce(old.is_owner, false) then
    raise exception 'Administradores não podem ser excluídos. Tire de administrador antes.';
  end if;
  return old;
end $$;

drop trigger if exists guard_member_delete on public.members;
create trigger guard_member_delete before delete on public.members
  for each row execute function public.guard_member_delete();
