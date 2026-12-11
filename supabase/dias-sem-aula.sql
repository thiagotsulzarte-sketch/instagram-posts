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
