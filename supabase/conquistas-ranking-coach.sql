-- Coaches também entram no ranking de conquistas.
create or replace function public.ach_ranking(p_sex text default null)
returns table (member_id uuid, name text, n int, pos int) language sql stable security definer set search_path = public as $$
  with me as (select id from members where user_id = auth.uid()),
  r as (select id, name, ach_count, rank() over (order by ach_count desc)::int pos, row_number() over (order by ach_count desc, name) rn
          from members
         where active and ach_count > 0 and (p_sex is null or sex = p_sex))
  select id, name, ach_count, pos from r
   where auth.uid() is not null and (rn <= 10 or id = (select id from me))
   order by rn;
$$;
