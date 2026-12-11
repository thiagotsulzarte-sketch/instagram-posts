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
