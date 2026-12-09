-- WhatsApp do coach para o aluno mandar o comprovante (pode rodar quantas vezes quiser)
-- Devolve só o telefone do primeiro coach cadastrado que tem telefone.
create or replace function public.coach_whatsapp() returns text
language sql stable security definer set search_path = public as $$
  select phone from members where is_admin and active and coalesce(phone, '') <> '' order by created_at limit 1
$$;
revoke execute on function public.coach_whatsapp() from public, anon;
grant execute on function public.coach_whatsapp() to authenticated;
