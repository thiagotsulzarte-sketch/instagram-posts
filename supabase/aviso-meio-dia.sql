-- Aviso de "amanhã não tem aula" ligado e enviado ao meio-dia; WhatsApp do coach = dono do box primeiro.
update public.app_settings set notify_eve = true where id = 1;
create or replace function public.coach_contact() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('name', name, 'phone', phone) from members
  where is_admin and active and coalesce(phone, '') <> '' order by is_owner desc, created_at limit 1
$$;
