-- Aniversariantes de hoje para os alunos (só nome curto, sexo e se é coach; sem data nem idade).
-- Pode rodar quantas vezes quiser.
create or replace function public.birthdays_today()
returns table (id uuid, name text, sex text, is_admin boolean)
language sql stable security definer set search_path = public as $$
  with t as (select (now() at time zone 'America/Sao_Paulo')::date d)
  select m.id,
         case when array_length(regexp_split_to_array(trim(m.name), '\s+'), 1) > 1
              then split_part(trim(m.name), ' ', 1) || ' ' || (regexp_split_to_array(trim(m.name), '\s+'))[array_length(regexp_split_to_array(trim(m.name), '\s+'), 1)]
              else trim(m.name) end,
         m.sex, m.is_admin
  from members m, t
  where m.active and m.birth_date is not null
    and (to_char(m.birth_date, 'MM-DD') = to_char(t.d, 'MM-DD')
         or (to_char(m.birth_date, 'MM-DD') = '02-29' and to_char(t.d, 'MM-DD') = '02-28'
             and extract(day from (date_trunc('year', t.d) + interval '2 months' - interval '1 day')) = 28))
  order by m.is_admin desc, m.name
$$;
revoke execute on function public.birthdays_today() from public, anon;
grant execute on function public.birthdays_today() to authenticated;
