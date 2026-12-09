// Envia as notificações do MyCross. É chamada pelo agendador do banco a cada 5 minutos.
// As regras (quem recebe o quê) ficam no banco, na função push_outbox().
import { createClient } from 'npm:@supabase/supabase-js@2.49.4';
import webpush from 'npm:web-push@3.6.7';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

Deno.serve(async req => {
  const { data: cfg, error: e1 } = await db.from('push_config').select('*').eq('id', 1).single();
  if (e1 || !cfg) return new Response('sem configuração: ' + (e1?.message ?? ''), { status: 500 });
  if (req.headers.get('x-cron-secret') !== cfg.cron_secret) return new Response('não autorizado', { status: 401 });
  webpush.setVapidDetails(cfg.vapid_subject, cfg.vapid_public, cfg.vapid_private);

  const body = await req.json().catch(() => ({}));
  // Teste manual: { "test_member": "<id>" } manda uma notificação de teste só para essa pessoa
  const msgs = body.test_member
    ? [{ member_id: body.test_member, title: 'MyCross 💪', body: 'Notificações ativadas! Assim que você vai receber os avisos.', url: './' }]
    : ((await db.rpc('push_outbox')).data ?? []);
  if (!msgs.length) return Response.json({ sent: 0 });

  const ids = [...new Set(msgs.map((m: { member_id: string }) => m.member_id))];
  const { data: subs } = await db.from('push_subscriptions').select('*').in('member_id', ids);
  let sent = 0, gone = 0, failed = 0;
  await Promise.all(msgs.flatMap((m: { member_id: string; title: string; body: string; url: string }) =>
    (subs ?? []).filter(s => s.member_id === m.member_id).map(async s => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify({ title: m.title, body: m.body, url: m.url }), { TTL: 3600 * 6, urgency: 'high' });
        sent++;
      } catch (err) {
        const code = (err as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) { gone++; await db.from('push_subscriptions').delete().eq('id', s.id); } else failed++;
      }
    })));
  return Response.json({ sent, gone, failed });
});
