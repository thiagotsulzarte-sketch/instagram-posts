-- Ranking de conquistas visível para todos (só nome + quantidade, sem detalhes).
alter table members add column if not exists ach_count int not null default 0;

-- O aluno grava a própria contagem; o coach grava a de todos (o app calcula as automáticas).
create or replace function public.set_ach_counts(p jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare r record; me uuid := (select id from members where user_id = auth.uid());
begin
  for r in select key::uuid id, value::int n from jsonb_each_text(p) loop
    if is_admin() or r.id = me then
      update members set ach_count = greatest(0, least(r.n, 1000)) where id = r.id and ach_count is distinct from greatest(0, least(r.n, 1000));
    end if;
  end loop;
end $$;
revoke all on function public.set_ach_counts(jsonb) from public, anon;
grant execute on function public.set_ach_counts(jsonb) to authenticated;

create or replace function public.ach_ranking()
returns table (member_id uuid, name text, n int) language sql stable security definer set search_path = public as $$
  select id, name, ach_count from members
   where active and not is_admin and ach_count > 0 and auth.uid() is not null
   order by ach_count desc, name;
$$;
revoke all on function public.ach_ranking() from public, anon;
grant execute on function public.ach_ranking() to authenticated;
