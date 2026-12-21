-- Uso do app: quantas vezes cada aluno entra por dia (conta de novo a cada volta ao app depois de 10 min).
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
