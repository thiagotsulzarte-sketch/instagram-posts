-- Vencimento no sábado, domingo, feriado nacional ou dia sem aula (box fechado):
-- o acesso continua liberado até o próximo dia útil (inclusive).
create or replace function public.easter_date(y int) returns date
language plpgsql immutable as $$
declare a int; b int; c int; d int; e int; f int; g int; h int; i int; k int; l int; m int; mo int; dy int;
begin
  a := y % 19; b := y / 100; c := y % 100; d := b / 4; e := b % 4; f := (b + 8) / 25; g := (b - f + 1) / 3;
  h := (19 * a + b - d - g + 15) % 30; i := c / 4; k := c % 4; l := (32 + 2 * e + 2 * i - h - k) % 7;
  m := (a + 11 * h + 22 * l) / 451; mo := (h + l - 7 * m + 114) / 31; dy := ((h + l - 7 * m + 114) % 31) + 1;
  return make_date(y, mo, dy);
end $$;

create or replace function public.is_off_day(d date) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare e date := public.easter_date(extract(year from d)::int);
begin
  if extract(isodow from d) in (6, 7) then return true; end if;
  if to_char(d, 'MM-DD') in ('01-01','04-21','05-01','09-07','10-12','11-02','11-15','11-20','12-25') then return true; end if;
  if d in (e - 48, e - 47, e - 2, e + 60) then return true; end if; -- carnaval, sexta-feira santa, corpus christi
  return exists (select 1 from class_exceptions x where x.date = d and x.kind = 'closed' and x.time is null);
end $$;

create or replace function public.pay_grace_until(d date) returns date
language plpgsql stable security definer set search_path = public as $$
declare g date := d; n int := 0;
begin
  if d is null then return null; end if;
  while public.is_off_day(g) and n < 15 loop g := g + 1; n := n + 1; end loop;
  return g;
end $$;

create or replace function public.member_ok() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where user_id = auth.uid() and active
    and (is_admin or paid_until is null or public.pay_grace_until(paid_until) >= (now() at time zone 'America/Sao_Paulo')::date))
$$;
