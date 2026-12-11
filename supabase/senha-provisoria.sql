-- Coach cria uma senha provisória para o aluno que esqueceu a senha.
-- O aluno continua com a mesma conta e o mesmo e-mail (não precisa fazer cadastro de novo).
create or replace function public.set_member_password(p_member uuid, p_password text)
returns text language plpgsql security definer set search_path = public, extensions, auth as $$
declare uid uuid; mail text;
begin
  if not is_admin() then raise exception 'Somente o administrador'; end if;
  if length(coalesce(p_password, '')) < 6 then raise exception 'A senha precisa ter pelo menos 6 caracteres'; end if;
  select user_id into uid from members where id = p_member and not is_admin;
  if uid is null then raise exception 'Esse aluno ainda não criou a conta no app'; end if;
  update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')), updated_at = now()
   where id = uid returning email into mail;
  if mail is null then raise exception 'Conta do aluno não encontrada'; end if;
  return mail;
end $$;
revoke all on function public.set_member_password(uuid, text) from public, anon;
grant execute on function public.set_member_password(uuid, text) to authenticated;
