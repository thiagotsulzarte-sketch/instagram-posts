-- ÚLTIMO ACESSO: registra quando cada pessoa abriu o app (pode rodar quantas vezes quiser)
alter table public.members add column if not exists last_seen_at timestamptz;
create or replace function public.touch_seen() returns void
language sql security definer set search_path = public as $$
  update members set last_seen_at = now() where user_id = auth.uid();
$$;
revoke execute on function public.touch_seen() from public, anon;
grant execute on function public.touch_seen() to authenticated;
