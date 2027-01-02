-- ATUALIZAÇÃO COMPLETA (pode rodar quantas vezes quiser)

-- Bloqueio manual de check-in
alter table public.members add column if not exists checkin_blocked boolean not null default false;
-- Datas do aluno
alter table public.members add column if not exists birth_date date;
alter table public.members add column if not exists joined_at date;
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

-- Treino do dia só para quem está em dia
create or replace function public.wod_released(d date) returns boolean
language sql stable set search_path = public as $$
  select d <= (now() at time zone 'America/Sao_Paulo')::date
      or (d = (now() at time zone 'America/Sao_Paulo')::date + 1
          and (now() at time zone 'America/Sao_Paulo')::time >= time '23:00')
$$;
grant execute on function public.wod_released(date) to authenticated;

drop policy if exists sel on public.wods;
create policy sel on public.wods for select using (is_admin() or (member_ok() and wod_released(date)));

-- Check-in: confere bloqueio manual e mensalidade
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

drop function if exists public.tenure_ranking();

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

-- Bloqueio manual do check-in: guarda quando foi bloqueado (para a notificação sair uma vez por bloqueio)
-- e devolve nome + WhatsApp do coach para o botão "clique aqui". Pode rodar quantas vezes quiser.
alter table public.members add column if not exists blocked_at timestamptz;

create or replace function public.mark_blocked_at() returns trigger
language plpgsql as $$
begin
  if new.checkin_blocked and not coalesce(old.checkin_blocked, false) then new.blocked_at := now(); end if;
  return new;
end $$;
drop trigger if exists mark_blocked_at on public.members;
create trigger mark_blocked_at before update of checkin_blocked on public.members
  for each row execute function public.mark_blocked_at();

create or replace function public.coach_contact() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('name', name, 'phone', phone) from members
  where is_admin and active and coalesce(phone, '') <> '' order by created_at limit 1
$$;
revoke execute on function public.coach_contact() from public, anon;
grant execute on function public.coach_contact() to authenticated;

