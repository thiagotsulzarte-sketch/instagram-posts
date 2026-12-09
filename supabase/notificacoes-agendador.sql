-- AGENDADOR DAS NOTIFICAÇÕES: a cada 5 minutos chama a função "notify" (pode rodar quantas vezes quiser)
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.unschedule(jobid) from cron.job where jobname = 'mycross-notify';
select cron.schedule('mycross-notify', '*/5 * * * *', $$
  select net.http_post(
    url := 'https://gtvfrsvbfyvxwhbqdcqw.supabase.co/functions/v1/notify',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select cron_secret from public.push_config where id = 1)),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
$$);
