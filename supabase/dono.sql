-- DONO DO BOX: só ele vê a aba Empresa (pode rodar quantas vezes quiser)
alter table public.members add column if not exists is_owner boolean not null default false;
-- Só o dono pode marcar/desmarcar alguém como dono
create or replace function public.guard_owner() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null
     and (tg_op = 'INSERT' and new.is_owner or tg_op = 'UPDATE' and new.is_owner is distinct from old.is_owner)
     and not exists (select 1 from members where user_id = auth.uid() and is_owner) then
    raise exception 'Só o dono pode mudar isso';
  end if;
  return new;
end $$;
drop trigger if exists guard_owner on public.members;
create trigger guard_owner before insert or update on public.members for each row execute function public.guard_owner();
