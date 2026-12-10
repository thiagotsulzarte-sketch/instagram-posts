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
