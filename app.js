{
'use strict';

/* ================= básico ================= */
const CFG = window.MYCROSS_CONFIG || {};
const GYM = CFG.gymName || 'MyCross';
const APP_VERSION = 228;
const DEMO = !CFG.supabaseUrl || !CFG.supabaseKey || new URLSearchParams(location.search).has('demo');
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const pad2 = n => String(n).padStart(2, '0');
const dstr = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const todayStr = () => dstr(new Date());
/** Treino de amanhã libera para os alunos às RELEASE_HOUR do dia anterior (o banco confere o mesmo horário). */
const RELEASE_HOUR = 23;
const tomorrowStr = () => { const d = new Date(); d.setDate(d.getDate() + 1); return dstr(d); };
const releaseDay = date => { const [y, m, d] = date.split('-').map(Number); const x = new Date(y, m - 1, d - 1); return `${pad2(x.getDate())}/${pad2(x.getMonth() + 1)}`; };
const wodReleased = date => date <= todayStr() || (date === tomorrowStr() && new Date().getHours() >= RELEASE_HOUR);
const addDays = n => { const d = new Date(); d.setDate(d.getDate() + n); return dstr(d); };
const fmtDate = s => { const [y, m, d] = s.split('-'); return `${+d} de ${MESES[m - 1]} de ${y}`; };
const fmtShort = s => { const [y, m, d] = s.split('-'); return `${d}/${m}/${y.slice(2)}`; };
const dayBadge = (s, future) => { const [, m, d] = s.split('-'); return `<div class="date${future ? ' future' : ''}"><b>${+d}</b><span>${MESES[m - 1]}</span></div>`; };
const firstName = n => String(n || '').split(' ')[0];

const UNITS = {
  kg: { label: 'Carga (kg)', suf: 'kg', lower: false },
  tempo: { label: 'Tempo', suf: '', lower: true },
  reps: { label: 'Repetições', suf: 'reps', lower: false },
  rounds: { label: 'Rounds + reps', suf: '', lower: false },
  metros: { label: 'Distância (m)', suf: 'm', lower: false },
  hold: { label: 'Tempo (quanto mais, melhor)', suf: '', lower: false }
};
/** Medidas em minutos:segundos ("tempo" = quanto menos melhor; "hold" = sustentar, quanto mais melhor, ex.: prancha). */
const isTime = u => u === 'tempo' || u === 'hold';
const CAT_ORDER = ['Levantamento', 'Complex de LPO', 'Halteres e Kettlebell', 'Ginástica', 'Complex de ginástica', 'Cardio', 'Benchmark (Girls)', 'Hero WOD'];

function fmtVal(unit, v) {
  if (unit === 'feito') return '✓';
  if (v == null || isNaN(v)) return '–';
  v = Number(v);
  if (isTime(unit)) {
    v = Math.round(v);
    const h = Math.floor(v / 3600), m = Math.floor(v % 3600 / 60), s = v % 60;
    return h ? `${h}:${pad2(m)}:${pad2(s)}` : `${m}:${pad2(s)}`;
  }
  if (unit === 'rounds') { const r = Math.floor(v / 1000), x = Math.round(v % 1000); return x ? `${r}+${x}` : `${r}`; }
  return v.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
}
function unitSuf(unit, v) {
  if (unit === 'rounds') return 'rounds';
  if (isTime(unit)) return 'min';
  return UNITS[unit]?.suf || '';
}
const fmtFull = (unit, v) => { const s = unitSuf(unit, v); return isTime(unit) ? fmtVal(unit, v) : `${fmtVal(unit, v)} ${s}`; };
const isBetter = (unit, a, b) => UNITS[unit]?.lower ? a < b : a > b;
function deltaTxt(unit, a, b) {
  if (unit === 'rounds') return '';
  const up = isBetter(unit, a, b), d = Math.abs(a - b);
  const sign = unit === 'tempo' ? (up ? '−' : '+') : (up ? '+' : '−');
  return sign + (isTime(unit) ? fmtVal('tempo', d) : `${fmtVal(unit, d)} ${UNITS[unit].suf}`);
}
function trend(unit, cur, prev) {
  if (prev == null) return { k: 'eq', t: '1ª marca' };
  if (Number(cur) === Number(prev)) return { k: 'eq', t: 'Igual' };
  const up = isBetter(unit, cur, prev);
  return { k: up ? 'up' : 'down', t: `${up ? '▲ Superou' : '▼ Regrediu'} ${deltaTxt(unit, cur, prev)}`.trim() };
}
const pill = (k, t) => `<span class="pill ${k}">${esc(t)}</span>`;

function valueFields(unit, v, pre = '') {
  if (unit === 'feito') return '';
  if (isTime(unit)) {
    const hh = v != null ? Math.floor(v / 3600) : 0, m = v != null ? Math.floor((hh ? v % 3600 : v) / 60) : '', s = v != null ? Math.round(v % 60) : '';
    return `<div class="three"><label class="f">Horas<input name="${pre}vh" inputmode="numeric" value="${hh || ''}" placeholder="0"></label><label class="f">Minutos<input name="${pre}vm" inputmode="numeric" value="${m}" placeholder="0"></label>
      <label class="f">Segundos<input name="${pre}vs" inputmode="numeric" value="${s}" placeholder="0"></label></div>`;
  }
  if (unit === 'rounds') {
    const r = v != null ? Math.floor(v / 1000) : '', x = v != null ? Math.round(v % 1000) : '';
    return `<div class="two"><label class="f">Rounds<input name="${pre}vr" inputmode="numeric" value="${r}"${pre ? '' : ' required'}></label>
      <label class="f">Reps a mais<input name="${pre}vx" inputmode="numeric" value="${x}" placeholder="0"></label></div>`;
  }
  const lab = { kg: 'Carga (kg)', reps: 'Repetições', metros: 'Metros' }[unit] || 'Valor';
  return `<label class="f">${lab}<input name="${pre}v" inputmode="decimal" value="${v != null ? String(v).replace('.', ',') : ''}"${pre ? '' : ' required'}></label>`;
}
function readValue(unit, fd, pre = '') {
  if (unit === 'feito') return 1;
  const n = k => { const s = String(fd.get(pre + k) ?? '').trim().replace(',', '.'); return s === '' ? 0 : Number(s); };
  let v;
  if (isTime(unit)) {
    const raw = String(fd.get(pre + 'vm') ?? '').trim(), mm = raw.match(/^(\d+)\s*[:'’]\s*(\d{1,2})$/);
    const hms = raw.match(/^(\d+)\s*:\s*(\d{1,2})\s*:\s*(\d{1,2})$/);
    if (hms) v = Number(hms[1]) * 3600 + Number(hms[2]) * 60 + Number(hms[3]);
    else if (mm) v = n('vh') * 3600 + Number(mm[1]) * 60 + Number(mm[2]);
    else { if (n('vs') >= 60) throw new Error('Segundos vão de 0 a 59'); if (n('vh') && n('vm') >= 60) throw new Error('Com horas, os minutos vão de 0 a 59'); v = n('vh') * 3600 + n('vm') * 60 + n('vs'); }
  }
  else if (unit === 'rounds') { if (n('vx') >= 1000) throw new Error('Reps a mais inválidas'); v = n('vr') * 1000 + n('vx'); }
  else v = n('v');
  if (!isFinite(v) || v <= 0) throw new Error('Informe um valor válido');
  return v;
}

/* ================= banco: Supabase ================= */
function trErr(msg) {
  const m = String(msg || '');
  const map = [
    [/Invalid login credentials/i, 'E-mail ou senha incorretos.'],
    [/already registered|already been registered/i, 'Este e-mail já tem conta. Use "Entrar".'],
    [/at least 6/i, 'A senha precisa ter pelo menos 6 caracteres.'],
    [/Email not confirmed/i, 'Confirme seu e-mail pelo link enviado e tente de novo.'],
    [/rate limit|too many/i, 'Muitas tentativas. Espere alguns minutos.'],
    [/duplicate key.*email/i, 'Já existe um aluno com este e-mail.'],
    [/duplicate key/i, 'Esse registro já existe.'],
    [/should be different|same.*password/i, 'A nova senha precisa ser diferente da atual.'],
    [/Failed to fetch|NetworkError/i, 'Sem conexão com a internet.']
  ];
  for (const [re, t] of map) if (re.test(m)) return t;
  return m;
}

function supaBackend() {
  const sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  const chk = ({ data, error }) => { if (error) throw new Error(trErr(error.message)); return data; };
  return {
    async session() { const { data } = await sb.auth.getSession(); return data.session; },
    async signIn(email, password) { chk(await sb.auth.signInWithPassword({ email, password })); },
    async signUp(email, password) { const d = chk(await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } })); return !!d.session; },
    async signOut() { await sb.auth.signOut(); },
    async resetPw(email) { chk(await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname })); },
    async updatePw(password) { chk(await sb.auth.updateUser({ password })); },
    async checkPw(password) {
      const email = (await this.session())?.user?.email; if (!email) throw new Error('Entre de novo e tente outra vez.');
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw new Error(/Invalid login/i.test(error.message) ? 'A senha atual está errada.' : trErr(error.message));
    },
    onRecovery(cb) { sb.auth.onAuthStateChange(ev => { if (ev === 'PASSWORD_RECOVERY') cb(); }); },
    async rpc(fn, args) { return chk(await sb.rpc(fn, args || {})); },
    async me() {
      const s = await this.session(); if (!s) return null;
      const rows = chk(await sb.from('members').select('*').eq('user_id', s.user.id));
      return rows[0] || null;
    },
    async email() { return (await this.session())?.user?.email || ''; },
    async all(t) {
      let out = [], from = 0;
      for (;;) {
        const rows = chk(await sb.from(t).select('*').order('created_at').range(from, from + 999));
        out = out.concat(rows);
        if (rows.length < 1000) return out;
        from += 1000;
      }
    },
    async insert(t, row) { return chk(await sb.from(t).insert(row).select().single()); },
    async update(t, id, patch) { return chk(await sb.from(t).update(patch).eq('id', id).select().single()); },
    async remove(t, id) { chk(await sb.from(t).delete().eq('id', id)); },
    async upsert(t, row, on) { return chk(await sb.from(t).upsert(row, { onConflict: on }).select().single()); },
    async upload(path, blob) {
      const st = sb.storage.from('wod-photos');
      chk(await st.upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' }));
      return st.getPublicUrl(path).data.publicUrl;
    },
    async removeFile(url) { const i = url.indexOf('/wod-photos/'); if (i > 0) await sb.storage.from('wod-photos').remove([decodeURIComponent(url.slice(i + 12))]); },
    /* provas dos desafios: pasta privada, abre com link temporário */
    async proofUp(path, blob, type) { chk(await sb.storage.from('challenge-proofs').upload(path, blob, { contentType: type })); return path; },
    async proofUrl(path) { const r = await sb.storage.from('challenge-proofs').createSignedUrl(path, 600); if (r.error) throw r.error; return r.data.signedUrl; },
    async proofDel(path) { await sb.storage.from('challenge-proofs').remove([path]); }
  };
}

/* ================= banco: demonstração ================= */
const MOVES = `Back Squat|Levantamento|kg;Front Squat|Levantamento|kg;Overhead Squat|Levantamento|kg;Deadlift|Levantamento|kg;Sumo Deadlift|Levantamento|kg;Clean|Levantamento|kg;Power Clean|Levantamento|kg;Squat Clean|Levantamento|kg;Hang Clean|Levantamento|kg;Hang Power Clean|Levantamento|kg;Clean and Jerk|Levantamento|kg;Snatch|Levantamento|kg;Power Snatch|Levantamento|kg;Squat Snatch|Levantamento|kg;Hang Snatch|Levantamento|kg;Hang Power Snatch|Levantamento|kg;Shoulder Press|Levantamento|kg;Push Press|Levantamento|kg;Push Jerk|Levantamento|kg;Split Jerk|Levantamento|kg;Bench Press|Levantamento|kg;Thruster|Levantamento|kg;Cluster|Levantamento|kg;Sumo Deadlift High Pull (SDHP)|Levantamento|kg;Deadlift + Front Squat + Clean and Jerk|Complex de LPO|kg;Hang Power Clean + Power Clean|Complex de LPO|kg;Power Snatch + Overhead Squat|Complex de LPO|kg;Bear Complex|Complex de LPO|kg;2 Toes to Bar + 1 Pull-up (máx. rounds unbroken)|Complex de ginástica|rounds;2 Pull-ups + 1 Bar Muscle-up (máx. rounds unbroken)|Complex de ginástica|rounds;3 Butterfly + 3 Toes to Bar (máx. rounds unbroken)|Complex de ginástica|rounds;2 Toes to Bar + 2 Butterfly (máx. rounds unbroken)|Complex de ginástica|rounds;3 Butterfly + 1 Bar Muscle-up (máx. rounds unbroken)|Complex de ginástica|rounds;Pull-up (máx. reps)|Ginástica|reps;Butterfly Pull-up (máx. reps unbroken)|Ginástica|reps;Strict Pull-up (máx. reps)|Ginástica|reps;Chest to Bar (máx. reps)|Ginástica|reps;Bar Muscle-up (máx. reps)|Ginástica|reps;Ring Muscle-up (máx. reps)|Ginástica|reps;Toes to Bar (máx. reps)|Ginástica|reps;Handstand Push-up (máx. reps)|Ginástica|reps;Strict HSPU (máx. reps)|Ginástica|reps;Double Under (máx. reps)|Ginástica|reps;Handstand Walk|Ginástica|metros;Wall Ball (máx. reps)|Ginástica|reps;Burpee (máx. reps)|Ginástica|reps;Box Jump (máx. reps)|Ginástica|reps;Burpee Box Jump Over (máx. reps)|Ginástica|reps;Pistol (máx. reps)|Ginástica|reps;Prancha|Ginástica|hold;Flexão (máx. reps)|Ginástica|reps;Wall Walk (máx. reps)|Ginástica|reps;Rope Climb (máx. subidas)|Ginástica|reps;Devil Press|Halteres e Kettlebell|kg;Devil Press Alternado|Halteres e Kettlebell|kg;Dumbbell Snatch|Halteres e Kettlebell|kg;Dumbbell Snatch Alternado|Halteres e Kettlebell|kg;Dumbbell Clean and Jerk|Halteres e Kettlebell|kg;Dumbbell Clean and Jerk Alternado|Halteres e Kettlebell|kg;Dumbbell Thruster|Halteres e Kettlebell|kg;Dumbbell Push Press|Halteres e Kettlebell|kg;Kettlebell Swing|Halteres e Kettlebell|kg;Turkish Get-up|Halteres e Kettlebell|kg;Remo 500 m|Cardio|tempo;Remo 1000 m|Cardio|tempo;Remo 2000 m|Cardio|tempo;Corrida 400 m|Cardio|tempo;Corrida 1 km|Cardio|tempo;Corrida 5 km|Cardio|tempo;Fran|Benchmark (Girls)|tempo;Grace|Benchmark (Girls)|tempo;Isabel|Benchmark (Girls)|tempo;Diane|Benchmark (Girls)|tempo;Elizabeth|Benchmark (Girls)|tempo;Helen|Benchmark (Girls)|tempo;Karen|Benchmark (Girls)|tempo;Annie|Benchmark (Girls)|tempo;Jackie|Benchmark (Girls)|tempo;Nancy|Benchmark (Girls)|tempo;Amanda|Benchmark (Girls)|tempo;Linda|Benchmark (Girls)|tempo;Eva|Benchmark (Girls)|tempo;Kelly|Benchmark (Girls)|tempo;Cindy|Benchmark (Girls)|rounds;Mary|Benchmark (Girls)|rounds;Chelsea|Benchmark (Girls)|rounds;Murph|Hero WOD|tempo;Murph com colete|Hero WOD|tempo;DT|Hero WOD|tempo;JT|Hero WOD|tempo;Michael|Hero WOD|tempo;Randy|Hero WOD|tempo;Kalsu|Hero WOD|tempo;Bull|Hero WOD|tempo;Loredo|Hero WOD|tempo;Nate|Hero WOD|rounds;Badger|Hero WOD|tempo`
  .split(';').map(s => s.split('|'));

const newCode = () => Math.random().toString(16).slice(2, 8).toUpperCase();

function buildDemo() {
  let seed = 11;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const movements = MOVES.map((m, i) => ({ id: 'mv' + i, name: m[0], category: m[1], unit: m[2] }));
  const mv = n => movements.find(m => m.name === n);
  const people = [['Coach (você)', 'coach@mycross.com.br', 'M', 1], ['Ana Souza', 'ana@exemplo.com', 'F'], ['Bruno Lima', 'bruno@exemplo.com', 'M'],
    ['Carla Dias', 'carla@exemplo.com', 'F'], ['Diego Rocha', 'diego@exemplo.com', 'M'], ['Fernanda Alves', 'fernanda@exemplo.com', 'F'],
    ['Gabriel Costa', 'gabriel@exemplo.com', 'M'], ['Rafael Nunes', 'rafael@exemplo.com', 'M'], ['Juliana Melo', 'juliana@exemplo.com', 'F', 0, 1]];
  const members = people.map((p, i) => ({ id: 'm' + i, name: p[0], email: p[1], sex: p[2], is_admin: !!p[3], is_owner: !!p[3], active: true, user_id: p[4] ? null : 'u' + i, invite_code: newCode(), created_at: '2026-01-05', phone: i % 3 === 2 ? null : `(11) 95555-01${pad2(i)}`, contacted_at: null, last_seen_at: p[4] ? null : new Date(Date.now() - [0, 1, 9, 2, 15, 0, 3, 30, 1, 5][i % 10] * 864e5).toISOString() }));
  members[8].created_at = addDays(-6);
  const evDefs = [['Clean and Jerk', '2026-01-19'], ['Back Squat', '2026-03-10'], ['Fran', '2026-04-20'], ['Murph', '2026-05-25'], ['Clean and Jerk', '2026-06-08'],
    ['Back Squat', '2026-09-15'], ['Fran', '2026-10-20'], ['Clean and Jerk', '2026-12-01'], ['Deadlift', addDays(7)]];
  const pr_events = evDefs.map((e, i) => ({ id: 'e' + i, movement_id: mv(e[0]).id, date: e[1], notes: i === 8 ? 'Aquecimento às 18h40. Tragam munhequeira.' : '', created_at: e[1] }));
  const base = { 'Clean and Jerk': [88, 56], 'Back Squat': [125, 82], 'Fran': [290, 350], 'Murph': [2950, 3250] };
  const ana = { e0: 52, e1: 82, e2: 370, e3: 3260, e4: 57, e5: 80, e6: 332, e7: 62 };
  const pr_results = [], seen = {};
  members.filter(m => m.user_id).forEach(m => {
    const f = 0.85 + rnd() * 0.3;
    pr_events.slice(0, 8).forEach(e => {
      const mov = movements.find(x => x.id === e.movement_id), key = m.id + mov.name;
      let v;
      if (m.id === 'm1') v = ana[e.id];
      else {
        if (rnd() < 0.18) return;
        const k = seen[key] = (seen[key] ?? -1) + 1;
        const [bm, bf] = base[mov.name], b = (m.sex === 'F' ? bf : bm) * f, step = 1 + k * (rnd() * 0.12 - 0.025);
        v = mov.unit === 'tempo' ? Math.round(b / step) : Math.round(b * step / 1) ;
      }
      pr_results.push({ id: 'r' + pr_results.length, event_id: e.id, member_id: m.id, value: v, notes: '', created_at: e.date });
    });
  });
  [['Deadlift', '2025-08-12', 90], ['Deadlift', '2026-02-03', 100], ['Snatch', '2026-02-20', 38], ['Snatch', '2026-07-14', 42]]
    .forEach(([n, date, value]) => pr_results.push({ id: 'r' + pr_results.length, event_id: null, movement_id: mv(n).id, date, member_id: 'm1', value, notes: '', created_at: date }));
  [['2026-05-05', 12], ['2026-08-18', 11], ['2026-11-10', 15]]
    .forEach(([date, value]) => pr_results.push({ id: 'r' + pr_results.length, event_id: null, movement_id: mv('Back Squat').id, date, member_id: 'm1', kind: 'reps', pct: 70, load: 57.5, value, notes: '', created_at: date }));
  pr_events.push({ id: 'e9', movement_id: mv('Back Squat').id, date: addDays(3), kind: 'reps', rm_reps: 1, pct: 75, notes: 'Máximo de repetições com 75% do seu 1RM', created_at: addDays(-1) });
  const wods = [
    { id: 'w10', date: addDays(1), title: 'EMOM 20', description: 'EMOM 20 min\n1: 12 Cal Row\n2: 10 Toes to Bar\n3: 8 Dumbbell Snatch 22,5/15 kg\n4: Descanso', score_type: 'reps', cap_minutes: 20 },
    { id: 'w9', date: addDays(0), title: 'Chipper de terça', description: 'Aquecimento\n3 rounds: 200 m corrida, 10 air squat, 10 PVC pass-through\n\nForça\nBack Squat 5x5 a 70%\n\nWOD · For time (cap 18 min)\n50 Double Under\n40 Wall Ball 9/6 kg\n30 Kettlebell Swing 24/16 kg\n20 Box Jump 60/50 cm\n10 Power Clean 60/40 kg', score_type: 'tempo', cap_minutes: 18 },
    { id: 'w0', date: addDays(-1), title: 'Thruster + Burpee', description: 'For time · 21-15-9\nThruster 43/30 kg\nBar-facing burpee', score_type: 'tempo', cap_minutes: 10 },
    { id: 'w1', date: addDays(-3), title: 'AMRAP 15', description: 'AMRAP 15 min\n5 Pull-up\n10 Push-up\n15 Air squat', score_type: 'rounds', cap_minutes: 15 },
    { id: 'w11', date: addDays(-40), title: 'AMRAP 15', description: 'AMRAP 15 min\n5 Pull-up\n10 Push-up\n15 Air squat', score_type: 'rounds', cap_minutes: 15 },
    { id: 'w2', date: addDays(-5), title: 'Força: Front Squat 3RM', description: 'Encontre a carga máxima para 3 repetições de Front Squat.', score_type: 'kg', cap_minutes: null }
  ];
  const wod_results = [];
  members.filter(m => m.user_id).forEach(m => {
    const fin = m.id === 'm1' ? true : rnd() > 0.3, rx = m.id === 'm1' ? true : rnd() > 0.35;
    wod_results.push({ id: 'wr' + wod_results.length, wod_id: 'w0', member_id: m.id, rx, finished: fin, value: fin ? (m.id === 'm1' ? 512 : 420 + Math.round(rnd() * 170)) : 120 + Math.round(rnd() * 40), notes: '' });
    if (m.id === 'm1' || rnd() > 0.2) wod_results.push({ id: 'wr' + wod_results.length, wod_id: 'w1', member_id: m.id, rx, finished: true, value: (m.id === 'm1' ? 14 : 11 + Math.floor(rnd() * 8)) * 1000 + Math.floor(rnd() * 30), notes: '' });
    if (m.id !== 'm1' && rnd() > 0.3) wod_results.push({ id: 'wr' + wod_results.length, wod_id: 'w2', member_id: m.id, rx: true, finished: true, value: Math.round((m.sex === 'F' ? 55 : 85) * (0.85 + rnd() * 0.3)), notes: '' });
  });
  const class_slots = [];
  [1, 2, 3, 4, 5].forEach(wd => ['07:00', '08:00', '09:00', '17:00', '18:00', '19:10', '20:20'].forEach(time => class_slots.push({ id: `s${wd}${time}`, weekday: wd, time, capacity: null })));
  class_slots.push({ id: 's6', weekday: 6, time: '09:00', capacity: null });
  const checkins = [];
  const busy = ['07:00', '18:00', '19:10', '08:00', '20:20', '17:00', '09:00'];
  for (let d = -120; d <= 0; d++) {
    const ds = addDays(d), [y, mo, da] = ds.split('-').map(Number), wd = new Date(y, mo - 1, da).getDay();
    members.filter(m => m.user_id).forEach((m, i) => {
      if (rnd() < 0.45) return;
      if ((m.id === 'm7' && d > -9) || (m.id === 'm6' && d > -5) || (m.id === 'm4' && d > -4)) return;
      const opts = class_slots.filter(s => s.weekday === wd); if (!opts.length) return;
      const time = wd === 6 ? '09:00' : busy[i % busy.length];
      checkins.push({ id: 'c' + checkins.length, member_id: m.id, date: ds, time });
    });
  }
  // vencimentos de exemplo (Ana vence em 2 dias; Diego e Gabriel vencidos)
  [null, addDays(2), addDays(20), addDays(5), addDays(-4), addDays(15), addDays(-9), addDays(25), null].forEach((d, i) => { members[i].paid_until = d; });
  const member_payments = [['m2', -10, 1, 180], ['m7', -5, 1, 180], ['m5', -15, 3, 500]].map(([mid, off, months, amount], i) => ({ id: 'mp' + i, member_id: mid, paid_at: addDays(off), months, amount, prev_until: null, new_until: members.find(m => m.id === mid).paid_until, created_at: addDays(off) }));
  // tempo de casa de exemplo (Ana completa 1 ano hoje)
  const ago = n => { const d = new Date(); d.setMonth(d.getMonth() - n); return dstr(d); };
  [ago(40), ago(12), ago(30), ago(7), ago(20), '2025-03-02', ago(3), ago(2), null].forEach((j, i) => { members[i].joined_at = j; });
  // aniversários de exemplo
  const md = n => addDays(n).slice(5);
  ['1994-' + md(0), '1990-03-12', '1997-' + md(3), '1988-07-21', '1995-' + md(12), '1992-01-30', '1999-09-02', null].forEach((b, i) => { members[i + 1].birth_date = b; });
  wod_results.filter(r => r.wod_id === 'w1').forEach(r => wod_results.push({ ...r, id: r.id + 'b', wod_id: 'w11', value: r.value - 1000 - 3, rx: false, rpe: 8, feel: 2 }));
  wod_results.filter(r => r.member_id === 'm1').forEach((r, i) => { r.feel = r.feel || [4, 3, 5, 1, 6, 7][i % 6]; });
  const dAgo = n => { const d = new Date(); d.setDate(d.getDate() - n); return dstr(d); };
  const body_evals = [['m1', -300, 68.5, 27, 23.1], ['m1', -200, 66.8, 25.2, 23.6], ['m1', -110, 65.2, 23.4, 24.2], ['m2', -40, 82, 15, 38]]
    .map(([m, d, w, f, mu], i) => ({ id: 'be' + i, member_id: m, date: addDays(d), weight: w, fat_pct: f, muscle_kg: mu, note: null, created_at: addDays(d) }));
  const competitions = [
    { id: 'cp6', member_id: 'm1', name: 'Open Interbox', date: dAgo(330), place: 18, total: 30, category: 'Iniciante', format: 'Individual', rating: 3, hard_moves: ['Double under', 'Pull-up'], good_moves: ['Remo'], notes: null, created_at: dAgo(330) },
    { id: 'cp7', member_id: 'm1', name: 'Arena Dupla', date: dAgo(120), place: 4, total: 24, category: 'Scaled', format: 'Dupla', rating: 5, hard_moves: ['Double under', 'Wall ball'], good_moves: ['Burpee', 'Remo'], notes: 'Muito divertido competir com a Bia!', created_at: dAgo(120) },
    { id: 'cp1', member_id: 'm1', name: 'Kvra Games', date: dAgo(40), place: 2, total: 28, category: 'Scaled', format: 'Dupla', rating: 5, hard_moves: ['Double under'], good_moves: ['Burpee'], notes: 'Primeira competição! Muito nervosa no começo, mas a energia da galera do box foi demais.', created_at: dAgo(40) },
    { id: 'cp2', member_id: 'm1', name: 'Desafio de Verão', date: dAgo(200), place: 7, total: 35, category: 'Iniciante', format: 'Individual', rating: 3, hard_moves: ['Pull-up', 'Thruster'], notes: 'Aprendi muito, quero voltar mais forte.', created_at: dAgo(200) },
    { id: 'cp3', member_id: 'm0', name: 'Kvra Games', date: dAgo(40), place: 1, total: 20, category: 'RX', notes: 'Campeão! Treino pago.', created_at: dAgo(40) },
    { id: 'cp4', member_id: 'm2', name: 'Kvra Games', date: dAgo(40), place: 5, total: 20, category: 'RX', notes: null, created_at: dAgo(40) },
    { id: 'cp5', member_id: 'm2', name: 'Odd Nation Sprint', date: dAgo(25), place: 9, total: 30, category: 'Scaled', notes: null, created_at: dAgo(25) },
    { id: 'cp8', member_id: 'm2', name: 'Brasil Games', date: dAgo(-30), place: null, total: null, category: 'RX', format: 'Individual', notes: null, created_at: dAgo(2) }];
  const achievements = [
    { id: 'a1', member_id: 'm1', skill: 'pullup', date: dAgo(90), notes: 'Depois de meses com elástico!', coach_ack_at: dAgo(89), created_at: dAgo(90) },
    { id: 'a2', member_id: 'm1', skill: 'run5k', date: dAgo(20), notes: null, coach_ack_at: dAgo(19), created_at: dAgo(20) },
    { id: 'a3', member_id: 'm1', skill: 'first_comp', date: dAgo(330), notes: null, coach_ack_at: dAgo(329), created_at: dAgo(330) },
    { id: 'a4', member_id: 'm2', skill: 'bmu', date: dAgo(1), notes: 'Saiu no WOD de ontem, 2 seguidos!', coach_ack_at: null, created_at: dAgo(1) },
    { id: 'a5', member_id: 'm3', skill: 't2b', date: dAgo(0), notes: null, coach_ack_at: null, created_at: dAgo(0) }];
  const ch = (id, title, emoji, unit, goal, weekday = null) => ({ id, title, emoji, unit, goal, weekday, start_date: dAgo(5), end_date: dAgo(-25), created_at: dAgo(5) });
  const challenges = [['Burpees', '🔥', 'reps', 60], ['Flexões', '💪', 'reps', 50], ['Corrida 2 km na segunda', '🏃', 'metros', 2000, 1], ['Agachamentos', '🦵', 'reps', 200], ['Abdominais', '🍫', 'reps', 150],
    ['Prancha', '🧱', 'min', 10], ['Pular corda', '➰', 'reps', 500], ['Afundos', '🚶', 'reps', 100], ['Wall balls', '🏐', 'reps', 150], ['Kettlebell swings', '🔔', 'reps', 150]].map((x, i) => ({ ...ch('ch' + (i + 1), ...x), ...(x[0] === 'Wall balls' ? { load_m: 9, load_f: 6 } : x[0] === 'Kettlebell swings' ? { load_m: 24, load_f: 16 } : {}) }));
  let ce = 0; const ent = (c, m, amount, st, d) => ({ id: 'ce' + (ce++), challenge_id: c, member_id: m, amount, date: dAgo(d), note: null, status: st, created_at: dAgo(d) });
  const full = (m, k, d) => challenges.slice(0, k).map(c => ent(c.id, m, c.goal, 'ok', d));
  const challenge_entries = [...full('m2', 9, 3), ...full('m3', 7, 2), ...full('m4', 5, 2), ...full('m5', 3, 1), ...full('m1', 3, 4).map(e => ({ ...e, challenge_id: { ch1: 'ch4', ch2: 'ch5', ch3: 'ch6' }[e.challenge_id], amount: challenges.find(c => c.id === { ch1: 'ch4', ch2: 'ch5', ch3: 'ch6' }[e.challenge_id]).goal })),
    ent('ch1', 'm1', 30, 'ok', 4), ent('ch1', 'm1', 15, 'pending', 1), ent('ch3', 'm1', 400, 'ok', 3), ent('ch2', 'm6', 20, 'pending', 0), ent('ch3', 'm6', 1200, 'pending', 1)];
  const trials = [['Rafael Moura', '(11) 94444-0101', -2, '18:00', 'Viu no Instagram'], ['Juliana Prado', '(11) 94444-0102', -9, '07:00', null], ['Marcos Vieira', '(11) 94444-0103', -40, '19:10', 'Indicação da Ana'], ['Patrícia Gomes', '(11) 94444-0104', -400, '08:00', null], ['Lucas Ferraz', '(11) 94444-0105', -20, '18:00', null], ['Carol Dias', '(11) 94444-0106', -5, '07:00', null]]
    .map(([name, phone, off, time, note], i) => ({ id: 'tr' + i, name, phone, trial_date: addDays(off), time, note, source: ['instagram', 'rua', 'indicacao', 'instagram', 'indicacao', 'indicacao'][i], referrer_id: i >= 4 || i === 2 ? 'm1' : null, member_id: null, last_contact: i === 2 ? addDays(-10) : null, created_at: addDays(off) }));
  const cardio_logs = [[-1, 30, 'corrida'], [-3, 40, 'bike'], [-4, 20, 'caminhada'], [-8, 45, 'corrida'], [-12, 30, 'remo'], [-15, 60, 'caminhada']].map(([d, minutes, kind], i) => ({ id: 'cd' + i, member_id: 'm1', date: addDays(d), minutes, kind, created_at: addDays(d) }));
  const app_usage = []; members.filter(m => !m.is_admin && m.user_id).forEach((m, i) => { for (let d = 0; d < 30; d++) if ((i * 7 + d * 3) % (i % 4 + 2) !== 1) app_usage.push({ member_id: m.id, date: dAgo(d), opens: 1 + (i + d) % 3 }); });
  return { app_usage, trials, cardio_logs, members, movements, pr_events, pr_results, wods, wod_results, class_slots, checkins, member_payments, wod_skips: [], competitions, achievements, challenges, challenge_entries, challenge_results: [], body_evals, eval_requests: [], class_exceptions: [], app_settings: [{ id: 1, notify_eve: false, fee: 150 }], news: [
    { id: 'n1', emoji: '🔥', title: 'Dia da Murph', body: 'Treino especial em homenagem. Venha com colete se tiver! Escalas para todos os níveis.', event_date: addDays(8), created_at: dAgo(2) },
    { id: 'n2', emoji: '🚌', title: 'Viagem para o campeonato', body: 'Inscrições abertas até sexta. Fale com o coach.', event_date: addDays(20), created_at: dAgo(1) },
    { id: 'n3', emoji: '🌎', title: 'Open 2027 vem aí!', body: null, event_date: null, created_at: dAgo(0) }],
    wod_likes: wods.filter(w => w.date <= dAgo(0)).flatMap((w, i) => ['m2', 'm3', 'm4', 'm5'].slice(0, 2 + (i % 3)).map(m => ({ id: `lk${w.id}${m}`, wod_id: w.id, member_id: m, created_at: w.date + 'T12:00:00' }))),
    checkin_cancels: [{ id: 'cc1', member_id: 'm3', date: dAgo(0), time: '19:10', checked_at: dAgo(0) + 'T09:12:00', by_coach: false, created_at: dAgo(0) + 'T17:40:00' },
      { id: 'cc3', member_id: 'm1', date: dAgo(0), time: '17:00', checked_at: dAgo(0) + 'T08:02:00', by_coach: false, created_at: dAgo(0) + 'T15:31:00' },
      { id: 'cc2', member_id: 'm4', date: dAgo(0), time: '07:00', checked_at: dAgo(1) + 'T21:05:00', by_coach: false, created_at: dAgo(0) + 'T06:20:00' }] };
}

function demoBackend() {
  const D = buildDemo();
  let meId = null, n = 1000;
  const vis = t => {
    const me = D.members.find(m => m.id === meId);
    if (!me) return [];
    if (me.is_admin) return D[t];
    if (t === 'members') return D.members.filter(m => m.id === meId);
    if (['pr_results', 'wod_results', 'checkins', 'wod_skips', 'competitions', 'achievements', 'challenge_entries', 'challenge_results', 'body_evals', 'eval_requests', 'cardio_logs'].includes(t)) return D[t].filter(r => r.member_id === meId);
    if (t === 'member_payments' || t === 'checkin_cancels') return [];
    if (t === 'wods' && me.paid_until && me.paid_until < dstr(new Date())) return [];
    if (t === 'wods') { const td = dstr(new Date()), dia = D.challenges.some(c => c.start_date <= td && c.end_date >= td && D.challenge_entries.filter(e => e.challenge_id === c.id && e.member_id === meId && e.status === 'ok').reduce((x, e) => x + Number(e.amount), 0) >= (c.diamond ?? c.goal * 2));
      return D.wods.filter(w => dia || wodReleased(w.date)); }
    return D[t];
  };
  const defaults = { challenge_entries: () => ({ status: 'pending' }), members: () => ({ is_admin: false, active: true, user_id: null, invite_code: newCode() }), wod_results: () => ({ rx: true, finished: true }) };
  return {
    demo: true,
    async session() { return meId ? {} : null; },
    async demoLogin(role) { meId = role === 'admin' ? 'm0' : 'm1'; },
    async signOut() { meId = null; },
    async me() { return D.members.find(m => m.id === meId) || null; },
    async email() { return D.members.find(m => m.id === meId)?.email || ''; },
    async all(t) { return vis(t).map(r => ({ ...r })); },
    async insert(t, row) { const r = { id: 'n' + (n++), created_at: new Date().toISOString(), ...(defaults[t]?.() || {}), ...row }; D[t].push(r); return { ...r }; },
    async update(t, id, patch) { const r = D[t].find(x => x.id === id); Object.assign(r, patch); return { ...r }; },
    async remove(t, id) {
      this._gone = D[t].find(x => x.id === id); D[t] = D[t].filter(x => x.id !== id);
      if (t === 'pr_events') { const ev = this._gone; D.pr_results.forEach(r => { if (r.event_id === id && ev) Object.assign(r, { movement_id: ev.movement_id, date: ev.date, event_id: null }); }); }
      if (t === 'wods') D.wod_results = D.wod_results.filter(r => r.wod_id !== id);
      if (t === 'members') { D.pr_results = D.pr_results.filter(r => r.member_id !== id); D.wod_results = D.wod_results.filter(r => r.member_id !== id); }
    },
    async upload(path, blob) { return URL.createObjectURL(blob); },
    _proofs: {},
    async proofUp(path, blob) { this._proofs[path] = URL.createObjectURL(blob); return path; },
    async proofUrl(path) { return this._proofs[path] || ''; },
    async proofDel(path) { delete this._proofs[path]; },
    async checkPw() {}, async updatePw() {},
    async removeFile() {},
    async upsert(t, row, on) {
      const ks = on.split(','), ex = D[t].find(x => ks.every(k => x[k] === row[k]));
      if (ex) { Object.assign(ex, row); return { ...ex }; }
      return this.insert(t, row);
    },
    async rpc(fn, a) {
      if (fn === 'do_checkin') {
        const meM = D.members.find(m => m.id === meId);
        if (!meM.is_admin && meM.paid_until && meM.paid_until < dstr(new Date())) throw new Error('Sua mensalidade está vencida. Entre em contato com a administração.');
        if (meM?.checkin_blocked) throw new Error('Seu check-in está bloqueado. Entre em contato com o administrador.');
        const other = D.checkins.find(c => c.member_id === meId && c.date === a.p_date && c.time !== a.p_time);
        if (other) throw new Error(`Você já fez check-in às ${other.time} neste dia. Cancele para trocar de horário.`);
        if (!D.checkins.some(c => c.member_id === meId && c.date === a.p_date && c.time === a.p_time)) D.checkins.push({ id: 'c' + (n++), member_id: meId, date: a.p_date, time: a.p_time });
        return null;
      }
      if (fn === 'checkin_names') {
        return D.checkins.filter(c => c.date === a.p_date).map(c => ({ slot: c.time, name: D.members.find(m => m.id === c.member_id)?.name })).sort((x, y) => x.name.localeCompare(y.name));
      }
      if (fn === 'checkin_counts') {
        const m = {}; D.checkins.filter(c => c.date === a.p_date).forEach(c => { m[c.time] = (m[c.time] || 0) + 1; });
        return Object.entries(m).map(([slot, total]) => ({ slot, total }));
      }
      if (fn === 'ranking_data') return D.pr_results.map(r => { const m = D.members.find(x => x.id === r.member_id), e = D.pr_events.find(x => x.id === r.event_id);
        return m?.active ? { id: r.id, member_id: r.member_id, name: m.name, sex: m.sex, movement_id: e ? e.movement_id : r.movement_id, date: e ? e.date : r.date, kind: r.kind || 'rm', rm_reps: r.rm_reps || 1, pct: r.pct ?? null, load: r.load ?? null, value: r.value } : null; }).filter(Boolean);
      if (fn === 'box_comp_stats') { const cs = D.competitions.filter(c => c.date <= todayStr()), pl = {}; cs.filter(c => c.place >= 1 && c.place <= 10).forEach(c => { pl[c.place] = (pl[c.place] || 0) + 1; });
        return { competitions: new Set(cs.map(c => compKey(c.name) + '|' + c.date)).size, athletes: new Set(cs.map(c => c.member_id)).size, podiums: cs.filter(c => c.place >= 1 && c.place <= 3).length, places: pl }; }
      if (fn === 'comp_names') { const g = {}; D.competitions.forEach(c => { const k = compKey(c.name); (g[k] ||= { name: c.name, uses: 0, d: '' }).uses++; if (c.date > g[k].d) g[k].d = c.date; }); return Object.values(g).sort((a, b) => b.d.localeCompare(a.d)).map(({ name, uses }) => ({ name, uses })); }
      if (fn === 'birthdays_today') { const t = todayStr().slice(5); return D.members.filter(m => m.active && m.birth_date && m.birth_date.slice(5) === t).map(m => ({ id: m.id, name: m.name, sex: m.sex, is_admin: m.is_admin })); }
      if (fn === 'challenge_board') { const o = {}; D.challenge_entries.forEach(e => { const m = D.members.find(x => x.id === e.member_id); if (!m?.active || e.status === 'rejected') return; const r = o[e.challenge_id + e.member_id] ||= { challenge_id: e.challenge_id, member_id: e.member_id, name: m.name, ok: 0, pending: 0 }; const k = e.status === 'ok' ? 'ok' : 'pending', wd = D.challenges.find(c => c.id === e.challenge_id)?.weekday; r[k] = wd != null ? Math.max(r[k], Number(e.amount)) : r[k] + Number(e.amount); }); return Object.values(o); }
      if (fn === 'set_ach_counts') { const me = D.members.find(x => x.id === meId); Object.entries(a.p).forEach(([id, n]) => { const m = D.members.find(x => x.id === id); if (m && (me?.is_admin || id === meId)) m.ach_count = n; }); return null; }
      if (fn === 'ach_ranking') { const xs = D.members.filter(m => m.active && m.ach_count > 0 && (!a.p_sex || m.sex === a.p_sex)).sort((x, y) => y.ach_count - x.ach_count || x.name.localeCompare(y.name));
        return xs.map((m, i) => ({ member_id: m.id, name: m.name, n: m.ach_count, pos: xs.findIndex(q => q.ach_count === m.ach_count) + 1, rn: i })).filter(r => r.rn < 10 || r.member_id === meId); }
      if (fn === 'participation_ranking') { const f = a.p_from || '', t = todayStr(), e2 = a.p_to || '9999', ok = d => d && d >= f && d <= e2;
        const rows = D.members.filter(m => m.active && (!a.p_sex || m.sex === a.p_sex)).map(m => {
          const evs = new Set((D.news || []).map(n => n.event_date).filter(Boolean)), cs = D.checkins.filter(c => c.member_id === m.id && !c.no_show && c.date <= t && ok(c.date));
          const ev = cs.filter(c => evs.has(c.date)).length, ci = cs.filter(c => !evs.has(c.date) && new Date(c.date + 'T12:00').getDay() % 6 !== 0).length;
          const sc = D.wod_results.filter(r => r.member_id === m.id && ok(D.wods.find(w => w.id === r.wod_id)?.date)).length;
          const ch = D.challenges.filter(c => { const by = {}; D.challenge_entries.filter(e => e.challenge_id === c.id && e.member_id === m.id && e.status !== 'rejected' && e.status !== 'pending').forEach(e => { by[e.date] = (by[e.date] || 0) + Number(e.amount); });
            return Object.entries(by).some(([d, v]) => v >= c.goal && ok(d)); }).length;
          const pr = D.pr_results.filter(r => r.member_id === m.id && r.event_id && ok(D.pr_events.find(e => e.id === r.event_id)?.date)).length;
          const nt = m.id === 'm1' || m.id === 'm2' ? 1 : 0, md = { m1: 4, m2: 3, m3: 2, m4: 1 }[m.id] || 0;
          return { member_id: m.id, name: m.name, ci, ev, sc, ch, pr, nt, md, pts: ci + 2 * ev + sc + ch + pr + nt + md }; }).sort((x, y) => y.pts - x.pts || x.name.localeCompare(y.name));
        const ps = [...new Set(rows.map(r => r.pts))]; return rows.map(r => ({ ...r, pos: ps.indexOf(r.pts) + 1 })); }
      if (fn === 'mark_ach_seen') { const m = D.members.find(x => x.id === meId); if (m) m.ach_seen = [...new Set([...(m.ach_seen || []), ...a.p_keys])]; return null; }
      if (fn === 'touch_seen') { const m = D.members.find(x => x.id === meId); if (m) m.last_seen_at = new Date().toISOString(); return null; }
      if (fn === 'coach_contact') { const c = D.members.find(m => m.is_admin && m.phone); return { name: c?.name || 'Coach', phone: c?.phone || '11999990000' }; }
      if (fn === 'coach_whatsapp') return D.members.find(m => m.is_admin && m.phone)?.phone || '11999990000';
      if (fn === 'set_member_password') return 'aluno@email.com';
      if (fn === 'reset_member_access') { const m = D.members.find(x => x.id === a.p_member); m.invite_code = newCode(); m.user_id = null; return m.invite_code; }
      return null;
    }
  };
}

const DB = DEMO ? demoBackend() : supaBackend();

/* ================= estado ================= */
const S = { me: null, app_usage: [], trials: [], cardio_logs: [], members: [], movements: [], pr_events: [], pr_results: [], wods: [], wod_results: [], class_slots: [], checkins: [], member_payments: [], wod_skips: [], competitions: [], achievements: [], challenges: [], challenge_entries: [], challenge_results: [], body_evals: [], eval_requests: [], class_exceptions: [], app_settings: [], news: [], wod_likes: [], checkin_cancels: [], fqDir: '', fqP: '', fqAll: '', fqTab: '', bodyK: 'weight', chRk: '', chBoard: [], ciDate: '', ciCounts: {},
  tab: 'wod', view: null, prMode: 'dias', rkKind: 'mov', rkPer: 'mes', rkSex: '', rankMov: '', rankKey: '', mode: (() => { try { return localStorage.getItem('mycross-mode') || 'coach'; } catch { return 'coach'; } })(), sex: '', evoMember: '', ctx: null };
const TABLES = ['members', 'movements', 'pr_events', 'pr_results', 'wods', 'wod_results', 'class_slots', 'checkins', 'member_payments', 'wod_skips', 'competitions', 'achievements', 'challenges', 'challenge_entries', 'challenge_results', 'body_evals', 'eval_requests', 'class_exceptions', 'app_settings', 'news', 'wod_likes', 'checkin_cancels', 'trials', 'cardio_logs', 'app_usage'];
const OPTIONAL = new Set(['member_payments', 'wod_skips', 'competitions', 'achievements', 'challenges', 'challenge_entries', 'challenge_results', 'body_evals', 'eval_requests', 'class_exceptions', 'app_settings', 'news', 'wod_likes', 'checkin_cancels', 'trials', 'cardio_logs', 'app_usage']); // se o código do banco ainda não foi rodado, o app funciona sem
const coach = () => !!S.me?.is_admin && S.mode !== 'aluno';
const movById = id => S.movements.find(m => m.id === id);
const memById = id => S.members.find(m => m.id === id);
const evById = id => S.pr_events.find(e => e.id === id);
const wodById = id => S.wods.find(w => w.id === id);
const sortVals = unit => (a, b) => UNITS[unit].lower ? a.value - b.value : b.value - a.value;

/** Ordem alfabética ignorando apelido entre parênteses no começo: "(Personal) Carlos" fica no C. */
const nameKey = n => String(n || '').replace(/^\s*\([^)]*\)\s*/, '');
const nameCmp = (a, b) => nameKey(a.name).localeCompare(nameKey(b.name), 'pt-BR');
async function loadAll() {
  const res = await Promise.all(TABLES.map(t => DB.all(t).catch(err => OPTIONAL.has(t) ? [] : Promise.reject(err))));
  TABLES.forEach((t, i) => { S[t] = res[i]; });
  S.ciNoShow = (S.checkins || []).filter(c => c.no_show); S.checkins = (S.checkins || []).filter(c => !c.no_show); // "não veio" não conta presença
  S.loadedKey = releaseKey();
  S.ciCounts = {}; S.ciNames = {};
  S.members.sort((a, b) => (b.id === S.me?.id) - (a.id === S.me?.id) || nameCmp(a, b)); // você primeiro, depois em ordem alfabética
  try { S.pushMembers = Object.fromEntries(((await DB.rpc('push_on')) || []).map(r => [r.member_id, r.since])); } catch { S.pushMembers = {}; }
  try { S.chBoard = S.challenges.length ? (await DB.rpc('challenge_board')) || [] : []; } catch { S.chBoard = []; }
  await achRankLoad();
  setTimeout(achSync, 1500);
  if (S.me && !S.me.is_admin) {
    try { S.bdays = (await DB.rpc('birthdays_today')) || []; } catch { S.bdays = []; }
    try { S.boxStats = (await DB.rpc('box_comp_stats')) || null; } catch { S.boxStats = null; }
    try { S.compNames = (await DB.rpc('comp_names')) || []; } catch { S.compNames = []; }
  }
}

/* ---- resultados e séries ----
   Um resultado vem de um dia de PR marcado pelo coach (event_id) ou é lançado pelo aluno (movement_id + date).
   Em movimentos de carga (kg) cada resultado tem um tipo, e a evolução compara só resultados do mesmo tipo:
     RM               kind 'rm',   rm_reps 1/2/3/5 → value = carga (kg)
     Máx. repetições  kind 'reps', pct (% do 1RM) ou só a carga → value = repetições, load = carga usada */
const resMov = r => r.event_id ? evById(r.event_id)?.movement_id : r.movement_id;
const resDate = r => r.event_id ? evById(r.event_id)?.date : r.date;
const RM_OPTS = [1, 2, 3, 5];
const PCTS = [50, 60, 65, 70, 75, 80, 85, 90, 95];
const isLoad = mv => mv?.unit === 'kg';
const roundLoad = v => Math.round(v * 2) / 2;
function seriesKey(r) {
  if (r.kind === 'reps') return r.pct ? 'p' + r.pct : 'l' + Number(r.load || 0);
  return 'rm' + (r.rm_reps || 1);
}
function seriesLabel(key) {
  if (!key || key.startsWith('rm')) return `${key ? key.slice(2) : 1}RM`;
  if (key[0] === 'p') return `Máx. reps a ${key.slice(1)}%`;
  return +key.slice(1) ? `Máx. reps com ${fmtVal('kg', key.slice(1))} kg` : 'Máx. reps (carga não anotada)';
}
const seriesUnit = (mv, key) => isLoad(mv) && key && !key.startsWith('rm') ? 'reps' : mv.unit;
const keyRank = k => k.startsWith('rm') ? +k.slice(2) : k[0] === 'p' ? 100 + +k.slice(1) : 1000 + +k.slice(1);
const sortKeys = keys => keys.sort((a, b) => keyRank(a) - keyRank(b));
const eventLabel = e => e.kind === 'reps' ? (e.pct ? `Máx. reps a ${e.pct}%` : 'Máx. repetições') : `${e.rm_reps || 1}RM`;
const eventKey = e => e.kind === 'reps' ? (e.pct ? 'p' + e.pct : '') : 'rm' + (e.rm_reps || 1);
const eventUnit = (e, mv) => isLoad(mv) && e.kind === 'reps' ? 'reps' : mv.unit;

/** Histórico de um aluno num movimento (e, se quiser, num tipo de PR), em ordem de data. */
function history(memberId, movId, key) {
  return S.pr_results
    .filter(r => r.member_id === memberId && resMov(r) === movId && resDate(r) && (!key || !isLoad(movById(movId)) || seriesKey(r) === key))
    .map(r => ({ ...r, date: resDate(r) }))
    .sort((a, b) => a.date.localeCompare(b.date) || String(a.created_at).localeCompare(String(b.created_at)));
}
function bestOf(unit, rows) { return rows.reduce((b, r) => (b == null || isBetter(unit, r.value, b.value)) ? r : b, null); }
const memberKeys = (memberId, mv) => isLoad(mv) ? sortKeys([...new Set(history(memberId, mv.id).map(seriesKey))]) : [''];
const rm1Of = (memberId, movId) => memberId && movId ? (bestOf('kg', history(memberId, movId, 'rm1'))?.value || null) : null;

/** Número grande + legenda pequena de um resultado. */
function scoreHTML(mv, r) {
  if (isLoad(mv) && r.kind === 'reps') return `<div class="num">${fmtVal('reps', r.value)}</div><div class="small">reps · ${fmtVal('kg', r.load)} kg</div>`;
  return `<div class="num">${fmtVal(mv.unit, r.value)}</div><div class="small">${esc(isTime(mv.unit) ? 'min' : unitSuf(mv.unit))}</div>`;
}

/* ================= ícones ================= */
const IC = {
  emp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M3 13h18"/></svg>',
  prs: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2 12h20"/><rect x="5" y="6" width="3" height="12" rx="1"/><rect x="16" y="6" width="3" height="12" rx="1"/><path d="M3 9v6M21 9v6"/></svg>',
  evo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 20h18"/><path d="M4 16l5-5 4 3 7-8"/><path d="M15 6h5v5"/></svg>',
  wod: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="4" y="4" width="16" height="17" rx="2"/><path d="M9 2h6v4H9zM8 11h8M8 15h5"/></svg>',
  alunos: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5"/><circle cx="17" cy="9" r="2.5"/><path d="M17 14c2.4 0 4 1.6 4.6 4.5"/></svg>',
  checkin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18"/><path d="M9 15l2 2 4-4"/></svg>',
  conta: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="9" r="4"/><path d="M4 21c1-4 4.2-6 8-6s7 2 8 6"/></svg>'
};

/* ================= telas principais ================= */
function render() {
  const nAway = awayList().length, nLate = lateList().length;
  const tabs = [['wod', 'Treino'], ['checkin', 'Check-in'], ['prs', 'PRs'], ['evo', 'Evolução']].concat(coach() ? [['alunos', 'Alunos']] : []).concat(coach() && S.me.is_owner ? [['emp', 'Empresa']] : []).concat([['conta', 'Conta']]);
  const right = S.me.is_admin
    ? `<div class="mode" role="group" aria-label="Visão"><button class="${coach() ? 'on' : ''}" data-act="mode" data-v="coach">Coach</button><button class="${coach() ? '' : 'on'}" data-act="mode" data-v="aluno">Eu</button></div>`
    : `<div class="who">${esc(firstName(S.me.name))}<br>Aluno</div>`;
  const nav = NAV.length || S.view ? `<button class="hb" data-act="back" aria-label="Voltar">‹ Voltar</button>`
    : S.tab !== 'wod' ? `<button class="hb" data-act="home" aria-label="Voltar para o início">‹ Início</button>` : '';
  $('#app').innerHTML = `${DEMO ? '<div class="demo">Modo demonstração · dados de exemplo</div>' : ''}
  <header class="top"><div class="top-in">${nav}<button class="brand" data-act="home" aria-label="Início"><img src="icons/logo.jpg" alt=""><span><b>MY</b>CROSS<small>PRs</small></span></button>${right}</div></header>
  <main class="main">${lateBanner()}${view()}</main>
  <nav class="tabs"><div class="tabs-in${tabs.length > 6 ? ' many' : ''}">${tabs.map(([k, l]) => `<button class="tab${S.tab === k ? ' on' : ''}" data-act="tab" data-k="${k}">${IC[k]}${l}${k === 'checkin' && nAway ? `<span class="badge">${nAway}</span>` : ''}${k === 'alunos' && nLate ? `<span class="badge">${nLate}</span>` : ''}</button>`).join('')}</div></nav>`;
  mountChart();
}

function view() {
  const v = S.view;
  if (v?.name === 'event') return eventView(v.id);
  if (v?.name === 'movement') return movementView(v.member, v.mov, v.key);
  if (v?.name === 'wod') return wodView(v.id);
  if (v?.name === 'progress') return progressView();
  if (v?.name === 'chadmin') return chAdminView();
  if (v?.name === 'wodstats') return wodStatsView();
  return ({ prs: prsView, evo: evoView, wod: wodsView, checkin: checkinView, alunos: alunosView, emp: empView, conta: contaView }[S.tab] || wodsView)();
}

const seg = (key, opts) => `<div class="seg">${opts.map(([v, l]) => `<button class="${S[key] === v ? 'on' : ''}" data-act="set" data-k="${key}" data-v="${v}">${l}</button>`).join('')}</div>`;
const sexChips = () => `<div class="chips">${[['', 'Todos'], ['M', 'Masculino'], ['F', 'Feminino']].map(([v, l]) => `<button class="chip${S.sex === v ? ' on' : ''}" data-act="set" data-k="sex" data-v="${v}">${l}</button>`).join('')}</div>`;
const back = () => ''; // o botão Voltar agora fica fixo no topo
/* ---- histórico de navegação: o Voltar leva para a tela anterior (aba, parte e rolagem) ---- */
const NAV = [], NAV_KEYS = ['tab', 'view', 'prMode', 'alMode', 'alFilter', 'ciMode', 'empMode', 'rankMov', 'rankKey', 'evoMode', 'chMode', 'chRk', 'fqTab', 'achTab', 'achSex', 'rkKind', 'rkPer', 'rkSex', 'finDay', 'ptPer', 'ptSex', 'trPer', 'usoPer'];
const navSnap = () => { const o = { y: scrollY }; NAV_KEYS.forEach(k => { o[k] = S[k]; }); return o; };
const navKey = o => JSON.stringify(NAV_KEYS.map(k => o[k] ?? null));
function navBack() {
  const o = NAV.pop();
  if (!o) { if (S.view) { S.view = null; } else { S.tab = 'wod'; } render(); scrollTo(0, 0); return; }
  NAV_KEYS.forEach(k => { S[k] = o[k]; }); render(); requestAnimationFrame(() => scrollTo(0, o.y || 0));
}
// gesto/botão "voltar" do celular
window.addEventListener('popstate', () => { if (!$('#sheet').hidden) { closeSheet(); try { window.history.pushState({ mc: 1 }, ''); } catch { /* ok */ } return; } if (S.me && NAV.length) navBack(); });
const sexOk = memberId => !S.sex || memById(memberId)?.sex === S.sex;

/* ---- PRs ---- */

/* ---- resumo de PRs para o coach: quem lançou, quem não lançou, quem mais bate PR ---- */
function prStats() {
  const t = todayStr(), mk = t.slice(0, 7);
  const st = S.members.filter(m => m.active), ids = new Set(st.map(m => m.id)); // coaches também treinam: entram na conta
  const rs = S.pr_results.filter(r => ids.has(r.member_id)).map(r => ({ ...r, mov: resMov(r), date: resDate(r) })).filter(r => r.mov && r.date && movById(r.mov));
  // novo PR = resultado melhor que todos os anteriores do aluno no mesmo movimento e tipo
  const groups = {}; rs.forEach(r => { const mv = movById(r.mov), k = `${r.member_id}|${r.mov}|${isLoad(mv) ? seriesKey(r) : ''}`; (groups[k] ||= []).push(r); });
  const beats = [];
  Object.values(groups).forEach(xs => { xs.sort((a, b) => a.date.localeCompare(b.date) || String(a.created_at).localeCompare(String(b.created_at))); const mv = movById(xs[0].mov), unit = isLoad(mv) ? seriesUnit(mv, seriesKey(xs[0])) : mv.unit;
    let best = null; xs.forEach(r => { if (best && isBetter(unit, r.value, best.value)) beats.push({ r, prev: best, mv, unit }); if (!best || isBetter(unit, r.value, best.value)) best = r; }); });
  const per = st.map(m => { const mine = rs.filter(r => r.member_id === m.id); return { m, n: mine.length, month: mine.filter(r => r.date.slice(0, 7) === mk).length, beats: beats.filter(b => b.r.member_id === m.id).length, last: mine.reduce((a, r) => !a || r.date > a ? r.date : a, '') }; });
  return { st, rs, beats, per, mk };
}
const pTile = (k, v, label, color) => `<button class="stat stat-btn" data-act="pr-det" data-k="${k}"><div class="num"${color ? ` style="color:${color}"` : ''}>${v}</div><div class="small">${label}</div><div class="small tap">ver quem ›</div></button>`;
/** Detalhe dos quadrinhos do Resumo de PRs. */
function prDetail(k) {
  const P = prStats(), mk = P.mk, fmtR = (mv, unit, r) => unit === 'reps' && isLoad(mv) ? `${fmtVal('reps', r.value)} reps` : fmtFull(unit, r.value);
  const byName = xs => xs.slice().sort((a, b) => a.m.name.localeCompare(b.m.name, 'pt-BR'));
  const nameBtn = m => `<button class="lnk card-t" data-act="evo-of" data-id="${esc(m.id)}" style="padding:0;text-align:left">${esc(m.name)}</button>`;
  const list = (xs, sub, right) => xs.length ? `<div class="list">${xs.map(x => right ? `<div class="card"><div class="card-main">${nameBtn(x.m)}<div class="card-s">${sub(x)}</div></div><div class="card-v" style="text-align:right">${right(x)}</div></div>`
    : `<button class="card" data-act="evo-of" data-id="${esc(x.m.id)}"><div class="card-main"><div class="card-t">${esc(x.m.name)}</div><div class="card-s">${sub(x)}</div></div><span class="chev">›</span></button>`).join('')}</div>` : '<div class="empty">Ninguém por aqui.</div>';
  const invite = m => `Oi, ${firstName(m.name)}! Tudo bem? Já lançou seus PRs no app do ${GYM}? É só ir na aba PRs e tocar em "+ Lançar meu PR". Assim você acompanha sua evolução e aparece no ranking! 🏆💪`;
  const S2 = (title, sub, body) => openSheet(`${sheetHead(title, sub)}${body}`, {});
  const marks = x => `${plural(x.n, 'marca')}${x.beats ? ` · ${plural(x.beats, 'PR batido', 'PRs batidos')}` : ''} · última ${fmtShort(x.last)}`;
  const beatRows = bs => bs.length ? `<div class="list">${bs.slice().sort((a, b) => b.r.date.localeCompare(a.r.date)).map(b => { const m = memById(b.r.member_id) || { id: '', name: '—' };
    return `<div class="card"><div class="card-main">${nameBtn(m)}<div class="card-s">${esc(b.mv.name)}${isLoad(b.mv) ? ' · ' + esc(seriesLabel(seriesKey(b.r))) : ''} · ${fmtShort(b.r.date)}</div></div>
      <div class="card-v" style="text-align:right"><div class="num" style="font-size:18px">${esc(fmtR(b.mv, b.unit, b.r))}</div><div class="small">antes ${esc(fmtR(b.mv, b.unit, b.prev))}</div></div></div>`; }).join('')}</div>` : '<div class="empty">Nenhum PR batido ainda.</div>';
  if (k === 'did') { const xs = P.per.filter(x => x.n).sort((a, b) => b.n - a.n); return S2('Já lançaram PR', plural(xs.length, 'pessoa'), list(xs, marks)); }
  if (k === 'never') { const xs = byName(P.per.filter(x => !x.n)); return S2('Nunca lançaram PR', plural(xs.length, 'pessoa'), list(xs, x => x.m.user_id ? 'Já entrou no app' : 'Convite pendente', x => waBtn(x.m, invite(x.m), 'Incentivar'))); }
  if (k === 'month') { const xs = P.per.filter(x => x.month).sort((a, b) => b.month - a.month); return S2(`Lançaram em ${monthName(mk)}`, plural(xs.length, 'pessoa'), list(xs, x => `${plural(x.month, 'marca')} no mês · ${plural(x.n, 'marca')} no total`)); }
  if (k === 'marks') { const by = {}; P.rs.forEach(r => { by[r.mov] = (by[r.mov] || 0) + 1; }); const xs = P.per.filter(x => x.n).sort((a, b) => b.n - a.n);
    return S2('Marcas lançadas', `${P.rs.length} no total`, `<div class="group">Por movimento</div><div class="ktable-wrap"><table class="ktable"><thead><tr><th>Movimento</th><th>Marcas</th></tr></thead><tbody>${Object.entries(by).sort((a, b) => b[1] - a[1]).map(([id, n]) => `<tr><td>${esc(movById(id).name)}</td><td>${n}</td></tr>`).join('')}</tbody></table></div><div class="group">Por pessoa</div>${list(xs, marks)}`); }
  if (k === 'beats') return S2('PRs batidos', `${P.beats.length} no total`, beatRows(P.beats));
  if (k === 'beatsMonth') { const bs = P.beats.filter(b => b.r.date.slice(0, 7) === mk); return S2(`PRs batidos em ${monthName(mk)}`, `${bs.length} no mês`, beatRows(bs)); }
}
function prOverview() {
  const P = prStats(), total = P.st.length, did = P.per.filter(x => x.n), never = P.per.filter(x => !x.n), monthDid = P.per.filter(x => x.month);
  const pc = n => total ? Math.round(n / total * 100) : 0, beatsMonth = P.beats.filter(b => b.r.date.slice(0, 7) === P.mk);
  const top = P.per.filter(x => x.n).sort((a, b) => b.n - a.n || b.beats - a.beats).slice(0, 10), maxN = Math.max(1, ...top.map(x => x.n));
  const movs = {}; P.rs.forEach(r => { movs[r.mov] = (movs[r.mov] || 0) + 1; });
  const topMovs = Object.entries(movs).sort((a, b) => b[1] - a[1]).slice(0, 6), maxM = Math.max(1, ...topMovs.map(x => x[1]));
  const t = todayStr(), evs = S.pr_events.filter(e => e.date <= t).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  const fmtR = (mv, unit, r) => unit === 'reps' && isLoad(mv) ? `${fmtVal('reps', r.value)} reps` : fmtFull(unit, r.value);
  const invite = m => `Oi, ${firstName(m.name)}! Tudo bem? Já lançou seus PRs no app do ${GYM}? É só ir na aba PRs e tocar em "+ Lançar meu PR". Assim você acompanha sua evolução e aparece no ranking! 🏆💪`;
  return `<p class="sub">Todos os ativos, incluindo os coaches. "Marca" = qualquer resultado lançado. "PR batido" = resultado melhor que o anterior do aluno no mesmo movimento.</p>
    <div class="stats">
      ${pTile('did', `${did.length}<span class="small">/${total}</span>`, `Já lançaram PR · ${pc(did.length)}%`)}
      ${pTile('never', never.length, `Nunca lançaram · ${pc(never.length)}%`)}
      ${pTile('month', monthDid.length, `Lançaram em ${monthName(P.mk)} · ${pc(monthDid.length)}%`)}
      ${pTile('marks', P.rs.length, 'Marcas lançadas no total')}
      ${pTile('beats', P.beats.length, 'PRs batidos no total', C_IN)}
      ${pTile('beatsMonth', beatsMonth.length, `PRs batidos em ${monthName(P.mk)}`, C_IN)}</div>
    <div class="group">🏆 Quem mais lança PR</div>
    ${top.length ? `<div class="kcard klist">${top.map((x, i) => `<button class="krow krow3 lnk" data-act="evo-of" data-id="${esc(x.m.id)}"><span class="kt">${MEDAL[i] || i + 1}</span><span class="kname">${esc(x.m.name)}<small>${plural(x.n, 'marca')}${x.beats ? ` · ${plural(x.beats, 'PR batido', 'PRs batidos')}` : ''}</small></span>${meter(x.n, maxN, C_IN)}</button>`).join('')}</div>` : '<div class="empty">Ninguém lançou PR ainda.</div>'}
    ${beatsMonth.length ? `<div class="group">🔥 PRs batidos em ${monthName(P.mk)}</div><div class="list">${beatsMonth.sort((a, b) => b.r.date.localeCompare(a.r.date)).slice(0, 15).map(b => { const m = memById(b.r.member_id);
      return `<div class="card"><div class="card-main"><div class="card-t">${esc(m?.name || '—')}</div><div class="card-s">${esc(b.mv.name)}${isLoad(b.mv) ? ' · ' + esc(seriesLabel(seriesKey(b.r))) : ''} · ${fmtShort(b.r.date)}</div></div>
        <div class="card-v" style="text-align:right"><div class="num" style="font-size:18px">${esc(fmtR(b.mv, b.unit, b.r))}</div><div class="small">antes ${esc(fmtR(b.mv, b.unit, b.prev))}</div></div></div>`; }).join('')}</div>` : ''}
    ${evs.length ? `<div class="group">Participação nos dias de PR</div><div class="list">${evs.map(e => { const mv = movById(e.movement_id); if (!mv) return ''; const n = new Set(S.pr_results.filter(r => r.event_id === e.id && P.st.some(m => m.id === r.member_id)).map(r => r.member_id)).size;
      return `<button class="card" data-act="open-event" data-id="${esc(e.id)}"><div class="card-main"><div class="card-t">${esc(mv.name)}${isLoad(mv) ? ` · ${esc(eventLabel(e))}` : ''}</div><div class="card-s">${fmtShort(e.date)} · ${n} de ${total} alunos lançaram</div>${meter(n, total, C_IN)}</div><div class="card-v"><div class="num">${pc(n)}%</div></div></button>`; }).join('')}</div>` : ''}
    ${topMovs.length ? `<div class="group">Movimentos com mais marcas</div><div class="kcard klist">${topMovs.map(([id, n]) => `<div class="krow krow3"><span class="kt"></span><span class="kname">${esc(movById(id).name)}</span>${meter(n, maxM, C_IN)}<span class="kn">${n}</span></div>`).join('')}</div>` : ''}
    <div class="group">Ainda não lançaram nenhum PR (${never.length})</div>
    ${never.length ? `<div class="list">${never.sort((a, b) => a.m.name.localeCompare(b.m.name, 'pt-BR')).map(x => `<div class="card"><div class="card-main"><button class="lnk card-t" data-act="open-member" data-id="${esc(x.m.id)}" style="padding:0;text-align:left">${esc(x.m.name)}</button><div class="card-s">${x.m.user_id ? 'Já entrou no app' : 'Convite pendente'}</div></div>${waBtn(x.m, invite(x.m), 'Incentivar')}</div>`).join('')}</div>` : '<div class="empty">Todo mundo já lançou pelo menos um PR. 🎉</div>'}`;
}

function prsView() {
  const admin = coach();
  let h = `<div class="row"><h1 class="h1">PRs</h1><span class="spacer"></span>${admin ? '<button class="btn sm" data-act="new-event">+ Marcar PR</button>' : `<button class="btn sm" data-act="add-old" data-member="${esc(S.me.id)}">+ Lançar meu PR</button>`}</div>`;
  h += seg('prMode', [['dias', 'Dias de PR'], ['ranking', '🏆 Ranking']].concat(admin ? [['resumo', '📊 Resumo']] : []));
  if (S.prMode === 'ranking') return h + rankingView();
  if (S.prMode === 'resumo' && admin) return h + prOverview();
  h += admin ? `<p class="sub">Escolha o movimento, o tipo (RM ou máx. repetições) e a data. Cada aluno lança o próprio resultado.</p>`
    : `<p class="sub">Já fez um PR antes do app ou fora do dia marcado? Toque em <b>“+ Lançar meu PR”</b>, escolha o movimento e a data em que fez. Abaixo, os PRs marcados pelo coach.</p>`;
  if (!S.pr_events.length) return h + `<div class="empty">${admin ? 'Nenhum PR marcado ainda. Toque em “+ Marcar PR”.' : 'O coach ainda não marcou nenhum PR. Seus PRs antigos você lança na aba Evolução.'}</div>`;
  const t = todayStr();
  const next = S.pr_events.filter(e => e.date > t).sort((a, b) => a.date.localeCompare(b.date));
  const past = S.pr_events.filter(e => e.date <= t).sort((a, b) => b.date.localeCompare(a.date));
  const card = e => {
    const mv = movById(e.movement_id); if (!mv) return '';
    const rs = S.pr_results.filter(r => r.event_id === e.id);
    let right;
    if (admin) {
      const b = bestOf(eventUnit(e, mv), rs);
      right = b ? `${scoreHTML(mv, b)}<div class="small">${rs.length} resultado${rs.length > 1 ? 's' : ''}</div>` : '<span class="small">sem resultados</span>';
    } else {
      const mine = rs.find(r => r.member_id === S.me.id);
      right = mine ? scoreHTML(mv, mine) : pill('blue', 'Lançar');
    }
    return `<button class="card" data-act="open-event" data-id="${esc(e.id)}">${dayBadge(e.date, e.date > t)}
      <div class="card-main"><div class="card-t">${esc(mv.name)}</div>
      <div class="card-s">${isLoad(mv) ? `<b class="kind">${esc(eventLabel(e))}</b> · ` : ''}${esc(mv.category)}${e.notes ? ' · ' + esc(e.notes) : ''}</div></div>
      <div class="card-v">${right}</div></button>`;
  };
  if (next.length) h += `<div class="group">Próximos</div><div class="list">${next.map(card).join('')}</div>`;
  if (past.length) h += `<div class="group">Realizados</div><div class="list">${past.map(card).join('')}</div>`;
  return h;
}

const MEDAL = ['🥇', '🥈', '🥉'];
/** Posições com empate: 1, 1, 3… */
function withPos(rows, unit) {
  let pos = 0;
  return rows.map((r, i) => { if (i === 0 || Number(r.value) !== Number(rows[i - 1].value)) pos = i + 1; return { ...r, pos }; });
}
function rankingRows(rows, mv, clickAct) {
  if (!rows.length) return '<div class="empty">Ninguém lançou resultado ainda.</div>';
  return `<div>${rows.map(r => { const me = r.member_id === S.me.id, act = typeof clickAct === 'function' ? clickAct(r) : clickAct;
    const inner = `<div class="card-t">${esc(r.name || memById(r.member_id)?.name || '—')}${tm(r.member_id)}${me ? ' <span class="pill blue">Você</span>' : ''}</div><div class="card-s">${r.sub || ''}</div>`;
    return `<div class="rank${me ? ' me' : ''}${r.pos <= 3 ? ' top' : ''}"><div class="pos">${r.pos <= 3 ? MEDAL[r.pos - 1] : r.pos + 'º'}</div>
    ${act ? `<button data-act="${act}" data-id="${esc(r.id)}" data-member="${esc(r.member_id)}">${inner}</button>` : `<div class="rk-name">${inner}</div>`}
    <div class="card-v">${scoreHTML(mv, r)}</div></div>`; }).join('')}</div>`;
}

const keyChips = (keys, cur, act) => keys.length > 1 ? `<div class="chips">${keys.map(k => `<button class="chip${k === cur ? ' on' : ''}" data-act="${act}" data-key="${esc(k)}">${esc(seriesLabel(k))}</button>`).join('')}</div>` : '';

/* Ranking: o coach usa os dados que já tem; o aluno busca do banco só nomes e marcas (função ranking_data). */
function rankSource() {
  if (coach()) return S.pr_results.map(r => { const m = memById(r.member_id); return m?.active ? { ...r, movement_id: resMov(r), date: resDate(r), name: m.name, sex: m.sex } : null; }).filter(r => r && r.movement_id && r.date);
  if (S.rk == null) { S.rk = 'loading'; loadRanking(); }
  return Array.isArray(S.rk) ? S.rk : null;
}
async function loadRanking() {
  try { S.rk = (await DB.rpc('ranking_data')) || []; }
  catch (err) { S.rk = []; toast(/ranking_data/.test(err.message) ? 'O ranking ainda não foi ativado no banco. Fale com o coach.' : err.message); }
  if (S.tab === 'prs' && S.prMode === 'ranking' && !S.view) render();
}
function gapTxt(rows, mine, unit) {
  if (mine.pos === 1) return rows.length > 1 ? 'Você é o top 1! 🔥' : 'Por enquanto só você lançou. 🔥';
  const above = rows.filter(r => r.pos < mine.pos).pop();
  if (unit === 'rounds') return `Para subir, passe ${firstName(above.name)} (${fmtFull(unit, above.value)}).`;
  const d = Math.abs(above.value - mine.value);
  return `${!isTime(unit) && roundLoad(d) === 1 ? 'Falta' : 'Faltam'} ${isTime(unit) ? fmtVal('tempo', d) + ' (min:seg)' : fmtFull(unit, roundLoad(d))} para alcançar ${firstName(above.name)}.`;
}
/** Ranking de quem mais lançou PR (PRs do box + lançados à parte): top 10 e a sua posição, só nomes e quantidade. */
function prCountRank(src) {
  const per = S.rkPer || 'mes', t = todayStr(), from = per === 'mes' ? t.slice(0, 8) + '01' : per === 'ano' ? t.slice(0, 5) + '01-01' : '';
  const sex = S.rkSex || '', by = {};
  src.filter(r => r.date && r.date >= from && r.date <= t && (!sex || r.sex === sex)).forEach(r => { (by[r.member_id] ||= { member_id: r.member_id, name: r.name, n: 0 }).n++; });
  const xs = Object.values(by).sort((a, b) => b.n - a.n || nameCmp(a, b));
  xs.forEach((r, i) => { r.pos = i && r.n === xs[i - 1].n ? xs[i - 1].pos : i + 1; });
  const me = S.me.id, top = xs.slice(0, 10), my = xs.find(r => r.member_id === me), out = my && !top.includes(my);
  const prev = my && [...top].reverse().find(r => r.n > my.n), tenth = top[9];
  const perTxt = per === 'mes' ? 'este mês' : per === 'ano' ? 'este ano' : 'desde o início';
  let h = seg('rkPer', [['mes', 'Este mês'], ['ano', 'No ano'], ['tudo', 'Desde o início']]) + seg('rkSex', SEX_SEG);
  h += my ? `<div class="ach-rk-me"><div class="num">${my.pos}º</div><div><b>Você lançou ${plural(my.n, 'PR')} ${perTxt}</b><div class="small">${out && tenth ? `Faltam ${tenth.n - my.n + 1} para entrar no top 10 🔥` : prev ? `Faltam ${prev.n - my.n + 1} para passar ${esc(shortName(nameKey(prev.name)))}` : 'Você está no topo! 🔥'}</div></div></div>`
    : `<div class="ach-rk-me"><div class="num">–</div><div><b>Você ainda não lançou PR ${perTxt}</b><div class="small">Toque em “+ Lançar meu PR” e entre no ranking! 🚀</div></div></div>`;
  if (!top.length) return h + `<div class="empty">Ninguém lançou PR ${perTxt} ainda. Seja o primeiro! 🚀</div>`;
  const row = r => { const you = r.member_id === me;
    return `<div class="ch-rk-row${you ? ' me' : ''}"><span class="idx">${r.pos <= 3 ? MEDAL[r.pos - 1] : r.pos}</span><span class="ch-rk-n">${esc(you ? 'Você' : shortName(nameKey(r.name)))}</span><b>${r.n}</b></div>`; };
  return h + `<div class="group">🏆 Top 10 · quem mais lançou PR</div><div class="ch-rank">${top.map(row).join('')}${out ? `<div class="rk-gap">···</div>${row(my)}` : ''}</div>
    <p class="small muted center">Conta cada PR lançado (dia de PR do box ou “+ Lançar meu PR”). Aparecem só os 10 primeiros e a sua posição.</p>`;
}
function rankingView() {
  const src = rankSource();
  if (!src) return '<div class="empty">Carregando ranking…</div>';
  const kind = seg('rkKind', [['mov', 'Por movimento'], ['qtd', '📈 Mais PRs']]);
  if (S.rkKind === 'qtd') return kind + prCountRank(src);
  return kind + rankingViewMov(src);
}
function rankingViewMov(src) {
  const used = [...new Set(src.map(r => r.movement_id))].map(movById).filter(Boolean).sort((a, b) => nameCmp(a, b));
  if (!used.length) return '<div class="empty">O ranking aparece quando houver resultados lançados.</div>';
  if (!used.some(m => m.id === S.rankMov)) S.rankMov = (used.find(m => src.some(r => r.member_id === S.me.id && r.movement_id === m.id)) || used[0]).id;
  const mv = movById(S.rankMov);
  const inMov = src.filter(r => r.movement_id === mv.id);
  const keys = isLoad(mv) ? sortKeys([...new Set(inMov.map(seriesKey))]) : [''];
  if (!keys.includes(S.rankKey)) S.rankKey = keys[0];
  const key = S.rankKey, unit = seriesUnit(mv, key);
  const byMember = {};
  inMov.filter(r => !key || !isLoad(mv) || seriesKey(r) === key).filter(r => !S.sex || r.sex === S.sex).forEach(r => { (byMember[r.member_id] ||= []).push(r); });
  const rows = withPos(Object.values(byMember).map(hs => {
    const b = bestOf(unit, hs);
    return { ...b, sub: `em ${fmtShort(b.date)} · ${hs.length} tentativa${hs.length > 1 ? 's' : ''}` };
  }).sort((a, b) => sortVals(unit)(a, b) || a.date.localeCompare(b.date)), unit);
  const mine = rows.find(r => r.member_id === S.me.id);
  const click = coach() ? 'rank-evo' : (r => r.member_id === S.me.id ? 'rank-evo' : '');
  return `<label class="f">Movimento<select data-change="rankMov">${used.map(m => `<option value="${esc(m.id)}"${m.id === mv.id ? ' selected' : ''}>${esc(m.name)}</option>`).join('')}</select></label>
    ${keyChips(keys, key, 'rank-key')}${sexChips()}
    ${!coach() ? (mine ? `<div class="rk-me"><span class="num">${mine.pos <= 3 ? MEDAL[mine.pos - 1] : mine.pos + 'º'}</span><span><b>Sua posição: ${mine.pos}º de ${rows.length}</b><br><span class="small">${esc(gapTxt(rows, mine, unit))}</span></span></div>`
      : `<div class="rk-me"><span class="num">–</span><span><b>Você ainda não está neste ranking</b><br><span class="small">Já fez esse movimento? Lance seu PR para aparecer aqui.</span></span><span class="spacer"></span><button class="btn sm" data-act="add-old" data-member="${esc(S.me.id)}" data-mov="${esc(mv.id)}" data-key="${esc(key)}">Lançar</button></div>`) : ''}
    <p class="small">Melhor marca de cada aluno${isLoad(mv) ? ` em ${esc(seriesLabel(key))}` : ''}, juntando os PRs do box e os lançados por cada um.${coach() ? ' Toque no nome para ver a evolução.' : ''}</p>
    ${rankingRows(rows, mv, click)}`;
}

function eventView(id) {
  const e = evById(id); if (!e) { S.view = null; return prsView(); }
  const mv = movById(e.movement_id), unit = eventUnit(e, mv);
  const rows = S.pr_results.filter(r => r.event_id === id && sexOk(r.member_id)).map(r => {
    const hs = history(r.member_id, mv.id, seriesKey(r)), i = hs.findIndex(x => x.id === r.id), tr = trend(unit, r.value, i > 0 ? hs[i - 1].value : null);
    return { ...r, sub: pill(tr.k, tr.t) };
  }).sort(sortVals(unit));
  const ranked = withPos(rows, unit);
  return `${back()}<h1 class="h1">${esc(mv.name)}</h1><p class="sub">${isLoad(mv) ? `<b class="kind">${esc(eventLabel(e))}</b> · ` : ''}${fmtDate(e.date)}${e.notes ? ' · ' + esc(e.notes) : ''}</p>
    <div class="row" style="margin-bottom:16px"><button class="btn sm" data-act="admin-result" data-id="${esc(id)}">+ Lançar para aluno</button>
    <button class="btn sm ghost" data-act="edit-event" data-id="${esc(id)}">Editar</button></div>
    ${sexChips()}${rankingRows(ranked, mv, 'edit-result')}`;
}

/* ---- Evolução ---- */
/** Lista de alunos da Evolução (coach): você primeiro, depois os ativos; filtra pelo que foi digitado. */
function evoOptions(q, sel) {
  const k = normTxt(q), me = S.me, hit = m => !k || normTxt(m.name).includes(k);
  const xs = S.members.filter(m => m.id !== me.id && (m.active || m.id === sel) && hit(m));
  const opts = (hit(me) || 'eu'.startsWith(k) ? [[me.id, `👤 Eu (${shortName(me.name)})`]] : []).concat(xs.map(m => [m.id, m.name + (m.active ? '' : ' (inativo)')]));
  if (!opts.length) return '<option value="">Ninguém com esse nome</option>';
  return (opts.some(([id]) => id === sel) ? '' : `<option value="">Escolha… (${opts.length})</option>`) + opts.map(([id, n]) => `<option value="${esc(id)}"${id === sel ? ' selected' : ''}>${esc(n)}</option>`).join('');
}
/* ---- Corpo: avaliação física ---- */
const BODY = { weight: { l: 'Peso', u: 'kg', e: '⚖️' }, fat_pct: { l: 'Gordura', u: '%', e: '🔥' }, muscle_kg: { l: 'Massa muscular', u: 'kg', e: '💪' }, height_cm: { l: 'Altura', u: 'cm', e: '📐' } };
const EVAL_OLD = 90; // dias para a avaliação ficar desatualizada
const bodyOf = mid => S.body_evals.filter(e => e.member_id === mid).sort((a, b) => a.date.localeCompare(b.date) || String(a.created_at).localeCompare(String(b.created_at)));
const evalReqOpen = mid => S.eval_requests.find(r => r.member_id === mid && !r.done_at);
const evalReqs = () => S.eval_requests.filter(r => !r.done_at && memById(r.member_id)?.active).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
const nf1 = v => v == null ? '–' : Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
/** Caixa "marque sua avaliação": pisca quando nunca fez ou está desatualizada. */
function evalNudge(mid, admin) {
  const es = bodyOf(mid), last = es[es.length - 1], old = last && daysSince(last.date) > EVAL_OLD, req = evalReqOpen(mid);
  if (admin) return req ? `<div class="eval-box ok"><span class="eval-ic">📏</span><span>Pediu para marcar avaliação física em ${fmtShort(String(req.created_at).slice(0, 10)).slice(0, 5)}.</span></div>` : '';
  if (req) return `<div class="eval-box ok"><span class="eval-ic">✅</span><span><b>Pedido enviado!</b><br><span class="small">O coach vai te chamar para marcar sua avaliação física.</span></span></div>`;
  if (last && !old) return '';
  return `<button class="eval-box pulse" data-act="eval-ask"><span class="eval-ic">📏</span><span><b>${last ? 'Sua avaliação está desatualizada' : 'Marque sua avaliação física'}</b><br>
    <span class="small">${last ? `A última foi há ${daysSince(last.date) > 60 ? `${Math.round(daysSince(last.date) / 30)} meses`.replace(/^(\d+) meses$/, (m, n) => n === '1' ? '1 mês' : m) : plural(daysSince(last.date), 'dia')}. Marque sua avaliação física e ` : 'Descubra seu % de gordura e massa muscular e '}acompanhe sua evolução. Toque aqui 👆</span></span><span class="chev">›</span></button>`;
}
function bodyChart(pts, k) {
  const W = 340, H = 170, L = 22, R = 22, T = 30, B = 30, vs = pts.map(p => Number(p[k]));
  let lo = Math.min(...vs), hi = Math.max(...vs); if (lo === hi) { lo -= 1; hi += 1; } const pd = (hi - lo) * .15; lo -= pd; hi += pd;
  const x = i => pts.length === 1 ? W / 2 : L + i * (W - L - R) / (pts.length - 1), y = v => H - B - (v - lo) / (hi - lo) * (H - T - B);
  const every = Math.max(1, Math.ceil(pts.length / 5));
  let g = [.25, .5, .75].map(f => `<line x1="0" x2="${W}" y1="${T + f * (H - T - B)}" y2="${T + f * (H - T - B)}" stroke="var(--line)" stroke-dasharray="3 5"/>`).join('');
  g += `<polyline fill="none" stroke="var(--gold)" stroke-width="2.5" stroke-linejoin="round" points="${pts.map((p, i) => `${x(i)},${y(p[k])}`).join(' ')}"/>`;
  pts.forEach((p, i) => { const show = i % every === 0 || i === pts.length - 1;
    g += `<circle cx="${x(i)}" cy="${y(p[k])}" r="5" fill="var(--gold)" stroke="var(--surface)" stroke-width="2"/>`;
    if (show) g += `<text x="${x(i)}" y="${y(p[k]) - 12}" text-anchor="middle" style="font-weight:700;fill:var(--ink);font-size:12px" paint-order="stroke" stroke="var(--surface)" stroke-width="4">${nf1(p[k])}</text><text x="${x(i)}" y="${H - 8}" text-anchor="middle" style="fill:var(--muted);font-size:11px">${esc(fmtMonY(p.date))}</text>`; });
  return `<svg class="body-chart" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">${g}</svg>`;
}
const fmtMonY = d => `${['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][Number(d.slice(5, 7)) - 1]}/${d.slice(2, 4)}`;
/** "Destrave seu movimento": aula personal, abre o WhatsApp do coach com o movimento escolhido. */
function personalCard() {
  const who = fName(S.coachName || '') || 'o coach';
  return `<div class="pers-card"><div class="pers-h"><span class="pers-ic">🎯</span><div><b>Agende sua aula personal</b><div class="small muted">Treino individual, focado no que falta para você. Nada de treino genérico.</div></div></div>
    <label class="f">Qual movimento você quer destravar?<input class="pers-in" placeholder="ex.: pull-up, snatch, double under" maxlength="60" autocomplete="off"></label>
    <a class="btn wide wa" href="#" target="_blank" rel="noopener" data-act="personal-wa">💬 Chamar ${esc(who)} no WhatsApp</a></div>`;
}
function bodyView(admin) {
  const mid = evoTarget(), es = bodyOf(mid), last = es[es.length - 1];
  let h = '';
  if (admin) h += `${evalReqs().length ? `<button class="eval-box" data-act="eval-reqs">📏 <b>${plural(evalReqs().length, 'aluno quer', 'alunos querem')} marcar avaliação física</b> ›</button>` : ''}
    <label class="f">Aluno<input class="ath-find" placeholder="🔎 Digite para buscar o aluno" autocomplete="off" data-input="evofind"><select data-change="evoMember">${evoOptions('', mid)}</select></label>`;
  h += evalNudge(mid, admin);
  h += `<div class="row" style="margin:14px 0 8px"><div class="group" style="margin:0">${last ? `Última avaliação · ${fmtShort(last.date)}` : 'Avaliação física'}</div><span class="spacer"></span><button class="btn sm" data-act="body-new" data-m="${esc(mid)}">+ Nova avaliação</button></div>`;
  const mov = admin ? '' : `<div class="group">🎯 Movimento</div>${personalCard()}`;
  if (!es.length) return h + `<div class="empty">${admin ? 'Nenhuma avaliação lançada para este aluno.' : 'Coloque aqui seu peso, % de gordura e massa muscular a cada avaliação física. O app monta o gráfico da sua evolução.'}</div>${mov}`;
  const prevOf = k => [...es].reverse().filter(e => e[k] != null), delta = k => { const xs = prevOf(k); if (xs.length < 2) return ''; const d = xs[0][k] - xs[1][k]; if (!d) return '<span class="small muted">= igual</span>';
    const good = k === 'muscle_kg' ? d > 0 : d < 0; return `<span class="small ${k === 'height_cm' ? 'muted' : good ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'} ${nf1(Math.abs(d))} ${BODY[k].u}</span>`; };
  h += `<div class="stats body-stats">${Object.entries(BODY).map(([k, b]) => { const v = prevOf(k)[0]?.[k]; return `<button class="stat${S.bodyK === k ? ' on' : ''}" data-act="set" data-k="bodyK" data-v="${k}"><div class="small">${b.e} ${b.l}</div><div class="num">${nf1(v)}<small> ${v == null ? '' : b.u}</small></div>${delta(k)}</button>`; }).join('')}</div>`;
  const k = BODY[S.bodyK] ? S.bodyK : 'weight', pts = es.filter(e => e[k] != null);
  h += pts.length ? `<div class="kcard"><div class="small muted">${BODY[k].e} ${BODY[k].l} (${BODY[k].u}) ao longo do tempo · toque nos números acima para trocar</div>${bodyChart(pts, k)}</div>` : `<div class="empty">Sem ${BODY[k].l.toLowerCase()} lançado ainda.</div>`;
  h += mov;
  h += `<div class="group">Histórico das avaliações</div><div class="list">${[...es].reverse().map(e => `<button class="card" data-act="body-edit" data-id="${esc(e.id)}"><div class="card-main"><div class="card-t">${fmtShort(e.date)}</div>
    <div class="card-s">${Object.entries(BODY).filter(([kk]) => e[kk] != null).map(([kk, b]) => `${b.e} ${nf1(e[kk])} ${b.u}`).join(' · ')}${e.note ? ` · ${esc(e.note)}` : ''}</div></div><span class="chev">›</span></button>`).join('')}</div>`;
  return h;
}
function sheetBody(e, mid) {
  const v = k => e?.[k] == null ? '' : String(e[k]).replace('.', ',');
  openSheet(`${sheetHead(e ? 'Editar avaliação' : '⚖️ Nova avaliação física', esc(memById(mid)?.name || ''))}
    <form data-form="body" novalidate>
      <label class="f">Data<input type="date" name="date" value="${esc(e?.date || todayStr())}" max="${todayStr()}" required></label>
      <div class="body-in">${Object.entries(BODY).map(([k, b]) => `<label class="f">${b.e} ${b.l} (${b.u})<input name="${k}" inputmode="decimal" placeholder="${{ weight: 'ex.: 72,5', fat_pct: 'ex.: 18', muscle_kg: 'ex.: 32', height_cm: 'ex.: 172' }[k]}" value="${esc(v(k))}" autocomplete="off"></label>`).join('')}</div>
      <label class="f">Observação (opcional)<input name="note" value="${esc(e?.note || '')}" placeholder="ex.: bioimpedância, adipômetro"></label>
      <p class="small muted">Pode deixar em branco o que não souber.</p>
      <button class="btn wide">Salvar</button>
      ${e ? `<button type="button" class="btn wide danger" data-act="body-del" data-id="${esc(e.id)}">Apagar avaliação</button>` : ''}
    </form>`, { body: e || null, mid });
}
function sheetEvalReqs() {
  const xs = evalReqs(); if (!xs.length) { closeSheet(); return refresh(); }
  openSheet(`${sheetHead('📏 Querem marcar avaliação', 'Chame no WhatsApp e combine o dia.')}<div class="list">${xs.map(r => { const m = memById(r.member_id), es = bodyOf(r.member_id), last = es[es.length - 1];
    const wa = m && waLink(m, `Oi, ${fName(m.name)}! Vi que você quer marcar sua avaliação física 📏 Qual dia e horário fica bom pra você?`);
    return `<div class="req-card"><div class="req-top"><span class="req-ic">📏</span><div><div class="card-t">${esc(m?.name || '')}</div><div class="card-s">Pediu em ${fmtShort(String(r.created_at).slice(0, 10)).slice(0, 5)} · ${last ? `última avaliação: ${fmtShort(last.date)}` : 'nunca fez avaliação'}</div></div></div>
      ${wa ? `<a class="btn wide wa" href="${esc(wa)}" target="_blank" rel="noopener">💬 Chamar no WhatsApp</a>` : `<button class="btn wide ghost" data-act="ficha" data-id="${esc(r.member_id)}">+ Cadastrar telefone</button>`}
      <div class="req-btns"><button class="btn sm" data-act="eval-done" data-id="${esc(r.id)}">✓ Marcado</button><button class="btn sm ghost" data-act="eval-fail" data-id="${esc(r.id)}">✕ Não deu certo</button></div></div>`; }).join('')}</div>
    <p class="small muted">✓ Marcado: combinou o dia. ✕ Não deu certo: o pedido sai daqui e o aluno pode pedir de novo depois. Quando você lançar a avaliação, o pedido sai sozinho.</p>`, { evalReqs: true });
}
function evalAlertCard() {
  const xs = evalReqs(); if (!xs.length) return '';
  return `<button class="alert ach" data-act="eval-reqs"><span class="cake">📏</span><span><b>${xs.length === 1 ? `${esc(fName(memById(xs[0].member_id)?.name))} quer marcar avaliação física` : `${xs.length} alunos querem marcar avaliação física`}</b><br><span class="small">Toque para chamar no WhatsApp</span></span></button>`;
}
function evoTarget() {
  if (!coach()) return S.me.id;
  if (!memById(S.evoMember)) S.evoMember = (S.members.find(m => !m.is_admin) || S.me).id;
  return S.evoMember;
}

function evoView() {
  const mid = evoTarget(), admin = coach(), comp = S.evoMode === 'comp';
  let h = `<div class="row"><h1 class="h1">Evolução</h1><span class="spacer"></span>${comp ? '<button class="btn sm" data-act="comp-new">+ Competição</button>' : S.evoMode === 'skills' || S.evoMode === 'corpo' || S.evoMode === 'treinos' ? '' : `<button class="btn sm" data-act="add-old" data-member="${esc(mid)}">+ Adicionar PR</button>`}</div>`;
  if (S.evoMode == null) S.evoMode = '';
  h += seg('evoMode', [['', '<i>📈</i>PRs'], ['treinos', '<i>🏋️</i>Treinos'], ['skills', '<i>🏅</i>Conquistas'], ['comp', '<i>🏆</i>Competições'], ['corpo', '<i>⚖️</i>Corpo e movimento']]).replace('class="seg"', 'class="seg stack emp5"');
  if (S.evoMode === 'corpo') return h + bodyView(admin);
  if (S.evoMode === 'treinos') return h + (admin ? `<label class="f">Aluno<input class="ath-find" placeholder="🔎 Digite para buscar o aluno" autocomplete="off" data-input="evofind"><select data-change="evoMember">${evoOptions('', mid)}</select></label>` : '') + trainView(mid, !admin || mid === S.me.id);
  if (comp) return h + (admin ? compBoxView() : compMeView(S.me.id));
  if (S.evoMode === 'skills' && !admin) { h += seg('achTab', [['', '🏅 Minhas'], ['rk', '🏆 Conquistas'], ['part', '⭐ Oficial']]); if (S.achTab === 'rk') return h + achRankView(); if (S.achTab === 'part') return h + partRankView(); }
  if (S.evoMode === 'skills' && admin) { h += seg('achTab', [['', '🏅 Conquistas'], ['part', '⭐ Ranking oficial']]); if (S.achTab === 'part') return h + partRankView(); }
  if (S.evoMode === 'skills') return h + (admin ? `${achRanking()}${achBoxRecent()}<div class="group" id="ach-panel">Painel do aluno</div><label class="f">Aluno<input class="ath-find" placeholder="🔎 Digite para buscar o aluno" autocomplete="off" data-input="evofind"><select data-change="evoMember">${evoOptions('', mid)}</select></label>` : '') + achPanel(mid);
  if (admin) h += `<label class="f">Aluno<input class="ath-find" placeholder="🔎 Digite para buscar o aluno" autocomplete="off" data-input="evofind"><select data-change="evoMember">${evoOptions('', mid)}</select></label>${mid !== S.me.id ? `<div class="row" style="gap:8px;margin:-6px 0 12px"><button class="btn sm ghost" data-act="ficha" data-id="${esc(mid)}">👤 Ver ficha</button><button class="btn sm ghost" data-act="freq-member" data-id="${esc(mid)}">📅 Frequência</button></div>` : ''}`;
  else h += '<p class="sub">Seus recordes e como você está evoluindo. Já tem PRs de antes? Toque em “+ Adicionar PR” e coloque a data em que fez. Sua melhor marca entra no ranking; o histórico completo só você vê.</p>';
  const mine = S.pr_results.filter(r => r.member_id === mid);
  const movIds = [...new Set(mine.map(resMov).filter(Boolean))].filter(movById);
  let records = 0;
  const groups = [];
  movIds.forEach(id => {
    const mv = movById(id);
    memberKeys(mid, mv).forEach(key => {
      const unit = seriesUnit(mv, key), hs = history(mid, id, key); if (!hs.length) return;
      let best = null; hs.forEach((r, i) => { if (i > 0 && isBetter(unit, r.value, best.value)) records++; if (best == null || isBetter(unit, r.value, best.value)) best = r; });
      const last = hs[hs.length - 1], prev = hs[hs.length - 2];
      groups.push({ mv, key, unit, hs, best, last, tr: trend(unit, last.value, prev?.value) });
    });
  });
  groups.sort((a, b) => b.last.date.localeCompare(a.last.date));
  const wr = S.wod_results.filter(r => r.member_id === mid).length;
  h += `<div class="stats"><div class="stat"><div class="num">${mine.length}</div><div class="small">PRs lançados</div></div>
    <div class="stat"><div class="num">${records}</div><div class="small">Recordes batidos</div></div>
    <div class="stat"><div class="num">${movIds.length}</div><div class="small">Movimentos</div></div>
    <div class="stat"><div class="num">${wr}</div><div class="small">Treinos lançados</div></div></div>`;
  if (!groups.length) return h + `<div class="empty">${admin ? 'Este aluno ainda não lançou PRs.' : 'Você ainda não lançou nenhum PR. Toque em “+ Adicionar PR” para lançar os PRs que você já tem.'}</div>`;
  h += `<div class="group">Por movimento</div><div class="list">${groups.map(g => `<button class="card" data-act="open-mov" data-mov="${esc(g.mv.id)}" data-key="${esc(g.key)}" data-member="${esc(mid)}">
    <div class="card-main"><div class="card-t">${esc(g.mv.name)}</div>
    <div class="card-s">${isLoad(g.mv) ? `<b class="kind">${esc(seriesLabel(g.key))}</b> · ` : ''}${g.hs.length} tentativa${g.hs.length > 1 ? 's' : ''} · última ${fmtShort(g.last.date)}</div>
    <div style="margin-top:6px">${pill(g.tr.k, g.tr.t)}</div></div>
    ${spark(g.unit, g.hs)}<div class="card-v"><div class="small">Recorde</div>${scoreHTML(g.mv, g.best)}</div></button>`).join('')}</div>`;
  return h;
}

function spark(unit, hs) {
  if (hs.length < 2) return '';
  const W = 76, H = 34, p = 5, vals = hs.map(r => Number(r.value));
  let lo = Math.min(...vals), hi = Math.max(...vals); if (lo === hi) { lo -= 1; hi += 1; }
  const lower = UNITS[unit].lower;
  const x = i => p + i * (W - 2 * p) / (hs.length - 1);
  const y = v => lower ? p + (v - lo) / (hi - lo) * (H - 2 * p) : H - p - (v - lo) / (hi - lo) * (H - 2 * p);
  const k = trend(unit, vals[vals.length - 1], vals[vals.length - 2]).k;
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true"><polyline fill="none" stroke="var(--muted)" stroke-width="2" stroke-linejoin="round" points="${vals.map((v, i) => `${x(i)},${y(v)}`).join(' ')}"/>
    <circle cx="${x(vals.length - 1)}" cy="${y(vals[vals.length - 1])}" r="4" fill="var(--${k === 'up' ? 'up' : k === 'down' ? 'down' : 'muted'})"/></svg>`;
}

let CHART = null;
function movementView(mid, movId, key) {
  const mv = movById(movId), m = memById(mid);
  if (!mv || !m) { S.view = null; return evoView(); }
  const keys = memberKeys(mid, mv);
  if (!keys.includes(key)) key = keys[0];
  if (S.view) S.view.key = key;
  const unit = seriesUnit(mv, key), repsMode = unit === 'reps' && isLoad(mv);
  const hs = history(mid, movId, key);
  if (!hs.length) { S.view = null; return evoView(); }
  const lower = UNITS[unit].lower;
  const best = bestOf(unit, hs), worst = hs.reduce((w, r) => isBetter(unit, w.value, r.value) ? r : w, hs[0]);
  const first = hs[0], last = hs[hs.length - 1], prev = hs[hs.length - 2];
  const evo = hs.length > 1 ? trend(unit, last.value, first.value) : null;
  const lastTr = trend(unit, last.value, prev?.value);
  CHART = { unit, pts: hs };
  let run = null;
  const rows = hs.map((r, i) => {
    const tr = trend(unit, r.value, i ? hs[i - 1].value : null);
    const rec = run == null || isBetter(unit, r.value, run); if (rec) run = r.value;
    return `<button class="attempt" data-act="edit-attempt" data-id="${esc(r.id)}"><div class="small" style="white-space:nowrap">${fmtShort(r.date)}<br>${r.event_id ? 'PR do box' : 'lançado à parte'}</div>
      <div class="row" style="gap:6px">${pill(tr.k, tr.t)}${rec && i ? pill('gold', 'Recorde') : ''}</div>
      <div class="card-v"><div class="num">${esc(fmtFull(unit, r.value))}</div>${repsMode ? `<div class="small">com ${fmtVal('kg', r.load)} kg</div>` : ''}</div></button>`;
  }).reverse().join('');
  const pctTable = key === 'rm1' ? `<div class="group">Suas cargas pelo 1RM (${fmtVal('kg', best.value)} kg)</div>
    <div class="pcts">${PCTS.map(p => `<div class="pct"><span>${p}%</span><b class="num">${fmtVal('kg', roundLoad(best.value * p / 100))}</b></div>`).join('')}</div>` : '';
  const heroLabel = repsMode ? `Recorde · ${seriesLabel(key)}` : lower ? 'Melhor tempo' : `Recorde${isLoad(mv) ? ' · ' + seriesLabel(key) : ''}`;
  return `${back()}<h1 class="h1">${esc(mv.name)}</h1><p class="sub">${coach() ? esc(m.name) + ' · ' : ''}${esc(mv.category)}</p>
    ${keyChips(keys, key, 'series')}
    <div class="hero"><div class="small">${esc(heroLabel)}</div>
      <div class="big num">${fmtVal(unit, best.value)}<small>${esc(isTime(unit) ? 'min' : unitSuf(unit))}</small></div>
      <div class="small">${repsMode ? `com ${fmtVal('kg', best.load)} kg · ` : ''}em ${fmtDate(best.date)}</div></div>
    <div class="stats">
      <div class="stat"><div class="small">${lower ? 'Melhor tempo' : 'Maior'}</div><div class="num">${esc(fmtFull(unit, best.value))}</div></div>
      <div class="stat"><div class="small">${lower ? 'Pior tempo' : 'Menor'}</div><div class="num">${esc(fmtFull(unit, worst.value))}</div></div>
      <div class="stat"><div class="small">Tentativas</div><div class="num">${hs.length}</div></div>
      <div class="stat"><div class="small">Desde a 1ª (${fmtShort(first.date)})</div><div class="num" style="color:var(--${evo ? (evo.k === 'up' ? 'up' : evo.k === 'down' ? 'down' : 'muted') : 'muted'})">${evo ? esc(evo.k === 'eq' ? 'Igual' : (deltaTxt(unit, last.value, first.value) || (evo.k === 'up' ? '▲' : '▼'))) : '–'}</div></div>
    </div>
    <div class="row" style="margin:0 0 12px"><span>Última vez: ${pill(lastTr.k, lastTr.t)}</span><span class="spacer"></span><button class="btn sm ghost" data-act="add-old" data-member="${esc(mid)}" data-mov="${esc(movId)}" data-key="${esc(key)}">+ Adicionar marca</button></div>
    <div class="fig" id="chart" role="img" aria-label="Gráfico de evolução"></div>
    ${pctTable}
    <div class="group">Todas as tentativas <span class="small" style="font-weight:500">· toque para editar ou apagar</span></div>${rows}`;
}

/* gráfico */
let chartRO = null;
function mountChart() {
  const el = $('#chart');
  if (chartRO) { chartRO.disconnect(); chartRO = null; }
  if (!el || !CHART) return;
  const draw = () => drawChart(el, CHART.pts, CHART.unit);
  chartRO = new ResizeObserver(draw); chartRO.observe(el);
}
function drawChart(el, pts, unit) {
  const W = el.clientWidth, H = el.clientHeight; if (!W) return;
  const L = 16, R = 16, T = 34, B = 34;
  const vals = pts.map(p => Number(p.value));
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (lo === hi) { lo -= 1; hi += 1; }
  const pd = (hi - lo) * 0.12; lo -= pd; hi += pd;
  const lower = UNITS[unit].lower;
  const x = i => pts.length === 1 ? W / 2 : L + 24 + i * (W - L - R - 48) / (pts.length - 1);
  const y = v => lower ? T + (v - lo) / (hi - lo) * (H - T - B) : H - B - (v - lo) / (hi - lo) * (H - T - B);
  const best = bestOf(unit, pts);
  const every = Math.max(1, Math.ceil(pts.length / Math.max(2, Math.floor(W / 70))));
  let s = '';
  [0.25, 0.5, 0.75].forEach(f => { const yy = T + f * (H - T - B); s += `<line x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}" stroke="var(--line)" stroke-dasharray="3 5"/>`; });
  s += `<polyline fill="none" stroke="var(--ink)" stroke-width="2.5" stroke-linejoin="round" points="${pts.map((p, i) => `${x(i)},${y(p.value)}`).join(' ')}"/>`;
  pts.forEach((p, i) => {
    const tr = i ? trend(unit, p.value, pts[i - 1].value).k : 'eq';
    const col = tr === 'up' ? 'var(--up)' : tr === 'down' ? 'var(--down)' : 'var(--muted)';
    const cx = x(i), cy = y(p.value), show = i % every === 0 || i === pts.length - 1 || p === best;
    if (p === best) s += `<circle cx="${cx}" cy="${cy}" r="12" fill="none" stroke="var(--gold)" stroke-width="3"/>`;
    s += `<circle cx="${cx}" cy="${cy}" r="7" fill="${col}" stroke="var(--surface)" stroke-width="2"/>`;
    if (show) {
      s += `<text x="${cx}" y="${cy - 17}" text-anchor="middle" style="font-weight:700;fill:var(--ink);font-size:13px" paint-order="stroke" stroke="var(--surface)" stroke-width="4">${esc(fmtVal(unit, p.value))}</text>`;
      s += `<text x="${cx}" y="${H - 12}" text-anchor="middle">${esc(fmtShort(p.date))}</text>`;
    }
  });
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">${s}</svg>`;
}

/* ---- Treinos ---- */
const SCORE_TYPES = { tempo: 'Tempo', rounds: 'Rounds + reps', reps: 'Máx. de reps', kg: 'Carga (kg)', feito: 'Sem score (só feito)' };
const WOD_FORMATS = { fortime: 'For Time', amrap: 'AMRAP', emom: 'EMOM', wod: 'WOD' };
const FMT_SCORE = { fortime: 'tempo', amrap: 'rounds', emom: 'feito', wod: 'feito' }; // score mais comum de cada formato
const TEAM = { 1: 'Individual', 2: 'Dupla', 3: 'Trio', 4: 'Quarteto', 5: 'Quinteto', 6: 'Sexteto', 7: 'Time' };
const teamSlots = n => n >= 7 ? 9 : n - 1; // quantos parceiros dá para marcar no score
const wodFmt = w => w.format || (w.score_type === 'tempo' ? 'fortime' : w.score_type === 'rounds' ? 'amrap' : '');
/** "For Time · Dupla", "EMOM · Máximo de repetições"... */
const wodKind = w => { const f = wodFmt(w); return [WOD_FORMATS[f], FMT_SCORE[f] === w.score_type ? '' : SCORE_TYPES[w.score_type], (w.team_size || 1) > 1 ? '👥 ' + TEAM[w.team_size] : ''].filter(Boolean).join(' · '); };
/** Pergunta "fechou?" no For Time (dentro do cap) e no EMOM/WOD (completou o treino). */
const askFin = w => !['kg', 'feito'].includes(w.score_type);
/** "3 rounds e 12 repetições" separado em número grande (v) e complemento (u). */
const roundsTxt = v => { v = Number(v); const r = Math.floor(v / 1000), x = Math.round(v % 1000); return { v: `${r} ${r === 1 ? 'round' : 'rounds'}`, u: x ? `e ${x} ${x === 1 ? 'repetição' : 'repetições'}` : '' }; };
function wodScore(w, r) {
  if (w.score_type === 'feito') return Number(r.value) === 2 ? { v: '–', u: 'não feito' } : { v: '✓', u: 'feito' };
  if (w.score_type === 'tempo' && !r.finished) return { v: `${fmtVal('reps', r.value)}`, u: 'reps · cap' };
  if (w.score_type === 'rounds') return roundsTxt(r.value);
  return { v: fmtVal(w.score_type, r.value), u: w.score_type === 'tempo' ? 'min' : unitSuf(w.score_type) };
}
function wodSort(w) {
  return (a, b) => (b.rx - a.rx) || (w.score_type === 'tempo' ? ((b.finished - a.finished) || (a.finished ? a.value - b.value : b.value - a.value)) : (askFin(w) ? b.finished - a.finished : 0) || b.value - a.value);
}
const SCORE2_TYPES = { tempo: 'Tempo', reps: 'Máx. de reps', kg: 'Carga (kg)', rounds: 'Rounds + reps' };
const score2Name = w => w.score2_label || SCORE2_TYPES[w.score2_type] || '2º resultado';
/** Texto do 2º resultado do treino (ex.: "Tempo: 8:32 min"), ou '' se não tem. */
const score2Txt = (w, r) => { const t = w.score2_type || r?.value2_type; return t && r?.value2 != null ? `${w.score2_type ? score2Name(w) : SCORE2_TYPES[t]}: ${t === 'rounds' ? Object.values(roundsTxt(r.value2)).join(' ') : `${fmtVal(t, r.value2)} ${t === 'tempo' ? 'min' : unitSuf(t)}`}`.trim() : ''; };
function wodScoreHTML(w, r) {
  const sc = wodScore(w, r);
  return `<div class="num">${esc(sc.v)}</div><div class="small">${esc(sc.u)}</div>${score2Txt(w, r) ? `<div class="small">${esc(score2Txt(w, r))}</div>` : ''}<div style="margin-top:4px">${w.score_type === 'feito' ? '' : pill(r.rx ? 'blue' : 'eq', r.rx ? 'RX' : 'Scaled')}</div>`;
}
/* ---- curtir o treino ---- */
const likesOf = id => S.wod_likes.filter(l => l.wod_id === id);
function likeBar(w) {
  const xs = likesOf(w.id), n = xs.length;
  if (coach()) return `<button class="like-bar coach" data-act="like-who" data-id="${esc(w.id)}"><span class="like-ic on">❤️</span><span>${n ? `<b>${plural(n, 'curtida')}</b> · ver quem curtiu` : 'Ninguém curtiu ainda'}</span><span class="spacer"></span>${n ? '<span class="muted">›</span>' : ''}</button>`;
  const me = xs.some(l => l.member_id === S.me.id), others = n - (me ? 1 : 0);
  return `<button class="like-bar${me ? ' liked' : ''}" data-act="like" data-id="${esc(w.id)}"><span class="like-ic${me ? ' on' : ''}">${me ? '❤️' : '🤍'}</span><span>${me ? `<b>Você curtiu!</b>${others ? ` · + ${plural(others, 'pessoa')}` : ''}` : `<b>Curtiu o treino?</b> Toque no coração${n ? ` · ${plural(n, 'curtida')}` : ''}`}</span></button>`;
}
function sheetLikes(w) {
  const xs = likesOf(w.id).map(l => ({ l, m: memById(l.member_id) })).filter(x => x.m).sort((a, b) => (b.m.id === S.me.id) - (a.m.id === S.me.id) || nameCmp(a.m, b.m));
  const vis = S.members.filter(m => m.active && !m.is_admin).length;
  openSheet(`${sheetHead(`❤️ Curtidas · ${esc(w.title)}`, `${fmtDate(w.date)} · ${plural(xs.length, 'pessoa curtiu', 'pessoas curtiram')}${vis ? ` (${Math.round(xs.length / vis * 100)}% dos alunos)` : ''}`)}
    ${xs.length ? `<div class="list">${xs.map(({ l, m }) => `<button class="card" data-act="ficha" data-id="${esc(m.id)}"><span class="like-ic on">❤️</span><div class="card-main"><div class="card-t">${esc(m.name)}</div><div class="card-s">curtiu ${fmtShort(String(l.created_at).slice(0, 10)).slice(0, 5)} às ${new Date(l.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</div></div><span class="muted">›</span></button>`).join('')}</div>` : '<div class="empty">Ninguém curtiu este treino ainda.</div>'}`);
}
function wodsView() {
  const admin = coach(), t = todayStr();
  let h = `${admin ? payCard() + bdayCard() + achAlertCard() + evalAlertCard() + chValidateCard() + tenureCoachCard() + alertCard() + backupCard() + pushCard() : pushCard() + soonCardMe() + noClassCard() + achHomeCard() + challengeCard() + newsCard() + bdayLineMe() + tenureMeCard()}${admin ? challengeCard() + newsCard() : ''}<div class="row"><h1 class="h1">Treino</h1><span class="spacer"></span>${admin ? '<button class="btn sm ghost" data-act="wa-view">📊 Análise</button> <button class="btn sm" data-act="new-wod">+ Novo treino</button>' : ''}</div>`;
  if (!admin && meLate()) return h + `<div class="empty locked">🔒 <b>Treino do dia bloqueado</b><br>Sua mensalidade está vencida${fee() ? ` (${feeTxt()})` : ''}. Entre em contato com a administração.</div>`;
  const wods = admin ? S.wods : S.wods.filter(w => canSeeWod(w.date));
  const tmw = tomorrowStr(), early = admin ? [] : wods.filter(w => w.date === tmw);
  const today = wods.filter(w => w.date === t);
  if (today.length) {
    h += today.map(w => {
      const rs = S.wod_results.filter(r => r.wod_id === w.id), mine = rs.find(r => r.member_id === S.me.id);
      return `<div class="wod-today"><div class="small">Treino de hoje · ${fmtDate(w.date)}</div>
        <h2 class="h2" style="margin:6px 0 4px">${esc(w.title)}</h2>
        <div class="small">${esc(wodKind(w))}${w.cap_minutes ? ' · time cap ' + esc(w.cap_minutes) + ' min' : ''}</div>
        ${w.description ? `<div class="wod-desc">${esc(w.description)}</div>` : ''}${wodPhoto(w)}
        ${admin ? `<div class="row"><button class="btn sm" data-act="open-wod" data-id="${esc(w.id)}">Ver scores (${rs.length})</button><button class="btn sm ghost" data-act="edit-wod" data-id="${esc(w.id)}">Editar</button></div>`
          : !mine && skipOf(w.id, S.me.id) ? `<div class="row"><span>Você marcou:</span>${pill('eq', 'Não fiz · ' + skipTxt(skipOf(w.id, S.me.id).reason))}<span class="spacer"></span><button class="btn sm ghost" data-act="skip-edit" data-id="${esc(w.id)}">Editar</button></div>`
          : mine ? `<div class="row"><span>Seu score:</span>${pill('up', wodScore(w, mine).v + ' ' + wodScore(w, mine).u)}${score2Txt(w, mine) ? pill('up', score2Txt(w, mine)) : ''}${pill(mine.rx ? 'blue' : 'eq', mine.rx ? 'RX' : 'Scaled')}<span class="spacer"></span><button class="btn sm ghost" data-act="open-wod" data-id="${esc(w.id)}">Editar</button></div>`
          : `<button class="btn wide" data-act="open-wod" data-id="${esc(w.id)}">${!ciOn(w, S.me.id) ? '📅 Faça check-in para lançar o score' : w.score_type === 'feito' ? '✅ Marcar que fiz' : 'Lançar meu score'}</button>`}
        ${likeBar(w)}
      </div>`;
    }).join('');
  } else {
    h += `<div class="empty" style="margin-bottom:8px">${admin ? 'Você ainda não publicou o treino de hoje. Toque em “+ Novo treino”.' : 'O treino de hoje ainda não foi publicado.'}</div>`;
  }
  h += early.map(w => `<div class="wod-today"><div class="small">🌙 Treino de amanhã · ${fmtDate(w.date)}${!wodReleased(w.date) ? ' · 💎 liberado antes por você ser Diamante' : ''}</div>
    <h2 class="h2" style="margin:6px 0 4px">${esc(w.title)}</h2>
    <div class="small">${esc(wodKind(w))}${w.cap_minutes ? ' · time cap ' + esc(w.cap_minutes) + ' min' : ''}</div>
    ${w.description ? `<div class="wod-desc">${esc(w.description)}</div>` : ''}${wodPhoto(w)}${likeBar(w)}</div>`).join('');
  if (!admin) h += progressCard();
  const card = w => {
    const rs = S.wod_results.filter(r => r.wod_id === w.id);
    let right;
    if (admin) right = `<div class="num">${rs.length}</div><div class="small">score${rs.length === 1 ? '' : 's'}</div>`;
    else { const r = rs.find(x => x.member_id === S.me.id); right = r ? wodScoreHTML(w, r) : (w.date <= t ? (canScore(w, S.me.id) ? pill('blue', 'Lançar') : '<span class="small muted">prazo encerrado</span>') : ''); }
    return `<button class="card" data-act="open-wod" data-id="${esc(w.id)}">${dayBadge(w.date, w.date > t)}
      <div class="card-main"><div class="card-t">${esc(w.title)}</div><div class="card-s">${w.photo_url ? '📷 ' : ''}${esc(wodKind(w))}${w.cap_minutes ? ' · cap ' + esc(w.cap_minutes) + ' min' : ''}</div>${admin && w.date > t ? `<div class="card-s">${wodReleased(w.date) ? '🌙 Já liberado para os alunos' : `🔒 Alunos veem a partir das ${RELEASE_HOUR}h de ${releaseDay(w.date)}`}</div>` : ''}</div>
      <div class="card-v">${right}</div></button>`;
  };
  const next = wods.filter(w => w.date > t && !early.includes(w)).sort((a, b) => a.date.localeCompare(b.date));
  const past = wods.filter(w => w.date < t).sort((a, b) => b.date.localeCompare(a.date));
  if (next.length) h += `<div class="group">Próximos</div><div class="list">${next.map(card).join('')}</div>`;
  if (past.length) {
    const open = S.pastOpen === '1';
    h += `<button class="past-toggle" data-act="set" data-k="pastOpen" data-v="${open ? '' : '1'}">
      <span>📂 Treinos anteriores <small>(${past.length})</small></span><span class="chev">${open ? '▾' : '›'}</span></button>`;
    if (open) h += `<div class="list">${past.map(card).join('')}</div>`;
  }
  return h;
}

/* ---- Conquistas de habilidade (primeiro Toes to Bar, primeiros 5 km...) ----
   Cada aluno desbloqueia uma vez cada conquista. O coach recebe aviso para mandar parabéns. */
/** Conquistas de carga: do iniciante ao avançado. O app libera sozinho pelo PR (ou o coach libera). Chaves antigas (squat100, dl100…) mantidas. */
const LIFTS = {
  squat: { key: 'squat', emoji: '🦍', name: 'Back Squat', mv: ['back squat'], kg: [40, 60, 80, 100, 110, 120, 130, 140, 150, 160, 180, 200] },
  fsq: { key: 'fsq', emoji: '🦵', name: 'Front Squat', mv: ['front squat'], kg: [40, 60, 80, 100, 110, 120, 140] },
  ohs: { key: 'ohs', emoji: '🙌', name: 'Overhead Squat', mv: ['overhead squat'], kg: [30, 40, 50, 60, 70, 80, 100] },
  dl: { key: 'dl', emoji: '🔩', name: 'Deadlift', mv: ['deadlift', 'sumo deadlift'], kg: [60, 80, 100, 120, 140, 150, 160, 180, 200, 220] },
  clean: { key: 'clean', emoji: '🧲', name: 'Clean', mv: ['clean', 'squat clean', 'power clean', 'hang clean', 'hang power clean'], kg: [30, 40, 50, 60, 70, 80, 90, 100, 110, 120] },
  snatch: { key: 'snatch', emoji: '🌩️', name: 'Snatch', mv: ['snatch', 'squat snatch', 'power snatch', 'hang snatch', 'hang power snatch'], kg: [25, 30, 40, 50, 60, 70, 80, 90, 100] },
  cj: { key: 'cj', emoji: '🏋️‍♀️', name: 'Clean & Jerk', mv: ['clean and jerk'], kg: [40, 50, 60, 70, 80, 90, 100, 110, 120] },
  jerk: { key: 'jerk', emoji: '🚀', name: 'Jerk', mv: ['push jerk', 'split jerk'], kg: [40, 60, 80, 100, 120] },
  sp: { key: 'sp', emoji: '💪', name: 'Shoulder Press', mv: ['shoulder press'], kg: [20, 30, 40, 50, 60, 70] },
  pp: { key: 'pp', emoji: '🔥', name: 'Push Press', mv: ['push press'], kg: [30, 40, 50, 60, 70, 80, 90, 100] },
  thr: { key: 'thr', emoji: '🌀', name: 'Thruster', mv: ['thruster'], kg: [30, 40, 50, 60, 70, 80, 90, 100] },
  bench: { key: 'bench', emoji: '🛏️', name: 'Bench Press', mv: ['bench press'], kg: [40, 60, 80, 100, 120, 140] },
};
/** Cardio: tempo máximo (segundos) ou distância mínima (metros). O app libera pelo PR; melhor marca libera as mais fáceis também. */
const mmss = x => `${Math.floor(x / 60)}${x % 60 ? `:${pad2(x % 60)}` : ''}`;
const CARDIO = [
  { key: 'r200', emoji: '⚡', mv: 'corrida 200 m', t: [60, 50, 45, 40], name: x => `200 m em menos de ${x} s` },
  { key: 'r400', emoji: '💨', mv: 'corrida 400 m', t: [120, 105, 90, 80], name: x => `400 m em menos de ${mmss(x)} min` },
  { key: 'r1k', emoji: '👟', mv: 'corrida 1 km', t: [420, 360, 300, 270, 240], name: x => `1 km em menos de ${mmss(x)} min (pace ${mmss(x)})` },
  { key: 'r2k', emoji: '🏃', mv: 'corrida 2 km', t: [840, 720, 600, 540, 480], name: x => `2 km em menos de ${mmss(x)} min` },
  { key: 'r5k', emoji: '🏃‍♀️', mv: 'corrida 5 km', t: [2100, 1800, 1500, 1320], name: x => `5 km em menos de ${mmss(x)} min` },
  { key: 'rw500', emoji: '🚣', mv: 'remo 500 m', t: [120, 110, 100, 95], name: x => `Remo 500 m em menos de ${mmss(x)} min` },
  { key: 'rw1k', emoji: '🚣‍♀️', mv: 'remo 1000 m', t: [270, 240, 220], name: x => `Remo 1.000 m em menos de ${mmss(x)} min` },
  { key: 'rw2k', emoji: '🛶', mv: 'remo 2000 m', t: [540, 510, 480, 450], name: x => `Remo 2.000 m em menos de ${mmss(x)} min` },
  { key: 'rw30', emoji: '⏱️', mv: 'remo 30 min', d: [1, 6000, 7000, 8000], name: x => x === 1 ? 'Remar 30 min sem parar' : `Remo 30 min: ${x.toLocaleString('pt-BR')} m` },
  { key: 'rn30', emoji: '⏳', mv: 'corrida 30 min', d: [1, 5000, 6000], name: x => x === 1 ? 'Correr 30 min sem parar' : `Corrida 30 min: ${x.toLocaleString('pt-BR')} m` },
];
const cardioKeys = c => (c.t || c.d).map(x => `${c.key}_${x}`);
const LIFT_CATS = [['🦍 Cargas · Agachamento', ['squat', 'fsq', 'ohs']], ['🔩 Cargas · Deadlift', ['dl']], ['⚡ Cargas · Olímpicos', ['clean', 'snatch', 'cj', 'jerk']], ['💪 Cargas · Press', ['sp', 'pp', 'thr', 'bench']]];
const SKILLS = [
  ['🤸 Ginástica', [['pullup', '🙌', 'Primeiro Pull-up'], ['strict_pullup', '💪', 'Strict Pull-up'], ['pullup10', '🔟', '10 Pull-ups seguidos'], ['c2b', '🔝', 'Chest to Bar'], ['t2b', '🦶', 'Toes to Bar (pé na barra)'], ['t2b10', '🦿', '10 Toes to Bar seguidos'],
    ['bmu', '🦅', 'Bar Muscle-up'], ['bmu5', '🪽', '5 Bar Muscle-ups seguidos'], ['rmu', '💍', 'Ring Muscle-up'], ['ring_dip', '⭕', 'Ring Dip'], ['hspu', '🙃', 'Handstand Push-up'], ['hspu10', '🤯', '10 HSPU seguidos'], ['strict_hspu', '🧱', 'Strict HSPU'],
    ['hs_hold', '🤸', 'Parada de mão (30 s)'], ['hs_walk', '🚶', 'Handstand Walk'], ['wall_walk', '🧗‍♀️', 'Wall Walk'], ['rope', '🪢', 'Subida na corda'], ['legless_rope', '🧗', 'Corda sem pernas'], ['pistol', '🦵', 'Pistol'], ['pushup', '💥', 'Flexão completa'], ['pushup20', '💣', '20 flexões seguidas'],
    ['butterfly', '🦋', 'Butterfly Pull-up'], ['butterfly5', '🦋', '5 Butterfly Pull-ups seguidos'], ['butterfly10', '🦋', '10 Butterfly Pull-ups seguidos'], ['pullup20', '🎖️', '20 Pull-ups seguidos'], ['strict10', '⚙️', '10 Strict Pull-ups seguidos'], ['c2b10', '⬆️', '10 Chest to Bar seguidos'], ['k2e', '🙆', 'Knees to Elbows'], ['t2b20', '🪜', '20 Toes to Bar seguidos'],
    ['rmu3', '💫', '3 Ring Muscle-ups seguidos'], ['strict_mu', '🧲', 'Strict Muscle-up'], ['ring_dip10', '🔘', '10 Ring Dips seguidos'], ['strict_hspu5', '🪨', '5 Strict HSPU seguidos'], ['hs_hold60', '🕐', 'Parada de mão (1 min)'],
    ['hs_walk15', '🛤️', 'Handstand Walk 15 m'], ['wall_walk5', '🧗‍♂️', '5 Wall Walks seguidos'], ['l_sit', '📐', 'L-sit (30 s)'], ['rope3', '🧶', '3 subidas na corda seguidas'], ['pistol10', '⚖️', '10 Pistols alternados']]],
  ['➰ Pular corda', [['du', '➰', 'Primeiro Double Under'], ['du10', '🔁', '10 Double Unders seguidos'], ['du50', '🌀', '50 Double Unders seguidos'], ['du100', '♾️', '100 Double Unders seguidos']]],
  ['🏋️ Força', [['bw_squat', '🏋️', 'Agachar o próprio peso'], ['squat_snatch', '⚡', 'Snatch agachado'], ['clean_jerk', '🏋️‍♀️', 'Clean & Jerk']]],
  ['🔗 Complex de LPO', [['cx_dl_fsq_cj', '🏗️', 'Deadlift + Front Squat + Clean & Jerk'], ['cx_hpc_pc', '🔗', 'Hang Power Clean + Power Clean'], ['cx_pc_fsq_pj', '🧱', 'Power Clean + Front Squat + Push Jerk'], ['cx_cj_split', '🦵', 'Clean + Front Squat + Split Jerk'], ['cx_dl_c_j', '🔩', 'Deadlift + Clean + Jerk'],
    ['cx_clean_pull', '🪝', 'Clean Pull + Hang Clean + Clean'], ['cx_snatch_pull', '🎣', 'Snatch Pull + Hang Snatch + Snatch'],
    ['cx_hps_ps', '⚡', 'Hang Power Snatch + Power Snatch'], ['cx_ps_ohs', '🎯', 'Power Snatch + Overhead Squat'], ['cx_sb_ohs', '🌀', 'Snatch Balance + Overhead Squat'], ['cx_hs_ss', '🌪️', 'Hang Snatch + Squat Snatch'],
    ['cx_pc5', '🔁', '5 Power Cleans seguidos (touch and go)'], ['cx_ps5', '🔂', '5 Power Snatches seguidos (touch and go)'], ['cx_cj3', '♻️', '3 Clean & Jerks sem largar a barra'], ['cx_bear', '🐻', 'Bear Complex (5 rounds)']]],
  ['🧩 Complex de ginástica', [['gx_t2b_pu', '🔗', '2 Toes to Bar + 1 Pull-up × 5 unbroken'], ['gx_pu_bmu', '🦅', '2 Pull-ups + 1 Bar Muscle-up × 3 unbroken'], ['gx_t2b_c2b', '🔝', '1 Toes to Bar + 1 Chest to Bar × 5 unbroken'],
    ['gx_pu_t2b', '🪜', '3 Pull-ups + 3 Toes to Bar × 3 unbroken'], ['gx_rmu_dip', '💍', '1 Ring Muscle-up + 1 Ring Dip × 3 unbroken'], ['gx_t2b_pu10', '⛓️', '2 Toes to Bar + 1 Pull-up × 10 unbroken'],
    ['gx_bf_t2b', '🦋', '3 Butterfly + 3 Toes to Bar × 3 unbroken'], ['gx_t2b_bf', '🌀', '2 Toes to Bar + 2 Butterfly × 5 unbroken'], ['gx_bf_bmu', '🪽', '3 Butterfly + 1 Bar Muscle-up × 3 unbroken']]],
  ...LIFT_CATS.map(([cat, ids]) => [cat, ids.flatMap(id => { const l = LIFTS[id]; return l.kg.map(k => [l.key + k, l.emoji, `${l.name} ${k} kg`]); })]),
  ['📋 Benchmarks (Girls)', [['fran', '💀', 'Fran'], ['fran5', '⏱️', 'Fran abaixo de 5 min'], ['grace', '🦢', 'Grace'], ['helen', '🌪️', 'Helen'], ['cindy', '🔄', 'Cindy'], ['cindy20', '🎯', 'Cindy 20+ rounds'],
    ['diane', '🩸', 'Diane'], ['isabel', '⚡', 'Isabel'], ['karen', '🏐', 'Karen'], ['annie', '🧸', 'Annie'], ['jackie', '🚣‍♀️', 'Jackie'], ['elizabeth', '👑', 'Elizabeth'], ['nancy', '🏃‍♀️', 'Nancy'], ['kelly', '📦', 'Kelly'], ['mary', '🌸', 'Mary'], ['linda', '🧮', 'Linda'], ['amanda', '🌹', 'Amanda'], ['eva', '🍎', 'Eva'], ['chelsea', '⌚', 'Chelsea']]],
  ['🎖️ Heroes', [['murph', '🎖️', 'Primeiro Murph'], ['murph100', '⏱️', 'Murph em 1h40'], ['murph90', '⏱️', 'Murph em 1h30'], ['murph80', '⏱️', 'Murph em 1h20'], ['murph60', '🇺🇸', 'Murph abaixo de 1 hora'], ['murphv', '🦺', 'Primeiro Murph com colete'], ['murphv90', '🦺', 'Murph com colete em 1h30'], ['murphv80', '🦺', 'Murph com colete em 1h20'], ['murphv70', '🦺', 'Murph com colete em 1h10'], ['murphv60', '🦅', 'Murph com colete em 1 hora'], ['dt', '🪖', 'DT'], ['michael', '🏃‍♂️', 'Michael'], ['jt', '🦾', 'JT'], ['randy', '⚔️', 'Randy'], ['nate', '🎗️', 'Nate'],
    ['badger', '🦡', 'Badger'], ['bull', '🐂', 'Bull'], ['kalsu', '😵', 'Kalsu'], ['loredo', '🛡️', 'Loredo']]],
  ['🏆 Competições', [['first_comp', '🏆', 'Primeira competição'], ['open', '🌎', 'Fazer o CrossFit Open'], ['open_rx', '🔥', 'Open no RX'], ['comp_team', '🤝', 'Competir em dupla ou time'], ['comp_rx', '💯', 'Competir na categoria RX'],
    ['comp_podium', '🥇', 'Primeiro pódio'], ['comp_win', '👑', 'Campeão(ã) de uma competição'], ['comp5', '🎪', '5 competições']]],
  ['🏃 Corrida e cardio', [['run1k', '👟', '1 km sem parar'], ['run5k', '🏃', 'Primeiros 5 km'], ['run10k', '🏃‍♂️', 'Primeiros 10 km'], ['row2k', '🚣', '2.000 m de remo']]],
  ['⏱️ Cardio · tempo e pace', CARDIO.flatMap(c => (c.t || c.d).map(x => [`${c.key}_${x}`, c.emoji, c.name(x)]))],
  ['📅 Frequência', [['first_ci', '👋', 'Primeiro check-in'], ['ck10', '🔟', '10 treinos no box'], ['ck25', '🎈', '25 treinos no box'], ['ck50', '5️⃣', '50 treinos no box'], ['ck75', '🎯', '75 treinos no box'], ['ck100', '💯', '100 treinos no box'],
    ['ck150', '🚀', '150 treinos no box'], ['ck200', '🏆', '200 treinos no box'], ['ck250', '🏅', '250 treinos no box'], ['ck300', '🛡️', '300 treinos no box'], ['ck500', '🏟️', '500 treinos no box'], ['ck1000', '👑', '1.000 treinos no box'],
    ['early10', '🌅', 'Madrugador: 10 treinos até 7h'], ['early50', '🐓', 'Madrugador raiz: 50 treinos até 7h'], ['night10', '🌙', 'Noturno: 10 treinos depois das 19h'], ['night50', '🦉', 'Coruja: 50 treinos depois das 19h'],
    ['sat10', '🎉', '10 sábados no box'], ['sat25', '🥳', '25 sábados no box'], ['comeback', '🔙', 'Voltou! Treinou depois de 30 dias parado'], ['year1', '🎂', '1 ano de box'], ['year2', '🎁', '2 anos de box'], ['year3', '🏛️', '3 anos de box']]],
  ['🔥 Constância', [['days3', '🔥', '3 dias seguidos treinando'], ['days5', '☄️', '5 dias seguidos treinando'], ['week3', '📆', 'Semana com 3 treinos'], ['week4', '🗒️', 'Semana com 4 treinos'], ['week5', '🗓️', 'Semana com 5 treinos'], ['week6', '🦾', 'Semana com 6 treinos'],
    ['streak4', '🔗', '4 semanas seguidas treinando'], ['streak8', '⛓️', '8 semanas seguidas treinando'], ['streak12', '🧱', '12 semanas seguidas treinando'], ['streak26', '🏗️', '6 meses sem parar (26 semanas)'], ['streak52', '🗿', '1 ano sem parar (52 semanas)'],
    ['month12', '📊', 'Mês com 12 treinos'], ['month16', '📈', 'Mês com 16 treinos'], ['month20', '🚀', 'Mês com 20 treinos'], ['month24', '🌋', 'Mês com 24 treinos'], ['months3', '🥉', '3 meses seguidos com 8+ treinos'], ['months6', '🥇', '6 meses seguidos com 8+ treinos'],
    ['year100', '💯', '100 treinos no mesmo ano'], ['year200', '🌟', '200 treinos no mesmo ano'], ['month_full', '📅', '1 mês sem faltar']]],
  ['📈 PRs', [['first_pr', '📈', 'Primeiro PR no app'], ['pr10', '🔟', '10 PRs lançados'], ['pr25', '📗', '25 PRs lançados'], ['pr50', '📚', '50 PRs lançados'], ['pr100', '🏛️', '100 PRs lançados'],
    ['rec1', '🆙', 'Bateu o próprio recorde'], ['rec3', '📶', '3 recordes batidos'], ['rec10', '🔥', '10 recordes batidos'], ['rec25', '🌠', '25 recordes batidos'],
    ['mov5', '🧩', 'PR em 5 movimentos'], ['mov10', '🧠', 'PR em 10 movimentos diferentes'], ['mov20', '🗺️', 'PR em 20 movimentos'], ['mov30', '🌍', 'PR em 30 movimentos'],
    ['allcat', '🦸', 'Atleta completo: PR em força, ginástica, cardio e benchmark'], ['girls5', '👯', '5 Girls diferentes'], ['heroes3', '🎖️', '3 Heroes diferentes']]],
  ['📱 App', [['push_on', '🔔', 'Notificações ligadas']]],
  ['📝 Treinos e scores', [['first_score', '📝', 'Primeiro score de treino'], ['score10', '✏️', '10 scores de treino'], ['score25', '🖊️', '25 scores de treino'], ['score50', '🗒️', '50 scores de treino'], ['score100', '📒', '100 scores de treino'], ['score200', '📚', '200 scores de treino'], ['sc_streak10', '🔗', 'Score lançado em 10 treinos seguidos'], ['sc_streak20', '⛓️', 'Score lançado em 20 treinos seguidos'], ['sc_streak30', '🏅', 'Score lançado em 30 treinos seguidos'], ['rx10', '💯', '10 treinos no RX'], ['rx20', '🎖️', '20 treinos no RX'], ['rx30', '🥉', '30 treinos no RX'], ['rx40', '🥈', '40 treinos no RX'], ['rx50', '🥇', '50 treinos no RX'],
    ['feel10', '😊', 'Contou como se sentiu 10 vezes'], ['feel50', '🧘', 'Contou como se sentiu 50 vezes'], ['first_rx', '🔥', 'Primeiro treino RX'], ['ch_diamond', '💎', 'Diamante nos desafios do mês']]],
  ['🤫 Secretas', [['xmas', '🎄', 'Treinou na semana do Natal'], ['newyear', '🎆', 'Treinou na virada do ano'], ['bday_train', '🎂', 'Treinou no próprio aniversário'], ['allweek', '🗓️', 'Treinou de segunda a sábado na mesma semana'],
    ['monday10', '😤', 'Segunda sem desculpa: 10 segundas'], ['friday10', '🍻', 'Sextou no box: 10 sextas'], ['rec_day2', '⚡', '2 recordes no mesmo dia'], ['rec_jump', '🦘', 'Salto de 10% num recorde'],
    ['ontime20', '⏰', 'Pontual: 20 scores no dia do treino'], ['first_week', '🐣', 'Começou com tudo: 3 treinos na primeira semana'], ['early_late', '🌗', 'Treinou de manhã e à noite na mesma semana']], true]
];
const SKILL_LIST = SKILLS.flatMap(([cat, xs, secret]) => xs.map(([key, emoji, name]) => ({ key, emoji, name, cat, secret: !!secret })));
/** Conquistas que só o app libera (contagem de treinos, PRs, scores…): o aluno não marca na mão. */
const AUTO_CATS = ['📱 App', '📅 Frequência', '🔥 Constância', '📈 PRs', '📝 Treinos e scores', '🤫 Secretas', '🏆 Competições'];
const isAutoOnly = s => (AUTO_CATS.includes(s.cat) && !['month_full', 'first_rx', 'open', 'open_rx'].includes(s.key)) || s.key === 'ch_diamond';
const skillOf = key => SKILL_LIST.find(s => s.key === key) || { key, emoji: '⭐', name: String(key || '').replace(/^custom:/, ''), cat: '⭐ Outras' };
const fName = n => firstName(nameKey(n));
const achMsg = (m, a) => `Parabéns, ${fName(m.name)}! 🎉 ${skillOf(a.skill).emoji} ${skillOf(a.skill).name}! Que orgulho ver sua evolução no ${GYM}. Bora pra próxima! 💪`;
const achNew = () => coach() ? S.achievements.filter(a => !a.coach_ack_at && a.member_id !== S.me.id && daysSince(a.date) <= 30).sort((a, b) => b.date.localeCompare(a.date)) : [];

/** Conquistas automáticas: quem já tem PR do movimento já sabe fazer.
   Chave = nome do movimento sem o "(máx. reps)"; cada item = [conquista, valor mínimo opcional]. */
const PR_SKILL = { 'pull-up': [['pullup'], ['pullup10', 10], ['pullup20', 20]], 'butterfly pull-up': [['butterfly'], ['pullup'], ['butterfly5', 5], ['butterfly10', 10]], 'strict pull-up': [['strict_pullup'], ['pullup'], ['strict10', 10]], 'chest to bar': [['c2b'], ['pullup'], ['c2b10', 10]], 'toes to bar': [['t2b'], ['t2b10', 10], ['t2b20', 20]],
  'bar muscle-up': [['bmu'], ['bmu5', 5]], 'ring muscle-up': [['rmu'], ['rmu3', 3]], 'handstand push-up': [['hspu'], ['hspu10', 10]], 'strict hspu': [['strict_hspu'], ['hspu'], ['strict_hspu5', 5]], 'handstand walk': [['hs_walk'], ['hs_walk15', 15]],
  'wall walk': [['wall_walk'], ['wall_walk5', 5]], 'rope climb': [['rope'], ['rope3', 3]], 'pistol': [['pistol']], 'flexao': [['pushup'], ['pushup20', 20]], 'double under': [['du'], ['du10', 10], ['du50', 50], ['du100', 100]],
  'corrida 1 km': [['run1k']], 'corrida 5 km': [['run1k'], ['run5k']], 'remo 2000 m': [['row2k']], 
  'squat snatch': [['squat_snatch']], 'clean and jerk': [['clean_jerk']],
  'deadlift + front squat + clean and jerk': [['cx_dl_fsq_cj'], ['clean_jerk']], 'deadlift + clean + jerk': [['cx_dl_c_j']], 'hang power clean + power clean': [['cx_hpc_pc']], 'power clean + front squat + push jerk': [['cx_pc_fsq_pj']],
  'clean + front squat + split jerk': [['cx_cj_split']], 'clean pull + hang clean + clean': [['cx_clean_pull']], 'hang power snatch + power snatch': [['cx_hps_ps']], 'power snatch + overhead squat': [['cx_ps_ohs']],
  'snatch balance + overhead squat': [['cx_sb_ohs']], 'hang snatch + squat snatch': [['cx_hs_ss'], ['squat_snatch']], 'snatch pull + hang snatch + snatch': [['cx_snatch_pull']], 'bear complex': [['cx_bear']],
  '2 toes to bar + 1 pull-up': [['gx_t2b_pu', 5000], ['gx_t2b_pu10', 10000], ['t2b'], ['pullup']], '2 pull-ups + 1 bar muscle-up': [['gx_pu_bmu', 3000], ['bmu'], ['pullup']], '1 toes to bar + 1 chest to bar': [['gx_t2b_c2b', 5000], ['t2b'], ['c2b']],
  '3 pull-ups + 3 toes to bar': [['gx_pu_t2b', 3000], ['t2b'], ['pullup']], '1 ring muscle-up + 1 ring dip': [['gx_rmu_dip', 3000], ['rmu'], ['ring_dip']],
  '3 butterfly + 3 toes to bar': [['gx_bf_t2b', 3000], ['butterfly'], ['t2b']], '2 toes to bar + 2 butterfly': [['gx_t2b_bf', 5000], ['butterfly'], ['t2b']], '3 butterfly + 1 bar muscle-up': [['gx_bf_bmu', 3000], ['butterfly'], ['bmu']],
  'fran': [['fran'], ['fran5', 0, 300]], 'grace': [['grace']], 'helen': [['helen']], 'cindy': [['cindy'], ['cindy20', 20000]], 'amanda': [['amanda']], 'eva': [['eva']], 'chelsea': [['chelsea']], 'diane': [['diane']], 'isabel': [['isabel']], 'karen': [['karen']], 'annie': [['annie']],
  'jackie': [['jackie']], 'elizabeth': [['elizabeth']], 'nancy': [['nancy']], 'kelly': [['kelly']], 'mary': [['mary']], 'linda': [['linda']],
  'murph': [['murph'], ['murph100', 0, 6000], ['murph90', 0, 5400], ['murph80', 0, 4800], ['murph60', 0, 3600]], 'murph com colete': [['murphv'], ['murph'], ['murphv90', 0, 5400], ['murphv80', 0, 4800], ['murphv70', 0, 4200], ['murphv60', 0, 3600]], 'dt': [['dt']], 'michael': [['michael']], 'jt': [['jt']], 'randy': [['randy']], 'nate': [['nate']], 'badger': [['badger']], 'bull': [['bull']], 'kalsu': [['kalsu']], 'loredo': [['loredo']] };
CARDIO.forEach(c => { PR_SKILL[c.mv] = [...(PR_SKILL[c.mv] || []), ...(c.t ? c.t.map(x => [`${c.key}_${x}`, 0, x]) : c.d.map(x => [`${c.key}_${x}`, x]))]; });
/** Escadas: ter um degrau libera os de baixo (ex.: Overhead Squat 80 kg libera 30…70 kg). */
const LADDERS = [...Object.values(LIFTS).map(l => l.kg.map(k => l.key + k)), ...CARDIO.map(cardioKeys),
  ['du', 'du10', 'du50', 'du100'], ['pullup', 'pullup10', 'pullup20'], ['pullup', 'strict_pullup', 'strict10'], ['pullup', 'c2b', 'c2b10'], ['t2b', 't2b10', 't2b20'], ['rmu', 'rmu3'], ['ring_dip', 'ring_dip10'], ['hs_hold', 'hs_hold60'], ['hs_walk', 'hs_walk15'], ['wall_walk', 'wall_walk5'], ['rope', 'rope3'], ['pistol', 'pistol10'], ['strict_hspu', 'strict_hspu5'], ['pullup', 'butterfly', 'butterfly5', 'butterfly10'], ['gx_t2b_pu', 'gx_t2b_pu10'], ['bmu', 'bmu5'], ['hspu', 'hspu10'], ['hspu', 'strict_hspu'], ['pushup', 'pushup20'], ['murph', 'murph100', 'murph90', 'murph80', 'murph60'], ['murphv', 'murphv90', 'murphv80', 'murphv70', 'murphv60'], ['murph', 'murphv'], ['run1k', 'run5k', 'run10k']];
const BELOW = {}; LADDERS.forEach(xs => xs.forEach((k, i) => { BELOW[k] = [...new Set([...(BELOW[k] || []), ...xs.slice(0, i)])]; }));
Object.values(LIFTS).forEach(l => l.mv.forEach(m => { PR_SKILL[m] = [...(PR_SKILL[m] || []), ...l.kg.map(k => [l.key + k, k])]; }));
const prKey = n => String(n || '').replace(/\s*\(.*\)\s*$/, '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
function achAuto(mid) {
  const got = {}, add = (skill, date, why) => { if (date && (!got[skill] || date < got[skill].date)) got[skill] = { id: `auto:${mid}:${skill}`, member_id: mid, skill, date, auto: why }; };
  S.pr_results.filter(r => r.member_id === mid).forEach(r => { const mv = movById(resMov(r)), rules = mv && PR_SKILL[prKey(mv.name)]; if (!rules) return;
    const v = Number(r.value), why = `pelo seu PR de ${mv.name.replace(/\s*\(.*\)\s*$/, '')}`;
    rules.forEach(([k, min, max]) => { if ((!min || v >= min) && (!max || (v > 0 && v <= max))) add(k, resDate(r), why); }); });
  const prs = S.pr_results.filter(r => r.member_id === mid).map(resDate).filter(Boolean).sort(); add('first_pr', prs[0], 'pelo seu primeiro PR lançado');
  const cs = S.competitions.filter(c => c.member_id === mid && c.date <= todayStr()).sort((a, b) => a.date.localeCompare(b.date)), first = f => cs.find(f)?.date;
  add('first_comp', cs[0]?.date, 'pela sua primeira competição registrada');
  const isOpen = c => /crossfit open|^open( \d{4})?$/i.test(String(c.name).trim()), isRx = c => /\brx\b/i.test(c.category || '');
  add('open', first(isOpen), 'por ter registrado o Open'); add('open_rx', first(c => isOpen(c) && isRx(c)), 'pelo Open no RX');
  add('comp_team', first(c => /dupla|trio|time|equipe/i.test(c.format || '')), 'por ter competido em dupla ou time'); add('comp_rx', first(isRx), 'por ter competido no RX');
  add('comp_podium', first(c => c.place >= 1 && c.place <= 3), 'pelo seu primeiro pódio'); add('comp_win', first(c => c.place === 1), 'pelo seu primeiro título');
  add('comp5', cs[4]?.date, 'pelas suas 5 competições');
  const cks = S.checkins.filter(c => c.member_id === mid && c.date <= todayStr()).sort((a, b) => a.date.localeCompare(b.date)), ck = [...new Set(cks.map(c => c.date))];
  add('first_ci', ck[0], 'pelo seu primeiro check-in');
  [10, 25, 50, 75, 100, 150, 200, 250, 300, 500, 1000].forEach(n => add('ck' + n, ck[n - 1], `pelos seus ${n} treinos no box`));
  const nth = (xs, n) => xs[n - 1]?.date;
  const early = cks.filter(c => c.time && c.time <= '07:00'), night = cks.filter(c => c.time && c.time >= '19:00');
  add('early10', nth(early, 10), 'por 10 treinos até as 7h'); add('early50', nth(early, 50), 'por 50 treinos até as 7h'); add('night10', nth(night, 10), 'por 10 treinos depois das 19h'); add('night50', nth(night, 50), 'por 50 treinos depois das 19h');
  add('sat25', ck.filter(d => weekdayOf(d) === 6)[24], 'por 25 sábados no box'); add('monday10', ck.filter(d => weekdayOf(d) === 1)[9], 'por 10 segundas no box'); add('friday10', ck.filter(d => weekdayOf(d) === 5)[9], 'por 10 sextas no box');
  add('xmas', ck.find(d => d.slice(5) >= '12-22' && d.slice(5) <= '12-26'), 'por treinar na semana do Natal'); add('newyear', ck.find(d => d.slice(5) === '12-31' || d.slice(5) === '01-01' || d.slice(5) === '01-02'), 'por treinar na virada do ano');
  const bd = memById(mid)?.birth_date; if (bd) add('bday_train', ck.find(d => d.slice(5) === bd.slice(5, 10)), 'por treinar no seu aniversário');
  let rd = 1; for (let i = 1; i < ck.length; i++) { rd = dDiff(ck[i - 1], ck[i]) === 1 ? rd + 1 : 1; if (rd >= 3) add('days3', ck[i], 'por 3 dias seguidos treinando'); if (rd >= 5) add('days5', ck[i], 'por 5 dias seguidos treinando'); }
  const jd = joinedOf(memById(mid)); if (jd && ck.filter(d => d >= jd && dDiff(jd, d) < 7).length >= 3) add('first_week', ck.filter(d => d >= jd)[2], 'por 3 treinos na sua primeira semana');
  add('sat10', ck.filter(d => weekdayOf(d) === 6)[9], 'por 10 sábados no box');
  const wk = d => { const x = new Date(d + 'T12:00'); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x.toISOString().slice(0, 10); }, W = {}, M = {};
  ck.forEach(d => { (W[wk(d)] ||= []).push(d); (M[d.slice(0, 7)] ||= []).push(d); });
  Object.values(W).forEach(ds => { [3, 4, 5, 6].forEach(n => { if (ds.length >= n) add('week' + n, ds[n - 1], `por uma semana com ${n} treinos`); });
    if ([1, 2, 3, 4, 5, 6].every(w => ds.some(d => weekdayOf(d) === w))) add('allweek', ds[ds.length - 1], 'por treinar de segunda a sábado na mesma semana'); });
  Object.keys(W).forEach(w => { const cw = cks.filter(c => wk(c.date) === w && c.time); if (cw.some(c => c.time <= '09:00') && cw.some(c => c.time >= '17:00')) add('early_late', cw[cw.length - 1].date, 'por treinar de manhã e à noite na mesma semana'); });
  Object.values(M).forEach(ds => { [12, 16, 20, 24].forEach(n => { if (ds.length >= n) add('month' + n, ds[n - 1], `por um mês com ${n} treinos`); }); });
  const ms = Object.keys(M).sort(); let mr = 0;
  ms.forEach((m, i) => { const prevOk = i && (() => { const [y, mo] = ms[i - 1].split('-').map(Number), nx = mo === 12 ? `${y + 1}-01` : `${y}-${pad2(mo + 1)}`; return nx === m; })();
    mr = M[m].length >= 8 ? (prevOk && mr ? mr + 1 : 1) : 0; const last = M[m][M[m].length - 1]; if (mr >= 3) add('months3', last, 'por 3 meses seguidos com 8+ treinos'); if (mr >= 6) add('months6', last, 'por 6 meses seguidos com 8+ treinos'); });
  const Y = {}; ck.forEach(d => { (Y[d.slice(0, 4)] ||= []).push(d); }); Object.values(Y).forEach(ds => { if (ds.length >= 100) add('year100', ds[99], 'por 100 treinos no mesmo ano'); if (ds.length >= 200) add('year200', ds[199], 'por 200 treinos no mesmo ano'); });
  const ws = Object.keys(W).sort(); let run = 0;
  ws.forEach((w, i) => { run = i && dDiff(ws[i - 1], w) === 7 ? run + 1 : 1; const last = W[w][W[w].length - 1]; [4, 8, 12, 26, 52].forEach(n => { if (run >= n) add('streak' + n, last, `por ${n} semanas seguidas treinando`); }); });
  for (let i = 1; i < ck.length; i++) if (dDiff(ck[i - 1], ck[i]) >= 30) { add('comeback', ck[i], 'por voltar depois de um tempo parado. Bem-vindo(a) de volta!'); break; }
  const myPrs = S.pr_results.filter(r => r.member_id === mid).sort((a, b) => String(resDate(a)).localeCompare(String(resDate(b))));
  [10, 25, 50, 100].forEach(n => add('pr' + n, resDate(myPrs[n - 1] || {}), `pelos seus ${n} PRs lançados`));
  const movs = []; myPrs.forEach(r => { const m = resMov(r); if (m && !movs.some(x => x.m === m)) movs.push({ m, d: resDate(r) }); }); [5, 10, 20, 30].forEach(n => add('mov' + n, movs[n - 1]?.d, `por ter PR em ${n} movimentos diferentes`));
  const catOf = id => String(movById(id)?.category || ''), catDate = re => movs.find(x => re.test(catOf(x.m)))?.d, cats = [/Levantamento/i, /Ginástica/i, /Cardio/i, /Benchmark|Hero/i].map(catDate);
  if (cats.every(Boolean)) add('allcat', cats.sort().pop(), 'por ter PR em força, ginástica, cardio e benchmark');
  const girls = movs.filter(x => /Girls/i.test(catOf(x.m))), heroes = movs.filter(x => /Hero/i.test(catOf(x.m)));
  add('girls5', girls[4]?.d, 'por fazer 5 Girls diferentes'); add('heroes3', heroes[2]?.d, 'por fazer 3 Heroes diferentes');
  const recs = []; [...new Set(myPrs.map(resMov).filter(Boolean))].forEach(id => { const mv = movById(id); if (!mv) return; memberKeys(mid, mv).forEach(key => { const unit = isLoad(mv) ? seriesUnit(mv, key) : mv.unit; let best = null;
    history(mid, id, key).forEach(r => { if (best && isBetter(unit, r.value, best.value)) { recs.push(resDate(r)); const a = Number(r.value), b = Number(best.value); if (b > 0 && Math.abs(a - b) / b >= 0.1) add('rec_jump', resDate(r), 'por melhorar 10% ou mais num recorde'); }
      if (!best || isBetter(unit, r.value, best.value)) best = r; }); }); });
  recs.sort(); [[1, 'rec1'], [3, 'rec3'], [10, 'rec10'], [25, 'rec25']].forEach(([n, k]) => add(k, recs[n - 1], n === 1 ? 'por bater o próprio recorde' : `por ${n} recordes batidos`));
  for (let i = 1; i < recs.length; i++) if (recs[i] === recs[i - 1]) { add('rec_day2', recs[i], 'por bater 2 recordes no mesmo dia'); break; }
  const wr = S.wod_results.filter(r => r.member_id === mid).map(r => ({ r, d: wodById(r.wod_id)?.date })).filter(x => x.d).sort((a, b) => a.d.localeCompare(b.d)), sc = wr.map(x => x.d);
  add('first_score', sc[0], 'pelo seu primeiro score de treino'); [10, 25, 50, 100, 200].forEach(n => add('score' + n, sc[n - 1], `pelos seus ${n} scores de treino`));
  const rx = wr.filter(x => x.r.rx); [10, 20, 30, 40, 50].forEach(n => add('rx' + n, rx[n - 1]?.d, `pelos seus ${n} treinos no RX`));
  { const filled = new Set(sc), wodDays = new Set(S.wods.map(w => w.date)); let run = 0;
    [...new Set(S.checkins.filter(c => c.member_id === mid && c.date < todayStr()).map(c => c.date))].sort().filter(d => wodDays.has(d)).forEach(d => {
      run = filled.has(d) ? run + 1 : 0; [10, 20, 30].forEach(n => { if (run === n) add('sc_streak' + n, d, `por lançar o score em ${n} treinos seguidos`); }); }); }
  { const on = (mid === S.me?.id && pushState() === 'on') || S.pushMembers?.[mid];
    if (on) add('push_on', String(S.pushMembers?.[mid] || todayStr()).slice(0, 10), 'por ligar as notificações (se desligar, perde)'); }
  const fe = wr.filter(x => x.r.feel); add('feel10', fe[9]?.d, 'por contar como se sentiu 10 vezes'); add('feel50', fe[49]?.d, 'por contar como se sentiu 50 vezes');
  const ot = wr.filter(x => x.r.created_at && String(x.r.created_at).slice(0, 10) === x.d); add('ontime20', ot[19]?.d, 'por lançar 20 scores no dia do treino');
  const cyc = {}; S.challenges.filter(c => c.start_date <= todayStr()).forEach(c => { (cyc[c.start_date] ||= []).push(c); });
  Object.values(cyc).forEach(cc => { const d = cc.filter(c => chMine(c, mid).ok >= c.goal).length; if (levelOf(d, cc.length)?.[0] === 'diamond') add('ch_diamond', cc[0].end_date < todayStr() ? cc[0].end_date : todayStr(), 'por chegar no Diamante dos desafios'); });
  const j = joinedOf(memById(mid)); if (j) [[1, 'year1'], [2, 'year2'], [3, 'year3']].forEach(([n, k]) => { const d = `${Number(j.slice(0, 4)) + n}${j.slice(4, 10)}`; if (d <= todayStr()) add(k, d, `por completar ${plural(n, 'ano')} de ${GYM}`); });
  return Object.values(got);
}
/** Todas as conquistas da pessoa: as lançadas + as automáticas (sem repetir). */
const achOf = mid => { const real = S.achievements.filter(a => a.member_id === mid), has = new Set(real.map(a => a.skill)), all = real.concat(achAuto(mid).filter(a => !has.has(a.skill)));
  const got = new Set(all.map(a => a.skill)), extra = [];
  const walk = a => (BELOW[a.skill] || []).forEach(k => { if (got.has(k) || !skillOf(k)) return; got.add(k); const x = { id: `auto:${mid}:${k}`, member_id: mid, skill: k, date: a.date, auto: `porque você já tem ${skillOf(a.skill)?.name || ''}` }; extra.push(x); walk(x); });
  all.forEach(walk); return all.concat(extra); };
/** Aviso de conquista nova: aparece uma vez (guardado no banco), depois a conquista fica só na aba Conquistas. */
async function achSeen(keys) { if (!keys.length || !S.me) return; S.me.ach_seen = [...new Set([...(S.me.ach_seen || []), ...keys])]; try { await DB.rpc('mark_ach_seen', { p_keys: keys }); } catch { /* tenta de novo na próxima */ } }
/** Conquistas novas que o aluno ainda não viu (aparecem como card de parabéns na tela principal). */
const achFresh = () => { if (!S.me || S.me.is_admin) return []; const seen = S.me.ach_seen; return achOf(S.me.id).filter(a => !seen || !seen.includes(a.skill)).sort((a, b) => b.date.localeCompare(a.date)); };
function achHomeCard() {
  const xs = achFresh(); if (!xs.length) return '';
  const s = skillOf(xs[0].skill), first = !S.me.ach_seen;
  const t = first ? `Você já tem ${xs.length} conquistas!` : xs.length === 1 ? `Parabéns! Você desbloqueou ${s.name}` : `Parabéns! ${xs.length} conquistas novas`;
  const sub = first ? 'O app olhou seus treinos, PRs e competições. Toque para ver!' : xs.length === 1 ? (xs[0].auto ? `Ganhou ${xs[0].auto}. Toque para ver a próxima!` : 'Toque para ver e descobrir a próxima!') : `${xs.slice(0, 4).map(a => skillOf(a.skill).emoji).join(' ')} · toque para ver`;
  return `<button class="ach-note" data-act="ach-see"><span class="ach-note-emo">${s.emoji}</span><span class="ach-note-txt"><b>${esc(t)}</b><span>${esc(sub)}</span></span><span class="chev">›</span></button>`;
}
/** Avisa com um toque quando aparece conquista nova enquanto o app está aberto (ex.: depois do check-in). */
function achNotify() {
  const xs = achFresh(), k = xs.map(a => a.skill).join(','); if (!xs.length || !S.me.ach_seen || achNotify.last === k) return;
  achNotify.last = k; toast(`🏅 Nova conquista: ${skillOf(xs[0].skill).name}!`);
}
/** Próximas conquistas em que a pessoa está perto (para motivar a tentar a próxima). */
function achNext(mid, all) {
  const has = new Set(achOf(mid).map(a => a.skill)), t = todayStr();
  const ck = [...new Set(S.checkins.filter(c => c.member_id === mid && c.date <= t).map(c => c.date))], cks = S.checkins.filter(c => c.member_id === mid && c.date <= t);
  const prs = S.pr_results.filter(r => r.member_id === mid), sc = S.wod_results.filter(r => r.member_id === mid).length, comps = S.competitions.filter(c => c.member_id === mid && c.date <= t).length;
  const wk = d => { const x = new Date(d + 'T12:00'); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x.toISOString().slice(0, 10); };
  const month = ck.filter(d => d.slice(0, 7) === t.slice(0, 7)).length, week = ck.filter(d => wk(d) === wk(t)).length;
  const movs = new Set(prs.map(resMov).filter(Boolean)).size;
  const recs = (() => { let n = 0; [...new Set(prs.map(resMov).filter(Boolean))].forEach(id => { const mv = movById(id); if (!mv) return; memberKeys(mid, mv).forEach(key => { const unit = isLoad(mv) ? seriesUnit(mv, key) : mv.unit; let best = null;
    history(mid, id, key).forEach(r => { if (best && isBetter(unit, r.value, best.value)) n++; if (!best || isBetter(unit, r.value, best.value)) best = r; }); }); }); return n; })();
  const feels = S.wod_results.filter(r => r.member_id === mid && r.feel).length, sat = ck.filter(d => weekdayOf(d) === 6).length;
  const fam = (pre, cur, ns, u) => ns.map(n => [pre + n, cur, n, u]);
  const goals = [...fam('ck', ck.length, [10, 25, 50, 75, 100, 150, 200, 250, 300, 500, 1000], 'treino|treinos'), ['first_ci', ck.length, 1, 'check-in|check-ins'],
    ...fam('week', week, [3, 4, 5, 6], 'treino nesta semana|treinos nesta semana'), ...fam('month', month, [12, 16, 20, 24], 'treino neste mês|treinos neste mês'),
    ...fam('sat', sat, [10, 25], 'sábado|sábados'), ...fam('early', cks.filter(c => c.time && c.time <= '07:00').length, [10, 50], 'treino até 7h|treinos até 7h'), ...fam('night', cks.filter(c => c.time && c.time >= '19:00').length, [10, 50], 'treino depois das 19h|treinos depois das 19h'),
    ['first_pr', prs.length, 1, 'PR|PRs'], ...fam('pr', prs.length, [10, 25, 50, 100], 'PR|PRs'), ...fam('mov', movs, [5, 10, 20, 30], 'movimento com PR|movimentos com PR'), ...fam('rec', recs, [1, 3, 10, 25], 'recorde|recordes'),
    ['first_score', sc, 1, 'score|scores'], ...fam('score', sc, [10, 25, 50, 100, 200], 'score de treino|scores de treino'), ...fam('feel', feels, [10, 50], 'vez contando como se sentiu|vezes contando como se sentiu'), ...fam('comp', comps, [5], 'competição|competições')];
  const seen = new Set();
  return goals.filter(([k, cur, need]) => !has.has(k) && cur < need && (all || (!seen.has(k.replace(/\d+$/, '')) && seen.add(k.replace(/\d+$/, '')))))
    .map(([k, cur, need, u]) => ({ k, cur, need, u, pct: cur / need })).sort((a, b) => b.pct - a.pct).slice(0, all ? 99 : 3);
}
function achNextHTML(mid) {
  const xs = achNext(mid); if (!xs.length) return '';
  return `<div class="ach-next"><div class="ach-next-h">🎯 Você está perto de…</div>${xs.map(x => { const s = skillOf(x.k);
    return `<div class="ach-next-i"><span class="ach-next-emo">${s.emoji}</span><div class="ach-next-b"><div class="row"><b>${esc(s.name)}</b><span class="spacer"></span><span class="small">${x.cur}/${x.need}</span></div>
      <div class="ach-next-bar"><i style="width:${Math.max(4, x.pct * 100)}%"></i></div><div class="small muted">Falta${x.need - x.cur > 1 ? 'm' : ''} ${x.need - x.cur} ${esc(x.u.split('|')[x.need - x.cur > 1 ? 1 : 0])}</div></div></div>`; }).join('')}</div>`;
}
/** Depois de salvar um PR: se liberou conquista nova, comemora. */
function achCheckNew(mid, before) {
  const xs = achOf(mid).filter(a => !before.has(a.skill)); if (!xs.length) return false;
  const s = skillOf(xs[0].skill); if (mid === S.me.id) achSeen(xs.map(a => a.skill));
  if (mid === S.me.id) celebrate(s.emoji, 'Conquista desbloqueada! 🎉', `Seu PR liberou <b>${esc(s.name)}</b>${xs.length > 1 ? ` e mais ${xs.length - 1}` : ''}!<br>Confira em Evolução › Conquistas.`);
  else toast(`${s.emoji} ${fName(memById(mid)?.name)} desbloqueou ${s.name}!`);
  return true;
}
function achAlertCard() {
  const xs = achNew(); if (!xs.length) return '';
  const who = [...new Set(xs.map(a => fName(memById(a.member_id)?.name)))];
  return `<button class="alert ach" data-act="ach-alerts"><span class="cake">🏅</span><span><b>${xs.length === 1 ? `${esc(who[0])} desbloqueou ${esc(skillOf(xs[0].skill).name)}!` : who.length === 1 ? `${esc(who[0])} tem ${xs.length} conquistas novas!` : `${who.length} alunos com conquistas novas`}</b><br><span class="small">Toque para mandar parabéns no WhatsApp</span></span><span class="spacer"></span>›</button>`;
}
/** Conquistas novas agrupadas por aluno; na escada (Thruster 30, 40 kg…) mostra só o degrau mais alto. */
function achNewByMember() {
  const by = new Map();
  achNew().forEach(a => { if (!by.has(a.member_id)) by.set(a.member_id, []); by.get(a.member_id).push(a); });
  return [...by].map(([mid, all]) => { const keys = new Set(all.map(a => a.skill));
    return { mid, all, show: all.filter(a => !all.some(b => b !== a && (BELOW[b.skill] || []).includes(a.skill) && keys.has(a.skill))) }; });
}
const achMsgMany = (m, xs) => xs.length === 1 ? achMsg(m, xs[0])
  : `Parabéns, ${fName(m.name)}! 🎉 Que fase! Novas conquistas no ${GYM}:\n${xs.slice(0, 6).map(a => `${skillOf(a.skill).emoji} ${skillOf(a.skill).name}`).join('\n')}${xs.length > 6 ? `\n…e mais ${xs.length - 6}!` : ''}\nQue orgulho ver sua evolução. Bora pra próxima! 💪`;
function sheetAchAlerts() {
  const gs = achNewByMember();
  if (!gs.length) { closeSheet(); return; }
  const allIds = gs.flatMap(g => g.all.map(a => a.id)).join(',');
  openSheet(`${sheetHead('🏅 Conquistas novas', 'Mande um parabéns: aluno que é lembrado volta mais.')}
    ${gs.length > 1 ? `<button class="btn wide ghost" style="margin-bottom:12px" data-act="ach-ack-all" data-ids="${esc(allIds)}">✓ Já falei com todos (${gs.length})</button>` : ''}
    <div class="list">${gs.map(g => { const m = memById(g.mid), ids = g.all.map(a => a.id).join(','), wa = m && waLink(m, achMsgMany(m, g.show));
      return `<div class="card ach-new-card"><div class="card-t">${esc(shortName(nameKey(m?.name || '')))} <span class="small muted">· ${plural(g.show.length, 'conquista nova', 'conquistas novas')}</span></div>
        <div class="ach-new-list">${g.show.map(a => `<span class="chip">${skillOf(a.skill).emoji} ${esc(skillOf(a.skill).name)}<button class="chip-x" data-act="ach-reject" data-id="${esc(a.id)}" aria-label="Recusar">✕</button></span>`).join('')}</div>
        <div class="row" style="gap:8px;margin-top:10px">${wa ? `<a class="btn sm wa" href="${esc(wa)}" target="_blank" rel="noopener" data-act="ach-ack" data-ids="${esc(ids)}">Parabenizar no WhatsApp</a>` : `<button class="btn sm ghost" data-act="ficha" data-id="${esc(g.mid)}">+ Telefone</button>`}
        <button class="btn sm ghost" data-act="ach-ack" data-ids="${esc(ids)}">✓ Já falei</button></div></div>`; }).join('')}</div>`);
}

/** Grava a contagem de conquistas (as automáticas são calculadas no app) para o ranking que todos veem. */
async function achSync() {
  if (!S.me || !S.members.length) return;
  const xs = S.me.is_admin ? S.members.filter(m => m.active) : [S.me], p = {};
  xs.forEach(m => { const n = achOf(m.id).length; if (n !== (m.ach_count || 0)) { p[m.id] = n; m.ach_count = n; } });
  if (!Object.keys(p).length) return;
  try { await DB.rpc('set_ach_counts', { p }); await achRankLoad(); if (S.tab === 'evo' && S.evoMode === 'skills' && S.achTab === 'rk') render(); } catch { /* tenta na próxima */ }
}
/** O banco manda só o top 10 de cada grupo + a linha de quem está olhando. */
async function achRankLoad() {
  const r = {}; for (const k of ['', 'M', 'F']) { try { r[k] = (await DB.rpc('ach_ranking', k ? { p_sex: k } : {})) || []; } catch { r[k] = []; } }
  S.achRank = r;
}
const SEX_SEG = [['', 'Geral'], ['M', '♂ Masculino'], ['F', '♀ Feminino']];
/** Ranking oficial de participação: check-in, score, desafio completo e PR no dia de PR do coach (1 ponto cada). */
const PT_PER = [['mes', 'Este mês'], ['ano', 'No ano'], ['tudo', 'Geral']];
const ptSet = () => S.app_settings?.[0] || {};
const ptFrom = per => { const t = todayStr(); return per === 'periodo' ? ptSet().pt_from || null : per === 'mes' ? t.slice(0, 8) + '01' : per === 'ano' ? t.slice(0, 5) + '01-01' : null; };
const ptTo = per => per === 'periodo' ? ptSet().pt_to || null : null;
async function ptLoad(force) {
  const st = ptSet(), k = `${S.ptPer}|${S.ptSex}|${st.pt_from || ''}|${st.pt_to || ''}`; if (!force && S.ptRank?.[k]) return;
  try { const r = (await DB.rpc('participation_ranking', { p_from: ptFrom(S.ptPer), p_sex: S.ptSex || null, p_to: ptTo(S.ptPer) })) || []; S.ptRank = { ...(S.ptRank || {}), [k]: r }; } catch { S.ptRank = { ...(S.ptRank || {}), [k]: [] }; }
  if (S.tab === 'evo' && S.evoMode === 'skills' && S.achTab === 'part') render();
}
function sheetPtPeriod() {
  const st = ptSet();
  openSheet(`${sheetHead('📅 Ranking por período', 'Desafio de 60 dias, 3 meses... Conta as mesmas regras do ranking oficial, só nesses dias.')}
    <form data-form="ptper">
      <label class="f">Nome do desafio<input name="pt_name" value="${esc(st.pt_name || '')}" placeholder="Ex.: Desafio Verão"></label>
      <div class="two"><label class="f">De<input type="date" name="pt_from" value="${esc(st.pt_from || '')}" required></label><label class="f">Até<input type="date" name="pt_to" value="${esc(st.pt_to || '')}" required></label></div>
      <p class="small muted">Os alunos veem esse ranking numa aba nova, com o nome do desafio e quantos dias faltam.</p>
      <button class="btn wide">Salvar</button>
      ${st.pt_from ? '<button type="button" class="btn ghost wide" style="margin-top:10px" data-act="pt-per-clear">Encerrar e tirar dos alunos</button>' : ''}
    </form>`, {});
}
function partRankView() {
  S.ptPer ||= 'mes'; if (S.ptSex == null) S.ptSex = '';
  const st = ptSet(), hasP = !!(st.pt_from && st.pt_to), admin0 = coach();
  if (S.ptPer === 'periodo' && !hasP && !admin0) S.ptPer = 'mes';
  const k = `${S.ptPer}|${S.ptSex}|${st.pt_from || ''}|${st.pt_to || ''}`, xs = S.ptRank?.[k];
  let h = `<p class="sub">⭐ <b>Ranking oficial do box.</b> Cada participação vale 1 ponto: ✅ check-in e 📝 score do treino (de segunda a sexta) · 🎯 desafio completo · 💪 PR no dia de PR · 🔔 notificações ligadas. 📣 Check-in em dia de evento vale 2 pontos. 🏅 Nível com que fechou o mês nos desafios: 💎 Diamante 4 · 🥇 Ouro 3 · 🥈 Prata 2 · 🥉 Bronze 1.</p>${seg('ptPer', hasP || admin0 ? [...PT_PER, ['periodo', hasP ? '🏁 Desafio' : '📅 Período']] : PT_PER).replace('data-v="periodo"', `data-v="periodo"${hasP ? ' data-hl="1"' : ''}`)}${seg('ptSex', SEX_SEG)}`;
  if (S.ptPer === 'periodo') { const t = todayStr(), left = hasP ? dDiff(t, st.pt_to) : 0, ini = hasP ? dDiff(t, st.pt_from) : 0;
    h += hasP ? `<div class="pt-per"><b>🏁 ${esc(st.pt_name || 'Desafio')}</b><span>${fmtShort(st.pt_from).slice(0, 5)} a ${fmtShort(st.pt_to).slice(0, 5)} · ${ini > 0 ? `começa em ${plural(ini, 'dia')}` : left >= 0 ? (left === 0 ? 'último dia!' : `faltam ${plural(left, 'dia')}`) : 'encerrado'}</span>${admin0 ? '<button class="link" data-act="pt-per-edit">Alterar</button>' : ''}</div>` : '';
    if (!hasP) return h + `<div class="empty">Escolha o período do desafio (ex.: 15/02 a 15/04). Os alunos passam a ver esse ranking como uma aba nova.<br><button class="btn sm" style="margin-top:10px" data-act="pt-per-edit">📅 Definir período</button></div>`; }
  if (!xs) { ptLoad(); return h + '<div class="empty">Carregando…</div>'; }
  if (!xs.length) return h + '<div class="empty">Ninguém pontuou ainda neste período.</div>';
  const me = S.me.id, my = xs.find(r => r.member_id === me), admin = coach();
  if (my) h += `<div class="ach-rk-me"><div class="num">${my.pos}º</div><div><b>Você tem ${plural(my.pts, 'ponto')}</b><div class="small">✅ ${my.ci} · 📣 ${my.ev} · 📝 ${my.sc} · 🎯 ${my.ch} · 💪 ${my.pr} · 🔔 ${my.nt ?? 0} · 🏅 ${my.md ?? 0}</div>${my.nt ? '' : '<button class="link small" data-act="push-on" style="padding:0;margin-top:4px">🔔 Ligue as notificações e ganhe 1 ponto ›</button>'}</div></div>`;
  const row = r => { const you = r.member_id === me;
    return `<div class="ch-rk-row${you ? ' me' : ''}"${admin ? ` data-act="open-member" data-id="${esc(r.member_id)}" style="cursor:pointer"` : ''}><span class="idx">${r.pos <= 3 && r.pts ? MEDAL[r.pos - 1] : r.pos}</span><span class="ch-rk-n">${esc(you ? 'Você' : admin ? r.name : shortName(nameKey(r.name)))}${admin ? `<span class="small muted" style="display:block">✅ ${r.ci} · 📣 ${r.ev} · 📝 ${r.sc} · 🎯 ${r.ch} · 💪 ${r.pr} · 🔔 ${r.nt ?? 0} · 🏅 ${r.md ?? 0}</span>` : ''}</span><b>${r.pts}</b></div>`; };
  const top = xs.filter(r => r.pos <= 10), out = my && !top.includes(my);
  return h + `<div class="group">🏆 Top 10</div><div class="ch-rank">${top.map(row).join('')}${out ? `<div class="rk-gap">···</div>${row(my)}` : ''}</div><p class="small muted center">Aparecem todos do 1º ao 10º lugar${my ? ' e a sua posição' : ''}. Quem empata em pontos divide a mesma posição. Quanto mais você participa, mais pontos. 💪</p>`;
}
function achRankView() {
  if (S.achSex == null) S.achSex = '';
  const me = S.me.id, xs = (S.achRank?.[S.achSex] || []).map(r => ({ ...r, n: Number(r.n) || 0, pos: Number(r.pos) || 0 }));
  const top = xs.slice(0, 10), my = xs.find(r => r.member_id === me), out = my && !top.includes(my);
  let h = seg('achSex', SEX_SEG);
  const prev = my && [...top].reverse().find(r => r.n > my.n), tenth = top[9];
  h += my ? `<div class="ach-rk-me"><div class="num">${my.pos}º</div><div><b>Você tem ${plural(my.n, 'conquista')}</b><div class="small">${out && tenth ? `Faltam ${tenth.n - my.n + 1} para entrar no top 10 🔥` : prev ? `Faltam ${prev.n - my.n + 1} para passar ${esc(shortName(nameKey(prev.name)))} 🔥` : 'Você está no topo! 👑'}</div></div></div>`
    : `<div class="ach-rk-me"><div class="num">–</div><div><b>${achOf(me).length ? 'Sua posição aparece em instantes' : 'Você ainda não tem conquistas'}</b><div class="small">Ganhe conquistas e entre no ranking! 🚀</div></div></div>`;
  if (!top.length) return h + '<div class="empty">Ninguém tem conquistas ainda. Seja o primeiro! 🚀</div>';
  const row = r => { const you = r.member_id === me;
    return `<div class="ch-rk-row${you ? ' me' : ''}"><span class="idx">${r.pos <= 3 ? MEDAL[r.pos - 1] : r.pos}</span><span class="ch-rk-n">${esc(you ? 'Você' : shortName(nameKey(r.name)))}</span><b>${r.n}</b></div>`; };
  return h + `<div class="group">🏆 Top 10</div><div class="ch-rank">${top.map(row).join('')}${out ? `<div class="rk-gap">···</div>${row(my)}` : ''}</div>
    <p class="small muted center">Aparecem só os 10 primeiros e a sua posição. Faça PRs, treinos e desafios para subir!</p>`;
}
function achPanel(mid) {
  const own = mid === S.me.id, mine = achOf(mid), has = new Map(mine.map(a => [a.skill, a]));
  const n = SKILL_LIST.filter(s => has.has(s.key)).length, tot = SKILL_LIST.length;
  const customs = mine.filter(a => !SKILL_LIST.some(s => s.key === a.skill));
  const recent = [...mine].sort((a, b) => b.date.localeCompare(a.date))[0];
  let h = `<div class="ach-head"><div class="ach-big">🏅 ${n + customs.length}</div><div><b>${own ? 'Suas conquistas' : 'Conquistas de ' + esc(fName(memById(mid)?.name))}</b><div class="small">${n} de ${tot} do painel${customs.length ? ` + ${customs.length} extra${customs.length > 1 ? 's' : ''}` : ''}${recent ? ` · última: ${esc(skillOf(recent.skill).name)} (${fmtShort(recent.date).slice(0, 5)})` : ''}</div>
    <div class="year-bar"><i style="width:${Math.round(n / tot * 100)}%"></i></div></div></div>`;
  h += `<p class="sub">${own ? 'Conseguiu algo novo? Toque na conquista e desbloqueie 🔓 · ⚡ = o app deu sozinho' : 'Toque numa conquista para lançar para este aluno. ⚡ = veio sozinha do que já está no app.'}</p>`;
  const medal = s => { const a = has.get(s.key);
    return a ? `<button class="medal on${hi.has(s.key) ? ' new' : ''}" data-act="ach-open" data-id="${esc(a.id)}" data-m="${esc(mid)}"><span class="m-ic">${s.emoji}</span><span class="m-n">${esc(s.name)}</span><span class="m-d">${a.auto ? '⚡' : '✓'} ${fmtShort(a.date)}</span></button>`
      : s.secret ? `<div class="medal secret"><span class="m-ic">❓</span><span class="m-n">???</span><span class="m-d">🤫 secreta</span></div>`
      : isAutoOnly(s) ? `<button class="medal" data-act="ach-auto" data-k="${esc(s.key)}" data-id="${esc(mid)}"><span class="m-ic">${s.emoji}</span><span class="m-n">${esc(s.name)}</span><span class="m-d">⚡ automática</span></button>`
      : `<button class="medal" data-act="ach-new" data-k="${esc(s.key)}" data-id="${esc(mid)}"><span class="m-ic">${s.emoji}</span><span class="m-n">${esc(s.name)}</span><span class="m-d">🔒 bloqueada</span></button>`; };
  const hi = own ? new Set(S.achHi || []) : new Set();
  const unl = [...mine].sort((x, y) => hi.has(y.skill) - hi.has(x.skill) || y.date.localeCompare(x.date));
  if (own) h += achNextHTML(mid);
  if (unl.length) h += `<div class="group">✨ Desbloqueadas (${unl.length})</div><div class="medals">${unl.map(a => medal(skillOf(a.skill))).join('')}</div>`;
  h += `<div class="group">🔓 Para desbloquear</div><div class="ach-cats">`;
  SKILLS.forEach(([cat, xs]) => { const got = xs.filter(([k]) => has.has(k)).length, open = S.achCat === cat;
    h += `<button class="ach-cat${open ? ' on' : ''}" data-act="set" data-k="achCat" data-v="${open ? '' : esc(cat)}"><span>${cat}</span><span class="small">${got}/${xs.length}</span><span class="chev">${open ? '▾' : '›'}</span></button>`;
    if (open) h += `<div class="medals">${xs.map(([key]) => medal(skillOf(key))).join('')}</div>`; });
  h += `</div><div class="medals" style="margin-top:10px"><button class="medal add" data-act="ach-new" data-k="" data-id="${esc(mid)}"><span class="m-ic">➕</span><span class="m-n">Outra conquista</span><span class="m-d">escrever</span></button></div>`;
  return h;
}
/** Para o coach: quem mais conquistou no mês ou no ano (conquistas de habilidade + desafios completos). */
function achRankCalc(yr) {
  const t = todayStr(), y = t.slice(0, 4), m = t.slice(0, 7);
  const inP = d => d && (yr ? d.slice(0, 4) === y : d.slice(0, 7) === m);
  const cs = yr ? S.challenges.filter(c => c.start_date.slice(0, 4) === y || c.end_date.slice(0, 4) === y) : chActive();
  const P = new Map(), get = id => { if (!P.has(id)) P.set(id, { id, skills: 0, ch: 0, dia: 0 }); return P.get(id); };
  S.members.filter(m => m.active || m.id === S.me.id).forEach(m => achOf(m.id).filter(a => inP(a.date)).forEach(() => { get(m.id).skills++; }));
  const cycles = {}; cs.forEach(c => { (cycles[c.start_date] ||= []).push(c); });
  Object.values(cycles).forEach(cc => { const done = {}; cc.forEach(c => { const by = {}; S.challenge_entries.filter(e => e.challenge_id === c.id && e.status === 'ok').forEach(e => { (by[e.member_id] ||= []).push(e); });
    Object.entries(by).forEach(([mid, es]) => { if (chAgg(c, es) >= c.goal) { get(mid).ch++; done[mid] = (done[mid] || 0) + 1; } }); });
    Object.entries(done).forEach(([mid, d]) => { const lv = levelOf(d, cc.length); if (lv && (!get(mid).best || TIERS.indexOf(lv) < TIERS.indexOf(get(mid).best))) get(mid).best = lv; if (lv?.[0] === 'diamond') get(mid).dia++; }); });
  if (yr) S.challenge_results.filter(r => r.start_date.slice(0, 4) === y || r.end_date.slice(0, 4) === y).forEach(r => { const p = get(r.member_id), lv = levelOf(r.done, r.total); p.ch += r.done;
    if (lv && (!p.best || TIERS.indexOf(lv) < TIERS.indexOf(p.best))) p.best = lv; if (lv?.[0] === 'diamond') p.dia++; });
  const xs = [...P.values()].filter(p => (memById(p.id)?.active || p.id === S.me.id) && (!S.achSex || memById(p.id)?.sex === S.achSex)).map(p => ({ ...p, score: p.skills + p.ch })).sort((a, b) => b.score - a.score || b.skills - a.skills || nameCmp(memById(a.id), memById(b.id))).slice(0, 10);
  return xs;
}
function achRanking() {
  if (S.achRk == null) S.achRk = '';
  const yr = S.achRk === 'ano', xs = achRankCalc(yr);
  if (S.achSex == null) S.achSex = '';
  let h = `<div class="group">📊 Quem mais conquistou · top 10</div>${seg('achRk', [['', 'Este mês'], ['ano', 'No ano']])}${seg('achSex', SEX_SEG)}`;
  if (!xs.length) return h + '<div class="empty">Ninguém conquistou nada ainda neste período.</div>';
  const pos = p => xs.findIndex(q => q.score === p.score), lead = xs[0];
  h += `<div class="ach-rk-me"><div class="num">👑</div><div><b>${esc(shortName(nameKey(memById(lead.id).name)))} lidera ${yr ? 'o ano' : 'o mês'}</b><div class="small">${plural(lead.score, 'ponto')} · conquistas + desafios completos</div></div></div>`;
  h += `<div class="ch-rank">${xs.map(p => { const i = pos(p), you = p.id === S.me.id;
    const sub = [p.skills ? `🏅 ${p.skills}` : '', p.ch ? `🎯 ${p.ch}` : '', p.best ? `${p.best[1]}${yr && p.dia > 1 ? ` ${p.dia}×` : ''}` : ''].filter(Boolean).join(' · ');
    return `<button class="ch-rk-row tap${you ? ' me' : ''}" data-act="ach-rk" data-id="${esc(p.id)}"><span class="idx">${i < 3 ? MEDAL[i] : i + 1}</span><span class="ch-rk-n">${esc(you ? 'Você' : shortName(nameKey(memById(p.id).name)))}<small>${sub}</small></span><b>${p.score}</b><span class="muted">›</span></button>`; }).join('')}</div>`;
  return h + `<p class="small muted">🏅 conquistas · 🎯 desafios completos. Toque no nome para ver as conquistas da pessoa. 💡 Premie o top 3: post no Instagram, brinde ou camiseta.</p>`;
}
function achBoxRecent() {
  const xs = [...S.achievements].sort((a, b) => b.date.localeCompare(a.date) || String(b.created_at).localeCompare(String(a.created_at))).slice(0, 8);
  if (!xs.length) return '';
  return `<div class="group">🎉 Últimas conquistas do box</div><div class="list">${xs.map(a => { const s = skillOf(a.skill), m = memById(a.member_id);
    return `<button class="card" data-act="ach-open" data-id="${esc(a.id)}"><span class="ach-ic">${s.emoji}</span><div class="card-main"><div class="card-t">${esc(m?.name || '')}</div><div class="card-s">${esc(s.name)} · ${fmtShort(a.date)}</div></div><div class="card-v">${a.coach_ack_at ? pill('up', '✓ parabenizado') : pill('gold', 'mandar parabéns')}</div></button>`; }).join('')}</div>`;
}
function sheetAchNew(key, mid) {
  const s = key ? skillOf(key) : null, m = memById(mid);
  openSheet(`${sheetHead(s ? `${s.emoji} ${esc(s.name)}` : '⭐ Outra conquista', mid === S.me.id ? 'Conseguiu pela primeira vez? Registre o dia!' : esc(m?.name || ''))}
    <form data-form="ach" novalidate>
      ${s ? '' : '<label class="f">Qual conquista?<input name="custom" placeholder="Ex.: Primeiro Snatch de 40 kg" autocomplete="off" required></label>'}
      <label class="f">Quando?<input type="date" name="date" value="${todayStr()}" max="${todayStr()}" required></label>
      <label class="f">Quer contar como foi? (opcional)<textarea name="notes" placeholder="Ex.: saiu no WOD de hoje, 3 seguidos!"></textarea></label>
      <button class="btn wide">🔓 Desbloquear conquista</button>
    </form>`, { achKey: key, member: mid });
}
function sheetAch(a) {
  const s = skillOf(a.skill), m = memById(a.member_id), own = a.member_id === S.me.id, admin = coach();
  const wa = admin && !own && m && waLink(m, achMsg(m, a));
  if (a.auto) { openSheet(`<div class="ach-show"><div class="ach-emo">${s.emoji}</div>${sheetHead(esc(s.name), `${own ? 'Desbloqueada' : esc(m?.name || '') + ' desbloqueou'} em ${fmtDate(a.date)}`)}<p class="small">⚡ Veio sozinha ${esc(own ? a.auto : a.auto.replace('seu ', '').replace('sua ', ''))}. Quem já tem PR do movimento já sabe fazer!</p></div>`); return; }
  openSheet(`<div class="ach-show"><div class="ach-emo">${s.emoji}</div>${sheetHead(esc(s.name), `${own ? 'Desbloqueada' : esc(m?.name || '') + ' desbloqueou'} em ${fmtDate(a.date)}`)}</div>
    ${a.notes ? `<div class="kcard">“${esc(a.notes)}”</div>` : ''}
    ${admin && !own ? `<div class="row" style="gap:8px;margin:12px 0">${wa ? `<a class="btn sm wa" href="${esc(wa)}" target="_blank" rel="noopener" data-act="ach-ack" data-id="${esc(a.id)}">${a.coach_ack_at ? 'Mandar de novo' : 'Parabenizar no WhatsApp'}</a>` : ''}${a.coach_ack_at ? pill('up', '✓ Você já parabenizou') : `<button class="btn sm ghost" data-act="ach-ack" data-id="${esc(a.id)}">✓ Já falei</button>`}<button class="btn sm ghost" data-act="ficha" data-id="${esc(a.member_id)}">👤 Ver ficha</button></div>` : ''}
    ${own || admin ? `<button type="button" class="btn danger wide" style="margin-top:14px" data-act="ach-del" data-id="${esc(a.id)}">Desfazer conquista</button>` : ''}`, { ach: a });
}
/** Tela de festa quando desbloqueia. */
function celebrate(emoji, title, sub, btn, onBtn) {
  document.querySelector('.celebrate')?.remove();
  const d = document.createElement('div'); d.className = 'celebrate';
  const conf = Array.from({ length: 18 }, (_, i) => `<i style="left:${(i * 37) % 100}%;animation-delay:${(i % 6) * 0.12}s">${['🎉', '✨', '🎊', '⭐'][i % 4]}</i>`).join('');
  d.innerHTML = `${conf}<div class="cel-box"><div class="cel-emo">${emoji}</div><div class="cel-t">${esc(title)}</div><div class="cel-s">${sub}</div><button class="btn wide">${btn ? esc(btn) : 'Bora! 💪'}</button>${btn ? '<button class="btn ghost wide cel-x" style="margin-top:8px">Fechar</button>' : ''}</div>`;
  d.addEventListener('click', e => { d.remove(); if (onBtn && e.target.closest('.btn') && !e.target.closest('.cel-x')) onBtn(); });
  document.body.appendChild(d);
  setTimeout(() => d.remove(), 7000);
}

/* ---- Desafios do mês: ~10 desafios simples. Completa o desafio quem bate a meta (só conta o que o coach validou).
   O nível do mês (Diamante / Ouro / Prata / Bronze) vem de QUANTOS desafios a pessoa completou. ---- */
const TIERS = [['diamond', '💎', 'Diamante', 0.9], ['gold', '🥇', 'Ouro', 0.7], ['silver', '🥈', 'Prata', 0.5], ['bronze', '🥉', 'Bronze', 0.3]];
const CH_UNITS = { reps: 'reps', metros: 'm', cal: 'cal', min: 'min', vez: 'vez' };
/** Banco de desafios simples para sortear 10 por mês (sem repetir os do mês anterior). */
/** Banco de desafios para sortear 10 por mês (sem repetir os do mês anterior).
   Só coisas que dá para fazer no box com o coach vendo, sem remo e sem bike. */
const CH_POOL = [
  ['Burpees', '🔥', 'reps', 60], ['Flexões', '💪', 'reps', 50], ['Agachamentos', '🦵', 'reps', 200], ['Abdominais', '🍫', 'reps', 150], ['Prancha', '🧱', 'min', 3],
  ['Pular corda', '➰', 'reps', 300], ['Afundos', '🚶', 'reps', 100], ['Wall balls', '🏐', 'reps', 150], ['Kettlebell swings', '🔔', 'reps', 150], ['Box jumps', '📦', 'reps', 100],
  ['Double unders', '🌀', 'reps', 150], ['Pull-ups', '🙌', 'reps', 40], ['Thrusters', '🏋️', 'reps', 100], ['Sit-ups', '🔄', 'reps', 200], ['Mountain climbers', '⛰️', 'reps', 200],
  ['Jumping jacks', '⭐', 'reps', 300], ['Toes to bar', '🦶', 'reps', 40], ['Dips', '⭕', 'reps', 50], ['Hollow hold', '🍌', 'min', 2], ['Farmer walk', '🧳', 'metros', 400],
  ['Air squats', '🪑', 'reps', 200], ['Push press', '⬆️', 'reps', 100], ['Lunges com peso', '🎒', 'reps', 80], ['Burpee over the bar', '🚧', 'reps', 50], ['Wall walks', '🧗', 'reps', 20],
  ['Goblet squats', '🏺', 'reps', 100], ['V-ups', '✌️', 'reps', 100], ['Ring rows', '💍', 'reps', 100], ['Devil press', '😈', 'reps', 40], ['Step-ups', '🪜', 'reps', 150]];
/** Desafios de dia fixo (o 5º item é o dia da semana: 1 = segunda ... 5 = sexta). Entram 2 por mês no sorteio. */
/** Relâmpago: feito uma vez, rapidinho (1–2 min), com o coach vendo. Ligado a uma conquista: o coach confirma e o aluno ganha a conquista. */
const CH_POOL_QUICK = [['200 m em menos de 1 min', '⚡', 'r200_60'], ['400 m em menos de 2 min', '💨', 'r400_120'], ['10 pull-ups seguidos', '🔟', 'pullup10'], ['50 double unders seguidos', '🌀', 'du50'],
  ['20 flexões seguidas', '💪', 'pushup20'], ['10 toes to bar seguidos', '🦿', 't2b10'], ['Parada de mão 30 s', '🤸', 'hs_hold'], ['Subir na corda', '🪢', 'rope'], ['Remo 500 m em menos de 2 min', '🚣', 'rw500_120'], ['Wall walk', '🧗‍♀️', 'wall_walk']];
const CH_POOL_DAY = [['Corrida 2 km na segunda', '🏃', 'metros', 2000, 1], ['Prancha 3 min na terça', '🧱', 'min', 3, 2], ['Wall walks 10 na quarta', '🧗', 'reps', 10, 3],
  ['Burpees 50 na quinta', '🔥', 'reps', 50, 4], ['Wall balls 100 na sexta', '🏐', 'reps', 100, 5], ['Double unders 50 seguidos na sexta', '🌀', 'reps', 50, 5], ['Flexões 30 na segunda', '💪', 'reps', 30, 1], ['Pull-ups 20 na quarta', '🙌', 'reps', 20, 3]];
const nf = v => Number(v || 0).toLocaleString('pt-BR');
/** Peso padrão dos desafios com carga (♂, ♀ em kg). */
const CH_LOADS = [['wall ball', 9, 6], ['kettlebell', 24, 16], ['swing', 24, 16], ['goblet', 24, 16], ['thruster', 30, 20], ['push press', 30, 20], ['devil press', 15, 10], ['farmer', 24, 16], ['lunges com peso', 10, 6]];
const chDefLoad = t => { const k = normTxt(t), x = CH_LOADS.find(([w]) => k.includes(w)); return x ? { load_m: x[1], load_f: x[2] } : { load_m: null, load_f: null }; };
const kgTxt = v => `${nf(v)} kg`;
/** "9 kg ♂ / 6 kg ♀" para o coach; para o aluno, só o peso dele. */
function chLoadTxt(c, mid) {
  const m = c.load_m != null && c.load_m !== '' ? Number(c.load_m) : null, f = c.load_f != null && c.load_f !== '' ? Number(c.load_f) : null;
  if (m == null && f == null) return '';
  const sex = mid ? memById(mid)?.sex : null;
  if (sex === 'M' && m != null) return kgTxt(m); if (sex === 'F' && f != null) return kgTxt(f);
  if (m != null && f != null) return m === f ? kgTxt(m) : `${kgTxt(m)} ♂ / ${kgTxt(f)} ♀`;
  return kgTxt(m ?? f);
}
const chU = c => CH_UNITS[c.unit] || c.unit;
const chActive = () => { const t = todayStr(); return S.challenges.filter(c => c.start_date <= t && c.end_date >= t).sort((a, b) => a.title.localeCompare(b.title, 'pt-BR')); };
/** Desafio é feito num dia só: vale o melhor DIA (soma dos lançamentos daquele dia), nunca a soma de dias diferentes. */
const chAgg = (c, xs) => { const by = {}; xs.forEach(e => { by[e.date] = (by[e.date] || 0) + Number(e.amount); }); return Math.max(0, ...Object.values(by)); };
const chMine = (c, mid) => { const es = S.challenge_entries.filter(e => e.challenge_id === c.id && e.member_id === mid); return { es, ok: chAgg(c, es.filter(e => e.status === 'ok')), pend: chAgg(c, es.filter(e => e.status === 'pending')) }; };
const WD_PL = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const chDay = c => c.weekday != null ? `📅 só ${WD_PL[c.weekday]}` : '';
const chGoalTxt = c => c.unit === 'vez' ? `⚡ relâmpago: fazer 1 vez${c.weekday != null ? `, numa ${WD_PL[c.weekday]}${c.weekday % 6 ? '-feira' : ''}` : ' no mês'}, com o coach vendo` : c.weekday != null ? `${nf(c.goal)} ${chU(c)} de uma vez, numa ${WD_PL[c.weekday]}${c.weekday % 6 ? '-feira' : ''}` : `${nf(c.goal)} ${chU(c)} de uma vez, num dia só (qualquer dia do mês)`;
const chBoard = c => (S.chBoard || []).filter(r => r.challenge_id === c.id).map(r => ({ ...r, ok: Number(r.ok) || 0, pending: Number(r.pending) || 0 }));
const chPend = () => coach() ? S.challenge_entries.filter(e => e.status === 'pending') : [];
/** Quantos desafios precisa completar para cada nível (com 10 desafios: 9, 7, 5 e 3). */
const need = (k, n) => Math.max(1, Math.ceil(n * TIERS.find(t => t[0] === k)[3]));
const levelOf = (done, n) => TIERS.find(t => done > 0 && done >= need(t[0], n)) || null;
const tierBadge = t => t ? `<span class="tier ${t[0]}">${t[1]} ${t[2]}</span>` : '<span class="tier none">Sem nível ainda</span>';
const scaleTxt = n => TIERS.map(t => `${t[1]} ${need(t[0], n)}+`).join(' · ');
/** Placar do mês: para cada pessoa, quantos desafios completou e qual o nível. */
function monthBoard() {
  if (S._mb && S._mb.src === S.chBoard && S._mb.day === todayStr()) return S._mb;
  const cs = chActive(), n = cs.length, by = new Map();
  cs.forEach(c => chBoard(c).forEach(r => { const p = by.get(r.member_id) || { member_id: r.member_id, name: r.name, done: 0, almost: 0 }; if (r.ok >= c.goal) p.done++; else if (r.ok + r.pending >= c.goal) p.almost++; by.set(r.member_id, p); }));
  by.forEach(p => { p.t = levelOf(p.done, n); });
  const byName = new Map([...by.values()].map(p => [p.name, p.t]));
  return (S._mb = { src: S.chBoard, day: todayStr(), n, by, byName });
}
const myDone = mid => cs => cs.filter(c => chMine(c, mid).ok >= c.goal).length;
function tierMaps() { const b = monthBoard(); return { byId: new Map([...b.by].map(([k, p]) => [k, p.t]).filter(x => x[1])), byName: b.byName }; }
const tm = (mid, name) => { const b = monthBoard(), t = mid ? b.by.get(mid)?.t : b.byName.get(name); return t ? ` <span class="tm" title="${t[2]} nos desafios do mês">${t[1]}</span>` : ''; };
const iAmDiamond = () => !!S.me && monthBoard().by.get(S.me.id)?.t?.[0] === 'diamond';
const canSeeWod = date => wodReleased(date) || iAmDiamond();
/** Lista do check-in: Diamante, Ouro e Prata primeiro e com fundo colorido; o resto continua simples. */
/** Coach: quem fez check-in na aula, com botão "Não veio" (depois que a aula começou) e a lista de quem foi tirado. */
function ciAdminList(date, time, names) {
  const started = date < todayStr() || (date === todayStr() && time <= nowHM());
  const cs = S.checkins.filter(c => c.date === date && c.time === time).sort((a, b) => nameCmp(memById(a.member_id) || {}, memById(b.member_id) || {}));
  const ns = (S.ciNoShow || []).filter(c => c.date === date && c.time === time);
  const trs = (S.trials || []).filter(x => x.trial_date === date && x.time === time && !x.canceled).sort(nameCmp);
  const add = `${trs.map(x => `<div class="ci-trial-row"><button class="ci-trial" data-act="trial-open" data-id="${esc(x.id)}"><span>🆕 ${esc(x.name)}</span><span class="pill gold">Experimental</span></button><button class="ci-ns" data-act="trial-cancel" data-id="${esc(x.id)}">✕ Cancelar</button></div>`).join('')}<div class="ci-adds"><button class="ci-add" data-act="ci-add" data-d="${esc(date)}" data-time="${esc(time)}">+ Check-in para aluno</button><button class="ci-add" data-act="trial-new" data-d="${esc(date)}" data-time="${esc(time)}">🆕 Aula experimental</button></div>`;
  const alt = c => `<button class="ci-ns alt" data-act="ci-manage" data-id="${esc(c.id)}">⇄ Alterar</button>`;
  if (!started) return `<div class="names ci-adm">${cs.length ? cs.map(c => `<div class="ci-adm-row"><span>${esc(memById(c.member_id)?.name || '—')}</span>${alt(c)}</div>`).join('') : trs.length ? '' : '<span class="small">Ninguém fez check-in.</span>'}${add}</div>`;
  return `<div class="names ci-adm">${cs.length ? cs.map(c => `<div class="ci-adm-row"><span>${esc(memById(c.member_id)?.name || '—')}</span>${alt(c)}<button class="ci-ns" data-act="ci-noshow" data-id="${esc(c.id)}">🚫 Não veio</button></div>`).join('') : '<span class="small">Ninguém fez check-in.</span>'}
    ${ns.length ? `<div class="small muted" style="margin-top:8px">Marcados como não veio:</div>${ns.map(c => `<div class="ci-adm-row off"><span>${esc(memById(c.member_id)?.name || '—')}</span><button class="ci-ns undo" data-act="ci-noshow-undo" data-id="${esc(c.id)}">Desfazer</button></div>`).join('')}` : ''}${add}</div>`;
}
/** Coach muda o aluno de horário ou desmarca o check-in dele. */
function sheetCiManage(c) {
  const m = memById(c.member_id), others = slotsFor(c.date).map(s => s.time).filter(h => h !== c.time);
  const taken = new Set(S.checkins.filter(x => x.member_id === c.member_id && x.date === c.date).map(x => x.time));
  openSheet(`${sheetHead(esc(m?.name || 'Aluno'), `Check-in na aula das ${esc(c.time)} · ${fmtShort(c.date).slice(0, 5)}`)}
    ${others.length ? `<div class="group">⇄ Mudar para outro horário</div><div class="chips">${others.map(h => `<button class="chip" data-act="ci-move" data-id="${esc(c.id)}" data-time="${esc(h)}"${taken.has(h) ? ' disabled' : ''}>${esc(h)}</button>`).join('')}</div>
      <p class="small muted">A presença continua contando normalmente, só muda a aula.</p>` : ''}
    <button class="btn danger wide" style="margin-top:16px" data-act="ci-unmark" data-id="${esc(c.id)}">✕ Desmarcar check-in</button>
    <p class="small muted" style="margin-top:6px">Tira ${esc(fName(m?.name || ''))} da lista dessa aula e libera a vaga.</p>`, {});
}
/** Coach faz o check-in por um aluno que esqueceu. */
function sheetCiAdd(date, time) {
  const has = new Set(S.checkins.filter(c => c.date === date).map(c => c.member_id));
  const xs = S.members.filter(m => m.active && !has.has(m.id)).sort(nameCmp);
  openSheet(`${sheetHead('+ Check-in para aluno', `Aula das ${esc(time)} · ${fmtShort(date).slice(0, 5)}`)}
    <p class="small muted" style="margin-top:-4px">Para quem veio e esqueceu de fazer o check-in. Conta presença normalmente e libera o score do treino.</p>
    <label class="f">Aluno<input class="ath-find" placeholder="🔎 Digite o nome" autocomplete="off" data-input="cifind"></label>
    <div class="list ci-pick">${xs.map(m => `<button class="card ci-pick-i" data-act="ci-add-go" data-id="${esc(m.id)}" data-n="${esc(normTxt(m.name))}"><div class="card-main"><div class="card-t">${esc(m.name)}</div></div><span class="small tap">Fazer check-in ›</span></button>`).join('')}</div>`, { date, time });
}
function ciNames(names, admin) {
  const top = { diamond: 0, gold: 1, silver: 2 }, tOf = n => monthBoard().byName.get(n), r = n => top[tOf(n)?.[0]] ?? 3;
  return [...names].map((n, i) => ({ n, i })).sort((a, b) => r(a.n) - r(b.n) || a.i - b.i).map(({ n }) => {
    const t = tOf(n), you = !admin && n === S.me.name, label = esc(n) + (t ? ' ' + t[1] : '') + (you ? ' (você)' : '');
    return t && t[0] in top ? `<span class="ci-hl ${t[0]}">${label}</span>` : you ? `<b>${label}</b>` : label;
  }).join(' · ');
}
const PERKS = n => `<details class="moves perks"><summary><span>🎁 Níveis e vantagens</span><small>quanto mais desafios completar, maior o nível</small></summary><div class="perk-list">
  <div>💎 <b>Diamante · ${need('diamond', n)} ou mais desafios:</b> vê o treino assim que o coach posta, sem esperar as 23h da véspera. Nome em destaque no check-in.</div>
  <div>🥇 <b>Ouro · ${need('gold', n)} ou mais:</b> nome em destaque no check-in e medalha 🥇 no nome.</div>
  <div>🥈 <b>Prata · ${need('silver', n)} ou mais:</b> nome em destaque no check-in e medalha 🥈 no nome.</div>
  <div>🥉 <b>Bronze · ${need('bronze', n)} ou mais:</b> medalha 🥉 no nome.</div>
  <div class="small">Completa o desafio quem bate a meta no mês. Tudo é feito no box, com o coach vendo, e só conta o que ele confirmou. Os desafios mudam todo mês.</div></div></details>`;
const chMini = (c, ok, pend) => { const done = ok >= c.goal, p = Math.min(100, ok / c.goal * 100), pp = Math.min(100 - p, pend / c.goal * 100);
  return `<button class="ch-mini${done ? ' done' : ''}" data-act="ch-open" data-id="${esc(c.id)}"><span class="ch-mi">${esc(c.emoji || '🎯')}</span><span class="ch-mt">${esc(c.title)}</span>
    <span class="ch-mv">${done ? '✓ completo' : c.unit === 'vez' ? (pend ? '⏳ esperando o coach' : '⚡ relâmpago') : `${nf(ok)}/${nf(c.goal)} ${chU(c)}`}${c.weekday != null && !done ? ` · ${WD_PL[c.weekday].slice(0, 3)}` : ''}</span><span class="ch-mb"><i style="width:${p}%"></i><i class="pend" style="width:${pp}%"></i></span></button>`; };
/* ---- notícias do box ---- */
/** Com data: aparece até o dia do evento. Sem data: fica 30 dias. */
const newsLive = () => { const t = todayStr(), lim = addDays(-30);
  return S.news.filter(n => n.event_date ? n.event_date >= t : String(n.created_at).slice(0, 10) >= lim)
    .sort((a, b) => (a.event_date ? 0 : 1) - (b.event_date ? 0 : 1) || String(a.event_date || '').localeCompare(String(b.event_date || '')) || String(b.created_at).localeCompare(String(a.created_at))); };
const newsWhen = d => { if (!d) return ''; const t = todayStr(); return d === t ? 'hoje' : d === addDays(1) ? 'amanhã' : `${WEEKDAYS[weekdayOf(d)].slice(0, 3).toLowerCase()} ${fmtShort(d).slice(0, 5)}`; };
const newsRow = n => `<button class="news-row" data-act="news-open" data-id="${esc(n.id)}"><span class="news-emo">${esc(n.emoji || '📣')}</span><span class="news-t">${esc(n.title)}</span>${n.event_date ? `<span class="news-d${n.event_date <= addDays(1) ? ' soon' : ''}">${newsWhen(n.event_date)}</span>` : ''}<span class="muted">›</span></button>`;
function newsCard() {
  const xs = newsLive(), admin = coach();
  if (!xs.length) return admin ? `<button class="news-empty" data-act="news-edit">📣 Nenhuma notícia para os alunos · <b>+ criar</b></button>` : '';
  return `<div class="news-card"><div class="news-h"><b>📣 Notícias do box</b>${xs.some(n => n.event_date && n.event_date <= addDays(1)) ? '<span class="news-live" title="Tem evento chegando"></span>' : ''}<span class="spacer"></span>${admin ? '<button class="btn sm ghost" data-act="news-edit">+ Nova</button>' : ''}</div>
    ${xs.slice(0, 3).map(newsRow).join('')}${xs.length > 3 ? `<button class="news-more" data-act="news-all">Ver todas (${xs.length}) ›</button>` : ''}</div>`;
}
function sheetNewsAll() {
  const xs = newsLive();
  openSheet(`${sheetHead('📣 Notícias do box', plural(xs.length, 'aviso'))}<div class="news-card flat">${xs.map(newsRow).join('')}</div>${coach() ? '<button class="btn wide" style="margin-top:12px" data-act="news-edit">+ Nova notícia</button>' : ''}`);
}
function sheetNews(n) {
  openSheet(`<div class="center" style="font-size:44px">${esc(n.emoji || '📣')}</div>${sheetHead(esc(n.title), n.event_date ? `📅 ${WEEKDAYS[weekdayOf(n.event_date)]}, ${fmtShort(n.event_date).slice(0, 5)}${newsWhen(n.event_date).length < 8 ? ` · ${newsWhen(n.event_date)}` : ''}` : '')}
    ${n.body ? `<p class="news-body">${esc(n.body).replace(/\n/g, '<br>')}</p>` : ''}
    ${coach() ? `<div class="two" style="margin-top:14px"><button class="btn ghost" data-act="news-edit" data-id="${esc(n.id)}">✏️ Editar</button><button class="btn danger" data-act="news-del" data-id="${esc(n.id)}">🗑 Apagar</button></div>` : ''}`, { news: n });
}
function sheetNewsEdit(n) {
  openSheet(`${sheetHead(n ? 'Editar notícia' : '📣 Nova notícia', 'Aparece para todos embaixo dos desafios. Com data, some sozinha depois do dia; sem data, fica 30 dias.')}
    <form data-form="news" novalidate>
      <div class="two" style="grid-template-columns:72px 1fr"><label class="f">Emoji<input name="emoji" value="${esc(n?.emoji || '📣')}" maxlength="4"></label>
      <label class="f">Título<input name="title" value="${esc(n?.title || '')}" maxlength="120" placeholder="Ex.: Dia da Murph" required></label></div>
      <label class="f">Data do evento <small class="muted">(opcional)</small><input type="date" name="event_date" value="${esc(n?.event_date || '')}"><small class="muted">📣 Com data, vira evento: quem fizer check-in nesse dia ganha 2 pontos no ranking oficial.</small></label>
      <label class="f">Detalhes <small class="muted">(opcional)</small><textarea name="body" rows="4" maxlength="1000" placeholder="Horário, o que levar, como se inscrever…">${esc(n?.body || '')}</textarea></label>
      <button class="btn wide">${n ? 'Salvar' : 'Publicar notícia'}</button>
    </form>`, { newsEdit: n || null });
}
/** Próximo ciclo de desafios já cadastrado (começa depois de hoje). */
const chNext = () => { const t = todayStr(), st = S.challenges.filter(c => c.start_date > t).reduce((m, c) => !m || c.start_date < m ? c.start_date : m, ''); return st ? S.challenges.filter(c => c.start_date === st).sort((a, b) => a.title.localeCompare(b.title, 'pt-BR')) : []; };
const chStartTxt = st => { const d = daysTo(st); return `começa ${d === 1 ? 'amanhã' : `${WEEKDAYS[weekdayOf(st)].toLowerCase()} (${fmtShort(st).slice(0, 5)})`}`; };
/** Desafios lançados antes de começar: dá para ver, mas só dá para fazer a partir do dia em que começam. */
function chPreviewCard() {
  const cs = chNext(), st = cs[0].start_date, mes = MESES_LONGOS[+st.slice(5, 7) - 1];
  return `<div class="ch-card"><div class="row"><div><b class="ch-t">🎯 Desafios de ${mes}</b><div class="small">${chStartTxt(st)} · ${plural(cs.length, 'desafio')}</div></div></div>
    <div class="ch-grid">${cs.map(c => `<button class="ch-mini" data-act="ch-open" data-id="${esc(c.id)}"><span class="ch-mi">${esc(c.emoji || '🎯')}</span><span class="ch-mt">${esc(c.title)}</span><span class="ch-mv">${c.unit === 'vez' ? '⚡ relâmpago' : `${nf(c.goal)} ${chU(c)}`}${c.weekday != null ? ` · ${WD_PL[c.weekday].slice(0, 3)}` : ''}</span></button>`).join('')}</div>
    <div class="small ch-foot">👀 Já dá para ver. Para fazer e lançar, é a partir de ${fmtShort(st).slice(0, 5)}.</div>
    ${coach() ? '<div class="row" style="gap:8px;margin-top:10px"><button class="btn sm ghost" data-act="ch-list">⚙️ Gerenciar</button></div>' : ''}</div>`;
}
function challengeCard() {
  const cs = chActive(), admin = coach();
  if (!cs.length && chNext().length) return chPreviewCard();
  if (!cs.length) return admin ? `<button class="ch-empty" data-act="ch-gen">🎯 Nenhum desafio rolando agora · <b>gerar os 10 desafios do mês ›</b></button>` : '';
  const end = cs.reduce((m, c) => c.end_date < m ? c.end_date : m, cs[0].end_date), left = daysTo(end), n = cs.length, b = monthBoard();
  let h = `<div class="ch-card"><div class="row"><div><b class="ch-t">🎯 Desafios do mês</b><div class="small">${left === 0 ? 'último dia!' : `faltam ${plural(left, 'dia')}`}</div></div><span class="spacer"></span><button class="ch-rkbtn" data-act="ch-board">🏅 Ranking ›</button></div>`;
  if (admin) {
    const ps = [...b.by.values()], cnt = k => ps.filter(p => p.t?.[0] === k).length;
    h += `<button class="ch-lv" data-act="ch-board"><div class="card-main"><div class="card-t">${plural(ps.length, 'aluno')} participando</div><div class="card-s">${TIERS.map(t => `${t[1]} ${cnt(t[0])}`).join(' · ')}</div></div><span class="small tap">ranking ›</span></button>`;
  } else {
    const done = myDone(S.me.id)(cs), t = levelOf(done, n), nx = [...TIERS].reverse().find(x => need(x[0], n) > done);
    h += `<button class="ch-lv" data-act="ch-board"><div class="card-main"><div class="row" style="gap:6px"><span class="card-t">Você completou <b>${done} de ${n}</b></span><span class="spacer"></span>${tierBadge(t)}</div>
      <div class="card-s">${nx ? `Falta${need(nx[0], n) - done > 1 ? 'm' : ''} ${plural(need(nx[0], n) - done, 'desafio')} para ${nx[1]} ${nx[2]}` : 'Você está no topo! 💎'}</div></div></button>`;
  }
  const open = S.chOpen === '1';
  const strip = cs.map(c => { const { ok } = admin ? { ok: 0 } : chMine(c, S.me.id); return `<span class="${!admin && ok >= c.goal ? 'on' : !admin && ok > 0 ? 'half' : ''}">${esc(c.emoji || '🎯')}</span>`; }).join('');
  h += `<button class="ch-toggle" data-act="set" data-k="chOpen" data-v="${open ? '' : '1'}"><span class="ch-strip">${strip}</span><span class="small tap">${open ? 'fechar ▾' : 'ver ›'}</span></button>`;
  if (open) {
    h += `<div class="ch-scale">Níveis: ${scaleTxt(n)} desafios completos</div>`;
    h += `<div class="ch-grid${admin ? ' coach' : ''}">${cs.map(c => { if (admin) { const r = chBoard(c), d = r.filter(x => x.ok >= c.goal).length; return chMini(c, 0, 0).replace(/<span class="ch-mv">.*?<\/span>/, `<span class="ch-mv">${plural(d, 'completou', 'completaram')}${c.weekday != null ? ` · ${WD_PL[c.weekday].slice(0, 3)}` : ''}</span>`); } const { ok, pend } = chMine(c, S.me.id); return chMini(c, ok, pend); }).join('')}</div>`;
    h += admin ? '<div class="row" style="gap:8px;margin-top:10px"><button class="btn sm" data-act="ch-admin">📊 Painel dos desafios</button><button class="btn sm ghost" data-act="ch-list">⚙️ Gerenciar</button></div>' : '<div class="small ch-foot">Faça no box, com o coach vendo, e lance aqui. O coach confirma e conta ✅</div>';
  }
  return h + '</div>';
}
/** Painel dos desafios (coach): ranking, cada desafio e histórico com desfazer. */
const chStatusPill = e => e.status === 'ok' ? pill('up', '✓ Confirmado') : e.status === 'rejected' ? pill('down', '✗ Recusado') : pill('gold', '⏳ Esperando');
function chEntryRow(e, withName) {
  const c = S.challenges.find(x => x.id === e.challenge_id), m = memById(e.member_id);
  const btns = e.status === 'pending' ? `<button class="btn sm conf-ok" data-act="ch-ok" data-id="${esc(e.id)}">✓ Confirmar</button><button class="conf-no" data-act="ch-no" data-id="${esc(e.id)}" aria-label="Recusar">✕</button>`
    : `<button class="btn sm ghost undo" data-act="ch-undo" data-id="${esc(e.id)}">Desfazer</button><button class="conf-no" data-act="ch-del" data-id="${esc(e.id)}" aria-label="Apagar">🗑</button>`;
  return `<div class="conf"><span class="conf-emo">${esc(c?.emoji || '🎯')}</span><div class="card-main"><div class="card-t">${withName ? esc(m?.name || '') : `${nf(e.amount)} ${c ? chU(c) : ''}`}</div>
    <div class="card-s">${withName ? `<b>${nf(e.amount)} ${c ? chU(c) : ''}</b> de ` : ''}${esc((c?.title || '').toLowerCase())} · ${fmtShort(e.date).slice(0, 5)}</div>${withName ? '' : `<div class="conf-st">${chStatusPill(e)}</div>`}</div>${btns}</div>`;
}
/** Acumulado do ano: soma dos desafios completados em cada mês (meses fechados ficam em challenge_results + o mês atual). */
function chYearRanking() {
  const y = todayStr().slice(0, 4), P = new Map(), get = id => { if (!P.has(id)) P.set(id, { id, done: 0, months: 0, best: null, dia: 0 }); return P.get(id); };
  const add = (mid, done, total) => { if (!done) return; const p = get(mid), lv = levelOf(done, total); p.done += done; p.months++;
    if (lv && (!p.best || TIERS.indexOf(lv) < TIERS.indexOf(p.best))) p.best = lv; if (lv?.[0] === 'diamond') p.dia++; };
  const closed = new Set();
  S.challenge_results.filter(r => r.start_date.slice(0, 4) === y).forEach(r => { closed.add(r.start_date); add(r.member_id, r.done, r.total); });
  const cycles = {}; S.challenges.filter(c => c.start_date.slice(0, 4) === y && !closed.has(c.start_date)).forEach(c => { (cycles[c.start_date] ||= []).push(c); });
  Object.values(cycles).forEach(cc => { const by = {}; cc.forEach(c => { const g = {}; S.challenge_entries.filter(e => e.challenge_id === c.id && e.status === 'ok').forEach(e => { (g[e.member_id] ||= []).push(e); });
    Object.entries(g).forEach(([mid, es]) => { if (chAgg(c, es) >= c.goal) by[mid] = (by[mid] || 0) + 1; }); }); Object.entries(by).forEach(([mid, d]) => add(mid, d, cc.length)); });
  const xs = [...P.values()].filter(p => memById(p.id)?.active).sort((a, b) => b.done - a.done || b.dia - a.dia || nameCmp(memById(a.id), memById(b.id)));
  let h = `<p class="small muted">Desafios completados em ${y}, somando todos os meses. Bom para a premiação de fim de ano 🏆</p>`;
  if (!xs.length) return h + '<div class="empty">Ninguém completou desafio este ano ainda.</div>';
  return h + `<div class="list">${xs.map((p, i) => `<button class="card" data-act="ficha" data-id="${esc(p.id)}"><span class="idx">${i < 3 ? MEDAL[i] : i + 1}</span><div class="card-main"><div class="card-t">${esc(memById(p.id).name)}</div>
    <div class="card-s">${plural(p.months, 'mês', 'meses')}${p.best ? ` · melhor: ${p.best[1]} ${p.best[2]}` : ''}${p.dia > 1 ? ` (${p.dia}×)` : ''}</div></div><div class="card-v"><div class="num">${p.done}</div><div class="small">desafios</div></div></button>`).join('')}</div>`;
}
function chAdminView() {
  if (!coach()) { S.view = null; return wodsView(); }
  const cs = chActive(), n = cs.length, b = monthBoard(), mode = S.chMode || '';
  let h = `<div class="row"><h1 class="h1">Desafios</h1><span class="spacer"></span><button class="btn sm ghost" data-act="ch-list">⚙️ Gerenciar</button></div>`;
  if (!cs.length) return h + '<div class="empty">Nenhum desafio rolando agora.<br><button class="btn" style="margin-top:12px" data-act="ch-gen">🎲 Gerar desafios do mês</button></div>';
  const pend = chPend().length;
  h += seg('chMode', [['', '🏅 Ranking'], ['chal', '🎯 Desafios'], ['hist', `📋 Lançados${pend ? ` · ${pend}` : ''}`]]);
  if (mode === 'chal') {
    return h + `<div class="list">${cs.map(c => { const r = chBoard(c), d = r.filter(x => x.ok >= c.goal).length, go = r.filter(x => x.ok < c.goal && x.ok + x.pending > 0).length;
      return `<button class="card" data-act="ch-open" data-id="${esc(c.id)}"><span class="ach-ic">${esc(c.emoji || '🎯')}</span><div class="card-main"><div class="card-t">${esc(c.title)}</div><div class="card-s">${chGoalTxt(c)}</div></div>
        <div class="card-v" style="text-align:right"><div class="num">${d}</div><div class="small">completaram${go ? `<br>${go} no caminho` : ''}</div></div></button>`; }).join('')}</div>`;
  }
  if (mode === 'hist') {
    const es = S.challenge_entries.filter(e => cs.some(c => c.id === e.challenge_id)).sort((x, y) => (y.status === 'pending') - (x.status === 'pending') || String(y.validated_at || y.created_at).localeCompare(String(x.validated_at || x.created_at)));
    if (!es.length) return h + '<div class="empty">Ninguém lançou nada ainda.</div>';
    const grp = st => es.filter(e => e.status === st), rows = l => `<div class="conf-list">${l.slice(0, 60).map(e => chEntryRow(e, true)).join('')}</div>`;
    const pe = grp('pending'), ok = grp('ok'), no = grp('rejected');
    h += pe.length ? `<h3 class="ch-sec">⏳ Esperando você <span>${pe.length}</span></h3>${rows(pe)}` : '<p class="small muted ch-sec-ok">✓ Nada esperando confirmação</p>';
    if (ok.length) h += `<h3 class="ch-sec">✓ Confirmados <span>${ok.length}</span></h3><p class="small muted">Confirmou sem querer? Toque em Desfazer.</p>${rows(ok)}`;
    if (no.length) h += `<details class="ch-more"><summary>✕ Recusados <span>${no.length}</span></summary>${rows(no)}</details>`;
    const end = cs.reduce((m, c) => c.end_date > m ? c.end_date : m, '');
    return h + `<div class="ch-foot"><p class="small muted">🗓️ Os lançamentos ficam salvos só até o fim do desafio${end ? ` (${fmtShort(end).slice(0, 5)})` : ''}. Depois o app apaga sozinho e guarda só o resultado de cada um.</p>
      <button class="btn sm ghost" data-act="ch-clear">🗑 Apagar lançamentos</button></div>`;
  }
  h += `<div class="ch-rk">${seg('chRk', [['', 'Este mês'], ['ano', 'No ano (acumulado)']])}</div>`;
  if (S.chRk === 'ano') return h + chYearRanking();
  const ps = [...b.by.values()].sort((x, y) => y.done - x.done || nameCmp(x, y));
  h += `<p class="small muted">${n} desafios · ${scaleTxt(n)} completos</p>`;
  if (!ps.length) return h + '<div class="empty">Ninguém começou ainda.</div>';
  const tot = mid => cs.reduce((s, c) => s + Math.min(1, chMine(c, mid).ok / c.goal), 0);
  ps.sort((x, y) => y.done - x.done || tot(y.member_id) - tot(x.member_id) || nameCmp(x, y));
  h += `<div class="list">${ps.map((p, i) => { const pe = S.challenge_entries.filter(e => e.member_id === p.member_id && e.status === 'pending').length;
    return `<button class="card" data-act="ch-person" data-id="${esc(p.member_id)}"><span class="idx">${i < 3 ? MEDAL[i] : i + 1}</span><div class="card-main"><div class="card-t">${esc(p.name)}</div>
      <div class="card-s">${p.done}/${n} completos${pe ? ` · ⏳ ${pe} esperando` : ''}</div><div class="ch-pbar">${cs.map(c => `<i class="${chMine(c, p.member_id).ok >= c.goal ? 'on' : chMine(c, p.member_id).ok > 0 ? 'half' : ''}"></i>`).join('')}</div></div>
      <div class="card-v">${tierBadge(p.t)}</div></button>`; }).join('')}</div>`;
  return h;
}
/** Tudo de um aluno nos desafios do mês: progresso e lançamentos (com confirmar / desfazer / apagar). */
function sheetChPerson(mid) {
  const m = memById(mid), cs = chActive(), p = monthBoard().by.get(mid), n = cs.length;
  let h = sheetHead(esc(m?.name || ''), `${p ? p.done : 0} de ${n} desafios completos · ${p?.t ? `${p.t[1]} ${p.t[2]}` : 'sem nível ainda'}`);
  h += `<div class="list">${cs.map(c => { const { es, ok, pend } = chMine(c, mid), done = ok >= c.goal;
    return `<div class="kcard ch-pc${done ? ' done' : ''}"><div class="row"><span class="ach-ic">${esc(c.emoji || '🎯')}</span><b>${esc(c.title)}</b><span class="spacer"></span><span class="small">${done ? '✓ completo' : `${nf(ok)}/${nf(c.goal)} ${chU(c)}`}${pend ? ` · ⏳ ${nf(pend)}` : ''}</span></div>
      ${es.length ? `<div class="conf-list" style="margin-top:8px">${[...es].sort((x, y) => y.date.localeCompare(x.date)).map(e => chEntryRow(e, false).replace('<div class="conf">', '<div class="conf sm">')).join('')}</div>` : ''}</div>`; }).join('')}</div>
    <div class="row" style="gap:8px;margin-top:12px"><button class="btn sm" data-act="ch-entry-for" data-id="${esc(mid)}">+ Lançar para ${esc(fName(m?.name))}</button><button class="btn sm ghost" data-act="ficha" data-id="${esc(mid)}">👤 Ver ficha</button></div>`;
  openSheet(h, { chPerson: mid });
}
function chValidateCard() {
  const n = chPend().length; if (!n) return '';
  return `<button class="alert ch-alert" data-act="ch-validate"><span class="cake">🙋</span><span><b>${n === 1 ? '1 aluno' : n + ' lançamentos'} esperando você confirmar</b><br><span class="small">Desafios do mês · toque para confirmar</span></span><span class="spacer"></span>›</button>`;
}
/** Quadro geral do mês: nomes por nível. */
function sheetChBoard() {
  const b = monthBoard(), n = b.n, admin = coach(), ps = [...b.by.values()];
  if (!admin) {
    const xs = ps.filter(p => p.done > 0).sort((p, q) => q.done - p.done || nameCmp(p, q)), rest = ps.length - xs.length;
    let h = `${sheetHead('🏅 Quem fez mais desafios', `Este mês · ${n} desafios`)}`;
    h += xs.length ? `<div class="ch-rank">${xs.map((p, i) => { const me = p.member_id === S.me.id, pos = xs.findIndex(q => q.done === p.done);
      return `<div class="ch-rk-row${me ? ' me' : ''}"><span class="idx">${pos < 3 ? MEDAL[pos] : pos + 1}</span><span class="ch-rk-n">${esc(me ? 'Você' : shortName(nameKey(p.name)))}</span>${p.t ? `<span class="small">${p.t[1]}</span>` : ''}<b>${p.done}</b></div>`; }).join('')}</div>`
      : '<div class="empty">Ninguém completou um desafio ainda. Seja o primeiro! 🚀</div>';
    if (rest) h += `<p class="small muted">🚀 ${plural(rest, 'pessoa')} ${rest === 1 ? 'está' : 'estão'} começando.</p>`;
    return openSheet(h + PERKS(n));
  }
  let h = `${sheetHead('🏅 Quadro do mês', `${n} desafios · o nível vem de quantos a pessoa completou`)}${PERKS(n)}`;
  h += TIERS.map(x => { const xs = ps.filter(p => p.t?.[0] === x[0]).sort((p, q) => (q.member_id === S.me.id) - (p.member_id === S.me.id) || q.done - p.done || nameCmp(p, q));
    return `<div class="tier-row ${x[0]}"><div class="tier-h">${x[1]} ${x[2]} <small>${need(x[0], n)}+ desafios · ${xs.length}</small></div>${xs.length ? `<div class="tier-names">${xs.map(p => `<span${p.member_id === S.me.id ? ' class="me"' : ''}${admin ? ` data-act="ficha" data-id="${esc(p.member_id)}"` : ''}>${esc(p.member_id === S.me.id ? 'Você' : shortName(nameKey(p.name)))} <small>${p.done}/${n}</small></span>`).join('')}</div>` : '<div class="small muted">Ninguém ainda. Quem vai ser o primeiro?</div>'}</div>`; }).join('');
  const climbing = ps.filter(p => !p.t).length;
  if (climbing) h += `<p class="small">🚀 ${plural(climbing, 'pessoa')} ${climbing === 1 ? 'está' : 'estão'} subindo para o Bronze.</p>`;
  openSheet(h);
}
function sheetChallenge(c) {
  if (c.start_date > todayStr()) { const ld = chLoadTxt(c, coach() ? null : S.me.id);
    return openSheet(`${sheetHead(`${esc(c.emoji || '🎯')} ${esc(c.title)}`, `Meta: <b>${chGoalTxt(c)}</b>${ld ? ` · 🏋️ <b>${ld}</b>` : ''} (${fmtShort(c.start_date).slice(0, 5)} a ${fmtShort(c.end_date).slice(0, 5)})`)}
      <div class="empty">🗓️ <b>Este desafio ${chStartTxt(c.start_date)}.</b><br>Já dá para se preparar! Para fazer e lançar, é a partir de ${fmtShort(c.start_date).slice(0, 5)}.</div>`, { ch: c }); }
  const admin = coach(), b = chBoard(c), left = daysTo(c.end_date), over = left < 0;
  const { es, ok, pend } = chMine(c, S.me.id), done = ok >= c.goal;
  const total = b.reduce((s, r) => s + r.ok, 0), finished = b.filter(r => r.ok >= c.goal).sort((p, q) => (q.member_id === S.me.id) - (p.member_id === S.me.id) || nameCmp(p, q));
  const ld = chLoadTxt(c, coach() ? null : S.me.id);
  let h = sheetHead(`${esc(c.emoji || '🎯')} ${esc(c.title)}`, `Meta: <b>${chGoalTxt(c)}</b>${ld ? ` · 🏋️ <b>${ld}</b>` : ''} (${fmtShort(c.start_date).slice(0, 5)} a ${fmtShort(c.end_date).slice(0, 5)}) · ${over ? 'encerrado' : left === 0 ? 'último dia!' : `faltam ${plural(left, 'dia')}`}`);
  if (!admin) {
    h += `<div class="kcard ch-me"><div class="row"><b>Você</b><span class="spacer"></span>${done ? '<span class="tier gold">✓ Completo</span>' : ''}</div><div class="ch-num">${nf(ok)} <small>de ${nf(c.goal)} ${chU(c)} no seu melhor dia</small></div>
      <div class="ch-mb big"><i style="width:${Math.min(100, ok / c.goal * 100)}%"></i><i class="pend" style="width:${Math.min(100 - Math.min(100, ok / c.goal * 100), pend / c.goal * 100)}%"></i></div>
      <div class="small">${pend ? `⏳ ${nf(pend)} ${chU(c)} esperando o coach confirmar. ` : ''}${done ? 'Desafio completo! Conta para o seu nível do mês 🏅' : pend >= c.goal ? 'Já dá! Falta só o coach confirmar.' : `Tem que fazer os <b>${nf(c.goal)} ${chU(c)}</b> no mesmo dia: não vale somar dias diferentes.`}</div></div>
      ${over ? '' : `<button class="btn wide" data-act="ch-entry" data-id="${esc(c.id)}">🙋 Fiz! Lançar</button>`}
      ${es.length ? `<div class="group">Seus lançamentos</div><div class="list">${[...es].sort((x, y) => y.date.localeCompare(x.date)).map(e => `<div class="away"><div class="card-main"><div class="card-t">${nf(e.amount)} ${chU(c)}</div><div class="card-s">${fmtShort(e.date)}${e.note ? ' · ' + esc(e.note) : ''}</div></div>
        ${e.status === 'ok' ? pill('up', '✓ Confirmado') : e.status === 'rejected' ? pill('down', '✗ Não confirmado') : `${pill('gold', '⏳ Esperando o coach')}<button class="btn sm ghost" data-act="ch-del" data-id="${esc(e.id)}">Apagar</button>`}</div>`).join('')}</div>` : ''}`;
  } else {
    const pe = S.challenge_entries.filter(e => e.challenge_id === c.id && e.status === 'pending');
    h += `<div class="row" style="gap:8px;margin:10px 0">${over ? '' : `<button class="btn sm" data-act="ch-entry" data-id="${esc(c.id)}">+ Lançar para aluno</button>`}${pe.length ? `<button class="btn sm" data-act="ch-validate">🙋 Confirmar (${pe.length})</button>` : ''}<button class="btn sm ghost" data-act="ch-edit" data-id="${esc(c.id)}">Editar desafio</button></div>`;
  }
  if (!admin) { const going = b.filter(r => r.ok < c.goal && r.ok + r.pending > 0).length;
    h += `<p class="small muted ch-pub">✅ ${plural(finished.length, 'pessoa completou', 'pessoas completaram')}${going ? ` · 🚀 ${going} no caminho` : ''}${total ? ` · juntos: ${nf(total)} ${chU(c)} 💪` : ''}</p>`;
    return openSheet(h, { ch: c }); }
  h += `<div class="group">✅ Já completaram (${finished.length})</div>`;
  if (total) h += `<p class="small">Juntos, o box já fez <b>${nf(total)} ${chU(c)}</b> 💪</p>`;
  h += finished.length ? `<div class="tier-names">${finished.map(p => `<span${p.member_id === S.me.id ? ' class="me"' : ''}${admin ? ` data-act="ch-person" data-id="${esc(p.member_id)}"` : ''}>${esc(p.member_id === S.me.id ? 'Você' : shortName(nameKey(p.name)))}${tm(p.member_id)}</span>`).join('')}</div>` : '<div class="small muted">Ninguém completou ainda. Seja o primeiro!</div>';
  const going = b.filter(r => r.ok < c.goal && r.ok + r.pending > 0).length;
  if (going) h += `<p class="small">🚀 ${plural(going, 'pessoa')} ${going === 1 ? 'está' : 'estão'} no caminho.</p>`;
  if (admin) h += `<div class="group">Andamento</div><div class="list">${b.filter(r => r.ok < c.goal).sort((p, q) => q.ok - p.ok).map(r => `<button class="card" data-act="ch-person" data-id="${esc(r.member_id)}"><div class="card-main"><div class="card-t">${esc(r.name)}</div><div class="card-s">${nf(r.ok)}/${nf(c.goal)} ${chU(c)}${r.pending ? ` · ⏳ ${nf(r.pending)}` : ''}</div></div><span class="chev">›</span></button>`).join('') || '<div class="small muted">—</div>'}</div>`;
  openSheet(h, { ch: c });
}
function sheetChEntry(c, forMid) {
  const admin = coach(), t = todayStr();
  let max = c.end_date < t ? c.end_date : t;
  if (c.weekday != null) { for (let i = 0; i < 7 && weekdayOf(max) !== c.weekday; i++) { const d = new Date(max + 'T12:00'); d.setDate(d.getDate() - 1); max = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; } }
  if (c.weekday != null && max < c.start_date) { toast(`Este desafio só vale às ${WD_PL[c.weekday]}s. A primeira é em ${fmtShort(c.start_date).slice(0, 5)}`); return; }
  const { ok, pend } = admin ? { ok: 0, pend: 0 } : chMine(c, S.me.id), quick = c.goal;
  openSheet(`<div class="fiz-head"><div class="fiz-emo">${esc(c.emoji || '🎯')}</div><h2 class="h2">${esc(c.title)}</h2><div class="small">Meta: ${chGoalTxt(c)}${chLoadTxt(c, admin ? null : S.me.id) ? ` · 🏋️ <b>${chLoadTxt(c, admin ? null : S.me.id)}</b>` : ''}</div>${admin ? '' : `<div class="small muted">Você tem ${nf(ok)}/${nf(c.goal)} ${chU(c)}${pend ? ` · ⏳ ${nf(pend)} esperando o coach` : ''} · <button type="button" class="linkbtn" data-act="ch-info">detalhes</button></div>`}</div>
    <form data-form="chentry" novalidate>
      ${admin ? forMid ? `<input type="hidden" name="member_id" value="${esc(forMid)}"><p class="center"><b>${esc(memById(forMid)?.name || '')}</b></p>` : `<label class="f">Aluno<input class="ath-find" placeholder="🔎 Digite para buscar o aluno" autocomplete="off" data-input="athfind"><select name="member_id" required>${athOptions('')}</select></label>` : ''}
      ${c.unit === 'vez' ? `<input type="hidden" name="amount" value="1">${c.skill ? `<p class="center small">🏅 Vale a conquista <b>${esc(skillOf(c.skill).name)}</b></p>` : ''}` : `<label class="fiz-num"><span>${admin ? 'Quanto fez?' : 'Quanto você fez?'}</span><input name="amount" inputmode="decimal" placeholder="0" autocomplete="off" required><b>${chU(c)}</b></label>`}
      ${quick > 0 && c.unit !== 'vez' ? `<button type="button" class="chip fiz-quick" data-act="fiz-fill" data-v="${quick}">Fiz a meta: ${nf(quick)} ${chU(c)}</button>` : ''}
      <details class="fiz-day"><summary>📅 ${c.weekday != null ? `Foi em ${fmtShort(max).slice(0, 5)} (${WD_PL[c.weekday]})` : 'Foi hoje'} · <u>mudar o dia</u></summary><input type="date" name="date" value="${max}" min="${c.start_date}" max="${max}"></details>
      <button class="btn wide fiz-btn">${admin ? '✓ Lançar confirmado' : '🙋 Fiz! Enviar pro coach'}</button>
      ${admin ? '' : '<p class="small muted fiz-tip">Vai direto pro coach. Quando ele confirmar, conta no seu desafio.</p>'}
    </form>`, { ch: c, forMid });
}
/** Depois de confirmar/desfazer, volta para a tela onde o coach estava. */
function chReopen(c) { if (c?.chPerson) sheetChPerson(c.chPerson); else if (c?.val) sheetChValidate(); else if (c?.ch) { const ch = S.challenges.find(x => x.id === c.ch.id); if (ch) sheetChallenge(ch); else closeSheet(); } }
function sheetChPick(mid) {
  openSheet(`${sheetHead('Qual desafio?', esc(memById(mid)?.name || ''))}<div class="list">${chActive().map(c => `<button class="card" data-act="ch-entry" data-id="${esc(c.id)}" data-m="${esc(mid)}"><span class="ach-ic">${esc(c.emoji || '🎯')}</span><div class="card-main"><div class="card-t">${esc(c.title)}</div><div class="card-s">${chGoalTxt(c)}</div></div></button>`).join('')}</div>`, { chPerson: mid });
}
/** Coach decide; a prova é apagada depois (economiza espaço). */
/** Desafio ligado a uma conquista: confirmado = aluno ganha a conquista (se ainda não tem). */
async function chGrant(chId, mid, date) {
  const c = S.challenges.find(x => x.id === chId); if (!c?.skill || !mid || achOf(mid).some(a => a.skill === c.skill)) return;
  await DB.insert('achievements', { member_id: mid, skill: c.skill, date: date || todayStr(), notes: `Desafio do mês: ${c.title}` }).catch(() => {});
}
async function chJudge(id, status) {
  const e = S.challenge_entries.find(x => x.id === id);
  if (status === 'ok' && e) await chGrant(e.challenge_id, e.member_id, e.date);
  if (e?.proof_path) await DB.proofDel(e.proof_path).catch(() => {});
  await DB.update('challenge_entries', id, { status, proof_path: null });
}
function sheetChValidate() {
  const xs = chPend().sort((a, b) => a.date.localeCompare(b.date));
  if (!xs.length) { closeSheet(); toast('Tudo confirmado ✅'); return; }
  openSheet(`${sheetHead('🙋 Esperando você confirmar', 'O aluno disse que fez. Se você viu, toque em Confirmar.')}
    <div class="conf-list">${xs.map(e => { const c = S.challenges.find(x => x.id === e.challenge_id), m = memById(e.member_id);
      return `<div class="conf"><span class="conf-emo">${esc(c?.emoji || '🎯')}</span><div class="card-main"><div class="card-t">${esc(m?.name || '')}</div>
        <div class="card-s">fez <b>${nf(e.amount)} ${c ? chU(c) : ''}</b> de ${esc((c?.title || '').toLowerCase())} · ${e.date === todayStr() ? 'hoje' : fmtShort(e.date).slice(0, 5)}</div></div>
        <button class="btn sm conf-ok" data-act="ch-ok" data-id="${esc(e.id)}">✓ Confirmar</button><button class="conf-no" data-act="ch-no" data-id="${esc(e.id)}" aria-label="Não confirmar">✕</button></div>`; }).join('')}</div>
    ${xs.length > 1 ? `<button class="btn ghost wide" style="margin-top:12px" data-act="ch-okall">✓ Confirmar todos (${xs.length})</button>` : ''}`, { val: true });
}
/** Próximo ciclo: começa no dia seguinte ao fim do atual (ou hoje) e dura 30 dias. */
function nextCycle() {
  const t = todayStr(), last = S.challenges.reduce((m, c) => c.end_date > m ? c.end_date : m, '');
  const start = last && last >= t ? addDays(dDiff(t, last) + 1) : t;
  const d = new Date(start + 'T12:00'); d.setDate(d.getDate() + 29);
  return { start, end: `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`, last };
}
function sheetChList() {
  const t = todayStr(), cs = [...S.challenges].sort((a, b) => b.start_date.localeCompare(a.start_date) || a.title.localeCompare(b.title, 'pt-BR')), nc = nextCycle();
  const cur = chActive().length, nextHas = S.challenges.some(c => c.start_date > t);
  openSheet(`${sheetHead('🎯 Desafios', 'São ~10 desafios simples por mês. O nível de cada aluno vem de quantos ele completar.')}
    ${!cur || !nextHas ? `<button class="btn wide" style="margin-bottom:8px" data-act="ch-gen">🎲 Gerar 10 desafios ${cur ? 'do próximo mês' : 'do mês'} (${fmtShort(nc.start).slice(0, 5)} a ${fmtShort(nc.end).slice(0, 5)})</button>` : ''}
    ${chCycles().map(g => `<button class="ch-rules" data-act="ch-cycle" data-s="${esc(g.start)}"><span class="ach-ic">⚙️</span><div class="card-main"><div class="card-t">Regras gerais ${g.start > t ? 'do próximo ciclo' : 'do mês'}</div><div class="card-s">${plural(g.n, 'desafio')} · ${fmtShort(g.start).slice(0, 5)} a ${fmtShort(g.end).slice(0, 5)}</div></div><span class="small tap">editar ›</span></button>`).join('')}
    <button class="btn ghost wide" style="margin-bottom:12px" data-act="ch-edit">+ Criar um desafio à mão</button>
    <div class="list">${cs.map(c => `<button class="card" data-act="ch-open" data-id="${esc(c.id)}"><span class="ach-ic">${esc(c.emoji || '🎯')}</span><div class="card-main"><div class="card-t">${esc(c.title)} · ${nf(c.goal)} ${chU(c)}</div><div class="card-s">${fmtShort(c.start_date)} a ${fmtShort(c.end_date)}</div></div><div class="card-v">${c.end_date < t ? pill('eq', 'Encerrado') : c.start_date > t ? pill('blue', 'Em breve') : pill('up', 'Rolando')}</div></button>`).join('') || '<div class="empty">Nenhum desafio ainda.</div>'}</div>`);
}
/** Ciclos rolando ou por vir (desafios que começam no mesmo dia). */
function chCycles() {
  const t = todayStr(), o = {};
  S.challenges.filter(c => c.end_date >= t).forEach(c => { const g = o[c.start_date] ||= { start: c.start_date, end: c.end_date, n: 0 }; g.n++; if (c.end_date > g.end) g.end = c.end_date; });
  return Object.values(o).sort((a, b) => a.start.localeCompare(b.start));
}
/** Regras gerais do ciclo: muda o início e o fim de todos os desafios de uma vez. */
function sheetChCycle(start) {
  const g = chCycles().find(x => x.start === start); if (!g) return sheetChList();
  openSheet(`${sheetHead('⚙️ Regras gerais', `Vale para os ${g.n} desafios deste ciclo de uma vez. Os lançamentos dos alunos continuam.`)}
    <form data-form="chcycle" novalidate>
      <div class="two"><label class="f">Começa<input type="date" name="start" value="${esc(g.start)}" required></label><label class="f">Termina<input type="date" name="end" value="${esc(g.end)}" required></label></div>
      <p class="small muted">Se terminar antes, o ranking do mês fecha nessa data e o nível de cada aluno fica guardado.</p>
      <button class="btn wide">Salvar</button>
      <button type="button" class="btn ghost wide" style="margin-top:10px" data-act="ch-list">Voltar</button>
    </form>`, { chCycle: g });
}
/** Sorteia 10 do banco, sem repetir os do último ciclo. */
/** Sorteia 10 do banco (8 normais + 2 de dia fixo), sem repetir os do último ciclo, e abre para o coach revisar. */
function genChallenges() {
  const nc = nextCycle(), prev = new Set(S.challenges.filter(c => c.end_date === nc.last).map(c => normTxt(c.title)));
  let pool = CH_POOL.filter(p => !prev.has(normTxt(p[0]))); if (pool.length < 10) pool = CH_POOL.slice();
  const days = mix(CH_POOL_DAY.filter(p => !prev.has(normTxt(p[0])))).filter((p, i, xs) => xs.findIndex(q => q[4] === p[4]) === i).slice(0, 2);
  const quick = mix(CH_POOL_QUICK.filter(p => !prev.has(normTxt(p[0])))).slice(0, 2).map(([title, emoji, skill]) => ({ title, emoji, unit: 'vez', goal: 1, weekday: null, skill }));
  const list = mix(pool).slice(0, 10 - days.length - quick.length).map(([title, emoji, unit, goal, weekday]) => ({ title, emoji, unit, goal, weekday: weekday ?? null, ...chDefLoad(title) }))
    .concat(days.map(([title, emoji, unit, goal, weekday]) => ({ title, emoji, unit, goal, weekday, ...chDefLoad(title) }))).concat(quick);
  sheetChGen(list, nc);
}
const mix = xs => xs.map(p => [Math.random(), p]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
/** Lê o que o coach já mexeu nos campos antes de trocar/remover/adicionar. */
function genSync() {
  const g = S.ctx?.gen, f = document.querySelector('form[data-form=chgen]'); if (!g || !f) return g;
  g.list.forEach((c, i) => { const v = k => f.querySelector(`[name=${k}${i}]`)?.value ?? '';
    Object.assign(c, { title: v('t').trim(), emoji: v('e').trim() || '🎯', goal: Number(String(v('g')).replace(',', '.')) || 0, unit: v('u') || 'reps', weekday: v('w') === '' ? null : Number(v('w')), load_m: v('lm') === '' ? null : Number(String(v('lm')).replace(',', '.')), load_f: v('lf') === '' ? null : Number(String(v('lf')).replace(',', '.')) }); });
  g.start = f.querySelector('[name=start]')?.value || g.start; g.end = f.querySelector('[name=end]')?.value || g.end;
  return g;
}
function sheetChGen(list, nc) {
  const g = S.ctx?.gen && !list ? S.ctx.gen : { list, start: nc.start, end: nc.end };
  const unitOpt = c => Object.keys(CH_UNITS).filter(k => k !== 'cal' || c.unit === 'cal').map(k => `<option value="${k}"${c.unit === k ? ' selected' : ''}>${CH_UNITS[k]}</option>`).join('');
  const dayOpt = c => `<option value="">Todo dia</option>` + [1, 2, 3, 4, 5, 6, 0].map(k => `<option value="${k}"${c.weekday === k ? ' selected' : ''}>Só ${WD_PL[k]}</option>`).join('');
  openSheet(`${sheetHead('🎲 Revise os desafios', 'Mude o que quiser antes de criar. Nada aparece para os alunos até você tocar em “Criar”.')}
    <form data-form="chgen" novalidate>
      <div class="two"><label class="f">Começa<input type="date" name="start" value="${esc(g.start)}"></label><label class="f">Termina<input type="date" name="end" value="${esc(g.end)}"></label></div>
      ${g.list.map((c, i) => `<div class="gen-row">
        <div class="gen-top"><input class="gen-emo" name="e${i}" value="${esc(c.emoji)}" maxlength="4"><input class="gen-title" name="t${i}" value="${esc(c.title)}" placeholder="Nome do desafio">
          <button type="button" class="btn sm ghost" data-act="gen-swap" data-i="${i}" title="Sortear outro">🎲</button><button type="button" class="btn sm ghost" data-act="gen-del" data-i="${i}" title="Tirar">✕</button></div>
        <div class="gen-bot"><input name="g${i}" inputmode="decimal" value="${esc(c.goal || '')}" placeholder="Meta"><select name="u${i}">${unitOpt(c)}</select><select name="w${i}">${dayOpt(c)}</select></div>
        ${c.unit !== 'vez' ? `<div class="gen-bot gen-kg"><span class="small muted">🏋️ Peso</span><input name="lm${i}" inputmode="decimal" value="${esc(c.load_m ?? '')}" placeholder="♂ kg"><input name="lf${i}" inputmode="decimal" value="${esc(c.load_f ?? '')}" placeholder="♀ kg"></div>` : ''}
      </div>`).join('')}
      <button type="button" class="btn ghost wide" style="margin:4px 0 12px" data-act="gen-add">+ Adicionar desafio</button>
      <p class="small muted">Níveis com ${g.list.length} desafios: ${scaleTxt(g.list.length)} completos. “Só segunda” = tem que fazer de uma vez naquele dia.</p>
      <button class="btn wide">✓ Criar ${plural(g.list.length, 'desafio')}</button>
    </form>`, { gen: g });
}
function sheetChEdit(c) {
  const nc = nextCycle(), cur = chActive()[0];
  openSheet(`${sheetHead(c ? 'Editar desafio' : 'Novo desafio', 'Completa quem fizer a meta toda de uma vez, num dia só. Não vale somar dias diferentes.')}
    <form data-form="challenge" novalidate>
      <div class="two"><label class="f">Nome<input name="title" value="${esc(c?.title || '')}" placeholder="Ex.: Burpees" required></label>
      <label class="f">Emoji<input name="emoji" value="${esc(c?.emoji || '🎯')}" maxlength="4"></label></div>
      <div class="two"><label class="f">Meta<input name="goal" inputmode="decimal" value="${esc(c?.goal ?? '')}" placeholder="Ex.: 60" required></label>
      <label class="f">Unidade<select name="unit">${Object.keys(CH_UNITS).filter(k => k !== 'cal' || c?.unit === 'cal').map(k => `<option value="${k}"${(c?.unit || 'reps') === k ? ' selected' : ''}>${k === 'reps' ? 'Repetições' : k === 'metros' ? 'Metros' : k === 'cal' ? 'Calorias' : k === 'vez' ? '⚡ 1 vez (relâmpago)' : 'Minutos'}</option>`).join('')}</select></label></div>
      <div class="two"><label class="f">Começa<input type="date" name="start_date" value="${esc(c?.start_date || cur?.start_date || nc.start)}" required></label>
      <label class="f">Termina<input type="date" name="end_date" value="${esc(c?.end_date || cur?.end_date || nc.end)}" required></label></div>
      <div class="two"><label class="f">Peso ♂ (kg)<input name="load_m" inputmode="decimal" value="${esc(c?.load_m ?? '')}" placeholder="Ex.: 9"></label>
      <label class="f">Peso ♀ (kg)<input name="load_f" inputmode="decimal" value="${esc(c?.load_f ?? '')}" placeholder="Ex.: 6"></label></div>
      <p class="small" style="margin-top:-6px">Bola, kettlebell, halter, barra… Deixe vazio se o desafio não tem peso.</p>
      <label class="f">Dia da semana<select name="weekday"><option value="">Qualquer dia do mês (tudo de uma vez)</option>${[1, 2, 3, 4, 5, 6, 0].map(k => `<option value="${k}"${c?.weekday === k ? ' selected' : ''}>Só ${WD_PL[k]} (tem que fazer de uma vez)</option>`).join('')}</select></label>
      <button class="btn wide">${c ? 'Salvar' : 'Criar desafio'}</button>
      ${c ? `<button type="button" class="btn danger wide" style="margin-top:10px" data-act="ch-remove" data-id="${esc(c.id)}">Apagar desafio</button>` : ''}
    </form>`, { chEdit: c });
}

/* ---- alertas de falta + WhatsApp ---- */
const ALERT_DAYS = 4, SNOOZE_DAYS = 7;
const phoneDigits = p => { let d = String(p || '').replace(/\D/g, ''); if (d.length === 10 || d.length === 11) d = '55' + d; return d.length >= 12 ? d : ''; };
const waLink = (m, text) => { const d = phoneDigits(m?.phone); return d ? `https://wa.me/${d}?text=${encodeURIComponent(text)}` : ''; };
function daysSince(ds) { if (!ds) return null; const [y, m, d] = ds.slice(0, 10).split('-').map(Number); const a = new Date(y, m - 1, d), b = new Date(); b.setHours(0, 0, 0, 0); return Math.round((b - a) / 86400000); }
function lastCheckin(memberId) { const t = todayStr(); return S.checkins.filter(c => c.member_id === memberId && c.date <= t).reduce((mx, c) => c.date > mx ? c.date : mx, ''); }
/** Alunos ativos sem check-in há ALERT_DAYS dias ou mais, que ninguém chamou nos últimos SNOOZE_DAYS dias. */
function awayList(includeSnoozed) {
  if (!coach()) return [];
  return S.members.filter(m => m.active && m.id !== S.me.id).map(m => {
    const last = lastCheckin(m.id), days = last ? daysSince(last) : daysSince(m.created_at);
    const snoozed = m.contacted_at && daysSince(m.contacted_at) < SNOOZE_DAYS;
    return { m, last, days, snoozed };
  }).filter(x => x.days != null && x.days >= ALERT_DAYS && (includeSnoozed || !x.snoozed)).sort((a, b) => b.days - a.days);
}
const missMsg = x => x.last
  ? `Oi, ${firstName(x.m.name)}! Tudo bem? Senti sua falta no ${GYM}, faz ${x.days} dias que você não aparece. Tá tudo certo? Te espero no próximo treino! 💪`
  : `Oi, ${firstName(x.m.name)}! Tudo bem? Ainda não te vi no ${GYM}. Precisa de ajuda com horário ou com o app? Te espero no próximo treino! 💪`;
function alertCard() {
  const n = awayList().length; if (!n) return '';
  return `<button class="alert" data-act="go-alerts"><span class="dot"></span><span><b>${n} aluno${n > 1 ? 's' : ''} sem vir há ${ALERT_DAYS} dias ou mais</b><br><span class="small">Toque para ver e chamar no WhatsApp</span></span><span class="spacer"></span>›</button>`;
}
function awayRows(list) {
  return list.map(x => {
    const wa = waLink(x.m, missMsg(x));
    return `<div class="away"><div class="card-main"><div class="card-t">${esc(x.m.name)}</div>
      <div class="card-s">${x.last ? `${x.days} dias sem vir · último ${fmtShort(x.last)}` : 'nunca fez check-in'}${x.snoozed ? ` · você falou em ${fmtShort(x.m.contacted_at)}` : ''}</div></div>
      <div class="row" style="gap:6px;justify-content:flex-end">
        ${wa ? `<a class="btn sm wa" href="${esc(wa)}" target="_blank" rel="noopener">WhatsApp</a>` : `<button class="btn sm ghost" data-act="open-member" data-id="${esc(x.m.id)}">+ Telefone</button>`}
        ${x.snoozed ? '' : `<button class="btn sm ghost" data-act="contacted" data-id="${esc(x.m.id)}">Já falei</button>`}
      </div></div>`;
  }).join('');
}

/* ---- Check-in ---- */
const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const WD_SHORT = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const weekdayOf = ds => { const [y, m, d] = ds.split('-').map(Number); return new Date(y, m - 1, d).getDay(); };
const nowHM = () => { const d = new Date(); return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
const hmAdd = (hm, n) => { const [h, m] = hm.split(':').map(Number), t = h * 60 + m + n; return `${pad2(Math.floor(t / 60))}:${pad2(t % 60)}`; };
/** O check-in (e o cancelamento) fecha 9 minutos antes da aula; para os alunos, divulgamos 10 minutos (1 min de tolerância). */
const closed = (date, time) => date < todayStr() || (date === todayStr() && hmAdd(time, -9) <= nowHM());
const xcpOf = ds => S.class_exceptions.filter(x => x.date === ds);
const dayOff = ds => xcpOf(ds).find(x => x.kind === 'closed' && !x.time);
/** Aulas do dia: semana normal - canceladas + extras (dias especiais do coach). */
const slotsFor = ds => { const xs = xcpOf(ds); if (xs.some(x => x.kind === 'closed' && !x.time)) return [];
  const cut = new Set(xs.filter(x => x.kind === 'closed').map(x => x.time));
  const base = S.class_slots.filter(s => s.weekday === weekdayOf(ds) && !cut.has(s.time));
  const extra = xs.filter(x => x.kind === 'extra' && !base.some(s => s.time === x.time)).map(x => ({ id: x.id, weekday: weekdayOf(ds), time: x.time, capacity: null, extra: true, note: x.note }));
  return [...base, ...extra].sort((a, b) => a.time.localeCompare(b.time)); };
const nextClassDay = ds => { for (let i = 1; i <= 14; i++) { const d = new Date(ds + 'T12:00'); d.setDate(d.getDate() + i); const x = dstr(d); if (slotsFor(x).length) return x; } return null; };
/** Mensagem de dia sem aula: "Hoje não tem aula · Feriado · Volta segunda". */
function noClassBox(ds) {
  const off = dayOff(ds), nx = nextClassDay(ds), t = todayStr();
  const when = ds === t ? 'Hoje' : ds === addDays(1) ? 'Amanhã' : `${WEEKDAYS[weekdayOf(ds)]}, ${fmtShort(ds).slice(0, 5)},`;
  return `<div class="noclass"><span class="noclass-ic">😴</span><div><b>${when} não tem aula</b>${off?.note ? `<div>${esc(off.note)}</div>` : ''}
    ${nx ? `<div class="small">${weekdayOf(ds) === 0 && !off ? 'Domingo é dia de descanso. ' : ''}Volta ${nx === addDays(1) && ds === t ? 'amanhã' : `${WEEKDAYS[weekdayOf(nx)].toLowerCase()} (${fmtShort(nx).slice(0, 5)})`} às ${esc(slotsFor(nx)[0].time)} 💪</div>` : ''}</div></div>`;
}
/** Card na tela inicial do aluno: hoje sem aula, ou aviso de amanhã (sem aula / poucas aulas / extra / cancelada). */
function noClassCard() {
  const t = todayStr(), tm = addDays(1);
  if (!slotsFor(t).length && (dayOff(t) || S.class_slots.length)) return noClassBox(t);
  const a = slotsFor(tm), xs = xcpOf(tm), today = slotsFor(t);
  if (!a.length) return noClassBox(tm);
  const extra = xs.filter(x => x.kind === 'extra'), cut = xs.filter(x => x.kind === 'closed' && x.time);
  if (extra.length || cut.length) return `<div class="noclass info"><span class="noclass-ic">📅</span><div><b>Amanhã ${extra.length ? `tem aula extra às ${extra.map(x => esc(x.time)).join(' e ')}` : `a aula das ${cut.map(x => esc(x.time)).join(' e ')} foi cancelada`}</b>${(extra[0] || cut[0]).note ? `<div>${esc((extra[0] || cut[0]).note)}</div>` : ''}<div class="small">Aulas amanhã: ${a.map(s => esc(s.time)).join(' · ')}</div></div></div>`;
  if (a.length <= 2 && a.length < today.length) return `<div class="noclass info"><span class="noclass-ic">📅</span><div><b>Amanhã só tem aula às ${a.map(s => esc(s.time)).join(' e ')}</b><div class="small">Faça seu check-in no app 💪</div></div></div>`;
  return '';
}

async function loadCounts(date) {
  if (coach()) return;
  try {
    const rows = await DB.rpc('checkin_counts', { p_date: date }) || [];
    S.ciCounts[date] = Object.fromEntries(rows.map(r => [r.slot ?? r.time, Number(r.total)]));
  } catch (err) { S.ciCounts[date] = {}; toast(err.message); }
  // nomes de quem marcou em cada aula: o aluno vê antes de escolher o horário
  S.ciNames = S.ciNames || {};
  try { const ns = await DB.rpc('checkin_names', { p_date: date }) || []; const by = {}; ns.forEach(r => { (by[r.slot] ||= []).push(r.name); }); S.ciNames[date] = by; }
  catch { S.ciNames[date] = {}; }
  if (S.tab === 'checkin' && S.ciDate === date && !S.view) render();
}
function countAt(date, time) {
  if (coach()) return S.checkins.filter(c => c.date === date && c.time === time).length;
  const c = S.ciCounts[date]; return c ? (c[time] || 0) : null;
}

/* frequência: cada check-in conta como um treino */
const MESES_LONGOS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
function monthKey(offset) { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + offset); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`; }
function freqStats(memberId) {
  const t = todayStr(), days = [...new Set(S.checkins.filter(c => c.member_id === memberId && c.date <= t).map(c => c.date))].sort();
  const wd = weekdayOf(t), weekStart = addDays(-((wd + 6) % 7));
  const last = days[days.length - 1];
  return { days, total: days.length, week: days.filter(d => d >= weekStart).length,
    month: days.filter(d => d.startsWith(monthKey(0))).length, prevMonth: days.filter(d => d.startsWith(monthKey(-1))).length, last };
}
function freqHTML(memberId, own) {
  const f = freqStats(memberId), mk = monthKey(S.freqMonth || 0), [y, m] = mk.split('-').map(Number), t = todayStr(), yr = t.slice(0, 4), cm = t.slice(0, 7);
  const set = new Set(f.days), first = new Date(y, m - 1, 1), lead = (first.getDay() + 6) % 7, nDays = new Date(y, m, 0).getDate();
  // treinos que o box lançou (dias com treino publicado) e como a pessoa se sentiu em cada dia
  const boxDays = [...new Set(S.wods.filter(w => w.date <= t).map(w => w.date))];
  const feel = {}; S.wod_results.filter(r => r.member_id === memberId && r.feel).forEach(r => { const w = wodById(r.wod_id); if (w) feel[w.date] = r.feel; });
  const cells = Array.from({ length: lead }, () => '<i></i>').concat(Array.from({ length: nDays }, (_, i) => {
    const ds = `${mk}-${pad2(i + 1)}`, fe = feel[ds] ? `<em>${FEEL[feel[ds]][0]}</em>` : '';
    return `<i class="${set.has(ds) ? 'on' : ''}${ds === t ? ' today' : ''}${fe ? ' fe' : ''}"${fe ? ` title="${FEEL[feel[ds]][1]}"` : ''}>${i + 1}${fe}</i>`;
  })).join('');
  const inMonth = f.days.filter(d => d.startsWith(mk)).length;
  // dias de treino do box no ano = dias com treino publicado + dias em que a pessoa treinou (nunca passa de 100%)
  const year = f.days.filter(d => d.startsWith(yr)).length, boxYear = new Set(boxDays.concat(f.days).filter(d => d.startsWith(yr))).size;
  const pm = presence(memberId, cm + '-01', t);
  const since = f.last ? dDiff(f.last, t) : null;
  const pct = boxYear ? Math.min(100, Math.round(year / boxYear * 100)) : 0;
  const fromM = f.days[0] && f.days[0].startsWith(yr) ? +f.days[0].slice(5, 7) : f.days[0] ? 1 : +cm.slice(5);
  const months = Array.from({ length: +cm.slice(5) - fromM + 1 }, (_, i) => { const k = `${yr}-${pad2(fromM + i)}`; return { k, n: f.days.filter(d => d.startsWith(k)).length }; });
  const max = Math.max(1, ...months.map(x => x.n));
  const started = f.days[0] ? f.days[0].slice(0, 7) : cm, done = months.filter(x => x.k >= started && x.k < cm);
  const best = months.filter(x => x.n).reduce((a, x) => !a || x.n > a.n ? x : a, null), worst = done.length >= 2 ? done.reduce((a, x) => !a || x.n < a.n ? x : a, null) : null;
  const mName = k => MESES_LONGOS[+k.slice(5) - 1];
  const feelsMonth = Object.entries(feel).filter(([d]) => d.startsWith(mk)).map(([, v]) => v);
  return `${presenceCard(memberId, own)}
    <div class="stats stats3 mini">
      <div class="stat"><div class="num">${f.week}</div><div class="small">Semana</div></div>
      <div class="stat"><div class="num">${f.month}</div><div class="small">Mês</div></div>
      <div class="stat"><div class="num">${year}</div><div class="small">Ano</div></div>
      <div class="stat"><div class="num"${pm.miss ? ' style="color:var(--down)"' : ''}>${pm.miss}</div><div class="small">${pm.miss === 1 ? 'Falta' : 'Faltas'} no mês</div></div>
      <div class="stat"><div class="num">${since == null ? '—' : since === 0 ? '✅' : since}</div><div class="small">${since === 0 ? 'Treinou hoje' : since == null ? 'Sem treinos' : since === 1 ? 'Dia sem treinar' : 'Dias sem treinar'}</div></div>
      <div class="stat"><div class="num">${f.total}</div><div class="small">No total</div></div></div>
    <div class="cal-card"><div class="row"><button class="btn sm ghost" data-act="freq-month" data-d="-1" aria-label="Mês anterior">‹</button>
      <div class="spacer" style="text-align:center"><b>${MESES_LONGOS[m - 1]} ${y}</b><div class="small">${inMonth} treino${inMonth === 1 ? '' : 's'}</div></div>
      <button class="btn sm ghost" data-act="freq-month" data-d="1" aria-label="Próximo mês"${(S.freqMonth || 0) >= 0 ? ' disabled' : ''}>›</button></div>
      <div class="cal"><b>S</b><b>T</b><b>Q</b><b>Q</b><b>S</b><b>S</b><b>D</b>${cells}</div>
      <div class="cal-leg small">${feelsMonth.length ? FEEL_ORD.filter(k => feelsMonth.includes(k)).map(k => `${FEEL[k][0]} ${FEEL[k][1]}`).join(' · ') : `Marque como se sentiu ao lançar o score do treino e o ícone aparece aqui (🔥 ${FEEL[4][1]}).`}</div></div>
    <div class="group">Treinos por mês em ${yr}</div>
    ${months.map(x => `<div class="mbar${best && x.k === best.k ? ' best' : ''}"><span>${MESES[+x.k.slice(5) - 1]}</span><div><i style="width:${x.n / max * 100}%"></i></div><b class="num">${x.n}</b></div>`).join('')}
    ${best ? `<div class="kcard month-cmp"><div>🔥 <b>Mês que ${own ? 'você' : ''} mais treinou:</b> ${mName(best.k)} (${plural(best.n, 'treino')})</div>${worst && worst.k !== best.k ? `<div>🧊 <b>Mês que menos treinou:</b> ${mName(worst.k)} (${plural(worst.n, 'treino')})</div>` : ''}</div>` : ''}
    ${f.last ? `<p class="small">Último treino: ${fmtDate(f.last)}</p>` : ''}`;
}

const CI_EVE = '21:00'; // hora em que abre o check-in do dia seguinte
function checkinView() {
  const admin = coach(), t = todayStr(), live = !admin && nowHM() >= CI_EVE ? addDays(1) : t; // aluno: depois das 21h já vê as aulas de amanhã
  if (!admin || !S.ciDate || S.ciDate > addDays(1) || S.ciDate < addDays(-5)) S.ciDate = live; // coach: últimos 5 dias, hoje e amanhã
  const date = S.ciDate;
  if (!admin && !(date in S.ciCounts)) { S.ciCounts[date] = undefined; loadCounts(date); }
  let h = `<div class="row"><h1 class="h1">Check-in</h1><span class="spacer"></span>${admin ? '<button class="btn sm ghost" data-act="slots">Horários</button>' : ''}</div>`;
  if (admin) {
    h += `<div class="seg">${[['aulas', 'Aulas'], ['freq', 'Frequência']].map(([v, l]) => `<button class="${(S.ciMode || 'aulas') === v ? 'on' : ''}" data-act="set" data-k="ciMode" data-v="${v}">${l}</button>`).join('')}</div>`;
    if (S.ciMode === 'freq') return h + freqRanking();
    h += `<div class="days">${Array.from({ length: 7 }, (_, i) => 5 - i).map(n => [addDays(-n), n]).map(([d, n]) => `<button class="day${d === date ? ' on' : ''}" data-act="ci-day" data-d="${d}">
      <span>${n === 0 ? 'Hoje' : n === 1 ? 'Ontem' : n === -1 ? 'Amanhã' : WD_SHORT[weekdayOf(d)]}</span><b>${+d.slice(8)}</b></button>`).join('')}</div>`;
  } else {
    h += pushCard();
    h += live === t ? `<p class="sub">Aulas de hoje, ${WEEKDAYS[weekdayOf(t)].toLowerCase()}, ${fmtDate(t)}. O check-in de amanhã abre hoje às 21h.</p>`
      : `<p class="sub">🌙 <b>Aulas de amanhã</b>, ${WEEKDAYS[weekdayOf(live)].toLowerCase()}, ${fmtDate(live)}. O check-in já está aberto: garanta sua vaga.</p>`;
  }
  const payCut = !admin && !S.me.is_admin && !!S.me.paid_until && !meLate() && graceUntil(S.me.paid_until) < date; // mensalidade não cobre o dia da aula (ex.: check-in das 21h para amanhã)
  if (payCut) h += `<div class="late-banner" role="alert"><b>🔒 Check-in de ${date === addDays(1) ? 'amanhã' : fmtShort(date).slice(0, 5)} bloqueado</b><span>Sua mensalidade ${S.me.paid_until < t ? 'venceu em' : S.me.paid_until === t ? 'vence hoje,' : 'vence em'} ${fmtShort(S.me.paid_until).slice(0, 5)}. Faça o pagamento e envie o comprovante para liberar o check-in.${fee() ? ` Valor: ${feeTxt()}.` : ''}</span></div>${receiptBox(true)}`;
  const blocked = !admin && (!!S.me.checkin_blocked || meLate() || payCut);
  const slots = slotsFor(date);
  const dayMine = S.checkins.some(c => c.member_id === S.me.id && c.date === date);
  const cuts = xcpOf(date).filter(x => x.kind === 'closed' && x.time);
  if (!slots.length) h += noClassBox(date);
  else {
  if (cuts.length) { const ct = cuts.map(x => esc(x.time)).sort(), cl = ct.length > 1 ? ct.slice(0, -1).join(', ') + ' e ' + ct[ct.length - 1] : ct[0];
    h += `<div class="noclass info"><span class="noclass-ic">⏰</span><div><b>${ct.length > 1 ? `Aulas das ${cl} canceladas` : `Aula das ${cl} cancelada`}</b>${cuts[0].note ? `<div>${esc(cuts[0].note)}</div>` : ''}<div>${slots.length === 1 ? 'Só tem a aula' : 'Tem aula'} ${slots.length === 1 ? 'das ' + esc(slots[0].time) : 'às ' + slots.map(x => esc(x.time)).join(' e ')}: ${admin ? 'veja abaixo' : 'faça seu check-in abaixo'}. 👇</div></div></div>`; }
  h += `<div class="list">${slots.map(s => {
    const mine = S.checkins.find(c => c.member_id === S.me.id && c.date === date && c.time === s.time);
    const n = countAt(date, s.time), full = s.capacity && n != null && n >= s.capacity && !mine, isClosed = (admin ? date < t : date !== live) || closed(date, s.time);
    const countTxt = n == null ? '…' : s.capacity ? `${n}/${s.capacity} vagas` : `${n} ${date >= live ? 'confirmado' : 'aluno'}${n === 1 ? '' : 's'}`;
    let btn;
    const late = mine && isClosed && date === t && nowHM() < hmAdd(s.time, 30);
    if (late) btn = `<div class="ci-done">${pill('up', '✓ Confirmado')}<a class="link" href="#" target="_blank" rel="noopener" data-act="ci-miss" data-time="${esc(s.time)}">Não vai conseguir vir? Avisar o coach</a></div>`;
    else if (mine) btn = isClosed ? pill('up', '✓ Você foi') : `<div class="ci-done">${pill('up', '✓ Confirmado')}<button class="link" data-act="ci-cancel" data-id="${esc(mine.id)}">Cancelar</button></div>`;
    else if (date !== live) btn = '';
    else if (isClosed && !admin && date === t && !dayMine && !blocked && nowHM() < hmAdd(s.time, 45)) btn = `<div class="ci-done">${pill('eq', 'Check-in encerrado')}<a class="btn sm" href="#" target="_blank" rel="noopener" data-act="ci-late" data-time="${esc(s.time)}">💬 Avisar o coach</a></div>`;
    else if (isClosed) btn = pill('eq', 'Encerrada');
    else if (dayMine) btn = '';
    else if (full) btn = pill('down', 'Lotada');
    else if (blocked) btn = pill('eq', '🔒 Bloqueado');
    else btn = `<button class="btn sm" data-act="ci-do" data-time="${esc(s.time)}">Fazer check-in</button>`;
    const names = admin ? S.checkins.filter(c => c.date === date && c.time === s.time).map(c => memById(c.member_id)?.name).filter(Boolean).sort((a, b) => a.localeCompare(b, 'pt-BR'))
      : (S.ciNames?.[date]?.[s.time] || (mine ? [S.me.name] : []));
    return `<div class="slot${mine ? ' mine' : ''}"><div class="slot-row"><div class="slot-time num">${esc(s.time)}</div>
      <div class="card-main">${s.extra ? `<div class="small" style="color:var(--gold)">🆕 Aula extra${s.note ? ` · ${esc(s.note)}` : ''}</div>` : ''}<div class="card-s">${esc(countTxt)}</div></div><div>${btn}</div></div>
      ${admin ? ciAdminList(date, s.time, names)
        : names.length ? `<div class="names"><span class="small">${mine ? 'Quem vai treinar com você:' : date === live && !isClosed ? 'Quem já marcou:' : 'Quem treinou:'}</span><br>${ciNames(names)}</div>`
        : date === live && !isClosed ? '<div class="names"><span class="small">Ninguém marcou ainda. Seja o primeiro! 💪</span></div>' : ''}</div>`;
  }).join('')}</div>`;
  }
  if (!admin) h += `<h2 class="h2">Sua frequência</h2>${freqHTML(S.me.id, true)}`;
  return h;
}


/* ---- presença: quantos vieram e quantos não vieram (dia e média do mês) ---- */
function presenceData() {
  const st = S.members.filter(m => m.active), ids = new Set(st.map(m => m.id)), t = todayStr(); // coaches também treinam
  const came = d => new Set(S.checkins.filter(c => c.date === d && ids.has(c.member_id)).map(c => c.member_id));
  const hasClass = d => slotsFor(d).length > 0;
  const back = n => { const d = new Date(); d.setDate(d.getDate() - n); return dstr(d); };
  const firstCi = S.checkins.reduce((mn, c) => !mn || c.date < mn ? c.date : mn, '');
  // dias com aula nos últimos 14 dias (desde que o check-in começou)
  const days = []; for (let i = 20; i >= 0 && days.length < 30; i--) { const d = back(i); if (hasClass(d) && (!firstCi || d >= firstCi)) days.push({ d, n: came(d).size }); }
  const last14 = days.slice(-14);
  const mk = t.slice(0, 7), monthDays = []; for (let d = new Date(mk + '-01T12:00'); dstr(d) <= t; d.setDate(d.getDate() + 1)) { const ds = dstr(d); if (hasClass(ds) && (!firstCi || ds >= firstCi)) monthDays.push({ d: ds, n: came(ds).size }); }
  const done = monthDays.filter(x => x.d < t), base = done.length ? done : monthDays;
  const avg = base.length ? base.reduce((a, x) => a + x.n, 0) / base.length : 0;
  const best = base.reduce((a, x) => !a || x.n > a.n ? x : a, null);
  const monthCame = new Set(S.checkins.filter(c => c.date.slice(0, 7) === mk && c.date <= t && ids.has(c.member_id)).map(c => c.member_id));
  return { st, came, last14, avg, best, base, monthCame };
}
const fTile = (k, v, label, color) => `<button class="stat stat-btn" data-act="fq-det" data-k="${k}"><div class="num"${color ? ` style="color:${color}"` : ''}>${v}</div><div class="small">${label}</div><div class="small tap">ver quem ›</div></button>`;
/** Hoje ainda tem aula pela frente? (aí "vieram" inclui quem só marcou check-in) */
const futureToday = () => { const now = new Date(), hm = `${pad2(now.getHours())}:${pad2(now.getMinutes())}`; return slotsFor(todayStr()).some(s => s.time > hm); };
/** Detalhe dos quadrinhos da Frequência (dia escolhido nas setas). */
function fqDetail(k) {
  const P = presenceData(), off = Number(S.fqDay || 0), d = (() => { const x = new Date(); x.setDate(x.getDate() + off); return dstr(x); })();
  const c = P.came(d), dayTxt = off === 0 ? 'hoje' : off === -1 ? 'ontem' : fmtShort(d).slice(0, 5);
  const byName = xs => xs.slice().sort((a, b) => nameCmp(a, b));
  const lastTxt = m => { const l = lastCheckin(m.id); return l ? `Último treino: ${l === todayStr() ? 'hoje' : fmtShort(l).slice(0, 5)}${l < todayStr() ? ` · há ${plural(dDiff(l, todayStr()), 'dia')}` : ''}` : 'Ainda não fez check-in no app'; };
  const list = (xs, sub, right) => xs.length ? `<div class="list">${xs.map((m, i) => `<div class="card"><span class="idx">${i + 1}</span><div class="card-main"><button class="lnk card-t" data-act="freq-member" data-id="${esc(m.id)}" style="padding:0;text-align:left">${esc(m.name)}${tm(m.id)}</button><div class="card-s">${sub(m)}</div></div>${right ? `<div class="card-v">${right(m)}</div>` : ''}</div>`).join('')}</div>` : '<div class="empty">Ninguém aqui.</div>';
  const S2 = (title, sub, body) => openSheet(`${sheetHead(title, sub)}${body}`, {});
  const ciOf = m => S.checkins.filter(x => x.member_id === m.id && x.date === d).map(x => x.time).sort().join(', ');
  const miss = m => `Oi, ${firstName(m.name)}! Sentimos sua falta no ${GYM} 💪 Bora treinar essa semana?`;
  if (k === 'all') return S2('Alunos ativos', plural(P.st.length, 'pessoa'), list(byName(P.st), m => `${c.has(m.id) ? '✅ Veio ' + dayTxt : '— Não veio ' + dayTxt} · ${lastTxt(m)}`));
  if (k === 'came') return S2(`Vieram ${dayTxt}`, plural(c.size, 'pessoa'), list(byName(P.st.filter(m => c.has(m.id))), m => `Aula das ${ciOf(m)}`));
  if (k === 'not') return S2(`Não vieram ${dayTxt}`, plural(P.st.length - c.size, 'pessoa'), list(P.st.filter(m => !c.has(m.id)).sort((a, b) => (lastCheckin(b.id) || '').localeCompare(lastCheckin(a.id) || '') || nameCmp(a, b)), lastTxt, m => waBtn(m, ciRemindText(m, d), 'Veio sem check-in?')) + '<p class="small muted" style="margin-top:10px">Veio e não fez check-in? Toque no botão para avisar no WhatsApp.</p>');
  if (k === 'reg') { const xs = regularsMissing(P, d, c); return S2(`Costumam vir ${weekdayOf(d) === 0 || weekdayOf(d) === 6 ? 'aos' : 'às'} ${WEEKDAYS[weekdayOf(d)].toLowerCase()}s`, `${plural(xs.length, 'pessoa')} sem check-in ${dayTxt}`, list(xs, lastTxt, m => waBtn(m, `Oi, ${firstName(m.name)}! Hoje tem treino no ${GYM}, bora? 💪 Faz o check-in no app pra garantir sua vaga.`, 'Chamar'))); }
  if (k === 'month0') { const xs = byName(P.st.filter(m => !P.monthCame.has(m.id))); return S2('Não vieram nenhuma vez no mês', plural(xs.length, 'pessoa'), list(xs, lastTxt, m => waBtn(m, miss(m), 'Chamar'))); }
  if (k === 'avg') { const rows = P.base.slice().reverse();
    return S2('Alunos por dia no mês', `Média ${num1(P.avg)} por dia${P.base.length < 2 ? '' : ` em ${plural(P.base.length, 'dia')} com aula`}`, rows.length ? `<div class="ktable-wrap"><table class="ktable"><thead><tr><th>Dia</th><th>Alunos</th></tr></thead><tbody>${rows.map(x => `<tr><td>${fmtShort(x.d).slice(0, 5)} · ${WEEKDAYS[weekdayOf(x.d)]}</td><td>${x.n}</td></tr>`).join('')}</tbody></table></div><p class="small" style="margin-top:10px">O dia de hoje entra na média só depois que acabar.</p>` : '<div class="empty">Ainda sem dias com aula no mês.</div>'); }
}
const plusMin = (hm, m) => { const [h, mi] = hm.split(':').map(Number), t = h * 60 + mi + m; return `${pad2(Math.floor(t / 60) % 24)}:${pad2(t % 60)}`; };
/** Quem costuma vir nesse dia da semana (2+ vezes nas últimas 4 semanas) e não marcou check-in no dia. */
function regularsMissing(P, d, c) {
  const prev = [7, 14, 21, 28].map(n => { const x = new Date(d + 'T12:00'); x.setDate(x.getDate() - n); return dstr(x); });
  return P.st.filter(m => !c.has(m.id) && prev.filter(pd => S.checkins.some(k => k.member_id === m.id && k.date === pd)).length >= 2)
    .sort((a, b) => nameCmp(a, b));
}
/** Raio-X do dia: aulas, quem já treinou x quem ainda vai, meta da média, comparação com a semana passada. */
function dayXray(P, d, c, off) {
  const slots = slotsFor(d); if (!slots.length) return '';
  const isToday = off === 0, hm = nowHM(), cis = S.checkins.filter(k => k.date === d && P.st.some(m => m.id === k.member_id));
  const st = s => !isToday ? (off < 0 ? 'done' : 'next') : plusMin(s.time, 60) <= hm ? 'done' : s.time <= hm ? 'now' : 'next';
  const doneIds = new Set(cis.filter(k => { const s = slots.find(x => x.time === k.time); return !s || st(s) !== 'next'; }).map(k => k.member_id));
  const later = c.size - doneIds.size;
  const wk = (() => { const x = new Date(d + 'T12:00'); x.setDate(x.getDate() - 7); return dstr(x); })(), wkN = P.came(wk).size;
  const reg = regularsMissing(P, d, c), avg = Math.round(P.avg), ins = [];
  if (isToday && later > 0) ins.push(['good', `✅ ${plural(doneIds.size, 'aluno já treinou', 'alunos já treinaram')} e ⏳ ${plural(later, 'marcou', 'marcaram')} check-in para as próximas aulas.`]);
  if (avg) ins.push(c.size >= avg ? ['good', `🔥 ${isToday ? 'Hoje já' : 'Nesse dia'} ${c.size === avg ? 'empatou com' : 'passou'} a média do mês (${avg} por dia).`]
    : ['idea', `🎯 ${avg - c.size === 1 ? (isToday ? 'Falta' : 'Faltou') : (isToday ? 'Faltam' : 'Faltaram')} ${plural(avg - c.size, 'aluno')} para chegar na média do mês (${avg} por dia).`]);
  if (wkN || c.size) { const df = c.size - wkN; ins.push([df >= 0 ? 'good' : 'warn', `📅 ${WEEKDAYS[weekdayOf(wk)]} passada (${fmtShort(wk).slice(0, 5)}) vieram ${wkN}. ${isToday ? 'Hoje, até agora' : 'Nesse dia'}: ${c.size} (${df > 0 ? '+' : ''}${df}).`]); }
  const lbl = { done: '✅ já foi', now: '🔴 agora', next: '⏳ vai começar' };
  return `<div class="group">📋 Raio-X ${isToday ? 'de hoje' : 'do dia'}</div>
    <div class="insights">${ins.map(([t, x]) => `<div class="ins ${t}">${esc(x)}</div>`).join('')}</div>
    ${reg.length ? `<button class="alert" data-act="fq-det" data-k="reg"><span class="cake">👀</span><span><b>${plural(reg.length, 'aluno costuma', 'alunos costumam')} vir ${weekdayOf(d) === 0 || weekdayOf(d) === 6 ? 'aos' : 'às'} ${WEEKDAYS[weekdayOf(d)].toLowerCase()}s e ${reg.length === 1 ? (isToday ? 'ainda não marcou' : 'não veio') : (isToday ? 'ainda não marcaram' : 'não vieram')}</b><br><span class="small">Toque para ver quem e chamar no WhatsApp</span></span><span class="spacer"></span>›</button>` : ''}
    <div class="ktable-wrap"><table class="ktable"><thead><tr><th>Aula</th><th>Check-ins</th>${isToday ? '<th>Situação</th>' : ''}</tr></thead><tbody>${slots.map(s => { const n = cis.filter(k => k.time === s.time).length;
      return `<tr><td>${esc(s.time)}</td><td>${n}${s.capacity ? `<span class="small"> / ${s.capacity}</span>` : ''}</td>${isToday ? `<td>${lbl[st(s)]}</td>` : ''}</tr>`; }).join('')}</tbody></table></div>`;
}
function presenceBlock() {
  const P = presenceData(), off = Number(S.fqDay || 0), d = (() => { const x = new Date(); x.setDate(x.getDate() + off); return dstr(x); })();
  const c = P.came(d), total = P.st.length, nc = total - c.size, pctv = total ? Math.round(c.size / total * 100) : 0;
  const label = off === 0 ? 'Hoje' : off === -1 ? 'Ontem' : off === 1 ? 'Amanhã' : WEEKDAYS[weekdayOf(d)];
  const avgPct = total ? Math.round(P.avg / total * 100) : 0;
  const W = 340, H = 130, top = 16, bot = 20, n = P.last14.length, gw = n ? W / n : W, bw = Math.min(16, gw * 0.6);
  const max = Math.max(1, ...P.last14.map(x => x.n), P.avg), y = v => top + (H - top - bot) * (1 - v / max);
  const chart = n ? `<svg class="kchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Alunos por dia">
      <line x1="0" x2="${W}" y1="${H - bot}" y2="${H - bot}" stroke="#2a2a2a"/>
      ${P.last14.map((x, i) => { const bx = gw * i + (gw - bw) / 2, yy = y(x.n), r = Math.min(4, (H - bot - yy) / 2), sel = x.d === d, o = dDiff(todayStr(), x.d);
        return `<g data-act="set" data-k="fqDay" data-v="${o}" style="cursor:pointer"><title>${fmtShort(x.d)}: ${x.n} alunos</title><rect x="${gw * i}" y="0" width="${gw}" height="${H}" fill="transparent"/>
        ${x.n ? `<path d="M${bx},${H - bot}V${yy + r}Q${bx},${yy} ${bx + r},${yy}H${bx + bw - r}Q${bx + bw},${yy} ${bx + bw},${yy + r}V${H - bot}Z" fill="${sel ? '#7fd8a8' : C_IN}"/>` : ''}
        ${x.n ? `<text x="${bx + bw / 2}" y="${yy - 4}" text-anchor="middle" class="kv">${x.n}</text>` : ''}
        <text x="${bx + bw / 2}" y="${H - 5}" text-anchor="middle" class="kl"${sel ? ' style="fill:#fff;font-weight:700"' : ''}>${x.d.slice(8)}</text></g>`; }).join('')}
      <line x1="0" x2="${W}" y1="${y(P.avg)}" y2="${y(P.avg)}" stroke="#a6a6a6" stroke-dasharray="4 4" stroke-width="1.5"/>
      <text x="${W - 2}" y="${y(P.avg) - 4}" text-anchor="end" class="kl">média ${num1(P.avg)}</text></svg>` : '';
  return `<div class="row" style="margin:4px 0 8px"><button class="btn sm ghost" data-act="set" data-k="fqDay" data-v="${off - 1}" aria-label="Dia anterior">‹</button>
      <div style="flex:1;text-align:center"><b>${label}</b><div class="small">${fmtDate(d)}</div></div>
      <button class="btn sm ghost" data-act="set" data-k="fqDay" data-v="${off + 1}" aria-label="Próximo dia"${off >= 1 ? ' disabled' : ''}>›</button></div>
    <div class="stats">
      ${fTile('all', total, 'Alunos ativos')}
      ${fTile('came', c.size, `${off > 0 || (off === 0 && futureToday()) ? 'Fizeram check-in' : 'Vieram'} · ${pctv}%`, C_IN)}
      ${fTile('not', nc, off > 0 ? 'Sem check-in' : 'Não vieram')}
      ${fTile('avg', num1(P.avg), `Média por dia no mês · ${avgPct}%`)}</div>
    ${P.monthCame.size < total ? `<button class="btn sm ghost" data-act="fq-det" data-k="month0" style="margin:-2px 0 10px">Ver quem não veio nenhuma vez no mês (${total - P.monthCame.size}) ›</button>` : ''}
    ${dayXray(P, d, c, off)}${cancelBlock(d)}
    ${P.best ? `<p class="small" style="margin:-4px 0 10px">Melhor dia do mês: <b>${fmtShort(P.best.d).slice(0, 5)} (${WEEKDAYS[weekdayOf(P.best.d)]})</b> com ${plural(P.best.n, 'aluno')}. ${P.monthCame.size} de ${total} alunos vieram pelo menos 1 vez no mês e ${total - P.monthCame.size} ainda não vieram.</p>` : ''}
    ${chart ? `<div class="group">Alunos por dia · últimos dias com aula</div><div class="kcard">${chart}</div><p class="small">Toque numa barra para ver o dia. A linha tracejada é a média do mês.</p>` : ''}`;
}

/** Quem fez check-in e depois desfez (no dia escolhido). Trocar de horário aparece separado. */
function cancelBlock(d) {
  const xs = S.checkin_cancels.filter(x => x.date === d).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  if (!xs.length) return `<div class="cancel-box">↩️ Desfizeram o check-in: <b>ninguém</b> neste dia 👍</div>`;
  const hm = ts => ts ? new Date(ts).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
  const rows = xs.map(x => { const m = memById(x.member_id); if (!m) return '';
    const now = S.checkins.find(c => c.member_id === x.member_id && c.date === d && c.time !== x.time);
    const tag = x.by_coach ? pill('eq', 'coach tirou') : now ? pill('blue', '🔄 mudou') : pill('down', '✕ desistiu');
    const what = x.by_coach ? `Coach tirou da aula das <b>${esc(x.time || '')}</b>` : now ? `Fez check-in às <b>${esc(x.time || '')}</b> → mudou para <b>${esc(now.time)}</b>` : `Desfez o check-in das <b>${esc(x.time || '')}</b> e não marcou outra aula`;
    return `<button class="card" data-act="ficha" data-id="${esc(m.id)}"><div class="card-main"><div class="card-t">${esc(m.name)}</div><div class="card-s">${what}</div><div class="card-s small muted">marcou às ${hm(x.checked_at)} · ${now && !x.by_coach ? 'mudou' : 'desfez'} às ${hm(x.created_at)}</div></div>${tag}</button>`; }).join('');
  const quit = xs.filter(x => !x.by_coach && !S.checkins.some(c => c.member_id === x.member_id && c.date === d && c.time !== x.time)).length;
  return `<details class="cancel-box"${quit ? ' open' : ''}><summary>↩️ Desfizeram o check-in <b>${xs.length}</b>${quit ? ` · ${plural(quit, 'desistiu', 'desistiram')}` : ''}${xs.length - quit ? ` · ${xs.length - quit} ${xs.length - quit === 1 ? 'mudou' : 'mudaram'}` : ''}</summary><div class="list" style="margin-top:8px">${rows}</div></details>`;
}
/** Presença: dias com aula no box (pelos horários + dias especiais) x dias que a pessoa veio. Conta a partir do 1º check-in dela. */
function presence(mid, from, to) {
  const own = [...new Set(S.checkins.filter(c => c.member_id === mid && c.date <= to).map(c => c.date))].sort();
  const start = [from, own[0] || to].sort().pop(), set = new Set(own.filter(d => d >= from));
  let days = 0; for (let d = new Date(start + 'T12:00'); dstr(d) <= to; d.setDate(d.getDate() + 1)) { const ds = dstr(d); if (slotsFor(ds).length || set.has(ds)) days++; }
  const came = set.size, pct = days ? Math.min(100, Math.round(came / days * 100)) : 0;
  return { days, came, miss: Math.max(0, days - came), pct };
}
const presMsg = p => !p.days ? '' : p.pct >= 75 ? '🔥 Mandando muito bem!' : p.pct >= 50 ? '💪 Bom ritmo. Dá para vir mais!' : p.pct >= 25 ? '⚠️ Você está faltando bastante. Bora voltar!' : '🆘 Sentimos sua falta! Cada treino conta.';
function presenceCard(mid, own) {
  const t = todayStr(), m = presence(mid, t.slice(0, 7) + '-01', t), y = presence(mid, t.slice(0, 4) + '-01-01', t);
  const row = (lb, p) => `<div class="pres-row"><div class="pres-l"><b>${lb}</b><span>${p.days ? `${own ? 'Você veio' : 'Veio'} <b>${p.came}</b> de <b>${p.days}</b> aulas` : 'Sem aulas ainda'}</span></div>
    <div class="pres-bar"><i style="width:${p.pct}%"></i></div><div class="pres-n"><span>${p.pct}%</span>${p.miss ? `<small>${plural(p.miss, 'falta', 'faltas')}</small>` : '<small>nenhuma falta</small>'}</div></div>`;
  return `<div class="pres-card"><div class="small muted">📊 ${own ? 'Sua presença' : 'Presença'} no ${esc(GYM)}</div>${row(`${MESES_LONGOS[+t.slice(5, 7) - 1][0].toUpperCase()}${MESES_LONGOS[+t.slice(5, 7) - 1].slice(1)}`, m)}${row(`Ano de ${t.slice(0, 4)}`, y)}
    ${own && m.days ? `<div class="pres-msg">${presMsg(m)}</div>` : ''}</div>`;
}
/** Ranking de frequência do coach: quem mais vem e quem menos vem (mês ou ano). */
function freqRankList() {
  const t = todayStr(), yr = S.fqP === 'ano', from = yr ? t.slice(0, 4) + '-01-01' : t.slice(0, 7) + '-01', low = S.fqDir === 'low';
  const rows = S.members.filter(m => m.active && !m.is_admin).map(m => ({ m, ...presence(m.id, from, t) }));
  rows.sort((a, b) => low ? a.came - b.came || a.pct - b.pct || nameCmp(a.m, b.m) : b.came - a.came || b.pct - a.pct || nameCmp(a.m, b.m));
  const max = Math.max(1, ...rows.map(r => r.came));
  let h = `${seg('fqDir', [['', '🔥 Quem mais vem'], ['low', '🧊 Quem menos vem']])}<div class="ch-rk">${seg('fqP', [['', 'Este mês'], ['ano', 'No ano']])}</div>`;
  h += `<div class="list">${rows.slice(0, S.fqAll ? rows.length : 10).map((r, i) => `<button class="card fq-row" data-act="freq-member" data-id="${esc(r.m.id)}"><span class="idx">${!low && i < 3 && r.came ? MEDAL[i] : i + 1}</span>
    <div class="card-main"><div class="card-t">${esc(r.m.name)}</div><div class="fq-bar"><i class="${low ? 'low' : ''}" style="width:${r.came / max * 100}%"></i></div><div class="card-s">${r.came} de ${r.days} aulas · ${plural(r.miss, 'falta', 'faltas')}</div></div>
    <div class="card-v"><div class="num">${r.pct}%</div></div></button>`).join('')}</div>`;
  if (rows.length > 10) h += `<button class="btn wide ghost" data-act="set" data-k="fqAll" data-v="${S.fqAll ? '' : '1'}">${S.fqAll ? 'Mostrar só 10' : `Ver todos (${rows.length})`}</button>`;
  return h;
}
/** Comparação de check-ins: este mês (até hoje) x mês passado x retrasado, no total e em cada aula. */
function kpiBlock() {
  const t = todayStr(), ms = [0, -1, -2].map(o => { const d = new Date(t.slice(0, 7) + '-01T12:00'); d.setMonth(d.getMonth() + o); const k = dstr(d).slice(0, 7), last = new Date(+k.slice(0, 4), +k.slice(5, 7), 0).getDate();
    const to = o === 0 ? t : `${k}-${pad2(last)}`; return { k, o, name: MESES[+k.slice(5, 7) - 1], cis: S.checkins.filter(c => c.date >= k + '-01' && c.date <= to) }; });
  const maxT = Math.max(1, ...ms.map(m => m.cis.length));
  let h = `<div class="kpi-tot">${ms.map(m => `<div class="kt${m.o === 0 ? ' now' : ''}"><div class="kt-n">${m.cis.length}</div><div class="kt-bar"><i style="height:${Math.max(4, m.cis.length / maxT * 100)}%"></i></div><div class="kt-l">${m.name}${m.o === 0 ? '<small>até hoje</small>' : ''}</div></div>`).join('')}</div>
    <p class="small muted center">✅ Check-ins por mês</p>`;
  const times = [...new Set([...S.class_slots.map(x => x.time), ...ms.flatMap(m => m.cis.map(c => c.time))])].filter(Boolean).sort();
  const cnt = (m, time) => m.cis.filter(c => c.time === time).length, colMax = ms.map(m => Math.max(1, ...times.map(x => cnt(m, x))));
  const rows = times.map(time => ({ time, v: ms.map(m => cnt(m, time)) })).filter(r => r.v.some(Boolean));
  if (!rows.length) return h;
  h += `<div class="group">⏰ Check-ins em cada aula</div><table class="kt-table"><thead><tr><th>Aula</th>${ms.map(m => `<th${m.o === 0 ? ' class="now"' : ''}>${m.name}${m.o === 0 ? '*' : ''}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(r => `<tr><td class="kt-time">${esc(r.time)}</td>${r.v.map((v, i) => `<td><span class="heat${v === colMax[i] && v ? ' top' : ''}" style="--a:${Math.round(v / colMax[i] * 60)}%">${v || '–'}</span></td>`).join('')}</tr>`).join('')}</tbody></table>
    <p class="small muted">* ${ms[0].name} até hoje. 🟡 = aula mais cheia do mês. Quanto mais forte a cor, mais check-ins.</p>`;
  return h;
}
function freqRanking() {
  const tab = S.fqTab || '', alerts = awayList(true);
  let h = `<div class="fq-tabs">${seg('fqTab', [['', '📅 Dia'], ['mes', '📊 Mês'], ['rank', '🏆 Ranking']])}</div>`;
  if (tab === 'mes') return h + kpiBlock();
  if (tab === 'rank') return h + freqRankList();
  return h + `${presenceBlock()}
    <div class="group">Atenção · sem vir há ${ALERT_DAYS} dias ou mais</div>
    ${alerts.length ? `<div class="list">${awayRows(alerts)}</div><p class="small">“Já falei” tira o aluno do alerta por ${SNOOZE_DAYS} dias. Se ele continuar sem vir, o alerta volta.</p>` : '<div class="empty">Ninguém sumido. Todos treinaram nos últimos dias. 💪</div>'}`;
}
function sheetFreq(m) {
  S.freqMonth = 0;
  const last = lastCheckin(m.id), wa = waLink(m, missMsg({ m, last, days: last ? daysSince(last) : 0 }));
  openSheet(`${sheetHead(esc(m.name), 'Frequência (cada check-in conta como um treino)')}<div class="row" style="gap:8px;margin-bottom:14px">${wa ? `<a class="btn sm wa" href="${esc(wa)}" target="_blank" rel="noopener">Chamar no WhatsApp</a>` : ''}<button class="btn sm ghost" data-act="ficha" data-id="${esc(m.id)}">👤 Ver ficha</button></div><div id="freqbox">${freqHTML(m.id, false)}</div>`, { member: m, freq: true });
}

/** Resumo de um dia para o coach: "7 aulas", "Só 09:00", "Sem aula (domingo)", "😴 Sem aula · recado". */
function dayLine(ds) {
  const sl = slotsFor(ds), off = dayOff(ds), xs = xcpOf(ds), cut = xs.filter(x => x.kind === 'closed' && x.time), ex = xs.filter(x => x.kind === 'extra');
  if (off) return { ic: '😴', t: 'Sem aula', s: off.note || 'você fechou este dia', mark: true };
  if (!sl.length) return { ic: '💤', t: 'Sem aula', s: weekdayOf(ds) === 0 ? 'domingo' : 'sem horário fixo' };
  const parts = [sl.length <= 3 ? `Só ${sl.map(x => x.time).join(', ')}` : plural(sl.length, 'aula')];
  if (ex.length) parts.push(`🆕 extra ${ex.map(x => x.time).join(', ')}`); if (cut.length) parts.push(`⏰ sem ${cut.map(x => x.time).join(', ')}`);
  return { ic: ex.length || cut.length ? '✏️' : '✅', t: parts[0], s: parts.slice(1).join(' · '), mark: !!(ex.length || cut.length) };
}
/** O que o aluno vê no app nesse dia (e a notificação). */
function studentPreview(ds) {
  const sl = slotsFor(ds), tm = addDays(-1), eve = !!S.app_settings[0]?.notify_eve;
  const app = sl.length ? `<div class="pv-slots">${sl.map(x => `<span class="chip">${x.extra ? '🆕 ' : ''}${esc(x.time)}</span>`).join('')}</div>` : noClassBox(ds).replace(/(Hoje|Amanhã)( não tem aula)/, `${WD_SHORT[weekdayOf(ds)]}, ${fmtShort(ds).slice(0, 5)}$2`);
  const off = dayOff(ds), when = off?.notify ? 'Enviada na hora em que você fechou o dia' : eve ? 'Chega no celular no dia anterior, ao meio-dia' : 'Aviso na véspera desligado';
  const notif = !sl.length && (off?.notify || eve) ? `<div class="pv-h" style="margin-top:12px">🔔 Notificação no celular</div><div class="notif-mock"><img src="icons/icon-192.png" alt=""><div><b>😴 ${off?.notify && ds === todayStr() ? 'Hoje' : off?.notify && ds !== addDays(1) ? `Dia ${fmtShort(ds).slice(0, 5)}` : 'Amanhã'} não tem aula</b><div>${esc(off?.note || 'Descanse e volte com tudo 💪')}</div></div></div><div class="small pv-n">${when}.</div>`
    : !sl.length ? `<div class="small pv-n">🔔 ${when}.</div>` : '';
  return `<div class="pv"><div class="pv-h">👀 O que o aluno vê no app</div>${app}${notif}</div>`;
}
function sheetDay(ds) {
  const sl = slotsFor(ds), off = dayOff(ds), xs = xcpOf(ds), base = S.class_slots.filter(x => x.weekday === weekdayOf(ds)).sort((a, b) => a.time.localeCompare(b.time));
  const cut = new Set(xs.filter(x => x.kind === 'closed' && x.time).map(x => x.time)), soon = ds === todayStr() || (ds === addDays(1) && new Date().getHours() >= 12);
  let h = `<button class="linkbtn small" data-act="slots" style="margin-bottom:6px">‹ Todos os dias</button>${sheetHead(`${WEEKDAYS[weekdayOf(ds)]}, ${fmtShort(ds).slice(0, 5)}`, ds === todayStr() ? 'hoje' : ds === addDays(1) ? 'amanhã' : '')}${studentPreview(ds)}`;
  if (off) h += `<button class="btn wide" data-act="xcp-del" data-id="${esc(off.id)}" data-d="${ds}">✅ Vai ter aula normal (desfazer)</button>`;
  else {
    if (base.length) h += `<div class="group">Aulas deste dia <span class="small muted">· toque para cancelar só esse horário</span></div><div class="chips">${base.map(x => { const c = xs.find(y => y.kind === 'closed' && y.time === x.time);
      return c ? `<button class="chip off" data-act="xcp-del" data-id="${esc(c.id)}" data-d="${ds}">⏰ ${esc(x.time)} cancelada · desfazer</button>` : `<button class="chip" data-act="xcp-cut" data-d="${ds}" data-t="${esc(x.time)}">${esc(x.time)} ✕</button>`; }).join('')}</div>`;
    const ex = xs.filter(x => x.kind === 'extra');
    if (ex.length) h += `<div class="group">Aula extra</div><div class="chips">${ex.map(x => `<button class="chip extra" data-act="xcp-del" data-id="${esc(x.id)}" data-d="${ds}">🆕 ${esc(x.time)} · tirar</button>`).join('')}</div>`;
    h += `<form data-form="xcp" class="xcp-f" novalidate><input type="hidden" name="date" value="${ds}"><input type="hidden" name="kind" value="extra">
      <div class="row" style="gap:8px;align-items:flex-end"><label class="f" style="flex:1;margin:0">🆕 Abrir aula neste dia<input type="time" name="time" required></label><button class="btn">Abrir</button></div></form>`;
    if (sl.length) h += `<form data-form="xcp" class="xcp-f off" novalidate><input type="hidden" name="date" value="${ds}"><input type="hidden" name="kind" value="off">
      <div class="group">😴 Não vai ter aula neste dia?</div>
      <label class="f">Recado para os alunos (opcional)<input name="note" placeholder="ex.: Feriado · Time competindo 🏆" maxlength="90"></label>
      ${soon ? '<label class="check"><input type="checkbox" name="notify" checked> 🔔 Avisar os alunos agora no celular</label>' : '<p class="small muted">🔔 Os alunos recebem o aviso no dia anterior, ao meio-dia.</p>'}
      <button class="btn wide danger">😴 Fechar este dia</button></form>`;
  }
  openSheet(h, { day: ds });
}
function sheetSlots() {
  const byDay = [1, 2, 3, 4, 5, 6, 0].map(wd => ({ wd, slots: S.class_slots.filter(s => s.weekday === wd).sort((a, b) => a.time.localeCompare(b.time)) }));
  const eve = !!S.app_settings[0]?.notify_eve, days = Array.from({ length: 21 }, (_, i) => addDays(i));
  openSheet(`${sheetHead('📅 Aulas dos próximos dias', 'Toque num dia para fechar, cancelar um horário ou abrir aula (ex.: um domingo). Lá você vê o que o aluno vai ver.')}
    <div class="list day-list">${days.map(ds => { const l = dayLine(ds); return `<button class="card${l.mark ? ' mark' : ''}${l.ic === '💤' ? ' rest' : ''}" data-act="day-open" data-d="${ds}"><span class="day-d"><b>${+ds.slice(8)}</b><small>${ds === todayStr() ? 'hoje' : WD_SHORT[weekdayOf(ds)]}</small></span>
      <div class="card-main"><div class="card-t">${l.ic} ${esc(l.t)}</div>${l.s ? `<div class="card-s">${esc(l.s)}</div>` : ''}</div><span class="chev">›</span></button>`; }).join('')}</div>
    <button class="toggle-row" data-act="eve-toggle"><span><b>🔔 Aviso "amanhã não tem aula"</b><br><span class="small muted">Vai para os alunos ao meio-dia do dia anterior. Também avisa "Amanhã só tem aula às 09:00" (sábado).</span></span><span class="switch${eve ? ' on' : ''}"><i></i></span></button>
    <details class="moves" style="margin-top:14px"><summary><span>🕒 Horários fixos da semana</span><small>mudam toda semana; para um dia só, use a lista acima</small></summary>
    ${byDay.map(d => `<div class="group" style="margin-top:12px">${WEEKDAYS[d.wd]}</div><div class="chips">${d.slots.length ? d.slots.map(s => `<span class="chip">${esc(s.time)}${s.capacity ? ` · ${esc(s.capacity)} vagas` : ''} <button class="x" data-act="slot-del" data-id="${esc(s.id)}" aria-label="Remover">✕</button></span>`).join('') : '<span class="small">Sem aula</span>'}</div>`).join('')}
    <form data-form="slot" style="margin-top:18px">
      <div class="two"><label class="f">Dia<select name="weekday">${[1, 2, 3, 4, 5, 6, 0].map(wd => `<option value="${wd}">${WEEKDAYS[wd]}</option>`).join('')}<option value="weekdays">Segunda a sexta</option></select></label>
      <label class="f">Horário<input type="time" name="time" required></label></div>
      <label class="f">Vagas (opcional)<input name="capacity" inputmode="numeric" placeholder="Sem limite"></label>
      <button class="btn wide">Adicionar horário fixo</button>
    </form></details>`, {});
}

function wodView(id) {
  const w = wodById(id); if (!w || (!coach() && !canSeeWod(w.date))) { S.view = null; return wodsView(); }
  const rs = S.wod_results.filter(r => r.wod_id === id && sexOk(r.member_id)).sort(wodSort(w));
  return `${back()}<h1 class="h1">${esc(w.title)}</h1><p class="sub">${fmtDate(w.date)} · ${esc(wodKind(w))}${w.cap_minutes ? ' · cap ' + esc(w.cap_minutes) + ' min' : ''}</p>
    ${w.description ? `<div class="invite" style="white-space:pre-wrap">${esc(w.description)}</div>` : ''}${wodPhoto(w)}
    <div class="row" style="margin-bottom:16px"><button class="btn sm" data-act="admin-wod-result" data-id="${esc(id)}">+ Lançar para aluno</button>
    <button class="btn sm ghost" data-act="edit-wod" data-id="${esc(id)}">Editar</button></div>${sexChips()}
    ${rs.length ? rs.map((r, i) => { const sc = wodScore(w, r); return `<div class="rank"><div class="pos">${i + 1}</div>
      <button data-act="edit-wod-result" data-id="${esc(r.id)}"><div class="card-t">${esc(memById(r.member_id)?.name || '—')}${tm(r.member_id)}</div>
      <div class="row" style="gap:6px;margin-top:3px">${w.score_type === 'feito' ? '' : pill(r.rx ? 'blue' : 'eq', r.rx ? 'RX' : 'Scaled')}${askFin(w) ? pill(r.finished ? 'up' : 'down', r.finished ? (w.score_type === 'tempo' ? 'Fechou no cap' : 'Fechou') : 'Não fechou') : ''}${r.partners ? `<span class="small">👥 com ${esc(r.partners)}</span>` : ''}${score2Txt(w, r) ? `<span class="small">⏱️ ${esc(score2Txt(w, r))}</span>` : ''}</div></button>
      <div class="num">${esc(sc.v)} <span class="small">${esc(sc.u)}</span>${coach() ? `<div class="sc-acts"><button class="sc-act" data-act="edit-wod-result" data-id="${esc(r.id)}">✏️ Editar</button><button class="sc-act del" data-act="del-wod-score" data-id="${esc(r.id)}">🗑 Excluir</button></div>` : ''}</div></div>`; }).join('') : '<div class="empty">Ninguém lançou score ainda.</div>'}
    ${(() => { const sk = S.wod_skips.filter(x => x.wod_id === id && sexOk(x.member_id)); return sk.length ? `<div class="group">🙅 Não fizeram este treino (${sk.length})</div><div class="list">${sk.map(x => `<div class="card"><div class="card-main"><button class="lnk card-t" data-act="open-member" data-id="${esc(x.member_id)}" style="padding:0;text-align:left">${esc(memById(x.member_id)?.name || '—')}</button><div class="card-s">${esc(skipTxt(x.reason))}${x.note ? ' · “' + esc(x.note) + '”' : ''}</div></div></div>`).join('')}</div>` : ''; })()}`;
}


/* ---- progresso do aluno nos treinos ---- */
/** Recado sempre positivo: cansaço é normal e faz parte da evolução. */
function feelMsg(feels, rpeAvg) {
  const tired = feels.filter(x => feelHard(x.r.feel)).length, good = feels.filter(x => feelGood(x.r.feel)).length;
  if (tired >= Math.ceil(feels.length / 2)) return '😮‍💨 Muitos treinos puxados ultimamente? É normal sentir cansaço: é o corpo se adaptando ao treino. Capriche no sono, na alimentação e na água, e conte para o coach como você está. A evolução vem com constância. 💪';
  if (rpeAvg != null && rpeAvg >= 8) return '🔥 Você está treinando forte! Lembre que o descanso também faz parte do treino.';
  if (good >= Math.ceil(feels.length / 2)) return '🔥 Você está se sentindo bem nos treinos. Bora manter a constância!';
  return 'Cansaço depois do treino é normal: é o sinal de que você está trabalhando. O que conta é a constância. 💪';
}
const FEEL = { 4: ['🔥', 'Voando'], 3: ['🙂', 'Me sentindo bem'], 2: ['😐', 'Normal'], 1: ['😵', 'Hoje tô morto'], 5: ['💀', 'Me destruiu'], 6: ['🤢', 'Vontade de vomitar'], 7: ['🤮', 'Passei mal, mas amanhã eu volto'] };
const FEEL_ORD = [4, 3, 2, 1, 5, 6, 7], FEEL_PICK = [4, 3, 1, 5, 6, 7]; // 2 (Normal) é antigo: só aparece em scores que já tinham
const feelGood = k => k === 3 || k === 4, feelHard = k => k === 1 || k >= 5;
const normTxt = x => String(x || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const GENERIC_TITLES = new Set(['', 'treino', 'treino do dia', 'wod', 'wod do dia']);
/** Outros treinos iguais: mesma descrição escrita, ou mesmo nome (ex.: "Fran"), e mesmo tipo de score. */
function sameWods(w) {
  const d = normTxt(w.description), t = normTxt(w.title);
  if (w.score_type === 'feito') return [];
  return S.wods.filter(x => x.id !== w.id && x.score_type === w.score_type &&
    ((d.length >= 15 && normTxt(x.description) === d) || (!GENERIC_TITLES.has(t) && t.length > 2 && normTxt(x.title) === t)));
}
/** >0 se o resultado a é melhor que b. */
function scoreCmp(w, a, b) {
  if (w.score_type === 'tempo') { if (a.finished !== b.finished) return a.finished ? 1 : -1; return a.finished ? b.value - a.value : a.value - b.value; }
  return a.value - b.value;
}
function scoreDelta(w, a, b) {
  const c = scoreCmp(w, a, b); if (!c) return { tone: 'eq', txt: 'Igual à última vez' };
  const better = c > 0, both = w.score_type !== 'tempo' || a.finished === b.finished;
  let amt = '';
  if (both && w.score_type !== 'rounds') { const diff = Math.abs(a.value - b.value); amt = w.score_type === 'tempo' && a.finished ? ` ${fmtVal('tempo', diff)} min` : ` ${fmtVal(w.score_type === 'tempo' ? 'reps' : w.score_type, diff)} ${w.score_type === 'tempo' ? 'reps' : unitSuf(w.score_type)}`; }
  if (w.score_type === 'tempo' && a.finished !== b.finished) amt = a.finished ? ' (agora fechou no cap!)' : '';
  return better ? { tone: 'up', txt: `Melhorou${amt}` } : { tone: 'down', txt: 'Dia mais pesado, faz parte' };
}
/** Histórico do aluno neste treino (e nos iguais), do mais novo para o mais velho. */
function sameHistory(w, mid) {
  return [w, ...sameWods(w)].map(x => ({ w: x, r: S.wod_results.find(r => r.wod_id === x.id && r.member_id === mid) })).filter(x => x.r).sort((a, b) => b.w.date.localeCompare(a.w.date));
}
/* ---- Análise dos treinos (coach): quais movimentos apareceram na semana, no mês e no ano ---- */
const WA_CATS = [
  ['lpo', '🏋️', 'LPO (levantamento olímpico)', [
    ['Clean & jerk', /\bclean (?:and |e )?jerk\b|\bc ?j\b|\barremesso\b/],
    ['Power snatch', /\b(?:p|power) snatch\b/],
    ['Hang snatch', /\b(?:h|hang) (?:power )?snatch\b/],
    ['Snatch com halter / KB', /\bsnatch (?:uni|alt|db|kb|unilateral)\b|\b(?:db|kb|dumbbell) snatch\b/],
    ['Snatch (arranco)', /\b(?:squat |full )?snatch\b|\barranco\b/],
    ['Power clean', /\b(?:p|power) clean\b/],
    ['Hang clean', /\b(?:h|hang) (?:power |squat )?clean\b/],
    ['Clean', /\b(?:squat |full )?clean\b/],
    ['Cluster', /\bclusters?\b/],
    ['Jerk / push jerk', /\b(?:push |split )?jerk\b/],
    ['Shoulder to overhead', /\bs ?t ?o ?h\b|\bshoulder to overhead\b/]]],
  ['agacha', '🦵', 'Agachamento', [
    ['Thruster', /\bthru?s?ters?\b/],
    ['Wall ball', /\bwall ?balls?\b|\bbola na parede\b/],
    ['Front squat', /\b(?:f|front) squats?\b|\bagachamento (?:frontal|pela frente|front)\b/],
    ['Back squat', /\b(?:b|back) squats?\b|\bagachamento (?:com barra|(?:nas )?costas|traseiro|back)\b|(?:\d+ pct\b|\d+ ?rm\b|\bkg\b|\blbs?\b).*\bagachamentos?\b(?! (?:livre|air|com salto))|\bagachamentos?\b(?! (?:livre|air|com salto|goblet|taca|frontal|sumo|com kb|com halter|com db))\W.*(?:\d+ pct\b|\d+ ?rm\b|\bkg\b|\bpesado\b)/],
    ['Overhead squat', /\bohs\b|\boverhead squats?\b|\bagachamento (?:overhead|acima da cabeca|com barra acima)\b/],
    ['Goblet / taça', /(?:\bagachamentos? (?:com |no |na )?)?\bg(?:o|lo|ol)b+l?et(?: squats?)?\b|(?:\bagachamentos? (?:com |no |na )?)?\btaca\b/],
    ['Agacha e salta', /\bagacha e salta\b|\bjump squats?\b|\bsquat jumps?\b/],
    ['Pistol', /\bpistols?\b/],
    ['Agachamento livre', /\bagacha\w*\b|\bair squats?\b|\bsquats?\b/]]],
  ['pernas', '🦿', 'Pernas e posterior', [
    ['Búlgaro', /\bbulgaros?\b/],
    ['Afundo / avanço / lunge', /\bafundos?\b|\bavancos?\b|\blunges?\b|\bpassadas?\b/],
    ['Stiff / levantamento terra', /\bstiff\b|\bterra\b|\brdl\b|(?<!sumo )\bdeadlifts?\b(?! high)/],
    ['Elevação pélvica', /\belevacao pelvica\b|\bhip thrusts?\b/],
    ['Kettlebell swing', /\bswings?\b|\bbalancos?\b/],
    ['Box jump / subida na caixa', /\bbox jumps?\b|\bjump\b|\bsubida na (?:cx|caixa)\b|\bstep ?ups?\b|\bsaltos? n[ao] (?:caixa|caixote|cx)\b/],
    ['Cadeirinha', /\bcadeirinha\b|\bwall sit\b/],
    ['Panturrilha', /\bpanturrilhas?\b/]]],
  ['gin', '🤸', 'Ginástica', [
    ['Bar muscle-up', /\bbmu\b|\bbar (?:muscle ?ups?|mu)\b/],
    ['Ring muscle-up', /\b(?:ring )?muscle ?ups?\b|\brmu\b/],
    ['Chest to bar', /\bc2b\b|\bchest to bar\b|\bpeito na barra\b/],
    ['Toes to bar', /\bt2b\b|\btoes? to bar\b|\bpes? na barra\b/],
    ['Pull-up', /\bpull ?ups?\b|\bbarra fixa\b|(?:^|\s)\d+ (?:barras|puxadas? na barra)\b/],
    ['HSPU', /\bhspu\b|\bhandstand push ?ups?\b|\bflex(?:ao|oes)(?: de braco)? (?:na |em )?parada de maos?\b|\bflex(?:ao|oes) invertidas?\b/],
    ['Flexão / push-up', /\bflex(?:ao|oes)\b|\bpush ?ups?\b/],
    ['Burpee', /\bburpees?\b/],
    ['Double under', /\bd ?u\b|\bdouble unders?\b|\bcorda dupla\b|\bduplos?\b/],
    ['Single under', /\bs ?u\b|\bsingle unders?\b|\bpular corda\b/],
    ['Rope climb (corda)', /\brope climbs?\b|\bsubida na corda\b|\bcorda\b/],
    ['Dips no banco', /\b(?:bench )?dips? (?:no |de |em )?(?:banco|caixa|cx|bench)\b|\bbench dips?\b|\btriceps (?:no )?banco\b|\bmergulho(?: no banco)?\b/],
    ['Dips na paralela', /\b(?:ring )?dips?\b|\bparalelas?\b/],
    ['TRX', /\btrx\b/]]],
  ['forca', '💪', 'Força e acessórios', [
    ['SDHP', /\bs ?d ?h ?p\b|\bsumo deadlift high pull\b/],
    ['Push press', /\bpush press\b|\bdesenvolvimento com impulso\b/],
    ['Shoulder press', /\bs ?h?oulder press\b|\bdesenvolvimento\b/],
    ['Devil press', /\bdevil press\b/],
    ['Supino', /\bsupino\b|\bbench press\b/],
    ['Remada', /\bremadas?\b|\bring rows?\b|\bbent over rows?\b/],
    ['Rosca / bíceps', /\broscas?\b|\bmartelo\b|\bbiceps\b/],
    ['Tríceps', /\bfrances\b|\btesta\b|\bcoice\b|\btriceps\b/],
    ['Crucifixo', /\bcrucifixo\b/],
    ['Farmer carry', /\bfarm(?:er)?s? carry\b|\bfarmer\b/]]],
  ['core', '🧘', 'Core e abdominal', [
    ['Abdominal', /\babs\b|\babdominal\w*\b|\bcanivetes?\b|\bsit ?ups?\b|\bghd\b/],
    ['Prancha', /\bpranchas?\b|\bplanks?\b/],
    ['Superman', /\bsuperman\b/],
    ['Escalador', /\bescalador\b|\bmountain climbers?\b/]]],
  ['cardio', '🏃', 'Cardio', [
    ['Remo', /\bremo\b|(?<!\bring |\bover |\bbent over |\bupright )\brow(?:ing|er)?\b/],
    ['Bike', /\bbike\b|\bassault\b|\becho\b/],
    ['Ski', /\bski\b/],
    ['Corrida', /\bcorrida\b|\bcorrer\b|\bruns?\b|\brunning\b/]]]];
const WA_WARM = /\b(?:aquecimento|warm ?up|mobilidade)\b/, WA_MAIN = /\b(?:wod|treino principal|for ?time|amrap|emom|tabat\w*|hohoho)\b/;
const WA_MULT = /(?:^|\s)(\d{1,2}) ?(?:rounds?|x|vezes|series)\b/, WA_RESET = /^_{3,}|^-{3,}/;
/** Lê o texto do treino linha a linha (sem o aquecimento) e diz quais movimentos apareceram e quantos metros de corrida/remo/bike. */
const WA_NOREPS = new Set(['cardio', 'pernas|Cadeirinha', 'core|Prancha', 'forca|Farmer carry']);
/** Movimentos (e o segmento de texto) que aparecem num pedaço da linha. */
function waMatch(s) {
  const out = [];
  for (const [ck, , , subs] of WA_CATS) {
    let t = ' ' + s + ' ';
    for (const [lab, re] of subs) if (re.test(t)) { out.push(ck + '|' + lab); t = t.replace(new RegExp(re.source, 'g'), ' '); }
  }
  return out;
}
function wodMoves(w) {
  const lines = String(w.description || '').split(/\n/), hit = {}, dist = { Corrida: 0, Remo: 0, Bike: 0, Ski: 0 }, reps = {};
  let warm = false, mult = 1, item = false, scheme = 0, wt = '';
  for (const raw of lines) {
    const s = normTxt(raw.replace(/%/g, ' pct ')); if (!s) { if (item) { mult = 1; scheme = 0; item = false; } continue; }
    if (WA_WARM.test(s)) { warm = !WA_MAIN.test(s); mult = 1; scheme = 0; wt += s + ' '; continue; }
    if (WA_MAIN.test(s) || WA_RESET.test(raw.trim())) { warm = false; mult = 1; scheme = 0; }
    if (warm) { wt += s + ' '; continue; }
    const m = s.match(WA_MULT), sc = raw.match(/^\s*\d+(?:\s*[-–]\s*\d+)+/);
    if (m) { mult = Math.max(1, +m[1]); scheme = 0; item = false; }
    else if (sc) { scheme = sc[0].split(/[-–]/).reduce((a, x) => a + (+x || 0), 0); mult = 1; item = false; }
    else item = true;
    waMatch(s).forEach(k => (hit[k] ||= []).push(raw.trim()));
    // repetições: número no começo do pedaço (ou o esquema 21-15-9 do bloco) × rounds
    if (!sc) raw.split('+').forEach(part => {
      const ns = normTxt(part.replace(/%/g, ' pct ').replace(/^[\s•*·\-–]*(?:min(?:uto)?\s*\d+\s*[:\-–]\s*)/i, ''));
      const lm = ns.match(/^(\d+)(?!(?:m|km|min|mim|s|seg|kg|cal|lb)\b)(?! (?:km|min|mim|seg|kg|cal|lb)\b)\b/), n = lm ? +lm[1] : scheme;
      if (n > 0 && n <= 1000) waMatch(ns).filter(k => !WA_NOREPS.has(k) && !WA_NOREPS.has(k.split('|')[0])).forEach(k => { reps[k] = (reps[k] || 0) + n * mult; });
    });
    const dm = raw.toLowerCase().match(/(\d+(?:[.,]\d+)?)\s*(km|m)\b/);
    if (dm) {
      let v = Number(dm[1].replace(/\.(\d{3})$/, '$1').replace(',', '.')); if (dm[2] === 'km') v *= 1000;
      const k = /\bremo\b|\brow/.test(s) ? 'Remo' : /\bbike|assault|echo\b/.test(s) ? 'Bike' : /\bski\b/.test(s) ? 'Ski' : /carry|farmer/.test(s) ? null : 'Corrida';
      if (k && v >= 50 && v <= 42195) { dist[k] += v * mult; const hk = 'cardio|' + k; if (!(hit[hk] ||= []).includes(raw.trim())) hit[hk].push(raw.trim()); }
    }
  }
  return { hit, dist, reps, warm: wt };
}
const waCache = new Map();
/** Movimentos do treino; treino sem texto reconhecível (ex.: "Replay Murph") usa o treino igual de antes. */
function waOf(w) {
  const k = w.id + '|' + (w.description || '') + '|' + (w.title || ''); if (waCache.has(k)) return waCache.get(k);
  let r = wodMoves(w), from = null;
  if (!Object.keys(r.hit).length) { const o = sameWods(w).map(x => ({ x, r: wodMoves(x) })).find(y => Object.keys(y.r.hit).length); if (o) { r = o.r; from = o.x; } }
  const out = { ...r, from }; waCache.set(k, out); return out;
}
const MES_LONGO = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
function waRange(per, off) {
  const t = todayStr();
  if (per === 'mes') { const d = new Date(t.slice(0, 8) + '01T12:00'); d.setMonth(d.getMonth() + off); const a = dstr(d); d.setMonth(d.getMonth() + 1); d.setDate(0); return [a, dstr(d), `${MES_LONGO[+a.slice(5, 7) - 1]} de ${a.slice(0, 4)}`]; }
  if (per === 'ano') { const y = +t.slice(0, 4) + off; return [`${y}-01-01`, `${y}-12-31`, String(y)]; }
  const d = new Date(t + 'T12:00'), mon = shiftDay(t, -((d.getDay() + 6) % 7) + 7 * off), sun = shiftDay(mon, 6);
  return [mon, sun, `${off === 0 ? 'Esta semana' : off === -1 ? 'Semana passada' : 'Semana'} · ${fmtShort(mon).slice(0, 5)} a ${fmtShort(sun).slice(0, 5)}`];
}
const kmTxt = m => m >= 1000 ? `${(m / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km` : `${Math.round(m)} m`;
function waPeriod() {
  if (!S.waPer) S.waPer = 'sem'; if (S.waOffPer !== S.waPer) { S.waOff = 0; S.waOffPer = S.waPer; }
  const [from, to, label] = waRange(S.waPer, S.waOff || 0);
  const an = S.wods.filter(w => w.date >= from && w.date <= to).sort((a, b) => a.date.localeCompare(b.date)).map(w => ({ w, ...waOf(w) }));
  return { from, to, label, an };
}
/* Padrões de movimento (olhar de coach): faixa ideal = em quantos % dos treinos o padrão deveria aparecer numa turma de CrossFit. */
const WA_PAT = [
  ['agachar', '🦵', 'Agachar', 40, 70, ['agacha|*'], 'back squat ou front squat na parte de força, e wall ball ou thruster no metcon'],
  ['quadril', '🍑', 'Posterior (quadril)', 30, 55, ['pernas|Stiff / levantamento terra', 'pernas|Kettlebell swing', 'pernas|Elevação pélvica', 'forca|SDHP'], 'deadlift, KB swing ou stiff: equilibra o tanto de agachamento e fortalece a lombar'],
  ['uni', '🚶', 'Unilateral (uma perna)', 15, 40, ['pernas|Afundo / avanço / lunge', 'pernas|Búlgaro', 'pernas|Box jump / subida na caixa', 'agacha|Pistol'], 'lunge, step-up ou búlgaro: corrige diferença entre as pernas'],
  ['cima', '🙌', 'Empurrar acima da cabeça', 30, 55, ['gin|HSPU', 'forca|Shoulder press', 'forca|Push press', 'lpo|Jerk / push jerk', 'lpo|Clean & jerk', 'lpo|Shoulder to overhead', 'agacha|Thruster', 'forca|Devil press'], 'push press, strict press ou HSPU'],
  ['frente', '🫸', 'Empurrar à frente', 15, 40, ['gin|Flexão / push-up', 'forca|Supino', 'gin|Dips na paralela', 'gin|Dips no banco'], 'flexão (e variações), floor press com halter ou dips na paralela'],
  ['puxar', '🧗', 'Puxar', 35, 60, ['gin|Pull-up', 'gin|Chest to bar', 'gin|Bar muscle-up', 'gin|Ring muscle-up', 'gin|Rope climb (corda)', 'forca|Remada', 'gin|TRX'], 'pull-up, remada com halter ou rope climb: equilibra o tanto de empurrar'],
  ['core', '🧘', 'Core', 30, 60, ['core|*', 'gin|Toes to bar'], 'toes to bar, abdominal, hollow ou prancha'],
  ['lpo', '🏋️', 'LPO (clean e snatch)', 30, 55, ['lpo|*'], 'técnica de clean ou snatch (power, hang) com carga leve a moderada'],
  ['cardio', '🏃', 'Cardio (corrida, remo, corda)', 40, 70, ['cardio|*', 'gin|Double under', 'gin|Single under'], 'corrida, remo ou double under: base aeróbica']];
const waPatHas = (x, keys) => keys.some(k => k.endsWith('|*') ? Object.keys(x.hit).some(h => h.startsWith(k.slice(0, -1))) : x.hit[k]);
/** Movimentos importantes que a gente deveria ver de vez em quando. */
const WA_KEY = ['lpo|Snatch (arranco)', 'lpo|Clean', 'lpo|Power clean', 'lpo|Power snatch', 'lpo|Jerk / push jerk', 'agacha|Back squat', 'agacha|Front squat', 'agacha|Overhead squat', 'pernas|Stiff / levantamento terra', 'pernas|Kettlebell swing', 'forca|Push press', 'forca|Shoulder press', 'gin|HSPU', 'gin|Pull-up', 'gin|Toes to bar', 'gin|Chest to bar', 'gin|Bar muscle-up', 'gin|Rope climb (corda)', 'gin|Double under', 'gin|Dips na paralela', 'cardio|Remo', 'cardio|Corrida', 'pernas|Box jump / subida na caixa', 'pernas|Afundo / avanço / lunge'];
/* Grupos musculares principais de cada movimento (cardio fica de fora: é condicionamento). */
const WA_MG = [['peito', 'Peito', 'cima'], ['costas', 'Costas', 'cima'], ['ombro', 'Ombros', 'cima'], ['biceps', 'Bíceps', 'cima'], ['triceps', 'Tríceps', 'cima'],
  ['core', 'Abdômen (core)', 'centro'], ['lombar', 'Lombar', 'centro'], ['gluteo', 'Glúteos', 'pernas'], ['quad', 'Quadríceps', 'pernas'], ['post', 'Posterior de coxa', 'pernas'], ['pant', 'Panturrilha', 'pernas']];
const WA_MG_TIP = { peito: 'flexão, floor press com halter ou dips na paralela', costas: 'pull-up, remada com halter ou rope climb', ombro: 'push press, strict press ou HSPU', post: 'deadlift, stiff ou KB swing', lombar: 'deadlift, good morning ou superman', gluteo: 'elevação pélvica, deadlift ou swing', quad: 'front squat, back squat ou lunge', core: 'toes to bar, abdominal, hollow ou prancha', biceps: 'remada, pull-up ou rosca com halter', triceps: 'dips na paralela ou no banco, ou tríceps com halter', pant: 'double under, box jump ou panturrilha' };
const LPO_MG = ['quad', 'gluteo', 'post', 'lombar', 'ombro'], SQ_MG = ['quad', 'gluteo'];
const WA_MUS = {
  'lpo|Clean & jerk': [...LPO_MG, 'triceps'], 'lpo|Jerk / push jerk': ['ombro', 'triceps', 'quad'], 'lpo|Shoulder to overhead': ['ombro', 'triceps', 'quad'],
  'agacha|Thruster': [...SQ_MG, 'ombro', 'triceps'], 'agacha|Wall ball': [...SQ_MG, 'ombro'], 'agacha|Overhead squat': [...SQ_MG, 'ombro', 'core'], 'agacha|Front squat': [...SQ_MG, 'core'],
  'pernas|Afundo / avanço / lunge': SQ_MG, 'pernas|Búlgaro': SQ_MG, 'pernas|Stiff / levantamento terra': ['post', 'gluteo', 'lombar'], 'pernas|Elevação pélvica': ['gluteo', 'post'],
  'pernas|Kettlebell swing': ['gluteo', 'post', 'lombar'], 'pernas|Box jump / subida na caixa': ['quad', 'gluteo', 'pant'], 'pernas|Cadeirinha': ['quad'], 'pernas|Panturrilha': ['pant'],
  'gin|Bar muscle-up': ['costas', 'biceps', 'triceps'], 'gin|Ring muscle-up': ['costas', 'biceps', 'triceps', 'peito'], 'gin|Chest to bar': ['costas', 'biceps'], 'gin|Toes to bar': ['core', 'costas'],
  'gin|Pull-up': ['costas', 'biceps'], 'gin|HSPU': ['ombro', 'triceps'], 'gin|Flexão / push-up': ['peito', 'triceps', 'ombro'], 'gin|Burpee': ['peito', 'quad'], 'gin|Double under': ['pant'], 'gin|Single under': ['pant'],
  'gin|Rope climb (corda)': ['costas', 'biceps'], 'gin|Dips na paralela': ['triceps', 'peito', 'ombro'], 'gin|Dips no banco': ['triceps'], 'gin|TRX': ['costas', 'biceps'],
  'forca|SDHP': ['post', 'gluteo', 'ombro', 'costas'], 'forca|Push press': ['ombro', 'triceps'], 'forca|Shoulder press': ['ombro', 'triceps'], 'forca|Devil press': ['ombro', 'peito', 'gluteo', 'post'],
  'forca|Supino': ['peito', 'triceps'], 'forca|Remada': ['costas', 'biceps'], 'forca|Rosca / bíceps': ['biceps'], 'forca|Tríceps': ['triceps'], 'forca|Crucifixo': ['peito'], 'forca|Farmer carry': ['core', 'costas'],
  'core|Abdominal': ['core'], 'core|Prancha': ['core'], 'core|Escalador': ['core'], 'core|Superman': ['lombar'] };
const waMusOf = k => WA_MUS[k] || (k.startsWith('lpo|') ? LPO_MG : k.startsWith('agacha|') ? SQ_MG : []);
const waMusHit = (x, mg) => Object.keys(x.hit).some(k => waMusOf(k).includes(mg));
const waLab = k => { const [ck, lab] = k.split('|'); return [WA_CATS.find(c => c[0] === ck)?.[1] || '', lab]; };
const waPats = an => { const n = an.length || 1; return WA_PAT.map(([k, ic, name, lo, hi, keys, tip]) => { const c = an.filter(x => waPatHas(x, keys)).length, pc = Math.round(c / n * 100);
  const st = !c ? ['down', 'Não teve'] : pc < lo ? ['down', 'Pouco'] : pc > hi ? ['gold', 'Muito'] : ['up', 'Na medida'];
  return { k, ic, name, lo, hi, tip, keys, c, pc, st }; }); };
/** estímulo = quantos movimentos trabalharam o músculo, somando os treinos; comparado com o músculo mais trabalhado */
const waMgs = an => { const mg0 = WA_MG.map(([k, name, part]) => ({ k, name, part, c: an.filter(x => waMusHit(x, k)).length, v: an.reduce((a, x) => a + Object.keys(x.hit).filter(h => waMusOf(h).includes(k)).length, 0) }));
  const vmax = Math.max(1, ...mg0.map(m => m.v));
  return mg0.map(m => { const pc = Math.round(m.v / vmax * 100); return { ...m, pc, need: pc < 35 ? Math.ceil(vmax * 0.35) - m.v : 0, st: pc >= 70 ? ['gold', 'Muito'] : pc >= 35 ? ['up', 'Bem'] : m.v ? ['down', 'Pouco'] : ['down', 'Nada'] }; }); };
const waLow = x => x.toLowerCase().replace(/\blpo\b/, 'LPO');
/* Prevenção: articulações/músculos muito exigidos nos treinos que quase não tiveram ativação ou mobilidade no aquecimento. */
const WA_PREV = [
  ['🔄', 'Ombro (manguito e escápula)', ['gin|HSPU', 'forca|Shoulder press', 'forca|Push press', 'lpo|*', 'agacha|Thruster', 'agacha|Wall ball', 'agacha|Overhead squat', 'gin|Pull-up', 'gin|Chest to bar', 'gin|Toes to bar', 'gin|Bar muscle-up', 'gin|Ring muscle-up', 'gin|Rope climb (corda)', 'gin|Dips na paralela'], /manguito|escapul|ombro|pvc|elastic|band|deslocament|pass ?through|ytw|face ?pull|rotacao (?:externa|interna)|tapa no ombro/, 'ativação de manguito com elástico, deslocamento com PVC e escápula na barra'],
  ['🍑', 'Quadril e glúteo', ['agacha|*', 'pernas|*', 'lpo|*', 'forca|SDHP'], /glute|ponte|clam|concha|monster|mini ?band|90 ?90|quadril|abducao|lateral walk|elevacao pelvica|fire ?hydrant|hip/, 'ponte de glúteo, abdução com elástico e mobilidade 90/90'],
  ['🦶', 'Tornozelo e panturrilha', ['agacha|*', 'cardio|Corrida', 'gin|Double under', 'gin|Single under', 'pernas|Box jump / subida na caixa', 'pernas|Afundo / avanço / lunge'], /tornozelo|panturrilha|dorsiflex|tibial|pogo|calcanhar|pe na parede/, 'mobilidade de tornozelo na parede, panturrilha e pogo jumps'],
  ['🌀', 'Coluna torácica', ['lpo|*', 'agacha|Overhead squat', 'agacha|Thruster', 'gin|HSPU', 'forca|Push press', 'forca|Shoulder press'], /toracic|thoracic|open ?book|gato|cat ?cow|extensao|rotacao de tronco|rolo/, 'open book, gato-camelo e extensão torácica com PVC'],
  ['🧱', 'Core e lombar (ativação)', ['lpo|*', 'pernas|Stiff / levantamento terra', 'pernas|Kettlebell swing', 'forca|SDHP', 'agacha|Back squat', 'agacha|Front squat', 'agacha|Overhead squat'], /superman|bird ?dog|perdigueiro|hollow|dead ?bug|prancha|canivete|lombar|abdominal|ponte/, 'dead bug, bird dog, hollow e superman'],
  ['✋', 'Punho', ['gin|Flexão / push-up', 'gin|Burpee', 'gin|HSPU', 'agacha|Front squat', 'lpo|Clean', 'lpo|Power clean', 'lpo|Hang clean', 'lpo|Clean & jerk', 'forca|Devil press'], /punho|wrist|antebraco/, 'mobilidade de punho em 4 apoios e alongamento de antebraço']];
/** Lista o que está muito exigido e com pouca ativação/mobilidade no aquecimento. */
const waPrev = an => { const n = an.length; return WA_PREV.map(([ic, name, keys, re, tip]) => { const xs = an.filter(x => waPatHas(x, keys)), load = xs.length, done = xs.filter(x => re.test(x.warm || '')).length;
  return { ic, name, tip, load, done }; }).filter(p => p.load >= 3 && p.load >= n * 0.3 && p.done < Math.max(1, Math.ceil(p.load * 0.25))).sort((a, b) => b.load - a.load); };
const waPrevTxt = p => `${p.ic} <b>${esc(p.name)}</b>: exigido em ${p.load} treinos e ${p.done ? `só ${p.done} ${p.done === 1 ? 'aquecimento teve' : 'aquecimentos tiveram'}` : 'nenhum aquecimento teve'} ativação ou mobilidade. Ideia: ${esc(p.tip)}.`;
/* Pizza (rosca) simples em SVG. parts = [{name, v}]; cores fixas por fatia. */
const WA_PIE_COL = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef'];
function waPie(parts) {
  const tot = parts.reduce((a, x) => a + x.v, 0) || 1, R = 15.9155, gap = parts.filter(x => x.v).length > 1 ? 0.6 : 0; let off = 25;
  const arcs = parts.map((x, i) => { const pc = x.v / tot * 100, d = Math.max(0, pc - gap), a = x.v ? `<circle r="${R}" cx="21" cy="21" fill="none" stroke="${WA_PIE_COL[i]}" stroke-width="7" stroke-dasharray="${d.toFixed(2)} ${(100 - d).toFixed(2)}" stroke-dashoffset="${off.toFixed(2)}"><title>${esc(x.name)}: ${Math.round(pc)}%</title></circle>` : ''; off -= pc; return a; }).join('');
  return `<div class="wa-pie"><svg viewBox="0 0 42 42" role="img" aria-label="${esc(parts.map(x => `${x.name} ${Math.round(x.v / tot * 100)}%`).join(', '))}"><circle r="${R}" cx="21" cy="21" fill="none" stroke="var(--surface2)" stroke-width="7"/>${arcs}</svg>
    <div class="wa-leg">${parts.map((x, i) => `<div><i style="background:${WA_PIE_COL[i]}"></i><span>${esc(x.name)}</span><b>${Math.round(x.v / tot * 100)}%</b></div>`).join('')}</div></div>`;
}
/* Treinos com nome (Murph, Ladeira abaixo...) que já fazem 3 meses ou mais: sugestão para repetir e ver a evolução. */
const WA_NOT_NAME = new Set(['treino', 'do', 'dia', 'de', 'wod', 'for', 'time', 'fortime', 'amrap', 'emom', 'tabata', 'chipper', 'em', 'dupla', 'trio', 'quarteto', 'quinteto', 'sexteto', 'time', 'ginastica', 'forca', 'metcon', 'lpo', 'cardio', 'e', 'min', 'minutos', 'individual']);
const wodName = w => { const t = normTxt(w.title); return !t || t.split(' ').every(x => WA_NOT_NAME.has(x) || /^\d+$/.test(x)) ? '' : t; };
function waRepeat() {
  const t = todayStr(), g = new Map();
  for (const w of S.wods) { if (w.date > t) continue; const k = wodName(w); if (!k) continue; const o = g.get(k); if (!o || w.date > o.w.date) g.set(k, { w, n: (o?.n || 0) + 1 }); else o.n++; }
  return [...g.values()].map(x => ({ ...x, days: Math.round((new Date(t + 'T12:00') - new Date(x.w.date + 'T12:00')) / 864e5) })).filter(x => x.days >= 90).sort((a, b) => b.days - a.days);
}
const waAgoLong = d => d >= 365 ? (d >= 730 ? `${Math.floor(d / 365)} anos` : '1 ano') + (d % 365 >= 30 ? ` e ${Math.floor(d % 365 / 30)} ${Math.floor(d % 365 / 30) === 1 ? 'mês' : 'meses'}` : '') : `${Math.floor(d / 30)} meses`;
const waJoin = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1] : a[0] || '';
/** Resumo de coach antes de montar um treino novo: últimos 30 dias. */
function sheetWaBrief() {
  const t = todayStr(), from = addDays(-29), an = S.wods.filter(w => w.date >= from && w.date <= addDays(1)).sort((a, b) => a.date.localeCompare(b.date)).map(w => ({ w, ...waOf(w) })).filter(x => Object.keys(x.hit).length);
  const rpH = (() => { const rp = waRepeat(); return rp.length ? `<div class="group">🔁 Treinos para repetir</div><p class="small muted" style="margin:-2px 0 8px">Treinos com nome que já fazem 3 meses ou mais. Repetir mostra para cada aluno quanto ele evoluiu. Toque para lançar igual (dá para ajustar).</p><div class="list">${rp.slice(0, 6).map(x => `<button class="card" data-act="wa-rep" data-id="${esc(x.w.id)}"><div class="card-main"><div class="card-t">${esc(x.w.title)}</div><div class="card-s">Última vez há ${waAgoLong(x.days)} · ${fmtShort(x.w.date)}${x.n > 1 ? ` · feito ${x.n}×` : ''}</div></div>${pill(x.days >= 365 ? 'gold' : x.days >= 180 ? 'up' : 'eq', x.days >= 365 ? '1 ano+' : x.days >= 180 ? '6 meses+' : '3 meses+')}</button>`).join('')}</div>` : ''; })();
  const btns = `<div class="row wa-brief-go"><button class="btn ghost" style="flex:1" data-act="wa-brief-view">📊 Analisar</button><button class="btn" style="flex:1" data-act="wa-brief-go">✍️ Lançar treino</button></div>`;
  if (an.length < 4) { if (!rpH) { sheetWod(null); return; } openSheet(`${sheetHead('📋 Antes de montar o treino')}${rpH}${btns}`); return; }
  const n = an.length, pats = waPats(an), mgs = waMgs(an), P = Object.fromEntries(pats.map(p => [p.k, p]));
  const last = k => S.wods.filter(w => w.date <= t && waOf(w).hit[k]).reduce((a, w) => w.date > a ? w.date : a, '');
  const ago = d => { const x = Math.round((new Date(t + 'T12:00') - new Date(d + 'T12:00')) / 864e5); return x <= 0 ? 'hoje' : x === 1 ? 'ontem' : `há ${x} dias`; };
  const falta = [], muito = [];
  pats.filter(p => p.st[1] === 'Não teve' || p.st[1] === 'Pouco').sort((a, b) => (a.pc - a.lo) - (b.pc - b.lo)).forEach(p => falta.push(`${p.ic} <b>${p.st[1] === 'Não teve' ? 'Não teve' : 'Pouco'} ${waLow(p.name)}</b> (${p.c} de ${n} treinos). Ideia: ${p.tip}.`));
  const push = an.filter(x => waPatHas(x, P.cima.keys) || waPatHas(x, P.frente.keys)).length;
  if (push >= 3 && push > 1.5 * Math.max(1, P.puxar.c)) falta.push(`⚖️ <b>Mais empurrar que puxar</b> (${push} × ${P.puxar.c} treinos): está devendo puxar. Ideia: pull-up, remada com halter ou rope climb.`);
  if (P.puxar.c >= 3 && P.puxar.c > 1.5 * Math.max(1, push)) falta.push(`⚖️ <b>Mais puxar que empurrar</b> (${P.puxar.c} × ${push} treinos): está devendo empurrar. Ideia: push press, flexão ou HSPU.`);
  if (P.agachar.c >= 3 && P.agachar.c > 2 * Math.max(1, P.quadril.c)) falta.push(`⚖️ <b>Mais agachar que posterior</b> (${P.agachar.c} × ${P.quadril.c} treinos). Ideia: deadlift, stiff ou KB swing.`);
  const mlow = mgs.filter(m => m.st[1] === 'Pouco' || m.st[1] === 'Nada');
  if (mlow.length) falta.push(`💪 <b>Músculos com pouco trabalho:</b> ${waJoin(mlow.map(m => `${waLow(m.name)} (${WA_MG_TIP[m.k]})`))}.`);
  const keyOld = WA_KEY.map(k => ({ k, d: last(k) })).filter(x => !x.d || x.d < from).sort((a, b) => (a.d || '0').localeCompare(b.d || '0')).slice(0, 6);
  if (keyOld.length) falta.push(`🧊 <b>Movimentos sumidos:</b> ${waJoin(keyOld.map(x => `${waLab(x.k)[1]} (${x.d ? 'última vez ' + ago(x.d) : 'nunca lançado'})`))}.`);
  const pm = pats.filter(p => p.st[1] === 'Muito'), mm = mgs.filter(m => m.st[1] === 'Muito');
  if (pm.length) muito.push(`📈 <b>Padrões:</b> ${waJoin(pm.map(p => `${waLow(p.name)} (${p.c} de ${n})`))}.`);
  if (mm.length) muito.push(`💪 <b>Músculos:</b> ${waJoin(mm.map(m => waLow(m.name)))}.`);
  const all = WA_CATS.flatMap(([ck, , , subs]) => subs.map(([lab]) => ck + '|' + lab)).map(k => ({ k, c: an.filter(x => x.hit[k]).length })).filter(x => x.c >= 3).sort((a, b) => b.c - a.c).slice(0, 4);
  if (all.length) muito.push(`🔁 <b>Movimentos que mais repetiram:</b> ${waJoin(all.map(x => `${waLab(x.k)[1]} (${x.c}×)`))}.`);
  const ok = pats.filter(p => p.st[1] === 'Na medida').map(p => waLow(p.name));
  const rec = an.filter(x => x.w.date <= t).slice(-2), recP = pats.filter(p => rec.some(x => waPatHas(x, p.keys))).map(p => waLow(p.name));
  const sec = (tl, xs) => xs.length ? `<div class="group">${tl}</div><div class="kcard wa-card wa-sug">${xs.map(x => `<p>${x}</p>`).join('')}</div>` : '';
  openSheet(`${sheetHead('📋 Antes de montar o treino', `Últimos 30 dias · ${plural(n, 'treino')}`)}
    ${sec('🔻 Está faltando', falta.length ? falta : ['✅ Nada importante faltando. Treino bem equilibrado! 💪'])}
    ${rpH}
    ${sec('🩹 Prevenção de lesão (no aquecimento)', waPrev(an).slice(0, 3).map(waPrevTxt))}
    ${sec('🔺 Fizemos bastante', muito)}
    ${sec('✅ Na medida', ok.length ? [esc(waJoin(ok)) + '.'] : [])}
    ${rec.length ? sec('🗓️ Nos últimos 2 treinos', [`Já teve ${esc(waJoin(recP)) || 'movimentos variados'}. Bom evitar repetir o mesmo padrão em sequência.`]) : ''}
    <div class="row wa-brief-go"><button class="btn ghost" style="flex:1" data-act="wa-brief-view">📊 Analisar</button><button class="btn" style="flex:1" data-act="wa-brief-go">✍️ Lançar treino</button></div>`);
}
function wodStatsView() {
  if (!S.waPer) S.waPer = 'mes';
  const { label, an } = waPeriod(), n = an.length, off = S.waOff || 0;
  const has = (x, ck) => Object.keys(x.hit).some(k => k.startsWith(ck + '|'));
  const dist = k => an.reduce((a, x) => a + (x.dist[k] || 0), 0);
  const reps = k => an.reduce((a, x) => a + (x.reps?.[k] || 0), 0), num = v => v.toLocaleString('pt-BR');
  const times = k => an.filter(x => x.hit[k]).length, perTxt = S.waPer === 'sem' ? 'na semana' : S.waPer === 'mes' ? 'no mês' : 'no ano';
  let h = `<div class="row"><h1 class="h1">Análise dos treinos</h1></div>
    ${seg('waPer', [['sem', 'Semana'], ['mes', 'Mês'], ['ano', 'Ano']])}
    <div class="row wa-nav"><button class="btn sm ghost" data-act="wa-nav" data-d="-1">‹</button><b>${esc(label)}</b><button class="btn sm ghost" data-act="wa-nav" data-d="1"${off >= 0 ? ' disabled' : ''}>›</button></div>`;
  if (!n) return h + '<div class="empty">Nenhum treino lançado neste período.</div>';
  h += `<div class="stats"><div class="stat"><div class="num">${n}</div><div class="small">${n === 1 ? 'treino' : 'treinos'}</div></div>
    <div class="stat"><div class="num">${an.filter(x => has(x, 'lpo')).length}</div><div class="small">🏋️ com LPO</div></div>
    <div class="stat"><div class="num">${dist('Corrida') ? kmTxt(dist('Corrida')) : '0'}</div><div class="small">🏃 de corrida</div></div>
    <div class="stat"><div class="num">${dist('Remo') ? kmTxt(dist('Remo')) : '0'}</div><div class="small">🚣 de remo</div></div></div>`;
  // 1) equilíbrio: cada padrão com a faixa ideal
  const pats = waPats(an);
  h += `<div class="group">⚖️ Equilíbrio do treino</div><div class="kcard wa-card">
    ${pats.map(p => `<div class="wa-bal"><div class="wa-bal-t"><span>${p.ic} ${esc(p.name)}</span>${pill(p.st[0], p.st[1])}</div>
      <div class="wa-bar"><i class="wa-band" style="left:${p.lo}%;width:${p.hi - p.lo}%"></i><i class="wa-fill ${p.st[0]}" style="width:${Math.max(2, p.pc)}%"></i></div>
      <div class="small muted">em ${p.c} de ${plural(n, 'treino')} (${p.pc}%) · ideal ${p.lo}–${p.hi}%</div></div>`).join('')}
    <p class="small muted" style="margin:6px 0 4px">A faixa verde clara é o ideal para uma turma de CrossFit: em quantos % dos treinos cada padrão deveria aparecer. O traço é o que fizemos.</p></div>`;
  // grupos musculares
  // estímulo = quantos movimentos trabalharam o músculo, somando os treinos; comparado com o músculo mais trabalhado
  const mgs = waMgs(an);
  h += `<div class="group">💪 Grupos musculares</div><div class="kcard wa-card">${[['cima', '🙆 Parte de cima'], ['centro', '🧘 Centro do corpo'], ['pernas', '🦵 Pernas']].map(([pt, tl]) => `<div class="wa-mg-h">${tl}</div>${mgs.filter(m => m.part === pt).map(m => `<button class="wa-row" data-act="wa-mus" data-k="${m.k}"><span>${esc(m.name)}</span><span class="wa-bar"><i class="wa-fill ${m.st[0]}" style="width:${Math.max(2, m.pc)}%"></i></span><b>${pill(m.st[0], m.st[1])}</b><small class="muted wa-sub">${plural(m.v, 'movimento')} em ${m.c} de ${plural(n, 'treino')}${m.need > 0 ? ` · <span style="color:var(--up)">+${plural(m.need, 'movimento')} para ficar Bem</span>` : ''}</small></button>`).join('')}`).join('')}
    <p class="small muted" style="margin:6px 0 4px">Soma quantos movimentos trabalharam cada músculo (contando os músculos principais) e compara com o mais trabalhado do período: <b>Pouco</b> = menos de 35% dele, <b>Bem</b> = 35% a 70%, <b>Muito</b> = 70% ou mais. Corrida e remo ficam de fora (são condicionamento).</p></div>`;
  // 2) sugestões do coach
  const sug = [], P = Object.fromEntries(pats.map(p => [p.k, p]));
  pats.filter(p => p.st[1] === 'Não teve' || p.st[1] === 'Pouco').sort((a, b) => (a.pc - a.lo) - (b.pc - b.lo)).forEach(p => sug.push(`${p.ic} <b>${p.st[1] === 'Não teve' ? `Faltou ${p.name.toLowerCase()}` : `Pouco ${p.name.toLowerCase()}`}</b> ${perTxt}: inclua ${p.tip}.`));
  if (P.agachar.c >= 3 && P.agachar.c > 2 * Math.max(1, P.quadril.c)) sug.push(`⚖️ <b>Muito mais agachar que posterior</b> (${P.agachar.c} × ${P.quadril.c}): troque um agachamento por deadlift ou KB swing para equilibrar joelho e quadril.`);
  const push = an.filter(x => waPatHas(x, WA_PAT.find(q => q[0] === 'cima')[5]) || waPatHas(x, WA_PAT.find(q => q[0] === 'frente')[5])).length;
  if (push >= 3 && push > 1.5 * Math.max(1, P.puxar.c)) sug.push(`⚖️ <b>Mais empurrar que puxar</b> (${push} × ${P.puxar.c}): compense com pull-up, remada ou ring row. Ajuda a proteger o ombro.`);
  const mlow = mgs.filter(m => m.pc < 35 && WA_MG_TIP[m.k] && !['biceps', 'triceps', 'pant'].includes(m.k));
  if (mlow.length) sug.push(`💪 <b>Pouco ${mlow.map(m => m.name.toLowerCase()).join(', ').replace(/, ([^,]*)$/, ' e $1')}</b> ${perTxt}: ${mlow.map(m => `${m.name.toLowerCase()} com ${WA_MG_TIP[m.k]}`).join('; ')}.`);
  const mu = pats.filter(p => p.st[1] === 'Muito').map(p => `${p.ic} ${p.name.toLowerCase()} (${p.pc}%)`);
  if (mu.length) sug.push(`📈 <b>Bastante ${mu.length > 1 ? mu.slice(0, -1).join(', ') + ' e ' + mu[mu.length - 1] : mu[0]}</b>: ótimo se é o foco do ciclo; se não, dá para trocar algum por um padrão que apareceu menos.`);
  const prev = waPrev(an);
  h += `<div class="group">💡 Sugestões</div><div class="kcard wa-card wa-sug">${sug.length ? sug.slice(0, 5).map(x => `<p>${x}</p>`).join('') : '<p>✅ Treino bem equilibrado neste período. Bora manter! 💪</p>'}</div>`;
  if (prev.length) h += `<div class="group">🩹 Prevenção de lesão (no aquecimento)</div><div class="kcard wa-card wa-sug">${prev.map(p => `<p>${waPrevTxt(p)}</p>`).join('')}<p class="small muted">Compara o que o treino mais exigiu com o que apareceu escrito no aquecimento.</p></div>`;
  // 3) o que mais fizemos / o que fizemos pouco
  const all = WA_CATS.flatMap(([ck, , , subs]) => subs.map(([lab]) => ck + '|' + lab)).map(k => ({ k, t: times(k), r: reps(k), d: k.startsWith('cardio|') ? dist(k.split('|')[1]) : 0 })).filter(x => x.t);
  const top = all.slice().sort((a, b) => b.t - a.t || b.r - a.r).slice(0, 6);
  h += `<div class="group">🔥 O que mais fizemos ${perTxt}</div><div class="kcard wa-card">${top.map((x, i) => { const [ic, lab] = waLab(x.k);
    return `<button class="wa-row" data-act="wa-mov" data-k="${esc(x.k)}"><span>${['🥇', '🥈', '🥉'][i] || i + 1 + 'º'} ${ic} ${esc(lab)}</span>${meter(x.t, top[0].t, 'var(--blue)')}<b>${x.t}×</b><small class="muted wa-sub">${x.d ? kmTxt(x.d) : x.r ? num(x.r) + ' reps' : ''}</small></button>`; }).join('')}</div>`;
  const low = WA_KEY.map(k => ({ k, t: times(k) })).filter(x => x.t <= (S.waPer === 'sem' ? 0 : 1));
  if (low.length) h += `<div class="group">🧊 Fizemos pouco ou nada ${perTxt}</div><div class="kcard wa-card"><div class="chips wa-chips">${low.map(x => { const [ic, lab] = waLab(x.k); return `<button class="chip" data-act="wa-mov" data-k="${esc(x.k)}">${ic} ${esc(lab)}${x.t ? ' · 1×' : ''}</button>`; }).join('')}</div></div>`;
  // 4) detalhes (fechado): repetições e todos os grupos
  const vol = all.filter(x => x.r).sort((a, b) => b.r - a.r);
  let det = vol.length ? `<div class="group">🔢 Repetições ${perTxt}</div><div class="kcard wa-card">${vol.map(x => { const [ic, lab] = waLab(x.k); return `<button class="wa-row" data-act="wa-mov" data-k="${esc(x.k)}"><span>${ic} ${esc(lab)}</span>${meter(x.r, vol[0].r, 'var(--gold)')}<b>${num(x.r)}</b></button>`; }).join('')}</div>` : '';
  for (const [ck, ic, name, subs] of WA_CATS) {
    const rows = subs.map(([lab]) => [lab, times(ck + '|' + lab)]).filter(r => r[1]).sort((a, b) => b[1] - a[1]);
    det += `<div class="group">${ic} ${esc(name)} <span class="muted small">· em ${an.filter(x => has(x, ck)).length} de ${plural(n, 'treino')}</span></div>`;
    det += rows.length ? `<div class="kcard wa-card">${rows.map(([lab, c]) => { const d = ck === 'cardio' ? dist(lab) : 0, rp = reps(ck + '|' + lab);
      return `<button class="wa-row" data-act="wa-mov" data-k="${esc(ck + '|' + lab)}"><span>${esc(lab)}${d ? ` <small class="muted">· ${kmTxt(d)}</small>` : rp ? ` <small class="muted">· ${num(rp)} reps</small>` : ''}</span>${meter(c, n, 'var(--blue)')}<b>${c}×</b></button>`; }).join('')}</div>`
      : `<div class="kcard wa-card"><span class="small muted">Não apareceu neste período.</span></div>`;
  }
  // 5) pizzas: tipo de movimento e grupos musculares, com o que está faltando
  {
    const cats = WA_CATS.map(([ck, ic, name]) => ({ ck, name: ic + ' ' + name.replace(/ \(.*\)/, '').replace(' e acessórios', '').replace(' e abdominal', '').replace(' e posterior', ''), v: an.reduce((a, x) => a + Object.keys(x.hit).filter(k => k.startsWith(ck + '|')).length, 0) }));
    const ctot = cats.reduce((a, x) => a + x.v, 0) || 1, fair = 1 / cats.length;
    const miss1 = [];
    cats.slice().sort((a, b) => a.v - b.v).forEach(c => { const pc = c.v / ctot, gone = WA_KEY.filter(k => k.startsWith(c.ck + '|') && !times(k)).map(k => waLab(k)[1]);
      if (c.ck === 'cardio' && pc < fair * 0.6) miss1.push(`${c.name}: <b>só ${Math.round(pc * 100)}%</b>${dist('Corrida') ? ` (${kmTxt(dist('Corrida'))} de corrida)` : ''}. Correr e remar mais melhora o fôlego para todo o resto.`);
      else if (pc < fair * 0.6) miss1.push(`${c.name}: <b>só ${Math.round(pc * 100)}%</b>. ${gone.length ? `Faltou ${esc(waJoin(gone.slice(0, 3)))}` : `Ideia: ${esc({ core: 'toes to bar, abdominal, hollow ou prancha', lpo: 'técnica de clean ou snatch', agacha: 'back squat, front squat ou wall ball', pernas: 'deadlift, KB swing ou lunge', gin: 'pull-up, HSPU, dips na paralela ou rope climb', forca: 'push press, remada com halter ou devil press' }[c.ck] || '')}`}.`);
      else if (gone.length) miss1.push(`${c.name}: faltou <b>${esc(waJoin(gone.slice(0, 3)))}</b>.`); });
    const MG7 = [['Peito', ['peito']], ['Costas', ['costas']], ['Ombros', ['ombro']], ['Braços', ['biceps', 'triceps']], ['Core e lombar', ['core', 'lombar']], ['Quadríceps e panturrilha', ['quad', 'pant']], ['Glúteos e posterior', ['gluteo', 'post']]];
    const mv = Object.fromEntries(mgs.map(m => [m.k, m.v]));
    const mus = MG7.map(([name, ks]) => ({ name, ks, v: ks.reduce((a, k) => a + (mv[k] || 0), 0) })), mtot = mus.reduce((a, x) => a + x.v, 0) || 1;
    const miss2 = mus.filter(m => m.v / mtot < 0.6 / mus.length).sort((a, b) => a.v - b.v).map(m => `${esc(m.name)}: <b>só ${Math.round(m.v / mtot * 100)}%</b>. Ideia: ${esc(waJoin(m.ks.map(k => WA_MG_TIP[k])))}.`);
    const box = (tl, sub, pie, miss) => `<div class="group">${tl}</div><div class="kcard wa-card"><p class="small muted" style="margin:4px 0 8px">${sub}</p>${pie}<div class="wa-miss"><b>🔻 O que está faltando</b>${miss.length ? miss.slice(0, 5).map(x => `<p>${x}</p>`).join('') : '<p>✅ Nada faltando. Bem distribuído!</p>'}</div></div>`;
    h += box('🥧 Tipo de movimento', 'De cada 100 movimentos dos treinos, quantos foram de cada tipo.', waPie(cats), miss1);
    h += box('🥧 Grupos musculares', 'De todo o trabalho muscular, quanto foi para cada grupo.', waPie(mus), miss2);
    h += `<div class="kcard wa-card wa-sug" style="margin-top:12px"><p>💪 <b>Completando o que falta, a turma fica mais completa</b> e cada aluno vira um atleta melhor: mais forte, com mais fôlego e com menos risco de lesão.</p></div>`;
  }
  h += `<details class="moves" style="margin-top:16px"><summary><span>📋 Ver tudo em detalhe</span><small>repetições e todos os movimentos por grupo</small></summary>${det}</details>`;
  const none = an.filter(x => !Object.keys(x.hit).length);
  if (none.length) h += `<div class="group">❔ Treinos sem movimento reconhecido</div><div class="list">${none.map(x => `<button class="card" data-act="open-wod" data-id="${esc(x.w.id)}"><div class="card-main"><div class="card-t">${esc(x.w.title || 'Treino')}</div><div class="card-s">${fmtShort(x.w.date)}${x.w.photo_url && !x.w.description ? ' · só foto' : ''}</div></div>›</button>`).join('')}</div>`;
  h += `<p class="small muted" style="margin-top:14px">O app lê o texto de cada treino, sem o aquecimento. "1×" = apareceu em 1 treino. Repetições e distâncias são aproximadas: usa o número escrito antes do movimento (ou o 21-15-9 do bloco) e multiplica pelos rounds escritos. AMRAP, "máximo de" e tabata não entram nas repetições. As faixas ideais e sugestões são um guia: a decisão é sempre do coach.</p>`;
  return h;
}
function sheetWaMus(mg) {
  const [, name] = WA_MG.find(m => m[0] === mg), { label, an } = waPeriod();
  const ks = WA_CATS.flatMap(([ck, , , subs]) => subs.map(([lab]) => ck + '|' + lab)).filter(k => waMusOf(k).includes(mg)).map(k => ({ k, t: an.filter(x => x.hit[k]).length })).filter(x => x.t).sort((a, b) => b.t - a.t);
  openSheet(`${sheetHead(`💪 ${esc(name)}`, `${esc(label)} · em ${plural(an.filter(x => waMusHit(x, mg)).length, 'treino')}`)}
    ${(() => { const m = waMgs(an).find(x => x.k === mg); if (!m?.need) return ''; const ds = an.map(x => x.w.date).sort(), wk = ds.length ? Math.max(1, (daysSince(ds[0]) - daysSince(ds[ds.length - 1]) + 1) / 7) : 1;
      return `<div class="kcard wa-sug" style="margin-bottom:10px"><p>🎯 <b>Faltam ${plural(m.need, 'movimento')} para ficar Bem</b> (${m.v} de ${m.v + m.need}).${wk >= 2 ? ` Mais ou menos ${plural(Math.ceil(m.need / wk), 'movimento')} a mais por semana.` : ''}${WA_MG_TIP[mg] ? ` Ideia: ${esc(WA_MG_TIP[mg])}.` : ''}</p></div>`; })()}
    ${ks.length ? `<div class="small muted" style="margin-bottom:8px">Movimentos que trabalharam ${esc(name.toLowerCase())}:</div><div class="list">${ks.map(x => { const [ic, lab] = waLab(x.k); return `<button class="card" data-act="wa-mov" data-k="${esc(x.k)}"><div class="card-main"><div class="card-t">${ic} ${esc(lab)}</div><div class="card-s">em ${plural(x.t, 'treino')}</div></div>›</button>`; }).join('')}</div>` : `<div class="empty">Nenhum movimento para ${esc(name.toLowerCase())} neste período.${WA_MG_TIP[mg] ? `<br><span class="small">Ideias: ${esc(WA_MG_TIP[mg])}.</span>` : ''}</div>`}`);
}
function sheetWaMov(key) {
  const [ck, lab] = key.split('|'), cat = WA_CATS.find(c => c[0] === ck), { label, an } = waPeriod(), xs = an.filter(x => x.hit[key]);
  if (!xs.length) { openSheet(`${sheetHead(`${cat[1]} ${esc(lab)}`, esc(label))}<div class="empty">Não apareceu em nenhum treino neste período.<br><span class="small">Toque em ‹ ou troque para Mês/Ano para ver a última vez.</span></div>${(() => { const l = S.wods.filter(w => waOf(w).hit[key]).sort((a, b) => b.date.localeCompare(a.date))[0]; return l ? `<button class="card" data-act="wa-open" data-id="${esc(l.id)}"><div class="card-main"><div class="card-t">Última vez: ${esc(WEEKDAYS[weekdayOf(l.date)])} ${fmtShort(l.date)}</div><div class="card-s">${esc(l.title || 'Treino')}</div></div>›</button>` : '<p class="small muted">Ainda não apareceu em nenhum treino lançado no app.</p>'; })()}`); return; }
  openSheet(`${sheetHead(`${cat[1]} ${esc(lab)}`, `${esc(label)} · ${plural(xs.length, 'treino')}`)}
    <div class="list">${xs.map(x => `<button class="card" data-act="wa-open" data-id="${esc(x.w.id)}"><div class="card-main"><div class="card-t">${esc(WEEKDAYS[weekdayOf(x.w.date)])} ${fmtShort(x.w.date).slice(0, 5)} · ${esc(x.w.title || 'Treino')}${x.dist[lab] ? ` · ${kmTxt(x.dist[lab])}` : x.reps?.[key] ? ` · ${x.reps[key]} reps` : ''}</div><div class="card-s">${x.hit[key].slice(0, 4).map(esc).join('<br>')}${x.hit[key].length > 4 ? '<br>…' : ''}${x.from ? `<br><i>(texto do treino de ${fmtShort(x.from.date).slice(0, 5)})</i>` : ''}</div></div>›</button>`).join('')}</div>`);
}
function compareBox(w, mid) {
  const hist = sameHistory(w, mid); if (hist.length < 2 && !(hist.length === 1 && hist[0].w.id !== w.id)) return '';
  const rows = hist.map((x, i) => { const sc = wodScore(x.w, x.r), prev = hist[i + 1], d = prev ? scoreDelta(x.w, x.r, prev.r) : null;
    return `<div class="cmp-row"><span>${fmtShort(x.w.date)}${x.w.id === w.id ? ' · <b>este</b>' : ''}</span><span><b>${esc(sc.v)}</b> ${esc(sc.u)}${score2Txt(x.w, x.r) ? ` · ${esc(score2Txt(x.w, x.r))}` : ''} ${pill(x.r.rx ? 'blue' : 'eq', x.r.rx ? 'RX' : 'Sc')}</span>${d ? `<span class="cmp-d ${d.tone}">${d.tone === 'up' ? '▲' : d.tone === 'down' ? '•' : '='} ${esc(d.txt)}</span>` : '<span class="cmp-d">1ª vez</span>'}</div>`; }).join('');
  return `<div class="cmp"><div class="cmp-h">📊 Você já fez este treino ${plural(hist.filter(x => x.w.id !== w.id).length, 'vez', 'vezes')}</div>${rows}</div>`;
}
/** Todos os treinos repetidos do aluno: compara a última vez com a anterior. */
function repeats(mid) {
  const seen = new Set(), out = [];
  S.wods.slice().sort((a, b) => b.date.localeCompare(a.date)).forEach(w => {
    if (seen.has(w.id)) return; const hist = sameHistory(w, mid); [w, ...sameWods(w)].forEach(x => seen.add(x.id));
    if (hist.length >= 2) out.push({ w: hist[0].w, hist, d: scoreDelta(hist[0].w, hist[0].r, hist[1].r) });
  });
  return out;
}
function weeksStreak(mid) {
  const wk = ds => { const d = new Date(ds + 'T12:00'); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return dstr(d); };
  const set = new Set(S.checkins.filter(c => c.member_id === mid && c.date <= todayStr()).map(c => wk(c.date)));
  let n = 0, d = new Date(wk(todayStr()) + 'T12:00'); if (!set.has(dstr(d))) d.setDate(d.getDate() - 7);
  while (set.has(dstr(d))) { n++; d.setDate(d.getDate() - 7); }
  return n;
}
/* ---- Evolução > Treinos: análise dos treinos (presença, RX, fechou, sensações, comparação) ---- */
const TR_TYPES = { tempo: ['⏱', 'Por tempo'], rounds: ['🔁', 'AMRAP'], reps: ['🔢', 'Repetições'], kg: ['🏋️', 'Força / carga'], feito: ['✅', 'Sem score'], metros: ['📏', 'Distância'], hold: ['⏳', 'Sustentar'] };
/** Números de um período: check-ins, presença, scores, RX, fechou e sensações. */
function trainStats(mid, from, to) {
  const ci = new Set(S.checkins.filter(c => c.member_id === mid && c.date >= from && c.date <= to).map(c => c.date));
  const rs = S.wod_results.filter(r => r.member_id === mid).map(r => ({ r, w: wodById(r.wod_id) })).filter(x => x.w && x.w.date >= from && x.w.date <= to);
  const rxable = rs.filter(x => x.w.score_type !== 'feito'), finable = rs.filter(x => askFin(x.w) || (x.w.score_type === 'feito' && Number(x.r.value) > 0));
  const closed = x => x.w.score_type === 'feito' ? Number(x.r.value) === 1 : !!x.r.finished;
  const feels = rs.filter(x => x.r.feel), rpes = rs.filter(x => x.r.rpe);
  const pct = (a, b) => b ? Math.round(a / b * 100) : null;
  return { n: ci.size, pres: presence(mid, from, to), scores: rs.length, rs,
    rx: rxable.filter(x => x.r.rx).length, rxN: rxable.length, rxPct: pct(rxable.filter(x => x.r.rx).length, rxable.length),
    fin: finable.filter(closed).length, finN: finable.length, finPct: pct(finable.filter(closed).length, finable.length), closed,
    feel: FEEL_ORD.map(k => [k, feels.filter(x => x.r.feel === k).length]).filter(([k, n]) => n || k !== 2), feelN: feels.length, goodPct: pct(feels.filter(x => feelGood(x.r.feel)).length, feels.length),
    rpe: rpes.length ? rpes.reduce((a, x) => a + x.r.rpe, 0) / rpes.length : null };
}
function trainView(mid, own) {
  if (!S.trPer) S.trPer = '30';
  const t = todayStr(), per = S.trPer, m = memById(mid), voc = own ? 'você' : fName(m?.name);
  const len = per === 'ano' ? null : Number(per), from = per === 'ano' ? t.slice(0, 4) + '-01-01' : addDays(-(len - 1));
  const pTo = per === 'ano' ? `${+t.slice(0, 4) - 1}${t.slice(4)}` : addDays(-len), pFrom = per === 'ano' ? `${+t.slice(0, 4) - 1}-01-01` : addDays(-(2 * len - 1));
  const a = trainStats(mid, from, t), b = trainStats(mid, pFrom, pTo), perTxt = per === 'ano' ? `em ${t.slice(0, 4)}` : per === '30' ? 'nos últimos 30 dias' : 'nos últimos 3 meses';
  const allCi = [...new Set(S.checkins.filter(c => c.member_id === mid && c.date <= t).map(c => c.date))].sort();
  let h = seg('trPer', [['30', '30 dias'], ['90', '3 meses'], ['ano', `Ano ${t.slice(0, 4)}`]]);
  // investimento na saúde
  h += `<div class="tr-hero"><div class="tr-hero-n">${a.n}<small>${a.n === 1 ? ' treino' : ' treinos'}</small></div>
    <div class="tr-hero-t">${own ? 'Você investiu' : `${esc(voc)} investiu`} <b>${plural(a.n, 'hora', 'horas')}</b> ${own ? 'na sua saúde' : 'na saúde'} ${perTxt}.</div>
    <div class="tr-hero-s">${allCi.length ? `Desde ${MESES_LONGOS[+allCi[0].slice(5, 7) - 1]} de ${allCi[0].slice(0, 4)}: <b>${plural(allCi.length, 'treino')}</b>. ` : ''}Cada treino é um depósito na conta da saúde: mais energia, força e qualidade de vida. 💚</div></div>`;
  if (!a.n && !a.scores) return h + `<div class="empty">Nenhum treino ${perTxt}.${own ? ' Bora começar? Cada treino conta! 💪' : ''}</div>`;
  const tile = (v, lb, sub) => `<div class="stat"><div class="num">${v}</div><div class="small">${lb}</div>${sub ? `<div class="small muted">${sub}</div>` : ''}</div>`;
  h += `<div class="stats st3">${tile(a.pres.pct + '%', 'presença', `${a.pres.came} de ${a.pres.days} aulas`)}${tile(a.pres.miss, a.pres.miss === 1 ? 'falta' : 'faltas', a.pres.miss ? '' : 'nenhuma 👏')}${tile(a.scores, a.scores === 1 ? 'score lançado' : 'scores lançados')}
    ${tile(a.rxPct == null ? '–' : a.rxPct + '%', 'feitos RX', a.rxN ? `${a.rx} de ${a.rxN}` : '')}${tile(a.finPct == null ? '–' : a.finPct + '%', 'treinos fechados', a.finN ? `${a.fin} de ${a.finN}` : '')}${tile(a.rpe == null ? '–' : num1(a.rpe) + '<small style="font-size:13px">/10</small>', 'esforço médio', '')}</div>`;
  // sensações
  if (a.feelN) h += `<div class="group">Como ${own ? 'você se sentiu' : 'se sentiu'}</div><div class="kcard tr-feel">${a.feel.map(([k, n]) => `<div class="tr-fr"><span>${FEEL[k][0]} ${FEEL[k][1]}</span>${meter(n, a.feelN, feelGood(k) ? C_IN : k === 2 ? '#8a8f98' : '#e8a317')}<b>${n}</b></div>`).join('')}</div>
    <p class="small">${feelMsg(a.rs.filter(x => x.r.feel).sort((p, q) => q.w.date.localeCompare(p.w.date)).slice(0, 10), a.rpe)}</p>`;
  else if (own) h += '<p class="small muted">Dica: ao lançar o score, marque como se sentiu (😫 cansado até 🔥 voando). Assim aparece aqui a sua evolução de energia.</p>';
  // tipos de treino
  const types = {}; a.rs.forEach(x => { const k = TR_TYPES[x.w.score_type] ? x.w.score_type : 'reps', o = types[k] ||= { n: 0, rx: 0, fin: 0, finN: 0 }; o.n++; o.rx += !!x.r.rx && x.w.score_type !== 'feito'; if (askFin(x.w) || x.w.score_type === 'feito') { o.finN++; o.fin += a.closed(x); } });
  const tk = Object.keys(types).sort((p, q) => types[q].n - types[p].n);
  if (tk.length) h += `<div class="group">Por tipo de treino</div><div class="list">${tk.map(k => { const o = types[k]; return `<div class="card"><span class="ach-ic">${TR_TYPES[k][0]}</span><div class="card-main"><div class="card-t">${TR_TYPES[k][1]}</div>
      <div class="card-s">${[k !== 'feito' ? `${o.rx} RX` : '', o.finN ? `fechou ${o.fin} de ${o.finN}` : ''].filter(Boolean).join(' · ')}</div></div><div class="card-v"><b>${o.n}</b><div class="small">${o.n === 1 ? 'treino' : 'treinos'}</div></div></div>`; }).join('')}</div>`;
  // individual, dupla, trio, time
  const tm = [[1, '🙋', 'Individual'], [2, '👥', 'Dupla'], [3, '👨‍👩‍👦', 'Trio'], [4, '🤝', 'Quarteto ou mais']].map(([k, e, l]) => [e, l, a.rs.filter(x => Math.min(4, x.w.team_size || 1) === k).length]);
  if (a.rs.length) h += `<div class="group">Sozinho ou em equipe</div><div class="tr-team">${tm.map(([e, l, n]) => `<div class="${n ? '' : 'off'}"><b>${n}</b><span>${e} ${l}</span></div>`).join('')}</div>`;
  h += cardioBlock(mid, own, from, t, a.n, perTxt);
  // comparação com o período anterior
  const cmp = (lb, x, y, suf = '') => { const d = x == null || y == null ? null : x - y; return `<div class="tr-cmp-r"><span>${lb}</span><span class="muted">${y == null ? '–' : y + suf}</span><span>→</span><b>${x == null ? '–' : x + suf}</b><span class="tr-d ${d > 0 ? 'up' : d < 0 ? 'down' : ''}">${d == null || d === 0 ? '=' : (d > 0 ? '▲ ' : '▼ ') + Math.abs(d) + suf}</span></div>`; };
  h += `<div class="group">Comparando com ${per === 'ano' ? `o mesmo período de ${+t.slice(0, 4) - 1}` : 'o período anterior'}</div>
    <div class="kcard tr-cmp">${cmp('🗓 Treinos', a.n, b.n)}${cmp('📊 Presença', a.pres.days ? a.pres.pct : null, b.pres.days ? b.pres.pct : null, '%')}${cmp('🏅 RX', a.rxPct, b.rxPct, '%')}${cmp('✅ Fechados', a.finPct, b.finPct, '%')}${cmp('🔥 Bem ou voando', a.goodPct, b.goodPct, '%')}</div>
    <p class="small">${a.n > b.n ? `📈 ${own ? 'Você está' : esc(voc) + ' está'} treinando mais que antes. Isso é constância!` : a.n === b.n && a.n ? '👍 Mesmo ritmo do período anterior. Constância é tudo.' : b.n ? `💡 ${own ? 'Você treinou' : esc(voc) + ' treinou'} menos que no período anterior. Cada volta ao box já é uma vitória.` : ''}</p>`;
  // mês a mês
  const ms = monthKeys(6).map(k => { const e = `${k}-31` > t ? t : `${k}-31`, x = trainStats(mid, k + '-01', e); return { k, ...x }; }), mx = Math.max(1, ...ms.map(x => x.n));
  h += `<div class="group">Mês a mês</div><div class="kcard tr-months"><div class="tr-mh"><span></span><span>Treinos</span><span>RX</span><span>Fechou</span><span>🔥🙂</span></div>${ms.map(x => `<div class="tr-mr"><span>${MESES[+x.k.slice(5) - 1]}</span><span class="tr-bar"><i style="width:${x.n / mx * 100}%"></i><b>${x.n}</b></span><span>${x.rxPct == null ? '–' : x.rxPct + '%'}</span><span>${x.finPct == null ? '–' : x.finPct + '%'}</span><span>${x.goodPct == null ? '–' : x.goodPct + '%'}</span></div>`).join('')}</div>`;
  // treinos repetidos
  const rp = repeats(mid);
  if (rp.length) h += `<div class="group">Treinos repetidos: ${own ? 'sua' : 'a'} evolução</div><div class="list">${rp.slice(0, 6).map(x => { const p = x.hist[0], q = x.hist[1], sp = wodScore(p.w, p.r), sq = wodScore(q.w, q.r);
    return `<button class="card" data-act="open-wod" data-id="${esc(p.w.id)}"><div class="card-main"><div class="card-t">${esc(p.w.title)}</div><div class="card-s">${fmtShort(q.w.date)}: ${esc(sq.v)} ${esc(sq.u)} → ${fmtShort(p.w.date)}: <b>${esc(sp.v)} ${esc(sp.u)}</b></div></div>
      <div class="card-v"><span class="cmp-d ${x.d.tone}">${x.d.tone === 'up' ? '▲' : x.d.tone === 'down' ? '•' : '='} ${esc(x.d.txt)}</span></div></button>`; }).join('')}</div>`;
  return h + `<p class="small muted" style="margin-top:14px">Tudo vem dos check-ins e dos scores lançados. ${own ? 'Quanto mais você lança, mais completa fica a sua análise.' : ''}</p>`;
}
/* ---- Uso do app (só coaches): quem mais entra no app ---- */
function usoView() {
  if (!S.usoPer) S.usoPer = '30';
  // busca os acessos de novo ao abrir (no máximo a cada 30 s), para ver quem entrou agora há pouco
  if (!usoView.at || Date.now() - usoView.at > 3e4) { usoView.at = Date.now(); DB.all('app_usage').then(r => { S.app_usage = r; if (S.alMode === 'uso') render(); }).catch(() => {}); }
  const t = todayStr(), n = Number(S.usoPer), from = addDays(-(n - 1)), us = S.app_usage || [];
  const first = us.reduce((a, u) => !a || u.date < a ? u.date : a, '');
  const st = S.members.filter(m => m.active && !m.is_admin), by = {};
  us.filter(u => u.date >= from && u.date <= t).forEach(u => { const x = by[u.member_id] ||= { d: 0, o: 0 }; x.d++; x.o += Number(u.opens); });
  const today = new Set(us.filter(u => u.date === t).map(u => u.member_id)), wk = new Set(us.filter(u => u.date >= addDays(-6)).map(u => u.member_id));
  // quem abriu o app hoje antes de começar a contagem conta como pelo menos 1 acesso
  st.forEach(m => { if (seenDays(m) === 0 && !us.some(u => u.member_id === m.id && u.date === t)) { const x = by[m.id] ||= { d: 0, o: 0 }; x.d++; x.o++; today.add(m.id); wk.add(m.id); } });
  const last = m => m.last_seen_at ? new Date(m.last_seen_at).getTime() : 0;
  const rows = st.map(m => ({ m, ...(by[m.id] || { d: 0, o: 0 }) })).sort((a, b) => b.o - a.o || b.d - a.d || last(b.m) - last(a.m)); // quem mais entrou primeiro
  const seen = m => { const k = seenDays(m); return k === Infinity ? 'nunca entrou' : k === 0 ? 'hoje' : k === 1 ? 'ontem' : `há ${k} dias`; };
  let h = seg('usoPer', [['1', 'Hoje'], ['7', '7 dias'], ['30', '30 dias'], ['90', '3 meses']]);
  h += `<div class="stats three"><div class="stat"><div class="num">${today.size}</div><div class="small">entraram hoje</div></div><div class="stat"><div class="num">${wk.size}</div><div class="small">entraram na semana</div></div><div class="stat"><div class="num">${st.length - wk.size}</div><div class="small">não entraram na semana</div></div></div>`;
  h += `<div class="group">${n === 1 ? 'Quem mais entrou hoje' : 'Quem mais entrou no período'}</div><div class="list">${rows.map((r, i) => `<button class="card" data-act="open-member" data-id="${esc(r.m.id)}"><span class="idx num" style="min-width:28px;text-align:center;color:var(--muted)">${r.d ? i + 1 : '–'}</span><div class="card-main"><div class="card-t">${esc(r.m.name)}</div><div class="card-s">Último acesso: ${seen(r.m)}</div></div>
    <div class="card-v" style="text-align:right">${!r.d ? '<span class="small muted">não entrou</span>' : n === 1 ? `<b>${r.o}×</b><div class="small muted">${r.o === 1 ? 'acesso' : 'acessos'} hoje</div>` : `<b>${r.o}×</b><div class="small muted">em ${plural(r.d, 'dia')}</div>`}</div></button>`).join('')}</div>`;
  return h + `<p class="small muted" style="margin-top:12px">🔒 Só os coaches veem. A lista vai de quem mais entrou para quem menos entrou. "×" = quantas vezes entrou; "em X dias" = em quantos dias diferentes abriu o app (conta de novo quando a pessoa volta ao app depois de 10 minutos).${first ? ` Contando desde ${fmtShort(first)}.` : ' Começa a contar a partir de hoje.'}</p>`;
}
/* ---- cardio por conta do aluno ---- */
const CDK = { corrida: ['🏃', 'Corrida'], caminhada: ['🚶', 'Caminhada'], bike: ['🚴', 'Bike'], remo: ['🚣', 'Remo'], natacao: ['🏊', 'Natação'], outro: ['💬', 'Outro'] };
const hm = min => { const h = Math.floor(min / 60), m = Math.round(min % 60); return h ? `${h}h${m ? pad2(m) : ''}` : `${m} min`; };
function cardioBlock(mid, own, from, to, nTrain, perTxt) {
  const xs = (S.cardio_logs || []).filter(c => c.member_id === mid && c.date >= from && c.date <= to).sort((a, b) => b.date.localeCompare(a.date) || String(b.created_at).localeCompare(String(a.created_at)));
  const cMin = xs.reduce((a, c) => a + Number(c.minutes), 0), tMin = nTrain * 60, tot = cMin + tMin, days = new Set(xs.map(c => c.date)).size;
  let h = `<div class="group row" style="align-items:center">🏃 Cardio e horas dedicadas<span class="spacer"></span>${own ? '<button class="btn sm" data-act="cardio-new">+ Lançar cardio</button>' : ''}</div>`;
  if (!tot) return h + `<div class="empty">${own ? 'Fez uma corrida, bike ou caminhada por conta? Lance aqui em 2 toques e veja quanto tempo você dedica a você.' : 'Nenhum cardio lançado.'}</div>`;
  const deg = tot ? cMin / tot * 360 : 0;
  h += `<div class="kcard tr-pie-card"><div class="tr-pie" style="background:conic-gradient(#e8a317 0 ${deg}deg,#3fb87a ${deg}deg 360deg)"><div><b>${hm(tot)}</b><span>dedicadas</span></div></div>
    <div class="tr-pie-leg"><div><i style="background:#3fb87a"></i>🏋️ Treinos no box<b>${hm(tMin)}</b></div><div><i style="background:#e8a317"></i>🏃 Cardio<b>${hm(cMin)}</b></div>
    <div class="small muted">${perTxt[0].toUpperCase() + perTxt.slice(1)}${cMin ? ` · cardio em ${plural(days, 'dia')} · média ${hm(Math.round(cMin / days))} por dia` : ''}</div></div></div>`;
  if (xs.length) {
    const kinds = Object.keys(CDK).map(k => { const ks = xs.filter(c => (CDK[c.kind] ? c.kind : 'outro') === k); return { k, n: ks.length, min: ks.reduce((a, c) => a + Number(c.minutes), 0), last: ks[0]?.date }; }).filter(z => z.n).sort((a, b) => b.min - a.min);
    h += `<div class="list" style="margin-top:10px">${kinds.map(z => `<button class="card" data-act="cardio-kind" data-k="${z.k}" data-m="${esc(mid)}" data-f="${esc(from)}"><span class="ach-ic">${CDK[z.k][0]}</span><div class="card-main"><div class="card-t">${CDK[z.k][1]}</div><div class="card-s">${plural(z.n, 'vez', 'vezes')} · última ${fmtShort(z.last).slice(0, 5)}</div></div><div class="card-v"><b>${hm(z.min)}</b></div><span class="chev">›</span></button>`).join('')}</div>`;
  }
  return h;
}
/** Detalhes de um tipo de cardio: cada dia lançado (toque para editar). */
function sheetCardioKind(k, mid, from) {
  const own = mid === S.me.id, xs = (S.cardio_logs || []).filter(c => c.member_id === mid && c.date >= from && (CDK[c.kind] ? c.kind : 'outro') === k).sort((a, b) => b.date.localeCompare(a.date));
  if (!xs.length) return closeSheet();
  openSheet(`${sheetHead(`${CDK[k][0]} ${CDK[k][1]}`, `${hm(xs.reduce((a, c) => a + Number(c.minutes), 0))} em ${plural(xs.length, 'vez', 'vezes')}`)}
    <div class="list">${xs.map(c => `<button class="card" ${own ? `data-act="cardio-edit" data-id="${esc(c.id)}"` : 'disabled'}><div class="card-main"><div class="card-t">${WEEKDAYS[new Date(c.date + 'T12:00').getDay()]}, ${fmtShort(c.date).slice(0, 5)}</div></div><div class="card-v"><b>${hm(Number(c.minutes))}</b></div>${own ? '<span class="chev">›</span>' : ''}</button>`).join('')}</div>`, {});
}
function sheetCardio(c) {
  const mins = [15, 20, 30, 40, 45, 60], cur = c ? Number(c.minutes) : 30;
  openSheet(`${sheetHead(c ? '🏃 Editar cardio' : '🏃 Lançar cardio', 'Corrida, bike, caminhada… o que você fez por conta, fora do box.')}
    <form data-form="cardio" novalidate>
      <label class="f">Dia<input type="date" name="date" value="${esc(c?.date || todayStr())}" max="${todayStr()}" required></label>
      <div class="f"><span>Tipo</span><div class="chips">${Object.entries(CDK).map(([k, [e, l]]) => radio('kind', k, (c?.kind || 'corrida') === k, `${e} ${l}`)).join('')}</div></div>
      <div class="f"><span>Quanto tempo?</span><div class="chips">${mins.map(m => radio('min', m, cur === m, `${m} min`)).join('')}</div></div>
      <label class="f">Outro tempo (minutos)<input name="other" inputmode="numeric" value="${mins.includes(cur) ? '' : cur}" placeholder="Ex.: 50"></label>
      <button class="btn wide">${c ? 'Salvar' : 'Lançar'}</button>
      ${c ? `<button type="button" class="btn danger wide" style="margin-top:10px" data-act="cardio-del" data-id="${esc(c.id)}">Apagar</button>` : ''}
    </form>`, { cardio: c });
}
function progressCard() {
  if (coach()) return '';
  const n = S.wod_results.filter(r => r.member_id === S.me.id).length, rep = repeats(S.me.id), up = rep.filter(x => x.d.tone === 'up').length;
  return `<button class="alert prog" data-act="progress"><span class="cake">📈</span><span><b>Meu progresso</b><br><span class="small">${n ? `${plural(n, 'treino registrado', 'treinos registrados')}${rep.length ? ` · melhorou em ${up} de ${plural(rep.length, 'treino repetido', 'treinos repetidos')}` : ''}` : 'Registre seus scores e acompanhe sua evolução'}</span></span><span class="spacer"></span>›</button>`;
}
/* Dicas a partir das observações que o aluno escreve no score. Tema = palavras que aparecem + o que treinar. */
const OBS_TEMAS = [
  ['pernas', '🦵', 'Pernas fracas ou cansadas', /\b(?:pernas?|coxas?|quadriceps?|posterior|gluteos?|panturrilhas?)\b/, /fra(?:c|qu)\w*|pesad\w*|cansad\w*|queim\w*|trav\w*|mort\w*|bamba\w*|trem\w*|nao aguent\w*|acab\w*|explod\w*|sem forca|falt\w*/,
    ['Agachamento com kettlebell ou halter (goblet): 4×12, com descida controlada.', 'Afundo com halter e step-up na caixa: 3×10 em cada perna.', 'Agachamento livre e cadeirinha na parede (3×45 s) para resistência.', 'Posterior e glúteo: stiff com halter, KB swing e ponte de glúteo.']],
  ['folego', '🫁', 'Fôlego / cardio', /\b(?:folego|sem ar|ofeg\w*|respira\w*|cardio|gas|pulm\w*|cora\w*)\b/, /./,
    ['Base aeróbica: 1 a 2× por semana, 30 a 40 min de corrida leve ou remo (num ritmo em que dá para conversar).', 'Intervalado: 8 a 10 tiros de 200 m de corrida ou 250 m de remo, com 1 min de descanso.', 'Corda: 5 blocos de 1 min pulando e 1 min parado.', 'No treino, comece num ritmo que dá para manter até o fim.']],
  ['ombro', '🔄', 'Ombro', /\bombros?\b/, /./,
    ['Ativação de manguito com elástico (rotação externa) antes do treino: 2×15.', 'Mobilidade com PVC (deslocamento) e escápula na barra fixa: 2×10.', 'Força com carga leve: desenvolvimento e remada com halter.']],
  ['lombar', '🧱', 'Lombar / costas', /\b(?:lombar|costas|coluna)\b/, /./,
    ['Core: dead bug, bird dog e prancha, 3× na semana.', 'Técnica do KB swing e do stiff com halter leve, coluna neutra.', 'Superman e ponte de glúteo para fortalecer lombar e glúteo.']],
  ['pegada', '✊', 'Pegada / antebraço / mãos', /\b(?:pegada|antebracos?|grip|maos?|calos?|soltei|solta\w*)\b/, /./,
    ['Pendurado na barra fixa (dead hang): 3× o máximo que conseguir.', 'Farmer carry com halter ou kettlebell pesado: 4× 30 m.', 'Lixe os calos e use munhequeira/grip se a mão abrir.']],
  ['joelho', '🦿', 'Joelho', /\bjoelhos?\b/, /./,
    ['Fortalecer glúteo e quadríceps: ponte de glúteo, step-down lento na caixa e cadeirinha na parede.', 'Mobilidade de tornozelo na parede antes de agachar.', 'Reduza a carga ou a amplitude e avise o coach.']],
  ['punho', '✋', 'Punho', /\bpunhos?\b/, /./,
    ['Mobilidade de punho em 4 apoios antes do treino.', 'Fortalecer antebraço: rosca de punho com halter leve e farmer carry.', 'No front rack, mantenha os cotovelos altos e a pegada mais solta.']],
  ['lpo', '🏋️', 'Técnica de LPO', /\b(?:snatch|arranco|clean|arremesso|jerk|lpo|tecnica)\b/,/dificil|melhor\w*|nao consegu\w*|ruim|pior|fra(?:c|qu)\w*|trav\w*|err\w*|perdi|pesad\w*|queim\w*|sofr\w*|cansad\w*|falh\w*/,
    ['Técnica com PVC ou barra leve antes da aula: 3×5 de cada fase (hang, power, full).', 'Snatch e clean com halter leve ajudam a pegar o movimento.', 'Peça para o coach filmar uma repetição e corrigir um ponto por vez.']],
  ['gin', '🤸', 'Ginástica (barra, corda, HSPU)', /\b(?:pull ?ups?|barra fixa|barras|muscle ?ups?|hspu|t2b|toes|pes? na barra|double ?unders?|du|corda|kipping|parada de mao|flex(?:ao|oes)|push ?ups?)\b/,/dificil|melhor\w*|nao consegu\w*|ruim|pior|fra(?:c|qu)\w*|trav\w*|err\w*|perdi|pesad\w*|queim\w*|sofr\w*|cansad\w*|falh\w*/,
    ['Barra fixa: pull-up negativo (descida lenta) 3×5 e remada com halter.', 'Toes to bar: hollow e arch na barra fixa 3×10 para pegar o kipping.', 'Corda: 3 min por dia de single e tentativas de double under.', 'HSPU: pike push-up com os pés na caixa e parada de mão na parede 3×30 s.', 'Flexão: 3× o máximo com boa técnica; se precisar, apoie as mãos na caixa.']],
  ['energia', '😴', 'Cansaço geral / energia', /\b(?:sono|dormi\w*|exaust\w*|sem energia|fadiga|cansad[oa]s?|cansei|morto|morta|destruid[oa])\b/, /./,
    ['Dormir 7 a 8 horas é o que mais ajuda a recuperar.', 'Coma algo leve 1 a 2 horas antes do treino e beba água ao longo do dia.', 'Em semana pesada, faça uma aula mais leve (scaled) para o corpo recuperar.']]];
const OBS_DOR = /\b(?:dor|doi|doendo|doeu|lesao|lesion\w*|machuc\w*|torci|contratura|inflam\w*)\b/;
/** Temas que aparecem nas observações do aluno (mais citados primeiro). */
function obsTemas(mine) {
  const xs = mine.filter(x => x.r.notes).map(x => ({ ...x, n: normTxt(x.r.notes) })).sort((a, b) => b.w.date.localeCompare(a.w.date));
  return { total: xs.length, dor: xs.filter(x => OBS_DOR.test(x.n)), temas: OBS_TEMAS.map(([k, ic, name, re, re2, tips]) => ({ k, ic, name, tips, hits: xs.filter(x => re.test(x.n) && re2.test(x.n)) })).filter(t => t.hits.length).sort((a, b) => b.hits.length - a.hits.length || b.hits[0].w.date.localeCompare(a.hits[0].w.date)) };
}
function progressView() {
  const mid = S.me.id, t = todayStr(), mine = S.wod_results.filter(r => r.member_id === mid).map(r => ({ r, w: wodById(r.wod_id) })).filter(x => x.w);
  const ci = S.checkins.filter(c => c.member_id === mid && c.date <= t);
  const months = monthKeys(6).map(k => ({ k, n: ci.filter(c => c.date.slice(0, 7) === k).length }));
  const cur = months[5], prev = months[4], maxM = Math.max(1, ...months.map(m => m.n));
  const prevSame = ci.filter(c => c.date.slice(0, 7) === prev.k && c.date.slice(8, 10) <= t.slice(8, 10)).length; // mesmo período do mês passado
  const since = d => dstr(new Date(Date.now() - d * 864e5));
  const win = (a, b) => mine.filter(x => x.w.date > since(a) && x.w.date <= since(b));
  const rxPct = xs => xs.length ? Math.round(xs.filter(x => x.r.rx).length / xs.length * 100) : null;
  const rxNow = rxPct(win(30, 0)), rxBefore = rxPct(win(90, 30));
  const timed = mine.filter(x => x.w.score_type === 'tempo'), capPct = timed.length ? Math.round(timed.filter(x => x.r.finished).length / timed.length * 100) : null;
  const rpes = mine.filter(x => x.r.rpe).sort((a, b) => b.w.date.localeCompare(a.w.date)), rpeAvg = rpes.length ? rpes.slice(0, 10).reduce((a, x) => a + x.r.rpe, 0) / Math.min(10, rpes.length) : null;
  const feels = mine.filter(x => x.r.feel).sort((a, b) => b.w.date.localeCompare(a.w.date)).slice(0, 10);
  const rep = repeats(mid), streak = weeksStreak(mid);
  const weekAvg = (() => { const days = Math.max(1, Math.min(30, daysSince(ci.reduce((mn, c) => !mn || c.date < mn ? c.date : mn, '') || t) + 1)); return ci.filter(c => c.date > since(30)).length / (days / 7); })();
  const trend = (a, b, suf) => a == null || b == null || a <= b ? '' : `<div class="small" style="color:${C_IN}">▲ ${a - b}${suf} vs antes</div>`;
  // KPIs extras
  const ci30 = ci.filter(c => c.date > since(30)), sc30 = mine.filter(x => x.w.date > since(30) && x.w.score_type !== 'feito');
  const wods30 = new Set(S.wods.filter(w => w.date > since(30) && w.date <= t && w.score_type !== 'feito' && ci30.some(c => c.date === w.date)).map(w => w.id));
  const regPct = wods30.size ? Math.min(100, Math.round(sc30.filter(x => wods30.has(x.w.id)).length / wods30.size * 100)) : null;
  const wdC = [0, 0, 0, 0, 0, 0, 0]; ci.filter(c => c.date > since(90)).forEach(c => wdC[weekdayOf(c.date)]++); const wdBest = wdC.indexOf(Math.max(...wdC));
  const hrC = {}; ci.filter(c => c.date > since(90) && c.time).forEach(c => { const h = String(c.time).slice(0, 5); hrC[h] = (hrC[h] || 0) + 1; }); const hrBest = Object.entries(hrC).sort((a, b) => b[1] - a[1])[0];
  const prs90 = S.pr_results.filter(r => r.member_id === mid && String(resDate(r) || '') > since(90)).length;
  const repUp = rep.filter(x => x.d.tone === 'up').length;
  const feel30 = mine.filter(x => x.r.feel && x.w.date > since(30)), goodPct = feel30.length ? Math.round(feel30.filter(x => feelGood(x.r.feel)).length / feel30.length * 100) : null;
  const ob = obsTemas(mine);
  const kpi = (v, l) => `<div class="stat"><div class="num">${v}</div><div class="small">${l}</div></div>`;
  const extra = [regPct != null ? kpi(regPct + '%', 'Treinos com score lançado (30 dias)') : '', prs90 ? kpi(prs90, 'PRs lançados (90 dias)') : '', rep.length ? kpi(`${repUp}/${rep.length}`, 'Treinos repetidos em que melhorou') : '',
    goodPct != null ? kpi(goodPct + '%', 'Treinos em que se sentiu bem (30 dias)') : '', wdC[wdBest] ? kpi(WEEKDAYS[wdBest].slice(0, 3), 'Dia que você mais treina') : '', hrBest ? kpi(hrBest[0], 'Seu horário favorito') : ''].filter(Boolean).join('');
  const insights = `    <div class="group">📝 O que suas observações dizem</div>
    ${ob.temas.length ? `<div class="list">${ob.temas.slice(0, 4).map(tm => `<details class="kcard obs-tip"${tm === ob.temas[0] ? ' open' : ''}><summary><b>${tm.ic} ${esc(tm.name)}</b><span class="small muted"> · citado em ${plural(tm.hits.length, 'treino')}</span></summary>
      <p class="small muted" style="margin:6px 0">Última vez (${fmtShort(tm.hits[0].w.date)}): “${esc(String(tm.hits[0].r.notes).slice(0, 120))}”</p>
      <div class="small" style="font-weight:700;margin:8px 0 4px">💡 Ideias com o que tem no ${GYM}</div><ul class="obs-ul">${tm.tips.map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>`).join('')}</div>
      ${(() => { if (!S.coachPhone && !S.coachTried) { S.coachTried = true; loadCoachPhone().then(() => { if (S.coachPhone) render(); }); }
        const l = S.coachPhone ? waLink({ phone: S.coachPhone }, `Oi, coach! Aqui é ${S.me.name}. Vi no app do ${GYM} que preciso melhorar em: ${ob.temas.slice(0, 3).map(tm => tm.name.toLowerCase()).join(', ')}. Pode montar um plano de treino para mim? 💪`) : '';
        return `<div class="kcard wa-sug" style="margin-top:10px"><p>🧑‍🏫 <b>Fale com o seu coach sobre o que você viu aqui.</b> Ele é a melhor pessoa para montar um plano de treino para você e corrigir esse ponto.</p>${l ? `<a class="btn wide wa" href="${esc(l)}" target="_blank" rel="noopener">📲 Falar com o coach</a>` : ''}</div>`; })()}`
      : `<div class="empty">${ob.total ? 'Suas observações ainda não falam de algo para melhorar.' : 'Escreva como foi o treino no campo <b>Observação</b> ao lançar o score (ex.: "senti as pernas fracas"). O app lê e te dá dicas do que treinar.'}</div>`}
    ${ob.dor.length ? `<div class="kcard wa-sug" style="margin-top:10px"><p>🩹 <b>Você citou dor em ${plural(ob.dor.length, 'treino')}</b> (última em ${fmtShort(ob.dor[0].w.date)}). Avise o coach antes da aula para adaptar o treino e, se continuar, procure um fisioterapeuta.</p></div>` : ''}`;
  return `${back()}<h1 class="h1">Meu progresso</h1><p class="sub">O ${GYM} pensou em cada detalhe para você evoluir: aqui você vê onde está, o quanto já cresceu e o que treinar para ir além. 💪</p>
    <div class="stats">
      <div class="stat"><div class="num">${cur.n}</div><div class="small">Treinos em ${monthName(cur.k)}</div>${cur.n > prevSame && prevSame ? `<div class="small" style="color:${C_IN}">▲ ${cur.n - prevSame} vs mesmo período de ${monthName(prev.k)}</div>` : ''}</div>
      <div class="stat"><div class="num">${num1(weekAvg)}</div><div class="small">Treinos por semana (últimos 30 dias)</div></div>
      <div class="stat"><div class="num">${streak}</div><div class="small">${streak === 1 ? 'Semana seguida' : 'Semanas seguidas'} treinando 🔥</div></div>
      <div class="stat"><div class="num">${rxNow == null ? '–' : rxNow + '%'}</div><div class="small">Treinos feitos RX (30 dias)</div>${trend(rxNow, rxBefore, ' pts')}</div>
      ${capPct != null ? `<div class="stat"><div class="num">${capPct}%</div><div class="small">Fechou no time cap</div></div>` : ''}
      ${rpeAvg != null ? `<div class="stat"><div class="num">${num1(rpeAvg)}<small style="font-size:14px">/10</small></div><div class="small">Esforço médio (${rpes.length === 1 ? 'último treino' : `últimos ${Math.min(10, rpes.length)} treinos`})</div></div>` : ''}${extra}</div>
    ${insights}
    <div class="group">Check-ins por mês</div>
    <div class="kcard klist">${months.map(m => `<div class="krow"><span class="kt">${monthName(m.k).slice(0, 3)}</span>${meter(m.n, maxM, C_IN)}<span class="kn">${m.n}</span></div>`).join('')}</div>
    <div class="group">Treinos repetidos</div>
    ${rep.length ? `<div class="list">${rep.map(x => { const a = x.hist[0], b = x.hist[1], sa = wodScore(a.w, a.r), sb = wodScore(b.w, b.r);
      return `<button class="card" data-act="open-wod" data-id="${esc(a.w.id)}"><div class="card-main"><div class="card-t">${esc(a.w.title)}</div>
        <div class="card-s">${fmtShort(b.w.date)}: ${esc(sb.v)} ${esc(sb.u)} → ${fmtShort(a.w.date)}: <b>${esc(sa.v)} ${esc(sa.u)}</b> · feito ${plural(x.hist.length, 'vez', 'vezes')}</div></div>
        <div class="card-v"><span class="cmp-d ${x.d.tone}">${x.d.tone === 'up' ? '▲' : x.d.tone === 'down' ? '•' : '='} ${esc(x.d.txt)}</span></div></button>`; }).join('')}</div>`
      : '<div class="empty">Quando o coach repetir um treino (mesmo nome ou mesmo texto), a comparação aparece aqui.</div>'}
    ${feels.length ? `<div class="group">Como você se sentiu (últimos treinos)</div><div class="kcard feel-row">${feels.slice().reverse().map(x => `<span title="${fmtShort(x.w.date)}">${FEEL[x.r.feel][0]}</span>`).join('')}</div>
      <p class="small">${feelMsg(feels, rpeAvg)}</p>` : ''}
    <div class="kcard wa-sug" style="margin-top:14px"><p>🚀 <b>Você tem tudo para evoluir.</b> Lance o score de todo treino e conte nas observações como foi. Quanto mais você registra, mais o app te mostra o caminho.</p></div>`;
}

/* ---- Aniversários (só administradores) ---- */
const dDiff = (a, b) => { const p = s => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); }; return Math.round((p(b) - p(a)) / 86400000); };
const plural = (n, s, p) => `${n} ${n === 1 ? s : (p || s + 's')}`;
/** Recado para o aluno não esquecer do check-in (a partir de janeiro, sem check-in não entra na aula). */
const ciDayTxt = d => d === todayStr() ? 'hoje' : d === addDays(-1) ? `ontem (${fmtShort(d).slice(0, 5)})` : `${WEEKDAYS[weekdayOf(d)].toLowerCase()} (${fmtShort(d).slice(0, 5)})`;
const ciRemindText = (m, d) => `Oi, ${fName(m.name)}! Tudo bem? 💪\n\nVi que você veio treinar ${ciDayTxt(d)} sem o check-in no app. 📅\n\nNas próximas aulas, não esquece de fazer o check-in até 10 minutos antes do horário. A partir de janeiro, quem não fizer o check-in não vai poder entrar na aula, combinado? Assim o coach prepara tudo certinho para quem vem.\n\n📲 Link do app: ${location.origin + location.pathname}\nSe trocou de celular ou perdeu o atalho, abre o link e coloca na tela inicial (no iPhone: Compartilhar › Adicionar à Tela de Início; no Android: menu ⋮ › Adicionar à tela inicial).\n\nQualquer dúvida, me chama! 😉`;
/** Escolher o dia em que o aluno veio sem check-in e abrir o WhatsApp com o recado. */
function sheetCiRemind(m, d) {
  d = d || todayStr(); const ds = [0, -1, -2, -3].map(addDays);
  openSheet(`${sheetHead('📅 Veio sem check-in', `${esc(shortName(nameKey(m.name)))} · em que dia veio treinar sem fazer o check-in?`)}
    <div class="chips">${ds.map(x => `<button class="chip${x === d ? ' on' : ''}" data-act="ci-remind" data-id="${esc(m.id)}" data-d="${x}">${x === todayStr() ? 'Hoje' : x === addDays(-1) ? 'Ontem' : WEEKDAYS[weekdayOf(x)].slice(0, 3)} ${fmtShort(x).slice(0, 5)}</button>`).join('')}</div>
    <label class="f">Outro dia<input type="date" max="${todayStr()}" value="${d}" data-change="ciday" data-id="${esc(m.id)}"></label>
    <div class="kcard" style="white-space:pre-line;font-size:14px;line-height:1.45">${esc(ciRemindText(m, d))}</div>
    <a class="btn wa wide" style="margin-top:12px" href="${esc(waLink(m, ciRemindText(m, d)))}" target="_blank" rel="noopener">Enviar no WhatsApp</a>`);
}
const waBtn = (m, text, label) => { const l = waLink(m, text), k = label === 'Cobrar' ? ' charge' : label === 'Lembrar' ? ' remind' : ''; return l ? `<a class="btn sm wa${k}" href="${esc(l)}" target="_blank" rel="noopener">${label}</a>` : ''; };
const isLeap = y => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
function nextBday(m) {
  if (!m.birth_date) return null;
  const t = todayStr(), md = m.birth_date.slice(5, 10), at = y => `${y}-${md === '02-29' && !isLeap(y) ? '02-28' : md}`;
  let y = +t.slice(0, 4), ds = at(y); if (ds < t) ds = at(++y);
  return { date: ds, days: dDiff(t, ds), age: y - +m.birth_date.slice(0, 4) };
}
const bdayList = () => S.members.filter(m => m.active && m.birth_date).map(m => ({ m, ...nextBday(m) })).sort((a, b) => a.days - b.days || a.m.name.localeCompare(b.m.name, 'pt-BR'));
const bdayMsg = m => `Parabéns, ${firstName(m.name)}! 🎉🎂 Toda a família ${GYM} te deseja um feliz aniversário, muita saúde e muitos PRs! 💪`;
/** "da Stephanie", "do Coach Thiago": artigo pelo sexo cadastrado (sem sexo: "de"). */
/** Nome padronizado: "LARISSA MORAES" -> "Larissa Moraes", "ana de souza" -> "Ana de Souza", "( VITOR )Claudemir" -> "(Vitor) Claudemir". */
const NAME_LOW = new Set(['da', 'de', 'do', 'das', 'dos', 'e', 'di', 'du']);
const normName = n => String(n || '').replace(/\(\s*([^)]*?)\s*\)\s*/g, '($1) ').trim().split(/\s+/).map((w, i) => {
  const lw = w.toLocaleLowerCase('pt-BR'), cap = x => x.split('-').map(p => p.charAt(0).toLocaleUpperCase('pt-BR') + p.slice(1)).join('-');
  if (lw.startsWith('(')) return '(' + cap(lw.slice(1));
  return i > 0 && NAME_LOW.has(lw) ? lw : cap(lw);
}).join(' ');
const shortName = n => { const w = String(n || '').trim().split(/\s+/); return w.length > 1 ? `${w[0]} ${w[w.length - 1]}` : w[0] || ''; };
const bdayWho = b => `${b.sex === 'F' ? 'da' : b.sex === 'M' ? 'do' : 'de'} ${b.is_admin ? 'Coach ' + firstName(b.name) : shortName(b.name)}`;
/** Aniversariantes de hoje: coach calcula com a lista completa; aluno recebe só os nomes pelo banco. */
const todayBdays = () => S.me?.is_admin ? bdayList().filter(x => x.days === 0).map(x => ({ id: x.m.id, name: x.m.name, sex: x.m.sex, is_admin: x.m.is_admin, age: x.age, m: x.m })) : (S.bdays || []);
function bdayCard() {
  return todayBdays().map(b => `<div class="alert bday"><span class="cake">🎂</span><span><b>Hoje é aniversário ${esc(bdayWho(b))}</b>${b.age ? `<br><span class="small">${plural(b.age, 'ano')}</span>` : ''}</span><span class="spacer"></span>${b.m ? waBtn(b.m, bdayMsg(b.m), 'Parabéns') : ''}</div>`).join('');
}
/** Para o aluno: uma linha só com todos os aniversariantes do dia. */
function bdayLineMe() {
  const bs = todayBdays(); if (!bs.length) return '';
  const mine = bs.find(b => b.id && b.id === S.me?.id), others = bs.filter(b => b !== mine);
  const join = xs => xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' e ' + xs[xs.length - 1];
  return `${mine ? `<div class="alert bday"><span class="cake">🎉</span><span><b>Hoje é o seu aniversário! Parabéns!</b><br><span class="small">Toda a família ${esc(GYM)} te deseja muita saúde e muitos PRs 💪</span></span></div>` : ''}${others.length ? `<div class="alert bday"><span class="cake">🎂</span><span><b>Hoje é aniversário ${esc(join(others.map(bdayWho)))}</b><br><span class="small">Dá os parabéns no treino! 🎉</span></span></div>` : ''}`;
}
function bdayView() {
  const list = bdayList(), missing = S.members.filter(m => m.active && !m.birth_date && !m.is_admin).length;
  const soon = list.filter(x => x.days <= 30), later = list.filter(x => x.days > 30);
  const row = x => `<div class="away"><button class="card-main lnk" data-act="open-member" data-id="${esc(x.m.id)}"><div class="card-t">${x.days === 0 ? '🎂 ' : ''}${esc(x.m.name)}</div>
    <div class="card-s">${x.date.slice(8)}/${x.date.slice(5, 7)} · faz ${plural(x.age, 'ano')} · ${x.days === 0 ? '<b>hoje!</b>' : x.days === 1 ? 'amanhã' : `em ${x.days} dias`}</div></button>
    <div class="row" style="gap:6px;justify-content:flex-end">${x.days === 0 ? waBtn(x.m, bdayMsg(x.m), 'Parabéns') : ''}</div></div>`;
  let h = '';
  h += `<div class="group">Próximos 30 dias</div>${soon.length ? `<div class="list">${soon.map(row).join('')}</div>` : '<div class="empty">Ninguém faz aniversário nos próximos 30 dias.</div>'}`;
  if (later.length) h += `<div class="group">Depois</div><div class="list">${later.map(row).join('')}</div>`;
  h += ageView();
  if (missing) h += `<p class="small">${plural(missing, 'aluno')} sem data de nascimento. Abra o aluno em “Alunos” para cadastrar.</p>`;
  return h;
}

/* ---- tempo de MyCross: reconhecimento nos marcos (1, 3 e 6 meses e cada ano) ---- */
const joinedOf = m => m?.joined_at || (m?.created_at ? String(m.created_at).slice(0, 10) : '');
function addMonthsStr(ds, n) {
  const [y, m, d] = ds.split('-').map(Number), base = new Date(y, m - 1 + n, 1), last = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
  return `${base.getFullYear()}-${pad2(base.getMonth() + 1)}-${pad2(Math.min(d, last))}`;
}
/** "1 ano e 3 meses", "8 meses", "12 dias" */
function tenureTxt(ds) {
  if (!ds) return '';
  const t = todayStr(); if (ds > t) return 'começa em ' + fmtShort(ds);
  let months = 0; while (addMonthsStr(ds, months + 1) <= t) months++;
  const y = Math.floor(months / 12), mo = months % 12;
  if (!months) { const d = dDiff(ds, t); return d === 0 ? 'hoje é o primeiro dia' : plural(d, 'dia'); }
  return [y ? plural(y, 'ano') : '', mo ? plural(mo, 'mês', 'meses') : ''].filter(Boolean).join(' e ');
}
const MS_LABEL = n => n < 12 ? plural(n, 'mês', 'meses') : plural(n / 12, 'ano');
function milestones(ds, upto) { const out = [1, 3, 6]; for (let n = 12; n <= upto; n += 12) out.push(n); return out; }
/** Marco mais recente (até `days` dias atrás) ou próximo (até `ahead` dias), para o aluno ou o coach. */
function milestoneOf(m, back = 6, ahead = 0) {
  const ds = joinedOf(m); if (!ds) return null;
  const t = todayStr(), months = Math.max(0, Math.round(dDiff(ds, t) / 30.44)) + 13;
  for (const n of milestones(ds, months)) {
    const date = addMonthsStr(ds, n), d = dDiff(t, date);
    if (d <= ahead && d >= -back) return { n, date, days: d, label: MS_LABEL(n) };
  }
  return null;
}
const msKey = (m, ms) => `mycross-ms-${m.id}-${ms.n}`;
const msSeen = (m, ms) => { try { return !!localStorage.getItem(msKey(m, ms)); } catch { return false; } };
const tenureMsg = (m, ms) => `Parabéns, ${firstName(m.name)}! 🎉 ${ms.days === 0 ? 'Hoje você completa' : 'Você completou'} ${ms.label} de ${GYM}! Obrigado por fazer parte da nossa família, por cada treino e cada PR. Bora pra mais! 💪`;
/** Card do aluno no início, durante a semana do marco. */
function tenureMeCard() {
  const ms = milestoneOf(S.me, 6); if (!ms || msSeen(S.me, ms)) return '';
  return `<div class="alert gold" style="cursor:default"><span class="cake">🎉</span><span><b>Parabéns, ${esc(firstName(S.me.name))}! ${ms.days === 0 ? 'Hoje você completa' : 'Você completou'} ${esc(ms.label)} de ${esc(GYM)}!</b><br>
    <span class="small">Obrigado por fazer parte da nossa família. Cada treino conta. Bora pra mais! 💪</span></span><span class="spacer"></span><button class="x" data-act="ms-ok" data-id="${esc(S.me.id)}" data-n="${ms.n}" aria-label="Fechar">×</button></div>`;
}
/** Card do coach: quem fez marco nos últimos 3 dias. */
function tenureCoachCard() {
  return S.members.filter(m => m.active).map(m => ({ m, ms: milestoneOf(m, 3) })).filter(x => x.ms && !msSeen(x.m, x.ms)).map(x =>
    `<div class="alert gold" style="cursor:default"><span class="cake">🏅</span><span><b>${esc(x.m.name)} ${x.ms.days === 0 ? 'completa hoje' : 'completou'} ${esc(x.ms.label)} de ${esc(GYM)}</b><br><span class="small">Entrou em ${fmtDate(joinedOf(x.m))}</span></span><span class="spacer"></span>
    <span class="row" style="gap:6px;flex-wrap:nowrap">${waBtn(x.m, tenureMsg(x.m, x.ms), 'Parabéns')}<button class="x" data-act="ms-ok" data-id="${esc(x.m.id)}" data-n="${x.ms.n}" aria-label="Já falei">×</button></span></div>`).join('');
}
function tenureRankHTML(list) {
  const rows = list.slice().sort((a, b) => a.ds.localeCompare(b.ds) || nameCmp(a, b));
  let pos = 0; rows.forEach((r, i) => { if (i === 0 || r.ds !== rows[i - 1].ds) pos = i + 1; r.pos = pos; });
  return `<div>${rows.map(r => { const me = r.id === S.me.id, act = coach() ? `data-act="open-member" data-id="${esc(r.id)}"` : '';
    const inner = `<div class="card-t">${esc(r.name)}${me ? ' <span class="pill blue">Você</span>' : ''}</div><div class="card-s">desde ${fmtDate(r.ds)}${coach() && r.noDate ? ' (data do cadastro)' : ''}</div>`;
    return `<div class="rank${me ? ' me' : ''}${r.pos <= 3 ? ' top' : ''}"><div class="pos">${r.pos <= 3 ? MEDAL[r.pos - 1] : r.pos + 'º'}</div>
    ${act ? `<button ${act}>${inner}</button>` : `<div class="rk-name">${inner}</div>`}
    <div class="card-v small" style="text-align:right;font-weight:700;color:var(--ink)">${esc(tenureTxt(r.ds))}</div></div>`; }).join('')}</div>`;
}
function ageView() {
  const list = S.members.filter(m => m.active && m.birth_date).map(m => ({ m, age: nextBday(m).age - (nextBday(m).days === 0 ? 0 : 1) }))
    .sort((a, b) => a.m.birth_date.localeCompare(b.m.birth_date));
  if (!list.length) return '';
  let pos = 0; list.forEach((x, i) => { if (i === 0 || x.m.birth_date !== list[i - 1].m.birth_date) pos = i + 1; x.pos = pos; });
  return `<div class="group">Mais velhos (só os coaches veem)</div><div>${list.map(x => `<div class="rank${x.pos <= 3 ? ' top' : ''}"><div class="pos">${x.pos <= 3 ? MEDAL[x.pos - 1] : x.pos + 'º'}</div>
    <button data-act="open-member" data-id="${esc(x.m.id)}"><div class="card-t">${esc(x.m.name)}</div><div class="card-s">nasceu em ${fmtDate(x.m.birth_date)}</div></button>
    <div class="card-v small" style="text-align:right;font-weight:700;color:var(--ink)">${plural(x.age, 'ano')}</div></div>`).join('')}</div>`;
}
function tenureView() {
  const list = S.members.filter(m => m.active && joinedOf(m)).map(m => ({ m, ds: joinedOf(m), ms: milestoneOf(m, 0, 30) }));
  const soon = list.filter(x => x.ms).sort((a, b) => a.ms.days - b.ms.days);
  const longest = list.slice().sort((a, b) => a.ds.localeCompare(b.ds));
  const noDate = S.members.filter(m => m.active && !m.joined_at).length;
  let h = `<div class="group">Marcos nos próximos 30 dias</div>`;
  h += soon.length ? `<div class="list">${soon.map(x => `<div class="away"><button class="card-main lnk" data-act="open-member" data-id="${esc(x.m.id)}"><div class="card-t">${x.ms.days === 0 ? '🏅 ' : ''}${esc(x.m.name)}</div>
      <div class="card-s">${esc(x.ms.label)} de ${esc(GYM)} · ${x.ms.days === 0 ? '<b>hoje!</b>' : x.ms.days === 1 ? 'amanhã' : `em ${x.ms.days} dias (${fmtShort(x.ms.date).slice(0, 5)})`}</div></button>
      <div class="row" style="gap:6px;justify-content:flex-end">${x.ms.days === 0 ? waBtn(x.m, tenureMsg(x.m, x.ms), 'Parabéns') : ''}</div></div>`).join('')}</div>`
    : '<div class="empty">Ninguém completa 1, 3 ou 6 meses ou mais um ano nos próximos 30 dias.</div>';
  h += `<div class="group">Mais tempo de ${esc(GYM)}</div>${tenureRankHTML(longest.map(x => ({ id: x.m.id, name: x.m.name, ds: x.ds, noDate: !x.m.joined_at })))}`;
  if (noDate) h += `<p class="small">${plural(noDate, 'aluno')} sem a data em que entrou. Para os antigos, abra a ficha e preencha “Entrou no ${esc(GYM)} em”. Enquanto isso, o app usa a data do cadastro.</p>`;
  return h;
}

/* foto do treino: reduz no celular antes de enviar (mais rápido e ocupa menos espaço) */
function shrinkImage(file, max = 1600) {
  return new Promise((ok, fail) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      c.toBlob(b => b ? ok(b) : fail(new Error('Não consegui ler a foto')), 'image/jpeg', 0.82);
    };
    img.onerror = () => { URL.revokeObjectURL(url); fail(new Error('Não consegui abrir essa foto. Tente outra.')); };
    img.src = url;
  });
}
const wodPhoto = w => w.photo_url ? `<a class="wod-img" href="${esc(w.photo_url)}" target="_blank" rel="noopener"><img src="${esc(w.photo_url)}" alt="Foto do treino" loading="lazy"></a>` : '';


/* ---- Mensalidade: data de vencimento ("pago até") por aluno ---- */
const SOON_DAYS = 7;
/** Status do aluno: 'free' (sem vencimento), 'ok', 'soon' (vence em até 7 dias), 'late' (venceu). */
/** Páscoa (para carnaval, sexta-feira santa e corpus christi). */
const easter = y => { const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  return dstr(new Date(y, Math.floor(n / 31) - 1, (n % 31) + 1, 12)); };
const shiftDay = (ds, n) => { const d = new Date(ds + 'T12:00'); d.setDate(d.getDate() + n); return dstr(d); };
/** Sábado, domingo, feriado nacional ou dia em que o box está fechado. */
const isOffDay = ds => { const wd = new Date(ds + 'T12:00').getDay(); if (wd === 0 || wd === 6) return true;
  if (['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25'].includes(ds.slice(5))) return true;
  const e = easter(+ds.slice(0, 4)); if ([-48, -47, -2, 60].some(n => shiftDay(e, n) === ds)) return true;
  return (S.class_exceptions || []).some(x => x.date === ds && x.kind === 'closed' && !x.time); };
/** Vencimento em fim de semana/feriado: o acesso fica liberado até o próximo dia útil. */
const graceUntil = due => { let g = due; for (let i = 0; i < 15 && isOffDay(g); i++) g = shiftDay(g, 1); return g; };
function payInfo(m) {
  if (!m?.paid_until || m.is_admin) return { st: 'free' };
  const d = dDiff(todayStr(), m.paid_until);
  if (d < 0) { const g = graceUntil(m.paid_until); return { st: 'late', days: -d, due: m.paid_until, grace: g >= todayStr() ? g : null }; }
  return { st: d <= SOON_DAYS ? 'soon' : 'ok', days: d, due: m.paid_until };
}
const meLate = () => { if (S.me?.is_admin) return false; const p = payInfo(S.me); return p.st === 'late' && !p.grace; };
const meGrace = () => { if (!S.me || S.me.is_admin) return null; const p = payInfo(S.me); return p.st === 'late' && p.grace ? p : null; };
const payPill = m => { const p = payInfo(m); return p.st === 'late' ? pill('down', `Vencido há ${plural(p.days, 'dia')}${p.grace ? ` · liberado até ${fmtShort(p.grace).slice(0, 5)}` : ''}`) : p.st === 'soon' ? pill('gold', p.days === 0 ? 'Vence hoje' : `Vence em ${plural(p.days, 'dia')}`) : p.st === 'ok' ? pill('up', 'Em dia') : ''; };
const chargeMsg = m => `Oi, ${firstName(m.name)}! Tudo bem? Sua mensalidade do ${GYM} venceu dia ${fmtShort(m.paid_until).slice(0, 5)}${fee() ? ` (valor: ${feeTxt()})` : ''}. Assim que fizer o pagamento, me manda o comprovante que eu libero seu acesso ao treino e ao check-in. Obrigado! 💪`;
const remindMsg = m => { const p = payInfo(m); return `Oi, ${firstName(m.name)}! Tudo bem? Passando para lembrar que sua mensalidade do ${GYM} vence ${p.days === 0 ? 'hoje' : 'dia ' + fmtShort(m.paid_until).slice(0, 5)}${fee() ? ` (valor: ${feeTxt()})` : ''}. Obrigado! 💪`; };
/** Valor da mensalidade (o coach muda em Alunos › Pagamentos). */
const fee = () => Number(S.app_settings?.[0]?.fee || 0);
const feeTxt = () => fee() ? brl(fee()) : '';
const feeLine = () => fee() ? `Valor da mensalidade: ${feeTxt()}.` : '';
const payMembers = () => S.members.filter(m => m.active && !m.is_admin);
const lateList = () => coach() ? payMembers().filter(m => payInfo(m).st === 'late').sort((a, b) => a.paid_until.localeCompare(b.paid_until)) : [];

/** Faixa piscando para o aluno com mensalidade vencida (aparece em todas as abas). */
/** Caixinha "já paguei": abre o WhatsApp do coach para o aluno mandar o comprovante. */
const needsHelp = () => !!S.me && !S.me.is_admin && (meLate() || !!meGrace() || !!S.me.checkin_blocked);
async function loadCoachPhone() {
  if (S.coachPhone || !S.me) return;
  try { const c = await DB.rpc('coach_contact'); S.coachPhone = c?.phone || ''; S.coachName = c?.name || ''; }
  catch { try { S.coachPhone = (await DB.rpc('coach_whatsapp')) || ''; } catch { S.coachPhone = ''; } }
}
/** Caixinha de ajuda (mensalidade vencida ou check-in bloqueado): botão abre o WhatsApp do coach. */
function receiptBox(pay) {
  if (!pay && !needsHelp()) return '';
  const late = pay || meLate() || !!meGrace();
  const msg = late ? `Oi! Aqui é ${S.me.name}. Sobre minha mensalidade do ${GYM}${fee() ? ` (${feeTxt()})` : ''}: segue o comprovante de pagamento (ou: tenho um problema).`
    : `Oi! Aqui é ${S.me.name}. Meu check-in no app do ${GYM} está bloqueado. Minha mensalidade está em dia, segue o comprovante (ou: tenho um problema).`;
  const l = waLink({ phone: S.coachPhone }, msg);
  return `<div class="receipt"><b>💬 Sua mensalidade está em dia?</b><span>${fee() ? `A mensalidade é <b>${feeTxt()}</b>. ` : ''}Já enviou o comprovante de pagamento? Se não enviou, ou se tem qualquer problema, clique aqui.</span>
    ${l ? `<a class="btn wide wa" href="${esc(l)}" target="_blank" rel="noopener">📲 Clique aqui · falar com a administração</a>` : '<span class="small">Fale com a administração no box.</span>'}</div>`;
}
function lateBanner() {
  if (!needsHelp()) return '';
  const gp = meGrace(); if (gp) { const gt = gp.grace === todayStr() ? 'hoje' : `${WEEKDAYS[new Date(gp.grace + 'T12:00').getDay()].toLowerCase()} (${fmtShort(gp.grace).slice(0, 5)})`;
    return `<div class="late-banner" role="alert"><b>⚠️ Sua mensalidade venceu em ${fmtShort(gp.due).slice(0, 5)}</b><span>Como venceu num fim de semana ou feriado, seu acesso fica liberado até ${gt}. Faça o pagamento até lá para não perder o acesso ao treino e ao check-in.${fee() ? ` Valor: ${feeTxt()}.` : ''}</span></div>${receiptBox()}`; }
  if (meLate()) { const p = payInfo(S.me);
    return `<div class="late-banner" role="alert"><b>⚠️ Sua mensalidade venceu em ${fmtShort(p.due).slice(0, 5)}</b><span>Seu acesso ao treino do dia e ao check-in está bloqueado.${fee() ? ` Valor: ${feeTxt()}.` : ''}</span></div>${receiptBox()}`; }
  return `<div class="late-banner" role="alert"><b>🔒 Seu acesso ao check-in está bloqueado</b><span>Enquanto estiver bloqueado, você não consegue fazer check-in nas aulas.</span></div>${receiptBox()}`;
}
function soonCardMe() {
  if (S.me?.is_admin) return '';
  const p = payInfo(S.me); if (p.st !== 'soon') return '';
  return `<div class="alert gold" style="cursor:default"><span class="cake">💳</span><span><b>Sua mensalidade vence ${p.days === 0 ? 'hoje' : p.days === 1 ? 'amanhã' : `em ${p.days} dias`} (${fmtShort(p.due).slice(0, 5)})</b><br><span class="small">${fee() ? `Valor: <b>${feeTxt()}</b>. ` : ''}Depois do vencimento, o treino e o check-in ficam bloqueados até o pagamento.</span></span></div>`;
}
function payCard() {
  if (!coach()) return '';
  const ms = payMembers(), late = ms.filter(m => payInfo(m).st === 'late').length, soon = ms.filter(m => payInfo(m).st === 'soon').length;
  if (!late && !soon) return '';
  return `<button class="alert" data-act="go-pay"><span class="dot"></span><span><b>${late ? `${plural(late, 'mensalidade vencida', 'mensalidades vencidas')}` : 'Nenhuma mensalidade vencida'}</b><br><span class="small">${soon ? `${soon} vence${soon > 1 ? 'm' : ''} nos próximos ${SOON_DAYS} dias · ` : ''}Toque para ver e cobrar</span></span><span class="spacer"></span>›</button>`;
}

function payView() {
  const ms = payMembers(), t = todayStr(), mk = t.slice(0, 7);
  const late = ms.filter(m => payInfo(m).st === 'late').sort((a, b) => a.paid_until.localeCompare(b.paid_until));
  const soon = ms.filter(m => payInfo(m).st === 'soon').sort((a, b) => a.paid_until.localeCompare(b.paid_until));
  const ok = ms.filter(m => payInfo(m).st === 'ok'), free = ms.filter(m => payInfo(m).st === 'free');
  const paidMonth = S.member_payments.filter(p => String(p.paid_at).slice(0, 7) === mk);
  const sum = paidMonth.reduce((s, p) => s + Number(p.amount || 0), 0);
  const came7 = new Set(S.checkins.filter(c => c.date > addDays(-7) && c.date <= t).map(c => c.member_id));
  const came30 = new Set(S.checkins.filter(c => c.date > addDays(-30) && c.date <= t).map(c => c.member_id));
  const paying = ms.filter(m => ['ok', 'soon'].includes(payInfo(m).st));
  const row = (m, sub, btns) => `<div class="away"><button class="card-main lnk" data-act="open-member" data-id="${esc(m.id)}"><div class="card-t">${payInfo(m).st === 'late' ? '<span class="dot"></span>' : ''}${esc(m.name)}</div><div class="card-s">${sub}</div></button>
    <div class="row" style="gap:6px;justify-content:flex-end">${btns}</div></div>`;
  const payBtn = m => `<button class="btn sm paid" data-act="pay" data-id="${esc(m.id)}">Pagou</button>`;
  const T = (k, v, label, color) => `<button class="stat stat-btn" data-act="pay-det" data-k="${k}"><div class="num"${color ? ` style="color:${color}"` : ''}>${v}</div><div class="small">${label}</div><div class="small tap">ver quem ›</div></button>`;
  let h = `<button class="fee-row" data-act="fee-edit"><span>💰 Valor da mensalidade</span><b>${fee() ? feeTxt() : 'definir'}</b><span class="small tap">alterar ›</span></button>
    <div class="stats">
      ${T('ok', `${paying.length}<span class="small">/${ms.length - free.length}</span>`, 'Em dia (pagando)')}
      ${T('late', late.length, 'Vencidos (bloqueados)', late.length ? 'var(--accent-text)' : '')}
      ${T('soon', soon.length, `Vencem em ${SOON_DAYS} dias`)}
      ${T('paid', paidMonth.length, `Pagaram em ${MESES_LONGOS[+mk.slice(5) - 1]}${sum ? ` · ${brl(sum)}` : ''}`)}
      ${T('c7', came7.size, 'Treinaram nos últimos 7 dias')}
      ${T('c30', came30.size, 'Treinaram nos últimos 30 dias')}</div>`;
  h += `<div class="group">Vencidos · não conseguem fazer check-in nem ver o treino</div>${late.length ? `<div class="list">${byDueDay(late, m => row(m, `Venceu ${fmtShort(m.paid_until)} · ${plural(payInfo(m).days, 'dia')} de atraso${payInfo(m).grace ? ` · <b>liberado até ${fmtShort(payInfo(m).grace).slice(0, 5)}</b> (fim de semana/feriado)` : ''}${came30.has(m.id) ? '' : ' · sem treinar há 30 dias'}`, `${waBtn(m, chargeMsg(m), 'Cobrar')}${payBtn(m)}`))}</div>` : '<div class="empty">Ninguém vencido. 🙌</div>'}`;
  if (soon.length) h += `<div class="group">Vencem nos próximos ${SOON_DAYS} dias</div><div class="list">${byDueDay(soon, m => row(m, `${payInfo(m).days === 0 ? 'Vence hoje' : `Vence ${fmtShort(m.paid_until)} · em ${plural(payInfo(m).days, 'dia')}`}`, `${waBtn(m, remindMsg(m), 'Lembrar')}${payBtn(m)}`))}</div>`;
  if (paidMonth.length) h += `<div class="group">Pagamentos em ${MESES_LONGOS[+mk.slice(5) - 1]}</div><div class="list">${paidMonth.slice().sort((a, b) => String(b.paid_at).localeCompare(String(a.paid_at))).map(p => { const m = memById(p.member_id); return m ? row(m, `Pagou ${fmtShort(p.paid_at)} · ${plural(p.months, 'mês', 'meses')}${p.amount ? ' · ' + brl(p.amount) : ''} · agora vence ${fmtShort(p.new_until)}`, pill('up', '✓ Pago')) : ''; }).join('')}</div>`;
  if (ok.length) h += `<div class="group">Em dia</div><div class="list">${ok.sort((a, b) => a.paid_until.localeCompare(b.paid_until)).map(m => row(m, `Pago até ${fmtShort(m.paid_until)}`, pill('up', 'Em dia'))).join('')}</div>`;
  if (free.length) h += `<div class="group">Sem vencimento cadastrado (não são bloqueados)</div><div class="chips">${free.map(m => `<button class="chip" data-act="open-member" data-id="${esc(m.id)}">${esc(m.name)}</button>`).join('')}</div>
    <p class="small">Abra o aluno e preencha o “Vencimento” para ele entrar no controle. Administradores nunca são bloqueados.</p>`;
  return h;
}

/** Lista por data de vencimento, com uma linha vermelha separando cada dia (para não cobrar o dia errado). */
const dueDayTxt = d => { const n = dDiff(todayStr(), d); return n === 0 ? 'Hoje' : n === 1 ? 'Amanhã' : n === -1 ? 'Ontem' : `${WEEKDAYS[new Date(d + 'T12:00').getDay()]} ${fmtShort(d).slice(0, 5)}`; };
const byDueDay = (xs, rowFn) => xs.map((m, i) => (i === 0 || xs[i - 1].paid_until !== m.paid_until ? `<div class="due-sep"><span>${esc(dueDayTxt(m.paid_until))}</span></div>` : '') + rowFn(m, i)).join('');
/** Detalhe de cada número da aba Pagamentos (abre numa folha). */
function payDetail(k) {
  const ms = payMembers(), t = todayStr(), mk = t.slice(0, 7), mes = MESES_LONGOS[+mk.slice(5) - 1];
  const st = m => payInfo(m).st, byName = xs => xs.slice().sort((a, b) => nameCmp(a, b)), byDue = xs => xs.slice().sort((a, b) => a.paid_until.localeCompare(b.paid_until));
  const card = (m, i, sub, right, act = 'open-member') => `<div class="card"><span class="idx">${i + 1}</span><div class="card-main"><button class="lnk card-t" data-act="${act}" data-id="${esc(m.id)}" style="padding:0;text-align:left">${esc(m.name)}</button><div class="card-s">${sub}</div></div>${right ? `<div class="card-v row" style="gap:6px">${right}</div>` : ''}</div>`;
  const list = (xs, sub, right, act, sep) => xs.length ? `<div class="list">${sep ? byDueDay(xs, (m, i) => card(m, i, sub(m), right ? right(m) : '', act)) : xs.map((m, i) => card(m, i, sub(m), right ? right(m) : '', act)).join('')}</div>` : '<div class="empty">Ninguém aqui.</div>';
  const show = (title, sub, body) => openSheet(`${sheetHead(title, sub)}${body}`, {});
  const payBtn = m => `<button class="btn sm paid" data-act="pay" data-id="${esc(m.id)}">Pagou</button>`;
  const lastTxt = m => { const l = lastCheckin(m.id); return l ? `último treino ${l === t ? 'hoje' : fmtShort(l).slice(0, 5)}` : 'ainda sem check-in no app'; };
  if (k === 'ok') { const xs = byDue(ms.filter(m => ['ok', 'soon'].includes(st(m)))); return show('Em dia (pagando)', plural(xs.length, 'pessoa'), list(xs, m => `Pago até ${fmtShort(m.paid_until)}${st(m) === 'soon' ? ' · vence em breve' : ''}`)); }
  if (k === 'late') { const xs = byDue(ms.filter(m => st(m) === 'late')); return show('Vencidos (bloqueados)', plural(xs.length, 'pessoa'), list(xs, m => `Venceu ${fmtShort(m.paid_until)} · ${plural(payInfo(m).days, 'dia')} de atraso${payInfo(m).grace ? ` · liberado até ${fmtShort(payInfo(m).grace).slice(0, 5)}` : ''}`, m => waBtn(m, chargeMsg(m), 'Cobrar') + payBtn(m), undefined, true)); }
  if (k === 'soon') { const xs = byDue(ms.filter(m => st(m) === 'soon')); return show(`Vencem em ${SOON_DAYS} dias`, plural(xs.length, 'pessoa'), list(xs, m => payInfo(m).days === 0 ? 'Vence hoje' : `Vence ${fmtShort(m.paid_until)} · em ${plural(payInfo(m).days, 'dia')}`, m => waBtn(m, remindMsg(m), 'Lembrar') + payBtn(m), undefined, true)); }
  if (k === 'paid') { const ps = S.member_payments.filter(p => String(p.paid_at).slice(0, 7) === mk && memById(p.member_id)).sort((a, b) => String(b.paid_at).localeCompare(String(a.paid_at))), sum = ps.reduce((s2, p) => s2 + Number(p.amount || 0), 0);
    return show(`Pagaram em ${mes}`, `${plural(ps.length, 'pagamento')}${sum ? ' · ' + brl(sum) : ''}`, ps.length ? `<div class="list">${ps.map((p, i) => card(memById(p.member_id), i, `Pagou ${fmtShort(p.paid_at)} · ${plural(p.months, 'mês', 'meses')}${p.amount ? ' · ' + brl(p.amount) : ''} · agora vence ${fmtShort(p.new_until)}`, '')).join('')}</div>` : '<div class="empty">Nenhum pagamento registrado neste mês.</div>'); }
  if (k === 'c7' || k === 'c30') { const n = k === 'c7' ? 7 : 30, came = new Set(S.checkins.filter(c => c.date > addDays(-n) && c.date <= t).map(c => c.member_id));
    const all = byName(S.members.filter(m => m.active)), yes = all.filter(m => came.has(m.id)), no = all.filter(m => !came.has(m.id));
    const cnt = m => S.checkins.filter(c => c.member_id === m.id && c.date > addDays(-n) && c.date <= t).length;
    const miss = m => `Oi, ${firstName(m.name)}! Sentimos sua falta no ${GYM} 💪 Bora treinar essa semana?`;
    return show(`Treinaram nos últimos ${n} dias`, `${plural(yes.length, 'pessoa')} · ${no.length} não ${no.length === 1 ? 'treinou' : 'treinaram'}`,
      list(yes.sort((a, b) => cnt(b) - cnt(a) || nameCmp(a, b)), m => `${plural(cnt(m), 'treino')} · ${lastTxt(m)}`, null, 'freq-member')
      + `<div class="group">Não treinaram nos últimos ${n} dias · ${no.length}</div>` + list(no, m => lastTxt(m), m => waBtn(m, miss(m), 'Chamar'), 'freq-member')); }
}
const brl = v => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
function parseMoney(v) {
  let s = String(v ?? '').replace(/[^\d,.]/g, ''); if (!s) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  const n = Number(s); return isFinite(n) && n >= 0 ? n : null;
}
const payBase = m => m.paid_until || todayStr();
function payBox(m) {
  const p = payInfo(m), hist = S.member_payments.filter(x => x.member_id === m.id).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  return `<div class="invite"><div class="row" style="justify-content:space-between"><b>💰 Mensalidade</b>${payPill(m) || pill('eq', 'Sem vencimento')}</div>
    <div class="small" style="margin:6px 0 10px">${m.paid_until ? `Pago até <b>${fmtDate(m.paid_until)}</b>${p.st === 'late' ? (p.grace ? ` · treino e check-in liberados até ${fmtShort(p.grace).slice(0, 5)}` : ' · treino e check-in bloqueados') : ''}` : 'Sem vencimento: nunca é bloqueado. Preencha o “Vencimento” abaixo para controlar.'}</div>
    <div class="row" style="gap:8px"><button class="btn sm paid" data-act="pay" data-id="${esc(m.id)}">Registrar pagamento</button>${p.st === 'late' ? waBtn(m, chargeMsg(m), 'Cobrar') : p.st === 'soon' ? waBtn(m, remindMsg(m), 'Lembrar') : ''}</div>
    ${hist.length ? `<div class="small" style="margin-top:12px">${hist.slice(0, 6).map((x, i) => `<div class="row" style="justify-content:space-between;padding:4px 0">${fmtShort(x.paid_at)} · ${plural(x.months, 'mês', 'meses')}${x.amount ? ' · ' + brl(x.amount) : ''} → até ${fmtShort(x.new_until)}${i === 0 ? `<button class="link" style="padding:0" data-act="pay-undo" data-id="${esc(x.id)}">Desfazer</button>` : ''}</div>`).join('')}</div>` : ''}</div>`;
}
function sheetPay(m) {
  const base = payBase(m);
  openSheet(`${sheetHead('Registrar pagamento', `${esc(m.name)}${m.paid_until ? ` · vencimento atual ${fmtShort(m.paid_until)}` : ''}`)}
    <form data-form="pay">
      <div class="flabel">Pagou quantos meses?</div>
      <div class="chips">${[1, 2, 3, 6, 12].map(n => radio('n', n, n === 1, n === 1 ? '1 mês' : n + ' meses')).join('')}</div>
      <label class="f">Novo vencimento<input type="date" name="new_until" value="${addMonthsStr(base, 1)}" required></label>
      <p class="small" style="margin-top:-6px">O app soma os meses a partir do vencimento atual${m.paid_until ? '' : ' (ou de hoje)'}. Se quiser outra data, é só mudar.</p>
      <div class="two"><label class="f">Data do pagamento<input type="date" name="paid_at" value="${todayStr()}" max="${todayStr()}" required></label>
      <label class="f">Valor (R$, opcional)<input name="amount" inputmode="decimal" placeholder="Ex.: 180" value="${fee() || ''}"></label></div>
      <button class="btn wide">Confirmar pagamento</button>
    </form>`, { member: m, pay: true });
}

/* ---- Datas: aniversários + tempo de casa ---- */
const datesView = () => `<h2 class="h2" style="margin-top:4px">🎂 Aniversários</h2>${bdayView()}<h2 class="h2" style="margin-top:28px">🏅 Tempo de casa</h2>${tenureView()}`;

/* ---- Alunos ---- */
const OFF_DAYS = 7;
const seenDays = m => m.last_seen_at ? daysSince(String(new Date(m.last_seen_at).toLocaleDateString('sv-SE'))) : Infinity;
const seenTxt = m => { const d = seenDays(m); return d === Infinity ? 'Ainda não abriu o app desde a atualização' : d === 0 ? 'Abriu o app hoje' : d === 1 ? 'Abriu o app ontem' : `Abriu o app há ${d} dias`; };
function alunosView() {
  const away = new Set(awayList().map(x => x.m.id));
  const st = m => !m.active ? pill('eq', 'Inativo') : m.checkin_blocked ? pill('down', '🔒 Bloqueado') : m.user_id ? pill('up', 'Ativo') : pill('gold', 'Convite pendente');
  const mode = S.alMode || 'lista';
  const nb = bdayList().filter(x => x.days <= 7).length;
  let h = `<div class="row"><h1 class="h1">Alunos</h1><span class="spacer"></span><button class="btn sm" data-act="new-member">+ Adicionar</button></div>
    <div class="seg stack emp5">${[['lista', '<i>👥</i>Alunos'], ['pag', `<i>💵</i>Pagamentos${lateList().length ? '<span class="sdot"></span>' : ''}`], ['datas', '<i>📅</i>Datas'], ['kpi', '<i>📊</i>Números'], ['exp', '<i>🆕</i>Experimentais'], ['uso', '<i>📱</i>Uso do app']]
      .map(([v, l]) => `<button class="${mode === v ? 'on' : ''}" data-act="set" data-k="alMode" data-v="${v}">${l}</button>`).join('')}</div>`;
  if (mode === 'pag') return h + payView();
  if (mode === 'kpi') return h + kpiView();
  if (mode === 'exp') return h + trialsView();
  if (mode === 'uso') return h + usoView();
  if (mode === 'datas' || mode === 'niver' || mode === 'casa') return h + datesView();
  const ms = S.members, F = S.alFilter || 'all';
  const groups = { all: ['Cadastrados', () => true], app: ['Já criaram a senha', m => m.active && !!m.user_id], pend: ['Convite pendente', m => m.active && !m.user_id],
    hoje: ['Não abriram o app hoje', m => m.active && !!m.user_id && !m.is_admin && seenDays(m) >= 1],
    off: [`Sem abrir o app há ${OFF_DAYS}+ dias`, m => m.active && !!m.user_id && !m.is_admin && seenDays(m) >= OFF_DAYS], in: ['Inativos', m => !m.active] };
  const nIn = ms.filter(groups.in[1]).length;
  const tile = k => `<button class="stat stat-btn${F === k ? ' on' : ''}" data-act="set" data-k="alFilter" data-v="${k}"><div class="num">${ms.filter(groups[k][1]).length}</div><div class="small">${groups[k][0]}</div></button>`;
  const shown = ms.filter(groups[F][1]);
  return h + `<div class="stats">${tile('all')}${tile('app')}${tile('pend')}${tile('hoje')}${tile('off')}${nIn ? tile('in') : ''}</div>
    ${F !== 'all' ? `<div class="row" style="margin:-4px 0 10px"><span class="small">Mostrando: <b>${groups[F][0]}</b> (${shown.length})</span><span class="spacer"></span><button class="btn sm ghost" data-act="set" data-k="alFilter" data-v="all">Mostrar todos</button></div>` : ''}
    <p class="sub">Só você cadastra alunos. Cada aluno cria a senha no primeiro acesso usando o código de convite.</p>
    ${shown.length ? '' : '<div class="empty">Ninguém aqui.</div>'}<div class="list">${shown.map((m, i) => `<button class="card" data-act="open-member" data-id="${esc(m.id)}"><span class="idx">${i + 1}</span>
      <div class="card-main"><div class="card-t">${away.has(m.id) || payInfo(m).st === 'late' ? '<span class="dot"></span>' : ''}${esc(m.name)}${tm(m.id)}${m.is_admin ? ' · admin' : ''}</div><div class="card-s ell">${esc(m.phone || m.email)}</div>${m.active && m.user_id ? `<div class="card-s ell">📱 ${seenTxt(m)}</div>` : ''}
      <div class="tags">${st(m)}${m.active && ['late', 'soon'].includes(payInfo(m).st) ? payPill(m) : ''}</div></div><span class="chev">›</span></button>`).join('')}</div>`;
}

/* ---- aulas experimentais (só coaches) ---- */
const TRIAL_MSG = 'Oi, {nome}! Tudo bem? Aqui é do MyCross 💪\n\nJá faz {tempo} que você fez a aula experimental com a gente. A mensalidade hoje está {valor}.\n\nBora voltar a treinar? É só responder aqui que eu te ajudo 😉';
const TRIAL_SRC = [['indicacao', '🤝', 'Indicação de aluno'], ['instagram', '📸', 'Instagram'], ['rua', '🚶', 'Passou na rua'], ['outro', '💬', 'Outro']];
const TRIAL_CONF = 'Oi, {nome}! Aqui é do MyCross 💪 Passando para confirmar sua aula experimental {dia}. Venha com roupa confortável e uma garrafinha de água. Te esperamos! 😉';
const trialSrcTxt = x => { const k = TRIAL_SRC.find(y => y[0] === x.source); if (!k) return ''; const r = x.source === 'indicacao' && memById(x.referrer_id); return `${k[1]} ${r ? 'indicação de ' + esc(fName(r.name)) : k[2]}`; };
/** Quem indica: todas as indicações de cada aluno, quantas vieram, quantas viraram aluno e quantas continuam treinando. */
function refStats() {
  const t = todayStr(), o = {};
  (S.trials || []).filter(x => x.source === 'indicacao' && memById(x.referrer_id)).forEach(x => { const r = o[x.referrer_id] ||= { m: memById(x.referrer_id), xs: [], came: 0, closed: 0, stay: 0 };
    const cv = trialConv(x); r.xs.push(x); r.came += x.trial_date <= t && !x.canceled; r.closed += !!cv; r.stay += !!cv?.active; });
  return Object.values(o).sort((a, b) => b.stay - a.stay || b.closed - a.closed || b.came - a.came || nameCmp(a.m, b.m));
}
function refView() {
  const rs = refStats(); if (!rs.length) return '';
  return `<div class="group">🤝 Quem indica</div><p class="small muted" style="margin:-4px 0 8px">Quantas pessoas cada aluno trouxe, quantas vieram, quantas viraram aluno e quantas continuam treinando.</p>
    <div class="list">${rs.map(r => `<button class="card" data-act="ref-open" data-id="${esc(r.m.id)}"><div class="card-main"><div class="card-t">${esc(r.m.name)}</div>
      <div class="card-s">indicou ${r.xs.length} · ${plural(r.came, 'veio', 'vieram')} · ${plural(r.closed, 'virou aluno', 'viraram alunos')} · ${plural(r.stay, 'continua', 'continuam')}</div></div>
      <div class="card-v"><b>${r.came ? Math.round(r.closed / r.came * 100) : 0}%</b><div class="small">fecharam</div></div></button>`).join('')}</div>`;
}
function sheetRef(mid) {
  const r = refStats().find(x => x.m.id === mid); if (!r) return closeSheet();
  const t = todayStr();
  openSheet(`${sheetHead(`🤝 ${esc(r.m.name)}`, `Indicou ${plural(r.xs.length, 'pessoa')}`)}
    <div class="stats st3"><div class="stat"><div class="num">${r.came}</div><div class="small">${r.came === 1 ? 'veio' : 'vieram'} fazer aula</div></div><div class="stat"><div class="num">${r.closed}</div><div class="small">${r.closed === 1 ? 'virou aluno' : 'viraram alunos'}</div></div><div class="stat"><div class="num" style="color:${C_IN}">${r.stay}</div><div class="small">${r.stay === 1 ? 'continua' : 'continuam'} treinando</div></div></div>
    <div class="list">${[...r.xs].sort((a, b) => b.trial_date.localeCompare(a.trial_date)).map(x => { const cv = trialConv(x);
      return `<button class="card" data-act="trial-open" data-id="${esc(x.id)}"><div class="card-main"><div class="card-t">${esc(x.name)}</div><div class="card-s">📅 ${fmtShort(x.trial_date).slice(0, 5)}</div></div>
        <div class="card-v">${x.trial_date > t ? pill('gold', 'Agendada') : cv?.active ? pill('up', '✓ Aluno') : cv ? pill('down', 'Foi aluno, saiu') : pill('eq', 'Só veio')}</div></button>`; }).join('')}</div>`, { ref: mid });
}
const TRIAL_REM = 'Oi, {nome}! Aqui é do MyCross 💪 Passando para lembrar da sua aula experimental {hoje}. Chegue uns 10 minutinhos antes, venha com roupa confortável e traga uma garrafinha de água. Te esperamos! 😉';
const TRIAL_THX = 'Oi, {nome}! Aqui é do MyCross 💪 Obrigado por ter vindo fazer a aula experimental! Gostou? Se quiser continuar treinando com a gente, é só me chamar aqui 😉';
const daysAgo = d => Math.round((new Date(todayStr() + 'T12:00') - new Date(d + 'T12:00')) / 864e5);
const sinceTxt = d => { const n = daysAgo(d); return n <= 0 ? 'hoje' : n === 1 ? 'ontem' : n < 30 ? `${n} dias` : n < 365 ? plural(Math.floor(n / 30.4), 'mês', 'meses') : plural(Math.floor(n / 365), 'ano'); };
const agoTxt = d => { const t = sinceTxt(d); return t === 'hoje' || t === 'ontem' ? t : 'há ' + t; };
/** Virou aluno: marcado pelo coach ou mesmo telefone de um aluno cadastrado depois da aula. */
const trialConv = x => { if (x.member_id) return memById(x.member_id) || null; const d = phoneDigits(x.phone); return d ? S.members.find(m => !m.is_admin && phoneDigits(m.phone) === d && String(m.created_at || '9').slice(0, 10) >= x.trial_date) || null : null; };
const trialText = (x, k) => (k === 'rem' ? TRIAL_REM : k === 'conf' ? TRIAL_CONF : k === 'thx' ? TRIAL_THX : S.app_settings?.[0]?.trial_msg || TRIAL_MSG)
  .replaceAll('{dia}', `${WEEKDAYS[new Date(x.trial_date + 'T12:00').getDay()].toLowerCase()}, ${fmtShort(x.trial_date).slice(0, 5)}${x.time ? ' às ' + x.time : ''}`)
  .replaceAll('{hoje}', `${x.trial_date === todayStr() ? 'hoje' : x.trial_date === addDays(1) ? 'amanhã' : 'dia ' + fmtShort(x.trial_date).slice(0, 5)}${x.time ? ' às ' + x.time : ''}`)
  .replaceAll('{nome}', firstName(x.name)).replaceAll('{tempo}', sinceTxt(x.trial_date).replace('hoje', 'pouco tempo').replace('ontem', '1 dia')).replaceAll('{valor}', feeTxt() || 'com condição especial');
/** Aula experimental que ainda vai acontecer (hoje antes do horário, ou num dia futuro). */
const trialAhead = x => x.trial_date > todayStr() || (x.trial_date === todayStr() && (!x.time || nowHM() < x.time));
const trialWa = (x, k, label, cls) => { const l = waLink(x, trialText(x, k)); return l ? `<a class="btn sm wa${cls ? ' ' + cls : ''}" href="${esc(l)}" target="_blank" rel="noopener" data-act="trial-wa" data-id="${esc(x.id)}">${label}</a>` : ''; };
function trialsView() {
  const xs = [...(S.trials || [])].sort((a, b) => b.trial_date.localeCompare(a.trial_date) || nameCmp(a, b)), t = todayStr();
  const ok = xs.filter(x => !x.canceled), mo = ok.filter(x => x.trial_date.slice(0, 7) === t.slice(0, 7)).length, yr = ok.filter(x => x.trial_date.slice(0, 4) === t.slice(0, 4)), conv = yr.filter(trialConv).length;
  const by = {}; xs.forEach(x => (by[x.trial_date.slice(0, 7)] ||= []).push(x));
  return `<div class="stats st3"><div class="stat"><div class="num">${mo}</div><div class="small">este mês</div></div><div class="stat"><div class="num">${yr.length}</div><div class="small">em ${t.slice(0, 4)}</div></div>
      <div class="stat"><div class="num" style="color:${C_IN}">${conv}</div><div class="small">viraram alunos${yr.length ? ` · ${Math.round(conv / yr.length * 100)}%` : ''}</div></div></div>
    ${(() => { const src = TRIAL_SRC.map(([k, e, l]) => [e, l, yr.filter(x => x.source === k).length]).filter(z => z[2]), refs = {};
      return src.length ? `<div class="trial-src"><div class="small muted">Como conheceram o box em ${t.slice(0, 4)}</div><div class="trial-src-row">${src.map(([e, l, n]) => `<span><b>${e} ${n}</b> ${l}</span>`).join('')}</div></div>` : ''; })()}${refView()}
    <div class="row" style="gap:8px;margin-bottom:10px"><button class="btn sm" data-act="trial-new">+ Aula experimental</button><button class="btn sm ghost" data-act="trial-msg">✏️ Mensagem</button></div>
    <p class="sub">🔒 Só os coaches veem. Guarde nome e telefone de quem veio conhecer o box para chamar depois. Quem se cadastrar com o mesmo telefone vira aluno sozinho.</p>
    ${xs.length ? Object.keys(by).map(m => `<div class="group">${MESES_LONGOS[+m.slice(5) - 1][0].toUpperCase() + MESES_LONGOS[+m.slice(5) - 1].slice(1)} ${m.slice(0, 4)} (${by[m].length})</div><div class="list">${by[m].map(x => { const cv = trialConv(x);
      return `<div class="card"><button class="card-main lnk" style="padding:0;text-align:left" data-act="trial-open" data-id="${esc(x.id)}"><div class="card-t">${esc(x.name)}</div><div class="card-s">📅 ${fmtShort(x.trial_date).slice(0, 5)}${x.time ? ' · ' + esc(x.time) : ''} · ${x.trial_date > t ? WEEKDAYS[new Date(x.trial_date + 'T12:00').getDay()].toLowerCase() : agoTxt(x.trial_date)}</div>${x.source ? `<div class="card-s">${trialSrcTxt(x)}</div>` : ''}
        <div class="tags">${x.canceled ? pill('down', '✕ Cancelou') : (x.cancels || []).length ? pill('eq', `Remarcou · cancelou ${x.cancels.length}×`) : ''}${x.canceled ? '' : trialAhead(x) ? pill('gold', x.trial_date === t ? '⏰ Hoje' : '📅 Agendada') : cv ? pill('up', '✓ Virou aluno') : x.last_contact ? pill('eq', `Chamado ${fmtShort(x.last_contact).slice(0, 5)}`) : ''}${x.phone ? '' : pill('down', 'sem telefone')}</div></button>
        <div class="card-v">${cv ? '' : x.canceled ? `<button class="btn sm ghost" data-act="trial-open" data-id="${esc(x.id)}">Remarcar</button>` : trialAhead(x) ? trialWa(x, 'rem', '⏰ Lembrar', 'remind') : trialWa(x, daysAgo(x.trial_date) < 7 ? 'thx' : 'msg', 'Chamar')}</div></div>`; }).join('')}</div>`).join('')
      : '<div class="empty">Nenhuma aula experimental ainda.<br>Lance pelo botão acima ou direto no check-in da aula.</div>'}`;
}
/** Horários de aula daquele dia da semana (muda quando troca o dia). */
function trialTimes(d, cur) {
  const wd = new Date(d + 'T12:00').getDay(), hs = [...new Set(S.class_slots.filter(s => s.weekday === wd).map(s => s.time).concat(cur || []))].filter(Boolean).sort();
  return `<option value="">${hs.length ? 'Escolha o horário' : 'Sem aula nesse dia'}</option>${hs.map(h => `<option${cur === h ? ' selected' : ''}>${esc(h)}</option>`).join('')}`;
}
function sheetTrial(x, date, time) {
  const d = x?.trial_date || date || todayStr();
  const cv = x && trialConv(x), ms = S.members.filter(m => !m.is_admin).sort(nameCmp), refs = S.members.filter(m => m.active).sort(nameCmp), fut = x && trialAhead(x);
  openSheet(`${x?.canceled ? '<div class="noclass info"><span class="noclass-ic">✕</span><div><b>Aula cancelada</b><div>Para remarcar, escolha o novo dia e horário e salve.</div></div></div>' : ''}${(x?.cancels || []).length ? `<div class="kcard small" style="margin-bottom:12px"><b>Histórico</b>${x.cancels.map(c => `<div>✕ Marcou ${fmtShort(c.date).slice(0, 5)}${c.time ? ' às ' + esc(c.time) : ''} e cancelou${c.at ? ` (avisou em ${fmtShort(c.at).slice(0, 5)})` : ''}</div>`).join('')}${x.canceled ? '' : `<div>📅 Remarcou para ${fmtShort(x.trial_date).slice(0, 5)}${x.time ? ' às ' + esc(x.time) : ''}</div>`}</div>` : ''}${sheetHead(x ? '🆕 ' + esc(x.name) : '🆕 Aula experimental', x ? `${x.canceled ? 'Estava marcada para' : trialAhead(x) ? 'Marcada para' : 'Veio ' + agoTxt(x.trial_date) + ' ·'} ${trialAhead(x) || x.canceled ? WEEKDAYS[new Date(x.trial_date + 'T12:00').getDay()].toLowerCase() + ', ' : ''}${fmtShort(x.trial_date).slice(0, 5)}${x.time ? ' às ' + esc(x.time) : ''}` : 'Só os coaches veem. Aparece no check-in da aula.')}
    ${x && x.phone && !cv ? `<div class="row" style="gap:8px;margin-bottom:14px">${fut ? trialWa(x, 'rem', '⏰ Lembrar da aula', 'remind') + (x.trial_date > todayStr() ? trialWa(x, 'conf', '📅 Confirmar a aula') : '') : trialWa(x, 'thx', '💬 Agradecer', 'remind') + trialWa(x, 'msg', '📣 Chamar de volta')}</div>` : ''}
    <form data-form="trial" novalidate>
      <label class="f">Nome<input name="name" value="${esc(x?.name || '')}" placeholder="Nome e sobrenome" required></label>
      <label class="f">Telefone (WhatsApp)<input name="phone" type="tel" inputmode="tel" value="${esc(x?.phone || '')}" placeholder="(19) 99999-9999"></label>
      <div class="two"><label class="f">Dia<input type="date" name="trial_date" value="${esc(d)}" data-change="trialday" required></label>
      <label class="f">Aula<select name="time">${trialTimes(d, x?.time || time)}</select></label></div>
      <label class="f">Como conheceu o box?<select name="source" data-change="trialsrc"><option value="">—</option>${TRIAL_SRC.map(([k, e, l]) => `<option value="${k}"${x?.source === k ? ' selected' : ''}>${e} ${l}</option>`).join('')}</select></label>
      <label class="f trial-ref"${x?.source === 'indicacao' ? '' : ' hidden'}>Quem indicou?<select name="referrer_id"><option value="">Escolha o aluno</option>${refs.map(m => `<option value="${esc(m.id)}"${x?.referrer_id === m.id ? ' selected' : ''}>${esc(m.name)}</option>`).join('')}</select></label>
      <label class="f">Observação (opcional)<input name="note" value="${esc(x?.note || '')}" placeholder="Ex.: viu no Instagram, objetivo emagrecer"></label>
      ${x ? `<label class="f">Virou aluno?<select name="member_id"><option value="">${cv && !x.member_id ? `Sim · ${esc(cv.name)} (mesmo telefone)` : 'Ainda não'}</option>${ms.map(m => `<option value="${esc(m.id)}"${x.member_id === m.id ? ' selected' : ''}>${esc(m.name)}</option>`).join('')}</select></label>` : ''}
      <button class="btn wide">${x ? 'Salvar' : 'Lançar aula experimental'}</button>
      ${x && !x.canceled ? `<button type="button" class="btn ghost wide" style="margin-top:10px" data-act="trial-cancel" data-id="${esc(x.id)}">✕ Cancelar a aula (ela não vem)</button>` : ''}
      ${x ? `<button type="button" class="btn danger wide" style="margin-top:10px" data-act="trial-del" data-id="${esc(x.id)}">Apagar</button>` : ''}
    </form>`, { trial: x });
}
function sheetTrialMsg() {
  const cur = S.app_settings?.[0]?.trial_msg || TRIAL_MSG, ex = { name: 'Rafael Moura', trial_date: addDays(-31) };
  openSheet(`${sheetHead('✏️ Mensagem de volta', 'Usada no botão “Chamar” de quem fez aula experimental. Mude quando tiver uma promoção.')}
    <form data-form="trialmsg" novalidate>
      <label class="f">Mensagem<textarea name="msg" rows="8">${esc(cur)}</textarea></label>
      <p class="small muted">O app troca sozinho: <b>{nome}</b> = primeiro nome · <b>{tempo}</b> = quanto tempo faz (1 mês, 2 anos…) · <b>{valor}</b> = mensalidade (${feeTxt() || 'não cadastrada'}).</p>
      <div class="small muted" style="margin:8px 0 12px">Exemplo: <i>${esc(trialText(ex, 'msg')).replaceAll('\n', '<br>')}</i></div>
      <button class="btn wide">Salvar mensagem</button>
      <button type="button" class="btn ghost wide" style="margin-top:10px" data-act="trial-msg-reset">Voltar para a mensagem padrão</button>
    </form>`, {});
}

/* ---- Conta ---- */
/* ---- cópia de segurança (só administradores) ---- */
const BACKUP_KEY = 'mycross-backup', BACKUP_DAYS = 30;
const lastBackup = () => { try { return localStorage.getItem(BACKUP_KEY) || ''; } catch { return ''; } };
const backupDue = () => !!S.me?.is_admin && (!lastBackup() || daysSince(lastBackup()) >= BACKUP_DAYS);
function backupCard() {
  if (!backupDue()) return '';
  return `<button class="alert gold" data-act="go-backup"><span class="cake">💾</span><span><b>${lastBackup() ? `Faz ${daysSince(lastBackup())} dias da última cópia dos dados` : 'Faça uma cópia de segurança dos dados'}</b><br><span class="small">Leva 10 segundos. Toque aqui</span></span><span class="spacer"></span>›</button>`;
}
async function doBackup() {
  const tables = ['members', 'movements', 'pr_events', 'pr_results', 'wods', 'wod_results', 'class_slots', 'checkins', 'member_payments'];
  const data = {};
  for (const t of tables) data[t] = await DB.all(t).catch(err => OPTIONAL.has(t) ? [] : Promise.reject(err));
  const t = todayStr(), name = `${GYM.toLowerCase().replace(/\W+/g, '')}-backup-${t}.json`;
  const json = JSON.stringify({ app: 'MyCross PRs', created_at: new Date().toISOString(), counts: Object.fromEntries(tables.map(k => [k, data[k].length])), data }, null, 1);
  const file = new File([json], name, { type: 'application/json' });
  let done = false;
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); done = true; }
    catch (err) { if (err.name === 'AbortError') return; }
  }
  if (!done) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  try { localStorage.setItem(BACKUP_KEY, t); } catch {}
  render(); toast(`Cópia feita: ${data.members.length} alunos, ${data.pr_results.length} PRs, ${data.checkins.length} check-ins`);
}

function contaView() {
  const lb = lastBackup();
  return `<h1 class="h1">Conta</h1>
    <div class="kcard me-info"><div><div class="small">Nome</div><div class="card-t">${esc(S.me.name)}</div></div>
    <div><div class="small">E-mail</div><div class="card-t ell" title="${esc(S.me.email)}">${esc(S.me.email)}</div></div></div>
    ${joinedOf(S.me) ? `<div class="rk-me"><span class="num">🏅</span><span><b>Você está no ${esc(GYM)} há ${esc(tenureTxt(joinedOf(S.me)))}</b><br><span class="small">Desde ${fmtDate(joinedOf(S.me))}. Obrigado por fazer parte! 💪</span></span></div>` : ''}
    ${S.me.is_admin ? `<div class="group" id="backup">Cópia de segurança</div>
    <div class="invite">Baixa um arquivo com todos os dados do app: alunos, PRs, treinos, scores e check-ins. Guarde no Arquivos do iPhone, no e-mail ou no WhatsApp. Se um dia der algum problema, dá para restaurar tudo a partir dele.<br><br>
      <b>Faça uma vez por mês.</b> ${lb ? `Última cópia neste celular: <b>${fmtDate(lb)}</b>.` : 'Você ainda não fez nenhuma cópia neste celular.'}
      <button class="btn wide" style="margin-top:12px" data-act="backup">💾 Baixar cópia dos dados</button></div>` : ''}
    ${yrContaHTML()}
    ${pushBox()}
    <div class="group">Instalar no celular</div>
    <div class="invite"><b>iPhone:</b> abra no Safari, toque em Compartilhar <span aria-hidden="true">⎋</span> e depois em <b>Adicionar à Tela de Início</b>.<br><br>
    <b>Android:</b> no Chrome, toque nos três pontinhos e em <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.</div>
    <button class="btn ghost wide" style="margin-bottom:10px" data-act="change-pw">🔑 Mudar senha</button>
    <button class="btn danger wide" data-act="logout">Sair</button>
    <p class="small" style="text-align:center;margin-top:16px">Versão ${APP_VERSION}</p>`;
}



/* ---- números do box (coach): entradas, saídas, frequência, mês a mês ---- */
const MES_CURTO = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const GONE_DAYS = 30, KPI_MONTHS = 6;
const C_IN = '#3fb87a', C_OUT = '#e97a2a';
function monthKeys(n) { const d = new Date(), out = []; for (let i = n - 1; i >= 0; i--) { const x = new Date(d.getFullYear(), d.getMonth() - i, 1); out.push(dstr(x).slice(0, 7)); } return out; }
const monthEnd = k => { const [y, m] = k.split('-').map(Number); const e = dstr(new Date(y, m, 0)); return e < todayStr() ? e : todayStr(); };
const monthName = k => { const [y, m] = k.split('-').map(Number); return `${MES_CURTO[m - 1]}/${String(y).slice(2)}`; };
function kpiData() {
  const st = S.members.filter(m => !m.is_admin), t = todayStr();
  const activeAt = (m, end) => { const j = joinedOf(m); if (!j || j > end) return false; return m.active ? true : !!m.left_at && m.left_at > end; };
  const ci = S.checkins.filter(c => c.date <= t && st.some(m => m.id === c.member_id));
  const months = monthKeys(KPI_MONTHS).map(k => {
    const end = monthEnd(k), cs = ci.filter(c => c.date.slice(0, 7) === k);
    const inn = st.filter(m => joinedOf(m).slice(0, 7) === k), out = st.filter(m => (m.left_at || '').slice(0, 7) === k);
    return { k, inn: inn.length, out: out.length, active: st.filter(m => activeAt(m, end)).length, came: new Set(cs.map(c => c.member_id)).size, checkins: cs.length, innNames: inn, outNames: out };
  });
  // Sumidos: ativos sem check-in há 30+ dias (contando a partir de quando o app começou a ser usado)
  const start = ci.reduce((mn, c) => !mn || c.date < mn ? c.date : mn, '');
  const gone = !start ? [] : st.filter(m => m.active).map(m => {
    const last = lastCheckin(m.id), ref = last || [joinedOf(m), start].sort().pop();
    return { m, last, days: daysSince(ref) };
  }).filter(x => x.days >= GONE_DAYS).sort((a, b) => b.days - a.days);
  return { months, gone, activeNow: st.filter(m => m.active).length };
}
function kpiChart(months) {
  const W = 340, H = 150, top = 18, bot = 22, gw = W / months.length, bw = 14, gap = 2;
  const max = Math.max(1, ...months.flatMap(m => [m.inn, m.out]));
  const y = v => top + (H - top - bot) * (1 - v / max);
  const bar = (x, v, c) => { if (!v) return `<rect x="${x}" y="${H - bot - 1}" width="${bw}" height="1" fill="#3a3a3a"/>`;
    const yy = y(v), r = Math.min(4, (H - bot - yy) / 2);
    return `<path d="M${x},${H - bot}V${yy + r}Q${x},${yy} ${x + r},${yy}H${x + bw - r}Q${x + bw},${yy} ${x + bw},${yy + r}V${H - bot}Z" fill="${c}"/>
      <text x="${x + bw / 2}" y="${yy - 4}" text-anchor="middle" class="kv">${v}</text>`; };
  return `<svg class="kchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Entradas e saídas de alunos nos últimos ${months.length} meses">
    <line x1="0" x2="${W}" y1="${H - bot}" y2="${H - bot}" stroke="#2a2a2a"/>
    ${months.map((m, i) => { const cx = gw * i + gw / 2; return `<g><title>${monthName(m.k)}: ${m.inn} entraram, ${m.out} saíram</title>
      ${bar(cx - bw - gap / 2, m.inn, C_IN)}${bar(cx + gap / 2, m.out, C_OUT)}
      <text x="${cx}" y="${H - 6}" text-anchor="middle" class="kl">${monthName(m.k)}</text></g>`; }).join('')}
  </svg>`;
}
function kpiView() {
  const { months, gone, activeNow } = kpiData(), cur = months[months.length - 1], prev = months[months.length - 2];
  const diff = cur.active - prev.active;
  const delta = diff ? `<div class="small" style="color:${diff > 0 ? C_IN : C_OUT}">${diff > 0 ? '▲ +' : '▼ '}${diff} desde o fim de ${monthName(prev.k)}</div>` : `<div class="small">igual ao fim de ${monthName(prev.k)}</div>`;
  const names = list => list.map(m => esc(firstName(m.name))).join(', ');
  return `<div class="stats">
      <div class="stat"><div class="num">${activeNow}</div><div class="small">Alunos ativos</div>${delta}</div>
      <div class="stat"><div class="num">${gone.length}</div><div class="small">Sem vir há ${GONE_DAYS}+ dias</div></div>
      <div class="stat"><div class="num" style="color:${C_IN}">${cur.inn}</div><div class="small">Entraram em ${monthName(cur.k)}</div></div>
      <div class="stat"><div class="num" style="color:${C_OUT}">${cur.out}</div><div class="small">Saíram em ${monthName(cur.k)}</div></div></div>
    ${cur.inn || cur.out ? `<p class="small" style="margin:-4px 0 12px">${cur.inn ? `Entraram: ${names(cur.innNames)}.` : ''} ${cur.out ? `Saíram: ${names(cur.outNames)}.` : ''}</p>` : ''}
    <div class="group">Entradas e saídas · últimos ${KPI_MONTHS} meses</div>
    <div class="kcard"><div class="klegend"><span><i style="background:${C_IN}"></i>Entraram</span><span><i style="background:${C_OUT}"></i>Saíram</span></div>${kpiChart(months)}</div>
    <div class="group">Mês a mês</div>
    <div class="ktable-wrap"><table class="ktable"><thead><tr><th>Mês</th><th>Entr.</th><th>Saíd.</th><th>Saldo</th><th>Ativos</th><th>Vieram</th><th>Check-ins</th></tr></thead>
    <tbody>${months.slice().reverse().map(m => `<tr><td>${monthName(m.k)}</td><td>${m.inn}</td><td>${m.out}</td><td>${m.inn - m.out > 0 ? '+' : ''}${m.inn - m.out}</td><td>${m.active}</td><td>${m.came}</td><td>${m.checkins}</td></tr>`).join('')}</tbody></table></div>
    <p class="small">Entr. (entraram): pela data "Entrou no MyCross". Saíd. (saíram): quando você desativa o aluno. Ativos: no fim do mês. Vieram: alunos diferentes que fizeram check-in no mês.</p>
    <div class="group">Sem vir há ${GONE_DAYS} dias ou mais</div>
    ${gone.length ? `<div class="list">${gone.map(x => `<div class="card"><div class="card-main"><div class="card-t">${esc(x.m.name)}</div>
      <div class="card-s">${x.last ? `Último check-in: ${fmtShort(x.last)} · há ${plural(x.days, 'dia')}` : `Nenhum check-in no app · há ${plural(x.days, 'dia')}`}</div></div>
      ${waBtn(x.m, missMsg({ m: x.m, last: x.last, days: x.days }), 'Chamar')}</div>`).join('')}</div>`
      : `<div class="empty">Ninguém sumido há ${GONE_DAYS} dias ou mais. 💪</div>`}`;
}


/* ---- Empresa (só o dono): faturamento e KPIs em R$ ---- */
const PLAN_NAMES = { 1: 'Mensal', 3: 'Trimestral', 6: 'Semestral', 12: 'Anual' };
const pct = (a, b) => b ? Math.round((a - b) / b * 100) : null;
function empData() {
  const t = todayStr(), st = S.members.filter(m => !m.is_admin);
  const pays = S.member_payments.filter(p => p.amount != null && Number(p.amount) > 0);
  const months = monthKeys(KPI_MONTHS).map(k => { const ps = pays.filter(p => String(p.paid_at).slice(0, 7) === k); const sum = ps.reduce((a, p) => a + Number(p.amount), 0); return { k, sum, n: ps.length }; });
  // valor mensal de cada aluno ativo = último pagamento com valor ÷ meses do plano
  const last = {}; pays.slice().sort((a, b) => String(a.paid_at).localeCompare(String(b.paid_at))).forEach(p => { last[p.member_id] = p; });
  const act = st.filter(m => m.active), monthly = m => last[m.id] ? Number(last[m.id].amount) / (last[m.id].months || 1) : null;
  const priced = act.filter(m => monthly(m) != null), mrr = priced.reduce((a, m) => a + monthly(m), 0), ticket = priced.length ? mrr / priced.length : 0;
  const valOf = m => monthly(m) ?? ticket;
  const late = act.filter(m => payInfo(m).st === 'late'), lateVal = late.reduce((a, m) => a + valOf(m), 0);
  const in30 = dstr(new Date(Date.now() + 30 * 864e5)), due = act.filter(m => m.paid_until && m.paid_until >= t && m.paid_until <= in30);
  const mEnd = dstr(new Date(+t.slice(0, 4), +t.slice(5, 7), 0)), dueMonth = act.filter(m => m.paid_until && m.paid_until >= t && m.paid_until <= mEnd);
  const paidMonth = [...new Set(S.member_payments.filter(p => String(p.paid_at).slice(0, 7) === t.slice(0, 7)).map(p => p.member_id))];
  const dueMonthVal = dueMonth.reduce((a, m) => a + (last[m.id] ? Number(last[m.id].amount) : ticket), 0);
  const dueVal = due.reduce((a, m) => a + (last[m.id] ? Number(last[m.id].amount) : ticket), 0);
  const plans = {}; act.forEach(m => { const k = last[m.id] ? (PLAN_NAMES[last[m.id].months] || `${last[m.id].months} meses`) : 'Sem valor registrado'; plans[k] = (plans[k] || 0) + 1; });
  const year = t.slice(0, 4), yearSum = pays.filter(p => String(p.paid_at).startsWith(year)).reduce((a, p) => a + Number(p.amount), 0);
  const noValue = S.member_payments.length - pays.length;
  // entradas e saídas do mês em receita
  const k = t.slice(0, 7), innM = st.filter(m => joinedOf(m).slice(0, 7) === k), outM = st.filter(m => (m.left_at || '').slice(0, 7) === k);
  const flow = { innM, outM, newN: innM.length, newRev: innM.reduce((a, m) => a + valOf(m), 0), lostN: outM.length, lostRev: outM.reduce((a, m) => a + valOf(m), 0) };
  // tempo médio de casa (meses) e quanto cada aluno rende nesse tempo
  const stays = st.filter(m => joinedOf(m)).map(m => (new Date(m.left_at || t) - new Date(joinedOf(m))) / (30.44 * 864e5)).filter(x => x >= 0);
  const stay = stays.length ? stays.reduce((a, b) => a + b, 0) / stays.length : 0;
  const stayTxt = stay >= 12 ? `${(stay / 12).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} anos de casa` : `${Math.round(stay)} meses de casa`;
  // pontualidade: pagou até a data do vencimento anterior
  const since90 = dstr(new Date(Date.now() - 90 * 864e5)), withPrev = S.member_payments.filter(p => p.prev_until && p.paid_at >= since90);
  const onTime = withPrev.length ? Math.round(withPrev.filter(p => p.paid_at <= p.prev_until).length / withPrev.length * 100) : null;
  return { flow, ltv: ticket * stay, stay, stayTxt, onTime, last, valOf, monthly, months, mrr, ticket, priced: priced.length, act: act.length, late, lateVal, due, dueVal, dueMonth, dueMonthVal, paidMonth, mEnd, plans, year, yearSum, noValue };
}
function empChart(months) {
  const W = 340, H = 150, top = 18, bot = 22, gw = W / months.length, bw = 26;
  const max = Math.max(1, ...months.map(m => m.sum)), y = v => top + (H - top - bot) * (1 - v / max);
  const short = v => v >= 1000 ? (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + 'k' : String(Math.round(v));
  return `<svg class="kchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Faturamento dos últimos ${months.length} meses">
    <line x1="0" x2="${W}" y1="${H - bot}" y2="${H - bot}" stroke="#2a2a2a"/>
    ${months.map((m, i) => { const x = gw * i + (gw - bw) / 2, yy = y(m.sum), r = Math.min(4, (H - bot - yy) / 2);
      return `<g><title>${monthName(m.k)}: ${brl(m.sum)}</title>${m.sum ? `<path d="M${x},${H - bot}V${yy + r}Q${x},${yy} ${x + r},${yy}H${x + bw - r}Q${x + bw},${yy} ${x + bw},${yy + r}V${H - bot}Z" fill="${C_IN}"/>
        <text x="${x + bw / 2}" y="${yy - 4}" text-anchor="middle" class="kv">${short(m.sum)}</text>` : `<rect x="${x}" y="${H - bot - 1}" width="${bw}" height="1" fill="#3a3a3a"/>`}
        <text x="${x + bw / 2}" y="${H - 6}" text-anchor="middle" class="kl">${monthName(m.k)}</text></g>`; }).join('')}</svg>`;
}

/** Média de check-ins por aula em cada horário (últimos 30 dias, desde que o app começou). */
function classStats() {
  const t = todayStr(), ci0 = S.checkins.filter(c => c.date <= t);
  const first = ci0.reduce((mn, c) => !mn || c.date < mn ? c.date : mn, '');
  if (!first) return { slots: [], days: [], range: 0 };
  const end = first < t ? dstr(new Date(Date.now() - 864e5)) : t; // hoje ainda está acontecendo: fica de fora
  const ci = ci0.filter(c => c.date <= end);
  const from = [first, dstr(new Date(Date.now() - 29 * 864e5))].sort().pop();
  const dates = []; for (let d = new Date(from + 'T12:00'); dstr(d) <= end; d.setDate(d.getDate() + 1)) dates.push(dstr(d));
  const slots = S.class_slots.map(s => {
    const occ = dates.filter(d => weekdayOf(d) === s.weekday).length;
    const n = ci.filter(c => c.date >= from && c.time === s.time && weekdayOf(c.date) === s.weekday).length;
    return { ...s, occ, n, avg: occ ? n / occ : 0 };
  }).filter(s => s.occ);
  const byTime = {}; slots.forEach(s => { const x = byTime[s.time] ||= { time: s.time, n: 0, occ: 0, cap: s.capacity }; x.n += s.n; x.occ += s.occ; });
  const times = Object.values(byTime).map(x => ({ ...x, avg: x.n / x.occ })).sort((a, b) => a.time.localeCompare(b.time));
  const days = [1, 2, 3, 4, 5, 6, 0].map(wd => { const ss = slots.filter(s => s.weekday === wd); const n = ss.reduce((a, s) => a + s.n, 0), occ = ss.length ? ss[0].occ : 0; return { wd, n, occ, avg: occ ? n / occ : 0 }; }).filter(d => d.occ);
  return { slots, times, days, range: dates.length };
}
const num1 = v => v.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
function meter(v, max, color) { return `<span class="meter"><i style="width:${Math.max(2, Math.round(v / Math.max(max, 1e-9) * 100))}%;background:${color}"></i></span>`; }
function classView() {
  const c = classStats();
  if (!c.times.length) return `<div class="empty">Ainda não tem check-ins suficientes. Volte daqui a alguns dias.</div>`;
  const maxT = Math.max(...c.times.map(x => x.avg)), maxD = Math.max(...c.days.map(x => x.avg));
  const best = c.times.reduce((a, b) => b.avg > a.avg ? b : a), worst = c.times.reduce((a, b) => b.avg < a.avg ? b : a);
  return `<p class="sub">Média de pessoas por aula nos últimos ${plural(c.range, 'dia')}${c.range < 30 ? ' (desde que o check-in começou a ser usado)' : ''}. O dia de hoje entra amanhã, quando terminar.</p>
    <div class="stats"><div class="stat"><div class="num">${best.time}</div><div class="small">Horário mais cheio · média ${num1(best.avg)}</div></div>
      <div class="stat"><div class="num">${worst.time}</div><div class="small">Horário mais vazio · média ${num1(worst.avg)}</div></div></div>
    <div class="group">Por horário</div>
    <div class="kcard klist">${c.times.map(x => `<div class="krow"><span class="kt">${x.time}</span>${meter(x.avg, maxT, C_IN)}<span class="kn">${num1(x.avg)}${x.cap ? `<small> / ${x.cap}</small>` : ''}</span></div>`).join('')}</div>
    <div class="group">Por dia da semana (média de pessoas no dia)</div>
    <div class="kcard klist">${c.days.map(x => `<div class="krow"><span class="kt">${WEEKDAYS[x.wd].slice(0, 3)}</span>${meter(x.avg, maxD, C_IN)}<span class="kn">${num1(x.avg)}</span></div>`).join('')}</div>
    <p class="small">Número = média de pessoas por aula. Use para decidir abrir turma nova nos horários cheios ou fazer promoção/mudar os vazios.</p>`;
}
/** Quanto cada aula rende em dinheiro: receita do mês ÷ check-ins do mês = valor de cada check-in; cada aula fica com a parte dela. */
function slotMoney(k, upto) {
  const t = todayStr(), last = new Date(+k.slice(0, 4), +k.slice(5, 7), 0).getDate(), day = Math.min(last, upto || (k === t.slice(0, 7) ? +t.slice(8, 10) : last));
  const from = k + '-01', to = `${k}-${pad2(day)}`;
  const cis = S.checkins.filter(c => c.date >= from && c.date <= to && c.time);
  const rev = S.member_payments.filter(p => Number(p.amount) > 0 && String(p.paid_at).slice(0, 10) >= from && String(p.paid_at).slice(0, 10) <= to).reduce((a, p) => a + Number(p.amount), 0);
  const per = cis.length ? rev / cis.length : 0, by = {}; cis.forEach(c => { by[c.time] = (by[c.time] || 0) + 1; });
  return { k, rev, n: cis.length, per, by, day, part: day < last };
}
function slotMoneyView() {
  const t = todayStr(), mk = t.slice(0, 7), months = [...new Set(S.checkins.map(c => c.date.slice(0, 7)))].sort();
  if (!months.length) return '<div class="empty">Ainda não tem check-ins para calcular.</div>';
  const pk = (() => { const d = new Date(mk + '-01T12:00'); d.setMonth(d.getMonth() - 1); return dstr(d).slice(0, 7); })();
  const cur = slotMoney(mk), prev = slotMoney(pk), same = slotMoney(pk, cur.day), all = months.map(slotMoney);
  const years = [...new Set(months.map(k => k.slice(0, 4)))].sort().reverse();
  const yAvg = y => { const ys = all.filter(m => m.k.startsWith(y) && m.rev > 0 && m.n), full = ys.filter(m => !m.part), xs = full.length ? full : ys; const o = {}; xs.forEach(m => Object.keys(m.by).forEach(h => { o[h] = (o[h] || 0) + m.by[h] * m.per / xs.length; })); return o; };
  const ya = Object.fromEntries(years.map(y => [y, yAvg(y)]));
  const times = [...new Set([...S.class_slots.map(x => x.time), ...all.flatMap(m => Object.keys(m.by))])].filter(Boolean).sort();
  const money = (m, h) => (m.by[h] || 0) * m.per, cols = [cur, prev];
  const rows = times.map(h => ({ h, v: [money(cur, h), money(prev, h)], s: money(same, h), y: years.map(y => ya[y][h] || 0) })).filter(r => r.v.some(Boolean) || r.y.some(Boolean));
  const top = Math.max(1, ...rows.map(r => r.v[0])), r0 = v => v ? brl(Math.round(v)).replace(',00', '') : '–';
  const diff = (a, b) => !b ? '' : `<small class="${a >= b ? 'up' : 'down'}">${a >= b ? '▲' : '▼'} ${Math.abs(Math.round((a - b) / b * 100))}%</small>`;
  const best = rows.slice().sort((a, b) => b.v[0] - a.v[0])[0];
  return `<p class="sub">O dinheiro que entrou no mês, dividido entre as aulas pela quantidade de check-ins de cada uma.</p>
    <div class="stats"><div class="stat"><div class="num money">${brl(cur.per)}</div><div class="small">Cada check-in vale em ${MESES_LONGOS[+mk.slice(5, 7) - 1]}${prev.per ? `<br>${diff(cur.per, prev.per)} vs. ${brl(prev.per)} em ${MESES_LONGOS[+pk.slice(5, 7) - 1]}` : ''}</div></div>
      ${best ? `<div class="stat"><div class="num">${esc(best.h)}</div><div class="small">Aula que mais rende · ${r0(best.v[0])} no mês</div></div>` : ''}</div>
    <div class="group">💰 Quanto cada aula rende</div>
    <table class="kt-table rs-table"><thead><tr><th>Aula</th><th class="now">${MES_CURTO[+mk.slice(5, 7) - 1]}*</th><th>${MES_CURTO[+pk.slice(5, 7) - 1]}</th>${years.map(y => `<th>Média ${y}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(r => `<tr><td class="kt-time">${esc(r.h)}</td><td><span class="heat${r.v[0] === top && r.v[0] ? ' top' : ''}" style="--a:${Math.round(r.v[0] / top * 60)}%">${r0(r.v[0])}</span>${cur.part ? diff(r.v[0], r.s) : diff(r.v[0], r.v[1])}</td><td>${r0(r.v[1])}</td>${r.y.map(v => `<td>${r0(v)}</td>`).join('')}</tr>`).join('')}</tbody>
    <tfoot><tr><td>Total</td>${[cur, prev].map(m => `<td><b>${r0(m.n ? m.rev : 0)}</b></td>`).join('')}${years.map(y => `<td><b>${r0(Object.values(ya[y]).reduce((a, b) => a + b, 0))}</b></td>`).join('')}</tr></tfoot></table>
    <p class="small muted">* ${MESES_LONGOS[+mk.slice(5, 7) - 1]} até hoje (dia ${cur.day}); ▲▼ compara com o mesmo período de ${MESES_LONGOS[+pk.slice(5, 7) - 1]}. Conta: faturamento recebido (${brl(cur.rev)}) ÷ ${plural(cur.n, 'check-in')} = ${brl(cur.per)} por check-in. Cada aula fica com os check-ins dela × esse valor. Ex.: entrou R$ 10.000 e a aula teve 20% dos check-ins → ela rendeu R$ 2.000. “Média do ano” = média por mês dos meses com check-in.</p>`;
}
function oppData() {
  const d = empData(), k = kpiData(), t = todayStr(), cs = classStats();
  const st = S.members.filter(m => !m.is_admin && m.active);
  const start = S.checkins.reduce((mn, c) => !mn || c.date < mn ? c.date : mn, '');
  // em risco: sem vir há 10-29 dias (30+ já está em "sumidos")
  const risk = !start ? [] : st.filter(m => payInfo(m).st !== 'late').map(m => { const last = lastCheckin(m.id), ref = last || [joinedOf(m), start].sort().pop(); return { m, last, days: daysSince(ref) }; })
    .filter(x => x.days >= 10).sort((a, b) => b.days - a.days);
  const riskVal = risk.reduce((a, x) => a + d.valOf(x.m), 0);
  // plano mensal há 3+ meses: oferecer trimestral/semestral
  const since = dstr(new Date(Date.now() - 100 * 864e5));
  const upsell = st.filter(m => d.last[m.id]?.months === 1 && S.member_payments.filter(p => p.member_id === m.id && p.months === 1 && p.paid_at >= since).length >= 3);
  const pending = st.filter(m => !m.user_id);
  const bdays = bdayList().filter(x => !x.m.is_admin && x.days <= 30);
  const cur = d.months[d.months.length - 1], prev = d.months[d.months.length - 2], km = k.months[k.months.length - 1];
  const startActive = k.months[k.months.length - 2].active, churn = startActive ? Math.round(km.out / startActive * 1000) / 10 : 0;
  const lateRate = st.length ? Math.round(d.late.length / st.length * 100) : 0;
  const ins = [];
  const add = (tone, txt) => ins.push({ tone, txt });
  // compara com o mesmo período do mês passado (do dia 1 até o mesmo dia)
  const dd = t.slice(8, 10), prevSame = S.member_payments.filter(p => Number(p.amount) > 0 && String(p.paid_at).slice(0, 7) === prev.k && String(p.paid_at).slice(8, 10) <= dd).reduce((a, p) => a + Number(p.amount), 0);
  if (prevSame) { const ch = pct(cur.sum, prevSame); add(ch >= 0 ? 'good' : 'warn', `Faturamento de ${monthName(cur.k)} até o dia ${+dd}: ${brl(cur.sum)}, ${ch >= 0 ? `${ch}% acima` : `${Math.abs(ch)}% abaixo`} do mesmo período de ${monthName(prev.k)} (${brl(prevSame)}).`); }
  if (km.inn || km.out) add(km.inn >= km.out ? 'good' : 'warn', `${monthName(km.k)}: ${plural(km.inn, 'aluno')} ${km.inn === 1 ? 'entrou' : 'entraram'} e ${km.out} saí${km.out === 1 ? 'u' : 'ram'}. Saldo ${km.inn - km.out >= 0 ? '+' : ''}${km.inn - km.out}.`);
  add(churn <= 3 ? 'good' : 'warn', `Cancelamento no mês: ${num1(churn)}% dos alunos${churn <= 3 ? ' (saudável: até 3%)' : ' (acima do saudável de 3%)'}.`);
  if (d.late.length) add('warn', `${plural(d.late.length, 'aluno')} com mensalidade atrasada (${lateRate}% dos ativos): cerca de ${brl(d.lateVal)} para cobrar.`);
  else add('good', 'Nenhuma mensalidade atrasada. 👏');
  if (risk.length) add('warn', `${plural(risk.length, 'aluno')} sem vir há 10 dias ou mais: ${brl(riskVal)}/mês em risco de cancelar. Chame antes que saia.`);
  if (d.onTime != null) add(d.onTime >= 80 ? 'good' : 'warn', `${d.onTime}% dos pagamentos dos últimos 90 dias foram feitos em dia.`);
  if (upsell.length) add('idea', `${plural(upsell.length, 'aluno')} no plano mensal há 3 meses ou mais: ofereça o trimestral ou semestral com desconto para garantir a permanência.`);
  if (cs.times && cs.times.length > 1) { const best = cs.times.reduce((a, b) => b.avg > a.avg ? b : a), worst = cs.times.reduce((a, b) => b.avg < a.avg ? b : a);
    add('idea', `Aula das ${best.time} é a mais cheia (média ${num1(best.avg)}). A das ${worst.time} é a mais vazia (média ${num1(worst.avg)}): vale promoção, aula experimental ou mudar o horário.`); }
  if (pending.length) add('idea', `${plural(pending.length, 'pessoa')} ${pending.length === 1 ? 'foi cadastrada' : 'foram cadastradas'} e ainda não ${pending.length === 1 ? 'entrou' : 'entraram'} no app. Mande o convite de novo.`);
  if (bdays.length) add('idea', `${plural(bdays.length, 'aniversariante')} nos próximos 30 dias: um parabéns ou um brinde ajuda a manter o aluno.`);
  if (d.priced < st.length) add('idea', `${st.length - d.priced} de ${st.length} alunos ativos ainda não têm valor de mensalidade registrado. Preencha o "Valor" no próximo pagamento para os números ficarem completos.`);
  return { d, ins, risk, riskVal, upsell, pending };
}
function oppView() {
  const o = oppData(), icon = { good: '✅', warn: '⚠️', idea: '💡' }, title = { good: 'O que está dando certo', warn: 'O que precisa de atenção', idea: 'Oportunidades' };
  const grp = ['warn', 'idea', 'good'].map(tn => { const xs = o.ins.filter(i => i.tone === tn); return xs.length ? `<div class="group">${icon[tn]} ${title[tn]}</div><div class="insights">${xs.map(i => `<div class="ins ${tn}">${esc(i.txt)}</div>`).join('')}</div>` : ''; }).join('');
  const offer = m => `Oi, ${firstName(m.name)}! Tudo bem? Você já está com a gente há um tempo no plano mensal e queria te oferecer uma condição especial no plano trimestral/semestral. Quer saber os valores? 💪`;
  return `<p class="sub">🔒 Só você vê esta aba. Leitura automática dos números do box.</p>${grp}
    ${o.risk.length ? `<div class="group">Em risco de sair · ${brl(o.riskVal)}/mês</div><div class="list">${o.risk.map(x => `<div class="card"><div class="card-main"><div class="card-t">${esc(x.m.name)}</div>
      <div class="card-s">${x.last ? `Último check-in ${fmtShort(x.last)}` : 'Nenhum check-in no app'} · há ${plural(x.days, 'dia')} · ${brl(o.d.valOf(x.m))}/mês</div></div>${waBtn(x.m, missMsg({ m: x.m, last: x.last, days: x.days }), 'Chamar')}</div>`).join('')}</div>` : ''}
    ${o.upsell.length ? `<div class="group">Oferecer plano maior</div><div class="list">${o.upsell.map(m => `<div class="card"><div class="card-main"><div class="card-t">${esc(m.name)}</div><div class="card-s">Mensal há 3+ meses · ${brl(o.d.valOf(m))}/mês</div></div>${waBtn(m, offer(m), 'Oferecer')}</div>`).join('')}</div>` : ''}`;
}

/** Pontualidade: quem paga em dia e quem costuma atrasar (vencimento no fim de semana/feriado vale até o próximo dia útil). */
function punctView() {
  const by = {};
  S.member_payments.filter(p => p.prev_until && p.paid_at).forEach(p => { const m = memById(p.member_id); if (!m || !m.active || m.is_admin) return;
    const paid = String(p.paid_at).slice(0, 10), lim = graceUntil(p.prev_until), late = paid > lim, days = late ? dDiff(lim, paid) : 0;
    const x = by[m.id] ||= { m, n: 0, late: 0, days: 0, max: 0 }; x.n++; if (late) { x.late++; x.days += days; x.max = Math.max(x.max, days); } });
  const xs = Object.values(by);
  if (!xs.length) return '<div class="empty">Ainda não tem pagamentos com vencimento anterior registrados. Os números aparecem conforme você registra os pagamentos.</div>';
  const lateL = xs.filter(x => x.late).sort((a, b) => b.late - a.late || b.days / b.late - a.days / a.late || nameCmp(a.m, b.m));
  const okL = xs.filter(x => !x.late).sort((a, b) => b.n - a.n || nameCmp(a.m, b.m));
  const tot = xs.reduce((a, x) => a + x.n, 0), totLate = xs.reduce((a, x) => a + x.late, 0);
  const row = (x, right) => `<div class="card"><div class="card-main"><button class="lnk card-t" data-act="open-member" data-id="${esc(x.m.id)}" style="padding:0;text-align:left">${esc(x.m.name)}</button><div class="card-s">${plural(x.n, 'pagamento')}${x.late ? ` · ${x.late} atrasado${x.late > 1 ? 's' : ''} · média de ${plural(Math.round(x.days / x.late), 'dia')}` : ''}</div></div><div class="card-v" style="text-align:right">${right}</div></div>`;
  return `<p class="sub">🔒 Só você vê. Conta cada pagamento registrado: em dia = pagou até o vencimento (se venceu no fim de semana ou feriado, vale até o próximo dia útil).</p>
    <div class="stats"><div class="stat"><div class="num" style="color:${C_IN}">${tot ? Math.round((tot - totLate) / tot * 100) : 0}%</div><div class="small">dos pagamentos feitos em dia</div></div>
      <div class="stat"><div class="num">${okL.length}</div><div class="small">${okL.length === 1 ? 'aluno sempre pagou' : 'alunos sempre pagaram'} em dia</div></div></div>
    <div class="group">⚠️ Mais pagam atrasado (${lateL.length})</div>${lateL.length ? `<div class="list">${lateL.map(x => row(x, `<b style="color:${C_OUT}">${x.late}×</b><div class="small">até ${plural(x.max, 'dia')}</div>`)).join('')}</div>` : '<div class="empty">Ninguém atrasou. 👏</div>'}
    <div class="group">✅ Sempre pagam em dia (${okL.length})</div>${okL.length ? `<div class="list">${okL.map(x => row(x, `<b style="color:${C_IN}">${x.n}/${x.n}</b><div class="small">em dia</div>`)).join('')}</div>` : '<div class="empty">Ainda ninguém.</div>'}`;
}
function empView() {
  if (!coach() || !S.me.is_owner) { S.tab = 'wod'; return wodsView(); }
  const mode = S.empMode || 'opp';
  const head = `<div class="row"><h1 class="h1">Empresa</h1></div>
    <div class="seg stack emp5">${[['opp', '<i>💡</i>Oportunidades'], ['fin', '<i>💵</i>Faturamento'], ['pont', '<i>📆</i>Pontualidade'], ['aulas', '<i>⏰</i>Aulas'], ['rs', '<i>💰</i>R$ por aula']].map(([v, l]) => `<button class="${mode === v ? 'on' : ''}" data-act="set" data-k="empMode" data-v="${v}">${l}</button>`).join('')}</div>`;
  if (mode === 'opp') return head + oppView();
  if (mode === 'aulas') return head + classView();
  if (mode === 'rs') return head + slotMoneyView();
  if (mode === 'pont') return head + punctView();
  return head + finView();
}

const eTile = (k, v, label, color, extra) => `<button class="stat stat-btn" data-act="emp-det" data-k="${k}"><div class="num money"${color ? ` style="color:${color}"` : ''}>${v}</div><div class="small">${label}</div>${extra || ''}<div class="small tap">ver detalhes ›</div></button>`;
/** Detalhe de cada número da aba Empresa (abre numa folha). */
function empDetail(k) {
  const d = empData(), t = todayStr(), mk = t.slice(0, 7);
  const est = m => d.monthly(m) == null;
  const val = (m, full) => { const v = full ? (d.last[m.id] ? Number(d.last[m.id].amount) : d.ticket) : d.valOf(m); return `${brl(v)}${est(m) ? '<span class="small"> (estimado)</span>' : ''}`; };
  const plan = m => d.last[m.id] ? (PLAN_NAMES[d.last[m.id].months] || `${d.last[m.id].months} meses`) : 'sem valor registrado';
  const row = (m, sub, right, btn) => `<div class="card"><div class="card-main"><button class="lnk card-t" data-act="open-member" data-id="${esc(m.id)}" style="padding:0;text-align:left">${esc(m.name)}</button><div class="card-s">${sub}</div></div><div class="card-v" style="text-align:right">${right}${btn ? `<div style="margin-top:6px">${btn}</div>` : ''}</div></div>`;
  const payRows = ps => ps.length ? `<div class="list">${ps.slice().sort((a, b) => String(b.paid_at).localeCompare(String(a.paid_at))).map(p => { const m = memById(p.member_id) || { id: '', name: '—' };
    return row(m, `Pagou ${fmtShort(p.paid_at)} · ${PLAN_NAMES[p.months] || plural(p.months, 'mês', 'meses')}`, `<b>${p.amount ? brl(p.amount) : 'sem valor'}</b>`); }).join('')}</div>` : '<div class="empty">Nenhum pagamento registrado.</div>';
  const note = txt => `<p class="small" style="margin-top:12px">${txt}</p>`;
  const S2 = (title, sub, body) => openSheet(`${sheetHead(title, sub)}${body}`, {});
  const act = S.members.filter(m => !m.is_admin && m.active);
  if (k === 'month') { const ps = S.member_payments.filter(p => String(p.paid_at).slice(0, 7) === mk); const tot = ps.reduce((a, p) => a + Number(p.amount || 0), 0);
    return S2(`Recebido em ${monthName(mk)}`, `${brl(tot)} em ${plural(ps.length, 'pagamento')}`, payRows(ps)); }
  if (k === 'year') { const y = t.slice(0, 4), ps = S.member_payments.filter(p => String(p.paid_at).startsWith(y));
    const by = {}; ps.forEach(p => { const m = String(p.paid_at).slice(0, 7); by[m] = (by[m] || 0) + Number(p.amount || 0); });
    return S2(`Recebido em ${y}`, brl(ps.reduce((a, p) => a + Number(p.amount || 0), 0)), `<div class="ktable-wrap"><table class="ktable"><thead><tr><th>Mês</th><th>Recebido</th></tr></thead><tbody>${Object.keys(by).sort().reverse().map(m => `<tr><td>${monthName(m)}</td><td>${brl(by[m])}</td></tr>`).join('')}</tbody></table></div><div class="group">Pagamentos</div>${payRows(ps)}`); }
  if (k === 'mrr') { const list = act.slice().sort((a, b) => (d.monthly(b) ?? -1) - (d.monthly(a) ?? -1) || nameCmp(a, b));
    const priced = list.filter(m => !est(m)), rest = list.filter(est);
    const plans = {}; priced.forEach(m => { const p = plan(m); plans[p] = plans[p] || { n: 0, v: 0 }; plans[p].n++; plans[p].v += d.monthly(m); });
    return S2('Receita mensal', `${brl(d.mrr)}/mês · ticket médio ${brl(d.ticket)}`, `
      ${Object.keys(plans).length ? `<div class="ktable-wrap"><table class="ktable"><thead><tr><th>Plano</th><th>Alunos</th><th>Por mês</th></tr></thead><tbody>${Object.entries(plans).map(([p, x]) => `<tr><td>${esc(p)}</td><td>${x.n}</td><td>${brl(x.v)}</td></tr>`).join('')}</tbody></table></div>` : ''}
      <div class="group">Com valor registrado (${priced.length})</div>${priced.length ? `<div class="list">${priced.map(m => row(m, plan(m), `<b>${brl(d.monthly(m))}</b><div class="small">/mês</div>`)).join('')}</div>` : '<div class="empty">Nenhum ainda.</div>'}
      ${rest.length ? `<div class="group">Sem valor registrado (${rest.length})</div><div class="list">${rest.map(m => row(m, m.paid_until ? `Vence ${fmtShort(m.paid_until)}` : 'Sem vencimento', '<span class="small">—</span>')).join('')}</div>` : ''}
      ${note('Plano trimestral, semestral ou anual é dividido pelos meses (R$ 450 no trimestral = R$ 150/mês). Para completar, preencha o "Valor" ao registrar o próximo pagamento de cada aluno.')}`); }
  if (k === 'late') return S2('Mensalidades em atraso', `${brl(d.lateVal)} · ${plural(d.late.length, 'aluno')}`, d.late.length
    ? `<div class="list">${d.late.slice().sort((a, b) => a.paid_until.localeCompare(b.paid_until)).map(m => row(m, `Venceu ${fmtShort(m.paid_until)} · há ${plural(dDiff(m.paid_until, t), 'dia')} · ${plan(m)}`, `<b>${val(m)}</b>`, waBtn(m, chargeMsg(m), 'Cobrar'))).join('')}</div>${note('Valor por mês de atraso. "Estimado" = aluno sem valor registrado, usamos o ticket médio.')}`
    : '<div class="empty">Ninguém em atraso. 👏</div>');
  if (k === 'due') { const list = d.due.slice().sort((a, b) => a.paid_until.localeCompare(b.paid_until));
    const weeks = [[0, 7, 'Próximos 7 dias'], [8, 15, 'De 8 a 15 dias'], [16, 30, 'De 16 a 30 dias']];
    return S2('A receber em 30 dias', `${brl(d.dueVal)} · ${plural(list.length, 'aluno')}`, weeks.map(([a, b, lab]) => { const xs = list.filter(m => { const n = dDiff(t, m.paid_until); return n >= a && n <= b; }); if (!xs.length) return '';
      const sum = xs.reduce((s2, m) => s2 + (d.last[m.id] ? Number(d.last[m.id].amount) : d.ticket), 0);
      return `<div class="group">${lab} · ${brl(sum)}</div><div class="list">${xs.map(m => { const n = dDiff(t, m.paid_until); return row(m, `Vence ${fmtShort(m.paid_until).slice(0, 5)} (${n === 0 ? 'hoje' : n === 1 ? 'amanhã' : `em ${n} dias`}) · ${plan(m)}`, `<b>${val(m, true)}</b>`, waBtn(m, remindMsg(m), 'Lembrar')); }).join('')}</div>`; }).join('')
      + note('Valor do último pagamento de cada aluno. "Estimado" = aluno sem valor registrado, usamos o ticket médio.')); }
  if (k.startsWith('day:')) { const [, md, dn] = k.split(':'), n = +dn;
    if (md === 'pago') { const since = addDays(-365), ps = S.member_payments.filter(p => String(p.paid_at).slice(0, 10) >= since && +String(p.paid_at).slice(8, 10) === n);
      return S2(`Pagamentos no dia ${n}`, `Últimos 12 meses · ${plural(ps.length, 'pagamento')} · ${brl(ps.reduce((a, p) => a + Number(p.amount || 0), 0))}`, payRows(ps)); }
    const xs = act.filter(m => m.paid_until && +m.paid_until.slice(8, 10) === n).sort(nameCmp);
    return S2(`Vencem no dia ${n}`, `${plural(xs.length, 'aluno')} · ${brl(xs.reduce((a, m) => a + d.valOf(m), 0))}/mês`, `<div class="list">${xs.map(m => row(m, `Vence ${fmtShort(m.paid_until)} · ${plan(m)}`, `<b>${val(m)}</b><div class="small">/mês</div>`)).join('')}</div>`); }
  if (k.startsWith('hr:')) { const h = k.slice(3), xs = act.filter(m => (mainTime(m.id) || 'Sem check-in') === h).sort((a, b) => d.valOf(b) - d.valOf(a) || nameCmp(a, b));
    return S2(h === 'Sem check-in' ? 'Alunos sem check-in' : `Alunos das ${h}`, `${plural(xs.length, 'aluno')} · ${brl(xs.reduce((a, m) => a + d.valOf(m), 0))}/mês`, `<div class="list">${xs.map(m => row(m, plan(m), `<b>${val(m)}</b><div class="small">/mês</div>`)).join('')}</div>`); }
  if (k === 'paidn') { const ids = new Set(d.paidMonth), xs = act.concat(S.members.filter(m => !m.active && ids.has(m.id))).filter(m => ids.has(m.id)).sort(nameCmp);
    const pay = m => S.member_payments.filter(p => p.member_id === m.id && String(p.paid_at).slice(0, 7) === mk).sort((a, b) => String(b.paid_at).localeCompare(String(a.paid_at)))[0];
    return S2(`Já pagaram em ${monthName(mk)}`, plural(xs.length, 'aluno'), xs.length ? `<div class="list">${xs.map(m => { const p = pay(m); return row(m, `Pagou ${fmtShort(p.paid_at)} · ${PLAN_NAMES[p.months] || plural(p.months, 'mês', 'meses')}`, `<b>${p.amount ? brl(p.amount) : 'sem valor'}</b>`); }).join('')}</div>` : '<div class="empty">Ninguém pagou ainda este mês.</div>'); }
  if (k === 'restn') { const xs = d.dueMonth.slice().sort((a, b) => a.paid_until.localeCompare(b.paid_until) || nameCmp(a, b));
    return S2(`Ainda vão pagar em ${monthName(mk)}`, `${plural(xs.length, 'aluno')} · vencem até ${fmtShort(d.mEnd).slice(0, 5)}`, (xs.length ? `<div class="list">${xs.map(m => { const n = dDiff(t, m.paid_until);
      return row(m, `Vence ${fmtShort(m.paid_until).slice(0, 5)} (${n === 0 ? 'hoje' : n === 1 ? 'amanhã' : `em ${n} dias`}) · ${plan(m)}`, `<b>${val(m, true)}</b>`, waBtn(m, remindMsg(m), 'Lembrar')); }).join('')}</div>` : '<div class="empty">Ninguém mais vence este mês. 👏</div>')
      + note(d.late.length ? `Fora daqui: ${plural(d.late.length, 'aluno')} em atraso (veja em "Em atraso").` : 'Quem está em atraso aparece em "Em atraso".')); }
  if (k === 'new' || k === 'lost') { const xs = k === 'new' ? d.flow.innM : d.flow.outM;
    return S2(k === 'new' ? `Entraram em ${monthName(mk)}` : `Saíram em ${monthName(mk)}`, `${plural(xs.length, 'aluno')} · ${brl(xs.reduce((a, m) => a + d.valOf(m), 0))}/mês`, xs.length
      ? `<div class="list">${xs.map(m => row(m, k === 'new' ? `Entrou ${fmtShort(joinedOf(m))} · ${plan(m)}` : `Saiu ${fmtShort(m.left_at)} · ${plan(m)}`, `<b>${val(m)}</b><div class="small">/mês</div>`)).join('')}</div>`
      : `<div class="empty">${k === 'new' ? 'Ninguém entrou' : 'Ninguém saiu'} este mês.</div>`); }
  if (k === 'ltv') { const top = S.members.filter(m => !m.is_admin && m.active && joinedOf(m)).sort((a, b) => joinedOf(a).localeCompare(joinedOf(b))).slice(0, 10);
    return S2('Quanto cada aluno rende', brl(d.ltv), `<div class="invite">Em média, cada aluno fica <b>${d.stayTxt.replace(' de casa', '')}</b> (cerca de ${Math.round(d.stay)} meses) no box e paga <b>${brl(d.ticket)}</b> por mês.<br>${Math.round(d.stay)} meses × ${brl(d.ticket)} ≈ <b>${brl(d.ltv)}</b> por aluno.<br><br>Ou seja: cada aluno novo vale isso para o box ao longo do tempo. Manter o aluno por mais tempo aumenta esse número.</div>
      <div class="group">Alunos com mais tempo de casa</div><div class="list">${top.map(m => row(m, `Desde ${fmtShort(joinedOf(m))}`, `<b>${esc(tenureTxt(joinedOf(m)))}</b>`)).join('')}</div>`); }
  if (k === 'ontime') { const since = dstr(new Date(Date.now() - 90 * 864e5)), ps = S.member_payments.filter(p => p.prev_until && p.paid_at >= since);
    return S2('Pagamentos em dia', d.onTime == null ? 'Sem dados ainda' : `${d.onTime}% em dia (últimos 90 dias)`, ps.length ? `<div class="list">${ps.slice().sort((a, b) => String(b.paid_at).localeCompare(String(a.paid_at))).map(p => { const m = memById(p.member_id) || { id: '', name: '—' }, late = p.paid_at > p.prev_until;
      return row(m, `Venceu ${fmtShort(p.prev_until)} · pagou ${fmtShort(p.paid_at)}`, late ? pill('down', `${plural(dDiff(p.prev_until, p.paid_at), 'dia')} atrasado`) : pill('up', 'Em dia')); }).join('')}</div>` : '<div class="empty">Ainda não tem pagamentos registrados com vencimento anterior.</div>'); }
}

/** N-ésimo dia útil (seg a sex) do mês, ou 0 se cair no fim de semana. */
const bizDayN = ds => { const d = new Date(ds.slice(0, 10) + 'T12:00'), wd = x => x.getDay() % 6 !== 0; if (!wd(d)) return 0; let n = 0; for (let i = 1; i <= d.getDate(); i++) if (wd(new Date(d.getFullYear(), d.getMonth(), i, 12))) n++; return n; };
/** Horário que o aluno mais vem (check-ins dos últimos 90 dias). */
const mainTime = mid => { const since = addDays(-90), by = {}; S.checkins.forEach(c => { if (c.member_id === mid && c.time && c.date >= since) by[c.time] = (by[c.time] || 0) + 1; });
  return Object.keys(by).sort((a, b) => by[b] - by[a] || a.localeCompare(b))[0] || ''; };
function payWhenView(d) {
  const mode = S.finDay ||= 'pago', since = addDays(-365), act = S.members.filter(m => !m.is_admin && m.active);
  const by = {}, put = (k, v) => { by[k] ||= { n: 0, v: 0 }; by[k].n++; by[k].v += v; };
  let biz5 = 0, tot = 0;
  if (mode === 'pago') S.member_payments.filter(p => String(p.paid_at).slice(0, 10) >= since).forEach(p => { tot++; put(+String(p.paid_at).slice(8, 10), Number(p.amount) || 0); if (bizDayN(p.paid_at) === 5) biz5++; });
  else act.filter(m => m.paid_until).forEach(m => { tot++; put(+m.paid_until.slice(8, 10), d.valOf(m)); });
  const top3 = Object.keys(by).map(Number).sort((a, b) => by[b].n - by[a].n || a - b).slice(0, 3), mx = Math.max(1, ...Object.values(by).map(x => x.n));
  const r0 = v => brl(v).replace(',00', '');
  const cols = Array.from({ length: 31 }, (_, i) => i + 1).map(k => { const x = by[k];
    return `<button class="pd-col${top3.includes(k) ? ' hi' : ''}"${x ? ` data-act="emp-det" data-k="day:${mode}:${k}"` : ' disabled'} aria-label="Dia ${k}"><i style="height:${x ? Math.max(8, x.n / mx * 100) : 3}%"></i>${[1, 5, 10, 15, 20, 25, 30].includes(k) ? `<span>${k}</span>` : ''}</button>`; }).join('');
  const times = {}; act.forEach(m => { const h = mainTime(m.id) || 'Sem check-in'; times[h] ||= { n: 0, v: 0 }; times[h].n++; times[h].v += d.valOf(m); });
  const hs = Object.keys(times).sort((a, b) => (a === 'Sem check-in') - (b === 'Sem check-in') || times[b].v - times[a].v), topV = Math.max(1, ...hs.map(h => times[h].v));
  return `<div class="group">📅 Dias de pagamento</div>
    <div class="kcard pd">
      ${seg('finDay', [['pago', 'Dia que pagam'], ['vence', 'Dia que vence']])}
      ${tot ? `<div class="pd-top">${top3.map((k, i) => `<button class="pd-pill" data-act="emp-det" data-k="day:${mode}:${k}"><b>Dia ${k}</b><small>${plural(by[k].n, mode === 'pago' ? 'pagamento' : 'aluno')}</small></button>`).join('')}</div>
      <div class="pd-chart">${cols}</div>
      <p class="pd-foot">${mode === 'pago' ? `Últimos 12 meses${tot ? ` · 5º dia útil: ${Math.round(biz5 / tot * 100)}%` : ''}` : `${plural(tot, 'aluno ativo', 'alunos ativos')}`} · toque num dia</p>` : '<div class="empty">Ainda sem dados.</div>'}
    </div>
    <div class="group">⏰ Dinheiro por horário</div>
    <div class="kcard ph">${hs.map(h => `<button class="ph-row" data-act="emp-det" data-k="hr:${esc(h)}"><span class="ph-t">${esc(h)}</span><span class="ph-bar"><i style="width:${Math.max(3, times[h].v / topV * 100)}%"></i></span><span class="ph-v">${r0(Math.round(times[h].v))}<small>${plural(times[h].n, 'aluno')}</small></span></button>`).join('')}
      <p class="pd-foot">Mensalidade por mês, pelo horário que cada aluno mais vem</p></div>`;
}
function finView() {
  const d = empData(), cur = d.months[d.months.length - 1], prev = d.months[d.months.length - 2], ch = pct(cur.sum, prev.sum);
  const delta = ch == null ? `<div class="small">${prev.sum ? '' : `sem registro em ${monthName(prev.k)}`}</div>`
    : `<div class="small" style="color:${ch >= 0 ? C_IN : C_OUT}">${ch >= 0 ? '▲' : '▼'} ${Math.abs(ch)}% vs ${monthName(prev.k)}</div>`;
  const flow = d.flow;
  return `<p class="sub">🔒 Só você vê esta aba. Os valores vêm do campo "Valor" ao registrar cada pagamento.</p>
    <p class="small" style="margin:-6px 0 10px">👆 Toque em qualquer número para ver o detalhe.</p>
    <div class="stats">
      ${eTile('month', brl(cur.sum), `Recebido em ${monthName(cur.k)}`, '', delta)}
      ${eTile('mrr', brl(d.mrr), 'Receita mensal (média dos planos)')}
      ${eTile('mrr', brl(d.ticket), 'Ticket médio por aluno/mês')}
      ${eTile('year', brl(d.yearSum), `Recebido em ${d.year}`)}
      ${eTile('late', brl(d.lateVal), `Em atraso · ${plural(d.late.length, 'aluno')}`, C_OUT)}
      ${eTile('due', brl(d.dueVal), `A receber em 30 dias · ${plural(d.due.length, 'aluno')}`)}</div>
    <div class="group">Alunos em ${monthName(cur.k)}</div>
    <div class="stats">
      ${eTile('paidn', String(d.paidMonth.length), `${d.paidMonth.length === 1 ? 'aluno já pagou' : 'alunos já pagaram'} em ${monthName(cur.k)}`, C_IN, `<div class="tile-brl" style="color:${C_IN}">${brl(cur.sum)}</div>`)}
      ${eTile('restn', String(d.dueMonth.length), `${d.dueMonth.length === 1 ? 'aluno ainda vai pagar' : 'alunos ainda vão pagar'} até ${fmtShort(d.mEnd).slice(0, 5)}`, '', `<div class="tile-brl">${brl(d.dueMonthVal)}</div>`)}
      ${d.late.length ? eTile('late', String(d.late.length), `${d.late.length === 1 ? 'aluno' : 'alunos'} em atraso`, C_OUT, `<div class="tile-brl" style="color:${C_OUT}">${brl(d.lateVal)}</div>`) : ''}</div>
    ${payWhenView(d)}
    <div class="group">Movimento de ${monthName(cur.k)} (receita por mês)</div>
    <div class="stats">
      ${eTile('new', '+ ' + brl(flow.newRev), `Receita nova · ${plural(flow.newN, 'aluno')} que ${flow.newN === 1 ? 'entrou' : 'entraram'}`, C_IN)}
      ${eTile('lost', '− ' + brl(flow.lostRev), `Receita perdida · ${plural(flow.lostN, 'aluno')} que ${flow.lostN === 1 ? 'saiu' : 'saíram'}`, C_OUT)}
      ${eTile('ltv', brl(d.ltv), `Quanto cada aluno rende em média enquanto fica (${d.stayTxt})`)}
      ${eTile('ontime', d.onTime == null ? '–' : d.onTime + '%', 'Pagamentos feitos em dia (últimos 90 dias)')}</div>
    <div class="group">Faturamento · últimos ${KPI_MONTHS} meses</div>
    <div class="kcard">${empChart(d.months)}</div>
    <div class="ktable-wrap"><table class="ktable"><thead><tr><th>Mês</th><th>Recebido</th><th>Pagamentos</th><th>Média</th></tr></thead>
    <tbody>${d.months.slice().reverse().map(m => `<tr><td>${monthName(m.k)}</td><td>${brl(m.sum)}</td><td>${m.n}</td><td>${m.n ? brl(m.sum / m.n) : '–'}</td></tr>`).join('')}</tbody></table></div>
    <div class="group">Planos dos alunos ativos</div>
    <div class="list">${Object.entries(d.plans).sort((a, b) => b[1] - a[1]).map(([k, n]) => `<div class="card"><div class="card-main"><div class="card-t">${esc(k)}</div></div><div class="card-v"><div class="num">${n}</div><div class="small">${Math.round(n / Math.max(1, d.act) * 100)}%</div></div></div>`).join('')}</div>
    <p class="small">Receita mensal: soma do valor por mês de cada aluno ativo (plano trimestral de R$ 450 conta como R$ 150/mês), com base no último pagamento de cada um (${d.priced} de ${d.act} alunos têm valor registrado). Em atraso: estimativa pelo valor mensal de cada aluno.${d.noValue ? ` ${plural(d.noValue, 'pagamento')} sem valor não entra${d.noValue > 1 ? 'm' : ''} nas contas.` : ''}</p>`;
}

/* ---- notificações no celular ---- */
const PUSH_KEY = CFG.vapidPublicKey || '';
const ASK_KEY = 'mycross-push-ask', ASK_DAYS = 7;
/** Abre o WhatsApp do coach com a mensagem pronta (busca o número se ainda não tiver). */
function waCoach(el, ev, msg) {
  const l = waLink({ phone: S.coachPhone }, msg);
  if (l) { el.href = l; return; }
  ev?.preventDefault?.(); S.coachPhone = undefined;
  loadCoachPhone().then(() => { const l2 = waLink({ phone: S.coachPhone }, msg); if (l2) location.href = l2; else toast('Não achei o WhatsApp do coach. Fale com ele no box 💪'); });
}
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const pushCapable = () => location.protocol === 'https:' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
/** on | off | install (iPhone fora da Tela de Início) | denied | unsupported */
function pushState() {
  if (DB.demo) return S.pushDemo || 'off';
  if (!PUSH_KEY) return 'unsupported';
  if (!pushCapable()) return isIOS && !standalone() ? 'install' : 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  return S.pushOn ? 'on' : 'off';
}
const b64u = s => { const b = atob((s + '='.repeat((4 - s.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, c => c.charCodeAt(0)); };
const savePushSub = sub => { const j = sub.toJSON(); return DB.rpc('save_push', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth }); };
async function pushSub() { if (!pushCapable() || !PUSH_KEY) return null; const reg = await navigator.serviceWorker.getRegistration(); return reg ? reg.pushManager.getSubscription() : null; }
/** Ao entrar: descobre se este aparelho já está com as notificações ligadas e confirma no banco. */
async function pushCheck() {
  try { const sub = await pushSub(); S.pushOn = !!sub && Notification.permission === 'granted'; if (S.pushOn) await savePushSub(sub); render(); } catch { /* sem notificação, segue normal */ }
}
async function pushEnable() {
  if (DB.demo) { S.pushDemo = 'on'; render(); return toast('Notificações ativadas!'); }
  const st = pushState();
  if (st === 'install') return openSheet(installHelp(), {});
  if (st === 'denied') return openSheet(deniedHelp(), {});
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') { render(); return toast('Notificações não foram permitidas'); }
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(PUSH_KEY) });
  await savePushSub(sub); S.pushOn = true; render(); toast('Notificações ativadas! 🔔');
}
async function pushDisable() {
  if (DB.demo) { S.pushDemo = 'off'; render(); return toast('Notificações desligadas'); }
  const sub = await pushSub(); if (sub) { await DB.rpc('remove_push', { p_endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe(); }
  S.pushOn = false; if (S.pushMembers && S.me) delete S.pushMembers[S.me.id]; render(); toast('Notificações desligadas neste celular · a conquista 🔔 sai até você ligar de novo');
}
const installHelp = () => `<h2 class="h2">Ativar notificações no iPhone</h2>
  <div class="invite">No iPhone, as notificações só funcionam com o app instalado na Tela de Início:<br><br>
  1. Abra o app no <b>Safari</b><br>2. Toque em <b>Compartilhar</b> <span aria-hidden="true">⎋</span><br>3. Toque em <b>Adicionar à Tela de Início</b><br>4. Abra o app pelo ícone novo e toque em <b>Ativar notificações</b></div>`;
const deniedHelp = () => `<h2 class="h2">Notificações bloqueadas</h2>
  <div class="invite">Você não permitiu as notificações neste celular. Para liberar:<br><br>
  <b>iPhone:</b> Ajustes › Notificações › MyCross › Permitir Notificações.<br><br>
  <b>Android:</b> Configurações › Apps › Chrome (ou MyCross) › Notificações.<br><br>Depois volte aqui e toque em Ativar.</div>`;
const pushWhat = () => coach()
  ? 'Você recebe o resumo de cada aula 30 minutos antes e um aviso quando um aluno volta depois de 5 dias ou mais sem vir.'
  : 'Você recebe lembretes da mensalidade e um recado do coach quando ficar uns dias sem treinar.';
const pushAskText = m => `Oi, ${firstName(m.name)}! Tudo bem? 😊 Vi aqui que as notificações do app do ${GYM} estão desligadas no seu celular. Liga lá, é rapidinho: abre o app e toca em “🔔 Ativar agora”, no topo da tela inicial.\n\nCom elas ligadas, o app te avisa às 21h quando abre o check-in de amanhã, lembra você de fazer o check-in, avisa quando o treino sai e manda as novidades e comunicados do box. E você ainda ganha a conquista 🔔 e +1 ponto no ranking. 💪`;
function pushCard() {
  const st = pushState();
  if (!coach()) return ['off', 'install', 'denied'].includes(st) ? `<button class="alert gold push-big" data-act="push-on"><span class="cake">🔔</span><span><b>Ative as notificações do app</b><br><span class="small">Saiba às 21h quando abre o check-in de amanhã, receba o lembrete para não perder a aula e os avisos do box. E ainda ganha <b>+1 ponto</b> no ranking oficial.</span><br><span class="btn sm" style="margin-top:8px">🔔 Ativar agora</span></span></button>` : '';
  if (st !== 'off' && st !== 'install') return '';
  const t = (() => { try { return localStorage.getItem(ASK_KEY); } catch { return null; } })();
  if (t && daysSince(t) < ASK_DAYS) return '';
  return `<div class="alert gold"><span class="cake">🔔</span><span><b>Ative as notificações para ficar por dentro de tudo!</b><br><span class="small">${esc(pushWhat())} Toque em Ativar aqui ou na aba Conta.</span><br>
    <button class="btn sm" style="margin-top:8px" data-act="push-on">Ativar</button></span><span class="spacer"></span><button class="x" data-act="push-later" aria-label="Agora não">×</button></div>`;
}
function pushBox() {
  const st = pushState();
  const txt = { on: '✅ <b>Ativadas neste celular.</b>', off: 'Desligadas neste celular.', install: 'No iPhone, primeiro adicione o app à Tela de Início.', denied: '🚫 Bloqueadas nos ajustes do celular.', unsupported: 'Este navegador não recebe notificações. Use o app instalado na tela de início (iPhone com iOS 16.4 ou mais novo, ou Android).' }[st];
  const btn = st === 'on' ? '<button class="btn ghost wide" style="margin-top:12px" data-act="push-off">Desligar notificações</button>'
    : st === 'unsupported' ? '' : '<button class="btn wide" style="margin-top:12px" data-act="push-on">🔔 Ativar notificações</button>';
  return `<div class="group">Notificações</div><div class="invite">${txt}<br><span class="small">${esc(pushWhat())}</span>${btn}</div>`;
}

/* ================= formulários (folhas) ================= */
function openSheet(html, ctx) {
  S.ctx = ctx || null;
  $('#sheet-card').innerHTML = `<div class="sheet-top"><button class="sheet-x" data-act="close" aria-label="Fechar">✕ Fechar</button></div>${html}`;
  $('#sheet-card').scrollTop = 0; $('#sheet').hidden = false;
}
function closeSheet() { const wasFreq = S.ctx?.freq; $('#sheet').hidden = true; $('#sheet-card').innerHTML = ''; S.ctx = null; if (wasFreq) S.freqMonth = 0; }
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 2600); }
const sheetHead = (t, sub) => `<h2 class="h2">${t}</h2>${sub ? `<p class="sub">${sub}</p>` : ''}`;

function movementOptions(sel, allowNew) {
  const cats = [...new Set(S.movements.map(m => m.category))].sort((a, b) => (CAT_ORDER.indexOf(a) + 1 || 99) - (CAT_ORDER.indexOf(b) + 1 || 99));
  return (allowNew ? '<option value="__new">✏️ Não achei, quero escrever o movimento</option>' : '') + cats.map(c => `<optgroup label="${esc(c)}">${S.movements.filter(m => m.category === c).sort((a, b) => nameCmp(a, b))
    .map(m => `<option value="${esc(m.id)}"${m.id === sel ? ' selected' : ''}>${esc(m.name)}</option>`).join('')}</optgroup>`).join('') +
    '';
}
const radio = (name, val, on, label) => `<label class="chip${on ? ' on' : ''}"><input type="radio" name="${name}" value="${val}"${on ? ' checked' : ''} hidden data-change="radio">${label}</label>`;
const numStr = v => v == null || v === '' ? '' : String(v).replace('.', ',');

/** Campos de um PR de carga: RM (carga máxima) ou máximo de repetições com uma carga / % do 1RM. */
function loadFields(o) {
  const rm1 = rm1Of(o.memberId, o.movId), kind = o.kind || 'rm';
  const load = o.load != null ? o.load : (o.pct && rm1 ? roundLoad(rm1 * o.pct / 100) : null);
  let h = `<div id="lf" data-rm1="${rm1 || ''}"${movById(o.movId)?.category === 'Halteres e Kettlebell' ? ' data-nopct="1"' : ''}>`;
  if (o.locked) h += `<input type="hidden" name="kind" value="${kind}"><input type="hidden" name="rm_reps" value="${o.rm_reps || 1}"><input type="hidden" name="pct" value="${o.pct || ''}">`;
  else h += `<div class="flabel">Tipo de PR</div><div class="chips">${radio('kind', 'rm', kind === 'rm', 'RM · carga máxima')}${radio('kind', 'reps', kind === 'reps', 'Máx. repetições')}</div>`;
  h += `<div id="k-rm"${kind === 'rm' ? '' : ' hidden'}>`;
  if (!o.locked) h += `<div class="flabel">Para quantas repetições?</div><div class="chips">${RM_OPTS.map(n => radio('rm_reps', n, (o.rm_reps || 1) == n, n + 'RM')).join('')}</div>`;
  h += `<label class="f">Carga (kg)<input name="v" inputmode="decimal" value="${kind === 'rm' ? numStr(o.value) : ''}" placeholder="Ex.: 100"></label></div>`;
  h += `<div id="k-reps"${kind === 'reps' ? '' : ' hidden'}>`;
  if (!o.locked && movById(o.movId)?.category === 'Halteres e Kettlebell') h += '<input type="hidden" name="pct" value="">';
  else if (!o.locked) h += `<div class="flabel">Qual % do 1RM?</div><div class="chips">${radio('pct', '', !o.pct, 'Sem %')}${PCTS.map(p => radio('pct', p, o.pct == p, p + '%')).join('')}</div>`;
  h += `<div class="two"><label class="f">Carga usada (kg)<input name="load" inputmode="decimal" data-input="load" value="${numStr(load)}"></label>
    <label class="f">Repetições feitas<input name="reps" inputmode="numeric" value="${kind === 'reps' ? numStr(o.value) : ''}"></label></div>
    <p class="small" id="pctinfo">${movById(o.movId)?.category === 'Halteres e Kettlebell' ? '' : pctInfo(rm1, o.pct, load)}</p></div></div>`;
  return h;
}
function pctInfo(rm1, pct, load) {
  if (!rm1) return 'Dica: com o seu 1RM lançado, o app calcula sozinho a carga de cada %.';
  if (pct) return `${pct}% do seu 1RM (${fmtVal('kg', rm1)} kg) = <b>${fmtVal('kg', roundLoad(rm1 * pct / 100))} kg</b>`;
  if (load) return `${fmtVal('kg', load)} kg ≈ <b>${Math.round(load / rm1 * 100)}%</b> do seu 1RM (${fmtVal('kg', rm1)} kg)`;
  return `Seu 1RM: ${fmtVal('kg', rm1)} kg`;
}
function readLoad(fd) {
  const num = k => { const s = String(fd.get(k) ?? '').trim().replace(',', '.'); return s === '' ? NaN : Number(s); };
  const kind = fd.get('kind') === 'reps' ? 'reps' : 'rm';
  if (kind === 'rm') {
    const v = num('v'); if (!(v > 0)) throw new Error('Informe a carga');
    return { kind, rm_reps: parseInt(fd.get('rm_reps'), 10) || 1, pct: null, load: null, value: v };
  }
  const reps = num('reps'), load = num('load'), pct = parseInt(fd.get('pct'), 10) || null;
  if (!(load > 0)) throw new Error('Informe a carga usada');
  if (!(reps > 0) || reps % 1) throw new Error('Informe as repetições feitas');
  return { kind, rm_reps: 1, pct, load, value: reps };
}

function sheetEvent(e) {
  const mv0 = movById(e?.movement_id) || S.movements.filter(m => m.category === CAT_ORDER[0]).sort((a, b) => nameCmp(a, b))[0] || S.movements[0];
  const kind = e?.kind || 'rm';
  openSheet(`${sheetHead(e ? 'Editar PR' : 'Marcar PR', 'Os alunos vão ver e lançar o resultado deles.')}
    <form data-form="event">
      <label class="f">Movimento<select name="movement_id" data-change="newmov" required>${movementOptions(e?.movement_id || mv0?.id || '', true)}</select></label>
      <div id="newmov" hidden><label class="f">Nome do movimento<input name="mv_name" placeholder="Ex.: Devil Press"></label>
        <div class="two"><label class="f">Categoria<select name="mv_cat">${CAT_ORDER.map(c => `<option>${esc(c)}</option>`).join('')}</select></label>
        <label class="f">Medida<select name="mv_unit" data-change="mvunit">${Object.entries(UNITS).map(([k, u]) => `<option value="${k}">${esc(u.label)}</option>`).join('')}</select></label></div></div>
      <div id="kindbox"${isLoad(mv0) ? '' : ' hidden'}>
        <div class="flabel">Tipo de PR</div><div class="chips">${radio('kind', 'rm', kind === 'rm', 'RM · carga máxima')}${radio('kind', 'reps', kind === 'reps', 'Máx. repetições')}</div>
        <div id="k-rm"${kind === 'rm' ? '' : ' hidden'}><div class="chips">${RM_OPTS.map(n => radio('rm_reps', n, (e?.rm_reps || 1) == n, n + 'RM')).join('')}</div></div>
        <div id="k-reps"${kind === 'reps' ? '' : ' hidden'}><label class="f">Porcentagem do 1RM<select name="pct"><option value="">Sem % (cada um escolhe a carga)</option>${PCTS.map(p => `<option value="${p}"${e?.pct == p ? ' selected' : ''}>${p}% do 1RM</option>`).join('')}</select></label></div>
      </div>
      <label class="f">Data<input type="date" name="date" value="${esc(e?.date || todayStr())}" required></label>
      <label class="f">Observação (opcional)<input name="notes" value="${esc(e?.notes || '')}" placeholder="Ex.: 3 tentativas, aquecimento às 18h40"></label>
      <button class="btn wide">${e ? 'Salvar' : 'Marcar PR'}</button>
      ${e ? '<button type="button" class="btn danger wide" style="margin-top:10px" data-act="del-event">Excluir este dia de PR</button><p class="small muted center" style="margin-top:6px">Os resultados que os alunos já lançaram continuam salvos na Evolução de cada um.</p>' : ''}
    </form>`, { event: e });
}

function sheetResult(e, memberId, existing) {
  const mv = movById(e.movement_id), admin = coach();
  const mid = memberId || existing?.member_id;
  const key = isLoad(mv) ? eventKey(e) : '';
  const unit = eventUnit(e, mv);
  const b = mid && (key || !isLoad(mv)) ? bestOf(unit, history(mid, mv.id, key).filter(r => r.event_id !== e.id)) : null;
  const fields = isLoad(mv)
    ? loadFields({ memberId: mid, movId: mv.id, kind: e.kind || 'rm', rm_reps: e.rm_reps, pct: e.pct, load: existing?.load, value: existing?.value, locked: true })
    : valueFields(mv.unit, existing?.value);
  openSheet(`${sheetHead(esc(mv.name), (isLoad(mv) ? `<b class="kind">${esc(eventLabel(e))}</b> · ` : '') + fmtDate(e.date) + (e.notes ? ' · ' + esc(e.notes) : ''))}
    <form data-form="result">
      ${admin && !mid ? `<label class="f">Aluno<select name="member_id" required><option value="">Escolha…</option>${S.members.filter(m => m.active).map(m => `<option value="${esc(m.id)}">${esc(m.name)}</option>`).join('')}</select></label>`
        : admin && mid !== S.me.id ? `<p><b>${esc(memById(mid)?.name)}</b></p>` : ''}
      ${b ? `<p class="small" style="margin-top:0">Recorde anterior: <b>${esc(fmtFull(unit, b.value))}</b>${unit === 'reps' && isLoad(mv) ? ` com ${fmtVal('kg', b.load)} kg` : ''} em ${fmtShort(b.date)}</p>` : ''}
      ${fields}
      <label class="f">Observação (opcional)<input name="notes" value="${esc(existing?.notes || '')}"></label>
      <button class="btn wide">Salvar resultado</button>
      ${existing ? '<button type="button" class="btn danger wide" style="margin-top:10px" data-act="del-result">Apagar resultado</button>' : ''}
    </form>`, { event: e, member: mid, existing });
}

function oldFieldsFor(memberId, mv, existing, key) {
  if (!mv) return '';
  if (!isLoad(mv)) return valueFields(mv.unit, existing?.value);
  const src = existing || (key ? { kind: key.startsWith('rm') ? 'rm' : 'reps', rm_reps: key.startsWith('rm') ? +key.slice(2) : 1, pct: key[0] === 'p' ? +key.slice(1) : null, load: key[0] === 'l' ? +key.slice(1) : null } : {});
  return loadFields({ memberId, movId: mv.id, kind: src.kind, rm_reps: src.rm_reps, pct: src.pct, load: src.load, value: existing?.value });
}
function sheetOld(memberId, movId, existing, key) {
  const mv0 = movById(movId), who = memById(memberId);
  openSheet(`${sheetHead(existing ? 'Editar PR' : 'Adicionar PR', coach() && who ? esc(who.name) : 'Lance um PR que você já tem, com a data em que fez. Ele entra no seu gráfico de evolução.')}
    <form data-form="old">
      <label class="f">Movimento<select name="movement_id" data-change="oldmov" required>${mv0 ? '' : '<option value="">Escolha o movimento…</option>'}${movementOptions(movId, false)}</select></label>
      <label class="f">Data em que fez<input type="date" name="date" max="${todayStr()}" value="${esc(existing?.date || todayStr())}" required></label>
      <div id="oldval">${oldFieldsFor(memberId, mv0, existing, key)}</div>
      <label class="f">Observação (opcional)<input name="notes" value="${esc(existing?.notes || '')}"></label>
      <button class="btn wide">Salvar PR</button>
      ${existing ? '<button type="button" class="btn danger wide" style="margin-top:10px" data-act="del-result">Apagar este PR</button>' : ''}
    </form>`, { member: memberId, existing });
}

function sheetWod(w, copy) {
  if (copy) w = { ...copy, id: null, date: todayStr() };
  const edit = w && !copy;
  openSheet(`${sheetHead(edit ? 'Editar treino' : 'Novo treino', copy ? `🔁 Repetindo ${esc(copy.title)} (feito em ${fmtShort(copy.date)}). Ajuste o que quiser.` : '')}
    <form data-form="wod">
      <div class="two"><label class="f">Data<input type="date" name="date" value="${esc(w?.date || todayStr())}" required></label>
      <label class="f">Time cap (min)<input name="cap" inputmode="numeric" value="${esc(w?.cap_minutes ?? '')}" placeholder="Opcional"></label></div>
      <label class="f">Nome do treino<input name="title" value="${esc(w?.title || '')}" placeholder="Ex.: Fran, Chipper, EMOM 20 (opcional)"></label>
      ${!edit ? (() => { const rp = waRepeat(); if (!rp.length) return ''; const grp = [['🟡 Há 1 ano ou mais', x => x.days >= 365], ['🟢 Há 6 meses ou mais', x => x.days >= 180 && x.days < 365], ['⚪ Há 3 meses ou mais', x => x.days < 180]];
        return `<label class="f">🔁 Repetir um treino com nome<select data-change="wodrep"><option value="">Escolha um treino para repetir…</option>${grp.map(([l, f]) => { const xs = rp.filter(f); return xs.length ? `<optgroup label="${l}">${xs.map(x => `<option value="${esc(x.w.id)}"${copy?.id === x.w.id ? ' selected' : ''}>${esc(x.w.title)} · ${fmtShort(x.w.date)}</option>`).join('')}</optgroup>` : ''; }).join('')}</select></label>`; })() : ''}
      <div class="two"><label class="f">Formato<select name="format" data-change="wodfmt"><option value="">Escolha…</option>${Object.entries(WOD_FORMATS).map(([k, l]) => `<option value="${k}"${(w ? wodFmt(w) : '') === k ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
      <label class="f">Score (como mede)<select name="score_type">${Object.entries(SCORE_TYPES).map(([k, l]) => `<option value="${k}"${(w && wodFmt(w) === 'wod' ? 'feito' : w?.score_type) === k ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label></div>
      <div class="two"><label class="f">2º resultado<select name="score2_type"><option value="">Não tem (opcional)</option>${Object.entries(SCORE2_TYPES).map(([k, l]) => `<option value="${k}"${w?.score2_type === k ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
      <label class="f">Nome do 2º<input name="score2_label" value="${esc(w?.score2_label || '')}" placeholder="Ex.: Tempo da corrida"></label></div>
      <label class="f">Treino em<select name="team_size">${Object.entries(TEAM).map(([k, l]) => `<option value="${k}"${String(w?.team_size || 1) === k ? ' selected' : ''}>${k === '1' ? '🙋 ' : '👥 '}${l}${k === '7' ? ' (7 ou mais)' : ''}</option>`).join('')}</select></label>
      <div class="flabel">Foto do treino (se não quiser escrever)</div>
      ${w?.photo_url ? `${wodPhoto(w)}<label class="chip" style="margin-bottom:10px"><input type="checkbox" name="rmphoto"> Remover esta foto</label>` : ''}
      <label class="file"><input type="file" name="photo" accept="image/*" data-change="photo"><span id="photoname">${w?.photo_url ? '📷 Trocar foto' : '📷 Tirar foto ou escolher da galeria'}</span></label>
      <label class="f">Descrição (opcional se tiver foto)<textarea name="description" placeholder="21-15-9&#10;Thruster 43/30 kg&#10;Pull-up">${esc(w?.description || '')}</textarea></label>
      <button class="btn wide">${edit ? 'Salvar' : 'Cadastrar treino'}</button>
      ${edit ? '<button type="button" class="btn danger wide" style="margin-top:10px" data-act="del-wod">Excluir treino e scores</button>' : ''}
    </form>`, { wod: edit ? w : null, copyPhoto: copy?.photo_url || null });
}

/** Aluno lança o score até as 23h do dia seguinte ao treino (treino do dia 15: até 16 às 23h). */
const scoreDeadline = w => new Date(`${w.date}T23:00:00`).getTime() + 864e5;
const ciOn = (w, mid) => S.checkins.some(c => c.member_id === mid && c.date === w.date);
const canScore = (w, mid = S.me?.id) => coach() || (Date.now() <= scoreDeadline(w) && ciOn(w, mid));
const deadlineTxt = w => `${fmtShort(dstr(new Date(scoreDeadline(w)))).slice(0, 5)} às 23h`;
function sheetWodResult(w, memberId, existing) {
  if (!coach() && !canScore(w, memberId || existing?.member_id)) {
    return openSheet(`${sheetHead(esc(w.title), fmtDate(w.date))}
      ${w.description ? `<div class="invite small" style="white-space:pre-wrap;color:var(--ink)">${esc(w.description)}</div>` : ''}
      ${existing ? `<div class="stat" style="margin:10px 0">${wodScoreHTML(w, existing)}</div>` : ''}
      ${Date.now() > scoreDeadline(w) ? `<div class="empty">⏰ <b>Prazo encerrado</b><br>Só dá para lançar o score até as 23h do dia seguinte ao treino. Este podia ser lançado até ${deadlineTxt(w)}.</div>`
        : `<div class="empty">📅 <b>Sem check-in neste dia</b><br>Só lança o score do treino quem fez check-in na aula.${w.date === todayStr() ? ' Faça o check-in na aba Check-in e depois volte aqui.' : ''}<br><span class="small">Veio e esqueceu o check-in? Fale com o coach.</span></div>`}`, {});
  }
  const admin = coach(), mid = memberId || existing?.member_id;
  const fin = existing ? existing.finished : true, rx = existing ? existing.rx : true;
  const timed = w.score_type === 'tempo';
  const radio = (name, val, on, label) => `<label class="chip${on ? ' on' : ''}"><input type="radio" name="${name}" value="${val}"${on ? ' checked' : ''} hidden data-change="radio">${label}</label>`;
  const team = w.team_size || 1, others = S.members.filter(m => m.active && m.id !== mid);
  const partners = String(existing?.partners || '').split(/\s*(?:,| e )\s*/).filter(Boolean);
  openSheet(`${sheetHead(esc(w.title), `${fmtDate(w.date)}${wodKind(w) ? ' · ' + esc(wodKind(w)) : ''}${w.cap_minutes ? ' · cap ' + esc(w.cap_minutes) + ' min' : ''}`)}
    ${w.description ? `<div class="invite small" style="white-space:pre-wrap;color:var(--ink)">${esc(w.description)}</div>` : ''}${wodPhoto(w)}
    ${admin && mid && mid !== S.me?.id ? `<div class="row" style="gap:8px;margin:0 0 10px"><button type="button" class="btn sm ghost" data-act="scores-of" data-id="${esc(mid)}">📝 Todos os scores</button><button type="button" class="btn sm ghost" data-act="scores-of" data-id="${esc(mid)}" data-tab="gaps">💡 Pontos a melhorar</button></div>` : ''}
    ${mid && w.score_type !== 'feito' ? compareBox(w, mid) : ''}
    ${w.score_type === 'feito' ? '<p class="small muted" style="margin:0 0 10px">Treino sem score: é só marcar que fez. 💪</p>' : ''}
    ${!admin ? `<p class="small muted" style="margin:0 0 10px">⏰ Dá para lançar até ${deadlineTxt(w)}.</p>` : ''}
    ${mid ? `<button type="button" class="btn ghost wide skip-btn" data-act="skip-open">🙅 Não fiz este treino</button>` : ''}
    <form data-form="wodresult" novalidate>
      ${admin && !mid ? `<label class="f">Aluno<select name="member_id" required><option value="">Escolha…</option>${S.members.filter(m => m.active).map(m => `<option value="${esc(m.id)}">${esc(m.name)}</option>`).join('')}</select></label>`
        : admin ? `<p><b>${esc(memById(mid)?.name)}</b></p>` : ''}
      ${w.score_type === 'feito' ? `<div class="small" style="font-weight:600;color:var(--ink);margin-bottom:6px">Fez o treino? <span class="muted" style="font-weight:400">(opcional)</span></div>
        <div class="chips">${radio('fin', '1', existing?.value === 1, '✅ Feito')}${radio('fin', '2', existing?.value === 2, 'Não feito')}</div>` : `<div class="small" style="font-weight:600;color:var(--ink);margin-bottom:6px">Como fez?</div>
      <div class="chips">${radio('rx', '1', rx, 'RX')}${radio('rx', '0', !rx, 'Scaled')}</div>`}
      ${timed ? `<div class="small" style="font-weight:600;color:var(--ink);margin-bottom:6px">Fechou dentro do cap?</div>
        <div class="chips">${radio('fin', '1', fin, 'Sim, fechei')}${radio('fin', '0', !fin, 'Não fechei')}</div>
        <div id="fin-yes"${fin ? '' : ' hidden'}>${valueFields('tempo', fin ? existing?.value : null)}</div>
        <div id="fin-no"${fin ? ' hidden' : ''}><label class="f">Repetições feitas até o cap<input name="reps" inputmode="numeric" value="${!fin && existing ? esc(existing.value) : ''}"></label></div>`
        : (askFin(w) ? `<div class="small" style="font-weight:600;color:var(--ink);margin-bottom:6px">Fechou o treino?</div>
        <div class="chips">${radio('fin', '1', fin, 'Sim, fechei')}${radio('fin', '0', !fin, 'Não fechei')}</div>` : '') + valueFields(w.score_type, existing?.value)}
      ${w.score2_type && w.score_type !== 'feito' ? `<div class="score2"><div class="small" style="font-weight:600;color:var(--ink);margin-bottom:6px">2º resultado: ${esc(score2Name(w))} <span class="muted" style="font-weight:400">(opcional)</span></div>${valueFields(w.score2_type, existing?.value2 ?? null, 's2')}</div>`
        : w.score_type !== 'feito' ? (() => { const t2 = existing?.value2_type || 'tempo'; return `<details class="score2"${existing?.value2 != null ? ' open' : ''}><summary class="small" style="font-weight:600;color:var(--ink);padding-bottom:8px">➕ Tem um 2º resultado? <span class="muted" style="font-weight:400">(ex.: o tempo que fechou)</span></summary>
          <label class="f">O que é o 2º resultado<select name="s2type" data-change="s2type">${Object.entries(SCORE2_TYPES).map(([k, l]) => `<option value="${k}"${k === t2 ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
          <div id="s2box">${valueFields(t2, existing?.value2 ?? null, 's2')}</div></details>`; })() : ''}
      ${team > 1 ? `<datalist id="mem-names">${others.map(m => `<option value="${esc(m.name)}">`).join('')}</datalist>
        ${Array.from({ length: teamSlots(team) }, (_, i) => `<label class="f">👥 ${team === 2 ? 'Nome da dupla' : `${team >= 7 ? 'Integrante' : 'Parceiro(a)'} ${i + 1}${team >= 7 ? ' (opcional)' : ''}`}<input name="partner" list="mem-names" autocomplete="off" value="${esc(partners[i] || '')}" placeholder="Comece a digitar o nome"></label>`).join('')}` : ''}
      <label class="f">Observação (opcional)<input name="notes" value="${esc(existing?.notes || '')}" placeholder="Ex.: pull-up com elástico"></label>
      <div class="small" style="font-weight:600;color:var(--ink);margin-bottom:6px">Esforço de 1 a 10 (opcional)</div>
      <div class="chips rpe">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => radio('rpe', n, existing?.rpe === n, n)).join('')}</div>
      <div class="small" style="font-weight:600;color:var(--ink);margin-bottom:6px">Como se sentiu? (opcional)</div>
      <div class="chips">${(existing?.feel && !FEEL_PICK.includes(existing.feel) ? [existing.feel, ...FEEL_PICK] : FEEL_PICK).map(n => radio('feel', n, existing?.feel === n, FEEL[n].join(' '))).join('')}</div>
      <button class="btn wide">${w.score_type === 'feito' ? '✅ Fiz o treino' : 'Salvar score'}</button>
      ${existing ? `<button type="button" class="btn danger wide" style="margin-top:10px" data-act="del-wod-result">${w.score_type === 'feito' ? 'Desmarcar' : 'Apagar score'}</button>` : ''}
    </form>`, { wod: w, member: mid, existing });
}

/* ---- Competições: painel de conquistas (aluno vê o seu, coach vê de todos) ---- */
const medal = p => p === 1 ? '🥇' : p === 2 ? '🥈' : p === 3 ? '🥉' : p ? '🏅' : '🎽';
const placeTxt = c => c.place ? `${c.place}º lugar${c.total ? ` de ${c.total}` : ''}` : 'Participou';
const compsOf = mid => S.competitions.filter(c => c.member_id === mid && c.date <= todayStr()).sort((a, b) => b.date.localeCompare(a.date));
const nextOf = mid => S.competitions.filter(c => c.member_id === mid && c.date > todayStr()).sort((a, b) => a.date.localeCompare(b.date));
const daysTo = d => Math.round((new Date(d + 'T12:00') - new Date(todayStr() + 'T12:00')) / 864e5);
const compCard = (c, showName) => `<button class="card comp" data-act="comp-edit" data-id="${esc(c.id)}"><span class="medal">${medal(c.place)}</span>
  <div class="card-main"><div class="card-t">${showName ? esc(memById(c.member_id)?.name || '—') : esc(c.name)}</div>
  <div class="card-s">${showName ? esc(c.name) + ' · ' : ''}${fmtShort(c.date)}${c.category ? ' · ' + esc(c.category) : ''}${fmtOf(c) && !(c.category || '').toLowerCase().includes(fmtOf(c).toLowerCase()) ? ' · ' + esc(fmtOf(c)) : ''}${c.rating ? ' · ' + COMP_RATING[c.rating].split(' ')[0] : ''}</div>
  <div class="card-s"><b style="color:var(--ink)">${placeTxt(c)}</b></div>
  ${c.notes ? `<div class="card-s comp-note">“${esc(c.notes)}”</div>` : ''}</div></button>`;
function compStats(cs) {
  const pod = cs.filter(c => c.place && c.place <= 3).length, best = cs.filter(c => c.place).reduce((m, c) => !m || c.place < m ? c.place : m, 0), y = todayStr().slice(0, 4);
  return `<div class="stats"><div class="stat"><div class="num">${cs.length}</div><div class="small">${cs.length === 1 ? 'Competição' : 'Competições'}</div></div>
    <div class="stat"><div class="num" style="color:var(--gold)">${pod}</div><div class="small">${pod === 1 ? 'Pódio' : 'Pódios'} (top 3)</div></div>
    <div class="stat"><div class="num">${best ? medal(best) + ' ' + best + 'º' : '—'}</div><div class="small">Melhor colocação</div></div>
    <div class="stat"><div class="num">${cs.filter(c => c.date.startsWith(y)).length}</div><div class="small">Em ${y}</div></div></div>`;
}
/** Para todos: resumo do box sem nomes (competições, atletas, pódios e colocações só até o 10º lugar). */
function boxStats() {
  if (!S.me?.is_admin) return S.boxStats || null;
  const cs = S.competitions.filter(c => memById(c.member_id) && c.date <= todayStr()), pl = {};
  cs.filter(c => c.place >= 1 && c.place <= 10).forEach(c => { pl[c.place] = (pl[c.place] || 0) + 1; });
  return { competitions: new Set(cs.map(c => compKey(c.name) + '|' + c.date)).size, athletes: new Set(cs.map(c => c.member_id)).size, podiums: cs.filter(c => c.place >= 1 && c.place <= 3).length, places: pl };
}
function boxCompBanner() {
  const b = boxStats(); if (!b || !b.competitions) return '';
  const pl = Object.entries(b.places || {}).map(([k, n]) => [Number(k), Number(n)]).filter(([k, n]) => k >= 1 && k <= 10 && n).sort((x, y) => x[0] - y[0]);
  return `<div class="group">🏟️ O ${esc(GYM)} nas competições</div>
    <div class="stats stats3"><div class="stat"><div class="num">${b.competitions}</div><div class="small">${b.competitions === 1 ? 'Competição' : 'Competições'}</div></div>
    <div class="stat"><div class="num">${b.athletes}</div><div class="small">${b.athletes === 1 ? 'Atleta participou' : 'Atletas participaram'}</div></div>
    <div class="stat"><div class="num" style="color:var(--gold)">${b.podiums}</div><div class="small">${b.podiums === 1 ? 'Pódio' : 'Pódios'} (1º ao 3º)</div></div></div>
    ${pl.length ? `<div class="places">${pl.map(([k, n]) => `<div class="place"><span>${k <= 3 ? medal(k) : k + 'º'}</span><b>${n}×</b><small>${k}º lugar</small></div>`).join('')}</div>` : ''}
`;
}
/** Topo motivacional: o próximo campeonato (contagem, meta e foco) ou o convite para marcar o próximo. */
function compHero(mid, who) {
  const cs = compsOf(mid), nx = nextOf(mid), asc = [...cs].reverse(), placed = asc.filter(c => c.place);
  const best = placed.reduce((m, c) => !m || c.place < m ? c.place : m, 0), aheads = asc.map(aheadPct).filter(v => v != null);
  const lastA = aheads[aheads.length - 1], prevA = aheads[aheads.length - 2];
  const goal = best === 1 ? 'Defender o título 🥇' : best && best <= 3 ? 'Buscar o 🥇 que falta' : best && best <= 10 ? 'Chegar ao pódio 🏆' : lastA != null ? `Ficar à frente de ${Math.min(95, Math.max(lastA, ...aheads) + 10)}% dos atletas` : cs.length ? 'Superar a última colocação' : 'Viver a experiência e dar o seu melhor';
  const hard = {}; cs.forEach(c => (c.hard_moves || []).forEach(x => { hard[x] = (hard[x] || 0) + 1; }));
  const focus = Object.entries(hard).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([m]) => m);
  const vibe = lastA != null && prevA != null ? (lastA > prevA ? '📈 Você está em evolução. Continue assim!' : lastA < prevA ? '💥 A última não foi a melhor, e é isso que faz voltar mais forte. Bora virar o jogo!' : '🔁 Consistência gera resultado. Agora é subir mais um degrau!')
    : best && best <= 3 ? '🏆 Quem já subiu no pódio sabe o caminho. Bora de novo!' : cs.length ? '💪 Cada competição te deixa mais preparado. Qual é a próxima?' : '🚀 A primeira competição é inesquecível. Bora marcar a sua?';
  const pend = cs.filter(c => !c.place && !c.rating && daysTo(c.date) >= -45);
  let h = pend.map(c => `<button class="card comp-pend" data-act="comp-edit" data-id="${esc(c.id)}"><span class="medal">🏁</span><div class="card-main"><div class="card-t">Como foi no ${esc(c.name)}?</div><div class="card-s">Toque para lançar ${who ? 'a' : 'sua'} colocação e o que achou</div></div><span class="chev">›</span></button>`).join('');
  if (nx.length) {
    const n = nx[0], d = daysTo(n.date), wk = Math.floor(d / 7);
    h += `<div class="hero-next"><div class="hero-k">🔥 Próximo desafio</div><div class="hero-t">${esc(n.name)}</div>
      <div class="hero-count"><b>${d}</b><span>${d === 1 ? 'dia' : 'dias'}${wk >= 2 ? ` · ${wk} semanas de treino` : ''}<br>${fmtDate(n.date)}${n.category || fmtOf(n) ? ' · ' + esc([n.category, fmtOf(n)].filter(Boolean).join(' · ')) : ''}</span></div>
      <div class="hero-row">🎯 <b>Meta:</b> ${esc(goal)}</div>
      ${focus.length ? `<div class="hero-row">🏋️ <b>Foco até lá:</b> ${focus.map(esc).join(', ')}${who ? '' : ' (onde você sentiu dificuldade antes)'}</div>` : `<div class="hero-row">🏋️ <b>Foco até lá:</b> treino em dia, sono e alimentação. ${who ? '' : 'Depois de competir, marque onde sentiu dificuldade para o app montar seu foco.'}</div>`}
      <div class="hero-row small">${vibe}</div>
      <button class="btn sm ghost" data-act="comp-edit" data-id="${esc(n.id)}">Editar</button>
      ${nx.length > 1 ? `<div class="small" style="margin-top:8px">Depois: ${nx.slice(1, 4).map(c => `${esc(c.name)} (${fmtShort(c.date)})`).join(' · ')}</div>` : ''}</div>`;
  } else if (!who) {
    h += `<div class="hero-next"><div class="hero-k">🚀 Qual é o próximo campeonato?</div><div class="hero-row">${vibe}</div>
      ${cs.length ? `<div class="hero-row">🎯 <b>Próxima meta:</b> ${esc(goal)}</div>` : ''}
      <button class="btn wide" data-act="comp-next">🎯 Marcar meu próximo campeonato</button></div>`;
  }
  return h;
}
function compMeView(mid) {
  const cs = compsOf(mid), hero = compHero(mid), box = boxCompBanner();
  if (!cs.length) return hero + `<div class="empty">🏆 <b>Seu painel de conquistas</b><br>Já competiu? Toque em “+ Competição” e registre: nome, data, colocação e o que achou. Cada competição vira uma medalha aqui.</div>` + box;
  const shelf = cs.filter(c => c.place && c.place <= 3);
  return hero + compAnalysis(cs) + '<div class="group">🏆 Minhas conquistas</div>' + compStats(cs) + (shelf.length ? `<div class="shelf">${shelf.map(c => `<div class="shelf-item"><span>${medal(c.place)}</span><small>${esc(c.name)}</small></div>`).join('')}</div>` : '')
    + `<div class="group">📋 Todas as minhas competições</div><div class="list">${cs.map(c => compCard(c, false)).join('')}</div>` + box;
}
function compBoxView() {
  const fut = S.competitions.filter(c => memById(c.member_id) && c.date > todayStr()).sort((a, b) => a.date.localeCompare(b.date));
  const nx = {}; fut.forEach(c => { const k = compKey(c.name) + '|' + c.date; (nx[k] ||= { name: c.name, date: c.date, xs: [] }).xs.push(c); });
  const nextH = fut.length ? `<div class="group">🔜 Próximos campeonatos do box</div><div class="list">${Object.values(nx).map(e => `<div class="card"><span class="medal">🔥</span><div class="card-main"><div class="card-t">${esc(e.name)}</div><div class="card-s">${fmtShort(e.date)} · faltam ${daysTo(e.date)} dias</div><div class="card-s">${e.xs.map(c => esc(shortName(memById(c.member_id)?.name || ''))).join(', ')}</div></div></div>`).join('')}</div>` : '';
  const cs = S.competitions.filter(c => memById(c.member_id) && c.date <= todayStr()).sort((a, b) => b.date.localeCompare(a.date));
  if (!cs.length) return nextH + `<div class="empty">Nenhuma competição registrada ainda. Os alunos registram as deles aqui em Evolução › Competições, ou você toca em “+ Competição” para lançar por eles.</div>`;
  const athletes = new Set(cs.map(c => c.member_id)), pod = cs.filter(c => c.place && c.place <= 3).length, gold = cs.filter(c => c.place === 1).length;
  const ev = {}; cs.forEach(c => { const k = compKey(c.name) + '|' + c.date; (ev[k] ||= { name: c.name, date: c.date, xs: [] }).xs.push(c); });
  const evs = Object.values(ev).sort((a, b) => b.date.localeCompare(a.date));
  const rank = {}; cs.forEach(c => { const r = rank[c.member_id] ||= { m: memById(c.member_id), n: 0, pod: 0 }; r.n++; if (c.place && c.place <= 3) r.pod++; });
  const top = Object.values(rank).sort((a, b) => b.pod - a.pod || b.n - a.n).slice(0, 10);
  return nextH + `<p class="sub">Competições de todos os alunos. Toque em um atleta para ver a análise dele. 🔒 Só os coaches veem esta visão. Cada aluno vê só as próprias competições e o total de competições do box (sem nomes nem pódios).</p>
    <div class="stats"><div class="stat"><div class="num">${athletes.size}</div><div class="small">${athletes.size === 1 ? 'Atleta competiu' : 'Atletas competiram'}</div></div>
    <div class="stat"><div class="num">${evs.length}</div><div class="small">${evs.length === 1 ? 'Competição' : 'Competições'}</div></div>
    <div class="stat"><div class="num" style="color:var(--gold)">${pod}</div><div class="small">${pod === 1 ? 'Pódio' : 'Pódios'} (top 3)</div></div>
    <div class="stat"><div class="num">${gold}</div><div class="small">🥇 ${gold === 1 ? 'Título' : 'Títulos'}</div></div></div>
    <div class="group">🏆 Atletas do box</div><div class="list">${top.map((r, i) => `<button class="card" data-act="comp-ana" data-id="${esc(r.m.id)}"><span class="idx">${i + 1}</span><div class="card-main"><div class="card-t">${esc(r.m.name)}</div><div class="card-s">${r.n === 1 ? '1 competição' : r.n + ' competições'}${r.pod ? ` · ${r.pod === 1 ? '1 pódio' : r.pod + ' pódios'}` : ''}</div></div><div class="card-v medals">${cs.filter(c => c.member_id === r.m.id && c.place).sort((a, b) => a.place - b.place).map(c => medal(c.place)).slice(0, 5).join('')}</div></button>`).join('')}</div>
    ${evs.map(e => `<div class="group">${esc(e.name)} · ${fmtShort(e.date)} · ${e.xs.length === 1 ? '1 atleta' : e.xs.length + ' atletas'}</div><div class="list">${e.xs.sort((a, b) => (a.place || 999) - (b.place || 999)).map(c => compCard(c, true)).join('')}</div>`).join('')}`;
}
/* ---- nomes de competição: sugestões e "você quis dizer" (só o nome; data diferente = outra competição) ---- */
const compKey = x => normTxt(x).replace(/ /g, '');
function compNameList() {
  const g = {}, add = (name, d) => { const k = compKey(name); if (!k) return; const x = g[k] ||= { name, uses: 0, d: '' }; x.uses++; if (d > x.d) x.d = d; };
  if (S.me?.is_admin) S.competitions.forEach(c => add(c.name, c.date));
  else { (S.compNames || []).forEach((c, i) => { add(c.name, String(9999 - i)); g[compKey(c.name)].uses = c.uses || 1; }); S.competitions.forEach(c => { if (!g[compKey(c.name)]) add(c.name, c.date); }); }
  return Object.values(g).sort((a, b) => b.d.localeCompare(a.d)).map(x => x.name);
}
function lev(a, b) {
  if (Math.abs(a.length - b.length) > 3) return 9;
  let p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; }
  return p[b.length];
}
/** Nome já cadastrado igual ou parecido com o digitado: { name, same } (same = mesmo nome escrito diferente). */
function compSimilar(typed) {
  const k = compKey(typed); if (k.length < 3) return null;
  let best = null, bd = 99;
  for (const n of compNameList()) {
    const nk = compKey(n);
    if (nk === k) return { name: n, same: true };
    const d = lev(k, nk), lim = k.length >= 10 ? 3 : k.length >= 5 ? 2 : 1;
    const score = d <= lim ? d : (k.length >= 5 && (nk.startsWith(k) || nk.includes(k) || k.includes(nk)) ? 4 : 99);
    if (score < bd) { bd = score; best = n; }
  }
  return best ? { name: best, same: false } : null;
}
/** Lista (setinha) com as competições do box + "Outra" para escrever. */
function compNameSelect(cur) {
  const all = compNameList(), k = compKey(cur), hit = k ? all.find(n => compKey(n) === k) : '';
  return `<select name="comp_pick" data-change="comppick"><option value="">Escolha… (${all.length})</option>${all.map(n => `<option${n === hit ? ' selected' : ''}>${esc(n)}</option>`).join('')}<option value="__outra"${k && !hit ? ' selected' : ''}>✏️ Outra (escrever o nome)</option></select>`;
}
function compPick(v) {
  const f = document.querySelector('form[data-form=comp]'); if (!f) return;
  const sel = f.querySelector('[name=comp_pick]'), inp = f.querySelector('[name=name]'), box = $('#comp-name-other');
  if (sel && v !== undefined) { const o = [...sel.options].find(x => x.value === v); sel.value = o ? v : '__outra'; }
  const cur = sel ? sel.value : '__outra';
  if (cur === '__outra') { if (box?.hidden) { box.hidden = false; if (v === undefined) { inp.value = ''; inp.focus(); } } }
  else { if (box) box.hidden = true; inp.value = cur; }
  compNameUpdate();
}
function compHint(typed) {
  const s = compSimilar(typed);
  if (!s || typed.trim() === s.name) return '';
  return `<div class="comp-hint">🤔 Você quis dizer <b>${esc(s.name)}</b>?${s.same ? '' : ' Se for a mesma competição, use o nome que já existe para não contar duas vezes.'}
    <button type="button" class="btn sm" data-act="comp-pick" data-name="${esc(s.name)}">Usar “${esc(s.name)}”</button></div>`;
}
function compNameUpdate() {
  const inp = document.querySelector('form[data-form=comp] [name=name]'); if (!inp) return;
  const hi = $('#comp-hint'), box = $('#comp-name-other');
  if (hi) hi.innerHTML = box && box.hidden ? '' : compHint(inp.value);
}
const COMP_CATS = ['RX', 'Scaled', 'Intermediário', 'Iniciante', 'Master', 'Teen', 'Elite'];
const COMP_FORMATS = ['Individual', 'Dupla', 'Dupla mista', 'Trio', 'Time'];
const COMP_RATING = { 5: '🤩 Amei', 4: '😀 Gostei muito', 3: '🙂 Foi ok', 2: '😕 Não curti muito', 1: '😣 Não gostei' };
const COMP_MOVES = ['Muscle-up', 'Bar muscle-up', 'Pull-up', 'Chest to bar', 'Toes to bar', 'Rope climb', 'Handstand push-up', 'Handstand walk', 'Double under',
  'Wall ball', 'Thruster', 'Snatch', 'Clean', 'Clean and jerk', 'Deadlift', 'Front squat', 'Overhead squat', 'Burpee', 'Box jump', 'Pistol',
  'Dumbbell', 'Kettlebell', 'Corrida', 'Remo', 'Fôlego (cardio)', 'Força / carga pesada', 'Ginástica', 'Estratégia / ritmo', 'Cabeça / nervosismo'];
/** Formato: o que a pessoa escolheu ou, nos registros antigos, o que dá para ler da categoria. */
const fmtOf = c => c.format || (/mista/i.test(c.category || '') ? 'Dupla mista' : /dupla/i.test(c.category || '') ? 'Dupla' : /trio/i.test(c.category || '') ? 'Trio' : /\b(time|equipe|team)\b/i.test(c.category || '') ? 'Time' : /individual/i.test(c.category || '') ? 'Individual' : '');
/** "À frente de X% dos atletas" (precisa do total); null se não dá para calcular. */
const aheadPct = c => c.place && c.total && c.total > 1 ? Math.round((c.total - c.place) / (c.total - 1) * 100) : c.place && c.total === 1 ? 100 : null;
const avg = xs => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
const fmt1 = n => (Math.round(n * 10) / 10).toLocaleString('pt-BR');
function movesPicker(name, title, cur) {
  cur = cur || []; const extra = cur.filter(m => !COMP_MOVES.includes(m));
  return `<details class="f moves"><summary><span>${title}</span><small data-sum>${cur.length ? esc(cur.join(', ')) : 'Toque para escolher'}</small></summary>
    <div class="chips">${COMP_MOVES.map(m => `<label class="chip${cur.includes(m) ? ' on' : ''}"><input type="checkbox" name="${name}" value="${esc(m)}"${cur.includes(m) ? ' checked' : ''} hidden data-change="chk">${esc(m)}</label>`).join('')}</div>
    <input name="${name}_other" value="${esc(extra.join(', '))}" placeholder="Outro? Escreva aqui (separe por vírgula)" data-input="movesum"></details>`;
}
const movesOf = (fd, name) => [...new Set(fd.getAll(name).map(String).concat(String(fd.get(name + '_other') || '').split(',').map(x => x.trim()).filter(Boolean)))];
function compChart(pts) {
  const W = 320, H = 130, L = 30, R = 18, T = 12, B = 22, n = pts.length;
  const x = i => n === 1 ? (L + W - R) / 2 : L + i * (W - L - R) / (n - 1), y = v => T + (100 - v) / 100 * (H - T - B);
  const grid = [0, 50, 100].map(v => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L - 4}" y="${y(v) + 4}" text-anchor="end" font-size="10" fill="var(--muted)">${v}%</text>`).join('');
  const lbl = pts.map((p, i) => (n <= 6 || i === 0 || i === n - 1 || i % Math.ceil(n / 5) === 0) ? `<text x="${x(i)}" y="${H - 6}" text-anchor="middle" font-size="10" fill="var(--muted)">${p.date.slice(5, 7)}/${p.date.slice(2, 4)}</text>` : '').join('');
  return `<svg class="comp-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Evolução nas competições">${grid}
    <polyline fill="none" stroke="var(--blue)" stroke-width="2.5" stroke-linejoin="round" points="${pts.map((p, i) => `${x(i)},${y(p.v)}`).join(' ')}"/>
    ${pts.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.v)}" r="4.5" fill="${p.place <= 3 ? 'var(--gold)' : 'var(--ink)'}"/>`).join('')}${lbl}</svg>`;
}
/** Análise individual: só o atleta e os coaches (a tabela já é protegida assim no banco). */
function compAnalysis(cs, who) {
  if (!cs.length) return '';
  const asc = [...cs].sort((a, b) => a.date.localeCompare(b.date)), placed = asc.filter(c => c.place), pts = asc.filter(c => aheadPct(c) != null).map(c => ({ date: c.date, v: aheadPct(c), place: c.place }));
  const avgPlace = avg(placed.map(c => c.place)), avgAhead = avg(pts.map(p => p.v));
  let h = `<div class="group">📊 ${who ? 'Análise de ' + esc(who) : 'Minha análise'}</div><div class="ana">`;
  h += `<div class="stats stats3"><div class="stat"><div class="num">${avgPlace ? fmt1(avgPlace) + 'º' : '—'}</div><div class="small">Colocação média</div></div>
    <div class="stat"><div class="num">${avgAhead != null ? Math.round(avgAhead) + '%' : '—'}</div><div class="small">Média à frente dos atletas</div></div>
    <div class="stat"><div class="num">${cs.filter(c => c.place && c.place <= 10).length}</div><div class="small">Vezes no top 10</div></div></div>`;
  const tips = [];
  let trendTxt = '';
  if (pts.length >= 2) {
    h += `<div class="small" style="margin:6px 0 2px">Quanto mais alto, melhor: % dos atletas que ficaram para trás em cada competição.</div>${compChart(pts)}`;
    const half = Math.floor(pts.length / 2), a = avg(pts.slice(0, half).map(p => p.v)), b = avg(pts.slice(-half).map(p => p.v)), d = b - a;
    trendTxt = d >= 8 ? `📈 <b>Vem subindo!</b> Nas últimas competições ficou, em média, à frente de ${Math.round(b)}% dos atletas (antes eram ${Math.round(a)}%).`
      : d <= -8 ? `📉 <b>Os resultados caíram um pouco</b> nas últimas (de ${Math.round(a)}% para ${Math.round(b)}% à frente). Vale conversar com o coach sobre o foco dos treinos.`
      : `➡️ <b>Resultados estáveis:</b> em média à frente de ${Math.round(b)}% dos atletas.`;
  } else if (placed.length >= 2) {
    const l = placed[placed.length - 1].place, p = placed[placed.length - 2].place;
    trendTxt = l < p ? `📈 <b>Subiu</b> do ${p}º para o ${l}º lugar na última competição.` : l > p ? `📉 Da penúltima (${p}º) para a última (${l}º) caiu um pouco.` : `➡️ Mesma colocação nas duas últimas (${l}º).`;
    tips.push('💡 Coloque também “de quantos” atletas eram, para o gráfico de evolução aparecer.');
  } else tips.push('💡 Registre mais competições (com colocação e “de quantos”) para ver o gráfico e se você vem subindo.');
  if (trendTxt) tips.unshift(trendTxt);
  const best = placed.reduce((m, c) => !m || c.place < m.place || (c.place === m.place && (aheadPct(c) || 0) > (aheadPct(m) || 0)) ? c : m, null);
  if (best) tips.push(`${medal(best.place)} <b>Melhor resultado:</b> ${best.place}º lugar${best.total ? ` de ${best.total}` : ''} no ${esc(best.name)} (${fmtShort(best.date)}).`);
  const byF = {}; cs.forEach(c => { const f = fmtOf(c); if (f) (byF[f] ||= []).push(c); });
  const fs = Object.entries(byF).map(([f, xs]) => ({ f, n: xs.length, ahead: avg(xs.map(aheadPct).filter(v => v != null)), place: avg(xs.map(c => c.place).filter(Boolean)), rate: avg(xs.map(c => c.rating).filter(Boolean)) }));
  if (fs.length >= 2) {
    const sc = x => x.ahead != null ? x.ahead : x.place ? 100 - x.place : null, rk = fs.filter(x => sc(x) != null).sort((a, b) => sc(b) - sc(a));
    if (rk.length >= 2) tips.push(`👥 <b>Melhores resultados em ${rk[0].f.toLowerCase()}</b>: ${rk.map(x => `${x.f} ${x.ahead != null ? `à frente de ${Math.round(x.ahead)}%` : `${fmt1(x.place)}º em média`} (${x.n}×)`).join(' · ')}.`);
    const rr = fs.filter(x => x.rate).sort((a, b) => b.rate - a.rate);
    if (rr.length >= 2 && rr[0].rate > rr[1].rate) tips.push(`❤️ <b>Curte mais competir em ${rr[0].f.toLowerCase()}</b> (${fmt1(rr[0].rate)} de 5) do que ${rr.slice(1).map(x => `em ${x.f.toLowerCase()} (${fmt1(x.rate)})`).join(' e ')}.`);
  } else if (fs.length === 1 && cs.length >= 2) tips.push(`👥 Todas as competições registradas foram em ${fs[0].f.toLowerCase()}. Que tal experimentar outro formato?`);
  const cnt = key => { const m = {}; cs.forEach(c => (c[key] || []).forEach(x => { m[x] = (m[x] || 0) + 1; })); return Object.entries(m).sort((a, b) => b[1] - a[1]); };
  const hard = cnt('hard_moves'), good = cnt('good_moves');
  if (hard.length) tips.push(`🎯 <b>Para treinar:</b> ${hard.slice(0, 6).map(([m, n]) => esc(m) + (n > 1 ? ` <span class="pill">${n}×</span>` : '')).join(', ')}.${hard[0][1] > 1 ? ` <b>${esc(hard[0][0])}</b> apareceu em ${hard[0][1]} competições: é o foco número 1.` : ''}`);
  else tips.push('🎯 Ao editar uma competição, marque <b>onde sentiu dificuldade</b>: aqui aparece a lista do que treinar.');
  if (good.length) tips.push(`💪 <b>Pontos fortes:</b> ${good.slice(0, 6).map(([m, n]) => esc(m) + (n > 1 ? ` <span class="pill">${n}×</span>` : '')).join(', ')}.`);
  const last = asc[asc.length - 1], days = Math.round((new Date(todayStr()) - new Date(last.date)) / 864e5);
  if (days > 120) tips.push(`🗓️ A última competição foi há ${Math.round(days / 30)} meses (${esc(last.name)}). Bora marcar a próxima?`);
  return h + `<ul class="tips">${tips.map(t => `<li>${t}</li>`).join('')}</ul></div>`;
}
function movesSum(d) {
  if (!d) return; const xs = [...d.querySelectorAll('input[type=checkbox]:checked')].map(i => i.value).concat(String(d.querySelector('input[data-input]')?.value || '').split(',').map(x => x.trim()).filter(Boolean));
  d.querySelector('[data-sum]').textContent = xs.length ? xs.join(', ') : 'Toque para escolher';
}
function sheetCompAna(mid) {
  const m = memById(mid), cs = compsOf(mid);
  openSheet(`${sheetHead('🏆 ' + esc(m?.name || ''), cs.length === 1 ? '1 competição' : cs.length + ' competições')}<button class="btn sm ghost" style="margin-bottom:12px" data-act="ficha" data-id="${esc(mid)}">👤 Ver ficha</button>${compHero(mid, firstName(m?.name || ''))}${compAnalysis(cs, firstName(m?.name || ''))}<div class="group">Competições</div><div class="list">${cs.map(c => compCard(c, false)).join('')}</div>`, { member: mid });
}
const compCatSelect = cur => { const other = cur && !COMP_CATS.includes(cur);
  return `<select name="category" data-change="compcat"><option value="">Escolha…</option>${COMP_CATS.map(k => `<option${k === cur ? ' selected' : ''}>${k}</option>`).join('')}<option value="__outra"${other ? ' selected' : ''}>✏️ Outra…</option></select>`; };
function athOptions(q, sel) {
  const k = normTxt(q), me = S.me;
  const xs = S.members.filter(m => m.active && m.id !== me.id && (!k || normTxt(m.name).includes(k)));
  const mine = !k || normTxt(me.name).includes(k) || 'eu'.startsWith(k);
  const opts = (mine ? [[me.id, `👤 Eu (${shortName(me.name)})`]] : []).concat(xs.map(m => [m.id, m.name]));
  const pick = sel || (k && opts.length === 1 ? opts[0][0] : '');
  return `<option value="">${opts.length ? `Escolha… (${opts.length})` : 'Ninguém com esse nome'}</option>` + opts.map(([id, n]) => `<option value="${esc(id)}"${id === pick ? ' selected' : ''}>${esc(n)}</option>`).join('');
}
function sheetComp(c, next) {
  const admin = coach(), mid = c?.member_id || (admin ? '' : S.me.id), fut = next || (c && c.date > todayStr());
  openSheet(`${sheetHead(c ? (fut ? '🔥 Próximo campeonato' : 'Editar competição') : next ? '🎯 Próximo campeonato' : 'Nova competição', c && admin ? esc(memById(c.member_id)?.name || '') : '')}
    <form data-form="comp" novalidate>
      ${admin && !c ? `<label class="f">Atleta<input class="ath-find" placeholder="🔎 Digite para buscar o atleta" autocomplete="off" data-input="athfind"><select name="member_id" required>${athOptions('')}</select></label>` : ''}
      ${(() => { const has = compNameList().length, inList = c && compNameList().some(n => compKey(n) === compKey(c.name));
        return `<label class="f">Nome da competição${has ? compNameSelect(c?.name || '') : ''}</label>
      <label class="f" id="comp-name-other"${has && (!c || inList) ? ' hidden' : ''}>${has ? 'Escreva o nome' : ''}<input name="name" value="${esc(c?.name || '')}" placeholder="Ex.: Kvra Games" autocomplete="off" data-input="compname"></label>`; })()}
      <div id="comp-hint"></div>
      <div class="two"><label class="f">Data<input type="date" name="date" value="${esc(c?.date || (next ? '' : todayStr()))}" data-change="compdate" required></label>
      <label class="f">Categoria (opcional)${compCatSelect(c?.category || '')}</label></div>
      <label class="f" id="comp-cat-other"${!c?.category || COMP_CATS.includes(c.category) ? ' hidden' : ''}>Escreva a categoria<input name="category_other" value="${esc(c?.category && !COMP_CATS.includes(c.category) ? c.category : '')}" placeholder="Ex.: Master 35+ Scaled"></label>
      <div class="two"><label class="f">Formato<select name="format"><option value="">Escolha…</option>${COMP_FORMATS.map(k => `<option${k === (c ? fmtOf(c) : '') ? ' selected' : ''}>${k}</option>`).join('')}</select></label>
      <label class="f comp-res"${fut ? ' hidden' : ''}>Quanto curtiu?<select name="rating"><option value="">Escolha…</option>${[5, 4, 3, 2, 1].map(k => `<option value="${k}"${c?.rating === k ? ' selected' : ''}>${COMP_RATING[k]}</option>`).join('')}</select></label></div>
      <p class="small comp-fut"${fut ? '' : ' hidden'}>📅 Data no futuro: fica como seu <b>próximo campeonato</b>, com contagem regressiva. Depois do dia, volte aqui para lançar a colocação.</p>
      <div class="comp-res"${fut ? ' hidden' : ''}><div class="two"><label class="f">Colocação<input name="place" inputmode="numeric" value="${esc(c?.place ?? '')}" placeholder="Ex.: 3"></label>
      <label class="f">De quantos? (opcional)<input name="total" inputmode="numeric" value="${esc(c?.total ?? '')}" placeholder="Ex.: 40"></label></div>
      ${movesPicker('hard_moves', '🎯 Onde sentiu dificuldade? (para treinar)', c?.hard_moves)}
      ${movesPicker('good_moves', '💪 Onde foi bem?', c?.good_moves)}
      <label class="f">O que você achou da competição?<textarea name="notes" placeholder="Como foi, o que aprendeu, o que quer melhorar…">${esc(c?.notes || '')}</textarea></label></div>
      <button class="btn wide" id="comp-save">${c ? 'Salvar' : fut ? '🔥 Marcar próximo campeonato' : 'Registrar competição'}</button>
      ${c ? '<button type="button" class="btn danger wide" style="margin-top:10px" data-act="del-comp">Apagar competição</button>' : ''}
    </form>`, { comp: c, member: mid });
}

/* ---- "Não fiz este treino" ---- */
const SKIP_REASONS = { descanso: ['😴', 'Semana de descanso'], competicao: ['🏆', 'Competição'], lesao: ['🤕', 'Lesão ou dor'], viagem: ['✈️', 'Viagem'], outro: ['📝', 'Outro motivo'] };
const skipOf = (wodId, memberId) => S.wod_skips.find(x => x.wod_id === wodId && x.member_id === memberId);
const skipTxt = k => (SKIP_REASONS[k] || SKIP_REASONS.outro).join(' ');
function sheetSkip(w, mid) {
  const ex = skipOf(w.id, mid), cur = ex?.reason || '';
  openSheet(`${sheetHead('Não fiz este treino', `${esc(w.title)} · ${fmtDate(w.date)}`)}
    ${coach() && mid !== S.me.id ? `<p><b>${esc(memById(mid)?.name || '')}</b></p>` : ''}
    <form data-form="skip" novalidate>
      <div class="flabel">Por quê?</div>
      <div class="chips">${Object.entries(SKIP_REASONS).map(([k, [ic, l]]) => `<label class="chip${cur === k ? ' on' : ''}"><input type="radio" name="reason" value="${k}"${cur === k ? ' checked' : ''} hidden data-change="radio">${ic} ${l}</label>`).join('')}</div>
      <label class="f">Quer explicar? (opcional)<input name="note" value="${esc(ex?.note || '')}" placeholder="Ex.: vou competir no sábado"></label>
      <p class="small" style="margin-top:-4px">Fica registrado para você e para o coach. Não conta como treino nem entra no ranking.</p>
      <button class="btn wide">Salvar</button>
      ${ex ? '<button type="button" class="btn danger wide" style="margin-top:10px" data-act="del-skip">Desfazer (vou lançar o score)</button>' : ''}
    </form>`, { wod: w, member: mid, skip: ex });
}

function inviteText(m) {
  const url = location.origin + location.pathname;
  return `Oi, ${firstName(m.name)}! Seu acesso ao ${GYM} PRs:\n${url}\n\n1. Toque em "Primeiro acesso"\n2. E-mail: ${m.email}\n3. Crie sua senha\n4. Código: ${m.invite_code}`;
}
/** Coach: todos os scores do aluno, com editar e excluir. */
function gapsOf(mid) {
  const mine = S.wod_results.filter(r => r.member_id === mid).map(r => ({ r, w: wodById(r.wod_id) })).filter(x => x.w), ob = obsTemas(mine), nm = esc(fName(memById(mid)?.name));
  if (!ob.temas.length && !ob.dor.length) return `<div class="empty">${ob.total ? `As observações de ${nm} ainda não apontam algo para melhorar.` : `${nm} ainda não escreveu observações nos scores. Quando escrever (ex.: "senti as pernas fracas"), as dicas aparecem aqui.`}</div>`;
  return `<p class="small muted" style="margin:0 0 8px">O que ${nm} vê em <b>Meu progresso</b>, a partir das observações que escreve nos scores. Use para montar um plano para ele(a).</p>
    ${ob.dor.length ? `<div class="kcard wa-sug" style="margin-bottom:10px"><p>🩹 <b>Citou dor em ${plural(ob.dor.length, 'treino')}</b> (última em ${fmtShort(ob.dor[0].w.date)}): “${esc(String(ob.dor[0].r.notes).slice(0, 120))}”</p></div>` : ''}
    <div class="list">${ob.temas.map((tm, i) => `<details class="kcard obs-tip"${i ? '' : ' open'}><summary><b>${tm.ic} ${esc(tm.name)}</b><span class="small muted"> · citado em ${plural(tm.hits.length, 'treino')}</span></summary>
      ${tm.hits.slice(0, 3).map(h => `<p class="small muted" style="margin:6px 0">${fmtShort(h.w.date)} · ${esc(h.w.title)}: “${esc(String(h.r.notes).slice(0, 120))}”</p>`).join('')}
      <div class="small" style="font-weight:700;margin:8px 0 4px">💡 Sugestões que o aluno vê</div><ul class="obs-ul">${tm.tips.map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>`).join('')}</div>`;
}
function sheetScoresOf(mid, tab) {
  const m = memById(mid), xs = S.wod_results.filter(r => r.member_id === mid).map(r => ({ r, w: wodById(r.wod_id) })).filter(x => x.w).sort((a, b) => b.w.date.localeCompare(a.w.date));
  const tb = (v, l) => `<button class="${(tab || '') === v ? 'on' : ''}" data-act="scores-of" data-id="${esc(mid)}" data-tab="${v}">${l}</button>`;
  openSheet(`${sheetHead('📝 Scores de ' + esc(fName(m?.name)), plural(xs.length, 'treino'))}
    <div class="seg" style="margin-bottom:12px">${tb('', '📝 Scores')}${tb('gaps', '💡 Pontos a melhorar')}</div>
    ${tab === 'gaps' ? gapsOf(mid) : xs.length ? `<div class="list">${xs.map(({ r, w }) => { const sc = wodScore(w, r); return `<div class="card"><div class="card-main"><div class="card-t">${esc(w.title)}</div><div class="card-s">${fmtShort(w.date)} · <b>${esc(sc.v)}</b> ${esc(sc.u)}${score2Txt(w, r) ? ' · ' + esc(score2Txt(w, r)) : ''}${w.score_type === 'feito' ? '' : ' · ' + (r.rx ? 'RX' : 'Scaled')}</div></div>
      <div class="card-v row" style="gap:6px"><button class="btn sm ghost" data-act="edit-wod-result" data-id="${esc(r.id)}">✏️ Editar</button><button class="btn sm ghost" style="color:#ff6b5e" data-act="del-wod-score" data-id="${esc(r.id)}" data-back="${esc(mid)}">🗑</button></div></div>`; }).join('')}</div>`
      : '<div class="empty">Este aluno ainda não lançou score.</div>'}`, {});
}
function sheetMember(m) {
  if (!m) {
    openSheet(`${sheetHead('Adicionar aluno')}
      <form data-form="member">
        <label class="f">Nome<input name="name" required autocomplete="off"></label>
        <label class="f">E-mail<input name="email" type="email" required autocomplete="off" autocapitalize="off"></label>
        <label class="f">WhatsApp (com DDD)<input name="phone" type="tel" inputmode="tel" placeholder="(11) 91234-5678" autocomplete="off"></label>
        <label class="f">Sexo (para o ranking)<select name="sex"><option value="">Não informar</option><option value="F">Feminino</option><option value="M">Masculino</option></select></label>
      <div class="flabel" style="margin-top:6px">Datas</div>
      <label class="f">Data de nascimento<input type="date" name="birth_date" value="${esc(({}).birth_date || '')}"></label>
      <label class="f">Entrou no ${esc(GYM)} em<input type="date" name="joined_at" max="${todayStr()}" value="${esc(({}).joined_at || todayStr())}"></label>
      <label class="f">Vencimento da mensalidade (pago até)<input type="date" name="paid_until" value="${esc(({}).paid_until || '')}"></label>
      <p class="small" style="margin-top:-6px">Depois dessa data, o aluno fica sem treino e sem check-in até você registrar o pagamento. Deixe em branco para quem não paga.</p>
        <button class="btn wide">Adicionar e gerar convite</button>
      </form>`, {});
    return;
  }
  const pending = !m.user_id, me = m.id === S.me.id, t = todayStr();
  const wa = waLink(m, `Oi, ${firstName(m.name)}! Tudo bem?`);
  const p = payInfo(m), f = freqStats(m.id), since = f.last ? dDiff(f.last, t) : null;
  const prs = S.pr_results.filter(r => r.member_id === m.id), prDates = prs.map(r => (evById(r.event_id)?.date) || r.date || '').filter(Boolean).sort();
  const cs = S.competitions.filter(c => c.member_id === m.id), pods = cs.filter(c => c.place && c.place <= 3).length, nxt = cs.filter(c => c.date > t).sort((a, b) => a.date.localeCompare(b.date))[0];
  const seen = seenDays(m), sAt = m.last_seen_at ? new Date(m.last_seen_at) : null, hhmm = sAt ? `${pad2(sAt.getHours())}:${pad2(sAt.getMinutes())}` : '';
  const seenTxt = pending ? 'Ainda não entrou' : seen === Infinity ? 'Sem registro' : seen === 0 ? `Hoje às ${hhmm}` : seen === 1 ? `Ontem às ${hhmm}` : `Há ${seen} dias · ${fmtShort(dstr(sAt)).slice(0, 5)} às ${hhmm}`;
  const uz = (S.app_usage || []).filter(u => u.member_id === m.id), uT = uz.filter(u => u.date === todayStr()).reduce((a, u) => a + Number(u.opens), 0) || (seen === 0 ? 1 : 0), u7 = uz.filter(u => u.date >= addDays(-6)).reduce((a, u) => a + Number(u.opens), 0) || uT;
  const feels = S.wod_results.filter(r => r.member_id === m.id && r.feel).map(r => ({ r, d: wodById(r.wod_id)?.date || '' })).sort((a, b) => b.d.localeCompare(a.d)).slice(0, 5);
  const tile = (act, icon, v, label, sub, extra = '') => `<button class="stat stat-btn hub" data-act="${act}" data-id="${esc(m.id)}"${extra}><div class="small">${icon} ${label}</div><div class="num">${v}</div><div class="small">${sub}</div><div class="small tap">ver ›</div></button>`;
  const pills = [m.active ? '' : pill('down', 'Inativo'), m.is_admin ? pill('blue', 'Admin') : '', pending ? pill('gold', 'Convite pendente') : pill('up', 'Usa o app'), m.checkin_blocked ? pill('down', '🔒 Check-in bloqueado') : '', !m.is_admin ? payPill(m) : ''].filter(Boolean).join(' ');
  openSheet(`${sheetHead(esc(m.name) + tm(m.id), `${esc(m.email)}<br>🏅 No ${esc(GYM)} há <b>${esc(tenureTxt(joinedOf(m)))}</b>${m.joined_at ? '' : ' (pela data do cadastro)'}${m.birth_date ? ` · 🎂 ${fmtShort(m.birth_date).slice(0, 5)}` : ''}`)}
    <div class="row hub-pills">${pills}</div>
    ${wa ? `<a class="btn wa wide" style="margin-bottom:14px" href="${esc(wa)}" target="_blank" rel="noopener">Conversar no WhatsApp</a>` : ''}
    <div class="stats hub-tiles">
      ${!m.is_admin ? tile('pay', '💰', p.st === 'late' ? `<span style="color:var(--accent-text)">${p.days}d</span>` : m.paid_until ? fmtShort(m.paid_until).slice(0, 5) : '—', 'Mensalidade', p.st === 'late' ? 'atrasada · toque para registrar' : m.paid_until ? `pago até ${fmtShort(m.paid_until)}` : 'sem vencimento') : ''}
      ${tile('freq-member', '📅', f.month, 'Treinos no mês', since == null ? 'ainda sem check-in' : since === 0 ? 'treinou hoje' : `último há ${plural(since, 'dia')}`)}
      ${tile('evo-of', '📈', prs.length, 'PRs lançados', prDates.length ? `último em ${fmtShort(prDates[prDates.length - 1])}` : 'nenhum ainda')}
      ${tile('comp-ana', '🏆', cs.filter(c => c.date <= t).length, 'Competições', nxt ? `próxima: ${esc(nxt.name)} (${fmtShort(nxt.date).slice(0, 5)})` : pods ? plural(pods, 'pódio') : (() => { const l = cs.filter(c => c.date <= t).sort((x, y) => y.date.localeCompare(x.date))[0]; return l ? `última: ${esc(l.name)}` : 'nenhuma ainda'; })())}
    </div>
    <div class="kcard hub-info">
      <div class="row"><span>📱 Último acesso</span><b>${seenTxt}</b></div>
      ${!pending ? `<div class="row"><span>🔔 Notificações</span><b>${S.pushMembers?.[m.id] ? '<span style="color:var(--up)">✅ Ligadas</span>' : '<span style="color:var(--accent-text)">🔕 Desligadas</span>'}</b></div>` : ''}
      ${!pending ? `<div class="row" data-act="uso-go" style="cursor:pointer"><span>🔁 Entrou no app</span><b>${uT}× hoje · ${u7}× em 7 dias ›</b></div>` : ''}
      <div class="row" data-act="ach-of" data-id="${esc(m.id)}"><span>🏅 Conquistas</span><b>${S.achievements.filter(a => a.member_id === m.id).length} ›</b></div>
      ${chActive().length ? (() => { const p = monthBoard().by.get(m.id); return `<div class="row" data-act="ch-board"><span>🎯 Desafios do mês</span><b>${p ? p.done : 0}/${monthBoard().n}${p?.t ? ' ' + p.t[1] + ' ' + p.t[2] : ''} ›</b></div>`; })() : ''}
      <div class="row" data-act="scores-of" data-id="${esc(m.id)}"><span>📝 Scores dos treinos</span><b>${S.wod_results.filter(r => r.member_id === m.id).length} ›</b></div>
      <div class="row" data-act="scores-of" data-id="${esc(m.id)}" data-tab="gaps"><span>💡 Pontos a melhorar</span><b>${obsTemas(S.wod_results.filter(r => r.member_id === m.id).map(r => ({ r, w: wodById(r.wod_id) })).filter(x => x.w)).temas.length} ›</b></div>
      <div class="row"><span>🏋️ Treinos no ano</span><b>${f.days.filter(d => d.startsWith(t.slice(0, 4))).length}</b></div>
      ${feels.length ? `<div class="row"><span>😊 Como tem se sentido</span><b>${feels.map(x => FEEL[x.r.feel][0]).join(' ')}</b></div>` : ''}
      ${m.phone ? `<div class="row"><span>📞 WhatsApp</span><b>${esc(m.phone)}</b></div>` : ''}
    </div>
    ${!m.is_admin ? payBox(m) : ''}
    ${!me ? `<div class="invite"><div class="small">${pending ? 'Código de convite' : 'Já fez o primeiro acesso. Código usado'}</div><div class="code">${esc(m.invite_code)}</div>
      ${pending ? `<div class="row" style="margin-top:12px"><a class="btn sm wa" href="${esc(waLink(m, inviteText(m)) || 'https://wa.me/?text=' + encodeURIComponent(inviteText(m)))}" target="_blank" rel="noopener">Enviar convite no WhatsApp</a>
      <button class="btn sm ghost" data-act="copy-invite">Copiar mensagem</button></div>` : ''}</div>` : ''}
    <details class="moves hub-edit"><summary><span>✏️ Editar dados</span><small>Nome, WhatsApp, sexo, nascimento, entrada e vencimento</small></summary>
    <form data-form="member">
      <label class="f">Nome<input name="name" value="${esc(m.name)}" required></label>
      <label class="f">WhatsApp (com DDD)<input name="phone" type="tel" inputmode="tel" value="${esc(m.phone || '')}" placeholder="(11) 91234-5678"></label>
      <label class="f">Sexo (para o ranking)<select name="sex"><option value="">Não informar</option><option value="F"${m.sex === 'F' ? ' selected' : ''}>Feminino</option><option value="M"${m.sex === 'M' ? ' selected' : ''}>Masculino</option></select></label>
      <label class="f">Data de nascimento<input type="date" name="birth_date" value="${esc(m.birth_date || '')}"></label>
      <label class="f">Entrou no ${esc(GYM)} em<input type="date" name="joined_at" max="${t}" value="${esc(m.joined_at || '')}"></label>
      <label class="f">Vencimento da mensalidade (pago até)<input type="date" name="paid_until" value="${esc(m.paid_until || '')}"></label>
      <p class="small" style="margin-top:-6px">Depois dessa data, o aluno fica sem treino e sem check-in até você registrar o pagamento. Deixe em branco para quem não paga.</p>
      <button class="btn wide">Salvar</button>
    </form></details>
    ${!me ? `<div class="group">⚙️ Ações</div><div class="list hub-acts">
      ${!m.is_admin ? (waLink(m, '') ? `<button class="btn wa wide" data-act="ci-remind" data-id="${esc(m.id)}">📅 Veio sem check-in? Avisar no WhatsApp</button>` : `<button class="btn ghost wide" data-act="noop" disabled>📅 Lembrar do check-in: cadastre o WhatsApp em “Editar dados”</button>`) : ''}
      ${!m.is_admin && !pending && !S.pushMembers?.[m.id] ? (waLink(m, '') ? `<a class="btn wa wide" href="${esc(waLink(m, pushAskText(m)))}" target="_blank" rel="noopener">🔔 Pedir para ligar as notificações</a>` : `<button class="btn ghost wide" data-act="noop" disabled>🔔 Pedir para ligar as notificações: cadastre o WhatsApp em “Editar dados”</button>`) : ''}
      <button class="btn ghost wide" data-act="toggle-block">${m.checkin_blocked ? '🔓 Desbloquear check-in e treino' : '🔒 Bloquear check-in e treino'}</button>
      ${!m.is_admin && !pending ? `<button class="btn ghost wide" data-act="temp-pw">🔑 Esqueceu a senha? Criar senha provisória</button>` : ''}
      ${!m.is_admin ? `<button class="btn ghost wide" data-act="reset-access">🔄 ${pending ? 'Gerar novo código' : 'Trocou de e-mail? Gerar código novo'}</button>` : ''}
      <button class="btn ghost wide" data-act="toggle-admin">${m.is_admin ? '👤 Tirar de administrador' : '⭐ Tornar administrador(a)'}</button>
      ${!m.is_admin ? `<button class="btn danger wide" data-act="toggle-member">${m.active ? '⏸️ Desativar aluno (cancelou)' : '▶️ Reativar aluno'}</button>
      <button class="btn danger wide" data-act="del-member">🗑️ Excluir aluno de vez</button>` : ''}
    </div>` : ''}`, { member: m });
}

/* ================= ações ================= */
/* ================= Retrospectiva do ano: "Seu [ano] na família MyCross" ================= */
const YR_LIVE = true; // liberada para os alunos
const YR_APP_START = '2026-12-09'; // primeiro dia com check-in no app
const brNow = () => { const d = new Date(Date.now() - 3 * 3600e3); return { y: d.getUTCFullYear(), md: `${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`, h: d.getUTCHours() }; };
/** Último ano já liberado (libera dia 31/12 às 18h de Brasília). */
const yrYear = () => { const n = brNow(); return n.md === '12-31' && n.h >= 18 ? n.y : n.y - 1; };
/** Fica disponível para o aluno até 30 de janeiro do ano seguinte. */
const yrOn = Y => { const n = brNow(); return n.y === Y || (n.y === Y + 1 && n.md <= '01-30'); };
const yrWeek = ds => { const [y, m, d] = ds.split('-').map(Number); return Math.floor((Date.UTC(y, m - 1, d) / 864e5 + 3) / 7); };
const yrDayTxt = ds => `${+ds.slice(8)} de ${MESES_LONGOS[+ds.slice(5, 7) - 1]}`;
function yrStats(mid, Y) {
  const a = `${Y}-01-01`, z = `${Y}-12-31`, inY = d => d && d >= a && d <= z, m = memById(mid);
  const dates = [...new Set(S.checkins.filter(c => c.member_id === mid && inY(c.date)).map(c => c.date))].sort();
  if (!dates.length) return null;
  const jn = joinedOf(m), from0 = [a, YR_APP_START, inY(jn) ? jn : a].sort().pop(), from = dates[0] < from0 ? dates[0] : from0;
  const months = Array(12).fill(0); dates.forEach(d => months[+d.slice(5, 7) - 1]++);
  const m0 = +from.slice(5, 7) - 1, best = months.indexOf(Math.max(...months));
  // barras: por mês; se só tem um mês de dados, por semana daquele mês
  let bars = months.slice(m0).map((n, i) => ({ l: MESES[m0 + i], n, hi: m0 + i === best }));
  if (bars.length === 1) { const wk = {}; dates.forEach(d => { const k = yrWeek(d); (wk[k] ||= []).push(d); }); const ks = []; for (let k = yrWeek(from); k <= yrWeek(z); k++) ks.push(k);
    const mx = Math.max(...ks.map(k => (wk[k] || []).length)); bars = ks.map(k => ({ l: (() => { const d = new Date((k * 7 - 3) * 864e5); return `${d.getUTCDate()}/${d.getUTCMonth() + 1}`; })(), n: (wk[k] || []).length, hi: (wk[k] || []).length === mx })); }
  let streak = 0, run = 0, prev = null; [...new Set(dates.map(yrWeek))].forEach(w => { run = prev != null && w === prev + 1 ? run + 1 : 1; prev = w; streak = Math.max(streak, run); });
  const res = S.wod_results.map(r => ({ r, w: wodById(r.wod_id) })).filter(x => x.r.member_id === mid && x.w && inY(x.w.date));
  const rx = res.filter(x => x.r.rx && x.w.score_type !== 'feito').length, duo = res.filter(x => String(x.r.partners || '').trim()).length;
  // PR = marca do ano que foi o recorde pessoal na época (a primeira marca de um movimento também conta)
  const prs = [], seen = new Set();
  S.pr_results.filter(r => r.member_id === mid).forEach(r => { const mv = movById(resMov(r)); if (!mv) return; const key = isLoad(mv) ? seriesKey(r) : ''; const k = mv.id + '|' + key; if (seen.has(k)) return; seen.add(k);
    const unit = seriesUnit(mv, key) || mv.unit; let bestV = null;
    history(mid, mv.id, key || undefined).forEach(h => { const v = Number(h.value); if (!(v > 0)) return;
      if ((bestV == null || isBetter(unit, v, bestV)) && inY(h.date)) prs.push({ mv, key, unit, v, prev: bestV, date: h.date, gain: bestV == null ? -1 : UNITS[unit]?.lower ? (bestV - v) / bestV : (v - bestV) / bestV });
      if (bestV == null || isBetter(unit, v, bestV)) bestV = v; }); });
  const isRm1 = x => x.unit === 'kg' && (!x.key || x.key === 'rm1') ? 1 : 0;
  const top = prs.slice().sort((x, y) => y.gain - x.gain || isRm1(y) - isRm1(x) || (isRm1(x) && isRm1(y) ? y.v - x.v : 0) || y.date.localeCompare(x.date))[0] || null;
  const achs = [], has = new Set(); S.achievements.filter(x => x.member_id === mid && !(x.date === '2026-12-13' || x.date === '2026-12-14')).concat(achAuto(mid)).forEach(x => { if (inY(x.date) && !has.has(x.skill)) { has.add(x.skill); achs.push(x); } });
  return { Y, m, name: fName(m?.name) || firstName(m?.name), from, since: from > a ? yrDayTxt(from) : '', days: dates.length, best, bestN: months[best], bars, streak, rx, duo, prs: prs.length, top, achs };
}
const yrPrTxt = p => { const suf = isTime(p.unit) ? '' : ` ${unitSuf(p.unit)}`; return { name: p.mv.name.replace(/\s*\(.*\)\s*$/, ''), val: `${fmtVal(p.unit, p.v)}${suf}`, sub: [p.key && p.key !== 'rm1' ? seriesLabel(p.key) : '', p.prev != null ? `antes: ${fmtVal(p.unit, p.prev)}${suf}` : ''].filter(Boolean).join(' · ') }; };
function yrSlides(st) {
  const nm = esc(st.name), Y = st.Y, L = [], logo = '<img class="yr-logo" src="icons/logo.jpg" alt="MyCross">';
  // 1. abertura
  L.push(`<div class="yr-c">${logo}<div class="yr-ph"><img src="icons/logo.jpg" alt=""></div><h2 class="yr-t">${nm}, a família MyCross tem uma coisa para te mostrar.</h2><p class="yr-s">Olha o que você fez em <b>${Y}</b>. 👉</p></div>`);
  // 2. dias de treino + gráfico + sequência
  const mx = Math.max(...st.bars.map(b => b.n), 1);
  L.push(`<div class="yr-c"><p class="yr-k">${st.since ? `Desde ${st.since}, você treinou` : `Em ${Y}, você treinou`}</p><div class="yr-big">${st.days}</div><p class="yr-u">${st.days === 1 ? 'dia' : 'dias'}</p>
    <div class="yr-bars">${st.bars.map(b => `<div class="yr-b${b.hi && b.n ? ' hi' : ''}"><span>${b.n || ''}</span><i style="height:${Math.max(3, Math.round(b.n / mx * 100))}%"></i><small>${b.l}</small></div>`).join('')}</div>
    ${st.days >= 5 ? `<p class="yr-s">Seu melhor mês: <b class="yr-r">${MESES_LONGOS[st.best]}</b>, com ${plural(st.bestN, 'treino')}.</p>` : `<p class="yr-s">Todo começo conta. Em <b class="yr-r">${Y + 1}</b>, a gente te espera para ir ainda mais longe. 💪</p>`}
    ${st.streak >= 2 ? `<div class="yr-g yr-line"><b>🔥 ${st.streak}</b><span>semanas seguidas treinando</span></div>` : ''}</div>`);
  // 3. o que você construiu: RX, dupla, PRs e conquistas numa tela só
  const t = st.top && yrPrTxt(st.top);
  const bits = [st.rx && ['💪', st.rx, st.rx === 1 ? 'treino em RX' : 'treinos em RX'], st.duo && ['🤝', st.duo, st.duo === 1 ? 'treino em dupla' : 'treinos em dupla'],
    st.prs && ['🏆', st.prs, st.prs === 1 ? 'PR batido' : 'PRs batidos'], st.achs.length && ['🏅', st.achs.length, st.achs.length === 1 ? 'conquista' : 'conquistas']].filter(Boolean);
  if (bits.length) L.push(`<div class="yr-c"><h2 class="yr-t">E teve muito mais.</h2>
    <div class="yr-list">${bits.map(([ic, n, l]) => `<div class="yr-g yr-item"><i>${ic}</i><b>${n}</b><span>${l}</span></div>`).join('')}</div>
    ${t ? `<div class="yr-g yr-pr"><small>🏆 PR destaque</small><b>${esc(t.name)}</b><span class="yr-r">${esc(t.val)}</span>${t.sub ? `<small>${esc(t.sub)}</small>` : ''}</div>` : ''}</div>`);
  // 4. card final (para print)
  const tiles = [st.streak >= 2 && [st.streak, 'semanas seguidas'], st.rx && [st.rx, 'treinos RX'], st.duo && [st.duo, 'em dupla'], st.prs && [st.prs, st.prs === 1 ? 'PR batido' : 'PRs batidos'], st.achs.length && [st.achs.length, st.achs.length === 1 ? 'conquista' : 'conquistas']].filter(Boolean);
  L.push(`<div class="yr-c yr-fin"><div class="yr-wm">${Y}</div>
    <div class="yr-top"><img src="icons/logo.jpg" alt="MyCross"><span>Retrospectiva<br><b>${Y}</b></span></div>
    <div class="yr-who"><b>${esc(st.m?.name ? shortName(nameKey(st.m.name)) : st.name)}</b><span>Meu ${Y} na família MyCross</span></div>
    <div class="yr-hero"><div class="yr-big">${st.days}</div><span>${st.days === 1 ? 'dia' : 'dias'} de treino${st.since ? `<br>desde ${st.since}` : ''}</span></div>
    ${tiles.length ? `<div class="yr-tiles n${tiles.length}">${tiles.map(([n, l]) => `<div class="yr-g"><b>${n}</b><small>${l}</small></div>`).join('')}</div>` : ''}
    ${t ? `<div class="yr-g yr-prf"><small>🏆 PR destaque</small><b>${esc(t.name)} <span class="yr-r">${esc(t.val)}</span></b></div>` : ''}
    <p class="yr-msg">Cada número desses tem um dia em que você podia ter ficado em casa e veio. A gente viu. Obrigado por fazer parte da família MyCross.</p>
    <p class="yr-sig"><span>Administração MyCross</span><b>Bora para ${Y + 1}? 🔥</b></p></div>`);
  return L;
}
function yrOpen(mid, Y) {
  const st = yrStats(mid, Y); if (!st) return toast('Sem treinos no ano: a retrospectiva não aparece.');
  const L = yrSlides(st); let i = 0; document.getElementById('yr')?.remove();
  const el = document.createElement('div'); el.id = 'yr'; el.className = 'yr'; document.body.appendChild(el); document.body.style.overflow = 'hidden';
  const close = () => { el.remove(); document.body.style.overflow = ''; };
  const show = () => { el.innerHTML = `<div class="yr-glow"></div>${i < L.length - 1 ? `<div class="yr-prog">${L.map((_, k) => `<i class="${k <= i ? 'on' : ''}"></i>`).join('')}</div><button class="yr-x" aria-label="Fechar">✕</button>` : ''}${L[i]}`; };
  el.addEventListener('click', e => { if (e.target.closest('.yr-x')) return close(); if (i === L.length - 1) return close();
    if (e.clientX < innerWidth / 3 && i > 0) i--; else i++; show(); });
  show();
  if (mid === S.me?.id) { try { localStorage.setItem(`mycross-yr-${mid}-${Y}`, '1'); } catch {} S.yrSeen = [...(S.yrSeen || []), Y]; DB.rpc('year_review_seen', { p_year: Y }).catch(() => {}); }
}
/** Abre sozinha uma vez, na primeira vez que o aluno abre o app depois da liberação. */
async function yrAuto() {
  if (!YR_LIVE || !S.me || meLate() || document.getElementById('yr') || document.querySelector('.pay-modal')) return; const Y = yrYear(); if (Y < 2026 || !yrOn(Y)) return;
  const fromPush = location.hash === '#yr'; if (fromPush) history.replaceState(null, '', location.pathname + location.search);
  if (!fromPush) { try { if (localStorage.getItem(`mycross-yr-${S.me.id}-${Y}`)) return; } catch {}
    if (S.yrSeen == null) { try { S.yrSeen = ((await DB.all('year_reviews')) || []).filter(r => r.member_id === S.me.id).map(r => r.year); } catch { S.yrSeen = []; } }
    if (S.yrSeen.includes(Y)) return; }
  if (yrStats(S.me.id, Y)) yrOpen(S.me.id, Y);
}
function yrContaHTML() {
  const Y = yrYear(); let h = '';
  if (Y >= 2026 && (S.me.is_admin || YR_LIVE && yrOn(Y) && !meLate()) && yrStats(S.me.id, Y)) h += `<button class="btn wide yr-btn" data-act="yr-open" data-id="${esc(S.me.id)}" data-y="${Y}">🎬 Seu ${Y} na família MyCross</button>`;
  if (S.me.is_admin) {
    const Yt = Math.max(2026, Y), xs = S.members.filter(m => m.active && !m.is_admin).map(m => ({ m, st: yrStats(m.id, Yt) }));
    const w = xs.filter(x => x.st), pick = (f, s) => w.filter(f).sort(s)[0]?.m;
    const cases = [['💪 Treinou muito', pick(() => true, (a, b) => b.st.days - a.st.days)], ['🌱 Treinou pouco', pick(() => true, (a, b) => a.st.days - b.st.days)],
      ['📅 Entrou no meio do ano', pick(x => joinedOf(x.m) > YR_APP_START, (a, b) => joinedOf(b.m).localeCompare(joinedOf(a.m)))], ['🚫 Sem RX', pick(x => !x.st.rx, (a, b) => b.st.days - a.st.days)],
      ['😴 Sem treinos', xs.find(x => !x.st)?.m]];
    h += `<div class="group">🎬 Retrospectiva ${Yt} · modo de teste</div><div class="invite small">Só você vê. ${YR_LIVE ? 'Já liberada para os alunos.' : '<b>Ainda não liberada para os alunos.</b>'}
      <div class="list" style="margin-top:10px">${cases.map(([l, m]) => m ? `<button class="card" data-act="yr-open" data-id="${esc(m.id)}" data-y="${Yt}"><div class="card-main"><div class="card-t">${l}</div><div class="card-s">${esc(m.name)}</div></div><div class="card-v">›</div></button>` : '').join('')}</div>
      <label class="f" style="margin-top:10px">Ver de um aluno<select data-change="yr-pick" data-y="${Yt}"><option value="">Escolha…</option>${xs.slice().sort((a, b) => nameCmp(a.m, b.m)).map(x => `<option value="${esc(x.m.id)}">${esc(x.m.name)}${x.st ? ` · ${x.st.days} dias` : ' · sem treino'}</option>`).join('')}</select></label></div>`;
  }
  return h;
}

async function refresh() { S.ptRank = null; await loadAll(); if (S.me) { const seen = S.me.ach_seen; S.me = S.members.find(m => m.id === S.me.id) || S.me; if (seen && (S.me.ach_seen || []).length < seen.length) S.me.ach_seen = seen; } await loadCoachPhone(); S.rk = null; render(); setTimeout(achNotify, 400); setTimeout(yrAuto, 900); }
async function guard(fn) { try { await fn(); } catch (err) { toast(err.message || String(err)); } }

const ACT = {
  tab: el => { S.tab = el.dataset.k; S.view = null; S.achHi = null; render(); scrollTo(0, 0); },
  set: el => { S[el.dataset.k] = el.dataset.v; render(); },
  back: () => { if (NAV.length && window.history.state?.mc) window.history.back(); else navBack(); },
  home: () => { S.tab = 'wod'; S.view = null; render(); scrollTo(0, 0); },
  close: () => closeSheet(),
  'new-event': () => sheetEvent(null),
  'edit-event': el => sheetEvent(evById(el.dataset.id)),
  'open-event': el => {
    const e = evById(el.dataset.id);
    if (coach()) { S.view = { name: 'event', id: e.id }; render(); scrollTo(0, 0); }
    else sheetResult(e, S.me.id, S.pr_results.find(r => r.event_id === e.id && r.member_id === S.me.id));
  },
  'admin-result': el => sheetResult(evById(el.dataset.id), null, null),
  'add-old': el => sheetOld(el.dataset.member, el.dataset.mov || '', null, el.dataset.key || ''),
  mode: el => {
    S.mode = el.dataset.v; try { localStorage.setItem('mycross-mode', S.mode); } catch {}
    S.view = null; if (!coach() && S.tab === 'alunos') S.tab = 'prs'; render(); scrollTo(0, 0);
  },
  'ci-day': el => { S.ciDate = el.dataset.d; render(); },
  'freq-month': el => {
    S.freqMonth = Math.min(0, (S.freqMonth || 0) + Number(el.dataset.d));
    if (S.ctx?.freq) $('#freqbox').innerHTML = freqHTML(S.ctx.member.id, false); else render();
  },
  backup: el => guard(async () => { el.disabled = true; try { await doBackup(); } finally { el.disabled = false; } }),
  'go-backup': () => { S.tab = 'conta'; S.view = null; render(); $('#backup')?.scrollIntoView({ block: 'start' }); },
  'change-pw': () => openSheet(`${sheetHead('Mudar senha', 'A nova senha precisa ter pelo menos 6 caracteres.')}
    <form data-form="changepw">
      <label class="f">Senha atual<input name="current" type="password" autocomplete="current-password" required></label>
      <label class="f">Nova senha<input name="password" type="password" autocomplete="new-password" minlength="6" required></label>
      <label class="f">Repita a nova senha<input name="password2" type="password" autocomplete="new-password" minlength="6" required></label>
      <button class="btn wide">Salvar nova senha</button>
      <p class="small">Esqueceu a senha atual? Saia do app e toque em “Esqueci a senha” na tela de entrar.</p>
    </form>`, {}),
  'ms-ok': el => { try { localStorage.setItem(`mycross-ms-${el.dataset.id}-${el.dataset.n}`, '1'); } catch {} render(); },
  'fee-edit': () => openSheet(`${sheetHead('💰 Valor da mensalidade', 'Aparece para os alunos no aviso de vencimento, na notificação, no envio do comprovante e no aviso de atraso.')}
    <form data-form="fee" novalidate><label class="f">Valor (R$)<input name="fee" inputmode="decimal" value="${fee() ? String(fee()).replace('.', ',') : ''}" placeholder="ex.: 150" required></label><button class="btn wide">Salvar</button></form>`, {}),
  'go-pay': () => { S.tab = 'alunos'; S.alMode = 'pag'; S.view = null; render(); scrollTo(0, 0); },
  pay: el => sheetPay(memById(el.dataset.id)),
  'pay-undo': el => guard(async () => {
    const x = S.member_payments.find(p => p.id === el.dataset.id), m = memById(x.member_id);
    if (!confirm(`Desfazer o pagamento de ${fmtShort(x.paid_at)}? O vencimento volta para ${x.prev_until ? fmtShort(x.prev_until) : 'vazio'}.`)) return;
    await DB.update('members', m.id, { paid_until: x.prev_until || null }); await DB.remove('member_payments', x.id);
    await loadAll(); render(); sheetMember(memById(m.id)); toast('Pagamento desfeito');
  }),
  'modal-ok': () => { document.querySelector('.pay-modal')?.remove(); },
  'ci-add': el => sheetCiAdd(el.dataset.d, el.dataset.time),
  'pt-per-edit': () => sheetPtPeriod(),
  'pt-per-clear': () => guard(async () => { if (!confirm('Encerrar o ranking do período e tirar a aba dos alunos?')) return; await DB.update('app_settings', 1, { pt_name: null, pt_from: null, pt_to: null }); S.ptPer = 'mes'; closeSheet(); await refresh(); toast('Período encerrado'); }),
  'ci-add-go': el => guard(async () => { const { date, time } = S.ctx, member_id = el.dataset.id, nm = fName(memById(member_id)?.name);
    if (!confirm(`Fazer check-in para ${nm} na aula das ${time} (${fmtShort(date).slice(0, 5)})?`)) return;
    await DB.insert('checkins', { member_id, date, time }); closeSheet(); await refresh(); toast(`Check-in feito para ${nm} ✓`); }),
  'ci-manage': el => { const c = S.checkins.find(x => x.id === el.dataset.id); if (c) sheetCiManage(c); },
  'ci-move': el => guard(async () => { const c = S.checkins.find(x => x.id === el.dataset.id); if (!c) return; const m = memById(c.member_id);
    await DB.update('checkins', c.id, { time: el.dataset.time }); closeSheet(); await refresh(); toast(`⇄ ${fName(m?.name || '')} agora na aula das ${el.dataset.time}`); }),
  'ci-unmark': el => guard(async () => { const c = S.checkins.find(x => x.id === el.dataset.id); if (!c) return; const m = memById(c.member_id);
    if (!confirm(`Desmarcar o check-in de ${fName(m?.name || '')} na aula das ${c.time}?`)) return;
    await DB.remove('checkins', c.id); closeSheet(); await refresh(); toast(`✕ Check-in de ${fName(m?.name || '')} desmarcado`); }),
  'ci-noshow': el => guard(async () => { const c = S.checkins.find(x => x.id === el.dataset.id); if (!c) return;
    if (!confirm(`${memById(c.member_id)?.name || 'Aluno'} fez check-in e não veio?\n\nO check-in deixa de contar presença e ponto no ranking oficial.`)) return;
    await DB.update('checkins', c.id, { no_show: true }); await refresh(); toast('Marcado: não veio'); }),
  'ci-noshow-undo': el => guard(async () => { await DB.update('checkins', el.dataset.id, { no_show: false }); await refresh(); toast('Desfeito ✓'); }),
  'go-alerts': () => { S.tab = 'checkin'; S.ciMode = 'freq'; S.view = null; render(); scrollTo(0, 0); },
  contacted: el => guard(async () => {
    await DB.update('members', el.dataset.id, { contacted_at: todayStr() });
    await refresh(); toast('Anotado. Sai do alerta por 7 dias');
  }),
  'freq-member': el => sheetFreq(memById(el.dataset.id)),
  'member-freq': () => sheetFreq(S.ctx.member),
  'ci-do': el => guard(async () => {
    el.disabled = true;
    await DB.rpc('do_checkin', { p_date: S.ciDate, p_time: el.dataset.time });
    await refresh(); toast(`Check-in feito para as ${el.dataset.time}!`);
  }),
  'ci-cancel': el => guard(async () => {
    if (!confirm('Cancelar seu check-in nesta aula?')) return;
    await DB.remove('checkins', el.dataset.id); await refresh(); toast('Check-in cancelado');
  }),
  slots: () => sheetSlots(),
  'day-open': el => sheetDay(el.dataset.d),
  'xcp-cut': el => guard(async () => { const d = el.dataset.d, t = el.dataset.t; if (!confirm(`Cancelar só a aula das ${t}?`)) return;
    await DB.insert('class_exceptions', { date: d, time: t, kind: 'closed', note: null, notify: d === todayStr() || d === addDays(1) }); await refresh(); sheetDay(d); toast(`⏰ Aula das ${t} cancelada`); }),
  'xcp-del': el => guard(async () => { await DB.remove('class_exceptions', el.dataset.id); await refresh(); if (el.dataset.d) sheetDay(el.dataset.d); else sheetSlots(); toast('Desfeito ✅'); }),
  'eve-toggle': () => guard(async () => { const cur = !!S.app_settings[0]?.notify_eve; await DB.update('app_settings', 1, { notify_eve: !cur }); await refresh(); sheetSlots(); toast(!cur ? '🔔 Aviso na véspera ligado' : 'Aviso na véspera desligado'); }),
  'slot-del': el => guard(async () => { await DB.remove('class_slots', el.dataset.id); await loadAll(); render(); sheetSlots(); }),
  'toggle-block': () => guard(async () => {
    const m = S.ctx.member, b = !m.checkin_blocked;
    if (b && !confirm(`Bloquear o check-in de ${m.name}? Ele(a) recebe uma notificação e vê no app um aviso com botão para falar com você no WhatsApp.`)) return;
    await DB.update('members', m.id, { checkin_blocked: b });
    await loadAll(); render(); sheetMember(memById(m.id)); toast(b ? 'Check-in bloqueado' : 'Check-in liberado');
  }),
  'toggle-admin': () => guard(async () => {
    const m = S.ctx.member;
    if (!confirm(m.is_admin ? `Tirar ${m.name} de administrador?` : `Tornar ${m.name} administrador(a)? Vai poder ver todos os PRs, cadastrar alunos, marcar PRs e treinos.`)) return;
    await DB.update('members', m.id, { is_admin: !m.is_admin });
    await loadAll(); render(); sheetMember(memById(m.id)); toast(m.is_admin ? 'Não é mais administrador' : 'Agora é administrador(a)');
  }),
  series: el => { S.view.key = el.dataset.key; render(); },
  'rank-key': el => { S.rankKey = el.dataset.key; render(); },
  'edit-attempt': el => {
    const r = S.pr_results.find(x => x.id === el.dataset.id); if (!r) return;
    if (r.event_id) sheetResult(evById(r.event_id), r.member_id, r); else sheetOld(r.member_id, r.movement_id, r, '');
  },
  'edit-result': el => { const r = S.pr_results.find(x => x.id === el.dataset.id); sheetResult(evById(r.event_id), r.member_id, r); },
  'rank-evo': el => { if (!coach() && el.dataset.member !== S.me.id) return; S.view = { name: 'movement', member: el.dataset.member, mov: S.rankMov, key: S.rankKey }; render(); scrollTo(0, 0); },
  'open-mov': el => { S.view = { name: 'movement', member: el.dataset.member, mov: el.dataset.mov, key: el.dataset.key }; render(); scrollTo(0, 0); },
  'emp-det': el => empDetail(el.dataset.k),
  'pr-det': el => prDetail(el.dataset.k),
  'fq-det': el => fqDetail(el.dataset.k),
  'pay-det': el => payDetail(el.dataset.k),
  'ach-alerts': () => sheetAchAlerts(),
  'eval-ask': () => guard(async () => { if (!confirm('Pedir para o coach marcar sua avaliação física? Ele recebe o aviso no celular e te chama.')) return;
    await DB.insert('eval_requests', { member_id: S.me.id }); await refresh(); toast('✅ Pedido enviado! O coach vai te chamar'); }),
  'eval-reqs': () => sheetEvalReqs(),
  'eval-fail': el => guard(async () => { await DB.update('eval_requests', el.dataset.id, { done_at: new Date().toISOString() }); await refresh(); toast('Pedido fechado. O aluno pode pedir de novo'); sheetEvalReqs(); }),
  'ci-miss': (el, ev) => waCoach(el, ev, `Oi, coach! Aqui é ${S.me.name}. Fiz check-in na aula das ${el.dataset.time} de hoje, mas aconteceu um imprevisto e não vou conseguir ir. 🙏`),
  'uso-go': () => { closeSheet(); S.tab = 'alunos'; S.alMode = 'uso'; S.usoPer = '7'; S.view = null; render(); },
  'ci-late': (el, ev) => waCoach(el, ev, `Oi, coach! Aqui é ${S.me.name}. Perdi o horário do check-in da aula das ${el.dataset.time} de hoje. Tem problema eu entrar na aula? 🙏`),
  'personal-wa': (el, ev) => { const mv = (el.closest('.pers-card')?.querySelector('.pers-in')?.value || '').trim();
    const msg = x => `Oi! Aqui é ${S.me.name}. Quero agendar uma aula personal${x ? ` para destravar ${x}` : ''}. Qual o valor? 💪`, l = waLink({ phone: S.coachPhone }, msg(mv));
    if (l) { el.href = l; return; }
    ev?.preventDefault?.(); S.coachPhone = undefined;
    loadCoachPhone().then(() => { const l2 = waLink({ phone: S.coachPhone }, msg(mv)); if (l2) location.href = l2; else toast('Não achei o WhatsApp do coach. Fale com ele no box 💪'); }); },
  'eval-done': el => guard(async () => { await DB.update('eval_requests', el.dataset.id, { done_at: new Date().toISOString() }); await refresh(); sheetEvalReqs(); }),
  'body-new': el => sheetBody(null, el.dataset.m || evoTarget()),
  'body-edit': el => { const e = S.body_evals.find(x => x.id === el.dataset.id); if (e) sheetBody(e, e.member_id); },
  'body-del': el => guard(async () => { if (!confirm('Apagar esta avaliação?')) return; await DB.remove('body_evals', el.dataset.id); closeSheet(); await refresh(); toast('Avaliação apagada'); }),
  'ach-see': () => { const xs = achFresh(), first = !S.me.ach_seen; achSeen(xs.map(a => a.skill)); S.achHi = first ? [] : xs.map(a => a.skill); S.tab = 'evo'; S.evoMode = 'skills'; S.evoMember = S.me.id; S.view = null; render(); scrollTo(0, 0); },
  'ach-ack': el => guard(async () => { const fromAch = !!S.ctx?.ach, now = new Date().toISOString(), ids = (el.dataset.ids || el.dataset.id || '').split(',').filter(Boolean);
    await Promise.all(ids.map(id => DB.update('achievements', id, { coach_ack_at: now }))); await refresh();
    if (fromAch) { const a = S.achievements.find(x => x.id === el.dataset.id); if (a) sheetAch(a); } else sheetAchAlerts(); if (el.tagName !== 'A') toast('Anotado ✓'); }),
  'ach-reject': el => guard(async () => { const a = S.achievements.find(x => x.id === el.dataset.id); if (!a) return; const s = skillOf(a.skill), m = memById(a.member_id);
    if (!confirm(`Recusar "${s.name}" de ${fName(m?.name)}?\n\nA conquista sai do app como se nunca tivesse sido marcada.`)) return;
    await DB.remove('achievements', a.id); await refresh(); sheetAchAlerts();
    toast(achOf(a.member_id).some(x => x.skill === a.skill) ? 'Recusada. Ela ainda aparece porque vem de um PR lançado: corrija o PR na ficha do aluno.' : 'Conquista recusada'); }),
  'ach-ack-all': el => guard(async () => { if (!confirm('Marcar que você já falou com todos?')) return;
    const now = new Date().toISOString(); await Promise.all(el.dataset.ids.split(',').filter(Boolean).map(id => DB.update('achievements', id, { coach_ack_at: now })));
    await refresh(); closeSheet(); toast('Anotado ✓'); }),
  'ach-new': el => sheetAchNew(el.dataset.k, el.dataset.id),
  'ach-auto': el => { const x = achNext(el.dataset.id, true).find(g => g.k === el.dataset.k); toast(x ? `⚡ ${x.cur}/${x.need}: faltam ${x.need - x.cur}. O app libera sozinho!` : '⚡ Essa o app libera sozinho quando você chegar lá!'); },
  'ach-open': el => { const a = S.achievements.find(x => x.id === el.dataset.id) || (el.dataset.m && achOf(el.dataset.m).find(x => x.id === el.dataset.id)); if (a) sheetAch(a); },
  'ach-del': el => guard(async () => { if (!confirm('Desfazer esta conquista?')) return; await DB.remove('achievements', el.dataset.id); closeSheet(); await refresh(); }),
  'ach-rk': el => { if (!memById(el.dataset.id)) return; S.evoMember = el.dataset.id; render(); setTimeout(() => document.getElementById('ach-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30); },
  'ach-of': el => { if (!memById(el.dataset.id)) return; closeSheet(); S.tab = 'evo'; S.evoMember = el.dataset.id; S.evoMode = 'skills'; S.view = null; render(); window.scrollTo(0, 0); },
  'ch-open': el => { const c = S.challenges.find(x => x.id === el.dataset.id); if (!c) return;
    if (!coach() && chActive().some(x => x.id === c.id) && chMine(c, S.me.id).ok < c.goal) return sheetChEntry(c);
    sheetChallenge(c); },
  'ch-info': () => { const c = S.ctx?.ch; if (c) sheetChallenge(c); },
  'ch-entry': el => sheetChEntry(S.challenges.find(x => x.id === el.dataset.id), el.dataset.m),
  'ch-list': () => sheetChList(),
  'ch-gen': () => genChallenges(),
  'trial-new': el => sheetTrial(null, el.dataset.d, el.dataset.time),
  'trial-cancel': el => guard(async () => { const x = (S.trials || []).find(y => y.id === el.dataset.id); if (!x) return;
    if (!confirm(`Cancelar a aula experimental de ${firstName(x.name)}? Ela sai do check-in. Dá para remarcar depois.`)) return;
    await DB.update('trials', x.id, { canceled: true, cancels: [...(x.cancels || []), { date: x.trial_date, time: x.time, at: todayStr() }] }); closeSheet(); await refresh(); toast(`Aula experimental de ${firstName(x.name)} cancelada`); }),
  'trial-open': el => { const x = (S.trials || []).find(y => y.id === el.dataset.id); if (x) sheetTrial(x); },
  'trial-wa': el => { const x = (S.trials || []).find(y => y.id === el.dataset.id); if (x) DB.update('trials', x.id, { last_contact: todayStr() }).then(() => { x.last_contact = todayStr(); }).catch(() => {}); },
  'trial-del': el => guard(async () => { if (!confirm('Apagar esta aula experimental? Apagado não volta.')) return; await DB.remove('trials', el.dataset.id); closeSheet(); await refresh(); toast('🗑 Apagado'); }),
  'trial-msg': () => sheetTrialMsg(),
  'cardio-new': () => sheetCardio(null),
  'cardio-kind': el => sheetCardioKind(el.dataset.k, el.dataset.m, el.dataset.f),
  'cardio-edit': el => { const c = (S.cardio_logs || []).find(x => x.id === el.dataset.id); if (c) sheetCardio(c); },
  'cardio-del': el => guard(async () => { if (!confirm('Apagar este cardio?')) return; await DB.remove('cardio_logs', el.dataset.id); closeSheet(); await refresh(); toast('🗑 Apagado'); }),
  'ref-open': el => sheetRef(el.dataset.id),
  'trial-msg-reset': () => guard(async () => { await DB.update('app_settings', 1, { trial_msg: null }); await refresh(); sheetTrialMsg(); toast('Mensagem padrão de volta'); }),
  'ch-cycle': el => sheetChCycle(el.dataset.s),
  'fiz-fill': el => { const i = document.querySelector('form[data-form=chentry] [name=amount]'); if (i) { i.value = el.dataset.v; i.focus(); } },
  'gen-swap': el => { const g = genSync(), i = +el.dataset.i, cur = g.list[i], used = new Set(g.list.map(c => normTxt(c.title)));
    if (cur.unit === 'vez') { const q = CH_POOL_QUICK.filter(p => !used.has(normTxt(p[0]))); if (!q.length) return toast('Não tem mais relâmpagos');
      const [title, emoji, skill] = mix(q)[0]; g.list[i] = { title, emoji, unit: 'vez', goal: 1, weekday: null, skill }; return sheetChGen(); }
    const src = cur.weekday != null ? CH_POOL_DAY : CH_POOL, opts = src.filter(p => !used.has(normTxt(p[0]))); if (!opts.length) return toast('Não tem mais opções desse tipo');
    const [title, emoji, unit, goal, weekday] = mix(opts)[0]; g.list[i] = { title, emoji, unit, goal, weekday: weekday ?? null, ...chDefLoad(title) }; sheetChGen(); },
  'gen-del': el => { const g = genSync(); g.list.splice(+el.dataset.i, 1); sheetChGen(); },
  'gen-add': () => { const g = genSync(); g.list.push({ title: '', emoji: '🎯', unit: 'reps', goal: 0, weekday: null }); sheetChGen(); setTimeout(() => document.querySelector(`[name=t${g.list.length - 1}]`)?.focus(), 50); },
  'ch-board': () => coach() ? (closeSheet(), S.view = { name: 'chadmin' }, S.chMode = '', render(), scrollTo(0, 0)) : sheetChBoard(),
  'ch-admin': el => { closeSheet(); S.view = { name: 'chadmin' }; S.chMode = el.dataset.k || ''; render(); scrollTo(0, 0); },
  'ch-person': el => sheetChPerson(el.dataset.id),
  'ch-undo': el => guard(async () => { const e = S.challenge_entries.find(x => x.id === el.dataset.id); if (!e) return;
    if (!confirm(e.status === 'ok' ? 'Desfazer a confirmação? Volta para “esperando” e deixa de contar.' : 'Desfazer a recusa? Volta para “esperando”.')) return;
    const ctx = S.ctx; await DB.update('challenge_entries', e.id, { status: 'pending', validated_at: null }); await refresh(); if (ctx) chReopen(ctx); toast('Desfeito. Voltou para esperando'); }),
  'ch-entry-for': el => { const c = chActive()[0]; if (!c) return; S.chFor = el.dataset.id; sheetChPick(el.dataset.id); },
  'ch-edit': el => sheetChEdit(S.challenges.find(x => x.id === el.dataset.id) || null),
  'ch-validate': () => sheetChValidate(),
  'ch-ok': el => guard(async () => { const ctx = S.ctx; await chJudge(el.dataset.id, 'ok'); await refresh(); if (ctx) chReopen(ctx); toast('✓ Confirmado'); }),
  'ch-no': el => guard(async () => { if (!confirm('Não confirmar? Esse lançamento não vai contar.')) return; const ctx = S.ctx; await chJudge(el.dataset.id, 'rejected'); await refresh(); if (ctx) chReopen(ctx); }),
  'ch-okall': () => guard(async () => { const xs = chPend(); if (!confirm(`Confirmar ${plural(xs.length, 'lançamento')}?`)) return; for (const e of xs) await chJudge(e.id, 'ok'); await refresh(); closeSheet(); toast(`${plural(xs.length, 'lançamento')} confirmado${xs.length > 1 ? 's' : ''} ✅`); }),
  'ch-clear': () => { const ids = new Set(chActive().map(c => c.id)), es = S.challenge_entries.filter(e => ids.has(e.challenge_id)), no = es.filter(e => e.status === 'rejected');
    openSheet(`<h2 class="h2">🗑 Apagar lançamentos</h2><p class="sub">Apagado não volta. Para tirar só um, use o 🗑 do lado dele.</p>
      <div class="list">${no.length ? `<button class="card" data-act="ch-clear-go" data-k="rejected"><div class="card-main"><div class="card-t">Só os recusados</div><div class="card-s">${plural(no.length, 'lançamento')}</div></div><span class="chev">›</span></button>` : ''}
      <button class="card" data-act="ch-clear-go" data-k="all"><div class="card-main"><div class="card-t">Todos deste mês</div><div class="card-s">${plural(es.length, 'lançamento')} · zera o desafio de todo mundo</div></div><span class="chev">›</span></button></div>`); },
  'ch-clear-go': el => guard(async () => { const ids = new Set(chActive().map(c => c.id)), all = el.dataset.k === 'all', xs = S.challenge_entries.filter(e => ids.has(e.challenge_id) && (all || e.status === 'rejected'));
    if (!xs.length) return toast('Nada para apagar');
    if (!confirm(all ? `Apagar TODOS os ${xs.length} lançamentos deste mês? Todo mundo volta para zero.` : `Apagar ${plural(xs.length, 'lançamento recusado', 'lançamentos recusados')}?`)) return;
    for (const e of xs) await DB.remove('challenge_entries', e.id); closeSheet(); await refresh(); toast(`🗑 ${plural(xs.length, 'lançamento apagado', 'lançamentos apagados')}`); }),
  'ch-del': el => guard(async () => { if (!confirm('Apagar este lançamento? Apagado não volta.')) return; const ctx0 = S.ctx; const pe = S.challenge_entries.find(x => x.id === el.dataset.id); if (pe?.proof_path) await DB.proofDel(pe.proof_path).catch(() => {}); await DB.remove('challenge_entries', el.dataset.id); await refresh(); toast('🗑 Apagado'); if (ctx0?.chPerson || ctx0?.val) return chReopen(ctx0); const c = ctx0?.ch && S.challenges.find(x => x.id === ctx0.ch.id); if (c) sheetChallenge(c); }),
  'ch-remove': el => guard(async () => { if (!confirm('Apagar o desafio e todos os lançamentos dele?')) return; await DB.remove('challenges', el.dataset.id); closeSheet(); await refresh(); toast('Desafio apagado'); }),
  'comp-new': () => sheetComp(null),
  'comp-next': () => sheetComp(null, true),
  'comp-ana': el => sheetCompAna(el.dataset.id),
  'comp-pick': el => compPick(el.dataset.name),
  'comp-edit': el => sheetComp(S.competitions.find(c => c.id === el.dataset.id)),
  'del-comp': () => guard(async () => { if (!confirm('Apagar esta competição?')) return; await DB.remove('competitions', S.ctx.comp.id); closeSheet(); await refresh(); toast('Competição apagada'); }),
  'skip-open': () => { const { wod, member } = S.ctx; closeSheet(); sheetSkip(wod, member); },
  'skip-edit': el => sheetSkip(wodById(el.dataset.id), S.me.id),
  'del-skip': () => guard(async () => { await DB.remove('wod_skips', S.ctx.skip.id); const { wod, member } = S.ctx; closeSheet(); await refresh(); sheetWodResult(wod, member); }),
  progress: () => { S.view = { name: 'progress' }; render(); scrollTo(0, 0); },
  'new-wod': () => sheetWaBrief(),
  'wa-brief-go': () => sheetWod(null),
  'wa-rep': el => { const w = S.wods.find(x => x.id === el.dataset.id); if (w) sheetWod(null, w); },
  'wa-brief-view': () => { closeSheet(); S.waPer = 'mes'; S.waOff = 0; S.waOffPer = 'mes'; S.view = { name: 'wodstats' }; render(); scrollTo(0, 0); },
  'wa-view': () => { S.view = { name: 'wodstats' }; render(); scrollTo(0, 0); },
  'wa-nav': el => { S.waOff = Math.min(0, (S.waOff || 0) + Number(el.dataset.d)); render(); },
  'wa-mov': el => sheetWaMov(el.dataset.k),
  'wa-mus': el => sheetWaMus(el.dataset.k),
  'wa-open': el => { closeSheet(); S.view = { name: 'wod', id: el.dataset.id }; render(); scrollTo(0, 0); },
  'edit-wod': el => sheetWod(wodById(el.dataset.id)),
  'open-wod': el => {
    const w = wodById(el.dataset.id);
    if (coach()) { S.view = { name: 'wod', id: w.id }; render(); scrollTo(0, 0); }
    else sheetWodResult(w, S.me.id, S.wod_results.find(r => r.wod_id === w.id && r.member_id === S.me.id));
  },
  'admin-wod-result': el => sheetWodResult(wodById(el.dataset.id), null, null),
  'edit-wod-result': el => { const r = S.wod_results.find(x => x.id === el.dataset.id); sheetWodResult(wodById(r.wod_id), r.member_id, r); },
  'new-member': () => sheetMember(null),
  'open-member': el => sheetMember(memById(el.dataset.id)),
  'ci-remind': el => sheetCiRemind(memById(el.dataset.id), el.dataset.d),
  ficha: el => { const m = memById(el.dataset.id); if (m) sheetMember(m); },
  'evo-of': el => { if (!memById(el.dataset.id)) return; closeSheet(); S.tab = 'evo'; S.evoMember = el.dataset.id; S.evoMode = ''; S.view = null; render(); window.scrollTo(0, 0); },
  'member-evo': () => { const m = S.ctx.member; closeSheet(); S.tab = 'evo'; S.evoMember = m.id; S.view = null; render(); },
  'copy-invite': () => guard(async () => { await navigator.clipboard.writeText(inviteText(S.ctx.member)); toast('Mensagem copiada'); }),
  'temp-pw': () => guard(async () => {
    const m = S.ctx.member, pw = String(100000 + Math.floor(Math.random() * 900000));
    if (!confirm(`Criar uma senha provisória para ${m.name}? A senha antiga deixa de funcionar. Os dados continuam todos salvos.`)) return;
    const mail = await DB.rpc('set_member_password', { p_member: m.id, p_password: pw });
    const msg = `Oi, ${fName(m.name)}! Criei uma senha provisória pra você entrar no app do ${GYM} 💪\n\nE-mail: ${mail}\nSenha: ${pw}\n\nDepois de entrar, se quiser, troque em Conta › Mudar senha.\n${location.origin + location.pathname}`;
    const wa = waLink(m, msg);
    openSheet(`${sheetHead('🔑 Senha provisória criada', `${esc(fName(m.name))} entra com o mesmo e-mail de sempre. Não precisa fazer cadastro de novo.`)}
      <div class="card" style="flex-direction:column;align-items:stretch;gap:6px"><div class="small muted">E-mail</div><b>${esc(mail)}</b><div class="small muted" style="margin-top:6px">Senha</div><div class="num" style="font-size:32px;letter-spacing:4px">${pw}</div></div>
      ${wa ? `<a class="btn wide" style="margin-top:12px" href="${esc(wa)}" target="_blank" rel="noopener">💬 Mandar no WhatsApp</a>` : ''}
      <button class="btn ghost wide" style="margin-top:8px" data-act="temp-pw-copy">📋 Copiar mensagem</button>`, { member: m, tempMsg: msg });
  }),
  'like': el => guard(async () => {
    const id = el.dataset.id, mine = S.wod_likes.find(l => l.wod_id === id && l.member_id === S.me.id);
    if (mine) { S.wod_likes = S.wod_likes.filter(l => l !== mine); render(); await DB.remove('wod_likes', mine.id); }
    else { const tmp = { id: 'tmp' + Date.now(), wod_id: id, member_id: S.me.id, created_at: new Date().toISOString() }; S.wod_likes.push(tmp); render(); toast('❤️ Valeu! O coach vai saber que você curtiu');
      const row = await DB.insert('wod_likes', { wod_id: id, member_id: S.me.id }); if (row?.id) tmp.id = row.id; else await refresh(); }
  }),
  'like-who': el => { const w = S.wods.find(x => x.id === el.dataset.id); if (w) sheetLikes(w); },
  'news-open': el => { const n = S.news.find(x => x.id === el.dataset.id); if (n) sheetNews(n); },
  'news-all': () => sheetNewsAll(),
  'news-edit': el => sheetNewsEdit(S.news.find(x => x.id === el.dataset.id)),
  'news-del': el => guard(async () => { if (!confirm('Apagar esta notícia?')) return; await DB.remove('news', el.dataset.id); closeSheet(); await refresh(); toast('Notícia apagada'); }),
  'temp-pw-copy': () => guard(async () => { await navigator.clipboard.writeText(S.ctx.tempMsg); toast('Mensagem copiada'); }),
  'reset-access': () => guard(async () => {
    const m = S.ctx.member;
    if (m.user_id && !confirm(`Gerar código novo para ${m.name}? Use só se trocou de e-mail: ele(a) vai precisar fazer o primeiro acesso de novo. Se só esqueceu a senha, use “Criar senha provisória”. Os dados continuam salvos.`)) return;
    await DB.rpc('reset_member_access', { p_member: m.id });
    await loadAll(); render(); sheetMember(memById(m.id)); toast('Novo código gerado');
  }),
  'toggle-member': () => guard(async () => {
    const m = S.ctx.member;
    await DB.update('members', m.id, { active: !m.active, left_at: m.active ? todayStr() : null });
    closeSheet(); await refresh(); toast(m.active ? 'Aluno desativado' : 'Aluno reativado');
  }),
  'del-member': () => guard(async () => {
    const m = S.ctx.member; if (m.is_admin) return;
    if (!confirm(`Excluir ${m.name} DE VEZ?\n\nApaga também todos os PRs, scores, check-ins e pagamentos dele(a). Não dá pra desfazer.\n\nSe a pessoa só parou de treinar, use "Desativar aluno" (guarda o histórico e conta nas saídas).`)) return;
    const typed = prompt(`Para confirmar, digite EXCLUIR`);
    if ((typed || '').trim().toUpperCase() !== 'EXCLUIR') { toast('Exclusão cancelada'); return; }
    await DB.remove('members', m.id); closeSheet(); await refresh(); toast('Aluno excluído');
  }),
  'del-event': () => guard(async () => {
    if (!confirm('Excluir este dia de PR? O que os alunos já lançaram continua salvo na Evolução de cada um, como PR lançado à parte.')) return;
    await DB.remove('pr_events', S.ctx.event.id); closeSheet(); S.view = null; await refresh(); toast('Dia de PR excluído · resultados dos alunos mantidos');
  }),
  'del-result': () => guard(async () => {
    if (!confirm('Apagar este resultado?')) return;
    await DB.remove('pr_results', S.ctx.existing.id); closeSheet(); await refresh(); toast('Resultado apagado');
  }),
  'del-wod': () => guard(async () => {
    if (!confirm('Excluir este treino e todos os scores?')) return;
    await DB.remove('wods', S.ctx.wod.id); closeSheet(); S.view = null; await refresh(); toast('Treino excluído');
  }),
  'del-wod-score': el => guard(async () => { const r = S.wod_results.find(x => x.id === el.dataset.id); if (!r) return;
    if (!confirm(`Excluir o score de ${memById(r.member_id)?.name || 'aluno'}?`)) return;
    await DB.remove('wod_results', r.id); await refresh(); if (el.dataset.back) sheetScoresOf(el.dataset.back); toast('Score excluído'); }),
  'yr-open': el => yrOpen(el.dataset.id, +el.dataset.y),
  'scores-of': el => sheetScoresOf(el.dataset.id, el.dataset.tab || ''),
  'del-wod-result': () => guard(async () => {
    if (!confirm('Apagar este score?')) return;
    await DB.remove('wod_results', S.ctx.existing.id); closeSheet(); await refresh(); toast('Score apagado');
  }),
  'push-on': () => guard(async () => { await pushEnable(); S.ptRank = null; render(); }),
  'push-off': () => guard(pushDisable),
  'push-later': () => { try { localStorage.setItem(ASK_KEY, todayStr()); } catch { /* ok */ } render(); },
  logout: () => guard(async () => { if (S.pushOn) { const sub = await pushSub().catch(() => null); if (sub) await DB.rpc('remove_push', { p_endpoint: sub.endpoint }).catch(() => {}); S.pushOn = false; }
    await DB.signOut(); S.me = null; S.coachPhone = undefined; NAV.length = 0; S.view = null; S.tab = 'wod'; loginScreen('login'); })
};

const CHANGE = {
  trialday: el => { const sel = el.form?.querySelector('[name=time]'); if (sel && el.value) sel.innerHTML = trialTimes(el.value, sel.value); },
  trialsrc: el => { const r = el.form?.querySelector('.trial-ref'); if (r) r.hidden = el.value !== 'indicacao'; },
    s2type: el => { const b = $('#s2box'); if (b) b.innerHTML = valueFields(el.value, null, 's2'); },
    'yr-pick': el => { if (el.value) yrOpen(el.value, +el.dataset.y); el.value = ''; },
    wodrep: el => { const w = S.wods.find(x => x.id === el.value); if (w) sheetWod(null, w); },
    wodfmt: el => { const sc = FMT_SCORE[el.value], sel = el.form?.querySelector('[name=score_type]'); if (sc && sel) sel.value = sc; },
  compdate: el => { const fut = el.value > todayStr(); document.querySelectorAll('.comp-res').forEach(x => { x.hidden = fut; }); document.querySelectorAll('.comp-fut').forEach(x => { x.hidden = !fut; });
    const b = $('#comp-save'); if (b && !S.ctx?.comp) b.textContent = fut ? '🔥 Marcar próximo campeonato' : 'Registrar competição'; },
  chk: el => { el.closest('label')?.classList.toggle('on', el.checked); movesSum(el.closest('details')); },
  comppick: () => compPick(),
  compcat: el => { const o = $('#comp-cat-other'); if (!o) return; o.hidden = el.value !== '__outra'; if (!o.hidden) o.querySelector('input').focus(); },
  rankMov: el => { S.rankMov = el.value; render(); },
  evoMember: el => { if (!el.value) return; S.evoMember = el.value; render(); },
  photo: el => { const f = el.files?.[0]; $('#photoname').textContent = f ? '✓ ' + f.name : '📷 Tirar foto ou escolher da galeria'; },
  mvunit: el => { $('#kindbox').hidden = el.value !== 'kg'; },
  ciday: el => { if (el.value) sheetCiRemind(memById(el.dataset.id), el.value); },
  oldmov: el => { $('#oldval').innerHTML = oldFieldsFor(S.ctx.member, movById(el.value), null, ''); },
  newmov: el => {
    $('#newmov').hidden = el.value !== '__new'; $('#newmov input').required = el.value === '__new';
    $('#kindbox').hidden = !(isLoad(movById(el.value)) || (el.value === '__new' && $('[name=mv_unit]').value === 'kg'));
  },
  radio: el => {
    el.closest('.chips').querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c.querySelector('input').checked));
    if (el.name === 'n' && S.ctx?.pay) $('[name=new_until]').value = addMonthsStr(payBase(S.ctx.member), parseInt(el.value, 10));
    if (el.name === 'fin' && $('#fin-yes')) { $('#fin-yes').hidden = el.value !== '1'; $('#fin-no').hidden = el.value === '1'; }
    if (el.name === 'kind' && $('#k-rm')) { $('#k-rm').hidden = el.value !== 'rm'; $('#k-reps').hidden = el.value !== 'reps'; }
    if (el.name === 'pct' && $('#lf')) {
      const rm1 = Number($('#lf').dataset.rm1) || null, pct = parseInt(el.value, 10) || null, inp = $('[name=load]');
      if (pct && rm1) inp.value = numStr(roundLoad(rm1 * pct / 100));
      if (!$('#lf')?.dataset.nopct) $('#pctinfo').innerHTML = pctInfo(rm1, pct, Number(String(inp.value).replace(',', '.')) || null);
    }
  }
};

const FORM = {
  async fee(fd) {
    const v = Number(String(fd.get('fee') || '').replace(/[^\d,.]/g, '').replace(',', '.'));
    if (!(v > 0 && v < 10000)) throw new Error('Digite o valor, ex.: 150');
    await DB.update('app_settings', 1, { fee: v }); closeSheet(); await refresh(); toast(`💰 Mensalidade agora é ${brl(v)}. Os avisos já mostram o novo valor`);
  },
  async xcp(fd) {
    const k = fd.get('kind'), date = fd.get('date'), time = String(fd.get('time') || '').slice(0, 5), note = String(fd.get('note') || '').trim() || null;
    if (!date || date < todayStr()) throw new Error('Escolha um dia de hoje em diante');
    if (k === 'extra' && !/^\d{2}:\d{2}$/.test(time)) throw new Error('Escolha o horário da aula');
    if (k === 'extra' && slotsFor(date).some(s => s.time === time)) throw new Error(`Já tem aula às ${time} nesse dia`);
    const n = S.checkins.filter(c => c.date === date).length;
    if (k === 'off' && n && !confirm(`${plural(n, 'aluno já fez', 'alunos já fizeram')} check-in nesse dia. Fechar mesmo assim?`)) return;
    const notify = k === 'extra' ? (date === todayStr() || date === addDays(1)) : !!fd.get('notify');
    await DB.insert('class_exceptions', { date, time: k === 'off' ? null : time, kind: k === 'extra' ? 'extra' : 'closed', note, notify });
    await refresh(); sheetDay(date); toast(k === 'off' ? (notify ? '😴 Dia fechado. Os alunos vão receber o aviso' : '😴 Dia fechado') : `🆕 Aula das ${time} aberta`);
  },

  async body(fd) {
    const { body: e, mid } = S.ctx, row = { date: fd.get('date') || todayStr(), note: String(fd.get('note') || '').trim() || null };
    const lim = { weight: [20, 300], fat_pct: [2, 70], muscle_kg: [5, 150], height_cm: [80, 230] };
    for (const k of Object.keys(BODY)) { const t = String(fd.get(k) || '').trim().replace(',', '.'); if (!t) { row[k] = null; continue; }
      const n = Number(t); if (!(n >= lim[k][0] && n <= lim[k][1])) throw new Error(`${BODY[k].l}: confira o número (entre ${lim[k][0]} e ${lim[k][1]} ${BODY[k].u})`); row[k] = n; }
    if (Object.keys(BODY).every(k => row[k] == null)) throw new Error('Preencha pelo menos um: peso, gordura, massa muscular ou altura');
    if (row.date > todayStr()) throw new Error('A data não pode ser no futuro');
    if (e) await DB.update('body_evals', e.id, row); else await DB.insert('body_evals', { ...row, member_id: mid });
    if (coach()) for (const r of S.eval_requests.filter(r => r.member_id === mid && !r.done_at)) await DB.update('eval_requests', r.id, { done_at: new Date().toISOString() }).catch(() => {});
    closeSheet(); await refresh(); toast(e ? 'Avaliação atualizada ✅' : 'Avaliação salva ✅ Veja sua evolução no gráfico');
  },
  async event(fd) {
    let movement_id = fd.get('movement_id');
    if (movement_id === '__new') {
      const name = String(fd.get('mv_name') || '').trim(); if (!name) throw new Error('Digite o nome do movimento');
      const same = S.movements.find(m => m.name.trim().toLowerCase() === name.toLowerCase());
      movement_id = same ? same.id : (await DB.insert('movements', { name, category: fd.get('mv_cat'), unit: fd.get('mv_unit') })).id;
    }
    const mvx = movById(movement_id) || { unit: fd.get('mv_unit') };
    const kind = isLoad(mvx) && fd.get('kind') === 'reps' ? 'reps' : 'rm';
    const row = { movement_id, date: fd.get('date'), notes: String(fd.get('notes') || '').trim() || null,
      kind, rm_reps: kind === 'rm' && isLoad(mvx) ? (parseInt(fd.get('rm_reps'), 10) || 1) : 1, pct: kind === 'reps' ? (parseInt(fd.get('pct'), 10) || null) : null };
    const editing = !!S.ctx.event;
    if (editing) await DB.update('pr_events', S.ctx.event.id, row); else await DB.insert('pr_events', row);
    closeSheet(); S.prMode = 'dias'; await refresh(); toast(editing ? 'PR atualizado' : 'PR marcado');
  },
  async result(fd) {
    const { event, existing } = S.ctx, mv = movById(event.movement_id);
    const member_id = S.ctx.member || fd.get('member_id'); if (!member_id) throw new Error('Escolha o aluno');
    const data = isLoad(mv) ? readLoad(fd) : { value: readValue(mv.unit, fd) };
    const row = { event_id: event.id, member_id, ...data, notes: String(fd.get('notes') || '').trim() || null };
    const unit = isLoad(mv) ? seriesUnit(mv, seriesKey(row)) : mv.unit;
    const prevBest = bestOf(unit, history(member_id, mv.id, isLoad(mv) ? seriesKey(row) : '').filter(r => r.event_id !== event.id));
    if (existing) { const { event_id, member_id: _m, ...patch } = row; await DB.update('pr_results', existing.id, patch); }
    else await DB.upsert('pr_results', row, 'event_id,member_id');
    const before = new Set(achOf(member_id).map(a => a.skill));
    closeSheet(); await refresh();
    if (!existing && achCheckNew(member_id, before)) return;
    toast(prevBest && isBetter(unit, row.value, prevBest.value) ? `Novo recorde! ${deltaTxt(unit, row.value, prevBest.value)}` : 'Resultado salvo');
  },
  async old(fd) {
    const mv = movById(fd.get('movement_id')); if (!mv) throw new Error('Escolha o movimento');
    const date = String(fd.get('date') || ''); if (!date) throw new Error('Informe a data');
    if (date > todayStr()) throw new Error('A data não pode ser no futuro');
    const data = isLoad(mv) ? readLoad(fd) : { kind: 'rm', rm_reps: 1, pct: null, load: null, value: readValue(mv.unit, fd) };
    const notes = String(fd.get('notes') || '').trim() || null;
    const { member, existing } = S.ctx;
    const key = isLoad(mv) ? seriesKey(data) : '', unit = isLoad(mv) ? seriesUnit(mv, key) : mv.unit;
    const prevBest = bestOf(unit, history(member, mv.id, key).filter(r => r.id !== existing?.id));
    const row = { movement_id: mv.id, date, notes, ...data };
    if (existing) await DB.update('pr_results', existing.id, row);
    else await DB.insert('pr_results', { member_id: member, event_id: null, ...row });
    const before = new Set(achOf(member).map(a => a.skill));
    closeSheet(); await refresh();
    if (!existing && achCheckNew(member, before)) return;
    toast(prevBest && isBetter(unit, data.value, prevBest.value) ? `Novo recorde! ${deltaTxt(unit, data.value, prevBest.value)}` : 'PR salvo');
  },
  async pay(fd) {
    const m = S.ctx.member, months = parseInt(fd.get('n'), 10) || 1, new_until = fd.get('new_until'), paid_at = fd.get('paid_at') || todayStr();
    if (!new_until) throw new Error('Informe o novo vencimento');
    await DB.insert('member_payments', { member_id: m.id, paid_at, months, amount: parseMoney(fd.get('amount')), prev_until: m.paid_until || null, new_until });
    await DB.update('members', m.id, { paid_until: new_until });
    await loadAll(); render(); sheetMember(memById(m.id)); toast(`Pago! Agora vence em ${fmtShort(new_until)}`);
  },
  async changepw(fd) {
    const cur = String(fd.get('current') || ''), pw = String(fd.get('password') || ''), pw2 = String(fd.get('password2') || '');
    if (pw.length < 6) throw new Error('A nova senha precisa ter pelo menos 6 caracteres.');
    if (pw !== pw2) throw new Error('As duas senhas novas não são iguais.');
    if (pw === cur) throw new Error('A nova senha precisa ser diferente da atual.');
    await DB.checkPw(cur);
    await DB.updatePw(pw);
    closeSheet(); toast('Senha alterada! Use a nova da próxima vez.');
  },
  async slot(fd) {
    const time = String(fd.get('time') || '').slice(0, 5); if (!/^\d\d:\d\d$/.test(time)) throw new Error('Informe o horário');
    const cap = parseInt(fd.get('capacity'), 10) || null, wd = fd.get('weekday');
    const days = wd === 'weekdays' ? [1, 2, 3, 4, 5] : [Number(wd)];
    for (const weekday of days) if (!S.class_slots.some(s => s.weekday === weekday && s.time === time)) await DB.insert('class_slots', { weekday, time, capacity: cap });
    await loadAll(); render(); sheetSlots(); toast('Horário adicionado');
  },
  async wod(fd) {
    const cap = String(fd.get('cap') || '').trim(), file = fd.get('photo'), old = S.ctx.wod?.photo_url || S.ctx.copyPhoto || null;
    let photo_url = old;
    if (file && file.size) {
      toast('Enviando foto…');
      photo_url = await DB.upload(`${todayStr()}-${Date.now().toString(36)}.jpg`, await shrinkImage(file));
    } else if (fd.get('rmphoto')) photo_url = null;
    const description = String(fd.get('description') || '').trim() || null;
    if (!description && !photo_url) throw new Error('Escreva o treino ou coloque uma foto');
    const row = { date: fd.get('date'), title: String(fd.get('title') || '').trim() || 'Treino do dia', description, score_type: fd.get('format') === 'wod' ? 'feito' : fd.get('score_type'), format: fd.get('format') || null, team_size: Number(fd.get('team_size')) || 1, cap_minutes: cap ? parseInt(cap, 10) : null, photo_url, score2_type: fd.get('format') === 'wod' ? null : fd.get('score2_type') || null, score2_label: fd.get('score2_type') ? String(fd.get('score2_label') || '').trim() || null : null };
    if (S.ctx.wod && old && old !== photo_url) DB.removeFile(old).catch(() => {});
    if (S.ctx.wod) await DB.update('wods', S.ctx.wod.id, row); else await DB.insert('wods', row);
    closeSheet(); await refresh(); toast('Treino salvo');
  },
  async ach(fd) {
    const { achKey, member } = S.ctx;
    const custom = String(fd.get('custom') || '').trim().replace(/\s+/g, ' ');
    const skill = achKey || (custom && 'custom:' + custom); if (!skill) throw new Error('Escreva qual foi a conquista');
    if (S.achievements.some(a => a.member_id === member && a.skill === skill)) throw new Error('Essa conquista já foi desbloqueada');
    const date = fd.get('date') || todayStr(), notes = String(fd.get('notes') || '').trim() || null;
    await DB.insert('achievements', { member_id: member, skill, date, notes, ...(coach() && member !== S.me.id ? { coach_ack_at: new Date().toISOString() } : {}) });
    closeSheet(); await refresh();
    const s = skillOf(skill), own = member === S.me.id;
    if (own) achSeen([skill]);
    if (own) celebrate(s.emoji, 'Parabéns! 🎉', `Você desbloqueou <b>${esc(s.name)}</b>!<br>Mais uma medalha no seu painel. O coach vai ficar sabendo 😉`);
    else toast(`${s.emoji} Conquista lançada para ${fName(memById(member)?.name)}!`);
  },
  async chentry(fd) {
    const { ch } = S.ctx, admin = coach(), member_id = admin ? fd.get('member_id') : S.me.id; if (!member_id) throw new Error('Escolha o aluno');
    const amount = Number(String(fd.get('amount') || '').replace(',', '.')); if (!(amount > 0)) throw new Error('Digite quanto fez');
    const date = fd.get('date') || todayStr(); if (date < ch.start_date || date > ch.end_date) throw new Error('A data precisa estar dentro do desafio');
    if (ch.weekday != null && weekdayOf(date) !== ch.weekday) throw new Error(`Este desafio só vale às ${WD_PL[ch.weekday]}s`);
    const before = monthBoard().by.get(member_id)?.t || null;
    await DB.insert('challenge_entries', { challenge_id: ch.id, member_id, amount, date, note: String(fd.get('note') || '').trim() || null, status: admin ? 'ok' : 'pending' });
    if (admin) await chGrant(ch.id, member_id, date);
    await refresh();
    if (admin && S.ctx?.forMid) { sheetChPerson(member_id); toast('Lançado ✅'); return; }
    if (admin) { const p = monthBoard().by.get(member_id), t = p?.t; toast(t && t[0] !== before?.[0] ? `${t[1]} ${fName(memById(member_id)?.name)} chegou no ${t[2]}!` : chBoard(ch).find(x => x.member_id === member_id)?.ok >= ch.goal ? `✓ ${fName(memById(member_id)?.name)} completou ${ch.title}!` : 'Lançado ✅'); sheetChallenge(ch); }
    else { closeSheet(); toast('✅ Enviado pro coach! Quando ele confirmar, conta no seu desafio'); }
  },
  async chgen() {
    const g = genSync(); if (!g.list.length) throw new Error('Coloque pelo menos um desafio');
    g.list.forEach((c, i) => { if (!c.title) throw new Error(`Dê um nome ao desafio ${i + 1}`); if (!(c.goal > 0)) throw new Error(`Coloque a meta de “${c.title}”`); });
    if (!g.start || !g.end || g.end < g.start) throw new Error('Confira as datas');
    for (const c of g.list) await DB.insert('challenges', { ...c, start_date: g.start, end_date: g.end });
    closeSheet(); await refresh(); toast(`${plural(g.list.length, 'desafio criado', 'desafios criados')}! 🎯 ${g.start <= todayStr() ? 'Já aparecem' : 'Aparecem no dia ' + fmtShort(g.start).slice(0, 5)} para os alunos`);
  },
  async news(fd) {
    const { newsEdit } = S.ctx, row = { title: String(fd.get('title') || '').trim(), emoji: String(fd.get('emoji') || '').trim() || '📣', body: String(fd.get('body') || '').trim() || null, event_date: fd.get('event_date') || null };
    if (!row.title) throw new Error('Dê um título para a notícia');
    if (newsEdit) await DB.update('news', newsEdit.id, row); else await DB.insert('news', row);
    closeSheet(); await refresh(); toast(newsEdit ? 'Notícia salva' : '📣 Notícia publicada! Todos já veem');
  },
  async chcycle(fd) {
    const g = S.ctx.chCycle, start = fd.get('start'), end = fd.get('end');
    if (!start || !end || end < start) throw new Error('Confira as datas');
    const xs = S.challenges.filter(c => c.start_date === g.start && c.end_date >= todayStr());
    for (const c of xs) await DB.update('challenges', c.id, { start_date: start, end_date: end });
    await refresh(); toast(`✓ ${plural(xs.length, 'desafio')} agora de ${fmtShort(start).slice(0, 5)} a ${fmtShort(end).slice(0, 5)}`); sheetChList();
  },
  async trial(fd) {
    const x = S.ctx.trial, v = k => String(fd.get(k) || '').trim();
    const row = { name: v('name').replace(/\s+/g, ' '), phone: v('phone') || null, trial_date: v('trial_date'), time: v('time') || null, note: v('note') || null, source: v('source') || null };
    row.referrer_id = row.source === 'indicacao' ? v('referrer_id') || null : null;
    if (!row.name) throw new Error('Coloque o nome'); if (!row.trial_date) throw new Error('Escolha o dia');
    if (x) row.member_id = v('member_id') || null;
    if (x?.canceled && (row.trial_date !== x.trial_date || row.time !== x.time)) row.canceled = false; // remarcou
    if (x) await DB.update('trials', x.id, row); else await DB.insert('trials', row);
    closeSheet(); await refresh(); toast(x ? 'Salvo' : `🆕 Aula experimental de ${firstName(row.name)} lançada`);
  },
  async cardio(fd) {
    const c = S.ctx.cardio, o = parseInt(String(fd.get('other') || '').replace(/\D/g, ''), 10), minutes = o > 0 ? o : Number(fd.get('min'));
    if (!(minutes > 0)) throw new Error('Escolha quanto tempo'); if (minutes > 600) throw new Error('Confira os minutos');
    const row = { date: fd.get('date') || todayStr(), minutes, kind: fd.get('kind') || 'outro' };
    if (row.date > todayStr()) throw new Error('Escolha hoje ou um dia que já passou');
    if (c) await DB.update('cardio_logs', c.id, row); else await DB.insert('cardio_logs', { ...row, member_id: S.me.id });
    closeSheet(); await refresh(); toast(c ? 'Salvo' : `🏃 ${hm(minutes)} de cardio lançados. Mandou bem!`);
  },
  async trialmsg(fd) {
    const msg = String(fd.get('msg') || '').trim(); if (!msg) throw new Error('Escreva a mensagem');
    await DB.update('app_settings', 1, { trial_msg: msg === TRIAL_MSG ? null : msg }); closeSheet(); await refresh(); toast('✏️ Mensagem salva');
  },
  async challenge(fd) {
    const { chEdit } = S.ctx, num = k => { const v = String(fd.get(k) || '').replace(',', '.').trim(); return v === '' ? null : Number(v); };
    const row = { title: String(fd.get('title') || '').trim(), emoji: String(fd.get('emoji') || '').trim() || '🎯', unit: fd.get('unit'), goal: num('goal'), start_date: fd.get('start_date'), end_date: fd.get('end_date'), weekday: num('weekday'), load_m: num('load_m'), load_f: num('load_f') };
    if (!row.title) throw new Error('Dê um nome ao desafio'); if (!(row.goal > 0)) throw new Error('Coloque a meta');
    if (!row.start_date || !row.end_date || row.end_date < row.start_date) throw new Error('Confira as datas');
    if (chEdit) await DB.update('challenges', chEdit.id, row); else await DB.insert('challenges', row);
    closeSheet(); await refresh(); toast(chEdit ? 'Desafio salvo' : 'Desafio criado! 🎯 Já aparece para todos');
  },
  async comp(fd) {
    const { comp } = S.ctx, member_id = comp?.member_id || S.ctx.member || fd.get('member_id'); if (!member_id) throw new Error('Escolha o atleta');
    let name = String(fd.get('name') || '').trim().replace(/\s+/g, ' '); if (!name) throw new Error('Escolha ou escreva o nome da competição');
    const sim = comp && compKey(comp.name) === compKey(name) ? null : compSimilar(name);
    if (sim?.same) name = sim.name; // mesmo nome escrito diferente: usa o que já existe
    else if (sim && confirm(`Já existe a competição “${sim.name}”.\n\nÉ a mesma? Toque em OK para usar “${sim.name}” (assim não conta duas vezes).\nToque em Cancelar se for outra competição.`)) name = sim.name;
    const date = fd.get('date'); if (!date) throw new Error('Escolha a data');
    const int = k => { const v = String(fd.get(k) || '').replace(/\D/g, ''); return v ? Number(v) : null; };
    const row = { name, date, format: String(fd.get('format') || '') || null, rating: Number(fd.get('rating')) || null, hard_moves: movesOf(fd, 'hard_moves'), good_moves: movesOf(fd, 'good_moves'), category: String((fd.get('category') === '__outra' ? fd.get('category_other') : fd.get('category')) || '').trim() || null, place: int('place'), total: int('total'), notes: String(fd.get('notes') || '').trim() || null };
    const fut = date > todayStr();
    if (fut) Object.assign(row, { place: null, total: null, rating: null, hard_moves: [], good_moves: [] });
    if (row.place && row.total && row.place > row.total) throw new Error('A colocação não pode ser maior que o total de atletas');
    if (comp) await DB.update('competitions', comp.id, row); else await DB.insert('competitions', { member_id, ...row });
    closeSheet(); await refresh(); toast(fut ? `Bora! Faltam ${daysTo(date)} dias 🔥` : comp ? 'Salvo' : row.place === 1 ? 'Campeão! 🥇 Parabéns!' : row.place && row.place <= 3 ? 'Pódio! 🏆 Parabéns!' : 'Competição registrada! 🏆');
  },
  async skip(fd) {
    const { wod, member, skip } = S.ctx, reason = fd.get('reason'); if (!reason) throw new Error('Escolha o motivo');
    const note = String(fd.get('note') || '').trim() || null;
    const res = S.wod_results.find(r => r.wod_id === wod.id && r.member_id === member);
    if (res && !confirm('Você já lançou score neste treino. Apagar o score e marcar que não fez?')) return;
    if (res) await DB.remove('wod_results', res.id);
    if (skip) await DB.update('wod_skips', skip.id, { reason, note }); else await DB.upsert('wod_skips', { wod_id: wod.id, member_id: member, reason, note }, 'wod_id,member_id');
    closeSheet(); await refresh(); toast(reason === 'descanso' ? 'Anotado! Descanso também é treino 😴' : reason === 'competicao' ? 'Anotado! Boa competição 🏆' : 'Anotado!');
  },
  async wodresult(fd) {
    const { wod, existing } = S.ctx;
    const member_id = S.ctx.member || fd.get('member_id'); if (!member_id) throw new Error('Escolha o aluno');
    const rx = wod.score_type === 'feito' ? (existing ? existing.rx : true) : fd.get('rx') === '1';
    let finished = true, value;
    if (wod.score_type === 'feito') { value = Number(fd.get('fin')) || 0; finished = value !== 2; }
    else if (wod.score_type === 'tempo') {
      finished = fd.get('fin') === '1';
      if (finished) value = readValue('tempo', fd);
      else { value = Number(String(fd.get('reps') || '').trim()); if (!(value > 0)) throw new Error('Informe as repetições feitas'); }
    } else { value = readValue(wod.score_type, fd); if (askFin(wod)) finished = fd.get('fin') !== '0'; }
    const pl = fd.getAll('partner').map(x => String(x).trim()).filter(Boolean), partners = pl.length > 1 ? pl.slice(0, -1).join(', ') + ' e ' + pl[pl.length - 1] : pl[0] || null;
    const opt = k => fd.get(k) ? Number(fd.get(k)) : (existing ? existing[k] ?? null : null);
    const type2 = wod.score2_type || (wod.score_type !== 'feito' && fd.get('s2type')) || null;
    const has2 = type2 && ['s2vh', 's2vm', 's2vs', 's2vr', 's2vx', 's2v'].some(k => String(fd.get(k) ?? '').trim());
    const value2 = has2 ? readValue(type2, fd, 's2') : null, value2_type = has2 && !wod.score2_type ? type2 : null;
    const row = { wod_id: wod.id, member_id, value, rx, finished, partners, notes: String(fd.get('notes') || '').trim() || null, rpe: opt('rpe'), feel: opt('feel'), ...(type2 ? { value2, value2_type } : {}) };
    if (existing) await DB.update('wod_results', existing.id, { value, rx, finished, partners, notes: row.notes, rpe: row.rpe, feel: row.feel, ...(type2 ? { value2, value2_type } : {}) });
    else await DB.upsert('wod_results', row, 'wod_id,member_id');
    const sk = skipOf(wod.id, member_id); if (sk) await DB.remove('wod_skips', sk.id).catch(() => {});
    closeSheet(); await refresh();
    const prevH = sameHistory(wod, member_id).filter(x => x.w.id !== wod.id && x.w.date < wod.date)[0], now = S.wod_results.find(r => r.wod_id === wod.id && r.member_id === member_id);
    const d = prevH && now ? scoreDelta(wod, now, prevH.r) : null;
    if (wod.score_type === 'feito') { toast('Treino marcado como feito ✅'); return; }
    toast(d ? (d.tone === 'up' ? `Score salvo! 🎉 ${d.txt} desde ${fmtShort(prevH.w.date)}` : 'Score salvo! Dia pesado faz parte da evolução 💪') : 'Score salvo');
  },
  async ptper(fd) {
    const pt_from = fd.get('pt_from'), pt_to = fd.get('pt_to'); if (!pt_from || !pt_to) throw new Error('Escolha as datas'); if (pt_to < pt_from) throw new Error('A data final é antes da inicial');
    await DB.update('app_settings', 1, { pt_name: String(fd.get('pt_name') || '').trim() || null, pt_from, pt_to }); S.ptPer = 'periodo'; closeSheet(); await refresh(); toast('Período salvo ✓');
  },
  async member(fd) {
    const m = S.ctx.member;
    const extra = { birth_date: fd.get('birth_date') || null, joined_at: fd.get('joined_at') || null, paid_until: fd.get('paid_until') || null };
    if (m) {
      await DB.update('members', m.id, { name: normName(fd.get('name')), sex: fd.get('sex') || null, phone: String(fd.get('phone') || '').trim() || null, ...extra });
      closeSheet(); await refresh(); toast('Salvo'); return;
    }
    const row = { name: normName(fd.get('name')), email: String(fd.get('email')).trim().toLowerCase(), sex: fd.get('sex') || null, phone: String(fd.get('phone') || '').trim() || null, ...extra };
    const created = await DB.insert('members', row);
    await loadAll(); render(); sheetMember(memById(created.id) || created); toast('Aluno adicionado. Envie o convite!');
  }
};

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const fn = ACT[el.dataset.act]; if (!fn) return;
  if (el.tagName !== 'A') e.preventDefault();
  const before = S.me && el.dataset.act !== 'back' ? navSnap() : null;
  fn(el, e);
  if (before && navKey(before) !== navKey(navSnap())) { NAV.push(before); if (NAV.length > 40) NAV.shift(); try { window.history.pushState({ mc: 1 }, ''); } catch { /* sem histórico: o Voltar do topo continua funcionando */ } render(); }
});
document.addEventListener('change', e => { const el = e.target.closest('[data-change]'); if (el && CHANGE[el.dataset.change]) CHANGE[el.dataset.change](el); });
document.addEventListener('input', e => {
  if (e.target.dataset?.input === 'compname') { compNameUpdate(); return; }
  if (e.target.dataset?.input === 'evofind') { const sel = e.target.parentElement.querySelector('select'), v = e.target.value; if (!sel) return;
    sel.innerHTML = evoOptions(v, normTxt(v) ? '' : S.evoMember); const real = [...sel.options].filter(o => o.value);
    if (real.length === 1) { S.evoMember = real[0].value; render(); } return; }
  if (e.target.dataset?.input === 'cifind') { const q = normTxt(e.target.value); document.querySelectorAll('#sheet .ci-pick-i').forEach(b => { b.style.display = !q || b.dataset.n.includes(q) ? '' : 'none'; }); return; }
  if (e.target.dataset?.input === 'movesum') { movesSum(e.target.closest('details')); return; }
  if (e.target.dataset?.input === 'athfind') { const sel = e.target.closest('form')?.querySelector('[name=member_id]'); if (sel) sel.innerHTML = athOptions(e.target.value, sel.value); return; }
  if (e.target.dataset?.input !== 'load' || !$('#lf')) return;
  const rm1 = Number($('#lf').dataset.rm1) || null, load = Number(String(e.target.value).replace(',', '.')) || null;
  const pct = parseInt(document.querySelector('[name=pct]:checked')?.value || document.querySelector('input[name=pct]')?.value, 10) || null;
  if (!$('#lf')?.dataset.nopct) $('#pctinfo').innerHTML = pctInfo(rm1, load && rm1 && pct && Math.abs(roundLoad(rm1 * pct / 100) - load) < 0.01 ? pct : null, load);
});
document.addEventListener('submit', e => {
  const f = e.target; e.preventDefault();
  const fn = FORM[f.dataset.form] || LOGIN[f.dataset.form]; if (!fn) return;
  const btn = f.querySelector('button:not([type=button])'); if (btn) btn.disabled = true;
  guard(() => fn(new FormData(f), f)).finally(() => { if (btn) btn.disabled = false; });
});

/* ================= login ================= */
let RECOVERY = false;
function loginScreen(mode, msg) {
  const plates = `<img class="login-logo" src="icons/logo.jpg" alt="${esc(GYM)}">`;
  const head = (sub) => `${plates}<h1 class="h1">PRs ${esc(GYM)}</h1><p class="sub">${sub}</p>${msg ? `<div class="invite">${esc(msg)}</div>` : ''}`;
  const email = `<label class="f">E-mail<input name="email" type="email" autocomplete="email" autocapitalize="off" required></label>`;
  const pw = (ac) => `<label class="f">Senha<input name="password" type="password" autocomplete="${ac}" minlength="6" required></label>`;
  let body;
  if (DB.demo) body = `${head('Seus recordes, sua evolução. Esta é uma demonstração com alunos de exemplo.')}
    <div class="list"><button class="btn wide" data-act="demo-admin">Entrar como administrador</button><button class="btn ghost wide" data-act="demo-aluno">Entrar como aluna (Ana)</button></div>`;
  else if (mode === 'signup') body = `${head('Primeiro acesso: use o e-mail que o coach cadastrou e crie uma senha.')}
    <form data-form="signup">${email}${pw('new-password')}<button class="btn wide">Criar minha senha</button></form>
    <button class="link" data-act="to-login">Já tenho senha, quero entrar</button>`;
  else if (mode === 'reset') body = `${head('Vamos enviar um link para você criar uma nova senha.')}
    <form data-form="reset">${email}<button class="btn wide">Enviar link</button></form><button class="link" data-act="to-login">Voltar</button>`;
  else if (mode === 'newpw') body = `${head('Crie sua nova senha.')}<form data-form="newpw">${pw('new-password')}<button class="btn wide">Salvar senha</button></form>`;
  else if (mode === 'setup') body = `${head('Ninguém administra este app ainda. Você será o administrador.')}
    <form data-form="setup"><label class="f">Seu nome<input name="name" required></label><button class="btn wide">Sou o administrador</button></form>
    <button class="link" data-act="logout">Sair</button>`;
  else if (mode === 'claim') body = `${head('Digite o código de convite que o coach te mandou.')}
    <form data-form="claim"><label class="f">Código<input name="code" autocapitalize="characters" autocomplete="off" required style="text-transform:uppercase;letter-spacing:.1em"></label>
    <button class="btn wide">Confirmar</button></form><button class="link" data-act="logout">Sair</button>`;
  else if (mode === 'inactive') body = `${head('Sentimos sua falta! 💛 Seu acesso está pausado. Fale com a administração do ' + GYM + ' para voltar a treinar.')}<button class="btn ghost wide" data-act="logout">Sair</button>`;
  else body = `${head('Seus recordes, sua evolução.')}
    <form data-form="login">${email}${pw('current-password')}<button class="btn wide">Entrar</button></form>
    <div class="row" style="justify-content:space-between"><button class="link" data-act="to-signup">Primeiro acesso</button><button class="link" data-act="to-reset">Esqueci a senha</button></div>`;
  $('#app').innerHTML = `${DEMO ? '<div class="demo">Modo demonstração · dados de exemplo</div>' : ''}<div class="login"><div class="login-in">${body}</div></div>`;
}
Object.assign(ACT, {
  'to-login': () => loginScreen('login'), 'to-signup': () => loginScreen('signup'), 'to-reset': () => loginScreen('reset'),
  'demo-admin': () => guard(async () => { await DB.demoLogin('admin'); await afterLogin(); }),
  'demo-aluno': () => guard(async () => { await DB.demoLogin('aluno'); await afterLogin(); })
});
let pendingCode = '';
const LOGIN = {
  async login(fd) { await DB.signIn(String(fd.get('email')).trim(), fd.get('password')); await afterLogin(); },
  async signup(fd) {
    const email = String(fd.get('email')).trim().toLowerCase();
    let has;
    try { has = await DB.signUp(email, fd.get('password')); }
    catch (err) { if (/já tem conta/.test(err.message)) { await DB.signIn(email, fd.get('password')); has = true; } else throw err; }
    if (!has) { loginScreen('login', 'Enviamos um link de confirmação para o seu e-mail. Confirme e depois entre aqui.'); return; }
    await afterLogin();
  },
  async reset(fd) { await DB.resetPw(String(fd.get('email')).trim()); loginScreen('login', 'Se o e-mail estiver cadastrado, você vai receber um link para criar uma nova senha.'); },
  async newpw(fd) { await DB.updatePw(fd.get('password')); RECOVERY = false; toast('Senha alterada'); await afterLogin(); },
  async setup(fd) { await DB.rpc('claim_admin', { p_name: normName(fd.get('name')) }); await afterLogin(); },
  async claim(fd) { pendingCode = String(fd.get('code')).trim(); await DB.rpc('claim_member', { p_code: pendingCode }); await afterLogin(); }
};

async function afterLogin() {
  if (RECOVERY) return loginScreen('newpw');
  const me = await DB.me();
  if (!me) {
    const hasAdmin = DB.demo ? true : await DB.rpc('admin_exists');
    return loginScreen(hasAdmin ? 'claim' : 'setup');
  }
  if (!me.active) return loginScreen('inactive');
  S.me = me;
  await loadAll();
  S.me = S.members.find(m => m.id === me.id) || me;
  await loadCoachPhone();
  touchSeen();
  if (location.hash === '#checkin') { S.tab = 'checkin'; window.history.replaceState(null, '', location.pathname + location.search); }
  if (location.hash === '#avaliacao') { S.tab = 'evo'; S.evoMode = 'corpo'; window.history.replaceState(null, '', location.pathname + location.search); }
  if (location.hash === '#desafios') { if (coach()) { S.tab = 'wod'; S.view = { name: 'chadmin' }; S.chMode = 'hist'; } window.history.replaceState(null, '', location.pathname + location.search); }
  render();
  payModal();
  pushCheck();
  setTimeout(yrAuto, 1200);
  coachPoll();
}
/** Coach com o app aberto: a cada 15 s confere se algum aluno tocou em "Fiz!" e já mostra para confirmar. */
function coachPoll() {
  clearInterval(coachPoll.t);
  coachPoll.t = setInterval(async () => {
    if (!S.me?.is_admin || !coach() || document.hidden || !S.challenges.length) return;
    let es; try { es = await DB.all('challenge_entries'); } catch { return; }
    const old = new Set(S.challenge_entries.map(e => e.id)), fresh = es.filter(e => e.status === 'pending' && !old.has(e.id));
    if (!fresh.length) return;
    S.challenge_entries = es;
    const e = fresh[0], c = S.challenges.find(x => x.id === e.challenge_id);
    toast(`🙋 ${fName(memById(e.member_id)?.name)} disse que fez ${nf(e.amount)} ${c ? chU(c) + ' de ' + c.title.toLowerCase() : ''}${fresh.length > 1 ? ` (+${fresh.length - 1})` : ''}`);
    if (S.ctx?.val) sheetChValidate(); else if ($('#sheet').hidden) render();
  }, 15000);
}

/** Janela grande ao abrir o app: 3 dias antes do vencimento, no dia e depois de vencido. Só fecha tocando em "Entendi". */
const MODAL_DAYS = 2;
function payModal() {
  if (!S.me || S.me.is_admin) return;
  const p = payInfo(S.me); if (p.st === 'free' || (p.st !== 'late' && p.days > MODAL_DAYS)) return;
  const due = fmtShort(p.due).slice(0, 5);
  const [icon, title, text] = p.st === 'late'
    ? ['⚠️', `Sua mensalidade venceu dia ${due}`, 'O treino do dia e o check-in estão bloqueados. Entre em contato com a administração para regularizar.']
    : p.days === 0 ? ['💳', 'Sua mensalidade vence hoje', 'Faça o pagamento hoje para não perder o acesso ao treino e ao check-in.']
    : p.days === 1 ? ['💳', 'Sua mensalidade vence amanhã', `Vence dia ${due}. Faça o pagamento para não perder o acesso ao treino e ao check-in.`]
    : ['💳', `Sua mensalidade vence dia ${due}`, `Faltam ${plural(p.days, 'dia')}. Faça o pagamento para não perder o acesso ao treino e ao check-in.`];
  const fullText = fee() ? `${feeLine()} ${text}` : text;
  document.querySelector('.pay-modal')?.remove();
  const el = document.createElement('div');
  el.className = 'pay-modal' + (p.st === 'late' ? ' late' : '');
  el.setAttribute('role', 'alertdialog'); el.setAttribute('aria-modal', 'true');
  const wl = p.st === 'late' ? waLink({ phone: S.coachPhone }, `Oi! Aqui é ${S.me.name}. Já paguei minha mensalidade do ${GYM}${fee() ? ` (${feeTxt()})` : ''}. Segue o comprovante de pagamento:`) : '';
  el.innerHTML = `<div class="pay-modal-card"><div class="pm-icon">${icon}</div><h2 class="h2">${esc(title)}</h2><p>${esc(fullText)}</p>${wl ? `<a class="btn wide wa" style="margin-bottom:10px" href="${esc(wl)}" target="_blank" rel="noopener">📎 Já paguei: enviar comprovante</a>` : ''}<button class="btn wide${wl ? ' ghost' : ''}" data-act="modal-ok">Entendi</button></div>`;
  document.body.appendChild(el);
}

async function boot() {
  if (DB.onRecovery) DB.onRecovery(() => { RECOVERY = true; loginScreen('newpw'); });
  try {
    const s = await DB.session();
    if (s) await afterLogin(); else if (!RECOVERY) loginScreen('login');
  } catch (err) { loginScreen('login', err.message); }
}
boot();
// Se o app ficou aberto e virou 23h (ou o dia), recarrega os dados ao voltar para ele, para mostrar o treino liberado.
/** Registra que a pessoa abriu o app (no máximo 1 vez por hora). */
let lastTouch = 0;
function touchSeen() { if (!S.me || Date.now() - lastTouch < 6e5) return; lastTouch = Date.now(); DB.rpc('touch_seen').catch(() => { lastTouch = 0; }); }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') touchSeen(); });
function releaseKey() { return todayStr() + (new Date().getHours() >= RELEASE_HOUR ? '+' : ''); }
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && S.me && S.loadedKey && S.loadedKey !== releaseKey() && $('#sheet').hidden) refresh().catch(() => {});
});

// Atualização: sempre que abrir o app, procura versão nova; se achar, recarrega sozinho uma vez.
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  const hadSW = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadSW && !reloaded) { reloaded = true; location.reload(); } });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
    reg.update().catch(() => {});
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  }).catch(() => {});
}
}
