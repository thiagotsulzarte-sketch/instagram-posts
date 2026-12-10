-- Excluir aluno de vez: o app apaga a linha em members e o banco apaga junto
-- (on delete cascade) PRs, scores, check-ins, pagamentos e notificações dele.
-- Trava: administradores/dono nunca podem ser excluídos (tire o admin antes).
create or replace function public.guard_member_delete() returns trigger
language plpgsql as $$
begin
  if old.is_admin or coalesce(old.is_owner, false) then
    raise exception 'Administradores não podem ser excluídos. Tire de administrador antes.';
  end if;
  return old;
end $$;

drop trigger if exists guard_member_delete on public.members;
create trigger guard_member_delete before delete on public.members
  for each row execute function public.guard_member_delete();
