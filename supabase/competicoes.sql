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
