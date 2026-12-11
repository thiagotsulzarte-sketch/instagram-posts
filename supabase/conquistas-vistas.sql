-- Conquistas que o aluno já viu (para mostrar o aviso de "você ganhou" só uma vez, em qualquer aparelho).
alter table public.members add column if not exists ach_seen text[];
create or replace function public.mark_ach_seen(p_keys text[]) returns void
language sql security definer set search_path = public as $$
  update members set ach_seen = array(select distinct k from unnest(coalesce(ach_seen, '{}') || coalesce(p_keys, '{}')) k)
  where id = my_member_id();
$$;
revoke execute on function public.mark_ach_seen(text[]) from public, anon;
grant execute on function public.mark_ach_seen(text[]) to authenticated;
