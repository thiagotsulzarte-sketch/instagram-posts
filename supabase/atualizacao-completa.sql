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
