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
