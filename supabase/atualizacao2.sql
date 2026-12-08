-- Aniversário do aluno (só o coach usa)
alter table public.members add column if not exists birth_date date;

-- Mensalidades saíram deste app (vão ter um sistema próprio). Limpa o que a versão anterior criou, se existir.
drop table if exists public.payments;
alter table public.members drop column if exists due_day;
alter table public.members drop column if exists fee;

-- Foto do treino
alter table public.wods add column if not exists photo_url text;
insert into storage.buckets (id, name, public) values ('wod-photos', 'wod-photos', true) on conflict (id) do nothing;
drop policy if exists "wod photos ver" on storage.objects;
drop policy if exists "wod photos enviar" on storage.objects;
drop policy if exists "wod photos apagar" on storage.objects;
create policy "wod photos ver" on storage.objects for select to authenticated using (bucket_id = 'wod-photos');
create policy "wod photos enviar" on storage.objects for insert to authenticated with check (bucket_id = 'wod-photos' and public.is_admin());
create policy "wod photos apagar" on storage.objects for delete to authenticated using (bucket_id = 'wod-photos' and public.is_admin());
