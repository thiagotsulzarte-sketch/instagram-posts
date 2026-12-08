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

-- WhatsApp do aluno e data em que o coach falou com ele (tira do alerta de faltas por 7 dias)
alter table public.members add column if not exists phone text;
alter table public.members add column if not exists contacted_at date;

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
