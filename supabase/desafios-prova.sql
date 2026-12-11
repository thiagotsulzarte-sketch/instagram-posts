-- Prova do desafio: o aluno pode mandar foto ou vídeo junto com o lançamento.
-- Pasta privada: só o próprio aluno e os coaches veem. O app apaga o arquivo depois que o coach valida (economiza espaço).
alter table public.challenge_entries add column if not exists proof_path text;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('challenge-proofs', 'challenge-proofs', false, 52428800, array['image/jpeg','image/png','image/webp','image/heic','video/mp4','video/quicktime','video/webm'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "provas ver" on storage.objects;
create policy "provas ver" on storage.objects for select to authenticated
  using (bucket_id = 'challenge-proofs' and (public.is_admin() or (storage.foldername(name))[1] = public.my_member_id()::text));
drop policy if exists "provas enviar" on storage.objects;
create policy "provas enviar" on storage.objects for insert to authenticated
  with check (bucket_id = 'challenge-proofs' and (public.is_admin() or (storage.foldername(name))[1] = public.my_member_id()::text));
drop policy if exists "provas apagar" on storage.objects;
create policy "provas apagar" on storage.objects for delete to authenticated
  using (bucket_id = 'challenge-proofs' and (public.is_admin() or (storage.foldername(name))[1] = public.my_member_id()::text));
