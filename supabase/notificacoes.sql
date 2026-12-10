-- NOTIFICAÇÕES (pode rodar quantas vezes quiser; não apaga nenhum dado existente)
-- As chaves secretas (VAPID e senha do agendador) ficam só na tabela push_config, que nenhum aluno consegue ler.

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
drop policy if exists sel on public.push_subscriptions;
create policy sel on public.push_subscriptions for select using (member_id = my_member_id());

create table if not exists public.push_log (
  member_id uuid not null references public.members(id) on delete cascade,
  kind text not null,
  key text not null,
  sent_at timestamptz not null default now(),
  primary key (member_id, kind, key)
);
alter table public.push_log enable row level security;

create table if not exists public.push_config (
  id int primary key default 1 check (id = 1),
  vapid_public text not null,
  vapid_private text not null,
  vapid_subject text not null,
  cron_secret text not null
);
alter table public.push_config enable row level security;
revoke all on public.push_config, public.push_log from anon, authenticated;
revoke all on public.push_subscriptions from anon;
grant select on public.push_subscriptions to authenticated;
grant select on public.push_config to service_role;
grant select, insert, update, delete on public.push_subscriptions, public.push_log to service_role;

-- O app chama para ligar/desligar as notificações deste aparelho
create or replace function public.save_push(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = public as $$
declare v_member uuid := my_member_id();
begin
  if v_member is null then raise exception 'Faça login de novo'; end if;
  insert into push_subscriptions (member_id, endpoint, p256dh, auth) values (v_member, p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update set member_id = excluded.member_id, p256dh = excluded.p256dh, auth = excluded.auth;
end $$;
create or replace function public.remove_push(p_endpoint text) returns void
language sql security definer set search_path = public as $$
  delete from push_subscriptions where endpoint = p_endpoint and member_id = my_member_id();
$$;
revoke execute on function public.save_push(text, text, text), public.remove_push(text) from public, anon;
grant execute on function public.save_push(text, text, text), public.remove_push(text) to authenticated;

-- Regras: o que mandar agora. Cada aviso sai uma vez só (push_log). Só quem ativou recebe.
create or replace function public.push_outbox() returns table (member_id uuid, title text, body text, url text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  v_now timestamp := now() at time zone 'America/Sao_Paulo';
  v_today date := v_now::date;
  v_h int := extract(hour from v_now);
begin
  create temp table if not exists _o (member_id uuid, kind text, key text, title text, body text, url text) on commit drop;
  truncate _o;

  -- Coach: resumo da aula ~30 min antes
  insert into _o
  select a.id, 'class', v_today || ' ' || s.time, 'Aula das ' || s.time,
         case count(c.id) when 0 then 'Nenhum check-in até agora' when 1 then '1 pessoa confirmada'
              else count(c.id) || ' pessoas confirmadas' end, './#checkin'
  from class_slots s
  cross join members a
  left join checkins c on c.date = v_today and c.time = s.time
  where a.is_admin and a.active and s.weekday = extract(dow from v_today)
    and (v_today + s.time::time) - v_now > interval '0' and (v_today + s.time::time) - v_now <= interval '30 minutes'
  group by a.id, s.time;

  -- Coach: aluno voltou depois de 5 dias ou mais sem vir
  insert into _o
  select a.id, 'return', c.id::text, m.name || ' voltou! 💪',
         'Fez check-in para ' || case when c.date = v_today then 'hoje' else to_char(c.date, 'DD/MM') end || ' às ' || c.time
           || ', depois de ' || (c.date - p.last) || ' dias sem vir.', './#checkin'
  from checkins c
  join members m on m.id = c.member_id
  cross join lateral (select max(c2.date) as last from checkins c2 where c2.member_id = c.member_id and c2.date < c.date) p
  cross join members a
  where c.created_at > now() - interval '2 hours' and p.last is not null and c.date - p.last >= 5
    and a.is_admin and a.active and a.id <> m.id;

  -- Aluno: check-in bloqueado manualmente pelo coach (uma vez por bloqueio, das 7h às 22h)
  if v_h between 7 and 22 then
    insert into _o
    select m.id, 'blocked', m.blocked_at::text, 'Seu acesso ao check-in está bloqueado',
           'Sua mensalidade está em dia? Já enviou o comprovante? Se não enviou ou tem qualquer problema, toque aqui e fale com o coach no WhatsApp.', './#checkin'
    from members m
    where m.active and not m.is_admin and m.checkin_blocked and m.blocked_at is not null and m.blocked_at > now() - interval '1 day';
  end if;

  if v_h between 9 and 21 then
    -- Aluno: mensalidade (amanhã, hoje e todo dia depois de vencida até pagar)
    insert into _o
    select m.id, 'due', v_today::text,
           case when m.paid_until = v_today + 1 then 'Sua mensalidade vence amanhã'
                when m.paid_until = v_today then 'Sua mensalidade vence hoje'
                else 'Sua mensalidade está vencida' end,
           case when m.paid_until >= v_today then 'Faça o pagamento para não perder o acesso ao treino e ao check-in.'
                else 'Sua mensalidade está em dia? Já enviou o comprovante? Se não enviou ou tem qualquer problema, toque aqui e fale com o coach no WhatsApp.' end, './'
    from members m
    where m.active and not m.is_admin and m.paid_until is not null and m.paid_until <= v_today + 1;

    -- Aluno: 4 dias sem vir (uma vez por sumiço)
    insert into _o
    select m.id, 'away', l.last::text, 'Faz ' || (v_today - l.last) || ' dias que você não vem',
           'Bora treinar! 💪 Assinado: seu coach', './#checkin'
    from members m
    cross join lateral (select max(c.date) as last from checkins c where c.member_id = m.id) l
    where m.active and not m.is_admin and not m.checkin_blocked
      and l.last is not null and l.last < v_today and v_today - l.last >= 4
      and (m.paid_until is null or m.paid_until >= v_today);
  end if;

  return query
  with novos as (
    insert into push_log (member_id, kind, key)
    select distinct o.member_id, o.kind, o.key from _o o
    where exists (select 1 from push_subscriptions s where s.member_id = o.member_id)
    on conflict do nothing
    returning push_log.member_id, push_log.kind, push_log.key
  )
  select o.member_id, o.title, o.body, o.url from _o o join novos n on n.member_id = o.member_id and n.kind = o.kind and n.key = o.key;
end $$;
revoke execute on function public.push_outbox() from public, anon, authenticated;
grant execute on function public.push_outbox() to service_role;
