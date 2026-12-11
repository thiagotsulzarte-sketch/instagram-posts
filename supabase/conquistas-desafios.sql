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
