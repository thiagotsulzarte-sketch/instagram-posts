-- TREINO SÓ LIBERA ÀS 23h DO DIA ANTERIOR (pode rodar quantas vezes quiser)
-- O coach vê tudo sempre. O aluno vê os treinos até hoje e, a partir das 23h, o de amanhã.
create or replace function public.wod_released(d date) returns boolean
language sql stable set search_path = public as $$
  select d <= (now() at time zone 'America/Sao_Paulo')::date
      or (d = (now() at time zone 'America/Sao_Paulo')::date + 1
          and (now() at time zone 'America/Sao_Paulo')::time >= time '23:00')
$$;
grant execute on function public.wod_released(date) to authenticated;

drop policy if exists sel on public.wods;
create policy sel on public.wods for select using (is_admin() or (member_ok() and wod_released(date)));