create or replace function public.push_outbox() returns table (member_id uuid, title text, body text, url text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  v_now timestamp := now() at time zone 'America/Sao_Paulo';
  v_today date := v_now::date;
  v_h int := extract(hour from v_now);
begin
  create temp table if not exists _o (member_id uuid, kind text, key text, title text, body text, url text) on commit drop;
  truncate _o;

  -- Coach: resumo da aula ~30 min antes
  insert into _o
  select a.id, 'class', v_today || ' ' || s.time, 'Aula das ' || s.time,
         case count(c.id) when 0 then 'Nenhum check-in até agora' when 1 then '1 pessoa confirmada'
              else count(c.id) || ' pessoas confirmadas' end, './#checkin'
  from class_slots s
  cross join members a
  left join checkins c on c.date = v_today and c.time = s.time
  where a.is_admin and a.active and s.weekday = extract(dow from v_today)
    and (v_today + s.time::time) - v_now > interval '0' and (v_today + s.time::time) - v_now <= interval '30 minutes'
  group by a.id, s.time;

  -- Coach: aluno voltou depois de 5 dias ou mais sem vir
  insert into _o
  select a.id, 'return', c.id::text, m.name || ' voltou! 💪',
         'Fez check-in para ' || case when c.date = v_today then 'hoje' else to_char(c.date, 'DD/MM') end || ' às ' || c.time
           || ', depois de ' || (c.date - p.last) || ' dias sem vir.', './#checkin'
  from checkins c
  join members m on m.id = c.member_id
  cross join lateral (select max(c2.date) as last from checkins c2 where c2.member_id = c.member_id and c2.date < c.date) p
  cross join members a
  where c.created_at > now() - interval '2 hours' and p.last is not null and c.date - p.last >= 5
    and a.is_admin and a.active and a.id <> m.id;

  -- Aluno: check-in bloqueado manualmente pelo coach (uma vez por bloqueio, das 7h às 22h)
  if v_h between 7 and 22 then
    insert into _o
    select m.id, 'blocked', m.blocked_at::text, 'Seu acesso ao check-in está bloqueado',
           'Sua mensalidade está em dia? Já enviou o comprovante? Se não enviou ou tem qualquer problema, toque aqui e fale com a administração.', './#checkin'
    from members m
    where m.active and not m.is_admin and m.checkin_blocked and m.blocked_at is not null and m.blocked_at > now() - interval '1 day';
  end if;

  if v_h between 9 and 21 then
    -- Aluno: mensalidade (amanhã, hoje e todo dia depois de vencida até pagar)
    insert into _o
    select m.id, 'due', v_today::text,
           case when m.paid_until = v_today + 1 then 'Sua mensalidade vence amanhã'
                when m.paid_until = v_today then 'Sua mensalidade vence hoje'
                else 'Sua mensalidade está vencida' end,
           case when m.paid_until >= v_today then 'Faça o pagamento para não perder o acesso ao treino e ao check-in.'
                else 'Sua mensalidade está em dia? Já enviou o comprovante? Se não enviou ou tem qualquer problema, toque aqui e fale com a administração.' end, './'
    from members m
    where m.active and not m.is_admin and m.paid_until is not null and m.paid_until <= v_today + 1;

    -- Aluno: 4 dias sem vir (uma vez por sumiço)
    insert into _o
    select m.id, 'away', l.last::text, 'Faz ' || (v_today - l.last) || ' dias que você não vem',
           'Bora treinar! 💪 Assinado: seu coach', './#checkin'
    from members m
    cross join lateral (select max(c.date) as last from checkins c where c.member_id = m.id) l
    where m.active and not m.is_admin and not m.checkin_blocked
      and l.last is not null and l.last < v_today and v_today - l.last >= 4
      and (m.paid_until is null or m.paid_until >= v_today);
  end if;

  return query
  with novos as (
    insert into push_log (member_id, kind, key)
    select distinct o.member_id, o.kind, o.key from _o o
    where exists (select 1 from push_subscriptions s where s.member_id = o.member_id)
    on conflict do nothing
    returning push_log.member_id, push_log.kind, push_log.key
  )
  select o.member_id, o.title, o.body, o.url from _o o join novos n on n.member_id = o.member_id and n.kind = o.kind and n.key = o.key;
end $$;
revoke execute on function public.push_outbox() from public, anon, authenticated;
grant execute on function public.push_outbox() to service_role;

-- Aniversariantes de hoje para os alunos (só nome curto, sexo e se é coach; sem data nem idade).
-- Pode rodar quantas vezes quiser.
create or replace function public.birthdays_today()
returns table (id uuid, name text, sex text, is_admin boolean)
language sql stable security definer set search_path = public as $$
  with t as (select (now() at time zone 'America/Sao_Paulo')::date d)
  select m.id,
         case when array_length(regexp_split_to_array(trim(m.name), '\s+'), 1) > 1
              then split_part(trim(m.name), ' ', 1) || ' ' || (regexp_split_to_array(trim(m.name), '\s+'))[array_length(regexp_split_to_array(trim(m.name), '\s+'), 1)]
              else trim(m.name) end,
         m.sex, m.is_admin
  from members m, t
  where m.active and m.birth_date is not null
    and (to_char(m.birth_date, 'MM-DD') = to_char(t.d, 'MM-DD')
         or (to_char(m.birth_date, 'MM-DD') = '02-29' and to_char(t.d, 'MM-DD') = '02-28'
             and extract(day from (date_trunc('year', t.d) + interval '2 months' - interval '1 day')) = 28))
  order by m.is_admin desc, m.name
$$;
revoke execute on function public.birthdays_today() from public, anon;
grant execute on function public.birthdays_today() to authenticated;

-- Check-in: o aluno vê quem já marcou em cada aula do dia ANTES de fazer o próprio check-in
-- (para escolher o horário e combinar com os amigos). Só para quem é aluno ativo logado.
-- Pode rodar quantas vezes quiser.
create or replace function public.checkin_names(p_date date)
returns table (slot text, name text)
language sql stable security definer set search_path = public as $$
  select c.time, m.name
  from checkins c join members m on m.id = c.member_id
  where c.date = p_date
    and exists (select 1 from members me where me.id = my_member_id() and me.active)
  order by m.name
$$;
revoke execute on function public.checkin_names(date) from public, anon;
grant execute on function public.checkin_names(date) to authenticated;

-- "Não fiz este treino" (com motivo) e Competições (painel de conquistas).
-- Cada aluno vê e edita só o dele; coach vê e edita o de todos. Pode rodar quantas vezes quiser.

create table if not exists public.wod_skips (
  id uuid primary key default gen_random_uuid(),
  wod_id uuid not null references public.wods(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete cascade,
  reason text not null check (reason in ('descanso','competicao','lesao','viagem','outro')),
  note text,
  created_at timestamptz not null default now(),
  unique (wod_id, member_id)
);

create table if not exists public.competitions (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  name text not null,
  date date not null,
  place int check (place > 0),           -- colocação (1 = campeão); vazio se não teve
  total int check (total > 0),           -- quantos competiram na categoria (opcional)
  category text,                         -- ex.: RX, Scaled, Iniciante, Dupla
  notes text,                            -- o que achou da competição
  created_at timestamptz not null default now()
);
create index if not exists competitions_member on public.competitions(member_id, date desc);

alter table public.wod_skips enable row level security;
alter table public.competitions enable row level security;
drop policy if exists own on public.wod_skips;
create policy own on public.wod_skips for all
  using (member_id = my_member_id() or is_admin()) with check (member_id = my_member_id() or is_admin());
drop policy if exists own on public.competitions;
create policy own on public.competitions for all
  using (member_id = my_member_id() or is_admin()) with check (member_id = my_member_id() or is_admin());
grant select, insert, update, delete on public.wod_skips, public.competitions to authenticated;

-- Para todos: só o número de competições diferentes em que o box já esteve (sem nomes, sem pódios).
create or replace function public.box_competitions() returns int
language sql stable security definer set search_path = public as $$
  select count(distinct (lower(trim(c.name)), c.date))::int
  from competitions c join members m on m.id = c.member_id
  where exists (select 1 from members me where me.id = my_member_id() and me.active)
$$;
revoke execute on function public.box_competitions() from public, anon;
grant execute on function public.box_competitions() to authenticated;

-- Para todos: resumo do box sem nomes (competições, atletas, pódios e quantas vezes ficou do 1º ao 10º lugar).
create or replace function public.box_comp_stats() returns json
language sql stable security definer set search_path = public as $$
  select case when not exists (select 1 from members me where me.id = my_member_id() and me.active) then null else
  json_build_object(
    'competitions', (select count(distinct (lower(trim(c.name)), c.date)) from competitions c join members m on m.id = c.member_id),
    'athletes', (select count(distinct c.member_id) from competitions c join members m on m.id = c.member_id),
    'podiums', (select count(*) from competitions c join members m on m.id = c.member_id where c.place between 1 and 3),
    'places', (select coalesce(json_object_agg(place, n), '{}'::json) from (
       select c.place, count(*) n from competitions c join members m on m.id = c.member_id where c.place between 1 and 10 group by c.place) x)
  ) end
$$;
revoke execute on function public.box_comp_stats() from public, anon;
grant execute on function public.box_comp_stats() to authenticated;

-- Sugestões de nome: competições que o box já registrou (só nome e data, sem quem participou).
-- comp_key junta jeitos diferentes de escrever o mesmo nome ("Odd Nation Sprint" = "oddnation sprint").
create or replace function public.comp_key(n text) returns text
language sql immutable as $$
  select regexp_replace(translate(lower(coalesce(n, '')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'), '[^a-z0-9]', '', 'g')
$$;
drop function if exists public.comp_names();
create or replace function public.comp_names() returns table (name text, uses int)
language sql stable security definer set search_path = public as $$
  select (array_agg(c.name order by c.created_at))[1], count(*)::int
  from competitions c join members m on m.id = c.member_id
  where exists (select 1 from members me where me.id = my_member_id() and me.active)
  group by comp_key(c.name)
  order by max(c.date) desc limit 80
$$;
revoke execute on function public.comp_names() from public, anon;
grant execute on function public.comp_names() to authenticated;

create or replace function public.box_comp_stats() returns json
language sql stable security definer set search_path = public as $$
  select case when not exists (select 1 from members me where me.id = my_member_id() and me.active) then null else
  json_build_object(
    'competitions', (select count(distinct (comp_key(c.name), c.date)) from competitions c join members m on m.id = c.member_id),
    'athletes', (select count(distinct c.member_id) from competitions c join members m on m.id = c.member_id),
    'podiums', (select count(*) from competitions c join members m on m.id = c.member_id where c.place between 1 and 3),
    'places', (select coalesce(json_object_agg(place, n), '{}'::json) from (
       select c.place, count(*) n from competitions c join members m on m.id = c.member_id where c.place between 1 and 10 group by c.place) x)
  ) end
$$;

-- Análise da competição (só o atleta e os coaches veem: mesma regra "own" da tabela).
alter table public.competitions add column if not exists format text;        -- Individual, Dupla, Dupla mista, Trio, Time
alter table public.competitions add column if not exists rating smallint check (rating between 1 and 5); -- quanto curtiu
alter table public.competitions add column if not exists hard_moves text[];  -- onde sentiu dificuldade (para treinar)
alter table public.competitions add column if not exists good_moves text[];  -- onde foi bem
update public.competitions set format = case
    when category ~* 'dupla\s*mista|mista' then 'Dupla mista'
    when category ~* 'dupla' then 'Dupla'
    when category ~* 'trio' then 'Trio'
    when category ~* '\m(time|equipe|team)\M' then 'Time'
    when category ~* 'individual' then 'Individual' end
  where format is null and category is not null;

-- Próximo campeonato: competição com data no futuro. Não entra no resumo do box até acontecer.
create or replace function public.box_comp_stats() returns json
language sql stable security definer set search_path = public as $$
  with cs as (select c.* from competitions c join members m on m.id = c.member_id where c.date <= current_date)
  select case when not exists (select 1 from members me where me.id = my_member_id() and me.active) then null else
  json_build_object(
    'competitions', (select count(distinct (comp_key(name), date)) from cs),
    'athletes', (select count(distinct member_id) from cs),
    'podiums', (select count(*) from cs where place between 1 and 3),
    'places', (select coalesce(json_object_agg(place, n), '{}'::json) from (select place, count(*) n from cs where place between 1 and 10 group by place) x)
  ) end
$$;

-- Nova medida "hold" (tempo sustentado: quanto mais, melhor) e novos movimentos de PR.
alter table public.movements drop constraint if exists movements_unit_check;
alter table public.movements add constraint movements_unit_check check (unit in ('kg','tempo','reps','rounds','metros','hold'));
insert into public.movements (name, category, unit) values
  ('Prancha', 'Ginástica', 'hold'),
  ('Flexão (máx. reps)', 'Ginástica', 'reps'),
  ('Sumo Deadlift High Pull (SDHP)', 'Levantamento', 'kg')
on conflict (name) do nothing;

-- Treino: formato (For Time, AMRAP, EMOM, WOD), em dupla/trio e nome dos parceiros no score.
alter table public.wods add column if not exists format text check (format in ('fortime','amrap','emom','wod'));
alter table public.wods add column if not exists team_size smallint not null default 1 check (team_size between 1 and 4);
alter table public.wod_results add column if not exists partners text;  -- nome do parceiro(s) quando é dupla/trio
update public.wods set format = case score_type when 'tempo' then 'fortime' when 'rounds' then 'amrap' end where format is null and score_type in ('tempo','rounds');

-- Conquistas de habilidade (primeiro Toes to Bar, primeiros 5 km...) e Desafios mensais com níveis e validação do coach.

create table if not exists public.achievements (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  skill text not null,                 -- chave do catálogo do app ou "custom:Nome"
  date date not null default current_date,
  notes text,
  coach_ack_at timestamptz,            -- quando o coach parabenizou / marcou como visto
  created_at timestamptz not null default now(),
  unique (member_id, skill)
);
alter table public.achievements enable row level security;
drop policy if exists own on public.achievements;
create policy own on public.achievements for all
  using (member_id = my_member_id() or is_admin()) with check (member_id = my_member_id() or is_admin());
grant select, insert, update, delete on public.achievements to authenticated;

create table if not exists public.challenges (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  emoji text,
  unit text not null default 'reps' check (unit in ('reps','metros','cal','min')),
  goal numeric not null check (goal > 0),
  start_date date not null,
  end_date date not null,
  bronze numeric, silver numeric, gold numeric, diamond numeric,  -- quanto precisa para cada nível
  created_at timestamptz not null default now()
);
alter table public.challenges enable row level security;
drop policy if exists read_all on public.challenges;
create policy read_all on public.challenges for select using (auth.role() = 'authenticated');
drop policy if exists admin_write on public.challenges;
create policy admin_write on public.challenges for all using (is_admin()) with check (is_admin());
grant select, insert, update, delete on public.challenges to authenticated;

create table if not exists public.challenge_entries (
  id uuid primary key default gen_random_uuid(),
  challenge_id uuid not null references public.challenges(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete cascade,
  amount numeric not null check (amount > 0),
  date date not null default current_date,
  note text,
  status text not null default 'pending' check (status in ('pending','ok','rejected')),
  validated_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists challenge_entries_ch on public.challenge_entries(challenge_id, member_id);
alter table public.challenge_entries enable row level security;
drop policy if exists own on public.challenge_entries;
create policy own on public.challenge_entries for all
  using (member_id = my_member_id() or is_admin()) with check (member_id = my_member_id() or is_admin());
grant select, insert, update, delete on public.challenge_entries to authenticated;

-- Só o coach valida: aluno sempre lança como "pendente" e não mexe no que já foi validado.
create or replace function public.guard_challenge_entry() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if is_admin() then
    if new.status <> 'pending' and (tg_op = 'INSERT' or old.status is distinct from new.status) then new.validated_at := now(); end if;
    return new;
  end if;
  if tg_op = 'UPDATE' and old.status <> 'pending' then raise exception 'Este lançamento já foi validado pelo coach'; end if;
  new.status := 'pending'; new.validated_at := null;
  return new;
end $$;
drop trigger if exists guard_challenge_entry on public.challenge_entries;
create trigger guard_challenge_entry before insert or update on public.challenge_entries for each row execute function public.guard_challenge_entry();
create or replace function public.guard_challenge_entry_del() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() and old.status <> 'pending' then raise exception 'Este lançamento já foi validado pelo coach'; end if;
  return old;
end $$;
drop trigger if exists guard_challenge_entry_del on public.challenge_entries;
create trigger guard_challenge_entry_del before delete on public.challenge_entries for each row execute function public.guard_challenge_entry_del();

-- Quadro do desafio para todos: total validado e pendente de cada aluno ativo (sem os lançamentos em si).
create or replace function public.challenge_board() returns table (challenge_id uuid, member_id uuid, name text, ok numeric, pending numeric)
language sql stable security definer set search_path = public as $$
  select e.challenge_id, m.id, m.name,
         coalesce(sum(e.amount) filter (where e.status = 'ok'), 0), coalesce(sum(e.amount) filter (where e.status = 'pending'), 0)
  from challenge_entries e join members m on m.id = e.member_id and m.active
  where exists (select 1 from members me where me.id = my_member_id() and me.active)
  group by e.challenge_id, m.id, m.name
$$;
revoke execute on function public.challenge_board() from public, anon;
grant execute on function public.challenge_board() to authenticated;


-- Vantagem do nível Diamante: durante o desafio, vê o treino assim que o coach posta (não espera as 23h da véspera).
create or replace function public.is_diamond() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from challenges c
    where (now() at time zone 'America/Sao_Paulo')::date between c.start_date and c.end_date
      and (select coalesce(sum(e.amount), 0) from challenge_entries e
           where e.challenge_id = c.id and e.member_id = my_member_id() and e.status = 'ok') >= coalesce(c.diamond, c.goal * 2))
$$;
revoke execute on function public.is_diamond() from public, anon;
grant execute on function public.is_diamond() to authenticated;
drop policy if exists sel on public.wods;
create policy sel on public.wods for select using (is_admin() or (member_ok() and (wod_released(date) or is_diamond())));


-- Desafios do mês: o nível vem de quantos desafios a pessoa completou (bateu a meta, validado pelo coach).
-- Diamante = 90% dos desafios do mês (9 de 10), Ouro 70% (7), Prata 50% (5), Bronze 30% (3).
create or replace function public.is_diamond() returns boolean
language sql stable security definer set search_path = public as $$
  with cs as (
    select c.id, c.goal,
      (select coalesce(sum(e.amount), 0) from challenge_entries e
        where e.challenge_id = c.id and e.member_id = my_member_id() and e.status = 'ok') as ok
    from challenges c
    where (now() at time zone 'America/Sao_Paulo')::date between c.start_date and c.end_date)
  select count(*) > 0 and count(*) filter (where ok >= goal) >= greatest(1, ceil(count(*) * 0.9)) from cs
$$;
revoke execute on function public.is_diamond() from public, anon;
grant execute on function public.is_diamond() to authenticated;

-- (desafios de 11/12/2026 a 09/01/2027 criados direto no banco)


-- Desafio de dia fixo (ex.: correr 2 km na segunda-feira): só vale lançamento feito naquele dia da semana,
-- e completa quem fizer a meta DE UMA VEZ (conta o maior lançamento, não a soma).
alter table public.challenges add column if not exists weekday smallint check (weekday between 0 and 6);

create or replace function public.guard_challenge_entry() returns trigger
language plpgsql security definer set search_path = public as $$
declare c challenges%rowtype;
begin
  select * into c from challenges where id = new.challenge_id;
  if new.date < c.start_date or new.date > c.end_date then raise exception 'A data precisa estar dentro do desafio'; end if;
  if c.weekday is not null and extract(dow from new.date) <> c.weekday then
    raise exception 'Este desafio só vale às %', (array['domingos','segundas','terças','quartas','quintas','sextas','sábados'])[c.weekday + 1];
  end if;
  if is_admin() then
    if new.status <> 'pending' and (tg_op = 'INSERT' or old.status is distinct from new.status) then new.validated_at := now(); end if;
    return new;
  end if;
  if tg_op = 'UPDATE' and old.status <> 'pending' then raise exception 'Este lançamento já foi validado pelo coach'; end if;
  new.status := 'pending'; new.validated_at := null;
  return new;
end $$;

create or replace function public.challenge_board() returns table (challenge_id uuid, member_id uuid, name text, ok numeric, pending numeric)
language sql stable security definer set search_path = public as $$
  select e.challenge_id, m.id, m.name,
         coalesce(case when c.weekday is null then sum(e.amount) filter (where e.status = 'ok') else max(e.amount) filter (where e.status = 'ok') end, 0),
         coalesce(case when c.weekday is null then sum(e.amount) filter (where e.status = 'pending') else max(e.amount) filter (where e.status = 'pending') end, 0)
  from challenge_entries e join challenges c on c.id = e.challenge_id join members m on m.id = e.member_id and m.active
  where exists (select 1 from members me where me.id = my_member_id() and me.active)
  group by e.challenge_id, c.weekday, m.id, m.name
$$;
revoke execute on function public.challenge_board() from public, anon;
grant execute on function public.challenge_board() to authenticated;

create or replace function public.is_diamond() returns boolean
language sql stable security definer set search_path = public as $$
  with cs as (
    select c.id, c.goal,
      (select coalesce(case when c.weekday is null then sum(e.amount) else max(e.amount) end, 0) from challenge_entries e
        where e.challenge_id = c.id and e.member_id = my_member_id() and e.status = 'ok') as ok
    from challenges c
    where (now() at time zone 'America/Sao_Paulo')::date between c.start_date and c.end_date)
  select count(*) > 0 and count(*) filter (where ok >= goal) >= greatest(1, ceil(count(*) * 0.9)) from cs
$$;
revoke execute on function public.is_diamond() from public, anon;
grant execute on function public.is_diamond() to authenticated;


-- Desafios de 11/12/2026: sem remo e bike, só o que o coach consegue ver no box (feito direto no banco):
-- Remo -> Wall balls 150 · Bike -> Kettlebell swings 150 · Corrida 1.200 m -> Corrida 2 km na segunda (de uma vez)


-- Prova do desafio: o aluno pode mandar foto ou vídeo junto com o lançamento.
-- Pasta privada: só o próprio aluno e os coaches veem. O app apaga o arquivo depois que o coach valida (economiza espaço).
alter table public.challenge_entries add column if not exists proof_path text;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('challenge-proofs', 'challenge-proofs', false, 52428800, array['image/jpeg','image/png','image/webp','image/heic','video/mp4','video/quicktime','video/webm'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "provas ver" on storage.objects;
create policy "provas ver" on storage.objects for select to authenticated
  using (bucket_id = 'challenge-proofs' and (public.is_admin() or (storage.foldername(name))[1] = public.my_member_id()::text));
drop policy if exists "provas enviar" on storage.objects;
create policy "provas enviar" on storage.objects for insert to authenticated
  with check (bucket_id = 'challenge-proofs' and (public.is_admin() or (storage.foldername(name))[1] = public.my_member_id()::text));
drop policy if exists "provas apagar" on storage.objects;
create policy "provas apagar" on storage.objects for delete to authenticated
  using (bucket_id = 'challenge-proofs' and (public.is_admin() or (storage.foldername(name))[1] = public.my_member_id()::text));


-- Conquistas que o aluno já viu (para mostrar o aviso de "você ganhou" só uma vez, em qualquer aparelho).
alter table public.members add column if not exists ach_seen text[];
create or replace function public.mark_ach_seen(p_keys text[]) returns void
language sql security definer set search_path = public as $$
  update members set ach_seen = array(select distinct k from unnest(coalesce(ach_seen, '{}') || coalesce(p_keys, '{}')) k)
  where id = my_member_id();
$$;
revoke execute on function public.mark_ach_seen(text[]) from public, anon;
grant execute on function public.mark_ach_seen(text[]) to authenticated;

-- ===== desafios-limpeza.sql =====
-- Lançamentos dos desafios só ficam salvos durante o mês do desafio.
-- Quando o período acaba, o resultado de cada aluno (quantos completou e o nível) vai para challenge_results
-- e os lançamentos daquele mês são apagados. Roda sozinho todo dia de madrugada.
create table if not exists public.challenge_results (
  member_id uuid not null references public.members(id) on delete cascade,
  start_date date not null,
  end_date date not null,
  done int not null,
  total int not null,
  created_at timestamptz not null default now(),
  primary key (member_id, start_date)
);
alter table public.challenge_results enable row level security;
drop policy if exists own on public.challenge_results;
create policy own on public.challenge_results for select using (member_id = my_member_id() or is_admin());
grant select on public.challenge_results to authenticated;

create or replace function public.guard_challenge_entry_del() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if current_setting('mycross.purge', true) = '1' then return old; end if;
  if not is_admin() and old.status <> 'pending' then raise exception 'Este lançamento já foi validado pelo coach'; end if;
  return old;
end $$;

create or replace function public.close_challenge_cycles() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  with cyc as (
    select start_date, max(end_date) as end_date, count(*)::int as total from challenges group by start_date
    having max(end_date) < (now() at time zone 'America/Sao_Paulo')::date),
  per as (
    select c.start_date, e.member_id, c.id, c.goal,
      case when c.weekday is null then sum(e.amount) else max(e.amount) end as ok
    from challenge_entries e join challenges c on c.id = e.challenge_id join cyc on cyc.start_date = c.start_date
    where e.status = 'ok' group by c.start_date, e.member_id, c.id, c.goal, c.weekday)
  insert into challenge_results (member_id, start_date, end_date, done, total)
  select p.member_id, p.start_date, cyc.end_date, count(*) filter (where p.ok >= p.goal), cyc.total
  from per p join cyc on cyc.start_date = p.start_date group by p.member_id, p.start_date, cyc.end_date, cyc.total
  on conflict (member_id, start_date) do update set done = excluded.done, total = excluded.total, end_date = excluded.end_date;

  perform set_config('mycross.purge', '1', true);
  delete from challenge_entries e using challenges c
  where c.id = e.challenge_id and c.start_date in (select start_date from challenges group by start_date
    having max(end_date) < (now() at time zone 'America/Sao_Paulo')::date);
  get diagnostics n = row_count;
  perform set_config('mycross.purge', '', true);
  return n;
end $$;
revoke execute on function public.close_challenge_cycles() from public, anon, authenticated;

-- Todo dia às 3h15 (horário de Brasília).
select cron.unschedule('mycross-desafios-limpeza') where exists (select 1 from cron.job where jobname = 'mycross-desafios-limpeza');
select cron.schedule('mycross-desafios-limpeza', '15 6 * * *', 'select public.close_challenge_cycles()');

-- ===== desafios-aviso-coach.sql =====
-- Avisa o coach no celular (notificação) quando um aluno toca em "Fiz!" num desafio.
CREATE OR REPLACE FUNCTION public.push_outbox()
 RETURNS TABLE(member_id uuid, title text, body text, url text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare
  v_now timestamp := now() at time zone 'America/Sao_Paulo';
  v_today date := v_now::date;
  v_h int := extract(hour from v_now);
begin
  create temp table if not exists _o (member_id uuid, kind text, key text, title text, body text, url text) on commit drop;
  truncate _o;

  -- Coach: resumo da aula ~30 min antes
  insert into _o
  select a.id, 'class', v_today || ' ' || s.time, 'Aula das ' || s.time,
         case count(c.id) when 0 then 'Nenhum check-in até agora' when 1 then '1 pessoa confirmada'
              else count(c.id) || ' pessoas confirmadas' end, './#checkin'
  from class_slots s
  cross join members a
  left join checkins c on c.date = v_today and c.time = s.time
  where a.is_admin and a.active and s.weekday = extract(dow from v_today)
    and (v_today + s.time::time) - v_now > interval '0' and (v_today + s.time::time) - v_now <= interval '30 minutes'
  group by a.id, s.time;

  -- Coach: aluno voltou depois de 5 dias ou mais sem vir
  insert into _o
  select a.id, 'return', c.id::text, m.name || ' voltou! 💪',
         'Fez check-in para ' || case when c.date = v_today then 'hoje' else to_char(c.date, 'DD/MM') end || ' às ' || c.time
           || ', depois de ' || (c.date - p.last) || ' dias sem vir.', './#checkin'
  from checkins c
  join members m on m.id = c.member_id
  cross join lateral (select max(c2.date) as last from checkins c2 where c2.member_id = c.member_id and c2.date < c.date) p
  cross join members a
  where c.created_at > now() - interval '2 hours' and p.last is not null and c.date - p.last >= 5
    and a.is_admin and a.active and a.id <> m.id;

  -- Aluno: check-in bloqueado manualmente pelo coach (uma vez por bloqueio, das 7h às 22h)
  if v_h between 7 and 22 then
    insert into _o
    select m.id, 'blocked', m.blocked_at::text, 'Seu acesso ao check-in está bloqueado',
           'Sua mensalidade está em dia? Já enviou o comprovante? Se não enviou ou tem qualquer problema, toque aqui e fale com a administração.', './#checkin'
    from members m
    where m.active and not m.is_admin and m.checkin_blocked and m.blocked_at is not null and m.blocked_at > now() - interval '1 day';
  end if;

  if v_h between 9 and 21 then
    -- Aluno: mensalidade (amanhã, hoje e todo dia depois de vencida até pagar)
    insert into _o
    select m.id, 'due', v_today::text,
           case when m.paid_until = v_today + 1 then 'Sua mensalidade vence amanhã'
                when m.paid_until = v_today then 'Sua mensalidade vence hoje'
                else 'Sua mensalidade está vencida' end,
           case when m.paid_until >= v_today then 'Faça o pagamento para não perder o acesso ao treino e ao check-in.'
                else 'Sua mensalidade está em dia? Já enviou o comprovante? Se não enviou ou tem qualquer problema, toque aqui e fale com a administração.' end, './'
    from members m
    where m.active and not m.is_admin and m.paid_until is not null and m.paid_until <= v_today + 1;

    -- Aluno: 4 dias sem vir (uma vez por sumiço)
    insert into _o
    select m.id, 'away', l.last::text, 'Faz ' || (v_today - l.last) || ' dias que você não vem',
           'Bora treinar! 💪 Assinado: seu coach', './#checkin'
    from members m
    cross join lateral (select max(c.date) as last from checkins c where c.member_id = m.id) l
    where m.active and not m.is_admin and not m.checkin_blocked
      and l.last is not null and l.last < v_today and v_today - l.last >= 4
      and (m.paid_until is null or m.paid_until >= v_today);
  end if;

  -- Coach: aluno disse que fez um desafio (uma vez por lançamento, das 6h às 22h)
  if v_h between 6 and 22 then
    insert into _o
    select a.id, 'challenge', e.id::text, '🙋 ' || split_part(m.name, ' ', 1) || ' fez um desafio',
           trim_scale(e.amount)::text || ' ' || c.unit || ' de ' || lower(c.title) || '. Toque para confirmar.', './#desafios'
    from challenge_entries e
    join challenges c on c.id = e.challenge_id
    join members m on m.id = e.member_id
    cross join members a
    where e.status = 'pending' and e.created_at > now() - interval '2 hours'
      and a.is_admin and a.active and a.id <> m.id;
  end if;

  return query
  with novos as (
    insert into push_log (member_id, kind, key)
    select distinct o.member_id, o.kind, o.key from _o o
    where exists (select 1 from push_subscriptions s where s.member_id = o.member_id)
    on conflict do nothing
    returning push_log.member_id, push_log.kind, push_log.key
  )
  select o.member_id, o.title, o.body, o.url from _o o join novos n on n.member_id = o.member_id and n.kind = o.kind and n.key = o.key;
end $function$
;

-- ===== avaliacao-fisica.sql =====
-- Avaliação física: peso, % de gordura e massa muscular (aluno ou coach lançam), e pedido para marcar avaliação.
create table if not exists public.body_evals (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  date date not null default current_date,
  weight numeric check (weight is null or weight between 20 and 300),
  fat_pct numeric check (fat_pct is null or fat_pct between 2 and 70),
  muscle_kg numeric check (muscle_kg is null or muscle_kg between 5 and 150),
  note text,
  created_at timestamptz not null default now(),
  check (weight is not null or fat_pct is not null or muscle_kg is not null)
);
create index if not exists body_evals_m on public.body_evals(member_id, date);
alter table public.body_evals enable row level security;
drop policy if exists own on public.body_evals;
create policy own on public.body_evals for all
  using (member_id = my_member_id() or is_admin()) with check (member_id = my_member_id() or is_admin());
grant select, insert, update, delete on public.body_evals to authenticated;

create table if not exists public.eval_requests (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  done_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.eval_requests enable row level security;
drop policy if exists own on public.eval_requests;
create policy own on public.eval_requests for all
  using (member_id = my_member_id() or is_admin()) with check (member_id = my_member_id() or is_admin());
grant select, insert, update, delete on public.eval_requests to authenticated;

-- Aluno só cria pedido aberto e não marca como feito.
create or replace function public.guard_eval_request() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if is_admin() then return new; end if;
  if tg_op = 'INSERT' then
    if exists (select 1 from eval_requests r where r.member_id = new.member_id and r.done_at is null) then raise exception 'Seu pedido já foi enviado. O coach vai te chamar.'; end if;
    new.done_at := null; return new;
  end if;
  raise exception 'Só o coach pode mudar o pedido';
end $$;
drop trigger if exists guard_eval_request on public.eval_requests;
create trigger guard_eval_request before insert or update on public.eval_requests for each row execute function public.guard_eval_request();

-- ===== avaliacao-aviso-coach.sql =====
-- Avisa o coach no celular (notificação) quando um aluno toca em "Fiz!" num desafio ou pede avaliação física.
CREATE OR REPLACE FUNCTION public.push_outbox()
 RETURNS TABLE(member_id uuid, title text, body text, url text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare
  v_now timestamp := now() at time zone 'America/Sao_Paulo';
  v_today date := v_now::date;
  v_h int := extract(hour from v_now);
begin
  create temp table if not exists _o (member_id uuid, kind text, key text, title text, body text, url text) on commit drop;
  truncate _o;

  -- Coach: resumo da aula ~30 min antes
  insert into _o
  select a.id, 'class', v_today || ' ' || s.time, 'Aula das ' || s.time,
         case count(c.id) when 0 then 'Nenhum check-in até agora' when 1 then '1 pessoa confirmada'
              else count(c.id) || ' pessoas confirmadas' end, './#checkin'
  from class_slots s
  cross join members a
  left join checkins c on c.date = v_today and c.time = s.time
  where a.is_admin and a.active and s.weekday = extract(dow from v_today)
    and (v_today + s.time::time) - v_now > interval '0' and (v_today + s.time::time) - v_now <= interval '30 minutes'
  group by a.id, s.time;

  -- Coach: aluno voltou depois de 5 dias ou mais sem vir
  insert into _o
  select a.id, 'return', c.id::text, m.name || ' voltou! 💪',
         'Fez check-in para ' || case when c.date = v_today then 'hoje' else to_char(c.date, 'DD/MM') end || ' às ' || c.time
           || ', depois de ' || (c.date - p.last) || ' dias sem vir.', './#checkin'
  from checkins c
  join members m on m.id = c.member_id
  cross join lateral (select max(c2.date) as last from checkins c2 where c2.member_id = c.member_id and c2.date < c.date) p
  cross join members a
  where c.created_at > now() - interval '2 hours' and p.last is not null and c.date - p.last >= 5
    and a.is_admin and a.active and a.id <> m.id;

  -- Aluno: check-in bloqueado manualmente pelo coach (uma vez por bloqueio, das 7h às 22h)
  if v_h between 7 and 22 then
    insert into _o
    select m.id, 'blocked', m.blocked_at::text, 'Seu acesso ao check-in está bloqueado',
           'Sua mensalidade está em dia? Já enviou o comprovante? Se não enviou ou tem qualquer problema, toque aqui e fale com a administração.', './#checkin'
    from members m
    where m.active and not m.is_admin and m.checkin_blocked and m.blocked_at is not null and m.blocked_at > now() - interval '1 day';
  end if;

  if v_h between 9 and 21 then
    -- Aluno: mensalidade (amanhã, hoje e todo dia depois de vencida até pagar)
    insert into _o
    select m.id, 'due', v_today::text,
           case when m.paid_until = v_today + 1 then 'Sua mensalidade vence amanhã'
                when m.paid_until = v_today then 'Sua mensalidade vence hoje'
                else 'Sua mensalidade está vencida' end,
           case when m.paid_until >= v_today then 'Faça o pagamento para não perder o acesso ao treino e ao check-in.'
                else 'Sua mensalidade está em dia? Já enviou o comprovante? Se não enviou ou tem qualquer problema, toque aqui e fale com a administração.' end, './'
    from members m
    where m.active and not m.is_admin and m.paid_until is not null and m.paid_until <= v_today + 1;

    -- Aluno: 4 dias sem vir (uma vez por sumiço)
    insert into _o
    select m.id, 'away', l.last::text, 'Faz ' || (v_today - l.last) || ' dias que você não vem',
           'Bora treinar! 💪 Assinado: seu coach', './#checkin'
    from members m
    cross join lateral (select max(c.date) as last from checkins c where c.member_id = m.id) l
    where m.active and not m.is_admin and not m.checkin_blocked
      and l.last is not null and l.last < v_today and v_today - l.last >= 4
      and (m.paid_until is null or m.paid_until >= v_today);
  end if;

  -- Coach: aluno disse que fez um desafio (uma vez por lançamento, das 6h às 22h)
  if v_h between 6 and 22 then
    insert into _o
    select a.id, 'challenge', e.id::text, '🙋 ' || split_part(m.name, ' ', 1) || ' fez um desafio',
           trim_scale(e.amount)::text || ' ' || c.unit || ' de ' || lower(c.title) || '. Toque para confirmar.', './#desafios'
    from challenge_entries e
    join challenges c on c.id = e.challenge_id
    join members m on m.id = e.member_id
    cross join members a
    where e.status = 'pending' and e.created_at > now() - interval '2 hours'
      and a.is_admin and a.active and a.id <> m.id;
  end if;

  -- Coach: aluno pediu para marcar avaliação física (uma vez por pedido, das 6h às 22h)
  if v_h between 6 and 22 then
    insert into _o
    select a.id, 'eval', r.id::text, '📏 ' || split_part(m.name, ' ', 1) || ' quer marcar avaliação física',
           'Toque para ver e chamar no WhatsApp.', './#avaliacao'
    from eval_requests r
    join members m on m.id = r.member_id
    cross join members a
    where r.done_at is null and r.created_at > now() - interval '2 hours'
      and a.is_admin and a.active and a.id <> m.id;
  end if;

  return query
  with novos as (
    insert into push_log (member_id, kind, key)
    select distinct o.member_id, o.kind, o.key from _o o
    where exists (select 1 from push_subscriptions s where s.member_id = o.member_id)
    on conflict do nothing
    returning push_log.member_id, push_log.kind, push_log.key
  )
  select o.member_id, o.title, o.body, o.url from _o o join novos n on n.member_id = o.member_id and n.kind = o.kind and n.key = o.key;
end $function$
;

-- ===== avaliacao-altura.sql =====
-- Altura (cm) na avaliação física.
alter table public.body_evals add column if not exists height_cm numeric check (height_cm is null or height_cm between 80 and 230);
alter table public.body_evals drop constraint if exists body_evals_check;
alter table public.body_evals add constraint body_evals_check check (weight is not null or fat_pct is not null or muscle_kg is not null or height_cm is not null);

-- ===== dias-sem-aula.sql =====
-- Dias especiais do check-in: dia sem aula (feriado), aula cancelada e aula extra. Mais o liga/desliga do aviso na véspera.
create table if not exists public.class_exceptions (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  time text check (time is null or time ~ '^\d{2}:\d{2}$'),
  kind text not null check (kind in ('closed', 'extra')),
  note text,
  notify boolean not null default true,
  created_at timestamptz not null default now(),
  check (kind = 'closed' or time is not null)
);
create index if not exists class_exceptions_d on public.class_exceptions(date);
alter table public.class_exceptions enable row level security;
drop policy if exists sel on public.class_exceptions;
drop policy if exists adm on public.class_exceptions;
create policy sel on public.class_exceptions for select using (my_member_id() is not null);
create policy adm on public.class_exceptions for all using (is_admin()) with check (is_admin());
grant select, insert, update, delete on public.class_exceptions to authenticated;

create table if not exists public.app_settings (
  id int primary key default 1 check (id = 1),
  notify_eve boolean not null default false,
  created_at timestamptz not null default now()
);
insert into public.app_settings (id) values (1) on conflict do nothing;
alter table public.app_settings enable row level security;
drop policy if exists sel on public.app_settings;
drop policy if exists adm on public.app_settings;
create policy sel on public.app_settings for select using (my_member_id() is not null);
create policy adm on public.app_settings for update using (is_admin()) with check (is_admin());
grant select, update on public.app_settings to authenticated;

-- Horários de aula de um dia já com os dias especiais (semana normal - canceladas + extras).
create or replace function public.class_times(p_date date) returns table ("time" text, capacity int)
language sql stable security definer set search_path = public as $$
  select s.time, s.capacity from class_slots s
  where s.weekday = extract(dow from p_date)::int
    and not exists (select 1 from class_exceptions x where x.date = p_date and x.kind = 'closed' and (x.time is null or x.time = s.time))
  union
  select x.time, null from class_exceptions x
  where x.date = p_date and x.kind = 'extra'
    and not exists (select 1 from class_exceptions c where c.date = p_date and c.kind = 'closed' and c.time is null)
$$;
revoke execute on function public.class_times(date) from public, anon;
grant execute on function public.class_times(date) to authenticated;

create or replace function public.do_checkin(p_date date, p_time text)
 returns void language plpgsql security definer set search_path to 'public' as $function$
declare v_member uuid := my_member_id(); v_now timestamp := now() at time zone 'America/Sao_Paulo'; v_cap int; v_note text;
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
  select x.note into v_note from class_exceptions x where x.date = p_date and x.kind = 'closed' and (x.time is null or x.time = p_time) limit 1;
  if found then raise exception '%', 'Não tem aula nesse horário' || coalesce(': ' || nullif(v_note, ''), ''); end if;
  select t.capacity into v_cap from class_times(p_date) t where t.time = p_time;
  if not found then raise exception 'Não há aula nesse horário'; end if;
  if exists (select 1 from checkins c where c.member_id = v_member and c.date = p_date and c.time <> p_time) then
    raise exception 'Você já fez check-in neste dia. Cancele para trocar de horário.';
  end if;
  if v_cap is not null and (select count(*) from checkins c where c.date = p_date and c.time = p_time) >= v_cap then
    raise exception 'Aula lotada';
  end if;
  insert into checkins (member_id, date, time) values (v_member, p_date, p_time) on conflict do nothing;
end $function$;

-- ===== dias-sem-aula-aviso.sql =====
-- Notificações: dias sem aula / aula extra (e o resumo de aula do coach respeita os dias especiais).
CREATE OR REPLACE FUNCTION public.push_outbox()
 RETURNS TABLE(member_id uuid, title text, body text, url text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare
  v_now timestamp := now() at time zone 'America/Sao_Paulo';
  v_today date := v_now::date;
  v_h int := extract(hour from v_now);
begin
  create temp table if not exists _o (member_id uuid, kind text, key text, title text, body text, url text) on commit drop;
  truncate _o;

  -- Coach: resumo da aula ~30 min antes
  insert into _o
  select a.id, 'class', v_today || ' ' || s.time, 'Aula das ' || s.time,
         case count(c.id) when 0 then 'Nenhum check-in até agora' when 1 then '1 pessoa confirmada'
              else count(c.id) || ' pessoas confirmadas' end, './#checkin'
  from class_times(v_today) s
  cross join members a
  left join checkins c on c.date = v_today and c.time = s.time
  where a.is_admin and a.active
    and (v_today + s.time::time) - v_now > interval '0' and (v_today + s.time::time) - v_now <= interval '30 minutes'
  group by a.id, s.time;

  -- Coach: aluno voltou depois de 5 dias ou mais sem vir
  insert into _o
  select a.id, 'return', c.id::text, m.name || ' voltou! 💪',
         'Fez check-in para ' || case when c.date = v_today then 'hoje' else to_char(c.date, 'DD/MM') end || ' às ' || c.time
           || ', depois de ' || (c.date - p.last) || ' dias sem vir.', './#checkin'
  from checkins c
  join members m on m.id = c.member_id
  cross join lateral (select max(c2.date) as last from checkins c2 where c2.member_id = c.member_id and c2.date < c.date) p
  cross join members a
  where c.created_at > now() - interval '2 hours' and p.last is not null and c.date - p.last >= 5
    and a.is_admin and a.active and a.id <> m.id;

  -- Aluno: check-in bloqueado manualmente pelo coach (uma vez por bloqueio, das 7h às 22h)
  if v_h between 7 and 22 then
    insert into _o
    select m.id, 'blocked', m.blocked_at::text, 'Seu acesso ao check-in está bloqueado',
           'Sua mensalidade está em dia? Já enviou o comprovante? Se não enviou ou tem qualquer problema, toque aqui e fale com a administração.', './#checkin'
    from members m
    where m.active and not m.is_admin and m.checkin_blocked and m.blocked_at is not null and m.blocked_at > now() - interval '1 day';
  end if;

  if v_h between 9 and 21 then
    -- Aluno: mensalidade (amanhã, hoje e todo dia depois de vencida até pagar)
    insert into _o
    select m.id, 'due', v_today::text,
           case when m.paid_until = v_today + 1 then 'Sua mensalidade vence amanhã'
                when m.paid_until = v_today then 'Sua mensalidade vence hoje'
                else 'Sua mensalidade está vencida' end,
           case when m.paid_until >= v_today then 'Faça o pagamento para não perder o acesso ao treino e ao check-in.'
                else 'Sua mensalidade está em dia? Já enviou o comprovante? Se não enviou ou tem qualquer problema, toque aqui e fale com a administração.' end, './'
    from members m
    where m.active and not m.is_admin and m.paid_until is not null and m.paid_until <= v_today + 1;

    -- Aluno: 4 dias sem vir (uma vez por sumiço)
    insert into _o
    select m.id, 'away', l.last::text, 'Faz ' || (v_today - l.last) || ' dias que você não vem',
           'Bora treinar! 💪 Assinado: seu coach', './#checkin'
    from members m
    cross join lateral (select max(c.date) as last from checkins c where c.member_id = m.id) l
    where m.active and not m.is_admin and not m.checkin_blocked
      and l.last is not null and l.last < v_today and v_today - l.last >= 4
      and (m.paid_until is null or m.paid_until >= v_today);
  end if;

  -- Coach: aluno disse que fez um desafio (uma vez por lançamento, das 6h às 22h)
  if v_h between 6 and 22 then
    insert into _o
    select a.id, 'challenge', e.id::text, '🙋 ' || split_part(m.name, ' ', 1) || ' fez um desafio',
           trim_scale(e.amount)::text || ' ' || c.unit || ' de ' || lower(c.title) || '. Toque para confirmar.', './#desafios'
    from challenge_entries e
    join challenges c on c.id = e.challenge_id
    join members m on m.id = e.member_id
    cross join members a
    where e.status = 'pending' and e.created_at > now() - interval '2 hours'
      and a.is_admin and a.active and a.id <> m.id;
  end if;

  -- Coach: aluno pediu para marcar avaliação física (uma vez por pedido, das 6h às 22h)
  if v_h between 6 and 22 then
    insert into _o
    select a.id, 'eval', r.id::text, '📏 ' || split_part(m.name, ' ', 1) || ' quer marcar avaliação física',
           'Toque para ver e chamar no WhatsApp.', './#avaliacao'
    from eval_requests r
    join members m on m.id = r.member_id
    cross join members a
    where r.done_at is null and r.created_at > now() - interval '2 hours'
      and a.is_admin and a.active and a.id <> m.id;
  end if;

  -- Alunos: dia sem aula, aula cancelada ou aula extra lançada pelo coach (avisa uma vez, das 7h às 22h)
  if v_h between 7 and 22 then
    insert into _o
    select m.id, 'xcp', x.id::text,
           case when x.kind = 'extra' then '🆕 Aula extra ' || case when x.date = v_today then 'hoje' when x.date = v_today + 1 then 'amanhã' else 'dia ' || to_char(x.date, 'DD/MM') end || ' às ' || x.time
                when x.time is not null then '⏰ Aula das ' || x.time || ' cancelada ' || case when x.date = v_today then 'hoje' when x.date = v_today + 1 then 'amanhã' else 'dia ' || to_char(x.date, 'DD/MM') end
                else '😴 ' || case when x.date = v_today then 'Hoje' when x.date = v_today + 1 then 'Amanhã' else 'Dia ' || to_char(x.date, 'DD/MM') end || ' não tem aula' end,
           coalesce(nullif(x.note, ''), case when x.kind = 'extra' then 'Faça seu check-in no app 💪' else 'Programe seu treino 💪' end), './#checkin'
    from class_exceptions x
    cross join members m
    where x.notify and x.date >= v_today and x.created_at > now() - interval '12 hours'
      and m.active and not m.is_admin;
  end if;

  -- Alunos: na véspera, se amanhã não tem aula ou tem poucas aulas (ex.: domingo, sábado só às 9h). Liga/desliga em Horários.
  if v_h between 19 and 21 and coalesce((select notify_eve from app_settings where id = 1), false)
     and not exists (select 1 from class_exceptions x where x.notify and x.date = v_today + 1 and x.created_at > now() - interval '36 hours') then
    insert into _o
    select m.id, 'eve', (v_today + 1)::text,
           case when t.n = 0 then '😴 Amanhã não tem aula' else '📅 Amanhã só tem aula às ' || t.times end,
           coalesce((select nullif(x.note, '') from class_exceptions x where x.date = v_today + 1 and x.kind = 'closed' and x.time is null limit 1),
                    case when t.n = 0 then 'Descanse e volte com tudo 💪' else 'Faça seu check-in no app 💪' end), './#checkin'
    from (select count(*) n, string_agg(time, ' e ' order by time) times from class_times(v_today + 1)) t
    cross join members m
    where t.n <= 2 and t.n < (select count(*) from class_times(v_today))
      and m.active and not m.is_admin;
  end if;

  return query
  with novos as (
    insert into push_log (member_id, kind, key)
    select distinct o.member_id, o.kind, o.key from _o o
    where exists (select 1 from push_subscriptions s where s.member_id = o.member_id)
    on conflict do nothing
    returning push_log.member_id, push_log.kind, push_log.key
  )
  select o.member_id, o.title, o.body, o.url from _o o join novos n on n.member_id = o.member_id and n.kind = o.kind and n.key = o.key;
end $function$

;

-- ===== dias-sem-aula-aviso.sql (meio-dia) =====
-- Notificações: dias sem aula (véspera ao meio-dia) / aula extra (e o resumo de aula do coach respeita os dias especiais).
CREATE OR REPLACE FUNCTION public.push_outbox()
 RETURNS TABLE(member_id uuid, title text, body text, url text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare
  v_now timestamp := now() at time zone 'America/Sao_Paulo';
  v_today date := v_now::date;
  v_h int := extract(hour from v_now);
begin
  create temp table if not exists _o (member_id uuid, kind text, key text, title text, body text, url text) on commit drop;
  truncate _o;

  -- Coach: resumo da aula ~30 min antes
  insert into _o
  select a.id, 'class', v_today || ' ' || s.time, 'Aula das ' || s.time,
         case count(c.id) when 0 then 'Nenhum check-in até agora' when 1 then '1 pessoa confirmada'
              else count(c.id) || ' pessoas confirmadas' end, './#checkin'
  from class_times(v_today) s
  cross join members a
  left join checkins c on c.date = v_today and c.time = s.time
  where a.is_admin and a.active
    and (v_today + s.time::time) - v_now > interval '0' and (v_today + s.time::time) - v_now <= interval '30 minutes'
  group by a.id, s.time;

  -- Coach: aluno voltou depois de 5 dias ou mais sem vir
  insert into _o
  select a.id, 'return', c.id::text, m.name || ' voltou! 💪',
         'Fez check-in para ' || case when c.date = v_today then 'hoje' else to_char(c.date, 'DD/MM') end || ' às ' || c.time
           || ', depois de ' || (c.date - p.last) || ' dias sem vir.', './#checkin'
  from checkins c
  join members m on m.id = c.member_id
  cross join lateral (select max(c2.date) as last from checkins c2 where c2.member_id = c.member_id and c2.date < c.date) p
  cross join members a
  where c.created_at > now() - interval '2 hours' and p.last is not null and c.date - p.last >= 5
    and a.is_admin and a.active and a.id <> m.id;

  -- Aluno: check-in bloqueado manualmente pelo coach (uma vez por bloqueio, das 7h às 22h)
  if v_h between 7 and 22 then
    insert into _o
    select m.id, 'blocked', m.blocked_at::text, 'Seu acesso ao check-in está bloqueado',
           'Sua mensalidade está em dia? Já enviou o comprovante? Se não enviou ou tem qualquer problema, toque aqui e fale com a administração.', './#checkin'
    from members m
    where m.active and not m.is_admin and m.checkin_blocked and m.blocked_at is not null and m.blocked_at > now() - interval '1 day';
  end if;

  if v_h between 9 and 21 then
    -- Aluno: mensalidade (amanhã, hoje e todo dia depois de vencida até pagar)
    insert into _o
    select m.id, 'due', v_today::text,
           case when m.paid_until = v_today + 1 then 'Sua mensalidade vence amanhã'
                when m.paid_until = v_today then 'Sua mensalidade vence hoje'
                else 'Sua mensalidade está vencida' end,
           case when m.paid_until >= v_today then 'Faça o pagamento para não perder o acesso ao treino e ao check-in.'
                else 'Sua mensalidade está em dia? Já enviou o comprovante? Se não enviou ou tem qualquer problema, toque aqui e fale com a administração.' end, './'
    from members m
    where m.active and not m.is_admin and m.paid_until is not null and m.paid_until <= v_today + 1;

    -- Aluno: 4 dias sem vir (uma vez por sumiço)
    insert into _o
    select m.id, 'away', l.last::text, 'Faz ' || (v_today - l.last) || ' dias que você não vem',
           'Bora treinar! 💪 Assinado: seu coach', './#checkin'
    from members m
    cross join lateral (select max(c.date) as last from checkins c where c.member_id = m.id) l
    where m.active and not m.is_admin and not m.checkin_blocked
      and l.last is not null and l.last < v_today and v_today - l.last >= 4
      and (m.paid_until is null or m.paid_until >= v_today);
  end if;

  -- Coach: aluno disse que fez um desafio (uma vez por lançamento, das 6h às 22h)
  if v_h between 6 and 22 then
    insert into _o
    select a.id, 'challenge', e.id::text, '🙋 ' || split_part(m.name, ' ', 1) || ' fez um desafio',
           trim_scale(e.amount)::text || ' ' || c.unit || ' de ' || lower(c.title) || '. Toque para confirmar.', './#desafios'
    from challenge_entries e
    join challenges c on c.id = e.challenge_id
    join members m on m.id = e.member_id
    cross join members a
    where e.status = 'pending' and e.created_at > now() - interval '2 hours'
      and a.is_admin and a.active and a.id <> m.id;
  end if;

  -- Coach: aluno pediu para marcar avaliação física (uma vez por pedido, das 6h às 22h)
  if v_h between 6 and 22 then
    insert into _o
    select a.id, 'eval', r.id::text, '📏 ' || split_part(m.name, ' ', 1) || ' quer marcar avaliação física',
           'Toque para ver e chamar no WhatsApp.', './#avaliacao'
    from eval_requests r
    join members m on m.id = r.member_id
    cross join members a
    where r.done_at is null and r.created_at > now() - interval '2 hours'
      and a.is_admin and a.active and a.id <> m.id;
  end if;

  -- Alunos: dia sem aula, aula cancelada ou aula extra lançada pelo coach (avisa uma vez, das 7h às 22h)
  if v_h between 7 and 22 then
    insert into _o
    select m.id, 'xcp', x.id::text,
           case when x.kind = 'extra' then '🆕 Aula extra ' || case when x.date = v_today then 'hoje' when x.date = v_today + 1 then 'amanhã' else 'dia ' || to_char(x.date, 'DD/MM') end || ' às ' || x.time
                when x.time is not null then '⏰ Aula das ' || x.time || ' cancelada ' || case when x.date = v_today then 'hoje' when x.date = v_today + 1 then 'amanhã' else 'dia ' || to_char(x.date, 'DD/MM') end
                else '😴 ' || case when x.date = v_today then 'Hoje' when x.date = v_today + 1 then 'Amanhã' else 'Dia ' || to_char(x.date, 'DD/MM') end || ' não tem aula' end,
           coalesce(nullif(x.note, ''), case when x.kind = 'extra' then 'Faça seu check-in no app 💪' else 'Programe seu treino 💪' end), './#checkin'
    from class_exceptions x
    cross join members m
    where x.notify and x.date >= v_today and x.created_at > now() - interval '12 hours'
      and m.active and not m.is_admin;
  end if;

  -- Alunos: na véspera (ao meio-dia), se amanhã não tem aula ou tem poucas aulas (ex.: domingo, sábado só às 9h). Liga/desliga em Horários.
  if v_h between 12 and 14 and coalesce((select notify_eve from app_settings where id = 1), false)
     and not exists (select 1 from class_exceptions x where x.notify and x.date = v_today + 1 and x.created_at > now() - interval '36 hours') then
    insert into _o
    select m.id, 'eve', (v_today + 1)::text,
           case when t.n = 0 then '😴 Amanhã não tem aula' else '📅 Amanhã só tem aula às ' || t.times end,
           coalesce((select nullif(x.note, '') from class_exceptions x where x.date = v_today + 1 and x.kind = 'closed' and x.time is null limit 1),
                    case when t.n = 0 then 'Descanse e volte com tudo 💪' else 'Faça seu check-in no app 💪' end), './#checkin'
    from (select count(*) n, string_agg(time, ' e ' order by time) times from class_times(v_today + 1)) t
    cross join members m
    where t.n <= 2 and t.n < (select count(*) from class_times(v_today))
      and m.active and not m.is_admin;
  end if;

  return query
  with novos as (
    insert into push_log (member_id, kind, key)
    select distinct o.member_id, o.kind, o.key from _o o
    where exists (select 1 from push_subscriptions s where s.member_id = o.member_id)
    on conflict do nothing
    returning push_log.member_id, push_log.kind, push_log.key
  )
  select o.member_id, o.title, o.body, o.url from _o o join novos n on n.member_id = o.member_id and n.kind = o.kind and n.key = o.key;
end $function$

;

-- ===== aviso-meio-dia.sql =====
-- Aviso de "amanhã não tem aula" ligado e enviado ao meio-dia; WhatsApp do coach = dono do box primeiro.
update public.app_settings set notify_eve = true where id = 1;
create or replace function public.coach_contact() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('name', name, 'phone', phone) from members
  where is_admin and active and coalesce(phone, '') <> '' order by is_owner desc, created_at limit 1
$$;

-- ===== conquista-notificacoes.sql =====
-- Quem está com as notificações ligadas (para a conquista "Notificações ligadas"). Aluno vê só a si; coach vê todos. Não expõe as chaves.
create or replace function public.push_on() returns table (member_id uuid, since timestamptz)
language sql stable security definer set search_path = public as $$
  select s.member_id, min(s.created_at) from push_subscriptions s
  where is_admin() or s.member_id = my_member_id()
  group by s.member_id
$$;
revoke execute on function public.push_on() from public, anon;
grant execute on function public.push_on() to authenticated;

-- ===== mensalidade-valor.sql =====
-- Valor da mensalidade (o coach muda no app) e aviso de vencimento com o valor.
alter table public.app_settings add column if not exists fee numeric default 150 check (fee is null or fee > 0);
update public.app_settings set fee = 150 where id = 1 and fee is null;
CREATE OR REPLACE FUNCTION public.push_outbox()
 RETURNS TABLE(member_id uuid, title text, body text, url text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare
  v_now timestamp := now() at time zone 'America/Sao_Paulo';
  v_today date := v_now::date;
  v_h int := extract(hour from v_now);
begin
  create temp table if not exists _o (member_id uuid, kind text, key text, title text, body text, url text) on commit drop;
  truncate _o;

  -- Coach: resumo da aula ~30 min antes
  insert into _o
  select a.id, 'class', v_today || ' ' || s.time, 'Aula das ' || s.time,
         case count(c.id) when 0 then 'Nenhum check-in até agora' when 1 then '1 pessoa confirmada'
              else count(c.id) || ' pessoas confirmadas' end, './#checkin'
  from class_times(v_today) s
  cross join members a
  left join checkins c on c.date = v_today and c.time = s.time
  where a.is_admin and a.active
    and (v_today + s.time::time) - v_now > interval '0' and (v_today + s.time::time) - v_now <= interval '30 minutes'
  group by a.id, s.time;

  -- Coach: aluno voltou depois de 5 dias ou mais sem vir
  insert into _o
  select a.id, 'return', c.id::text, m.name || ' voltou! 💪',
         'Fez check-in para ' || case when c.date = v_today then 'hoje' else to_char(c.date, 'DD/MM') end || ' às ' || c.time
           || ', depois de ' || (c.date - p.last) || ' dias sem vir.', './#checkin'
  from checkins c
  join members m on m.id = c.member_id
  cross join lateral (select max(c2.date) as last from checkins c2 where c2.member_id = c.member_id and c2.date < c.date) p
  cross join members a
  where c.created_at > now() - interval '2 hours' and p.last is not null and c.date - p.last >= 5
    and a.is_admin and a.active and a.id <> m.id;

  -- Aluno: check-in bloqueado manualmente pelo coach (uma vez por bloqueio, das 7h às 22h)
  if v_h between 7 and 22 then
    insert into _o
    select m.id, 'blocked', m.blocked_at::text, 'Seu acesso ao check-in está bloqueado',
           'Sua mensalidade está em dia? Já enviou o comprovante? Se não enviou ou tem qualquer problema, toque aqui e fale com a administração.', './#checkin'
    from members m
    where m.active and not m.is_admin and m.checkin_blocked and m.blocked_at is not null and m.blocked_at > now() - interval '1 day';
  end if;

  if v_h between 9 and 21 then
    -- Aluno: mensalidade (amanhã, hoje e todo dia depois de vencida até pagar)
    insert into _o
    select m.id, 'due', v_today::text,
           case when m.paid_until = v_today + 1 then 'Sua mensalidade vence amanhã'
                when m.paid_until = v_today then 'Sua mensalidade vence hoje'
                else 'Sua mensalidade está vencida' end,
           coalesce((select 'Valor: R$ ' || replace(trim_scale(fee)::text, '.', ',') || '. ' from app_settings where id = 1 and fee is not null), '') ||
           case when m.paid_until >= v_today then 'Faça o pagamento para não perder o acesso ao treino e ao check-in.'
                else 'Sua mensalidade está em dia? Já enviou o comprovante? Se não enviou ou tem qualquer problema, toque aqui e fale com a administração.' end, './'
    from members m
    where m.active and not m.is_admin and m.paid_until is not null and m.paid_until <= v_today + 1;

    -- Aluno: 4 dias sem vir (uma vez por sumiço)
    insert into _o
    select m.id, 'away', l.last::text, 'Faz ' || (v_today - l.last) || ' dias que você não vem',
           'Bora treinar! 💪 Assinado: seu coach', './#checkin'
    from members m
    cross join lateral (select max(c.date) as last from checkins c where c.member_id = m.id) l
    where m.active and not m.is_admin and not m.checkin_blocked
      and l.last is not null and l.last < v_today and v_today - l.last >= 4
      and (m.paid_until is null or m.paid_until >= v_today);
  end if;

  -- Coach: aluno disse que fez um desafio (uma vez por lançamento, das 6h às 22h)
  if v_h between 6 and 22 then
    insert into _o
    select a.id, 'challenge', e.id::text, '🙋 ' || split_part(m.name, ' ', 1) || ' fez um desafio',
           trim_scale(e.amount)::text || ' ' || c.unit || ' de ' || lower(c.title) || '. Toque para confirmar.', './#desafios'
    from challenge_entries e
    join challenges c on c.id = e.challenge_id
    join members m on m.id = e.member_id
    cross join members a
    where e.status = 'pending' and e.created_at > now() - interval '2 hours'
      and a.is_admin and a.active and a.id <> m.id;
  end if;

  -- Coach: aluno pediu para marcar avaliação física (uma vez por pedido, das 6h às 22h)
  if v_h between 6 and 22 then
    insert into _o
    select a.id, 'eval', r.id::text, '📏 ' || split_part(m.name, ' ', 1) || ' quer marcar avaliação física',
           'Toque para ver e chamar no WhatsApp.', './#avaliacao'
    from eval_requests r
    join members m on m.id = r.member_id
    cross join members a
    where r.done_at is null and r.created_at > now() - interval '2 hours'
      and a.is_admin and a.active and a.id <> m.id;
  end if;

  -- Alunos: dia sem aula, aula cancelada ou aula extra lançada pelo coach (avisa uma vez, das 7h às 22h)
  if v_h between 7 and 22 then
    insert into _o
    select m.id, 'xcp', x.id::text,
           case when x.kind = 'extra' then '🆕 Aula extra ' || case when x.date = v_today then 'hoje' when x.date = v_today + 1 then 'amanhã' else 'dia ' || to_char(x.date, 'DD/MM') end || ' às ' || x.time
                when x.time is not null then '⏰ Aula das ' || x.time || ' cancelada ' || case when x.date = v_today then 'hoje' when x.date = v_today + 1 then 'amanhã' else 'dia ' || to_char(x.date, 'DD/MM') end
                else '😴 ' || case when x.date = v_today then 'Hoje' when x.date = v_today + 1 then 'Amanhã' else 'Dia ' || to_char(x.date, 'DD/MM') end || ' não tem aula' end,
           coalesce(nullif(x.note, ''), case when x.kind = 'extra' then 'Faça seu check-in no app 💪' else 'Programe seu treino 💪' end), './#checkin'
    from class_exceptions x
    cross join members m
    where x.notify and x.date >= v_today and x.created_at > now() - interval '12 hours'
      and m.active and not m.is_admin;
  end if;

  -- Alunos: na véspera (ao meio-dia), se amanhã não tem aula ou tem poucas aulas (ex.: domingo, sábado só às 9h). Liga/desliga em Horários.
  if v_h between 12 and 14 and coalesce((select notify_eve from app_settings where id = 1), false)
     and not exists (select 1 from class_exceptions x where x.notify and x.date = v_today + 1 and x.created_at > now() - interval '36 hours') then
    insert into _o
    select m.id, 'eve', (v_today + 1)::text,
           case when t.n = 0 then '😴 Amanhã não tem aula' else '📅 Amanhã só tem aula às ' || t.times end,
           coalesce((select nullif(x.note, '') from class_exceptions x where x.date = v_today + 1 and x.kind = 'closed' and x.time is null limit 1),
                    case when t.n = 0 then 'Descanse e volte com tudo 💪' else 'Faça seu check-in no app 💪' end), './#checkin'
    from (select count(*) n, string_agg(time, ' e ' order by time) times from class_times(v_today + 1)) t
    cross join members m
    where t.n <= 2 and t.n < (select count(*) from class_times(v_today))
      and m.active and not m.is_admin;
  end if;

  return query
  with novos as (
    insert into push_log (member_id, kind, key)
    select distinct o.member_id, o.kind, o.key from _o o
    where exists (select 1 from push_subscriptions s where s.member_id = o.member_id)
    on conflict do nothing
    returning push_log.member_id, push_log.kind, push_log.key
  )
  select o.member_id, o.title, o.body, o.url from _o o join novos n on n.member_id = o.member_id and n.kind = o.kind and n.key = o.key;
end $function$

;

-- ===== movimentos-cardio.sql =====
-- Movimentos de cardio para as conquistas de tempo/pace.
insert into public.movements (name, category, unit)
select v.name, 'Cardio', v.unit from (values ('Corrida 200 m', 'tempo'), ('Corrida 2 km', 'tempo'), ('Remo 30 min', 'metros'), ('Corrida 30 min', 'metros')) v(name, unit)
where not exists (select 1 from public.movements m where lower(m.name) = lower(v.name));
-- Desafio relâmpago: feito uma vez (ex.: 200 m em menos de 1 min), o coach confirma e o aluno ganha a conquista ligada.
alter table public.challenges drop constraint if exists challenges_unit_check;
alter table public.challenges add constraint challenges_unit_check check (unit in ('reps', 'metros', 'cal', 'min', 'vez'));
alter table public.challenges add column if not exists skill text;
-- O MyCross não tem bike nem esqui: tira esses movimentos da lista.
delete from movements m
 where m.name in ('Ski 1000 m', 'Bike 50 cal')
   and not exists (select 1 from pr_results r where r.movement_id = m.id);
-- Coach cria uma senha provisória para o aluno que esqueceu a senha.
-- O aluno continua com a mesma conta e o mesmo e-mail (não precisa fazer cadastro de novo).
create or replace function public.set_member_password(p_member uuid, p_password text)
returns text language plpgsql security definer set search_path = public, extensions, auth as $$
declare uid uuid; mail text;
begin
  if not is_admin() then raise exception 'Somente o administrador'; end if;
  if length(coalesce(p_password, '')) < 6 then raise exception 'A senha precisa ter pelo menos 6 caracteres'; end if;
  select user_id into uid from members where id = p_member and not is_admin;
  if uid is null then raise exception 'Esse aluno ainda não criou a conta no app'; end if;
  update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')), updated_at = now()
   where id = uid returning email into mail;
  if mail is null then raise exception 'Conta do aluno não encontrada'; end if;
  return mail;
end $$;
revoke all on function public.set_member_password(uuid, text) from public, anon;
grant execute on function public.set_member_password(uuid, text) to authenticated;
-- Ranking de conquistas visível para todos (só nome + quantidade, sem detalhes).
alter table members add column if not exists ach_count int not null default 0;

-- O aluno grava a própria contagem; o coach grava a de todos (o app calcula as automáticas).
create or replace function public.set_ach_counts(p jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare r record; me uuid := (select id from members where user_id = auth.uid());
begin
  for r in select key::uuid id, value::int n from jsonb_each_text(p) loop
    if is_admin() or r.id = me then
      update members set ach_count = greatest(0, least(r.n, 1000)) where id = r.id and ach_count is distinct from greatest(0, least(r.n, 1000));
    end if;
  end loop;
end $$;
revoke all on function public.set_ach_counts(jsonb) from public, anon;
grant execute on function public.set_ach_counts(jsonb) to authenticated;

create or replace function public.ach_ranking()
returns table (member_id uuid, name text, n int) language sql stable security definer set search_path = public as $$
  select id, name, ach_count from members
   where active and not is_admin and ach_count > 0 and auth.uid() is not null
   order by ach_count desc, name;
$$;
revoke all on function public.ach_ranking() from public, anon;
grant execute on function public.ach_ranking() to authenticated;
-- Ranking de conquistas: só o top 10 (geral, masculino ou feminino) + a posição de quem está olhando.
-- Os outros alunos nem chegam no celular.
drop function if exists public.ach_ranking();
create or replace function public.ach_ranking(p_sex text default null)
returns table (member_id uuid, name text, n int, pos int) language sql stable security definer set search_path = public as $$
  with me as (select id from members where user_id = auth.uid()),
  r as (select id, name, ach_count, rank() over (order by ach_count desc)::int pos, row_number() over (order by ach_count desc, name) rn
          from members
         where active and not is_admin and ach_count > 0 and (p_sex is null or sex = p_sex))
  select id, name, ach_count, pos from r
   where auth.uid() is not null and (rn <= 10 or id = (select id from me))
   order by rn;
$$;
revoke all on function public.ach_ranking(text) from public, anon;
grant execute on function public.ach_ranking(text) to authenticated;
notify pgrst, 'reload schema';
-- Coaches também entram no ranking de conquistas.
create or replace function public.ach_ranking(p_sex text default null)
returns table (member_id uuid, name text, n int, pos int) language sql stable security definer set search_path = public as $$
  with me as (select id from members where user_id = auth.uid()),
  r as (select id, name, ach_count, rank() over (order by ach_count desc)::int pos, row_number() over (order by ach_count desc, name) rn
          from members
         where active and ach_count > 0 and (p_sex is null or sex = p_sex))
  select id, name, ach_count, pos from r
   where auth.uid() is not null and (rn <= 10 or id = (select id from me))
   order by rn;
$$;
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
-- 1) Curtidas no treino: o aluno curte/descurte; todos veem quantos; o coach vê quem.
create table if not exists wod_likes (
  id uuid primary key default gen_random_uuid(),
  wod_id uuid not null references wods(id) on delete cascade,
  member_id uuid not null references members(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (wod_id, member_id)
);
alter table wod_likes enable row level security;
drop policy if exists read_all on wod_likes;
create policy read_all on wod_likes for select using (auth.role() = 'authenticated');
drop policy if exists own_insert on wod_likes;
create policy own_insert on wod_likes for insert with check (member_id = my_member_id());
drop policy if exists own_delete on wod_likes;
create policy own_delete on wod_likes for delete using (member_id = my_member_id() or is_admin());
grant select, insert, delete on wod_likes to authenticated;

-- 2) Check-in desfeito: guarda quem marcou e depois cancelou (só o coach vê).
create table if not exists checkin_cancels (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references members(id) on delete cascade,
  date date not null,
  time text,
  checked_at timestamptz,
  by_coach boolean not null default false,
  created_at timestamptz not null default now()
);
alter table checkin_cancels enable row level security;
drop policy if exists admin_read on checkin_cancels;
create policy admin_read on checkin_cancels for select using (is_admin());
drop policy if exists admin_delete on checkin_cancels;
create policy admin_delete on checkin_cancels for delete using (is_admin());
grant select, delete on checkin_cancels to authenticated;

create or replace function public.log_checkin_cancel() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into checkin_cancels(member_id, date, time, checked_at, by_coach)
  values (old.member_id, old.date, old.time, old.created_at, coalesce(is_admin(), false) and old.member_id is distinct from my_member_id());
  return old;
end $$;
drop trigger if exists checkin_cancel_log on checkins;
create trigger checkin_cancel_log after delete on checkins for each row execute function public.log_checkin_cancel();
notify pgrst, 'reload schema';
-- Só 1 check-in por dia, e o aluno não pode desfazer depois que a aula começou
-- (fecha a brecha: treinar às 18h, desfazer e marcar às 20h).
create unique index if not exists checkins_one_per_day on checkins (member_id, date);

create or replace function public.guard_checkin_cancel() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(is_admin(), false)
     and old.date + old.time::time - interval '10 minutes' <= now() at time zone 'America/Sao_Paulo' then
    raise exception 'Essa aula já começou. Não dá para desfazer o check-in.';
  end if;
  return old;
end $$;
drop trigger if exists checkin_cancel_guard on checkins;
create trigger checkin_cancel_guard before delete on checkins for each row execute function public.guard_checkin_cancel();
CREATE OR REPLACE FUNCTION public.do_checkin(p_date date, p_time text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_member uuid := my_member_id(); v_now timestamp := now() at time zone 'America/Sao_Paulo'; v_cap int; v_note text;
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
  select x.note into v_note from class_exceptions x where x.date = p_date and x.kind = 'closed' and (x.time is null or x.time = p_time) limit 1;
  if found then raise exception '%', 'Não tem aula nesse horário' || coalesce(': ' || nullif(v_note, ''), ''); end if;
  select t.capacity into v_cap from class_times(p_date) t where t.time = p_time;
  if not found then raise exception 'Não há aula nesse horário'; end if;
  if exists (select 1 from checkins c where c.member_id = v_member and c.date = p_date and c.time <> p_time) then
    raise exception 'Só pode 1 check-in por dia: você já marcou a aula das %. Para trocar, cancele antes da aula começar.', (select c.time from checkins c where c.member_id = v_member and c.date = p_date limit 1);
  end if;
  if v_cap is not null and (select count(*) from checkins c where c.date = p_date and c.time = p_time) >= v_cap then
    raise exception 'Aula lotada';
  end if;
  insert into checkins (member_id, date, time) values (v_member, p_date, p_time) on conflict do nothing;
end $function$;
-- Check-in e cancelamento fecham 10 minutos antes da aula.
CREATE OR REPLACE FUNCTION public.do_checkin(p_date date, p_time text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_member uuid := my_member_id(); v_now timestamp := now() at time zone 'America/Sao_Paulo'; v_cap int; v_note text;
begin
  if v_member is null then raise exception 'Faça login primeiro'; end if;
  if exists (select 1 from members where id = v_member and checkin_blocked) then
    raise exception 'Seu check-in está bloqueado. Entre em contato com o administrador.';
  end if;
  if not member_ok() then
    raise exception 'Sua mensalidade está vencida. Entre em contato com a administração.';
  end if;
  if p_date <> v_now::date then raise exception 'O check-in só pode ser feito no dia da aula'; end if;
  if p_date + p_time::time - interval '10 minutes' <= v_now then raise exception 'O check-in fecha 10 minutos antes da aula (até %).', to_char(p_time::time - interval '10 minutes', 'HH24:MI'); end if;
  select x.note into v_note from class_exceptions x where x.date = p_date and x.kind = 'closed' and (x.time is null or x.time = p_time) limit 1;
  if found then raise exception '%', 'Não tem aula nesse horário' || coalesce(': ' || nullif(v_note, ''), ''); end if;
  select t.capacity into v_cap from class_times(p_date) t where t.time = p_time;
  if not found then raise exception 'Não há aula nesse horário'; end if;
  if exists (select 1 from checkins c where c.member_id = v_member and c.date = p_date and c.time <> p_time) then
    raise exception 'Só pode 1 check-in por dia: você já marcou a aula das %. Para trocar, cancele antes da aula começar.', (select c.time from checkins c where c.member_id = v_member and c.date = p_date limit 1);
  end if;
  if v_cap is not null and (select count(*) from checkins c where c.date = p_date and c.time = p_time) >= v_cap then
    raise exception 'Aula lotada';
  end if;
  insert into checkins (member_id, date, time) values (v_member, p_date, p_time) on conflict do nothing;
end $function$;
create or replace function public.guard_checkin_cancel() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(is_admin(), false)
     and old.date + old.time::time - interval '10 minutes' <= now() at time zone 'America/Sao_Paulo' then
    raise exception 'O check-in fecha 10 minutos antes da aula. Não dá mais para desfazer: avise o coach.';
  end if;
  return old;
end $$;

-- complexos.sql
-- Complexos de LPO (carga) e complexos de ginástica (máx. rounds unbroken) como movimentos de PR.
insert into movements (name, category, unit)
select v.name, v.category, v.unit from (values
  ('Deadlift + Front Squat + Clean and Jerk', 'Complexos de LPO', 'kg'),
  ('Deadlift + Clean + Jerk', 'Complexos de LPO', 'kg'),
  ('Hang Power Clean + Power Clean', 'Complexos de LPO', 'kg'),
  ('Power Clean + Front Squat + Push Jerk', 'Complexos de LPO', 'kg'),
  ('Clean + Front Squat + Split Jerk', 'Complexos de LPO', 'kg'),
  ('Clean Pull + Hang Clean + Clean', 'Complexos de LPO', 'kg'),
  ('Hang Power Snatch + Power Snatch', 'Complexos de LPO', 'kg'),
  ('Power Snatch + Overhead Squat', 'Complexos de LPO', 'kg'),
  ('Snatch Balance + Overhead Squat', 'Complexos de LPO', 'kg'),
  ('Hang Snatch + Squat Snatch', 'Complexos de LPO', 'kg'),
  ('Snatch Pull + Hang Snatch + Snatch', 'Complexos de LPO', 'kg'),
  ('Bear Complex', 'Complexos de LPO', 'kg'),
  ('2 Toes to Bar + 1 Pull-up (máx. rounds unbroken)', 'Complexos de ginástica', 'rounds'),
  ('2 Pull-ups + 1 Bar Muscle-up (máx. rounds unbroken)', 'Complexos de ginástica', 'rounds'),
  ('1 Toes to Bar + 1 Chest to Bar (máx. rounds unbroken)', 'Complexos de ginástica', 'rounds'),
  ('3 Pull-ups + 3 Toes to Bar (máx. rounds unbroken)', 'Complexos de ginástica', 'rounds'),
  ('1 Ring Muscle-up + 1 Ring Dip (máx. rounds unbroken)', 'Complexos de ginástica', 'rounds')
) as v(name, category, unit)
where not exists (select 1 from movements m where lower(m.name) = lower(v.name));

-- pr-excluir-dia-mantem-resultados.sql
-- Excluir um dia de PR NÃO apaga o que os alunos lançaram:
-- antes de apagar, cada resultado vira um PR "lançado à parte", com o mesmo movimento e a mesma data.
create or replace function public.keep_results_on_event_delete() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update pr_results set movement_id = old.movement_id, date = old.date, event_id = null where event_id = old.id;
  return old;
end $$;
drop trigger if exists keep_results_on_event_delete on pr_events;
create trigger keep_results_on_event_delete before delete on pr_events
  for each row execute function public.keep_results_on_event_delete();

-- desafio-peso.sql
-- Peso do desafio (ex.: wall ball 9/6 kg, kettlebell 24/16 kg). Opcional.
alter table challenges add column if not exists load_m numeric;
alter table challenges add column if not exists load_f numeric;

-- desafio-num-dia-so.sql
-- Desafio vale feito num dia só: conta o melhor DIA de cada aluno (soma do dia), não a soma do mês.
create or replace function public.challenge_board()
returns table(challenge_id uuid, member_id uuid, name text, ok numeric, pending numeric)
language sql stable security definer set search_path to 'public' as $$
  with d as (
    select e.challenge_id, e.member_id, e.date,
           sum(e.amount) filter (where e.status = 'ok') ok, sum(e.amount) filter (where e.status = 'pending') pend
    from challenge_entries e group by 1, 2, 3)
  select d.challenge_id, m.id, m.name, coalesce(max(d.ok), 0), coalesce(max(d.pend), 0)
  from d join members m on m.id = d.member_id and m.active
  where exists (select 1 from members me where me.id = my_member_id() and me.active)
  group by d.challenge_id, m.id, m.name
$$;

CREATE OR REPLACE FUNCTION public.close_challenge_cycles()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare n int;
begin
  with cyc as (
    select start_date, max(end_date) as end_date, count(*)::int as total from challenges group by start_date
    having max(end_date) < (now() at time zone 'America/Sao_Paulo')::date),
  dia as (
    select c.start_date, e.member_id, c.id, c.goal, e.date, sum(e.amount) as amt
    from challenge_entries e join challenges c on c.id = e.challenge_id join cyc on cyc.start_date = c.start_date
    where e.status = 'ok' group by c.start_date, e.member_id, c.id, c.goal, e.date),
  per as (select start_date, member_id, id, goal, max(amt) as ok from dia group by start_date, member_id, id, goal)
  insert into challenge_results (member_id, start_date, end_date, done, total)
  select p.member_id, p.start_date, cyc.end_date, count(*) filter (where p.ok >= p.goal), cyc.total
  from per p join cyc on cyc.start_date = p.start_date group by p.member_id, p.start_date, cyc.end_date, cyc.total
  on conflict (member_id, start_date) do update set done = excluded.done, total = excluded.total, end_date = excluded.end_date;

  perform set_config('mycross.purge', '1', true);
  delete from challenge_entries e using challenges c
  where c.id = e.challenge_id and c.start_date in (select start_date from challenges group by start_date
    having max(end_date) < (now() at time zone 'America/Sao_Paulo')::date);
  get diagnostics n = row_count;
  perform set_config('mycross.purge', '', true);
  return n;
end $function$;

CREATE OR REPLACE FUNCTION public.is_diamond()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with cs as (
    select c.id, c.goal,
      (select coalesce(max(d.amt), 0) from (select sum(e.amount) as amt from challenge_entries e
        where e.challenge_id = c.id and e.member_id = my_member_id() and e.status = 'ok' group by e.date) d) as ok
    from challenges c
    where (now() at time zone 'America/Sao_Paulo')::date between c.start_date and c.end_date)
  select count(*) > 0 and count(*) filter (where ok >= goal) >= greatest(1, ceil(count(*) * 0.9)) from cs
$function$;

-- Renomeia categorias "Complexos de ..." para "Complex de ..."
update movements set category = 'Complex de LPO' where category = 'Complexos de LPO';
update movements set category = 'Complex de ginástica' where category = 'Complexos de ginástica';

-- Butterfly: PR de máx. reps unbroken e complex de ginástica com butterfly.
insert into movements (name, category, unit)
select v.name, v.category, v.unit from (values
  ('Butterfly Pull-up (máx. reps unbroken)', 'Ginástica', 'reps'),
  ('3 Butterfly + 3 Toes to Bar (máx. rounds unbroken)', 'Complex de ginástica', 'rounds'),
  ('2 Toes to Bar + 2 Butterfly (máx. rounds unbroken)', 'Complex de ginástica', 'rounds'),
  ('3 Butterfly + 1 Bar Muscle-up (máx. rounds unbroken)', 'Complex de ginástica', 'rounds')
) as v(name, category, unit)
where not exists (select 1 from movements m where lower(m.name) = lower(v.name));

-- Treino sem score: o aluno só marca que fez (score_type 'feito').
alter table public.wods drop constraint if exists wods_score_type_check;
alter table public.wods add constraint wods_score_type_check check (score_type in ('tempo','rounds','reps','kg','feito'));

-- Vencimento no sábado, domingo, feriado nacional ou dia sem aula (box fechado):
-- o acesso continua liberado até o próximo dia útil (inclusive).
create or replace function public.easter_date(y int) returns date
language plpgsql immutable as $$
declare a int; b int; c int; d int; e int; f int; g int; h int; i int; k int; l int; m int; mo int; dy int;
begin
  a := y % 19; b := y / 100; c := y % 100; d := b / 4; e := b % 4; f := (b + 8) / 25; g := (b - f + 1) / 3;
  h := (19 * a + b - d - g + 15) % 30; i := c / 4; k := c % 4; l := (32 + 2 * e + 2 * i - h - k) % 7;
  m := (a + 11 * h + 22 * l) / 451; mo := (h + l - 7 * m + 114) / 31; dy := ((h + l - 7 * m + 114) % 31) + 1;
  return make_date(y, mo, dy);
end $$;

create or replace function public.is_off_day(d date) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare e date := public.easter_date(extract(year from d)::int);
begin
  if extract(isodow from d) in (6, 7) then return true; end if;
  if to_char(d, 'MM-DD') in ('01-01','04-21','05-01','09-07','10-12','11-02','11-15','11-20','12-25') then return true; end if;
  if d in (e - 48, e - 47, e - 2, e + 60) then return true; end if; -- carnaval, sexta-feira santa, corpus christi
  return exists (select 1 from class_exceptions x where x.date = d and x.kind = 'closed' and x.time is null);
end $$;

create or replace function public.pay_grace_until(d date) returns date
language plpgsql stable security definer set search_path = public as $$
declare g date := d; n int := 0;
begin
  if d is null then return null; end if;
  while public.is_off_day(g) and n < 15 loop g := g + 1; n := n + 1; end loop;
  return g;
end $$;

create or replace function public.member_ok() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where user_id = auth.uid() and active
    and (is_admin or paid_until is null or public.pay_grace_until(paid_until) >= (now() at time zone 'America/Sao_Paulo')::date))
$$;

-- Aluno só lança/edita score até 24 h depois do treino (horário do check-in; sem check-in, conta do fim do dia do treino).
-- Coach/admin lança a qualquer momento.
create or replace function public.score_deadline(p_wod uuid, p_member uuid) returns timestamptz
language sql stable security definer set search_path = public as $$
  select ((w.date + coalesce((select min(c.time) from checkins c where c.member_id = p_member and c.date = w.date and c.time ~ '^\d{1,2}:\d{2}$'), '23:59')::time)
          at time zone 'America/Sao_Paulo') + interval '24 hours'
  from wods w where w.id = p_wod
$$;

create or replace function public.wod_result_deadline() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() then return new; end if;
  if now() > public.score_deadline(new.wod_id, new.member_id) then
    raise exception 'O prazo para lançar o score deste treino terminou (até 24 horas depois do treino).';
  end if;
  return new;
end $$;

drop trigger if exists wod_result_deadline on public.wod_results;
create trigger wod_result_deadline before insert or update on public.wod_results
  for each row execute function public.wod_result_deadline();

-- Prazo do score: até as 23h (horário de Brasília) do dia seguinte ao treino. Coach/admin sem limite.
create or replace function public.score_deadline(p_wod uuid, p_member uuid) returns timestamptz
language sql stable security definer set search_path = public as $$
  select ((w.date + 1 + time '23:00') at time zone 'America/Sao_Paulo') from wods w where w.id = p_wod
$$;
create or replace function public.wod_result_deadline() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() then return new; end if;
  if now() > public.score_deadline(new.wod_id, new.member_id) then
    raise exception 'Só dá para lançar o score até as 23h do dia seguinte ao treino.';
  end if;
  return new;
end $$;

-- Check-in fecha 9 minutos antes da aula (para o aluno continua divulgado 10 minutos: 1 min de tolerância).
CREATE OR REPLACE FUNCTION public.do_checkin(p_date date, p_time text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_member uuid := my_member_id(); v_now timestamp := now() at time zone 'America/Sao_Paulo'; v_cap int; v_note text;
begin
  if v_member is null then raise exception 'Faça login primeiro'; end if;
  if exists (select 1 from members where id = v_member and checkin_blocked) then
    raise exception 'Seu check-in está bloqueado. Entre em contato com o administrador.';
  end if;
  if not member_ok() then
    raise exception 'Sua mensalidade está vencida. Entre em contato com a administração.';
  end if;
  if p_date <> v_now::date then raise exception 'O check-in só pode ser feito no dia da aula'; end if;
  if p_date + p_time::time - interval '9 minutes' <= v_now then raise exception 'O check-in fecha 10 minutos antes da aula (até %).', to_char(p_time::time - interval '10 minutes', 'HH24:MI'); end if;
  select x.note into v_note from class_exceptions x where x.date = p_date and x.kind = 'closed' and (x.time is null or x.time = p_time) limit 1;
  if found then raise exception '%', 'Não tem aula nesse horário' || coalesce(': ' || nullif(v_note, ''), ''); end if;
  select t.capacity into v_cap from class_times(p_date) t where t.time = p_time;
  if not found then raise exception 'Não há aula nesse horário'; end if;
  if exists (select 1 from checkins c where c.member_id = v_member and c.date = p_date and c.time <> p_time) then
    raise exception 'Só pode 1 check-in por dia: você já marcou a aula das %. Para trocar, cancele antes da aula começar.', (select c.time from checkins c where c.member_id = v_member and c.date = p_date limit 1);
  end if;
  if v_cap is not null and (select count(*) from checkins c where c.date = p_date and c.time = p_time) >= v_cap then
    raise exception 'Aula lotada';
  end if;
  insert into checkins (member_id, date, time) values (v_member, p_date, p_time) on conflict do nothing;
end $function$

;
CREATE OR REPLACE FUNCTION public.guard_checkin_cancel()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not coalesce(is_admin(), false)
     and old.date + old.time::time - interval '9 minutes' <= now() at time zone 'America/Sao_Paulo' then
    raise exception 'O check-in fecha 10 minutos antes da aula. Não dá mais para desfazer: avise o coach.';
  end if;
  return old;
end $function$

;

-- Murph com colete (tempo), para as conquistas de Murph com colete.
insert into movements (name, category, unit)
select 'Murph com colete', 'Hero WOD', 'tempo'
where not exists (select 1 from movements where lower(name) = 'murph com colete');

-- Ranking oficial de participação: 1 ponto por check-in, por score lançado, por desafio completo
-- e por PR lançado num dia de PR marcado pelo coach. Mostra todos os alunos ativos (nome e pontos).
create or replace function public.participation_ranking(p_from date default null, p_sex text default null)
returns table (member_id uuid, name text, ci int, sc int, ch int, pr int, pts int, pos int)
language sql stable security definer set search_path = public as $$
  with today as (select (now() at time zone 'America/Sao_Paulo')::date d),
  m as (select id, name from members where active and not is_admin and (p_sex is null or sex = p_sex)),
  c as (select member_id, count(*)::int n from checkins, today
         where date <= today.d and (p_from is null or date >= p_from) group by 1),
  s as (select r.member_id, count(*)::int n from wod_results r join wods w on w.id = r.wod_id
         where p_from is null or w.date >= p_from group by 1),
  days as (select e.challenge_id, e.member_id, e.date, sum(e.amount) tot
             from challenge_entries e where e.status = 'ok' group by 1, 2, 3),
  done as (select d.member_id, d.challenge_id, min(d.date) dt from days d join challenges x on x.id = d.challenge_id
            where d.tot >= x.goal group by 1, 2),
  h as (select member_id, count(*)::int n from done where p_from is null or dt >= p_from group by 1),
  p as (select r.member_id, count(*)::int n from pr_results r join pr_events e on e.id = r.event_id
         where p_from is null or e.date >= p_from group by 1),
  t as (select m.id, m.name, coalesce(c.n, 0) ci, coalesce(s.n, 0) sc, coalesce(h.n, 0) ch, coalesce(p.n, 0) pr
          from m left join c on c.member_id = m.id left join s on s.member_id = m.id
                 left join h on h.member_id = m.id left join p on p.member_id = m.id)
  select id, name, ci, sc, ch, pr, (ci + sc + ch + pr) pts, rank() over (order by ci + sc + ch + pr desc)::int
    from t where auth.uid() is not null
   order by ci + sc + ch + pr desc, name;
$$;
grant execute on function public.participation_ranking(date, text) to authenticated;

-- Aluno só lança score do treino se fez check-in naquele dia (e até as 23h do dia seguinte). Coach sem limite.
create or replace function public.wod_result_deadline() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() then return new; end if;
  if now() > public.score_deadline(new.wod_id, new.member_id) then
    raise exception 'Só dá para lançar o score até as 23h do dia seguinte ao treino.';
  end if;
  if not exists (select 1 from checkins c join wods w on w.date = c.date
                  where w.id = new.wod_id and c.member_id = new.member_id) then
    raise exception 'Só lança o score quem fez check-in na aula desse dia. Veio e esqueceu? Fale com o coach.';
  end if;
  return new;
end $$;

-- Ranking oficial: coaches que treinam também entram.
create or replace function public.participation_ranking(p_from date default null, p_sex text default null)
returns table (member_id uuid, name text, ci int, sc int, ch int, pr int, pts int, pos int)
language sql stable security definer set search_path = public as $$
  with today as (select (now() at time zone 'America/Sao_Paulo')::date d),
  m as (select id, name from members where active and (p_sex is null or sex = p_sex)),
  c as (select member_id, count(*)::int n from checkins, today
         where date <= today.d and (p_from is null or date >= p_from) group by 1),
  s as (select r.member_id, count(*)::int n from wod_results r join wods w on w.id = r.wod_id
         where p_from is null or w.date >= p_from group by 1),
  days as (select e.challenge_id, e.member_id, e.date, sum(e.amount) tot
             from challenge_entries e where e.status = 'ok' group by 1, 2, 3),
  done as (select d.member_id, d.challenge_id, min(d.date) dt from days d join challenges x on x.id = d.challenge_id
            where d.tot >= x.goal group by 1, 2),
  h as (select member_id, count(*)::int n from done where p_from is null or dt >= p_from group by 1),
  p as (select r.member_id, count(*)::int n from pr_results r join pr_events e on e.id = r.event_id
         where p_from is null or e.date >= p_from group by 1),
  t as (select m.id, m.name, coalesce(c.n, 0) ci, coalesce(s.n, 0) sc, coalesce(h.n, 0) ch, coalesce(p.n, 0) pr
          from m left join c on c.member_id = m.id left join s on s.member_id = m.id
                 left join h on h.member_id = m.id left join p on p.member_id = m.id)
  select id, name, ci, sc, ch, pr, (ci + sc + ch + pr) pts, rank() over (order by ci + sc + ch + pr desc)::int
    from t where auth.uid() is not null
   order by ci + sc + ch + pr desc, name;
$$;
grant execute on function public.participation_ranking(date, text) to authenticated;

-- Coach marca "não veio" num check-in: não conta presença, ponto no ranking oficial nem libera score.
alter table public.checkins add column if not exists no_show boolean not null default false;
drop policy if exists "adm_update" on public.checkins;
create policy "adm_update" on public.checkins for update using (is_admin()) with check (is_admin());

create or replace function public.checkin_names(p_date date)
 returns table(slot text, name text) language sql stable security definer set search_path to 'public' as $$
  select c.time, m.name from checkins c join members m on m.id = c.member_id
  where c.date = p_date and not c.no_show
    and exists (select 1 from members me where me.id = my_member_id() and me.active)
  order by m.name
$$;
create or replace function public.checkin_counts(p_date date)
 returns table(slot text, total integer) language sql stable security definer set search_path to 'public' as $$
  select c.time, count(*)::int from checkins c where c.date = p_date and not c.no_show and my_member_id() is not null group by c.time
$$;
create or replace function public.wod_result_deadline() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() then return new; end if;
  if now() > public.score_deadline(new.wod_id, new.member_id) then
    raise exception 'Só dá para lançar o score até as 23h do dia seguinte ao treino.';
  end if;
  if not exists (select 1 from checkins c join wods w on w.date = c.date
                  where w.id = new.wod_id and c.member_id = new.member_id and not c.no_show) then
    raise exception 'Só lança o score quem fez check-in na aula desse dia. Veio e esqueceu? Fale com o coach.';
  end if;
  return new;
end $$;
create or replace function public.participation_ranking(p_from date default null, p_sex text default null)
returns table (member_id uuid, name text, ci int, sc int, ch int, pr int, pts int, pos int)
language sql stable security definer set search_path = public as $$
  with today as (select (now() at time zone 'America/Sao_Paulo')::date d),
  m as (select id, name from members where active and (p_sex is null or sex = p_sex)),
  c as (select member_id, count(*)::int n from checkins, today
         where date <= today.d and not no_show and (p_from is null or date >= p_from) group by 1),
  s as (select r.member_id, count(*)::int n from wod_results r join wods w on w.id = r.wod_id
         where p_from is null or w.date >= p_from group by 1),
  days as (select e.challenge_id, e.member_id, e.date, sum(e.amount) tot
             from challenge_entries e where e.status = 'ok' group by 1, 2, 3),
  done as (select d.member_id, d.challenge_id, min(d.date) dt from days d join challenges x on x.id = d.challenge_id
            where d.tot >= x.goal group by 1, 2),
  h as (select member_id, count(*)::int n from done where p_from is null or dt >= p_from group by 1),
  p as (select r.member_id, count(*)::int n from pr_results r join pr_events e on e.id = r.event_id
         where p_from is null or e.date >= p_from group by 1),
  t as (select m.id, m.name, coalesce(c.n, 0) ci, coalesce(s.n, 0) sc, coalesce(h.n, 0) ch, coalesce(p.n, 0) pr
          from m left join c on c.member_id = m.id left join s on s.member_id = m.id
                 left join h on h.member_id = m.id left join p on p.member_id = m.id)
  select id, name, ci, sc, ch, pr, (ci + sc + ch + pr) pts, rank() over (order by ci + sc + ch + pr desc)::int
    from t where auth.uid() is not null
   order by ci + sc + ch + pr desc, name;
$$;
grant execute on function public.participation_ranking(date, text) to authenticated;

-- Ranking oficial: posições sem pular (empate divide a posição: 1º, 2º, 3º, 3º, 4º...).
create or replace function public.participation_ranking(p_from date default null, p_sex text default null)
returns table (member_id uuid, name text, ci int, sc int, ch int, pr int, pts int, pos int)
language sql stable security definer set search_path = public as $$
  with today as (select (now() at time zone 'America/Sao_Paulo')::date d),
  m as (select id, name from members where active and (p_sex is null or sex = p_sex)),
  c as (select member_id, count(*)::int n from checkins, today
         where date <= today.d and not no_show and (p_from is null or date >= p_from) group by 1),
  s as (select r.member_id, count(*)::int n from wod_results r join wods w on w.id = r.wod_id
         where p_from is null or w.date >= p_from group by 1),
  days as (select e.challenge_id, e.member_id, e.date, sum(e.amount) tot
             from challenge_entries e where e.status = 'ok' group by 1, 2, 3),
  done as (select d.member_id, d.challenge_id, min(d.date) dt from days d join challenges x on x.id = d.challenge_id
            where d.tot >= x.goal group by 1, 2),
  h as (select member_id, count(*)::int n from done where p_from is null or dt >= p_from group by 1),
  p as (select r.member_id, count(*)::int n from pr_results r join pr_events e on e.id = r.event_id
         where p_from is null or e.date >= p_from group by 1),
  t as (select m.id, m.name, coalesce(c.n, 0) ci, coalesce(s.n, 0) sc, coalesce(h.n, 0) ch, coalesce(p.n, 0) pr
          from m left join c on c.member_id = m.id left join s on s.member_id = m.id
                 left join h on h.member_id = m.id left join p on p.member_id = m.id)
  select id, name, ci, sc, ch, pr, (ci + sc + ch + pr) pts, dense_rank() over (order by ci + sc + ch + pr desc)::int
    from t where auth.uid() is not null
   order by ci + sc + ch + pr desc, name;
$$;
grant execute on function public.participation_ranking(date, text) to authenticated;

-- Ranking oficial: check-in só conta de segunda a sexta (1 ponto). Check-in em dia de evento
-- (comunicado com data do evento) vale 2 pontos, em qualquer dia. "Não veio" não conta.
drop function if exists public.participation_ranking(date, text);
create function public.participation_ranking(p_from date default null, p_sex text default null)
returns table (member_id uuid, name text, ci int, ev int, sc int, ch int, pr int, pts int, pos int)
language sql stable security definer set search_path = public as $$
  with today as (select (now() at time zone 'America/Sao_Paulo')::date d),
  evd as (select distinct event_date d from news where event_date is not null),
  m as (select id, name from members where active and (p_sex is null or sex = p_sex)),
  cc as (select c.member_id, c.date, exists (select 1 from evd where evd.d = c.date) is_ev
           from checkins c, today
          where c.date <= today.d and not c.no_show and (p_from is null or c.date >= p_from)),
  c as (select member_id, count(*) filter (where not is_ev and extract(isodow from date) <= 5)::int n,
               count(*) filter (where is_ev)::int e from cc group by 1),
  s as (select r.member_id, count(*)::int n from wod_results r join wods w on w.id = r.wod_id
         where p_from is null or w.date >= p_from group by 1),
  days as (select e.challenge_id, e.member_id, e.date, sum(e.amount) tot
             from challenge_entries e where e.status = 'ok' group by 1, 2, 3),
  done as (select d.member_id, d.challenge_id, min(d.date) dt from days d join challenges x on x.id = d.challenge_id
            where d.tot >= x.goal group by 1, 2),
  h as (select member_id, count(*)::int n from done where p_from is null or dt >= p_from group by 1),
  p as (select r.member_id, count(*)::int n from pr_results r join pr_events e on e.id = r.event_id
         where p_from is null or e.date >= p_from group by 1),
  t as (select m.id, m.name, coalesce(c.n, 0) ci, coalesce(c.e, 0) ev, coalesce(s.n, 0) sc, coalesce(h.n, 0) ch, coalesce(p.n, 0) pr
          from m left join c on c.member_id = m.id left join s on s.member_id = m.id
                 left join h on h.member_id = m.id left join p on p.member_id = m.id)
  select id, name, ci, ev, sc, ch, pr, (ci + 2 * ev + sc + ch + pr) pts,
         dense_rank() over (order by ci + 2 * ev + sc + ch + pr desc)::int
    from t where auth.uid() is not null
   order by ci + 2 * ev + sc + ch + pr desc, name;
$$;
grant execute on function public.participation_ranking(date, text) to authenticated;

-- Ranking oficial por período (desafio de 60 dias, 3 meses...): coach define nome, início e fim.
alter table public.app_settings add column if not exists pt_name text, add column if not exists pt_from date, add column if not exists pt_to date;
drop function if exists public.participation_ranking(date, text);
create function public.participation_ranking(p_from date default null, p_sex text default null, p_to date default null)
returns table (member_id uuid, name text, ci int, ev int, sc int, ch int, pr int, pts int, pos int)
language sql stable security definer set search_path = public as $$
  with today as (select (now() at time zone 'America/Sao_Paulo')::date d),
  evd as (select distinct event_date d from news where event_date is not null),
  m as (select id, name from members where active and (p_sex is null or sex = p_sex)),
  cc as (select c.member_id, c.date, exists (select 1 from evd where evd.d = c.date) is_ev
           from checkins c, today
          where c.date <= today.d and not c.no_show and (p_from is null or c.date >= p_from) and (p_to is null or c.date <= p_to)),
  c as (select member_id, count(*) filter (where not is_ev and extract(isodow from date) <= 5)::int n,
               count(*) filter (where is_ev)::int e from cc group by 1),
  s as (select r.member_id, count(*)::int n from wod_results r join wods w on w.id = r.wod_id
         where (p_from is null or w.date >= p_from) and (p_to is null or w.date <= p_to) group by 1),
  days as (select e.challenge_id, e.member_id, e.date, sum(e.amount) tot
             from challenge_entries e where e.status = 'ok' group by 1, 2, 3),
  done as (select d.member_id, d.challenge_id, min(d.date) dt from days d join challenges x on x.id = d.challenge_id
            where d.tot >= x.goal group by 1, 2),
  h as (select member_id, count(*)::int n from done where (p_from is null or dt >= p_from) and (p_to is null or dt <= p_to) group by 1),
  p as (select r.member_id, count(*)::int n from pr_results r join pr_events e on e.id = r.event_id
         where (p_from is null or e.date >= p_from) and (p_to is null or e.date <= p_to) group by 1),
  t as (select m.id, m.name, coalesce(c.n, 0) ci, coalesce(c.e, 0) ev, coalesce(s.n, 0) sc, coalesce(h.n, 0) ch, coalesce(p.n, 0) pr
          from m left join c on c.member_id = m.id left join s on s.member_id = m.id
                 left join h on h.member_id = m.id left join p on p.member_id = m.id)
  select id, name, ci, ev, sc, ch, pr, (ci + 2 * ev + sc + ch + pr) pts,
         dense_rank() over (order by ci + 2 * ev + sc + ch + pr desc)::int
    from t where auth.uid() is not null
   order by ci + 2 * ev + sc + ch + pr desc, name;
$$;
grant execute on function public.participation_ranking(date, text, date) to authenticated;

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

-- Aula experimental: como a pessoa conheceu o box (indicação de aluno, Instagram, passou na rua...) e quem indicou
alter table public.trials add column if not exists source text;
alter table public.trials add column if not exists referrer_id uuid references public.members(id) on delete set null;

-- Aula experimental: dia em que o aluno que indicou ganhou presente por essa indicação
alter table public.trials add column if not exists gift_at date;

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
-- Lembrete de check-in por notificação às 7h e ao meio-dia (push_outbox completa com a regra nova)
CREATE OR REPLACE FUNCTION public.push_outbox()
 RETURNS TABLE(member_id uuid, title text, body text, url text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare
  v_now timestamp := now() at time zone 'America/Sao_Paulo';
  v_today date := v_now::date;
  v_h int := extract(hour from v_now);
begin
  create temp table if not exists _o (member_id uuid, kind text, key text, title text, body text, url text) on commit drop;
  truncate _o;

  -- Coach: resumo da aula ~30 min antes
  insert into _o
  select a.id, 'class', v_today || ' ' || s.time, 'Aula das ' || s.time,
         case count(c.id) when 0 then 'Nenhum check-in até agora' when 1 then '1 pessoa confirmada'
              else count(c.id) || ' pessoas confirmadas' end, './#checkin'
  from class_times(v_today) s
  cross join members a
  left join checkins c on c.date = v_today and c.time = s.time
  where a.is_admin and a.active
    and (v_today + s.time::time) - v_now > interval '0' and (v_today + s.time::time) - v_now <= interval '30 minutes'
  group by a.id, s.time;

  -- Coach: aluno voltou depois de 5 dias ou mais sem vir
  insert into _o
  select a.id, 'return', c.id::text, m.name || ' voltou! 💪',
         'Fez check-in para ' || case when c.date = v_today then 'hoje' else to_char(c.date, 'DD/MM') end || ' às ' || c.time
           || ', depois de ' || (c.date - p.last) || ' dias sem vir.', './#checkin'
  from checkins c
  join members m on m.id = c.member_id
  cross join lateral (select max(c2.date) as last from checkins c2 where c2.member_id = c.member_id and c2.date < c.date) p
  cross join members a
  where c.created_at > now() - interval '2 hours' and p.last is not null and c.date - p.last >= 5
    and a.is_admin and a.active and a.id <> m.id;

  -- Aluno: check-in bloqueado manualmente pelo coach (uma vez por bloqueio, das 7h às 22h)
  if v_h between 7 and 22 then
    insert into _o
    select m.id, 'blocked', m.blocked_at::text, 'Seu acesso ao check-in está bloqueado',
           'Sua mensalidade está em dia? Já enviou o comprovante? Se não enviou ou tem qualquer problema, toque aqui e fale com a administração.', './#checkin'
    from members m
    where m.active and not m.is_admin and m.checkin_blocked and m.blocked_at is not null and m.blocked_at > now() - interval '1 day';
  end if;

  if v_h between 9 and 21 then
    -- Aluno: mensalidade (amanhã, hoje e todo dia depois de vencida até pagar)
    insert into _o
    select m.id, 'due', v_today::text,
           case when m.paid_until = v_today + 1 then 'Sua mensalidade vence amanhã'
                when m.paid_until = v_today then 'Sua mensalidade vence hoje'
                else 'Sua mensalidade está vencida' end,
           coalesce((select 'Valor: R$ ' || replace(trim_scale(fee)::text, '.', ',') || '. ' from app_settings where id = 1 and fee is not null), '') ||
           case when m.paid_until >= v_today then 'Faça o pagamento para não perder o acesso ao treino e ao check-in.'
                else 'Sua mensalidade está em dia? Já enviou o comprovante? Se não enviou ou tem qualquer problema, toque aqui e fale com a administração.' end, './'
    from members m
    where m.active and not m.is_admin and m.paid_until is not null and m.paid_until <= v_today + 1;

    -- Aluno: 4 dias sem vir (uma vez por sumiço)
    insert into _o
    select m.id, 'away', l.last::text, 'Faz ' || (v_today - l.last) || ' dias que você não vem',
           'Bora treinar! 💪 Assinado: seu coach', './#checkin'
    from members m
    cross join lateral (select max(c.date) as last from checkins c where c.member_id = m.id) l
    where m.active and not m.is_admin and not m.checkin_blocked
      and l.last is not null and l.last < v_today and v_today - l.last >= 4
      and (m.paid_until is null or m.paid_until >= v_today);
  end if;

  -- Coach: aluno disse que fez um desafio (uma vez por lançamento, das 6h às 22h)
  if v_h between 6 and 22 then
    insert into _o
    select a.id, 'challenge', e.id::text, '🙋 ' || split_part(m.name, ' ', 1) || ' fez um desafio',
           trim_scale(e.amount)::text || ' ' || c.unit || ' de ' || lower(c.title) || '. Toque para confirmar.', './#desafios'
    from challenge_entries e
    join challenges c on c.id = e.challenge_id
    join members m on m.id = e.member_id
    cross join members a
    where e.status = 'pending' and e.created_at > now() - interval '2 hours'
      and a.is_admin and a.active and a.id <> m.id;
  end if;

  -- Coach: aluno pediu para marcar avaliação física (uma vez por pedido, das 6h às 22h)
  if v_h between 6 and 22 then
    insert into _o
    select a.id, 'eval', r.id::text, '📏 ' || split_part(m.name, ' ', 1) || ' quer marcar avaliação física',
           'Toque para ver e chamar no WhatsApp.', './#avaliacao'
    from eval_requests r
    join members m on m.id = r.member_id
    cross join members a
    where r.done_at is null and r.created_at > now() - interval '2 hours'
      and a.is_admin and a.active and a.id <> m.id;
  end if;

  -- Alunos: dia sem aula, aula cancelada ou aula extra lançada pelo coach (avisa uma vez, das 7h às 22h)
  if v_h between 7 and 22 then
    insert into _o
    select m.id, 'xcp', x.id::text,
           case when x.kind = 'extra' then '🆕 Aula extra ' || case when x.date = v_today then 'hoje' when x.date = v_today + 1 then 'amanhã' else 'dia ' || to_char(x.date, 'DD/MM') end || ' às ' || x.time
                when x.time is not null then '⏰ Aula das ' || x.time || ' cancelada ' || case when x.date = v_today then 'hoje' when x.date = v_today + 1 then 'amanhã' else 'dia ' || to_char(x.date, 'DD/MM') end
                else '😴 ' || case when x.date = v_today then 'Hoje' when x.date = v_today + 1 then 'Amanhã' else 'Dia ' || to_char(x.date, 'DD/MM') end || ' não tem aula' end,
           coalesce(nullif(x.note, ''), case when x.kind = 'extra' then 'Faça seu check-in no app 💪' else 'Programe seu treino 💪' end), './#checkin'
    from class_exceptions x
    cross join members m
    where x.notify and x.date >= v_today and x.created_at > now() - interval '12 hours'
      and m.active and not m.is_admin;
  end if;

  -- Alunos: na véspera (ao meio-dia), se amanhã não tem aula ou tem poucas aulas (ex.: domingo, sábado só às 9h). Liga/desliga em Horários.
  if v_h between 12 and 14 and coalesce((select notify_eve from app_settings where id = 1), false)
     and not exists (select 1 from class_exceptions x where x.notify and x.date = v_today + 1 and x.created_at > now() - interval '36 hours') then
    insert into _o
    select m.id, 'eve', (v_today + 1)::text,
           case when t.n = 0 then '😴 Amanhã não tem aula' else '📅 Amanhã só tem aula às ' || t.times end,
           coalesce((select nullif(x.note, '') from class_exceptions x where x.date = v_today + 1 and x.kind = 'closed' and x.time is null limit 1),
                    case when t.n = 0 then 'Descanse e volte com tudo 💪' else 'Faça seu check-in no app 💪' end), './#checkin'
    from (select count(*) n, string_agg(time, ' e ' order by time) times from class_times(v_today + 1)) t
    cross join members m
    where t.n <= 2 and t.n < (select count(*) from class_times(v_today))
      and m.active and not m.is_admin;
  end if;

  -- Alunos: lembrete de check-in às 7h e ao meio-dia (só em dia com aula pela frente e para quem ainda não fez check-in hoje)
  if v_h in (7, 12) then
    insert into _o
    select m.id, 'ci' || v_h, v_today::text,
           case when v_h = 7 then '☀️ Bom dia! Já fez seu check-in?' else '⏰ Não esquece do check-in!' end,
           case when v_h = 7 then 'Garanta sua vaga no treino de hoje: faça o check-in no app até 10 minutos antes da aula. 💪'
                else 'Vai treinar hoje? Faça o check-in no app até 10 minutos antes da aula. 💪' end, './#checkin'
    from members m
    where m.active and not m.is_admin and not m.checkin_blocked
      and (m.paid_until is null or pay_grace_until(m.paid_until) >= v_today)
      and exists (select 1 from class_times(v_today) s where (v_today + s.time::time) - v_now > interval '10 minutes')
      and not exists (select 1 from checkins c where c.member_id = m.id and c.date = v_today);
  end if;

  return query
  with novos as (
    insert into push_log (member_id, kind, key)
    select distinct o.member_id, o.kind, o.key from _o o
    where exists (select 1 from push_subscriptions s where s.member_id = o.member_id)
    on conflict do nothing
    returning push_log.member_id, push_log.kind, push_log.key
  )
  select o.member_id, o.title, o.body, o.url from _o o join novos n on n.member_id = o.member_id and n.kind = o.kind and n.key = o.key;
end $function$
;

-- Lembrete de check-in: horário mudou para 6h e meio-dia
-- Lembrete de check-in por notificação às 6h e ao meio-dia (push_outbox completa com a regra nova)
CREATE OR REPLACE FUNCTION public.push_outbox()
 RETURNS TABLE(member_id uuid, title text, body text, url text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare
  v_now timestamp := now() at time zone 'America/Sao_Paulo';
  v_today date := v_now::date;
  v_h int := extract(hour from v_now);
begin
  create temp table if not exists _o (member_id uuid, kind text, key text, title text, body text, url text) on commit drop;
  truncate _o;

  -- Coach: resumo da aula ~30 min antes
  insert into _o
  select a.id, 'class', v_today || ' ' || s.time, 'Aula das ' || s.time,
         case count(c.id) when 0 then 'Nenhum check-in até agora' when 1 then '1 pessoa confirmada'
              else count(c.id) || ' pessoas confirmadas' end, './#checkin'
  from class_times(v_today) s
  cross join members a
  left join checkins c on c.date = v_today and c.time = s.time
  where a.is_admin and a.active
    and (v_today + s.time::time) - v_now > interval '0' and (v_today + s.time::time) - v_now <= interval '30 minutes'
  group by a.id, s.time;

  -- Coach: aluno voltou depois de 5 dias ou mais sem vir
  insert into _o
  select a.id, 'return', c.id::text, m.name || ' voltou! 💪',
         'Fez check-in para ' || case when c.date = v_today then 'hoje' else to_char(c.date, 'DD/MM') end || ' às ' || c.time
           || ', depois de ' || (c.date - p.last) || ' dias sem vir.', './#checkin'
  from checkins c
  join members m on m.id = c.member_id
  cross join lateral (select max(c2.date) as last from checkins c2 where c2.member_id = c.member_id and c2.date < c.date) p
  cross join members a
  where c.created_at > now() - interval '2 hours' and p.last is not null and c.date - p.last >= 5
    and a.is_admin and a.active and a.id <> m.id;

  -- Aluno: check-in bloqueado manualmente pelo coach (uma vez por bloqueio, das 7h às 22h)
  if v_h between 7 and 22 then
    insert into _o
    select m.id, 'blocked', m.blocked_at::text, 'Seu acesso ao check-in está bloqueado',
           'Sua mensalidade está em dia? Já enviou o comprovante? Se não enviou ou tem qualquer problema, toque aqui e fale com a administração.', './#checkin'
    from members m
    where m.active and not m.is_admin and m.checkin_blocked and m.blocked_at is not null and m.blocked_at > now() - interval '1 day';
  end if;

  if v_h between 9 and 21 then
    -- Aluno: mensalidade (amanhã, hoje e todo dia depois de vencida até pagar)
    insert into _o
    select m.id, 'due', v_today::text,
           case when m.paid_until = v_today + 1 then 'Sua mensalidade vence amanhã'
                when m.paid_until = v_today then 'Sua mensalidade vence hoje'
                else 'Sua mensalidade está vencida' end,
           coalesce((select 'Valor: R$ ' || replace(trim_scale(fee)::text, '.', ',') || '. ' from app_settings where id = 1 and fee is not null), '') ||
           case when m.paid_until >= v_today then 'Faça o pagamento para não perder o acesso ao treino e ao check-in.'
                else 'Sua mensalidade está em dia? Já enviou o comprovante? Se não enviou ou tem qualquer problema, toque aqui e fale com a administração.' end, './'
    from members m
    where m.active and not m.is_admin and m.paid_until is not null and m.paid_until <= v_today + 1;

    -- Aluno: 4 dias sem vir (uma vez por sumiço)
    insert into _o
    select m.id, 'away', l.last::text, 'Faz ' || (v_today - l.last) || ' dias que você não vem',
           'Bora treinar! 💪 Assinado: seu coach', './#checkin'
    from members m
    cross join lateral (select max(c.date) as last from checkins c where c.member_id = m.id) l
    where m.active and not m.is_admin and not m.checkin_blocked
      and l.last is not null and l.last < v_today and v_today - l.last >= 4
      and (m.paid_until is null or m.paid_until >= v_today);
  end if;

  -- Coach: aluno disse que fez um desafio (uma vez por lançamento, das 6h às 22h)
  if v_h between 6 and 22 then
    insert into _o
    select a.id, 'challenge', e.id::text, '🙋 ' || split_part(m.name, ' ', 1) || ' fez um desafio',
           trim_scale(e.amount)::text || ' ' || c.unit || ' de ' || lower(c.title) || '. Toque para confirmar.', './#desafios'
    from challenge_entries e
    join challenges c on c.id = e.challenge_id
    join members m on m.id = e.member_id
    cross join members a
    where e.status = 'pending' and e.created_at > now() - interval '2 hours'
      and a.is_admin and a.active and a.id <> m.id;
  end if;

  -- Coach: aluno pediu para marcar avaliação física (uma vez por pedido, das 6h às 22h)
  if v_h between 6 and 22 then
    insert into _o
    select a.id, 'eval', r.id::text, '📏 ' || split_part(m.name, ' ', 1) || ' quer marcar avaliação física',
           'Toque para ver e chamar no WhatsApp.', './#avaliacao'
    from eval_requests r
    join members m on m.id = r.member_id
    cross join members a
    where r.done_at is null and r.created_at > now() - interval '2 hours'
      and a.is_admin and a.active and a.id <> m.id;
  end if;

  -- Alunos: dia sem aula, aula cancelada ou aula extra lançada pelo coach (avisa uma vez, das 7h às 22h)
  if v_h between 7 and 22 then
    insert into _o
    select m.id, 'xcp', x.id::text,
           case when x.kind = 'extra' then '🆕 Aula extra ' || case when x.date = v_today then 'hoje' when x.date = v_today + 1 then 'amanhã' else 'dia ' || to_char(x.date, 'DD/MM') end || ' às ' || x.time
                when x.time is not null then '⏰ Aula das ' || x.time || ' cancelada ' || case when x.date = v_today then 'hoje' when x.date = v_today + 1 then 'amanhã' else 'dia ' || to_char(x.date, 'DD/MM') end
                else '😴 ' || case when x.date = v_today then 'Hoje' when x.date = v_today + 1 then 'Amanhã' else 'Dia ' || to_char(x.date, 'DD/MM') end || ' não tem aula' end,
           coalesce(nullif(x.note, ''), case when x.kind = 'extra' then 'Faça seu check-in no app 💪' else 'Programe seu treino 💪' end), './#checkin'
    from class_exceptions x
    cross join members m
    where x.notify and x.date >= v_today and x.created_at > now() - interval '12 hours'
      and m.active and not m.is_admin;
  end if;

  -- Alunos: na véspera (ao meio-dia), se amanhã não tem aula ou tem poucas aulas (ex.: domingo, sábado só às 9h). Liga/desliga em Horários.
  if v_h between 12 and 14 and coalesce((select notify_eve from app_settings where id = 1), false)
     and not exists (select 1 from class_exceptions x where x.notify and x.date = v_today + 1 and x.created_at > now() - interval '36 hours') then
    insert into _o
    select m.id, 'eve', (v_today + 1)::text,
           case when t.n = 0 then '😴 Amanhã não tem aula' else '📅 Amanhã só tem aula às ' || t.times end,
           coalesce((select nullif(x.note, '') from class_exceptions x where x.date = v_today + 1 and x.kind = 'closed' and x.time is null limit 1),
                    case when t.n = 0 then 'Descanse e volte com tudo 💪' else 'Faça seu check-in no app 💪' end), './#checkin'
    from (select count(*) n, string_agg(time, ' e ' order by time) times from class_times(v_today + 1)) t
    cross join members m
    where t.n <= 2 and t.n < (select count(*) from class_times(v_today))
      and m.active and not m.is_admin;
  end if;

  -- Alunos: lembrete de check-in às 6h e ao meio-dia (só em dia com aula pela frente e para quem ainda não fez check-in hoje)
  if v_h in (6, 12) then
    insert into _o
    select m.id, 'ci' || v_h, v_today::text,
           case when v_h = 6 then '☀️ Bom dia! Já fez seu check-in?' else '⏰ Não esquece do check-in!' end,
           case when v_h = 6 then 'Garanta sua vaga no treino de hoje: faça o check-in no app até 10 minutos antes da aula. 💪'
                else 'Vai treinar hoje? Faça o check-in no app até 10 minutos antes da aula. 💪' end, './#checkin'
    from members m
    where m.active and not m.is_admin and not m.checkin_blocked
      and (m.paid_until is null or pay_grace_until(m.paid_until) >= v_today)
      and exists (select 1 from class_times(v_today) s where (v_today + s.time::time) - v_now > interval '10 minutes')
      and not exists (select 1 from checkins c where c.member_id = m.id and c.date = v_today);
  end if;

  return query
  with novos as (
    insert into push_log (member_id, kind, key)
    select distinct o.member_id, o.kind, o.key from _o o
    where exists (select 1 from push_subscriptions s where s.member_id = o.member_id)
    on conflict do nothing
    returning push_log.member_id, push_log.kind, push_log.key
  )
  select o.member_id, o.title, o.body, o.url from _o o join novos n on n.member_id = o.member_id and n.kind = o.kind and n.key = o.key;
end $function$
;

-- Lembrete de check-in: 6h, meio-dia e 18h30
-- Lembrete de check-in por notificação às 6h, ao meio-dia e às 18h30 (push_outbox completa com a regra nova)
CREATE OR REPLACE FUNCTION public.push_outbox()
 RETURNS TABLE(member_id uuid, title text, body text, url text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare
  v_now timestamp := now() at time zone 'America/Sao_Paulo';
  v_today date := v_now::date;
  v_h int := extract(hour from v_now);
begin
  create temp table if not exists _o (member_id uuid, kind text, key text, title text, body text, url text) on commit drop;
  truncate _o;

  -- Coach: resumo da aula ~30 min antes
  insert into _o
  select a.id, 'class', v_today || ' ' || s.time, 'Aula das ' || s.time,
         case count(c.id) when 0 then 'Nenhum check-in até agora' when 1 then '1 pessoa confirmada'
              else count(c.id) || ' pessoas confirmadas' end, './#checkin'
  from class_times(v_today) s
  cross join members a
  left join checkins c on c.date = v_today and c.time = s.time
  where a.is_admin and a.active
    and (v_today + s.time::time) - v_now > interval '0' and (v_today + s.time::time) - v_now <= interval '30 minutes'
  group by a.id, s.time;

  -- Coach: aluno voltou depois de 5 dias ou mais sem vir
  insert into _o
  select a.id, 'return', c.id::text, m.name || ' voltou! 💪',
         'Fez check-in para ' || case when c.date = v_today then 'hoje' else to_char(c.date, 'DD/MM') end || ' às ' || c.time
           || ', depois de ' || (c.date - p.last) || ' dias sem vir.', './#checkin'
  from checkins c
  join members m on m.id = c.member_id
  cross join lateral (select max(c2.date) as last from checkins c2 where c2.member_id = c.member_id and c2.date < c.date) p
  cross join members a
  where c.created_at > now() - interval '2 hours' and p.last is not null and c.date - p.last >= 5
    and a.is_admin and a.active and a.id <> m.id;

  -- Aluno: check-in bloqueado manualmente pelo coach (uma vez por bloqueio, das 7h às 22h)
  if v_h between 7 and 22 then
    insert into _o
    select m.id, 'blocked', m.blocked_at::text, 'Seu acesso ao check-in está bloqueado',
           'Sua mensalidade está em dia? Já enviou o comprovante? Se não enviou ou tem qualquer problema, toque aqui e fale com a administração.', './#checkin'
    from members m
    where m.active and not m.is_admin and m.checkin_blocked and m.blocked_at is not null and m.blocked_at > now() - interval '1 day';
  end if;

  if v_h between 9 and 21 then
    -- Aluno: mensalidade (amanhã, hoje e todo dia depois de vencida até pagar)
    insert into _o
    select m.id, 'due', v_today::text,
           case when m.paid_until = v_today + 1 then 'Sua mensalidade vence amanhã'
                when m.paid_until = v_today then 'Sua mensalidade vence hoje'
                else 'Sua mensalidade está vencida' end,
           coalesce((select 'Valor: R$ ' || replace(trim_scale(fee)::text, '.', ',') || '. ' from app_settings where id = 1 and fee is not null), '') ||
           case when m.paid_until >= v_today then 'Faça o pagamento para não perder o acesso ao treino e ao check-in.'
                else 'Sua mensalidade está em dia? Já enviou o comprovante? Se não enviou ou tem qualquer problema, toque aqui e fale com a administração.' end, './'
    from members m
    where m.active and not m.is_admin and m.paid_until is not null and m.paid_until <= v_today + 1;

    -- Aluno: 4 dias sem vir (uma vez por sumiço)
    insert into _o
    select m.id, 'away', l.last::text, 'Faz ' || (v_today - l.last) || ' dias que você não vem',
           'Bora treinar! 💪 Assinado: seu coach', './#checkin'
    from members m
    cross join lateral (select max(c.date) as last from checkins c where c.member_id = m.id) l
    where m.active and not m.is_admin and not m.checkin_blocked
      and l.last is not null and l.last < v_today and v_today - l.last >= 4
      and (m.paid_until is null or m.paid_until >= v_today);
  end if;

  -- Coach: aluno disse que fez um desafio (uma vez por lançamento, das 6h às 22h)
  if v_h between 6 and 22 then
    insert into _o
    select a.id, 'challenge', e.id::text, '🙋 ' || split_part(m.name, ' ', 1) || ' fez um desafio',
           trim_scale(e.amount)::text || ' ' || c.unit || ' de ' || lower(c.title) || '. Toque para confirmar.', './#desafios'
    from challenge_entries e
    join challenges c on c.id = e.challenge_id
    join members m on m.id = e.member_id
    cross join members a
    where e.status = 'pending' and e.created_at > now() - interval '2 hours'
      and a.is_admin and a.active and a.id <> m.id;
  end if;

  -- Coach: aluno pediu para marcar avaliação física (uma vez por pedido, das 6h às 22h)
  if v_h between 6 and 22 then
    insert into _o
    select a.id, 'eval', r.id::text, '📏 ' || split_part(m.name, ' ', 1) || ' quer marcar avaliação física',
           'Toque para ver e chamar no WhatsApp.', './#avaliacao'
    from eval_requests r
    join members m on m.id = r.member_id
    cross join members a
    where r.done_at is null and r.created_at > now() - interval '2 hours'
      and a.is_admin and a.active and a.id <> m.id;
  end if;

  -- Alunos: dia sem aula, aula cancelada ou aula extra lançada pelo coach (avisa uma vez, das 7h às 22h)
  if v_h between 7 and 22 then
    insert into _o
    select m.id, 'xcp', x.id::text,
           case when x.kind = 'extra' then '🆕 Aula extra ' || case when x.date = v_today then 'hoje' when x.date = v_today + 1 then 'amanhã' else 'dia ' || to_char(x.date, 'DD/MM') end || ' às ' || x.time
                when x.time is not null then '⏰ Aula das ' || x.time || ' cancelada ' || case when x.date = v_today then 'hoje' when x.date = v_today + 1 then 'amanhã' else 'dia ' || to_char(x.date, 'DD/MM') end
                else '😴 ' || case when x.date = v_today then 'Hoje' when x.date = v_today + 1 then 'Amanhã' else 'Dia ' || to_char(x.date, 'DD/MM') end || ' não tem aula' end,
           coalesce(nullif(x.note, ''), case when x.kind = 'extra' then 'Faça seu check-in no app 💪' else 'Programe seu treino 💪' end), './#checkin'
    from class_exceptions x
    cross join members m
    where x.notify and x.date >= v_today and x.created_at > now() - interval '12 hours'
      and m.active and not m.is_admin;
  end if;

  -- Alunos: na véspera (ao meio-dia), se amanhã não tem aula ou tem poucas aulas (ex.: domingo, sábado só às 9h). Liga/desliga em Horários.
  if v_h between 12 and 14 and coalesce((select notify_eve from app_settings where id = 1), false)
     and not exists (select 1 from class_exceptions x where x.notify and x.date = v_today + 1 and x.created_at > now() - interval '36 hours') then
    insert into _o
    select m.id, 'eve', (v_today + 1)::text,
           case when t.n = 0 then '😴 Amanhã não tem aula' else '📅 Amanhã só tem aula às ' || t.times end,
           coalesce((select nullif(x.note, '') from class_exceptions x where x.date = v_today + 1 and x.kind = 'closed' and x.time is null limit 1),
                    case when t.n = 0 then 'Descanse e volte com tudo 💪' else 'Faça seu check-in no app 💪' end), './#checkin'
    from (select count(*) n, string_agg(time, ' e ' order by time) times from class_times(v_today + 1)) t
    cross join members m
    where t.n <= 2 and t.n < (select count(*) from class_times(v_today))
      and m.active and not m.is_admin;
  end if;

  -- Alunos: lembrete de check-in às 6h, ao meio-dia e às 18h30 (só em dia com aula pela frente e para quem ainda não fez check-in hoje)
  if v_h in (6, 12) or v_now::time >= '18:30' and v_h = 18 then
    insert into _o
    select m.id, 'ci' || v_h, v_today::text,
           case v_h when 6 then '☀️ Bom dia! Já fez seu check-in?' when 12 then '⏰ Não esquece do check-in!' else '🌙 Ainda dá tempo de treinar hoje!' end,
           case v_h when 6 then 'Garanta sua vaga no treino de hoje: faça o check-in no app até 10 minutos antes da aula. 💪'
                    when 12 then 'Vai treinar hoje? Faça o check-in no app até 10 minutos antes da aula. 💪'
                    else 'Ainda tem aula hoje à noite. Faça o check-in no app até 10 minutos antes da aula. 💪' end, './#checkin'
    from members m
    where m.active and not m.is_admin and not m.checkin_blocked
      and (m.paid_until is null or pay_grace_until(m.paid_until) >= v_today)
      and exists (select 1 from class_times(v_today) s where (v_today + s.time::time) - v_now > interval '10 minutes')
      and not exists (select 1 from checkins c where c.member_id = m.id and c.date = v_today);
  end if;

  return query
  with novos as (
    insert into push_log (member_id, kind, key)
    select distinct o.member_id, o.kind, o.key from _o o
    where exists (select 1 from push_subscriptions s where s.member_id = o.member_id)
    on conflict do nothing
    returning push_log.member_id, push_log.kind, push_log.key
  )
  select o.member_id, o.title, o.body, o.url from _o o join novos n on n.member_id = o.member_id and n.kind = o.kind and n.key = o.key;
end $function$
;

-- Ranking oficial: +1 ponto para quem está com as notificações ligadas (coluna nt)
drop function if exists public.participation_ranking(date, text, date);
CREATE OR REPLACE FUNCTION public.participation_ranking(p_from date DEFAULT NULL::date, p_sex text DEFAULT NULL::text, p_to date DEFAULT NULL::date)
 RETURNS TABLE(member_id uuid, name text, ci integer, ev integer, sc integer, ch integer, pr integer, nt integer, pts integer, pos integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with today as (select (now() at time zone 'America/Sao_Paulo')::date d),
  evd as (select distinct event_date d from news where event_date is not null),
  m as (select id, name from members where active and (p_sex is null or sex = p_sex)),
  cc as (select c.member_id, c.date, exists (select 1 from evd where evd.d = c.date) is_ev
           from checkins c, today
          where c.date <= today.d and not c.no_show and (p_from is null or c.date >= p_from) and (p_to is null or c.date <= p_to)),
  c as (select member_id, count(*) filter (where not is_ev and extract(isodow from date) <= 5)::int n,
               count(*) filter (where is_ev)::int e from cc group by 1),
  s as (select r.member_id, count(*)::int n from wod_results r join wods w on w.id = r.wod_id
         where (p_from is null or w.date >= p_from) and (p_to is null or w.date <= p_to) group by 1),
  days as (select e.challenge_id, e.member_id, e.date, sum(e.amount) tot
             from challenge_entries e where e.status = 'ok' group by 1, 2, 3),
  done as (select d.member_id, d.challenge_id, min(d.date) dt from days d join challenges x on x.id = d.challenge_id
            where d.tot >= x.goal group by 1, 2),
  h as (select member_id, count(*)::int n from done where (p_from is null or dt >= p_from) and (p_to is null or dt <= p_to) group by 1),
  p as (select r.member_id, count(*)::int n from pr_results r join pr_events e on e.id = r.event_id
         where (p_from is null or e.date >= p_from) and (p_to is null or e.date <= p_to) group by 1),
  t as (select m.id, m.name, coalesce(c.n, 0) ci, coalesce(c.e, 0) ev, coalesce(s.n, 0) sc, coalesce(h.n, 0) ch, coalesce(p.n, 0) pr,
                (exists (select 1 from push_subscriptions ps where ps.member_id = m.id))::int nt
          from m left join c on c.member_id = m.id left join s on s.member_id = m.id
                 left join h on h.member_id = m.id left join p on p.member_id = m.id)
  select id, name, ci, ev, sc, ch, pr, nt, (ci + 2 * ev + sc + ch + pr + nt) pts,
         dense_rank() over (order by ci + 2 * ev + sc + ch + pr + nt desc)::int
    from t where auth.uid() is not null
   order by ci + 2 * ev + sc + ch + pr + nt desc, name;
$function$
;
grant execute on function public.participation_ranking(date, text, date) to authenticated;

-- ===== ranking-oficial-nivel-desafio.sql =====
-- Ranking oficial: pontos pelo nível com que o aluno FECHOU o mês nos desafios
-- (💎 Diamante 4 · 🥇 Ouro 3 · 🥈 Prata 2 · 🥉 Bronze 1) — coluna md.
-- Também passa a contar os desafios completos de meses já fechados (challenge_results),
-- porque os lançamentos desses meses são apagados na limpeza da madrugada.
drop function if exists public.participation_ranking(date, text, date);
CREATE OR REPLACE FUNCTION public.participation_ranking(p_from date DEFAULT NULL::date, p_sex text DEFAULT NULL::text, p_to date DEFAULT NULL::date)
 RETURNS TABLE(member_id uuid, name text, ci integer, ev integer, sc integer, ch integer, pr integer, nt integer, md integer, pts integer, pos integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with today as (select (now() at time zone 'America/Sao_Paulo')::date d),
  evd as (select distinct event_date d from news where event_date is not null),
  m as (select id, name from members where active and (p_sex is null or sex = p_sex)),
  cc as (select c.member_id, c.date, exists (select 1 from evd where evd.d = c.date) is_ev
           from checkins c, today
          where c.date <= today.d and not c.no_show and (p_from is null or c.date >= p_from) and (p_to is null or c.date <= p_to)),
  c as (select member_id, count(*) filter (where not is_ev and extract(isodow from date) <= 5)::int n,
               count(*) filter (where is_ev)::int e from cc group by 1),
  s as (select r.member_id, count(*)::int n from wod_results r join wods w on w.id = r.wod_id
         where (p_from is null or w.date >= p_from) and (p_to is null or w.date <= p_to) group by 1),
  days as (select e.challenge_id, e.member_id, e.date, sum(e.amount) tot
             from challenge_entries e where e.status = 'ok' group by 1, 2, 3),
  done as (select d.member_id, d.challenge_id, min(d.date) dt from days d join challenges x on x.id = d.challenge_id
            where d.tot >= x.goal group by 1, 2),
  cr as (select r.member_id, r.done, r.total from challenge_results r
          where (p_from is null or r.end_date >= p_from) and (p_to is null or r.end_date <= p_to)),
  h as (select u.member_id, sum(u.n)::int n from (
          select d.member_id, count(*) n from done d
           where (p_from is null or d.dt >= p_from) and (p_to is null or d.dt <= p_to)
             and not exists (select 1 from challenge_results r join challenges x on x.start_date = r.start_date
                              where x.id = d.challenge_id and r.member_id = d.member_id)
           group by 1
          union all select cr.member_id, cr.done from cr) u group by 1),
  lv as (select cr.member_id, sum(case when cr.done <= 0 then 0
                                    when cr.done >= greatest(1, ceil(cr.total * 0.9)) then 4
                                    when cr.done >= greatest(1, ceil(cr.total * 0.7)) then 3
                                    when cr.done >= greatest(1, ceil(cr.total * 0.5)) then 2
                                    when cr.done >= greatest(1, ceil(cr.total * 0.3)) then 1 else 0 end)::int n
           from cr group by 1),
  p as (select r.member_id, count(*)::int n from pr_results r join pr_events e on e.id = r.event_id
         where (p_from is null or e.date >= p_from) and (p_to is null or e.date <= p_to) group by 1),
  t as (select m.id, m.name, coalesce(c.n, 0) ci, coalesce(c.e, 0) ev, coalesce(s.n, 0) sc, coalesce(h.n, 0) ch, coalesce(p.n, 0) pr,
                (exists (select 1 from push_subscriptions ps where ps.member_id = m.id))::int nt, coalesce(lv.n, 0) md
          from m left join c on c.member_id = m.id left join s on s.member_id = m.id
                 left join h on h.member_id = m.id left join p on p.member_id = m.id left join lv on lv.member_id = m.id)
  select id, name, ci, ev, sc, ch, pr, nt, md, (ci + 2 * ev + sc + ch + pr + nt + md) pts,
         dense_rank() over (order by ci + 2 * ev + sc + ch + pr + nt + md desc)::int
    from t where auth.uid() is not null
   order by ci + 2 * ev + sc + ch + pr + nt + md desc, name;
$function$
;
grant execute on function public.participation_ranking(date, text, date) to authenticated;

-- ===== checkin-21h-vespera.sql =====
-- Check-in abre às 21h do dia anterior à aula
CREATE OR REPLACE FUNCTION public.do_checkin(p_date date, p_time text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_member uuid := my_member_id(); v_now timestamp := now() at time zone 'America/Sao_Paulo'; v_cap int; v_note text;
begin
  if v_member is null then raise exception 'Faça login primeiro'; end if;
  if exists (select 1 from members where id = v_member and checkin_blocked) then
    raise exception 'Seu check-in está bloqueado. Entre em contato com o administrador.';
  end if;
  if not member_ok() then
    raise exception 'Sua mensalidade está vencida. Entre em contato com a administração.';
  end if;
  -- abre às 21h do dia anterior (depois que fecha o check-in da última aula)
  if not (p_date = v_now::date or (p_date = v_now::date + 1 and v_now::time >= time '21:00')) then
    raise exception 'O check-in abre às 21h do dia anterior à aula'; end if;
  if p_date + p_time::time - interval '9 minutes' <= v_now then raise exception 'O check-in fecha 10 minutos antes da aula (até %).', to_char(p_time::time - interval '10 minutes', 'HH24:MI'); end if;
  select x.note into v_note from class_exceptions x where x.date = p_date and x.kind = 'closed' and (x.time is null or x.time = p_time) limit 1;
  if found then raise exception '%', 'Não tem aula nesse horário' || coalesce(': ' || nullif(v_note, ''), ''); end if;
  select t.capacity into v_cap from class_times(p_date) t where t.time = p_time;
  if not found then raise exception 'Não há aula nesse horário'; end if;
  if exists (select 1 from checkins c where c.member_id = v_member and c.date = p_date and c.time <> p_time) then
    raise exception 'Só pode 1 check-in por dia: você já marcou a aula das %. Para trocar, cancele antes da aula começar.', (select c.time from checkins c where c.member_id = v_member and c.date = p_date limit 1);
  end if;
  if v_cap is not null and (select count(*) from checkins c where c.date = p_date and c.time = p_time) >= v_cap then
    raise exception 'Aula lotada';
  end if;
  insert into checkins (member_id, date, time) values (v_member, p_date, p_time) on conflict do nothing;
end $function$;

-- ===== aviso-checkin-21h.sql =====
-- Aviso às 21h: check-in do dia seguinte liberado (push_outbox completa com a regra nova)
CREATE OR REPLACE FUNCTION public.push_outbox()
 RETURNS TABLE(member_id uuid, title text, body text, url text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare
  v_now timestamp := now() at time zone 'America/Sao_Paulo';
  v_today date := v_now::date;
  v_h int := extract(hour from v_now);
begin
  create temp table if not exists _o (member_id uuid, kind text, key text, title text, body text, url text) on commit drop;
  truncate _o;

  -- Coach: resumo da aula ~30 min antes
  insert into _o
  select a.id, 'class', v_today || ' ' || s.time, 'Aula das ' || s.time,
         case count(c.id) when 0 then 'Nenhum check-in até agora' when 1 then '1 pessoa confirmada'
              else count(c.id) || ' pessoas confirmadas' end, './#checkin'
  from class_times(v_today) s
  cross join members a
  left join checkins c on c.date = v_today and c.time = s.time
  where a.is_admin and a.active
    and (v_today + s.time::time) - v_now > interval '0' and (v_today + s.time::time) - v_now <= interval '30 minutes'
  group by a.id, s.time;

  -- Coach: aluno voltou depois de 5 dias ou mais sem vir
  insert into _o
  select a.id, 'return', c.id::text, m.name || ' voltou! 💪',
         'Fez check-in para ' || case when c.date = v_today then 'hoje' else to_char(c.date, 'DD/MM') end || ' às ' || c.time
           || ', depois de ' || (c.date - p.last) || ' dias sem vir.', './#checkin'
  from checkins c
  join members m on m.id = c.member_id
  cross join lateral (select max(c2.date) as last from checkins c2 where c2.member_id = c.member_id and c2.date < c.date) p
  cross join members a
  where c.created_at > now() - interval '2 hours' and p.last is not null and c.date - p.last >= 5
    and a.is_admin and a.active and a.id <> m.id;

  -- Aluno: check-in bloqueado manualmente pelo coach (uma vez por bloqueio, das 7h às 22h)
  if v_h between 7 and 22 then
    insert into _o
    select m.id, 'blocked', m.blocked_at::text, 'Seu acesso ao check-in está bloqueado',
           'Sua mensalidade está em dia? Já enviou o comprovante? Se não enviou ou tem qualquer problema, toque aqui e fale com a administração.', './#checkin'
    from members m
    where m.active and not m.is_admin and m.checkin_blocked and m.blocked_at is not null and m.blocked_at > now() - interval '1 day';
  end if;

  if v_h between 9 and 21 then
    -- Aluno: mensalidade (amanhã, hoje e todo dia depois de vencida até pagar)
    insert into _o
    select m.id, 'due', v_today::text,
           case when m.paid_until = v_today + 1 then 'Sua mensalidade vence amanhã'
                when m.paid_until = v_today then 'Sua mensalidade vence hoje'
                else 'Sua mensalidade está vencida' end,
           coalesce((select 'Valor: R$ ' || replace(trim_scale(fee)::text, '.', ',') || '. ' from app_settings where id = 1 and fee is not null), '') ||
           case when m.paid_until >= v_today then 'Faça o pagamento para não perder o acesso ao treino e ao check-in.'
                else 'Sua mensalidade está em dia? Já enviou o comprovante? Se não enviou ou tem qualquer problema, toque aqui e fale com a administração.' end, './'
    from members m
    where m.active and not m.is_admin and m.paid_until is not null and m.paid_until <= v_today + 1;

    -- Aluno: 4 dias sem vir (uma vez por sumiço)
    insert into _o
    select m.id, 'away', l.last::text, 'Faz ' || (v_today - l.last) || ' dias que você não vem',
           'Bora treinar! 💪 Assinado: seu coach', './#checkin'
    from members m
    cross join lateral (select max(c.date) as last from checkins c where c.member_id = m.id) l
    where m.active and not m.is_admin and not m.checkin_blocked
      and l.last is not null and l.last < v_today and v_today - l.last >= 4
      and (m.paid_until is null or m.paid_until >= v_today);
  end if;

  -- Coach: aluno disse que fez um desafio (uma vez por lançamento, das 6h às 22h)
  if v_h between 6 and 22 then
    insert into _o
    select a.id, 'challenge', e.id::text, '🙋 ' || split_part(m.name, ' ', 1) || ' fez um desafio',
           trim_scale(e.amount)::text || ' ' || c.unit || ' de ' || lower(c.title) || '. Toque para confirmar.', './#desafios'
    from challenge_entries e
    join challenges c on c.id = e.challenge_id
    join members m on m.id = e.member_id
    cross join members a
    where e.status = 'pending' and e.created_at > now() - interval '2 hours'
      and a.is_admin and a.active and a.id <> m.id;
  end if;

  -- Coach: aluno pediu para marcar avaliação física (uma vez por pedido, das 6h às 22h)
  if v_h between 6 and 22 then
    insert into _o
    select a.id, 'eval', r.id::text, '📏 ' || split_part(m.name, ' ', 1) || ' quer marcar avaliação física',
           'Toque para ver e chamar no WhatsApp.', './#avaliacao'
    from eval_requests r
    join members m on m.id = r.member_id
    cross join members a
    where r.done_at is null and r.created_at > now() - interval '2 hours'
      and a.is_admin and a.active and a.id <> m.id;
  end if;

  -- Alunos: dia sem aula, aula cancelada ou aula extra lançada pelo coach (avisa uma vez, das 7h às 22h)
  if v_h between 7 and 22 then
    insert into _o
    select m.id, 'xcp', x.id::text,
           case when x.kind = 'extra' then '🆕 Aula extra ' || case when x.date = v_today then 'hoje' when x.date = v_today + 1 then 'amanhã' else 'dia ' || to_char(x.date, 'DD/MM') end || ' às ' || x.time
                when x.time is not null then '⏰ Aula das ' || x.time || ' cancelada ' || case when x.date = v_today then 'hoje' when x.date = v_today + 1 then 'amanhã' else 'dia ' || to_char(x.date, 'DD/MM') end
                else '😴 ' || case when x.date = v_today then 'Hoje' when x.date = v_today + 1 then 'Amanhã' else 'Dia ' || to_char(x.date, 'DD/MM') end || ' não tem aula' end,
           coalesce(nullif(x.note, ''), case when x.kind = 'extra' then 'Faça seu check-in no app 💪' else 'Programe seu treino 💪' end), './#checkin'
    from class_exceptions x
    cross join members m
    where x.notify and x.date >= v_today and x.created_at > now() - interval '12 hours'
      and m.active and not m.is_admin;
  end if;

  -- Alunos: na véspera (ao meio-dia), se amanhã não tem aula ou tem poucas aulas (ex.: domingo, sábado só às 9h). Liga/desliga em Horários.
  if v_h between 12 and 14 and coalesce((select notify_eve from app_settings where id = 1), false)
     and not exists (select 1 from class_exceptions x where x.notify and x.date = v_today + 1 and x.created_at > now() - interval '36 hours') then
    insert into _o
    select m.id, 'eve', (v_today + 1)::text,
           case when t.n = 0 then '😴 Amanhã não tem aula' else '📅 Amanhã só tem aula às ' || t.times end,
           coalesce((select nullif(x.note, '') from class_exceptions x where x.date = v_today + 1 and x.kind = 'closed' and x.time is null limit 1),
                    case when t.n = 0 then 'Descanse e volte com tudo 💪' else 'Faça seu check-in no app 💪' end), './#checkin'
    from (select count(*) n, string_agg(time, ' e ' order by time) times from class_times(v_today + 1)) t
    cross join members m
    where t.n <= 2 and t.n < (select count(*) from class_times(v_today))
      and m.active and not m.is_admin;
  end if;

  -- Alunos: lembrete de check-in às 6h, ao meio-dia e às 18h30 (só em dia com aula pela frente e para quem ainda não fez check-in hoje)
  if v_h in (6, 12) or v_now::time >= '18:30' and v_h = 18 then
    insert into _o
    select m.id, 'ci' || v_h, v_today::text,
           case v_h when 6 then '☀️ Bom dia! Já fez seu check-in?' when 12 then '⏰ Não esquece do check-in!' else '🌙 Ainda dá tempo de treinar hoje!' end,
           case v_h when 6 then 'Garanta sua vaga no treino de hoje: faça o check-in no app até 10 minutos antes da aula. 💪'
                    when 12 then 'Vai treinar hoje? Faça o check-in no app até 10 minutos antes da aula. 💪'
                    else 'Ainda tem aula hoje à noite. Faça o check-in no app até 10 minutos antes da aula. 💪' end, './#checkin'
    from members m
    where m.active and not m.is_admin and not m.checkin_blocked
      and (m.paid_until is null or pay_grace_until(m.paid_until) >= v_today)
      and exists (select 1 from class_times(v_today) s where (v_today + s.time::time) - v_now > interval '10 minutes')
      and not exists (select 1 from checkins c where c.member_id = m.id and c.date = v_today);
  end if;


  -- Alunos: às 21h avisa que o check-in de amanhã já está liberado (só se amanhã tem aula e a pessoa ainda não marcou)
  if v_h = 21 then
    insert into _o
    select m.id, 'ci21', (v_today + 1)::text, '🌙 Check-in de amanhã liberado!',
           'Já dá para garantir sua vaga no treino de amanhã. Faça o check-in no app. 💪', './#checkin'
    from members m
    where m.active and not m.is_admin and not m.checkin_blocked
      and (m.paid_until is null or pay_grace_until(m.paid_until) >= v_today + 1)
      and exists (select 1 from class_times(v_today + 1))
      and not exists (select 1 from checkins c where c.member_id = m.id and c.date = v_today + 1);
  end if;

  return query
  with novos as (
    insert into push_log (member_id, kind, key)
    select distinct o.member_id, o.kind, o.key from _o o
    where exists (select 1 from push_subscriptions s where s.member_id = o.member_id)
    on conflict do nothing
    returning push_log.member_id, push_log.kind, push_log.key
  )
  select o.member_id, o.title, o.body, o.url from _o o join novos n on n.member_id = o.member_id and n.kind = o.kind and n.key = o.key;
end $function$;

-- ===== aviso-treino-lancado.sql =====
-- Aviso "treino lançado" quando o treino fica visível para os alunos (push_outbox completa com a regra nova)
CREATE OR REPLACE FUNCTION public.push_outbox()
 RETURNS TABLE(member_id uuid, title text, body text, url text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare
  v_now timestamp := now() at time zone 'America/Sao_Paulo';
  v_today date := v_now::date;
  v_h int := extract(hour from v_now);
begin
  create temp table if not exists _o (member_id uuid, kind text, key text, title text, body text, url text) on commit drop;
  truncate _o;

  -- Coach: resumo da aula ~30 min antes
  insert into _o
  select a.id, 'class', v_today || ' ' || s.time, 'Aula das ' || s.time,
         case count(c.id) when 0 then 'Nenhum check-in até agora' when 1 then '1 pessoa confirmada'
              else count(c.id) || ' pessoas confirmadas' end, './#checkin'
  from class_times(v_today) s
  cross join members a
  left join checkins c on c.date = v_today and c.time = s.time
  where a.is_admin and a.active
    and (v_today + s.time::time) - v_now > interval '0' and (v_today + s.time::time) - v_now <= interval '30 minutes'
  group by a.id, s.time;

  -- Coach: aluno voltou depois de 5 dias ou mais sem vir
  insert into _o
  select a.id, 'return', c.id::text, m.name || ' voltou! 💪',
         'Fez check-in para ' || case when c.date = v_today then 'hoje' else to_char(c.date, 'DD/MM') end || ' às ' || c.time
           || ', depois de ' || (c.date - p.last) || ' dias sem vir.', './#checkin'
  from checkins c
  join members m on m.id = c.member_id
  cross join lateral (select max(c2.date) as last from checkins c2 where c2.member_id = c.member_id and c2.date < c.date) p
  cross join members a
  where c.created_at > now() - interval '2 hours' and p.last is not null and c.date - p.last >= 5
    and a.is_admin and a.active and a.id <> m.id;

  -- Aluno: check-in bloqueado manualmente pelo coach (uma vez por bloqueio, das 7h às 22h)
  if v_h between 7 and 22 then
    insert into _o
    select m.id, 'blocked', m.blocked_at::text, 'Seu acesso ao check-in está bloqueado',
           'Sua mensalidade está em dia? Já enviou o comprovante? Se não enviou ou tem qualquer problema, toque aqui e fale com a administração.', './#checkin'
    from members m
    where m.active and not m.is_admin and m.checkin_blocked and m.blocked_at is not null and m.blocked_at > now() - interval '1 day';
  end if;

  if v_h between 9 and 21 then
    -- Aluno: mensalidade (amanhã, hoje e todo dia depois de vencida até pagar)
    insert into _o
    select m.id, 'due', v_today::text,
           case when m.paid_until = v_today + 1 then 'Sua mensalidade vence amanhã'
                when m.paid_until = v_today then 'Sua mensalidade vence hoje'
                else 'Sua mensalidade está vencida' end,
           coalesce((select 'Valor: R$ ' || replace(trim_scale(fee)::text, '.', ',') || '. ' from app_settings where id = 1 and fee is not null), '') ||
           case when m.paid_until >= v_today then 'Faça o pagamento para não perder o acesso ao treino e ao check-in.'
                else 'Sua mensalidade está em dia? Já enviou o comprovante? Se não enviou ou tem qualquer problema, toque aqui e fale com a administração.' end, './'
    from members m
    where m.active and not m.is_admin and m.paid_until is not null and m.paid_until <= v_today + 1;

    -- Aluno: 4 dias sem vir (uma vez por sumiço)
    insert into _o
    select m.id, 'away', l.last::text, 'Faz ' || (v_today - l.last) || ' dias que você não vem',
           'Bora treinar! 💪 Assinado: seu coach', './#checkin'
    from members m
    cross join lateral (select max(c.date) as last from checkins c where c.member_id = m.id) l
    where m.active and not m.is_admin and not m.checkin_blocked
      and l.last is not null and l.last < v_today and v_today - l.last >= 4
      and (m.paid_until is null or m.paid_until >= v_today);
  end if;

  -- Coach: aluno disse que fez um desafio (uma vez por lançamento, das 6h às 22h)
  if v_h between 6 and 22 then
    insert into _o
    select a.id, 'challenge', e.id::text, '🙋 ' || split_part(m.name, ' ', 1) || ' fez um desafio',
           trim_scale(e.amount)::text || ' ' || c.unit || ' de ' || lower(c.title) || '. Toque para confirmar.', './#desafios'
    from challenge_entries e
    join challenges c on c.id = e.challenge_id
    join members m on m.id = e.member_id
    cross join members a
    where e.status = 'pending' and e.created_at > now() - interval '2 hours'
      and a.is_admin and a.active and a.id <> m.id;
  end if;

  -- Coach: aluno pediu para marcar avaliação física (uma vez por pedido, das 6h às 22h)
  if v_h between 6 and 22 then
    insert into _o
    select a.id, 'eval', r.id::text, '📏 ' || split_part(m.name, ' ', 1) || ' quer marcar avaliação física',
           'Toque para ver e chamar no WhatsApp.', './#avaliacao'
    from eval_requests r
    join members m on m.id = r.member_id
    cross join members a
    where r.done_at is null and r.created_at > now() - interval '2 hours'
      and a.is_admin and a.active and a.id <> m.id;
  end if;

  -- Alunos: dia sem aula, aula cancelada ou aula extra lançada pelo coach (avisa uma vez, das 7h às 22h)
  if v_h between 7 and 22 then
    insert into _o
    select m.id, 'xcp', x.id::text,
           case when x.kind = 'extra' then '🆕 Aula extra ' || case when x.date = v_today then 'hoje' when x.date = v_today + 1 then 'amanhã' else 'dia ' || to_char(x.date, 'DD/MM') end || ' às ' || x.time
                when x.time is not null then '⏰ Aula das ' || x.time || ' cancelada ' || case when x.date = v_today then 'hoje' when x.date = v_today + 1 then 'amanhã' else 'dia ' || to_char(x.date, 'DD/MM') end
                else '😴 ' || case when x.date = v_today then 'Hoje' when x.date = v_today + 1 then 'Amanhã' else 'Dia ' || to_char(x.date, 'DD/MM') end || ' não tem aula' end,
           coalesce(nullif(x.note, ''), case when x.kind = 'extra' then 'Faça seu check-in no app 💪' else 'Programe seu treino 💪' end), './#checkin'
    from class_exceptions x
    cross join members m
    where x.notify and x.date >= v_today and x.created_at > now() - interval '12 hours'
      and m.active and not m.is_admin;
  end if;

  -- Alunos: na véspera (ao meio-dia), se amanhã não tem aula ou tem poucas aulas (ex.: domingo, sábado só às 9h). Liga/desliga em Horários.
  if v_h between 12 and 14 and coalesce((select notify_eve from app_settings where id = 1), false)
     and not exists (select 1 from class_exceptions x where x.notify and x.date = v_today + 1 and x.created_at > now() - interval '36 hours') then
    insert into _o
    select m.id, 'eve', (v_today + 1)::text,
           case when t.n = 0 then '😴 Amanhã não tem aula' else '📅 Amanhã só tem aula às ' || t.times end,
           coalesce((select nullif(x.note, '') from class_exceptions x where x.date = v_today + 1 and x.kind = 'closed' and x.time is null limit 1),
                    case when t.n = 0 then 'Descanse e volte com tudo 💪' else 'Faça seu check-in no app 💪' end), './#checkin'
    from (select count(*) n, string_agg(time, ' e ' order by time) times from class_times(v_today + 1)) t
    cross join members m
    where t.n <= 2 and t.n < (select count(*) from class_times(v_today))
      and m.active and not m.is_admin;
  end if;

  -- Alunos: lembrete de check-in às 6h, ao meio-dia e às 18h30 (só em dia com aula pela frente e para quem ainda não fez check-in hoje)
  if v_h in (6, 12) or v_now::time >= '18:30' and v_h = 18 then
    insert into _o
    select m.id, 'ci' || v_h, v_today::text,
           case v_h when 6 then '☀️ Bom dia! Já fez seu check-in?' when 12 then '⏰ Não esquece do check-in!' else '🌙 Ainda dá tempo de treinar hoje!' end,
           case v_h when 6 then 'Garanta sua vaga no treino de hoje: faça o check-in no app até 10 minutos antes da aula. 💪'
                    when 12 then 'Vai treinar hoje? Faça o check-in no app até 10 minutos antes da aula. 💪'
                    else 'Ainda tem aula hoje à noite. Faça o check-in no app até 10 minutos antes da aula. 💪' end, './#checkin'
    from members m
    where m.active and not m.is_admin and not m.checkin_blocked
      and (m.paid_until is null or pay_grace_until(m.paid_until) >= v_today)
      and exists (select 1 from class_times(v_today) s where (v_today + s.time::time) - v_now > interval '10 minutes')
      and not exists (select 1 from checkins c where c.member_id = m.id and c.date = v_today);
  end if;


  -- Alunos: às 21h avisa que o check-in de amanhã já está liberado (só se amanhã tem aula e a pessoa ainda não marcou)
  if v_h = 21 then
    insert into _o
    select m.id, 'ci21', (v_today + 1)::text, '🌙 Check-in de amanhã liberado!',
           'Já dá para garantir sua vaga no treino de amanhã. Faça o check-in no app. 💪', './#checkin'
    from members m
    where m.active and not m.is_admin and not m.checkin_blocked
      and (m.paid_until is null or pay_grace_until(m.paid_until) >= v_today + 1)
      and exists (select 1 from class_times(v_today + 1))
      and not exists (select 1 from checkins c where c.member_id = m.id and c.date = v_today + 1);
  end if;


  -- Alunos: "treino lançado" quando o treino fica visível (23h da véspera). Se o coach lançar depois das 23h,
  -- o aviso sai no dia, das 5h às 20h. Aproveita e lembra do check-in para quem ainda não marcou.
  if v_now::time >= time '23:00' or (v_now::time >= time '05:00' and v_now::time < time '20:00') then
    insert into _o
    select m.id, 'wod', w.date::text,
           case when w.date > v_today then '🏋️ Treino de amanhã lançado!' else '🏋️ Treino de hoje lançado!' end,
           case when exists (select 1 from checkins c where c.member_id = m.id and c.date = w.date)
                then 'Vem ver o que te espera. Seu check-in já está feito. 💪'
                else 'Vem ver o que te espera e já aproveita para fazer seu check-in. 💪' end,
           './'
    from (select distinct x.date from wods x
           where (v_now::time >= time '23:00' and x.date = v_today + 1)
              or (v_now::time < time '23:00' and x.date = v_today and x.created_at at time zone 'America/Sao_Paulo' >= (v_today - 1) + time '23:00')) w
    join members m on m.active and not m.is_admin
     and (m.paid_until is null or pay_grace_until(m.paid_until) >= w.date)
    where exists (select 1 from class_times(w.date));
  end if;

  return query
  with novos as (
    insert into push_log (member_id, kind, key)
    select distinct o.member_id, o.kind, o.key from _o o
    where exists (select 1 from push_subscriptions s where s.member_id = o.member_id)
    on conflict do nothing
    returning push_log.member_id, push_log.kind, push_log.key
  )
  select o.member_id, o.title, o.body, o.url from _o o join novos n on n.member_id = o.member_id and n.kind = o.kind and n.key = o.key;
end $function$;

-- ===== uso-do-app.sql =====
-- Uso do app: quantas vezes cada aluno entra por dia (no máximo 1 registro por hora, por aparelho).
-- Uma linha por aluno por dia: ~90 alunos × 365 dias ≈ 33 mil linhas/ano (bem pouco espaço).
create table if not exists public.app_usage (
  member_id uuid not null references public.members(id) on delete cascade,
  date date not null,
  opens int not null default 1,
  primary key (member_id, date)
);
alter table public.app_usage enable row level security;
drop policy if exists adm on public.app_usage;
create policy adm on public.app_usage for select using (is_admin());
grant select on public.app_usage to authenticated;

CREATE OR REPLACE FUNCTION public.touch_seen()
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  update members set last_seen_at = now() where user_id = auth.uid();
  insert into app_usage (member_id, date)
  select id, (now() at time zone 'America/Sao_Paulo')::date from members where user_id = auth.uid()
  on conflict (member_id, date) do update set opens = app_usage.opens + 1;
  -- guarda só o último ano
  delete from app_usage where date < (now() at time zone 'America/Sao_Paulo')::date - 400;
$function$;

-- ===== experimental-cancelar.sql =====
-- Aula experimental cancelada pelo coach: sai do check-in, continua no histórico
alter table public.trials add column if not exists canceled boolean not null default false;
-- Histórico dos cancelamentos
alter table public.trials add column if not exists cancels jsonb not null default '[]'::jsonb;

-- ===== aviso-antes-da-aula.sql =====
-- Aviso ~15 min antes da aula: com quantas pessoas o aluno vai treinar (push_outbox completa)
CREATE OR REPLACE FUNCTION public.push_outbox()
 RETURNS TABLE(member_id uuid, title text, body text, url text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare
  v_now timestamp := now() at time zone 'America/Sao_Paulo';
  v_today date := v_now::date;
  v_h int := extract(hour from v_now);
begin
  create temp table if not exists _o (member_id uuid, kind text, key text, title text, body text, url text) on commit drop;
  truncate _o;

  -- Coach: resumo da aula ~30 min antes
  insert into _o
  select a.id, 'class', v_today || ' ' || s.time, 'Aula das ' || s.time,
         case count(c.id) when 0 then 'Nenhum check-in até agora' when 1 then '1 pessoa confirmada'
              else count(c.id) || ' pessoas confirmadas' end, './#checkin'
  from class_times(v_today) s
  cross join members a
  left join checkins c on c.date = v_today and c.time = s.time
  where a.is_admin and a.active
    and (v_today + s.time::time) - v_now > interval '0' and (v_today + s.time::time) - v_now <= interval '30 minutes'
  group by a.id, s.time;

  -- Coach: aluno voltou depois de 5 dias ou mais sem vir
  insert into _o
  select a.id, 'return', c.id::text, m.name || ' voltou! 💪',
         'Fez check-in para ' || case when c.date = v_today then 'hoje' else to_char(c.date, 'DD/MM') end || ' às ' || c.time
           || ', depois de ' || (c.date - p.last) || ' dias sem vir.', './#checkin'
  from checkins c
  join members m on m.id = c.member_id
  cross join lateral (select max(c2.date) as last from checkins c2 where c2.member_id = c.member_id and c2.date < c.date) p
  cross join members a
  where c.created_at > now() - interval '2 hours' and p.last is not null and c.date - p.last >= 5
    and a.is_admin and a.active and a.id <> m.id;

  -- Aluno: check-in bloqueado manualmente pelo coach (uma vez por bloqueio, das 7h às 22h)
  if v_h between 7 and 22 then
    insert into _o
    select m.id, 'blocked', m.blocked_at::text, 'Seu acesso ao check-in está bloqueado',
           'Sua mensalidade está em dia? Já enviou o comprovante? Se não enviou ou tem qualquer problema, toque aqui e fale com a administração.', './#checkin'
    from members m
    where m.active and not m.is_admin and m.checkin_blocked and m.blocked_at is not null and m.blocked_at > now() - interval '1 day';
  end if;

  if v_h between 9 and 21 then
    -- Aluno: mensalidade (amanhã, hoje e todo dia depois de vencida até pagar)
    insert into _o
    select m.id, 'due', v_today::text,
           case when m.paid_until = v_today + 1 then 'Sua mensalidade vence amanhã'
                when m.paid_until = v_today then 'Sua mensalidade vence hoje'
                else 'Sua mensalidade está vencida' end,
           coalesce((select 'Valor: R$ ' || replace(trim_scale(fee)::text, '.', ',') || '. ' from app_settings where id = 1 and fee is not null), '') ||
           case when m.paid_until >= v_today then 'Faça o pagamento para não perder o acesso ao treino e ao check-in.'
                else 'Sua mensalidade está em dia? Já enviou o comprovante? Se não enviou ou tem qualquer problema, toque aqui e fale com a administração.' end, './'
    from members m
    where m.active and not m.is_admin and m.paid_until is not null and m.paid_until <= v_today + 1;

    -- Aluno: 4 dias sem vir (uma vez por sumiço)
    insert into _o
    select m.id, 'away', l.last::text, 'Faz ' || (v_today - l.last) || ' dias que você não vem',
           'Bora treinar! 💪 Assinado: seu coach', './#checkin'
    from members m
    cross join lateral (select max(c.date) as last from checkins c where c.member_id = m.id) l
    where m.active and not m.is_admin and not m.checkin_blocked
      and l.last is not null and l.last < v_today and v_today - l.last >= 4
      and (m.paid_until is null or m.paid_until >= v_today);
  end if;

  -- Coach: aluno disse que fez um desafio (uma vez por lançamento, das 6h às 22h)
  if v_h between 6 and 22 then
    insert into _o
    select a.id, 'challenge', e.id::text, '🙋 ' || split_part(m.name, ' ', 1) || ' fez um desafio',
           trim_scale(e.amount)::text || ' ' || c.unit || ' de ' || lower(c.title) || '. Toque para confirmar.', './#desafios'
    from challenge_entries e
    join challenges c on c.id = e.challenge_id
    join members m on m.id = e.member_id
    cross join members a
    where e.status = 'pending' and e.created_at > now() - interval '2 hours'
      and a.is_admin and a.active and a.id <> m.id;
  end if;

  -- Coach: aluno pediu para marcar avaliação física (uma vez por pedido, das 6h às 22h)
  if v_h between 6 and 22 then
    insert into _o
    select a.id, 'eval', r.id::text, '📏 ' || split_part(m.name, ' ', 1) || ' quer marcar avaliação física',
           'Toque para ver e chamar no WhatsApp.', './#avaliacao'
    from eval_requests r
    join members m on m.id = r.member_id
    cross join members a
    where r.done_at is null and r.created_at > now() - interval '2 hours'
      and a.is_admin and a.active and a.id <> m.id;
  end if;

  -- Alunos: dia sem aula, aula cancelada ou aula extra lançada pelo coach (avisa uma vez, das 7h às 22h)
  if v_h between 7 and 22 then
    insert into _o
    select m.id, 'xcp', x.id::text,
           case when x.kind = 'extra' then '🆕 Aula extra ' || case when x.date = v_today then 'hoje' when x.date = v_today + 1 then 'amanhã' else 'dia ' || to_char(x.date, 'DD/MM') end || ' às ' || x.time
                when x.time is not null then '⏰ Aula das ' || x.time || ' cancelada ' || case when x.date = v_today then 'hoje' when x.date = v_today + 1 then 'amanhã' else 'dia ' || to_char(x.date, 'DD/MM') end
                else '😴 ' || case when x.date = v_today then 'Hoje' when x.date = v_today + 1 then 'Amanhã' else 'Dia ' || to_char(x.date, 'DD/MM') end || ' não tem aula' end,
           coalesce(nullif(x.note, ''), case when x.kind = 'extra' then 'Faça seu check-in no app 💪' else 'Programe seu treino 💪' end), './#checkin'
    from class_exceptions x
    cross join members m
    where x.notify and x.date >= v_today and x.created_at > now() - interval '12 hours'
      and m.active and not m.is_admin;
  end if;

  -- Alunos: na véspera (ao meio-dia), se amanhã não tem aula ou tem poucas aulas (ex.: domingo, sábado só às 9h). Liga/desliga em Horários.
  if v_h between 12 and 14 and coalesce((select notify_eve from app_settings where id = 1), false)
     and not exists (select 1 from class_exceptions x where x.notify and x.date = v_today + 1 and x.created_at > now() - interval '36 hours') then
    insert into _o
    select m.id, 'eve', (v_today + 1)::text,
           case when t.n = 0 then '😴 Amanhã não tem aula' else '📅 Amanhã só tem aula às ' || t.times end,
           coalesce((select nullif(x.note, '') from class_exceptions x where x.date = v_today + 1 and x.kind = 'closed' and x.time is null limit 1),
                    case when t.n = 0 then 'Descanse e volte com tudo 💪' else 'Faça seu check-in no app 💪' end), './#checkin'
    from (select count(*) n, string_agg(time, ' e ' order by time) times from class_times(v_today + 1)) t
    cross join members m
    where t.n <= 2 and t.n < (select count(*) from class_times(v_today))
      and m.active and not m.is_admin;
  end if;

  -- Alunos: lembrete de check-in às 6h, ao meio-dia e às 18h30 (só em dia com aula pela frente e para quem ainda não fez check-in hoje)
  if v_h in (6, 12) or v_now::time >= '18:30' and v_h = 18 then
    insert into _o
    select m.id, 'ci' || v_h, v_today::text,
           case v_h when 6 then '☀️ Bom dia! Já fez seu check-in?' when 12 then '⏰ Não esquece do check-in!' else '🌙 Ainda dá tempo de treinar hoje!' end,
           case v_h when 6 then 'Garanta sua vaga no treino de hoje: faça o check-in no app até 10 minutos antes da aula. 💪'
                    when 12 then 'Vai treinar hoje? Faça o check-in no app até 10 minutos antes da aula. 💪'
                    else 'Ainda tem aula hoje à noite. Faça o check-in no app até 10 minutos antes da aula. 💪' end, './#checkin'
    from members m
    where m.active and not m.is_admin and not m.checkin_blocked
      and (m.paid_until is null or pay_grace_until(m.paid_until) >= v_today)
      and exists (select 1 from class_times(v_today) s where (v_today + s.time::time) - v_now > interval '10 minutes')
      and not exists (select 1 from checkins c where c.member_id = m.id and c.date = v_today);
  end if;


  -- Alunos: às 21h avisa que o check-in de amanhã já está liberado (só se amanhã tem aula e a pessoa ainda não marcou)
  if v_h = 21 then
    insert into _o
    select m.id, 'ci21', (v_today + 1)::text, '🌙 Check-in de amanhã liberado!',
           'Já dá para garantir sua vaga no treino de amanhã. Faça o check-in no app. 💪', './#checkin'
    from members m
    where m.active and not m.is_admin and not m.checkin_blocked
      and (m.paid_until is null or pay_grace_until(m.paid_until) >= v_today + 1)
      and exists (select 1 from class_times(v_today + 1))
      and not exists (select 1 from checkins c where c.member_id = m.id and c.date = v_today + 1);
  end if;


  -- Alunos: "treino lançado" quando o treino fica visível (23h da véspera). Se o coach lançar depois das 23h,
  -- o aviso sai no dia, das 5h às 20h. Aproveita e lembra do check-in para quem ainda não marcou.
  if v_now::time >= time '23:00' or (v_now::time >= time '05:00' and v_now::time < time '20:00') then
    insert into _o
    select m.id, 'wod', w.date::text,
           case when w.date > v_today then '🏋️ Treino de amanhã lançado!' else '🏋️ Treino de hoje lançado!' end,
           case when exists (select 1 from checkins c where c.member_id = m.id and c.date = w.date)
                then 'Vem ver o que te espera. Seu check-in já está feito. 💪'
                else 'Vem ver o que te espera e já aproveita para fazer seu check-in. 💪' end,
           './'
    from (select distinct x.date from wods x
           where (v_now::time >= time '23:00' and x.date = v_today + 1)
              or (v_now::time < time '23:00' and x.date = v_today and x.created_at at time zone 'America/Sao_Paulo' >= (v_today - 1) + time '23:00')) w
    join members m on m.active and not m.is_admin
     and (m.paid_until is null or pay_grace_until(m.paid_until) >= w.date)
    where exists (select 1 from class_times(w.date));
  end if;


  -- Alunos: ~15 min antes da aula, quem fez check-in recebe com quantas pessoas vai treinar
  insert into _o
  select c.member_id, 'pre', v_today || ' ' || s.time, '⏰ Treino das ' || s.time || ' daqui a pouco!',
         case when coalesce(cardinality(o.a), 0) = 0 then 'Hoje é treino exclusivo: só você e o coach. Bora! 💪'
              else 'Hoje você treina com mais ' || cardinality(o.a) || case when cardinality(o.a) = 1 then ' pessoa: ' else ' pessoas: ' end
                   || case when cardinality(o.a) = 1 then o.a[1] when cardinality(o.a) <= 3 then array_to_string(o.a[1:cardinality(o.a) - 1], ', ') || ' e ' || o.a[cardinality(o.a)]
                           else array_to_string(o.a[1:3], ', ') || ' e mais ' || (cardinality(o.a) - 3) end || '. Bora! 💪' end, './#checkin'
  from class_times(v_today) s
  join checkins c on c.date = v_today and c.time = s.time and not c.no_show
  join members me on me.id = c.member_id and me.active and not me.is_admin
  cross join lateral (
    select array_agg(x.nm order by x.nm) a from (
      select split_part(m2.name, ' ', 1) nm from checkins c2 join members m2 on m2.id = c2.member_id
       where c2.date = v_today and c2.time = s.time and not c2.no_show and c2.member_id <> c.member_id
      union all
      select split_part(t2.name, ' ', 1) from trials t2 where t2.trial_date = v_today and t2.time = s.time and not t2.canceled) x
  ) o
  where (v_today + s.time::time) - v_now > interval '9 minutes' and (v_today + s.time::time) - v_now <= interval '16 minutes';

  return query
  with novos as (
    insert into push_log (member_id, kind, key)
    select distinct o.member_id, o.kind, o.key from _o o
    where exists (select 1 from push_subscriptions s where s.member_id = o.member_id)
    on conflict do nothing
    returning push_log.member_id, push_log.kind, push_log.key
  )
  select o.member_id, o.title, o.body, o.url from _o o join novos n on n.member_id = o.member_id and n.kind = o.kind and n.key = o.key;
end $function$;

-- Aviso ~15 min antes da aula: com quantas pessoas o aluno vai treinar, só o número (push_outbox completa)
CREATE OR REPLACE FUNCTION public.push_outbox()
 RETURNS TABLE(member_id uuid, title text, body text, url text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare
  v_now timestamp := now() at time zone 'America/Sao_Paulo';
  v_today date := v_now::date;
  v_h int := extract(hour from v_now);
begin
  create temp table if not exists _o (member_id uuid, kind text, key text, title text, body text, url text) on commit drop;
  truncate _o;

  -- Coach: resumo da aula ~30 min antes
  insert into _o
  select a.id, 'class', v_today || ' ' || s.time, 'Aula das ' || s.time,
         case count(c.id) when 0 then 'Nenhum check-in até agora' when 1 then '1 pessoa confirmada'
              else count(c.id) || ' pessoas confirmadas' end, './#checkin'
  from class_times(v_today) s
  cross join members a
  left join checkins c on c.date = v_today and c.time = s.time
  where a.is_admin and a.active
    and (v_today + s.time::time) - v_now > interval '0' and (v_today + s.time::time) - v_now <= interval '30 minutes'
  group by a.id, s.time;

  -- Coach: aluno voltou depois de 5 dias ou mais sem vir
  insert into _o
  select a.id, 'return', c.id::text, m.name || ' voltou! 💪',
         'Fez check-in para ' || case when c.date = v_today then 'hoje' else to_char(c.date, 'DD/MM') end || ' às ' || c.time
           || ', depois de ' || (c.date - p.last) || ' dias sem vir.', './#checkin'
  from checkins c
  join members m on m.id = c.member_id
  cross join lateral (select max(c2.date) as last from checkins c2 where c2.member_id = c.member_id and c2.date < c.date) p
  cross join members a
  where c.created_at > now() - interval '2 hours' and p.last is not null and c.date - p.last >= 5
    and a.is_admin and a.active and a.id <> m.id;

  -- Aluno: check-in bloqueado manualmente pelo coach (uma vez por bloqueio, das 7h às 22h)
  if v_h between 7 and 22 then
    insert into _o
    select m.id, 'blocked', m.blocked_at::text, 'Seu acesso ao check-in está bloqueado',
           'Sua mensalidade está em dia? Já enviou o comprovante? Se não enviou ou tem qualquer problema, toque aqui e fale com a administração.', './#checkin'
    from members m
    where m.active and not m.is_admin and m.checkin_blocked and m.blocked_at is not null and m.blocked_at > now() - interval '1 day';
  end if;

  if v_h between 9 and 21 then
    -- Aluno: mensalidade (amanhã, hoje e todo dia depois de vencida até pagar)
    insert into _o
    select m.id, 'due', v_today::text,
           case when m.paid_until = v_today + 1 then 'Sua mensalidade vence amanhã'
                when m.paid_until = v_today then 'Sua mensalidade vence hoje'
                else 'Sua mensalidade está vencida' end,
           coalesce((select 'Valor: R$ ' || replace(trim_scale(fee)::text, '.', ',') || '. ' from app_settings where id = 1 and fee is not null), '') ||
           case when m.paid_until >= v_today then 'Faça o pagamento para não perder o acesso ao treino e ao check-in.'
                else 'Sua mensalidade está em dia? Já enviou o comprovante? Se não enviou ou tem qualquer problema, toque aqui e fale com a administração.' end, './'
    from members m
    where m.active and not m.is_admin and m.paid_until is not null and m.paid_until <= v_today + 1;

    -- Aluno: 4 dias sem vir (uma vez por sumiço)
    insert into _o
    select m.id, 'away', l.last::text, 'Faz ' || (v_today - l.last) || ' dias que você não vem',
           'Bora treinar! 💪 Assinado: seu coach', './#checkin'
    from members m
    cross join lateral (select max(c.date) as last from checkins c where c.member_id = m.id) l
    where m.active and not m.is_admin and not m.checkin_blocked
      and l.last is not null and l.last < v_today and v_today - l.last >= 4
      and (m.paid_until is null or m.paid_until >= v_today);
  end if;

  -- Coach: aluno disse que fez um desafio (uma vez por lançamento, das 6h às 22h)
  if v_h between 6 and 22 then
    insert into _o
    select a.id, 'challenge', e.id::text, '🙋 ' || split_part(m.name, ' ', 1) || ' fez um desafio',
           trim_scale(e.amount)::text || ' ' || c.unit || ' de ' || lower(c.title) || '. Toque para confirmar.', './#desafios'
    from challenge_entries e
    join challenges c on c.id = e.challenge_id
    join members m on m.id = e.member_id
    cross join members a
    where e.status = 'pending' and e.created_at > now() - interval '2 hours'
      and a.is_admin and a.active and a.id <> m.id;
  end if;

  -- Coach: aluno pediu para marcar avaliação física (uma vez por pedido, das 6h às 22h)
  if v_h between 6 and 22 then
    insert into _o
    select a.id, 'eval', r.id::text, '📏 ' || split_part(m.name, ' ', 1) || ' quer marcar avaliação física',
           'Toque para ver e chamar no WhatsApp.', './#avaliacao'
    from eval_requests r
    join members m on m.id = r.member_id
    cross join members a
    where r.done_at is null and r.created_at > now() - interval '2 hours'
      and a.is_admin and a.active and a.id <> m.id;
  end if;

  -- Alunos: dia sem aula, aula cancelada ou aula extra lançada pelo coach (avisa uma vez, das 7h às 22h)
  if v_h between 7 and 22 then
    insert into _o
    select m.id, 'xcp', x.id::text,
           case when x.kind = 'extra' then '🆕 Aula extra ' || case when x.date = v_today then 'hoje' when x.date = v_today + 1 then 'amanhã' else 'dia ' || to_char(x.date, 'DD/MM') end || ' às ' || x.time
                when x.time is not null then '⏰ Aula das ' || x.time || ' cancelada ' || case when x.date = v_today then 'hoje' when x.date = v_today + 1 then 'amanhã' else 'dia ' || to_char(x.date, 'DD/MM') end
                else '😴 ' || case when x.date = v_today then 'Hoje' when x.date = v_today + 1 then 'Amanhã' else 'Dia ' || to_char(x.date, 'DD/MM') end || ' não tem aula' end,
           coalesce(nullif(x.note, ''), case when x.kind = 'extra' then 'Faça seu check-in no app 💪' else 'Programe seu treino 💪' end), './#checkin'
    from class_exceptions x
    cross join members m
    where x.notify and x.date >= v_today and x.created_at > now() - interval '12 hours'
      and m.active and not m.is_admin;
  end if;

  -- Alunos: na véspera (ao meio-dia), se amanhã não tem aula ou tem poucas aulas (ex.: domingo, sábado só às 9h). Liga/desliga em Horários.
  if v_h between 12 and 14 and coalesce((select notify_eve from app_settings where id = 1), false)
     and not exists (select 1 from class_exceptions x where x.notify and x.date = v_today + 1 and x.created_at > now() - interval '36 hours') then
    insert into _o
    select m.id, 'eve', (v_today + 1)::text,
           case when t.n = 0 then '😴 Amanhã não tem aula' else '📅 Amanhã só tem aula às ' || t.times end,
           coalesce((select nullif(x.note, '') from class_exceptions x where x.date = v_today + 1 and x.kind = 'closed' and x.time is null limit 1),
                    case when t.n = 0 then 'Descanse e volte com tudo 💪' else 'Faça seu check-in no app 💪' end), './#checkin'
    from (select count(*) n, string_agg(time, ' e ' order by time) times from class_times(v_today + 1)) t
    cross join members m
    where t.n <= 2 and t.n < (select count(*) from class_times(v_today))
      and m.active and not m.is_admin;
  end if;

  -- Alunos: lembrete de check-in às 6h, ao meio-dia e às 18h30 (só em dia com aula pela frente e para quem ainda não fez check-in hoje)
  if v_h in (6, 12) or v_now::time >= '18:30' and v_h = 18 then
    insert into _o
    select m.id, 'ci' || v_h, v_today::text,
           case v_h when 6 then '☀️ Bom dia! Já fez seu check-in?' when 12 then '⏰ Não esquece do check-in!' else '🌙 Ainda dá tempo de treinar hoje!' end,
           case v_h when 6 then 'Garanta sua vaga no treino de hoje: faça o check-in no app até 10 minutos antes da aula. 💪'
                    when 12 then 'Vai treinar hoje? Faça o check-in no app até 10 minutos antes da aula. 💪'
                    else 'Ainda tem aula hoje à noite. Faça o check-in no app até 10 minutos antes da aula. 💪' end, './#checkin'
    from members m
    where m.active and not m.is_admin and not m.checkin_blocked
      and (m.paid_until is null or pay_grace_until(m.paid_until) >= v_today)
      and exists (select 1 from class_times(v_today) s where (v_today + s.time::time) - v_now > interval '10 minutes')
      and not exists (select 1 from checkins c where c.member_id = m.id and c.date = v_today);
  end if;


  -- Alunos: às 21h avisa que o check-in de amanhã já está liberado (só se amanhã tem aula e a pessoa ainda não marcou)
  if v_h = 21 then
    insert into _o
    select m.id, 'ci21', (v_today + 1)::text, '🌙 Check-in de amanhã liberado!',
           'Já dá para garantir sua vaga no treino de amanhã. Faça o check-in no app. 💪', './#checkin'
    from members m
    where m.active and not m.is_admin and not m.checkin_blocked
      and (m.paid_until is null or pay_grace_until(m.paid_until) >= v_today + 1)
      and exists (select 1 from class_times(v_today + 1))
      and not exists (select 1 from checkins c where c.member_id = m.id and c.date = v_today + 1);
  end if;


  -- Alunos: "treino lançado" quando o treino fica visível (23h da véspera). Se o coach lançar depois das 23h,
  -- o aviso sai no dia, das 5h às 20h. Aproveita e lembra do check-in para quem ainda não marcou.
  if v_now::time >= time '23:00' or (v_now::time >= time '05:00' and v_now::time < time '20:00') then
    insert into _o
    select m.id, 'wod', w.date::text,
           case when w.date > v_today then '🏋️ Treino de amanhã lançado!' else '🏋️ Treino de hoje lançado!' end,
           case when exists (select 1 from checkins c where c.member_id = m.id and c.date = w.date)
                then 'Vem ver o que te espera. Seu check-in já está feito. 💪'
                else 'Vem ver o que te espera e já aproveita para fazer seu check-in. 💪' end,
           './'
    from (select distinct x.date from wods x
           where (v_now::time >= time '23:00' and x.date = v_today + 1)
              or (v_now::time < time '23:00' and x.date = v_today and x.created_at at time zone 'America/Sao_Paulo' >= (v_today - 1) + time '23:00')) w
    join members m on m.active and not m.is_admin
     and (m.paid_until is null or pay_grace_until(m.paid_until) >= w.date)
    where exists (select 1 from class_times(w.date));
  end if;


  -- Alunos: ~15 min antes da aula, quem fez check-in recebe com quantas pessoas vai treinar
  insert into _o
  select c.member_id, 'pre', v_today || ' ' || s.time, '⏰ Treino das ' || s.time || ' daqui a pouco!',
         case when coalesce(cardinality(o.a), 0) = 0 then 'Hoje é só você e o coach. Bora! 💪'
              else 'Você e mais ' || cardinality(o.a) || case when cardinality(o.a) = 1 then ' pessoa' else ' pessoas' end || '. Bora! 💪' end, './#checkin'
  from class_times(v_today) s
  join checkins c on c.date = v_today and c.time = s.time and not c.no_show
  join members me on me.id = c.member_id and me.active and not me.is_admin
  cross join lateral (
    select array_agg(x.nm order by x.nm) a from (
      select split_part(m2.name, ' ', 1) nm from checkins c2 join members m2 on m2.id = c2.member_id
       where c2.date = v_today and c2.time = s.time and not c2.no_show and c2.member_id <> c.member_id
      union all
      select split_part(t2.name, ' ', 1) from trials t2 where t2.trial_date = v_today and t2.time = s.time and not t2.canceled) x
  ) o
  where (v_today + s.time::time) - v_now > interval '9 minutes' and (v_today + s.time::time) - v_now <= interval '16 minutes';

  return query
  with novos as (
    insert into push_log (member_id, kind, key)
    select distinct o.member_id, o.kind, o.key from _o o
    where exists (select 1 from push_subscriptions s where s.member_id = o.member_id)
    on conflict do nothing
    returning push_log.member_id, push_log.kind, push_log.key
  )
  select o.member_id, o.title, o.body, o.url from _o o join novos n on n.member_id = o.member_id and n.kind = o.kind and n.key = o.key;
end $function$;

-- Check-in: a mensalidade precisa cobrir o dia da aula (não só o dia de hoje)
CREATE OR REPLACE FUNCTION public.do_checkin(p_date date, p_time text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_member uuid := my_member_id(); v_now timestamp := now() at time zone 'America/Sao_Paulo'; v_cap int; v_note text;
begin
  if v_member is null then raise exception 'Faça login primeiro'; end if;
  if exists (select 1 from members where id = v_member and checkin_blocked) then
    raise exception 'Seu check-in está bloqueado. Entre em contato com o administrador.';
  end if;
  if not member_ok() then
    raise exception 'Sua mensalidade está vencida. Entre em contato com a administração.';
  end if;
  -- a mensalidade precisa cobrir o dia da aula (check-in das 21h para amanhã)
  if exists (select 1 from members where id = v_member and not is_admin and paid_until is not null and public.pay_grace_until(paid_until) < p_date) then
    raise exception 'Sua mensalidade vence antes dessa aula. Faça o pagamento e envie o comprovante para liberar o check-in.';
  end if;
  -- abre às 21h do dia anterior (depois que fecha o check-in da última aula)
  if not (p_date = v_now::date or (p_date = v_now::date + 1 and v_now::time >= time '21:00')) then
    raise exception 'O check-in abre às 21h do dia anterior à aula'; end if;
  if p_date + p_time::time - interval '9 minutes' <= v_now then raise exception 'O check-in fecha 10 minutos antes da aula (até %).', to_char(p_time::time - interval '10 minutes', 'HH24:MI'); end if;
  select x.note into v_note from class_exceptions x where x.date = p_date and x.kind = 'closed' and (x.time is null or x.time = p_time) limit 1;
  if found then raise exception '%', 'Não tem aula nesse horário' || coalesce(': ' || nullif(v_note, ''), ''); end if;
  select t.capacity into v_cap from class_times(p_date) t where t.time = p_time;
  if not found then raise exception 'Não há aula nesse horário'; end if;
  if exists (select 1 from checkins c where c.member_id = v_member and c.date = p_date and c.time <> p_time) then
    raise exception 'Só pode 1 check-in por dia: você já marcou a aula das %. Para trocar, cancele antes da aula começar.', (select c.time from checkins c where c.member_id = v_member and c.date = p_date limit 1);
  end if;
  if v_cap is not null and (select count(*) from checkins c where c.date = p_date and c.time = p_time) >= v_cap then
    raise exception 'Aula lotada';
  end if;
  insert into checkins (member_id, date, time) values (v_member, p_date, p_time) on conflict do nothing;
end $function$
;

-- Uso do app: o app lê as tabelas ordenando por created_at; sem essa coluna a leitura falhava e a contagem aparecia como 1.
alter table public.app_usage add column if not exists created_at timestamptz not null default now();
notify pgrst, 'reload schema';

-- Ranking oficial: score de treino de sábado/domingo não conta (só em dia de evento), igual ao check-in
CREATE OR REPLACE FUNCTION public.participation_ranking(p_from date DEFAULT NULL::date, p_sex text DEFAULT NULL::text, p_to date DEFAULT NULL::date)
 RETURNS TABLE(member_id uuid, name text, ci integer, ev integer, sc integer, ch integer, pr integer, nt integer, md integer, pts integer, pos integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with today as (select (now() at time zone 'America/Sao_Paulo')::date d),
  evd as (select distinct event_date d from news where event_date is not null),
  m as (select id, name from members where active and (p_sex is null or sex = p_sex)),
  cc as (select c.member_id, c.date, exists (select 1 from evd where evd.d = c.date) is_ev
           from checkins c, today
          where c.date <= today.d and not c.no_show and (p_from is null or c.date >= p_from) and (p_to is null or c.date <= p_to)),
  c as (select member_id, count(*) filter (where not is_ev and extract(isodow from date) <= 5)::int n,
               count(*) filter (where is_ev)::int e from cc group by 1),
  s as (select r.member_id, count(*)::int n from wod_results r join wods w on w.id = r.wod_id
         where (p_from is null or w.date >= p_from) and (p_to is null or w.date <= p_to)
           and (extract(isodow from w.date) <= 5 or exists (select 1 from evd where evd.d = w.date)) group by 1), -- fim de semana só conta em dia de evento
  days as (select e.challenge_id, e.member_id, e.date, sum(e.amount) tot
             from challenge_entries e where e.status = 'ok' group by 1, 2, 3),
  done as (select d.member_id, d.challenge_id, min(d.date) dt from days d join challenges x on x.id = d.challenge_id
            where d.tot >= x.goal group by 1, 2),
  cr as (select r.member_id, r.done, r.total from challenge_results r
          where (p_from is null or r.end_date >= p_from) and (p_to is null or r.end_date <= p_to)),
  h as (select u.member_id, sum(u.n)::int n from (
          select d.member_id, count(*) n from done d
           where (p_from is null or d.dt >= p_from) and (p_to is null or d.dt <= p_to)
             and not exists (select 1 from challenge_results r join challenges x on x.start_date = r.start_date
                              where x.id = d.challenge_id and r.member_id = d.member_id)
           group by 1
          union all select cr.member_id, cr.done from cr) u group by 1),
  lv as (select cr.member_id, sum(case when cr.done <= 0 then 0
                                    when cr.done >= greatest(1, ceil(cr.total * 0.9)) then 4
                                    when cr.done >= greatest(1, ceil(cr.total * 0.7)) then 3
                                    when cr.done >= greatest(1, ceil(cr.total * 0.5)) then 2
                                    when cr.done >= greatest(1, ceil(cr.total * 0.3)) then 1 else 0 end)::int n
           from cr group by 1),
  p as (select r.member_id, count(*)::int n from pr_results r join pr_events e on e.id = r.event_id
         where (p_from is null or e.date >= p_from) and (p_to is null or e.date <= p_to) group by 1),
  t as (select m.id, m.name, coalesce(c.n, 0) ci, coalesce(c.e, 0) ev, coalesce(s.n, 0) sc, coalesce(h.n, 0) ch, coalesce(p.n, 0) pr,
                (exists (select 1 from push_subscriptions ps where ps.member_id = m.id))::int nt, coalesce(lv.n, 0) md
          from m left join c on c.member_id = m.id left join s on s.member_id = m.id
                 left join h on h.member_id = m.id left join p on p.member_id = m.id left join lv on lv.member_id = m.id)
  select id, name, ci, ev, sc, ch, pr, nt, md, (ci + 2 * ev + sc + ch + pr + nt + md) pts,
         dense_rank() over (order by ci + 2 * ev + sc + ch + pr + nt + md desc)::int
    from t where auth.uid() is not null
   order by ci + 2 * ev + sc + ch + pr + nt + md desc, name;
$function$
;

-- "Como se sentiu?" com opções mais divertidas: 4 Voando, 3 Me sentindo bem, 2 Normal (antigo), 1 Hoje tô morto,
-- 5 Me destruiu, 6 Vontade de vomitar, 7 Passei mal, mas amanhã eu volto
alter table public.wod_results drop constraint if exists wod_results_feel_check;
alter table public.wod_results add constraint wod_results_feel_check check (feel between 1 and 7);

-- Treino em quarteto, quinteto, sexteto ou time (7 ou mais): team_size até 7
alter table public.wods drop constraint if exists wods_team_size_check;
alter table public.wods add constraint wods_team_size_check check (team_size between 1 and 7);

-- treino-segundo-resultado.sql
-- Treino com 2 resultados (ex.: máximo de repetições + tempo).
alter table public.wods add column if not exists score2_type text;
alter table public.wods add column if not exists score2_label text;
alter table public.wods drop constraint if exists wods_score2_type_check;
alter table public.wods add constraint wods_score2_type_check check (score2_type is null or score2_type in ('tempo','rounds','reps','kg'));
alter table public.wod_results add column if not exists value2 numeric;
notify pgrst, 'reload schema';

-- score-segundo-resultado-aluno.sql
-- O aluno pode lançar um 2º resultado (ex.: o tempo) mesmo quando o treino não tem o 2º definido pelo coach.
alter table public.wod_results add column if not exists value2_type text;
alter table public.wod_results drop constraint if exists wod_results_value2_type_check;
alter table public.wod_results add constraint wod_results_value2_type_check check (value2_type is null or value2_type in ('tempo','rounds','reps','kg'));
notify pgrst, 'reload schema';

-- movimentos-halter.sql
-- Movimentos com halter (dumbbell) no PR, incluindo os alternados.
update public.movements set name = 'Devil Press Alternado', category = 'Halteres e Kettlebell' where name = 'DEVILPRESS ALTERNADO';
insert into public.movements (name, category, unit)
select v.name, 'Halteres e Kettlebell', 'kg' from (values ('Dumbbell Snatch'), ('Dumbbell Snatch Alternado'), ('Dumbbell Clean and Jerk Alternado'), ('Dumbbell Thruster'), ('Dumbbell Push Press')) v(name)
where not exists (select 1 from public.movements m where lower(m.name) = lower(v.name));

-- pr-halter-reps-com-carga.sql
-- Máx. de repetições com halter/KB passa a ser no próprio movimento (kg), com a carga usada.
-- Os resultados dos movimentos "(máx. reps)" vão para o movimento com carga; a carga sai da observação.
insert into public.movements (name, category, unit)
select 'Kettlebell Swing', 'Halteres e Kettlebell', 'kg' where not exists (select 1 from public.movements where lower(name) = 'kettlebell swing');
with mp(old_name, new_name) as (values ('Dumbbell Snatch (máx. reps)', 'Dumbbell Snatch'), ('Dumbbell Thruster (máx. reps)', 'Dumbbell Thruster'), ('Kettlebell Swing (máx. reps)', 'Kettlebell Swing'), ('Devil Press (máx. reps)', 'Devil Press')),
     ids as (select o.id old_id, n.id new_id from mp join public.movements o on o.name = mp.old_name join public.movements n on n.name = mp.new_name)
update public.pr_results r set movement_id = ids.new_id, kind = 'reps', pct = null, rm_reps = 1,
  load = nullif(substring(lower(r.notes) from '^\s*(\d+(?:[.,]\d+)?)\s*(?:kg)?\s*$'), '')::numeric,
  notes = case when r.notes ~* '^\s*\d+(?:[.,]\d+)?\s*(?:kg)?\s*$' then null else r.notes end
from ids where r.movement_id = ids.old_id and r.event_id is null;
delete from public.movements m where m.name in ('Dumbbell Snatch (máx. reps)', 'Dumbbell Thruster (máx. reps)', 'Kettlebell Swing (máx. reps)', 'Devil Press (máx. reps)')
  and not exists (select 1 from public.pr_results r where r.movement_id = m.id) and not exists (select 1 from public.pr_events e where e.movement_id = m.id);

-- retrospectiva-do-ano.sql
-- Retrospectiva do ano: quem já viu (cada aluno só vê a própria linha) + aviso no celular.
create table if not exists public.year_reviews (
  member_id uuid not null references public.members(id) on delete cascade,
  year int not null,
  seen_at timestamptz not null default now(),
  primary key (member_id, year)
);
alter table public.year_reviews enable row level security;
drop policy if exists own on public.year_reviews;
create policy own on public.year_reviews for select using (member_id = public.my_member_id() or public.is_admin());
revoke insert, update, delete on public.year_reviews from anon, authenticated;
grant select on public.year_reviews to authenticated;

create or replace function public.year_review_seen(p_year int) returns void
language sql security definer set search_path = public as $$
  insert into year_reviews (member_id, year) select my_member_id(), p_year where my_member_id() is not null
  on conflict do nothing;
$$;
revoke all on function public.year_review_seen(int) from public, anon;
grant execute on function public.year_review_seen(int) to authenticated;

CREATE OR REPLACE FUNCTION public.push_outbox()
 RETURNS TABLE(member_id uuid, title text, body text, url text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare
  v_now timestamp := now() at time zone 'America/Sao_Paulo';
  v_today date := v_now::date;
  v_h int := extract(hour from v_now);
begin
  create temp table if not exists _o (member_id uuid, kind text, key text, title text, body text, url text) on commit drop;
  truncate _o;

  -- Coach: resumo da aula ~30 min antes
  insert into _o
  select a.id, 'class', v_today || ' ' || s.time, 'Aula das ' || s.time,
         case count(c.id) when 0 then 'Nenhum check-in até agora' when 1 then '1 pessoa confirmada'
              else count(c.id) || ' pessoas confirmadas' end, './#checkin'
  from class_times(v_today) s
  cross join members a
  left join checkins c on c.date = v_today and c.time = s.time
  where a.is_admin and a.active
    and (v_today + s.time::time) - v_now > interval '0' and (v_today + s.time::time) - v_now <= interval '30 minutes'
  group by a.id, s.time;

  -- Coach: aluno voltou depois de 5 dias ou mais sem vir
  insert into _o
  select a.id, 'return', c.id::text, m.name || ' voltou! 💪',
         'Fez check-in para ' || case when c.date = v_today then 'hoje' else to_char(c.date, 'DD/MM') end || ' às ' || c.time
           || ', depois de ' || (c.date - p.last) || ' dias sem vir.', './#checkin'
  from checkins c
  join members m on m.id = c.member_id
  cross join lateral (select max(c2.date) as last from checkins c2 where c2.member_id = c.member_id and c2.date < c.date) p
  cross join members a
  where c.created_at > now() - interval '2 hours' and p.last is not null and c.date - p.last >= 5
    and a.is_admin and a.active and a.id <> m.id;

  -- Aluno: check-in bloqueado manualmente pelo coach (uma vez por bloqueio, das 7h às 22h)
  if v_h between 7 and 22 then
    insert into _o
    select m.id, 'blocked', m.blocked_at::text, 'Seu acesso ao check-in está bloqueado',
           'Sua mensalidade está em dia? Já enviou o comprovante? Se não enviou ou tem qualquer problema, toque aqui e fale com a administração.', './#checkin'
    from members m
    where m.active and not m.is_admin and m.checkin_blocked and m.blocked_at is not null and m.blocked_at > now() - interval '1 day';
  end if;

  if v_h between 9 and 21 then
    -- Aluno: mensalidade (amanhã, hoje e todo dia depois de vencida até pagar)
    insert into _o
    select m.id, 'due', v_today::text,
           case when m.paid_until = v_today + 1 then 'Sua mensalidade vence amanhã'
                when m.paid_until = v_today then 'Sua mensalidade vence hoje'
                else 'Sua mensalidade está vencida' end,
           coalesce((select 'Valor: R$ ' || replace(trim_scale(fee)::text, '.', ',') || '. ' from app_settings where id = 1 and fee is not null), '') ||
           case when m.paid_until >= v_today then 'Faça o pagamento para não perder o acesso ao treino e ao check-in.'
                else 'Sua mensalidade está em dia? Já enviou o comprovante? Se não enviou ou tem qualquer problema, toque aqui e fale com a administração.' end, './'
    from members m
    where m.active and not m.is_admin and m.paid_until is not null and m.paid_until <= v_today + 1;

    -- Aluno: 4 dias sem vir (uma vez por sumiço)
    insert into _o
    select m.id, 'away', l.last::text, 'Faz ' || (v_today - l.last) || ' dias que você não vem',
           'Bora treinar! 💪 Assinado: seu coach', './#checkin'
    from members m
    cross join lateral (select max(c.date) as last from checkins c where c.member_id = m.id) l
    where m.active and not m.is_admin and not m.checkin_blocked
      and l.last is not null and l.last < v_today and v_today - l.last >= 4
      and (m.paid_until is null or m.paid_until >= v_today);
  end if;

  -- Coach: aluno disse que fez um desafio (uma vez por lançamento, das 6h às 22h)
  if v_h between 6 and 22 then
    insert into _o
    select a.id, 'challenge', e.id::text, '🙋 ' || split_part(m.name, ' ', 1) || ' fez um desafio',
           trim_scale(e.amount)::text || ' ' || c.unit || ' de ' || lower(c.title) || '. Toque para confirmar.', './#desafios'
    from challenge_entries e
    join challenges c on c.id = e.challenge_id
    join members m on m.id = e.member_id
    cross join members a
    where e.status = 'pending' and e.created_at > now() - interval '2 hours'
      and a.is_admin and a.active and a.id <> m.id;
  end if;

  -- Coach: aluno pediu para marcar avaliação física (uma vez por pedido, das 6h às 22h)
  if v_h between 6 and 22 then
    insert into _o
    select a.id, 'eval', r.id::text, '📏 ' || split_part(m.name, ' ', 1) || ' quer marcar avaliação física',
           'Toque para ver e chamar no WhatsApp.', './#avaliacao'
    from eval_requests r
    join members m on m.id = r.member_id
    cross join members a
    where r.done_at is null and r.created_at > now() - interval '2 hours'
      and a.is_admin and a.active and a.id <> m.id;
  end if;

  -- Alunos: dia sem aula, aula cancelada ou aula extra lançada pelo coach (avisa uma vez, das 7h às 22h)
  if v_h between 7 and 22 then
    insert into _o
    select m.id, 'xcp', x.id::text,
           case when x.kind = 'extra' then '🆕 Aula extra ' || case when x.date = v_today then 'hoje' when x.date = v_today + 1 then 'amanhã' else 'dia ' || to_char(x.date, 'DD/MM') end || ' às ' || x.time
                when x.time is not null then '⏰ Aula das ' || x.time || ' cancelada ' || case when x.date = v_today then 'hoje' when x.date = v_today + 1 then 'amanhã' else 'dia ' || to_char(x.date, 'DD/MM') end
                else '😴 ' || case when x.date = v_today then 'Hoje' when x.date = v_today + 1 then 'Amanhã' else 'Dia ' || to_char(x.date, 'DD/MM') end || ' não tem aula' end,
           coalesce(nullif(x.note, ''), case when x.kind = 'extra' then 'Faça seu check-in no app 💪' else 'Programe seu treino 💪' end), './#checkin'
    from class_exceptions x
    cross join members m
    where x.notify and x.date >= v_today and x.created_at > now() - interval '12 hours'
      and m.active and not m.is_admin;
  end if;

  -- Alunos: na véspera (ao meio-dia), se amanhã não tem aula ou tem poucas aulas (ex.: domingo, sábado só às 9h). Liga/desliga em Horários.
  if v_h between 12 and 14 and coalesce((select notify_eve from app_settings where id = 1), false)
     and not exists (select 1 from class_exceptions x where x.notify and x.date = v_today + 1 and x.created_at > now() - interval '36 hours') then
    insert into _o
    select m.id, 'eve', (v_today + 1)::text,
           case when t.n = 0 then '😴 Amanhã não tem aula' else '📅 Amanhã só tem aula às ' || t.times end,
           coalesce((select nullif(x.note, '') from class_exceptions x where x.date = v_today + 1 and x.kind = 'closed' and x.time is null limit 1),
                    case when t.n = 0 then 'Descanse e volte com tudo 💪' else 'Faça seu check-in no app 💪' end), './#checkin'
    from (select count(*) n, string_agg(time, ' e ' order by time) times from class_times(v_today + 1)) t
    cross join members m
    where t.n <= 2 and t.n < (select count(*) from class_times(v_today))
      and m.active and not m.is_admin;
  end if;

  -- Alunos: lembrete de check-in às 6h, ao meio-dia e às 18h30 (só em dia com aula pela frente e para quem ainda não fez check-in hoje)
  if v_h in (6, 12) or v_now::time >= '18:30' and v_h = 18 then
    insert into _o
    select m.id, 'ci' || v_h, v_today::text,
           case v_h when 6 then '☀️ Bom dia! Já fez seu check-in?' when 12 then '⏰ Não esquece do check-in!' else '🌙 Ainda dá tempo de treinar hoje!' end,
           case v_h when 6 then 'Garanta sua vaga no treino de hoje: faça o check-in no app até 10 minutos antes da aula. 💪'
                    when 12 then 'Vai treinar hoje? Faça o check-in no app até 10 minutos antes da aula. 💪'
                    else 'Ainda tem aula hoje à noite. Faça o check-in no app até 10 minutos antes da aula. 💪' end, './#checkin'
    from members m
    where m.active and not m.is_admin and not m.checkin_blocked
      and (m.paid_until is null or pay_grace_until(m.paid_until) >= v_today)
      and exists (select 1 from class_times(v_today) s where (v_today + s.time::time) - v_now > interval '10 minutes')
      and not exists (select 1 from checkins c where c.member_id = m.id and c.date = v_today);
  end if;


  -- Alunos: às 21h avisa que o check-in de amanhã já está liberado (só se amanhã tem aula e a pessoa ainda não marcou)
  if v_h = 21 then
    insert into _o
    select m.id, 'ci21', (v_today + 1)::text, '🌙 Check-in de amanhã liberado!',
           'Já dá para garantir sua vaga no treino de amanhã. Faça o check-in no app. 💪', './#checkin'
    from members m
    where m.active and not m.is_admin and not m.checkin_blocked
      and (m.paid_until is null or pay_grace_until(m.paid_until) >= v_today + 1)
      and exists (select 1 from class_times(v_today + 1))
      and not exists (select 1 from checkins c where c.member_id = m.id and c.date = v_today + 1);
  end if;


  -- Alunos: "treino lançado" quando o treino fica visível (23h da véspera). Se o coach lançar depois das 23h,
  -- o aviso sai no dia, das 5h às 20h. Aproveita e lembra do check-in para quem ainda não marcou.
  if v_now::time >= time '23:00' or (v_now::time >= time '05:00' and v_now::time < time '20:00') then
    insert into _o
    select m.id, 'wod', w.date::text,
           case when w.date > v_today then '🏋️ Treino de amanhã lançado!' else '🏋️ Treino de hoje lançado!' end,
           case when exists (select 1 from checkins c where c.member_id = m.id and c.date = w.date)
                then 'Vem ver o que te espera. Seu check-in já está feito. 💪'
                else 'Vem ver o que te espera e já aproveita para fazer seu check-in. 💪' end,
           './'
    from (select distinct x.date from wods x
           where (v_now::time >= time '23:00' and x.date = v_today + 1)
              or (v_now::time < time '23:00' and x.date = v_today and x.created_at at time zone 'America/Sao_Paulo' >= (v_today - 1) + time '23:00')) w
    join members m on m.active and not m.is_admin
     and (m.paid_until is null or pay_grace_until(m.paid_until) >= w.date)
    where exists (select 1 from class_times(w.date));
  end if;


  -- Alunos: retrospectiva do ano pronta (31/12 a partir das 18h; a de 2026 sai assim que foi liberada).
  -- Só para quem treinou no ano e ainda não abriu; uma vez por ano (push_log).
  declare v_y int := case when to_char(v_today, 'MM-DD') = '12-31' and v_h >= 18 then extract(year from v_today)::int else extract(year from v_today)::int - 1 end;
  begin
    if v_y >= 2026 and v_today <= make_date(v_y + 1, 1, 30) and (v_h between 9 and 21 or to_char(v_today, 'MM-DD') = '12-31') then
      insert into _o
      select m.id, 'yr', v_y::text, '🎬 Seu ' || v_y || ' na família MyCross',
             split_part(regexp_replace(m.name, '^\s*\([^)]*\)\s*', ''), ' ', 1) || ', seu ' || v_y || ' na família MyCross está pronto. Vem ver o que você construiu.', './#yr'
      from members m
      where m.active
        and exists (select 1 from checkins c where c.member_id = m.id and not coalesce(c.no_show, false) and extract(year from c.date) = v_y)
        and not exists (select 1 from year_reviews y where y.member_id = m.id and y.year = v_y);
    end if;
  end;

  -- Alunos: ~15 min antes da aula, quem fez check-in recebe com quantas pessoas vai treinar
  insert into _o
  select c.member_id, 'pre', v_today || ' ' || s.time, '⏰ Treino das ' || s.time || ' daqui a pouco!',
         case when coalesce(cardinality(o.a), 0) = 0 then 'Hoje é só você e o coach. Bora! 💪'
              else 'Você e mais ' || cardinality(o.a) || case when cardinality(o.a) = 1 then ' pessoa' else ' pessoas' end || '. Bora! 💪' end, './#checkin'
  from class_times(v_today) s
  join checkins c on c.date = v_today and c.time = s.time and not c.no_show
  join members me on me.id = c.member_id and me.active and not me.is_admin
  cross join lateral (
    select array_agg(x.nm order by x.nm) a from (
      select split_part(m2.name, ' ', 1) nm from checkins c2 join members m2 on m2.id = c2.member_id
       where c2.date = v_today and c2.time = s.time and not c2.no_show and c2.member_id <> c.member_id
      union all
      select split_part(t2.name, ' ', 1) from trials t2 where t2.trial_date = v_today and t2.time = s.time and not t2.canceled) x
  ) o
  where (v_today + s.time::time) - v_now > interval '9 minutes' and (v_today + s.time::time) - v_now <= interval '16 minutes';

  return query
  with novos as (
    insert into push_log (member_id, kind, key)
    select distinct o.member_id, o.kind, o.key from _o o
    where exists (select 1 from push_subscriptions s where s.member_id = o.member_id)
    on conflict do nothing
    returning push_log.member_id, push_log.kind, push_log.key
  )
  select o.member_id, o.title, o.body, o.url from _o o join novos n on n.member_id = o.member_id and n.kind = o.kind and n.key = o.key;
end $function$;

-- avisos-curiosidade.sql
-- Avisos que também vão para quem está com a mensalidade vencida e para inativos há até 3 meses
-- (treino lançado, desafios do mês liberados e retrospectiva), para dar curiosidade de abrir o app.
CREATE OR REPLACE FUNCTION public.push_outbox()
 RETURNS TABLE(member_id uuid, title text, body text, url text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare
  v_now timestamp := now() at time zone 'America/Sao_Paulo';
  v_today date := v_now::date;
  v_h int := extract(hour from v_now);
begin
  create temp table if not exists _o (member_id uuid, kind text, key text, title text, body text, url text) on commit drop;
  truncate _o;

  -- Coach: resumo da aula ~30 min antes
  insert into _o
  select a.id, 'class', v_today || ' ' || s.time, 'Aula das ' || s.time,
         case count(c.id) when 0 then 'Nenhum check-in até agora' when 1 then '1 pessoa confirmada'
              else count(c.id) || ' pessoas confirmadas' end, './#checkin'
  from class_times(v_today) s
  cross join members a
  left join checkins c on c.date = v_today and c.time = s.time
  where a.is_admin and a.active
    and (v_today + s.time::time) - v_now > interval '0' and (v_today + s.time::time) - v_now <= interval '30 minutes'
  group by a.id, s.time;

  -- Coach: aluno voltou depois de 5 dias ou mais sem vir
  insert into _o
  select a.id, 'return', c.id::text, m.name || ' voltou! 💪',
         'Fez check-in para ' || case when c.date = v_today then 'hoje' else to_char(c.date, 'DD/MM') end || ' às ' || c.time
           || ', depois de ' || (c.date - p.last) || ' dias sem vir.', './#checkin'
  from checkins c
  join members m on m.id = c.member_id
  cross join lateral (select max(c2.date) as last from checkins c2 where c2.member_id = c.member_id and c2.date < c.date) p
  cross join members a
  where c.created_at > now() - interval '2 hours' and p.last is not null and c.date - p.last >= 5
    and a.is_admin and a.active and a.id <> m.id;

  -- Aluno: check-in bloqueado manualmente pelo coach (uma vez por bloqueio, das 7h às 22h)
  if v_h between 7 and 22 then
    insert into _o
    select m.id, 'blocked', m.blocked_at::text, 'Seu acesso ao check-in está bloqueado',
           'Sua mensalidade está em dia? Já enviou o comprovante? Se não enviou ou tem qualquer problema, toque aqui e fale com a administração.', './#checkin'
    from members m
    where m.active and not m.is_admin and m.checkin_blocked and m.blocked_at is not null and m.blocked_at > now() - interval '1 day';
  end if;

  if v_h between 9 and 21 then
    -- Aluno: mensalidade (amanhã, hoje e todo dia depois de vencida até pagar)
    insert into _o
    select m.id, 'due', v_today::text,
           case when m.paid_until = v_today + 1 then 'Sua mensalidade vence amanhã'
                when m.paid_until = v_today then 'Sua mensalidade vence hoje'
                else 'Sua mensalidade está vencida' end,
           coalesce((select 'Valor: R$ ' || replace(trim_scale(fee)::text, '.', ',') || '. ' from app_settings where id = 1 and fee is not null), '') ||
           case when m.paid_until >= v_today then 'Faça o pagamento para não perder o acesso ao treino e ao check-in.'
                else 'Sua mensalidade está em dia? Já enviou o comprovante? Se não enviou ou tem qualquer problema, toque aqui e fale com a administração.' end, './'
    from members m
    where m.active and not m.is_admin and m.paid_until is not null and m.paid_until <= v_today + 1;

    -- Aluno: 4 dias sem vir (uma vez por sumiço)
    insert into _o
    select m.id, 'away', l.last::text, 'Faz ' || (v_today - l.last) || ' dias que você não vem',
           'Bora treinar! 💪 Assinado: seu coach', './#checkin'
    from members m
    cross join lateral (select max(c.date) as last from checkins c where c.member_id = m.id) l
    where m.active and not m.is_admin and not m.checkin_blocked
      and l.last is not null and l.last < v_today and v_today - l.last >= 4
      and (m.paid_until is null or m.paid_until >= v_today);
  end if;

  -- Coach: aluno disse que fez um desafio (uma vez por lançamento, das 6h às 22h)
  if v_h between 6 and 22 then
    insert into _o
    select a.id, 'challenge', e.id::text, '🙋 ' || split_part(m.name, ' ', 1) || ' fez um desafio',
           trim_scale(e.amount)::text || ' ' || c.unit || ' de ' || lower(c.title) || '. Toque para confirmar.', './#desafios'
    from challenge_entries e
    join challenges c on c.id = e.challenge_id
    join members m on m.id = e.member_id
    cross join members a
    where e.status = 'pending' and e.created_at > now() - interval '2 hours'
      and a.is_admin and a.active and a.id <> m.id;
  end if;

  -- Coach: aluno pediu para marcar avaliação física (uma vez por pedido, das 6h às 22h)
  if v_h between 6 and 22 then
    insert into _o
    select a.id, 'eval', r.id::text, '📏 ' || split_part(m.name, ' ', 1) || ' quer marcar avaliação física',
           'Toque para ver e chamar no WhatsApp.', './#avaliacao'
    from eval_requests r
    join members m on m.id = r.member_id
    cross join members a
    where r.done_at is null and r.created_at > now() - interval '2 hours'
      and a.is_admin and a.active and a.id <> m.id;
  end if;

  -- Alunos: dia sem aula, aula cancelada ou aula extra lançada pelo coach (avisa uma vez, das 7h às 22h)
  if v_h between 7 and 22 then
    insert into _o
    select m.id, 'xcp', x.id::text,
           case when x.kind = 'extra' then '🆕 Aula extra ' || case when x.date = v_today then 'hoje' when x.date = v_today + 1 then 'amanhã' else 'dia ' || to_char(x.date, 'DD/MM') end || ' às ' || x.time
                when x.time is not null then '⏰ Aula das ' || x.time || ' cancelada ' || case when x.date = v_today then 'hoje' when x.date = v_today + 1 then 'amanhã' else 'dia ' || to_char(x.date, 'DD/MM') end
                else '😴 ' || case when x.date = v_today then 'Hoje' when x.date = v_today + 1 then 'Amanhã' else 'Dia ' || to_char(x.date, 'DD/MM') end || ' não tem aula' end,
           coalesce(nullif(x.note, ''), case when x.kind = 'extra' then 'Faça seu check-in no app 💪' else 'Programe seu treino 💪' end), './#checkin'
    from class_exceptions x
    cross join members m
    where x.notify and x.date >= v_today and x.created_at > now() - interval '12 hours'
      and m.active and not m.is_admin;
  end if;

  -- Alunos: na véspera (ao meio-dia), se amanhã não tem aula ou tem poucas aulas (ex.: domingo, sábado só às 9h). Liga/desliga em Horários.
  if v_h between 12 and 14 and coalesce((select notify_eve from app_settings where id = 1), false)
     and not exists (select 1 from class_exceptions x where x.notify and x.date = v_today + 1 and x.created_at > now() - interval '36 hours') then
    insert into _o
    select m.id, 'eve', (v_today + 1)::text,
           case when t.n = 0 then '😴 Amanhã não tem aula' else '📅 Amanhã só tem aula às ' || t.times end,
           coalesce((select nullif(x.note, '') from class_exceptions x where x.date = v_today + 1 and x.kind = 'closed' and x.time is null limit 1),
                    case when t.n = 0 then 'Descanse e volte com tudo 💪' else 'Faça seu check-in no app 💪' end), './#checkin'
    from (select count(*) n, string_agg(time, ' e ' order by time) times from class_times(v_today + 1)) t
    cross join members m
    where t.n <= 2 and t.n < (select count(*) from class_times(v_today))
      and m.active and not m.is_admin;
  end if;

  -- Alunos: lembrete de check-in às 6h, ao meio-dia e às 18h30 (só em dia com aula pela frente e para quem ainda não fez check-in hoje)
  if v_h in (6, 12) or v_now::time >= '18:30' and v_h = 18 then
    insert into _o
    select m.id, 'ci' || v_h, v_today::text,
           case v_h when 6 then '☀️ Bom dia! Já fez seu check-in?' when 12 then '⏰ Não esquece do check-in!' else '🌙 Ainda dá tempo de treinar hoje!' end,
           case v_h when 6 then 'Garanta sua vaga no treino de hoje: faça o check-in no app até 10 minutos antes da aula. 💪'
                    when 12 then 'Vai treinar hoje? Faça o check-in no app até 10 minutos antes da aula. 💪'
                    else 'Ainda tem aula hoje à noite. Faça o check-in no app até 10 minutos antes da aula. 💪' end, './#checkin'
    from members m
    where m.active and not m.is_admin and not m.checkin_blocked
      and (m.paid_until is null or pay_grace_until(m.paid_until) >= v_today)
      and exists (select 1 from class_times(v_today) s where (v_today + s.time::time) - v_now > interval '10 minutes')
      and not exists (select 1 from checkins c where c.member_id = m.id and c.date = v_today);
  end if;


  -- Alunos: às 21h avisa que o check-in de amanhã já está liberado (só se amanhã tem aula e a pessoa ainda não marcou)
  if v_h = 21 then
    insert into _o
    select m.id, 'ci21', (v_today + 1)::text, '🌙 Check-in de amanhã liberado!',
           'Já dá para garantir sua vaga no treino de amanhã. Faça o check-in no app. 💪', './#checkin'
    from members m
    where m.active and not m.is_admin and not m.checkin_blocked
      and (m.paid_until is null or pay_grace_until(m.paid_until) >= v_today + 1)
      and exists (select 1 from class_times(v_today + 1))
      and not exists (select 1 from checkins c where c.member_id = m.id and c.date = v_today + 1);
  end if;


  -- Alunos: "treino lançado" quando o treino fica visível (23h da véspera). Se o coach lançar depois das 23h,
  -- o aviso sai no dia, das 5h às 20h. Aproveita e lembra do check-in para quem ainda não marcou.
  if v_now::time >= time '23:00' or (v_now::time >= time '05:00' and v_now::time < time '20:00') then
    insert into _o
    select m.id, 'wod', w.date::text,
           case when w.date > v_today then '🏋️ Treino de amanhã lançado!' else '🏋️ Treino de hoje lançado!' end,
           case when exists (select 1 from checkins c where c.member_id = m.id and c.date = w.date)
                then 'Vem ver o que te espera. Seu check-in já está feito. 💪'
                else 'Vem ver o que te espera e já aproveita para fazer seu check-in. 💪' end,
           './'
    from (select distinct x.date from wods x
           where (v_now::time >= time '23:00' and x.date = v_today + 1)
              or (v_now::time < time '23:00' and x.date = v_today and x.created_at at time zone 'America/Sao_Paulo' >= (v_today - 1) + time '23:00')) w
    join members m on not m.is_admin and (m.active or m.left_at >= v_today - 90)
    where exists (select 1 from class_times(w.date));
  end if;


  -- Alunos: retrospectiva do ano pronta (31/12 a partir das 18h; a de 2026 sai assim que foi liberada).
  -- Só para quem treinou no ano e ainda não abriu; uma vez por ano (push_log).
  declare v_y int := case when to_char(v_today, 'MM-DD') = '12-31' and v_h >= 18 then extract(year from v_today)::int else extract(year from v_today)::int - 1 end;
  begin
    if v_y >= 2026 and v_today <= make_date(v_y + 1, 1, 30) and (v_h between 9 and 21 or to_char(v_today, 'MM-DD') = '12-31') then
      insert into _o
      select m.id, 'yr', v_y::text, '🎬 Seu ' || v_y || ' na família MyCross',
             split_part(regexp_replace(m.name, '^\s*\([^)]*\)\s*', ''), ' ', 1) || ', seu ' || v_y || ' na família MyCross está pronto. Vem ver o que você construiu.', './#yr'
      from members m
      where (m.active or m.left_at >= v_today - 90)
        and exists (select 1 from checkins c where c.member_id = m.id and not coalesce(c.no_show, false) and extract(year from c.date) = v_y)
        and not exists (select 1 from year_reviews y where y.member_id = m.id and y.year = v_y);
    end if;
  end;

  -- Alunos: desafios do mês liberados (no dia em que começam, a partir das 7h). Vai também para quem está com a
  -- mensalidade vencida e para inativos há até 3 meses, para dar curiosidade de abrir o app.
  if v_h between 7 and 21 then
    insert into _o
    select m.id, 'chnew', c.start_date::text,
           '🎯 Desafios de ' || (array['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'])[extract(month from c.start_date)::int] || ' liberados!',
           'São ' || c.n || ' desafios novos esperando por você. Vem ver! 💪', './'
    from (select start_date, count(*) n from challenges where start_date = v_today group by start_date) c
    cross join members m
    where not m.is_admin and (m.active or m.left_at >= v_today - 90);
  end if;

  -- Alunos: ~15 min antes da aula, quem fez check-in recebe com quantas pessoas vai treinar
  insert into _o
  select c.member_id, 'pre', v_today || ' ' || s.time, '⏰ Treino das ' || s.time || ' daqui a pouco!',
         case when coalesce(cardinality(o.a), 0) = 0 then 'Hoje é só você e o coach. Bora! 💪'
              else 'Você e mais ' || cardinality(o.a) || case when cardinality(o.a) = 1 then ' pessoa' else ' pessoas' end || '. Bora! 💪' end, './#checkin'
  from class_times(v_today) s
  join checkins c on c.date = v_today and c.time = s.time and not c.no_show
  join members me on me.id = c.member_id and me.active and not me.is_admin
  cross join lateral (
    select array_agg(x.nm order by x.nm) a from (
      select split_part(m2.name, ' ', 1) nm from checkins c2 join members m2 on m2.id = c2.member_id
       where c2.date = v_today and c2.time = s.time and not c2.no_show and c2.member_id <> c.member_id
      union all
      select split_part(t2.name, ' ', 1) from trials t2 where t2.trial_date = v_today and t2.time = s.time and not t2.canceled) x
  ) o
  where (v_today + s.time::time) - v_now > interval '9 minutes' and (v_today + s.time::time) - v_now <= interval '16 minutes';

  return query
  with novos as (
    insert into push_log (member_id, kind, key)
    select distinct o.member_id, o.kind, o.key from _o o
    where exists (select 1 from push_subscriptions s where s.member_id = o.member_id)
    on conflict do nothing
    returning push_log.member_id, push_log.kind, push_log.key
  )
  select o.member_id, o.title, o.body, o.url from _o o join novos n on n.member_id = o.member_id and n.kind = o.kind and n.key = o.key;
end $function$;

-- desafios-antes-de-comecar.sql
-- Desafios lançados antes de começar: aviso de que já dá para ver; no dia, aviso de que começaram.
CREATE OR REPLACE FUNCTION public.push_outbox()
 RETURNS TABLE(member_id uuid, title text, body text, url text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare
  v_now timestamp := now() at time zone 'America/Sao_Paulo';
  v_today date := v_now::date;
  v_h int := extract(hour from v_now);
begin
  create temp table if not exists _o (member_id uuid, kind text, key text, title text, body text, url text) on commit drop;
  truncate _o;

  -- Coach: resumo da aula ~30 min antes
  insert into _o
  select a.id, 'class', v_today || ' ' || s.time, 'Aula das ' || s.time,
         case count(c.id) when 0 then 'Nenhum check-in até agora' when 1 then '1 pessoa confirmada'
              else count(c.id) || ' pessoas confirmadas' end, './#checkin'
  from class_times(v_today) s
  cross join members a
  left join checkins c on c.date = v_today and c.time = s.time
  where a.is_admin and a.active
    and (v_today + s.time::time) - v_now > interval '0' and (v_today + s.time::time) - v_now <= interval '30 minutes'
  group by a.id, s.time;

  -- Coach: aluno voltou depois de 5 dias ou mais sem vir
  insert into _o
  select a.id, 'return', c.id::text, m.name || ' voltou! 💪',
         'Fez check-in para ' || case when c.date = v_today then 'hoje' else to_char(c.date, 'DD/MM') end || ' às ' || c.time
           || ', depois de ' || (c.date - p.last) || ' dias sem vir.', './#checkin'
  from checkins c
  join members m on m.id = c.member_id
  cross join lateral (select max(c2.date) as last from checkins c2 where c2.member_id = c.member_id and c2.date < c.date) p
  cross join members a
  where c.created_at > now() - interval '2 hours' and p.last is not null and c.date - p.last >= 5
    and a.is_admin and a.active and a.id <> m.id;

  -- Aluno: check-in bloqueado manualmente pelo coach (uma vez por bloqueio, das 7h às 22h)
  if v_h between 7 and 22 then
    insert into _o
    select m.id, 'blocked', m.blocked_at::text, 'Seu acesso ao check-in está bloqueado',
           'Sua mensalidade está em dia? Já enviou o comprovante? Se não enviou ou tem qualquer problema, toque aqui e fale com a administração.', './#checkin'
    from members m
    where m.active and not m.is_admin and m.checkin_blocked and m.blocked_at is not null and m.blocked_at > now() - interval '1 day';
  end if;

  if v_h between 9 and 21 then
    -- Aluno: mensalidade (amanhã, hoje e todo dia depois de vencida até pagar)
    insert into _o
    select m.id, 'due', v_today::text,
           case when m.paid_until = v_today + 1 then 'Sua mensalidade vence amanhã'
                when m.paid_until = v_today then 'Sua mensalidade vence hoje'
                else 'Sua mensalidade está vencida' end,
           coalesce((select 'Valor: R$ ' || replace(trim_scale(fee)::text, '.', ',') || '. ' from app_settings where id = 1 and fee is not null), '') ||
           case when m.paid_until >= v_today then 'Faça o pagamento para não perder o acesso ao treino e ao check-in.'
                else 'Sua mensalidade está em dia? Já enviou o comprovante? Se não enviou ou tem qualquer problema, toque aqui e fale com a administração.' end, './'
    from members m
    where m.active and not m.is_admin and m.paid_until is not null and m.paid_until <= v_today + 1;

    -- Aluno: 4 dias sem vir (uma vez por sumiço)
    insert into _o
    select m.id, 'away', l.last::text, 'Faz ' || (v_today - l.last) || ' dias que você não vem',
           'Bora treinar! 💪 Assinado: seu coach', './#checkin'
    from members m
    cross join lateral (select max(c.date) as last from checkins c where c.member_id = m.id) l
    where m.active and not m.is_admin and not m.checkin_blocked
      and l.last is not null and l.last < v_today and v_today - l.last >= 4
      and (m.paid_until is null or m.paid_until >= v_today);
  end if;

  -- Coach: aluno disse que fez um desafio (uma vez por lançamento, das 6h às 22h)
  if v_h between 6 and 22 then
    insert into _o
    select a.id, 'challenge', e.id::text, '🙋 ' || split_part(m.name, ' ', 1) || ' fez um desafio',
           trim_scale(e.amount)::text || ' ' || c.unit || ' de ' || lower(c.title) || '. Toque para confirmar.', './#desafios'
    from challenge_entries e
    join challenges c on c.id = e.challenge_id
    join members m on m.id = e.member_id
    cross join members a
    where e.status = 'pending' and e.created_at > now() - interval '2 hours'
      and a.is_admin and a.active and a.id <> m.id;
  end if;

  -- Coach: aluno pediu para marcar avaliação física (uma vez por pedido, das 6h às 22h)
  if v_h between 6 and 22 then
    insert into _o
    select a.id, 'eval', r.id::text, '📏 ' || split_part(m.name, ' ', 1) || ' quer marcar avaliação física',
           'Toque para ver e chamar no WhatsApp.', './#avaliacao'
    from eval_requests r
    join members m on m.id = r.member_id
    cross join members a
    where r.done_at is null and r.created_at > now() - interval '2 hours'
      and a.is_admin and a.active and a.id <> m.id;
  end if;

  -- Alunos: dia sem aula, aula cancelada ou aula extra lançada pelo coach (avisa uma vez, das 7h às 22h)
  if v_h between 7 and 22 then
    insert into _o
    select m.id, 'xcp', x.id::text,
           case when x.kind = 'extra' then '🆕 Aula extra ' || case when x.date = v_today then 'hoje' when x.date = v_today + 1 then 'amanhã' else 'dia ' || to_char(x.date, 'DD/MM') end || ' às ' || x.time
                when x.time is not null then '⏰ Aula das ' || x.time || ' cancelada ' || case when x.date = v_today then 'hoje' when x.date = v_today + 1 then 'amanhã' else 'dia ' || to_char(x.date, 'DD/MM') end
                else '😴 ' || case when x.date = v_today then 'Hoje' when x.date = v_today + 1 then 'Amanhã' else 'Dia ' || to_char(x.date, 'DD/MM') end || ' não tem aula' end,
           coalesce(nullif(x.note, ''), case when x.kind = 'extra' then 'Faça seu check-in no app 💪' else 'Programe seu treino 💪' end), './#checkin'
    from class_exceptions x
    cross join members m
    where x.notify and x.date >= v_today and x.created_at > now() - interval '12 hours'
      and m.active and not m.is_admin;
  end if;

  -- Alunos: na véspera (ao meio-dia), se amanhã não tem aula ou tem poucas aulas (ex.: domingo, sábado só às 9h). Liga/desliga em Horários.
  if v_h between 12 and 14 and coalesce((select notify_eve from app_settings where id = 1), false)
     and not exists (select 1 from class_exceptions x where x.notify and x.date = v_today + 1 and x.created_at > now() - interval '36 hours') then
    insert into _o
    select m.id, 'eve', (v_today + 1)::text,
           case when t.n = 0 then '😴 Amanhã não tem aula' else '📅 Amanhã só tem aula às ' || t.times end,
           coalesce((select nullif(x.note, '') from class_exceptions x where x.date = v_today + 1 and x.kind = 'closed' and x.time is null limit 1),
                    case when t.n = 0 then 'Descanse e volte com tudo 💪' else 'Faça seu check-in no app 💪' end), './#checkin'
    from (select count(*) n, string_agg(time, ' e ' order by time) times from class_times(v_today + 1)) t
    cross join members m
    where t.n <= 2 and t.n < (select count(*) from class_times(v_today))
      and m.active and not m.is_admin;
  end if;

  -- Alunos: lembrete de check-in às 6h, ao meio-dia e às 18h30 (só em dia com aula pela frente e para quem ainda não fez check-in hoje)
  if v_h in (6, 12) or v_now::time >= '18:30' and v_h = 18 then
    insert into _o
    select m.id, 'ci' || v_h, v_today::text,
           case v_h when 6 then '☀️ Bom dia! Já fez seu check-in?' when 12 then '⏰ Não esquece do check-in!' else '🌙 Ainda dá tempo de treinar hoje!' end,
           case v_h when 6 then 'Garanta sua vaga no treino de hoje: faça o check-in no app até 10 minutos antes da aula. 💪'
                    when 12 then 'Vai treinar hoje? Faça o check-in no app até 10 minutos antes da aula. 💪'
                    else 'Ainda tem aula hoje à noite. Faça o check-in no app até 10 minutos antes da aula. 💪' end, './#checkin'
    from members m
    where m.active and not m.is_admin and not m.checkin_blocked
      and (m.paid_until is null or pay_grace_until(m.paid_until) >= v_today)
      and exists (select 1 from class_times(v_today) s where (v_today + s.time::time) - v_now > interval '10 minutes')
      and not exists (select 1 from checkins c where c.member_id = m.id and c.date = v_today);
  end if;


  -- Alunos: às 21h avisa que o check-in de amanhã já está liberado (só se amanhã tem aula e a pessoa ainda não marcou)
  if v_h = 21 then
    insert into _o
    select m.id, 'ci21', (v_today + 1)::text, '🌙 Check-in de amanhã liberado!',
           'Já dá para garantir sua vaga no treino de amanhã. Faça o check-in no app. 💪', './#checkin'
    from members m
    where m.active and not m.is_admin and not m.checkin_blocked
      and (m.paid_until is null or pay_grace_until(m.paid_until) >= v_today + 1)
      and exists (select 1 from class_times(v_today + 1))
      and not exists (select 1 from checkins c where c.member_id = m.id and c.date = v_today + 1);
  end if;


  -- Alunos: "treino lançado" quando o treino fica visível (23h da véspera). Se o coach lançar depois das 23h,
  -- o aviso sai no dia, das 5h às 20h. Aproveita e lembra do check-in para quem ainda não marcou.
  if v_now::time >= time '23:00' or (v_now::time >= time '05:00' and v_now::time < time '20:00') then
    insert into _o
    select m.id, 'wod', w.date::text,
           case when w.date > v_today then '🏋️ Treino de amanhã lançado!' else '🏋️ Treino de hoje lançado!' end,
           case when exists (select 1 from checkins c where c.member_id = m.id and c.date = w.date)
                then 'Vem ver o que te espera. Seu check-in já está feito. 💪'
                else 'Vem ver o que te espera e já aproveita para fazer seu check-in. 💪' end,
           './'
    from (select distinct x.date from wods x
           where (v_now::time >= time '23:00' and x.date = v_today + 1)
              or (v_now::time < time '23:00' and x.date = v_today and x.created_at at time zone 'America/Sao_Paulo' >= (v_today - 1) + time '23:00')) w
    join members m on not m.is_admin and (m.active or m.left_at >= v_today - 90)
    where exists (select 1 from class_times(w.date));
  end if;


  -- Alunos: retrospectiva do ano pronta (31/12 a partir das 18h; a de 2026 sai assim que foi liberada).
  -- Só para quem treinou no ano e ainda não abriu; uma vez por ano (push_log).
  declare v_y int := case when to_char(v_today, 'MM-DD') = '12-31' and v_h >= 18 then extract(year from v_today)::int else extract(year from v_today)::int - 1 end;
  begin
    if v_y >= 2026 and v_today <= make_date(v_y + 1, 1, 30) and (v_h between 9 and 21 or to_char(v_today, 'MM-DD') = '12-31') then
      insert into _o
      select m.id, 'yr', v_y::text, '🎬 Seu ' || v_y || ' na família MyCross',
             split_part(regexp_replace(m.name, '^\s*\([^)]*\)\s*', ''), ' ', 1) || ', seu ' || v_y || ' na família MyCross está pronto. Vem ver o que você construiu.', './#yr'
      from members m
      where (m.active or m.left_at >= v_today - 90)
        and exists (select 1 from checkins c where c.member_id = m.id and not coalesce(c.no_show, false) and extract(year from c.date) = v_y)
        and not exists (select 1 from year_reviews y where y.member_id = m.id and y.year = v_y);
    end if;
  end;

  -- Alunos: desafios do mês. Se o coach lança antes de começar (e não tem outro ciclo rolando), avisa que já dá
  -- para ver; no dia em que começam, avisa que já dá para fazer. Das 7h às 21h. Vai também para quem está com a
  -- mensalidade vencida e para inativos há até 3 meses, para dar curiosidade de abrir o app.
  if v_h between 7 and 21 then
    insert into _o
    select m.id, 'chprev', c.start_date::text,
           '🎯 Desafios de ' || (array['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'])[extract(month from c.start_date)::int] || ' já estão no app!',
           'São ' || c.n || ' desafios novos. Já dá para ver; para fazer, é a partir de ' || to_char(c.start_date, 'DD/MM') || '. 👀', './'
    from (select start_date, count(*) n from challenges where start_date = (select min(start_date) from challenges where start_date > v_today) group by start_date) c
    cross join members m
    where not exists (select 1 from challenges x where x.start_date <= v_today and x.end_date >= v_today)
      and not m.is_admin and (m.active or m.left_at >= v_today - 90);

    insert into _o
    select m.id, 'chnew', c.start_date::text,
           '🎯 Começaram os desafios de ' || (array['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'])[extract(month from c.start_date)::int] || '!',
           'São ' || c.n || ' desafios esperando por você. Bora fazer! 💪', './'
    from (select start_date, count(*) n from challenges where start_date = v_today group by start_date) c
    cross join members m
    where not m.is_admin and (m.active or m.left_at >= v_today - 90);
  end if;

  -- Alunos: ~15 min antes da aula, quem fez check-in recebe com quantas pessoas vai treinar
  insert into _o
  select c.member_id, 'pre', v_today || ' ' || s.time, '⏰ Treino das ' || s.time || ' daqui a pouco!',
         case when coalesce(cardinality(o.a), 0) = 0 then 'Hoje é só você e o coach. Bora! 💪'
              else 'Você e mais ' || cardinality(o.a) || case when cardinality(o.a) = 1 then ' pessoa' else ' pessoas' end || '. Bora! 💪' end, './#checkin'
  from class_times(v_today) s
  join checkins c on c.date = v_today and c.time = s.time and not c.no_show
  join members me on me.id = c.member_id and me.active and not me.is_admin
  cross join lateral (
    select array_agg(x.nm order by x.nm) a from (
      select split_part(m2.name, ' ', 1) nm from checkins c2 join members m2 on m2.id = c2.member_id
       where c2.date = v_today and c2.time = s.time and not c2.no_show and c2.member_id <> c.member_id
      union all
      select split_part(t2.name, ' ', 1) from trials t2 where t2.trial_date = v_today and t2.time = s.time and not t2.canceled) x
  ) o
  where (v_today + s.time::time) - v_now > interval '9 minutes' and (v_today + s.time::time) - v_now <= interval '16 minutes';

  return query
  with novos as (
    insert into push_log (member_id, kind, key)
    select distinct o.member_id, o.kind, o.key from _o o
    where exists (select 1 from push_subscriptions s where s.member_id = o.member_id)
    on conflict do nothing
    returning push_log.member_id, push_log.kind, push_log.key
  )
  select o.member_id, o.title, o.body, o.url from _o o join novos n on n.member_id = o.member_id and n.kind = o.kind and n.key = o.key;
end $function$;

-- desafios-aviso-coaches.sql
-- Avisos dos desafios do mês também para os coaches.
CREATE OR REPLACE FUNCTION public.push_outbox()
 RETURNS TABLE(member_id uuid, title text, body text, url text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare
  v_now timestamp := now() at time zone 'America/Sao_Paulo';
  v_today date := v_now::date;
  v_h int := extract(hour from v_now);
begin
  create temp table if not exists _o (member_id uuid, kind text, key text, title text, body text, url text) on commit drop;
  truncate _o;

  -- Coach: resumo da aula ~30 min antes
  insert into _o
  select a.id, 'class', v_today || ' ' || s.time, 'Aula das ' || s.time,
         case count(c.id) when 0 then 'Nenhum check-in até agora' when 1 then '1 pessoa confirmada'
              else count(c.id) || ' pessoas confirmadas' end, './#checkin'
  from class_times(v_today) s
  cross join members a
  left join checkins c on c.date = v_today and c.time = s.time
  where a.is_admin and a.active
    and (v_today + s.time::time) - v_now > interval '0' and (v_today + s.time::time) - v_now <= interval '30 minutes'
  group by a.id, s.time;

  -- Coach: aluno voltou depois de 5 dias ou mais sem vir
  insert into _o
  select a.id, 'return', c.id::text, m.name || ' voltou! 💪',
         'Fez check-in para ' || case when c.date = v_today then 'hoje' else to_char(c.date, 'DD/MM') end || ' às ' || c.time
           || ', depois de ' || (c.date - p.last) || ' dias sem vir.', './#checkin'
  from checkins c
  join members m on m.id = c.member_id
  cross join lateral (select max(c2.date) as last from checkins c2 where c2.member_id = c.member_id and c2.date < c.date) p
  cross join members a
  where c.created_at > now() - interval '2 hours' and p.last is not null and c.date - p.last >= 5
    and a.is_admin and a.active and a.id <> m.id;

  -- Aluno: check-in bloqueado manualmente pelo coach (uma vez por bloqueio, das 7h às 22h)
  if v_h between 7 and 22 then
    insert into _o
    select m.id, 'blocked', m.blocked_at::text, 'Seu acesso ao check-in está bloqueado',
           'Sua mensalidade está em dia? Já enviou o comprovante? Se não enviou ou tem qualquer problema, toque aqui e fale com a administração.', './#checkin'
    from members m
    where m.active and not m.is_admin and m.checkin_blocked and m.blocked_at is not null and m.blocked_at > now() - interval '1 day';
  end if;

  if v_h between 9 and 21 then
    -- Aluno: mensalidade (amanhã, hoje e todo dia depois de vencida até pagar)
    insert into _o
    select m.id, 'due', v_today::text,
           case when m.paid_until = v_today + 1 then 'Sua mensalidade vence amanhã'
                when m.paid_until = v_today then 'Sua mensalidade vence hoje'
                else 'Sua mensalidade está vencida' end,
           coalesce((select 'Valor: R$ ' || replace(trim_scale(fee)::text, '.', ',') || '. ' from app_settings where id = 1 and fee is not null), '') ||
           case when m.paid_until >= v_today then 'Faça o pagamento para não perder o acesso ao treino e ao check-in.'
                else 'Sua mensalidade está em dia? Já enviou o comprovante? Se não enviou ou tem qualquer problema, toque aqui e fale com a administração.' end, './'
    from members m
    where m.active and not m.is_admin and m.paid_until is not null and m.paid_until <= v_today + 1;

    -- Aluno: 4 dias sem vir (uma vez por sumiço)
    insert into _o
    select m.id, 'away', l.last::text, 'Faz ' || (v_today - l.last) || ' dias que você não vem',
           'Bora treinar! 💪 Assinado: seu coach', './#checkin'
    from members m
    cross join lateral (select max(c.date) as last from checkins c where c.member_id = m.id) l
    where m.active and not m.is_admin and not m.checkin_blocked
      and l.last is not null and l.last < v_today and v_today - l.last >= 4
      and (m.paid_until is null or m.paid_until >= v_today);
  end if;

  -- Coach: aluno disse que fez um desafio (uma vez por lançamento, das 6h às 22h)
  if v_h between 6 and 22 then
    insert into _o
    select a.id, 'challenge', e.id::text, '🙋 ' || split_part(m.name, ' ', 1) || ' fez um desafio',
           trim_scale(e.amount)::text || ' ' || c.unit || ' de ' || lower(c.title) || '. Toque para confirmar.', './#desafios'
    from challenge_entries e
    join challenges c on c.id = e.challenge_id
    join members m on m.id = e.member_id
    cross join members a
    where e.status = 'pending' and e.created_at > now() - interval '2 hours'
      and a.is_admin and a.active and a.id <> m.id;
  end if;

  -- Coach: aluno pediu para marcar avaliação física (uma vez por pedido, das 6h às 22h)
  if v_h between 6 and 22 then
    insert into _o
    select a.id, 'eval', r.id::text, '📏 ' || split_part(m.name, ' ', 1) || ' quer marcar avaliação física',
           'Toque para ver e chamar no WhatsApp.', './#avaliacao'
    from eval_requests r
    join members m on m.id = r.member_id
    cross join members a
    where r.done_at is null and r.created_at > now() - interval '2 hours'
      and a.is_admin and a.active and a.id <> m.id;
  end if;

  -- Alunos: dia sem aula, aula cancelada ou aula extra lançada pelo coach (avisa uma vez, das 7h às 22h)
  if v_h between 7 and 22 then
    insert into _o
    select m.id, 'xcp', x.id::text,
           case when x.kind = 'extra' then '🆕 Aula extra ' || case when x.date = v_today then 'hoje' when x.date = v_today + 1 then 'amanhã' else 'dia ' || to_char(x.date, 'DD/MM') end || ' às ' || x.time
                when x.time is not null then '⏰ Aula das ' || x.time || ' cancelada ' || case when x.date = v_today then 'hoje' when x.date = v_today + 1 then 'amanhã' else 'dia ' || to_char(x.date, 'DD/MM') end
                else '😴 ' || case when x.date = v_today then 'Hoje' when x.date = v_today + 1 then 'Amanhã' else 'Dia ' || to_char(x.date, 'DD/MM') end || ' não tem aula' end,
           coalesce(nullif(x.note, ''), case when x.kind = 'extra' then 'Faça seu check-in no app 💪' else 'Programe seu treino 💪' end), './#checkin'
    from class_exceptions x
    cross join members m
    where x.notify and x.date >= v_today and x.created_at > now() - interval '12 hours'
      and m.active and not m.is_admin;
  end if;

  -- Alunos: na véspera (ao meio-dia), se amanhã não tem aula ou tem poucas aulas (ex.: domingo, sábado só às 9h). Liga/desliga em Horários.
  if v_h between 12 and 14 and coalesce((select notify_eve from app_settings where id = 1), false)
     and not exists (select 1 from class_exceptions x where x.notify and x.date = v_today + 1 and x.created_at > now() - interval '36 hours') then
    insert into _o
    select m.id, 'eve', (v_today + 1)::text,
           case when t.n = 0 then '😴 Amanhã não tem aula' else '📅 Amanhã só tem aula às ' || t.times end,
           coalesce((select nullif(x.note, '') from class_exceptions x where x.date = v_today + 1 and x.kind = 'closed' and x.time is null limit 1),
                    case when t.n = 0 then 'Descanse e volte com tudo 💪' else 'Faça seu check-in no app 💪' end), './#checkin'
    from (select count(*) n, string_agg(time, ' e ' order by time) times from class_times(v_today + 1)) t
    cross join members m
    where t.n <= 2 and t.n < (select count(*) from class_times(v_today))
      and m.active and not m.is_admin;
  end if;

  -- Alunos: lembrete de check-in às 6h, ao meio-dia e às 18h30 (só em dia com aula pela frente e para quem ainda não fez check-in hoje)
  if v_h in (6, 12) or v_now::time >= '18:30' and v_h = 18 then
    insert into _o
    select m.id, 'ci' || v_h, v_today::text,
           case v_h when 6 then '☀️ Bom dia! Já fez seu check-in?' when 12 then '⏰ Não esquece do check-in!' else '🌙 Ainda dá tempo de treinar hoje!' end,
           case v_h when 6 then 'Garanta sua vaga no treino de hoje: faça o check-in no app até 10 minutos antes da aula. 💪'
                    when 12 then 'Vai treinar hoje? Faça o check-in no app até 10 minutos antes da aula. 💪'
                    else 'Ainda tem aula hoje à noite. Faça o check-in no app até 10 minutos antes da aula. 💪' end, './#checkin'
    from members m
    where m.active and not m.is_admin and not m.checkin_blocked
      and (m.paid_until is null or pay_grace_until(m.paid_until) >= v_today)
      and exists (select 1 from class_times(v_today) s where (v_today + s.time::time) - v_now > interval '10 minutes')
      and not exists (select 1 from checkins c where c.member_id = m.id and c.date = v_today);
  end if;


  -- Alunos: às 21h avisa que o check-in de amanhã já está liberado (só se amanhã tem aula e a pessoa ainda não marcou)
  if v_h = 21 then
    insert into _o
    select m.id, 'ci21', (v_today + 1)::text, '🌙 Check-in de amanhã liberado!',
           'Já dá para garantir sua vaga no treino de amanhã. Faça o check-in no app. 💪', './#checkin'
    from members m
    where m.active and not m.is_admin and not m.checkin_blocked
      and (m.paid_until is null or pay_grace_until(m.paid_until) >= v_today + 1)
      and exists (select 1 from class_times(v_today + 1))
      and not exists (select 1 from checkins c where c.member_id = m.id and c.date = v_today + 1);
  end if;


  -- Alunos: "treino lançado" quando o treino fica visível (23h da véspera). Se o coach lançar depois das 23h,
  -- o aviso sai no dia, das 5h às 20h. Aproveita e lembra do check-in para quem ainda não marcou.
  if v_now::time >= time '23:00' or (v_now::time >= time '05:00' and v_now::time < time '20:00') then
    insert into _o
    select m.id, 'wod', w.date::text,
           case when w.date > v_today then '🏋️ Treino de amanhã lançado!' else '🏋️ Treino de hoje lançado!' end,
           case when exists (select 1 from checkins c where c.member_id = m.id and c.date = w.date)
                then 'Vem ver o que te espera. Seu check-in já está feito. 💪'
                else 'Vem ver o que te espera e já aproveita para fazer seu check-in. 💪' end,
           './'
    from (select distinct x.date from wods x
           where (v_now::time >= time '23:00' and x.date = v_today + 1)
              or (v_now::time < time '23:00' and x.date = v_today and x.created_at at time zone 'America/Sao_Paulo' >= (v_today - 1) + time '23:00')) w
    join members m on not m.is_admin and (m.active or m.left_at >= v_today - 90)
    where exists (select 1 from class_times(w.date));
  end if;


  -- Alunos: retrospectiva do ano pronta (31/12 a partir das 18h; a de 2026 sai assim que foi liberada).
  -- Só para quem treinou no ano e ainda não abriu; uma vez por ano (push_log).
  declare v_y int := case when to_char(v_today, 'MM-DD') = '12-31' and v_h >= 18 then extract(year from v_today)::int else extract(year from v_today)::int - 1 end;
  begin
    if v_y >= 2026 and v_today <= make_date(v_y + 1, 1, 30) and (v_h between 9 and 21 or to_char(v_today, 'MM-DD') = '12-31') then
      insert into _o
      select m.id, 'yr', v_y::text, '🎬 Seu ' || v_y || ' na família MyCross',
             split_part(regexp_replace(m.name, '^\s*\([^)]*\)\s*', ''), ' ', 1) || ', seu ' || v_y || ' na família MyCross está pronto. Vem ver o que você construiu.', './#yr'
      from members m
      where (m.active or m.left_at >= v_today - 90)
        and exists (select 1 from checkins c where c.member_id = m.id and not coalesce(c.no_show, false) and extract(year from c.date) = v_y)
        and not exists (select 1 from year_reviews y where y.member_id = m.id and y.year = v_y);
    end if;
  end;

  -- Alunos: desafios do mês. Se o coach lança antes de começar (e não tem outro ciclo rolando), avisa que já dá
  -- para ver; no dia em que começam, avisa que já dá para fazer. Das 7h às 21h. Vai também para quem está com a
  -- mensalidade vencida e para inativos há até 3 meses, para dar curiosidade de abrir o app.
  if v_h between 7 and 21 then
    insert into _o
    select m.id, 'chprev', c.start_date::text,
           '🎯 Desafios de ' || (array['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'])[extract(month from c.start_date)::int] || ' já estão no app!',
           'São ' || c.n || ' desafios novos. Já dá para ver; para fazer, é a partir de ' || to_char(c.start_date, 'DD/MM') || '. 👀', './'
    from (select start_date, count(*) n from challenges where start_date = (select min(start_date) from challenges where start_date > v_today) group by start_date) c
    cross join members m
    where not exists (select 1 from challenges x where x.start_date <= v_today and x.end_date >= v_today)
      and (m.active or (not m.is_admin and m.left_at >= v_today - 90));

    insert into _o
    select m.id, 'chnew', c.start_date::text,
           '🎯 Começaram os desafios de ' || (array['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'])[extract(month from c.start_date)::int] || '!',
           'São ' || c.n || ' desafios esperando por você. Bora fazer! 💪', './'
    from (select start_date, count(*) n from challenges where start_date = v_today group by start_date) c
    cross join members m
    where m.active or (not m.is_admin and m.left_at >= v_today - 90);
  end if;

  -- Alunos: ~15 min antes da aula, quem fez check-in recebe com quantas pessoas vai treinar
  insert into _o
  select c.member_id, 'pre', v_today || ' ' || s.time, '⏰ Treino das ' || s.time || ' daqui a pouco!',
         case when coalesce(cardinality(o.a), 0) = 0 then 'Hoje é só você e o coach. Bora! 💪'
              else 'Você e mais ' || cardinality(o.a) || case when cardinality(o.a) = 1 then ' pessoa' else ' pessoas' end || '. Bora! 💪' end, './#checkin'
  from class_times(v_today) s
  join checkins c on c.date = v_today and c.time = s.time and not c.no_show
  join members me on me.id = c.member_id and me.active and not me.is_admin
  cross join lateral (
    select array_agg(x.nm order by x.nm) a from (
      select split_part(m2.name, ' ', 1) nm from checkins c2 join members m2 on m2.id = c2.member_id
       where c2.date = v_today and c2.time = s.time and not c2.no_show and c2.member_id <> c.member_id
      union all
      select split_part(t2.name, ' ', 1) from trials t2 where t2.trial_date = v_today and t2.time = s.time and not t2.canceled) x
  ) o
  where (v_today + s.time::time) - v_now > interval '9 minutes' and (v_today + s.time::time) - v_now <= interval '16 minutes';

  return query
  with novos as (
    insert into push_log (member_id, kind, key)
    select distinct o.member_id, o.kind, o.key from _o o
    where exists (select 1 from push_subscriptions s where s.member_id = o.member_id)
    on conflict do nothing
    returning push_log.member_id, push_log.kind, push_log.key
  )
  select o.member_id, o.title, o.body, o.url from _o o join novos n on n.member_id = o.member_id and n.kind = o.kind and n.key = o.key;
end $function$;
