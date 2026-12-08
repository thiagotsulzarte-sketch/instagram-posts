{
'use strict';

/* ================= básico ================= */
const CFG = window.MYCROSS_CONFIG || {};
const GYM = CFG.gymName || 'MyCross';
const DEMO = !CFG.supabaseUrl || !CFG.supabaseKey || new URLSearchParams(location.search).has('demo');
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const pad2 = n => String(n).padStart(2, '0');
const dstr = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const todayStr = () => dstr(new Date());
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
  metros: { label: 'Distância (m)', suf: 'm', lower: false }
};
const CAT_ORDER = ['Levantamento', 'Ginástica', 'Cardio', 'Benchmark (Girls)', 'Hero WOD'];

function fmtVal(unit, v) {
  if (v == null || isNaN(v)) return '–';
  v = Number(v);
  if (unit === 'tempo') {
    v = Math.round(v);
    const h = Math.floor(v / 3600), m = Math.floor(v % 3600 / 60), s = v % 60;
    return h ? `${h}:${pad2(m)}:${pad2(s)}` : `${m}:${pad2(s)}`;
  }
  if (unit === 'rounds') { const r = Math.floor(v / 1000), x = Math.round(v % 1000); return x ? `${r}+${x}` : `${r}`; }
  return v.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
}
function unitSuf(unit, v) {
  if (unit === 'rounds') return 'rounds';
  if (unit === 'tempo') return 'min';
  return UNITS[unit]?.suf || '';
}
const fmtFull = (unit, v) => { const s = unitSuf(unit, v); return unit === 'tempo' ? fmtVal(unit, v) : `${fmtVal(unit, v)} ${s}`; };
const isBetter = (unit, a, b) => UNITS[unit]?.lower ? a < b : a > b;
function deltaTxt(unit, a, b) {
  if (unit === 'rounds') return '';
  const up = isBetter(unit, a, b), d = Math.abs(a - b);
  const sign = unit === 'tempo' ? (up ? '−' : '+') : (up ? '+' : '−');
  return sign + (unit === 'tempo' ? fmtVal('tempo', d) : `${fmtVal(unit, d)} ${UNITS[unit].suf}`);
}
function trend(unit, cur, prev) {
  if (prev == null) return { k: 'eq', t: '1ª marca' };
  if (Number(cur) === Number(prev)) return { k: 'eq', t: 'Igual' };
  const up = isBetter(unit, cur, prev);
  return { k: up ? 'up' : 'down', t: `${up ? '▲ Superou' : '▼ Regrediu'} ${deltaTxt(unit, cur, prev)}`.trim() };
}
const pill = (k, t) => `<span class="pill ${k}">${esc(t)}</span>`;

function valueFields(unit, v) {
  if (unit === 'tempo') {
    const m = v != null ? Math.floor(v / 60) : '', s = v != null ? Math.round(v % 60) : '';
    return `<div class="two"><label class="f">Minutos<input name="vm" inputmode="numeric" pattern="[0-9]*" value="${m}" required></label>
      <label class="f">Segundos<input name="vs" inputmode="numeric" pattern="[0-9]*" value="${s}" placeholder="0"></label></div>`;
  }
  if (unit === 'rounds') {
    const r = v != null ? Math.floor(v / 1000) : '', x = v != null ? Math.round(v % 1000) : '';
    return `<div class="two"><label class="f">Rounds<input name="vr" inputmode="numeric" pattern="[0-9]*" value="${r}" required></label>
      <label class="f">Reps a mais<input name="vx" inputmode="numeric" pattern="[0-9]*" value="${x}" placeholder="0"></label></div>`;
  }
  const lab = { kg: 'Carga (kg)', reps: 'Repetições', metros: 'Metros' }[unit] || 'Valor';
  return `<label class="f">${lab}<input name="v" inputmode="decimal" value="${v != null ? String(v).replace('.', ',') : ''}" required></label>`;
}
function readValue(unit, fd) {
  const n = k => { const s = String(fd.get(k) ?? '').trim().replace(',', '.'); return s === '' ? 0 : Number(s); };
  let v;
  if (unit === 'tempo') { if (n('vs') >= 60) throw new Error('Segundos vão de 0 a 59'); v = n('vm') * 60 + n('vs'); }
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
    async upsert(t, row, on) { return chk(await sb.from(t).upsert(row, { onConflict: on }).select().single()); }
  };
}

/* ================= banco: demonstração ================= */
const MOVES = `Back Squat|Levantamento|kg;Front Squat|Levantamento|kg;Overhead Squat|Levantamento|kg;Deadlift|Levantamento|kg;Sumo Deadlift|Levantamento|kg;Clean|Levantamento|kg;Power Clean|Levantamento|kg;Squat Clean|Levantamento|kg;Hang Clean|Levantamento|kg;Hang Power Clean|Levantamento|kg;Clean and Jerk|Levantamento|kg;Snatch|Levantamento|kg;Power Snatch|Levantamento|kg;Squat Snatch|Levantamento|kg;Hang Snatch|Levantamento|kg;Hang Power Snatch|Levantamento|kg;Shoulder Press|Levantamento|kg;Push Press|Levantamento|kg;Push Jerk|Levantamento|kg;Split Jerk|Levantamento|kg;Bench Press|Levantamento|kg;Thruster|Levantamento|kg;Cluster|Levantamento|kg;Pull-up (máx. reps)|Ginástica|reps;Strict Pull-up (máx. reps)|Ginástica|reps;Chest to Bar (máx. reps)|Ginástica|reps;Bar Muscle-up (máx. reps)|Ginástica|reps;Ring Muscle-up (máx. reps)|Ginástica|reps;Toes to Bar (máx. reps)|Ginástica|reps;Handstand Push-up (máx. reps)|Ginástica|reps;Strict HSPU (máx. reps)|Ginástica|reps;Double Under (máx. reps)|Ginástica|reps;Handstand Walk|Ginástica|metros;Wall Ball (máx. reps)|Ginástica|reps;Remo 500 m|Cardio|tempo;Remo 1000 m|Cardio|tempo;Remo 2000 m|Cardio|tempo;Corrida 400 m|Cardio|tempo;Corrida 1 km|Cardio|tempo;Corrida 5 km|Cardio|tempo;Ski 1000 m|Cardio|tempo;Bike 50 cal|Cardio|tempo;Fran|Benchmark (Girls)|tempo;Grace|Benchmark (Girls)|tempo;Isabel|Benchmark (Girls)|tempo;Diane|Benchmark (Girls)|tempo;Elizabeth|Benchmark (Girls)|tempo;Helen|Benchmark (Girls)|tempo;Karen|Benchmark (Girls)|tempo;Annie|Benchmark (Girls)|tempo;Jackie|Benchmark (Girls)|tempo;Nancy|Benchmark (Girls)|tempo;Amanda|Benchmark (Girls)|tempo;Linda|Benchmark (Girls)|tempo;Eva|Benchmark (Girls)|tempo;Kelly|Benchmark (Girls)|tempo;Cindy|Benchmark (Girls)|rounds;Mary|Benchmark (Girls)|rounds;Chelsea|Benchmark (Girls)|rounds;Murph|Hero WOD|tempo;DT|Hero WOD|tempo;JT|Hero WOD|tempo;Michael|Hero WOD|tempo;Randy|Hero WOD|tempo;Kalsu|Hero WOD|tempo;Bull|Hero WOD|tempo;Loredo|Hero WOD|tempo;Nate|Hero WOD|rounds;Badger|Hero WOD|tempo`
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
  const members = people.map((p, i) => ({ id: 'm' + i, name: p[0], email: p[1], sex: p[2], is_admin: !!p[3], active: true, user_id: p[4] ? null : 'u' + i, invite_code: newCode(), created_at: '2026-01-05' }));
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
  const wods = [
    { id: 'w0', date: addDays(-1), title: 'Thruster + Burpee', description: 'For time · 21-15-9\nThruster 43/30 kg\nBar-facing burpee', score_type: 'tempo', cap_minutes: 10 },
    { id: 'w1', date: addDays(-3), title: 'AMRAP 15', description: 'AMRAP 15 min\n5 Pull-up\n10 Push-up\n15 Air squat', score_type: 'rounds', cap_minutes: 15 },
    { id: 'w2', date: addDays(-5), title: 'Força: Front Squat 3RM', description: 'Encontre a carga máxima para 3 repetições de Front Squat.', score_type: 'kg', cap_minutes: null }
  ];
  const wod_results = [];
  members.filter(m => m.user_id).forEach(m => {
    const fin = m.id === 'm1' ? true : rnd() > 0.3, rx = m.id === 'm1' ? true : rnd() > 0.35;
    wod_results.push({ id: 'wr' + wod_results.length, wod_id: 'w0', member_id: m.id, rx, finished: fin, value: fin ? (m.id === 'm1' ? 512 : 420 + Math.round(rnd() * 170)) : 120 + Math.round(rnd() * 40), notes: '' });
    if (m.id === 'm1' || rnd() > 0.2) wod_results.push({ id: 'wr' + wod_results.length, wod_id: 'w1', member_id: m.id, rx, finished: true, value: (m.id === 'm1' ? 14 : 11 + Math.floor(rnd() * 8)) * 1000 + Math.floor(rnd() * 30), notes: '' });
    if (m.id !== 'm1' && rnd() > 0.3) wod_results.push({ id: 'wr' + wod_results.length, wod_id: 'w2', member_id: m.id, rx: true, finished: true, value: Math.round((m.sex === 'F' ? 55 : 85) * (0.85 + rnd() * 0.3)), notes: '' });
  });
  return { members, movements, pr_events, pr_results, wods, wod_results };
}

function demoBackend() {
  const D = buildDemo();
  let meId = null, n = 1000;
  const vis = t => {
    const me = D.members.find(m => m.id === meId);
    if (!me) return [];
    if (me.is_admin) return D[t];
    if (t === 'members') return D.members.filter(m => m.id === meId);
    if (t === 'pr_results' || t === 'wod_results') return D[t].filter(r => r.member_id === meId);
    return D[t];
  };
  const defaults = { members: () => ({ is_admin: false, active: true, user_id: null, invite_code: newCode() }), wod_results: () => ({ rx: true, finished: true }) };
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
      D[t] = D[t].filter(x => x.id !== id);
      if (t === 'pr_events') D.pr_results = D.pr_results.filter(r => r.event_id !== id);
      if (t === 'wods') D.wod_results = D.wod_results.filter(r => r.wod_id !== id);
      if (t === 'members') { D.pr_results = D.pr_results.filter(r => r.member_id !== id); D.wod_results = D.wod_results.filter(r => r.member_id !== id); }
    },
    async upsert(t, row, on) {
      const ks = on.split(','), ex = D[t].find(x => ks.every(k => x[k] === row[k]));
      if (ex) { Object.assign(ex, row); return { ...ex }; }
      return this.insert(t, row);
    },
    async rpc(fn, a) {
      if (fn === 'reset_member_access') { const m = D.members.find(x => x.id === a.p_member); m.invite_code = newCode(); m.user_id = null; return m.invite_code; }
      return null;
    }
  };
}

const DB = DEMO ? demoBackend() : supaBackend();

/* ================= estado ================= */
const S = { me: null, members: [], movements: [], pr_events: [], pr_results: [], wods: [], wod_results: [],
  tab: 'prs', view: null, prMode: 'dias', rankMov: '', sex: '', evoMember: '', ctx: null };
const TABLES = ['members', 'movements', 'pr_events', 'pr_results', 'wods', 'wod_results'];
const isAdmin = () => !!S.me?.is_admin;
const movById = id => S.movements.find(m => m.id === id);
const memById = id => S.members.find(m => m.id === id);
const evById = id => S.pr_events.find(e => e.id === id);
const wodById = id => S.wods.find(w => w.id === id);
const sortVals = unit => (a, b) => UNITS[unit].lower ? a.value - b.value : b.value - a.value;

async function loadAll() {
  const res = await Promise.all(TABLES.map(t => DB.all(t)));
  TABLES.forEach((t, i) => { S[t] = res[i]; });
  S.members.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

/** Histórico de um aluno num movimento, em ordem de data. */
/** Resultado pode vir de um dia de PR marcado pelo coach (event_id) ou ser um PR lançado pelo aluno (movement_id + date). */
const resMov = r => r.event_id ? evById(r.event_id)?.movement_id : r.movement_id;
const resDate = r => r.event_id ? evById(r.event_id)?.date : r.date;
function history(memberId, movId) {
  return S.pr_results
    .filter(r => r.member_id === memberId && resMov(r) === movId && resDate(r))
    .map(r => ({ ...r, date: resDate(r) }))
    .sort((a, b) => a.date.localeCompare(b.date) || String(a.created_at).localeCompare(String(b.created_at)));
}
function bestOf(unit, rows) { return rows.reduce((b, r) => (b == null || isBetter(unit, r.value, b.value)) ? r : b, null); }

/* ================= ícones ================= */
const IC = {
  prs: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2 12h20"/><rect x="5" y="6" width="3" height="12" rx="1"/><rect x="16" y="6" width="3" height="12" rx="1"/><path d="M3 9v6M21 9v6"/></svg>',
  evo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 20h18"/><path d="M4 16l5-5 4 3 7-8"/><path d="M15 6h5v5"/></svg>',
  wod: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="4" y="4" width="16" height="17" rx="2"/><path d="M9 2h6v4H9zM8 11h8M8 15h5"/></svg>',
  alunos: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5"/><circle cx="17" cy="9" r="2.5"/><path d="M17 14c2.4 0 4 1.6 4.6 4.5"/></svg>',
  conta: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="9" r="4"/><path d="M4 21c1-4 4.2-6 8-6s7 2 8 6"/></svg>'
};

/* ================= telas principais ================= */
function render() {
  const tabs = [['prs', 'PRs'], ['evo', 'Evolução'], ['wod', 'Treinos']].concat(isAdmin() ? [['alunos', 'Alunos']] : []).concat([['conta', 'Conta']]);
  $('#app').innerHTML = `${DEMO ? '<div class="demo">Modo demonstração · dados de exemplo</div>' : ''}
  <header class="top"><div class="top-in"><div class="brand"><img src="icons/logo.jpg" alt=""><span><b>MY</b>CROSS<small>PRs</small></span></div>
    <div class="who">${esc(firstName(S.me.name))}<br>${isAdmin() ? 'Administrador' : 'Aluno'}</div></div></header>
  <main class="main">${view()}</main>
  <nav class="tabs"><div class="tabs-in">${tabs.map(([k, l]) => `<button class="tab${S.tab === k ? ' on' : ''}" data-act="tab" data-k="${k}">${IC[k]}${l}</button>`).join('')}</div></nav>`;
  mountChart();
}

function view() {
  const v = S.view;
  if (v?.name === 'event') return eventView(v.id);
  if (v?.name === 'movement') return movementView(v.member, v.mov);
  if (v?.name === 'wod') return wodView(v.id);
  return ({ prs: prsView, evo: evoView, wod: wodsView, alunos: alunosView, conta: contaView }[S.tab] || prsView)();
}

const seg = (key, opts) => `<div class="seg">${opts.map(([v, l]) => `<button class="${S[key] === v ? 'on' : ''}" data-act="set" data-k="${key}" data-v="${v}">${l}</button>`).join('')}</div>`;
const sexChips = () => `<div class="chips">${[['', 'Todos'], ['M', 'Masculino'], ['F', 'Feminino']].map(([v, l]) => `<button class="chip${S.sex === v ? ' on' : ''}" data-act="set" data-k="sex" data-v="${v}">${l}</button>`).join('')}</div>`;
const back = () => `<button class="back" data-act="back">‹ Voltar</button>`;
const sexOk = memberId => !S.sex || memById(memberId)?.sex === S.sex;

/* ---- PRs ---- */
function prsView() {
  const admin = isAdmin();
  let h = `<div class="row"><h1 class="h1">PRs</h1><span class="spacer"></span>${admin ? '<button class="btn sm" data-act="new-event">+ Marcar PR</button>' : ''}</div>`;
  if (admin) h += seg('prMode', [['dias', 'Dias de PR'], ['ranking', 'Ranking']]);
  if (admin && S.prMode === 'ranking') return h + rankingView();
  h += `<p class="sub">${admin ? 'Escolha o movimento e a data. Cada aluno lança o próprio resultado.' : 'Toque num PR para lançar ou corrigir o seu resultado.'}</p>`;
  if (!S.pr_events.length) return h + `<div class="empty">${admin ? 'Nenhum PR marcado ainda. Toque em “+ Marcar PR”.' : 'O coach ainda não marcou nenhum PR.'}</div>`;
  const t = todayStr();
  const next = S.pr_events.filter(e => e.date > t).sort((a, b) => a.date.localeCompare(b.date));
  const past = S.pr_events.filter(e => e.date <= t).sort((a, b) => b.date.localeCompare(a.date));
  const card = e => {
    const mv = movById(e.movement_id); if (!mv) return '';
    const rs = S.pr_results.filter(r => r.event_id === e.id);
    let right;
    if (admin) {
      const b = bestOf(mv.unit, rs);
      right = b ? `<div class="num">${fmtVal(mv.unit, b.value)}</div><div class="small">${rs.length} resultado${rs.length > 1 ? 's' : ''}</div>` : '<span class="small">sem resultados</span>';
    } else {
      const mine = rs.find(r => r.member_id === S.me.id);
      right = mine ? `<div class="num">${fmtVal(mv.unit, mine.value)}</div><div class="small">${esc(unitSuf(mv.unit))}</div>` : pill('blue', 'Lançar');
    }
    return `<button class="card" data-act="open-event" data-id="${esc(e.id)}">${dayBadge(e.date, e.date > t)}
      <div class="card-main"><div class="card-t">${esc(mv.name)}</div><div class="card-s">${esc(mv.category)}${e.notes ? ' · ' + esc(e.notes) : ''}</div></div>
      <div class="card-v">${right}</div></button>`;
  };
  if (next.length) h += `<div class="group">Próximos</div><div class="list">${next.map(card).join('')}</div>`;
  if (past.length) h += `<div class="group">Realizados</div><div class="list">${past.map(card).join('')}</div>`;
  return h;
}

function rankingRows(rows, unit, clickAct) {
  if (!rows.length) return '<div class="empty">Ninguém lançou resultado ainda.</div>';
  return `<div>${rows.map((r, i) => `<div class="rank"><div class="pos">${i + 1}</div>
    <button data-act="${clickAct}" data-id="${esc(r.id)}" data-member="${esc(r.member_id)}"><div class="card-t">${esc(memById(r.member_id)?.name || '—')}</div><div class="card-s">${r.sub || ''}</div></button>
    <div class="num">${fmtVal(unit, r.value)} <span class="small">${esc(unit === 'tempo' ? '' : unitSuf(unit))}</span></div></div>`).join('')}</div>`;
}

function rankingView() {
  const used = [...new Set(S.pr_results.map(resMov).filter(Boolean))].map(movById).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  if (!used.length) return '<div class="empty">O ranking aparece quando houver resultados lançados.</div>';
  if (!used.some(m => m.id === S.rankMov)) S.rankMov = used[0].id;
  const mv = movById(S.rankMov);
  const rows = S.members.filter(m => sexOk(m.id)).map(m => {
    const hs = history(m.id, mv.id); const b = bestOf(mv.unit, hs);
    return b && { ...b, sub: `em ${fmtShort(b.date)} · ${hs.length} tentativa${hs.length > 1 ? 's' : ''}` };
  }).filter(Boolean).sort(sortVals(mv.unit));
  return `<label class="f">Movimento<select data-change="rankMov">${used.map(m => `<option value="${esc(m.id)}"${m.id === mv.id ? ' selected' : ''}>${esc(m.name)}</option>`).join('')}</select></label>
    ${sexChips()}<p class="small">Melhor marca de cada aluno em todos os PRs de ${esc(mv.name)}. Toque no nome para ver a evolução.</p>
    ${rankingRows(rows, mv.unit, 'rank-evo')}`;
}

function eventView(id) {
  const e = evById(id); if (!e) { S.view = null; return prsView(); }
  const mv = movById(e.movement_id);
  const rows = S.pr_results.filter(r => r.event_id === id && sexOk(r.member_id)).map(r => {
    const hs = history(r.member_id, mv.id), i = hs.findIndex(x => x.id === r.id), tr = trend(mv.unit, r.value, i > 0 ? hs[i - 1].value : null);
    return { ...r, sub: pill(tr.k, tr.t) };
  }).sort(sortVals(mv.unit));
  return `${back()}<h1 class="h1">${esc(mv.name)}</h1><p class="sub">${fmtDate(e.date)}${e.notes ? ' · ' + esc(e.notes) : ''}</p>
    <div class="row" style="margin-bottom:16px"><button class="btn sm" data-act="admin-result" data-id="${esc(id)}">+ Lançar para aluno</button>
    <button class="btn sm ghost" data-act="edit-event" data-id="${esc(id)}">Editar</button></div>
    ${sexChips()}${rankingRows(rows, mv.unit, 'edit-result')}`;
}

/* ---- Evolução ---- */
function evoTarget() {
  if (!isAdmin()) return S.me.id;
  if (!memById(S.evoMember)) S.evoMember = (S.members.find(m => !m.is_admin) || S.me).id;
  return S.evoMember;
}

function evoView() {
  const mid = evoTarget(), admin = isAdmin();
  let h = `<div class="row"><h1 class="h1">Evolução</h1><span class="spacer"></span><button class="btn sm" data-act="add-old" data-member="${esc(mid)}">+ Adicionar PR</button></div>`;
  if (admin) h += `<label class="f">Aluno<select data-change="evoMember">${S.members.map(m => `<option value="${esc(m.id)}"${m.id === mid ? ' selected' : ''}>${esc(m.name)}</option>`).join('')}</select></label>`;
  else h += '<p class="sub">Seus recordes e como você está evoluindo. Já tem PRs de antes? Toque em “+ Adicionar PR” e coloque a data em que fez. Só você vê esses números.</p>';
  const mine = S.pr_results.filter(r => r.member_id === mid);
  const movIds = [...new Set(mine.map(resMov).filter(Boolean))].filter(movById);
  let records = 0;
  const groups = movIds.map(id => {
    const mv = movById(id), hs = history(mid, id);
    let best = null; hs.forEach((r, i) => { if (i > 0 && isBetter(mv.unit, r.value, best)) records++; if (best == null || isBetter(mv.unit, r.value, best)) best = r.value; });
    const last = hs[hs.length - 1], prev = hs[hs.length - 2];
    return { mv, hs, best, last, tr: trend(mv.unit, last.value, prev?.value) };
  }).sort((a, b) => b.last.date.localeCompare(a.last.date));
  const wr = S.wod_results.filter(r => r.member_id === mid).length;
  h += `<div class="stats"><div class="stat"><div class="num">${mine.length}</div><div class="small">PRs lançados</div></div>
    <div class="stat"><div class="num">${records}</div><div class="small">Recordes batidos</div></div>
    <div class="stat"><div class="num">${movIds.length}</div><div class="small">Movimentos</div></div>
    <div class="stat"><div class="num">${wr}</div><div class="small">Treinos lançados</div></div></div>`;
  if (!groups.length) return h + `<div class="empty">${admin ? 'Este aluno ainda não lançou PRs.' : 'Você ainda não lançou nenhum PR. Toque em “+ Adicionar PR” para lançar os PRs que você já tem.'}</div>`;
  h += `<div class="group">Por movimento</div><div class="list">${groups.map(g => `<button class="card" data-act="open-mov" data-mov="${esc(g.mv.id)}" data-member="${esc(mid)}">
    <div class="card-main"><div class="card-t">${esc(g.mv.name)}</div><div class="card-s">${g.hs.length} tentativa${g.hs.length > 1 ? 's' : ''} · última em ${fmtShort(g.last.date)}</div>
    <div style="margin-top:6px">${pill(g.tr.k, g.tr.t)}</div></div>
    ${spark(g.mv.unit, g.hs)}<div class="card-v"><div class="small">Recorde</div><div class="num">${fmtVal(g.mv.unit, g.best)}</div><div class="small">${esc(g.mv.unit === 'tempo' ? '' : unitSuf(g.mv.unit))}</div></div></button>`).join('')}</div>`;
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
function movementView(mid, movId) {
  const mv = movById(movId), m = memById(mid);
  if (!mv || !m) { S.view = null; return evoView(); }
  const hs = history(mid, movId);
  if (!hs.length) { S.view = null; return evoView(); }
  const lower = UNITS[mv.unit].lower;
  const best = bestOf(mv.unit, hs), worst = hs.reduce((w, r) => isBetter(mv.unit, w.value, r.value) ? r : w, hs[0]);
  const first = hs[0], last = hs[hs.length - 1], prev = hs[hs.length - 2];
  const evo = hs.length > 1 ? trend(mv.unit, last.value, first.value) : null;
  const lastTr = trend(mv.unit, last.value, prev?.value);
  CHART = { unit: mv.unit, pts: hs };
  let run = null;
  const rows = hs.map((r, i) => {
    const tr = trend(mv.unit, r.value, i ? hs[i - 1].value : null);
    const rec = run == null || isBetter(mv.unit, r.value, run); if (rec) run = r.value;
    return `<button class="attempt" data-act="edit-attempt" data-id="${esc(r.id)}"><div class="small" style="white-space:nowrap">${fmtShort(r.date)}<br>${r.event_id ? 'PR do box' : 'lançado à parte'}</div>
      <div class="row" style="gap:6px">${pill(tr.k, tr.t)}${rec && i ? pill('gold', 'Recorde') : ''}</div>
      <div class="num">${esc(fmtFull(mv.unit, r.value))}</div></button>`;
  }).reverse().join('');
  return `${back()}<h1 class="h1">${esc(mv.name)}</h1><p class="sub">${isAdmin() ? esc(m.name) + ' · ' : ''}${esc(mv.category)}</p>
    <div class="hero"><div class="small">${lower ? 'Melhor tempo' : 'Recorde'}</div>
      <div class="big num">${fmtVal(mv.unit, best.value)}<small>${esc(mv.unit === 'tempo' ? 'min' : unitSuf(mv.unit))}</small></div>
      <div class="small">em ${fmtDate(best.date)}</div></div>
    <div class="stats">
      <div class="stat"><div class="small">${lower ? 'Melhor tempo' : 'Maior'}</div><div class="num">${esc(fmtFull(mv.unit, best.value))}</div></div>
      <div class="stat"><div class="small">${lower ? 'Pior tempo' : 'Menor'}</div><div class="num">${esc(fmtFull(mv.unit, worst.value))}</div></div>
      <div class="stat"><div class="small">Tentativas</div><div class="num">${hs.length}</div></div>
      <div class="stat"><div class="small">Desde a 1ª (${fmtShort(first.date)})</div><div class="num" style="color:var(--${evo ? (evo.k === 'up' ? 'up' : evo.k === 'down' ? 'down' : 'muted') : 'muted'})">${evo ? esc(evo.k === 'eq' ? 'Igual' : (deltaTxt(mv.unit, last.value, first.value) || (evo.k === 'up' ? '▲' : '▼'))) : '–'}</div></div>
    </div>
    <div class="row" style="margin:0 0 12px"><span>Última vez: ${pill(lastTr.k, lastTr.t)}</span><span class="spacer"></span><button class="btn sm ghost" data-act="add-old" data-member="${esc(mid)}" data-mov="${esc(movId)}">+ Adicionar marca</button></div>
    <div class="fig" id="chart" role="img" aria-label="Gráfico de evolução"></div>
    <div class="group">Todas as tentativas</div>${rows}`;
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
const SCORE_TYPES = { tempo: 'For time', rounds: 'AMRAP (rounds + reps)', reps: 'Repetições', kg: 'Carga (kg)' };
function wodScore(w, r) {
  if (w.score_type === 'tempo' && !r.finished) return { v: `${fmtVal('reps', r.value)}`, u: 'reps · cap' };
  return { v: fmtVal(w.score_type, r.value), u: w.score_type === 'tempo' ? 'min' : unitSuf(w.score_type) };
}
function wodSort(w) {
  return (a, b) => (b.rx - a.rx) || (w.score_type === 'tempo' ? ((b.finished - a.finished) || (a.finished ? a.value - b.value : b.value - a.value)) : b.value - a.value);
}
function wodsView() {
  const admin = isAdmin(), t = todayStr();
  let h = `<div class="row"><h1 class="h1">Treinos</h1><span class="spacer"></span>${admin ? '<button class="btn sm" data-act="new-wod">+ Novo treino</button>' : ''}</div>
    <p class="sub">${admin ? 'Cadastre o treino do dia. Quem quiser lança o score: RX ou Scaled, se fechou no cap.' : 'Lance seu score do treino: RX ou Scaled, e se fechou dentro do time cap.'}</p>`;
  if (!admin) {
    const mine = S.wod_results.filter(r => r.member_id === S.me.id);
    const timed = mine.filter(r => wodById(r.wod_id)?.score_type === 'tempo');
    h += `<div class="stats"><div class="stat"><div class="num">${mine.length}</div><div class="small">Treinos lançados</div></div>
      <div class="stat"><div class="num">${timed.filter(r => r.finished).length}/${timed.length}</div><div class="small">Fechou no cap</div></div>
      <div class="stat"><div class="num">${mine.filter(r => r.rx).length}</div><div class="small">Feitos RX</div></div></div>`;
  }
  if (!S.wods.length) return h + `<div class="empty">${admin ? 'Nenhum treino cadastrado. Toque em “+ Novo treino”.' : 'Nenhum treino cadastrado ainda.'}</div>`;
  const list = [...S.wods].sort((a, b) => b.date.localeCompare(a.date));
  h += `<div class="list">${list.map(w => {
    const rs = S.wod_results.filter(r => r.wod_id === w.id);
    let right;
    if (admin) right = `<div class="num">${rs.length}</div><div class="small">score${rs.length === 1 ? '' : 's'}</div>`;
    else {
      const r = rs.find(x => x.member_id === S.me.id);
      if (r) { const sc = wodScore(w, r); right = `<div class="num">${esc(sc.v)}</div><div class="small">${esc(sc.u)}</div><div style="margin-top:4px">${pill(r.rx ? 'blue' : 'eq', r.rx ? 'RX' : 'Scaled')}</div>`; }
      else right = pill('blue', 'Lançar');
    }
    return `<button class="card" data-act="open-wod" data-id="${esc(w.id)}">${dayBadge(w.date, w.date > t)}
      <div class="card-main"><div class="card-t">${esc(w.title)}</div><div class="card-s">${esc(SCORE_TYPES[w.score_type])}${w.cap_minutes ? ' · cap ' + esc(w.cap_minutes) + ' min' : ''}</div></div>
      <div class="card-v">${right}</div></button>`;
  }).join('')}</div>`;
  return h;
}
function wodView(id) {
  const w = wodById(id); if (!w) { S.view = null; return wodsView(); }
  const rs = S.wod_results.filter(r => r.wod_id === id && sexOk(r.member_id)).sort(wodSort(w));
  return `${back()}<h1 class="h1">${esc(w.title)}</h1><p class="sub">${fmtDate(w.date)} · ${esc(SCORE_TYPES[w.score_type])}${w.cap_minutes ? ' · cap ' + esc(w.cap_minutes) + ' min' : ''}</p>
    ${w.description ? `<div class="invite" style="white-space:pre-wrap">${esc(w.description)}</div>` : ''}
    <div class="row" style="margin-bottom:16px"><button class="btn sm" data-act="admin-wod-result" data-id="${esc(id)}">+ Lançar para aluno</button>
    <button class="btn sm ghost" data-act="edit-wod" data-id="${esc(id)}">Editar</button></div>${sexChips()}
    ${rs.length ? rs.map((r, i) => { const sc = wodScore(w, r); return `<div class="rank"><div class="pos">${i + 1}</div>
      <button data-act="edit-wod-result" data-id="${esc(r.id)}"><div class="card-t">${esc(memById(r.member_id)?.name || '—')}</div>
      <div class="row" style="gap:6px;margin-top:3px">${pill(r.rx ? 'blue' : 'eq', r.rx ? 'RX' : 'Scaled')}${w.score_type === 'tempo' ? pill(r.finished ? 'up' : 'down', r.finished ? 'Fechou no cap' : 'Não fechou') : ''}</div></button>
      <div class="num">${esc(sc.v)} <span class="small">${esc(sc.u)}</span></div></div>`; }).join('') : '<div class="empty">Ninguém lançou score ainda.</div>'}`;
}

/* ---- Alunos ---- */
function alunosView() {
  const st = m => !m.active ? pill('eq', 'Inativo') : m.user_id ? pill('up', 'Ativo') : pill('gold', 'Convite pendente');
  return `<div class="row"><h1 class="h1">Alunos</h1><span class="spacer"></span><button class="btn sm" data-act="new-member">+ Adicionar</button></div>
    <p class="sub">Só você cadastra alunos. Cada aluno cria a senha no primeiro acesso usando o código de convite.</p>
    <div class="list">${S.members.map(m => `<button class="card" data-act="open-member" data-id="${esc(m.id)}">
      <div class="card-main"><div class="card-t">${esc(m.name)}${m.is_admin ? ' · admin' : ''}</div><div class="card-s" style="overflow-wrap:anywhere">${esc(m.email)}</div></div>
      <div class="card-v">${st(m)}</div></button>`).join('')}</div>`;
}

/* ---- Conta ---- */
function contaView() {
  return `<h1 class="h1">Conta</h1>
    <div class="stats"><div class="stat"><div class="small">Nome</div><div class="card-t">${esc(S.me.name)}</div></div>
    <div class="stat"><div class="small">E-mail</div><div class="card-t" style="overflow-wrap:anywhere">${esc(S.me.email)}</div></div></div>
    <div class="group">Instalar no celular</div>
    <div class="invite"><b>iPhone:</b> abra no Safari, toque em Compartilhar <span aria-hidden="true">⎋</span> e depois em <b>Adicionar à Tela de Início</b>.<br><br>
    <b>Android:</b> no Chrome, toque nos três pontinhos e em <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.</div>
    <button class="btn danger wide" data-act="logout">Sair</button>`;
}

/* ================= formulários (folhas) ================= */
function openSheet(html, ctx) { S.ctx = ctx || null; $('#sheet-card').innerHTML = html; $('#sheet').hidden = false; }
function closeSheet() { $('#sheet').hidden = true; $('#sheet-card').innerHTML = ''; S.ctx = null; }
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 2600); }
const sheetHead = (t, sub) => `<h2 class="h2">${t}</h2>${sub ? `<p class="sub">${sub}</p>` : ''}`;

function movementOptions(sel, allowNew) {
  const cats = [...new Set(S.movements.map(m => m.category))].sort((a, b) => (CAT_ORDER.indexOf(a) + 1 || 99) - (CAT_ORDER.indexOf(b) + 1 || 99));
  return cats.map(c => `<optgroup label="${esc(c)}">${S.movements.filter(m => m.category === c).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
    .map(m => `<option value="${esc(m.id)}"${m.id === sel ? ' selected' : ''}>${esc(m.name)}</option>`).join('')}</optgroup>`).join('') +
    (allowNew ? '<option value="__new">+ Outro movimento…</option>' : '');
}
function sheetEvent(e) {
  openSheet(`${sheetHead(e ? 'Editar PR' : 'Marcar PR', 'Os alunos vão ver e lançar o resultado deles.')}
    <form data-form="event">
      <label class="f">Movimento<select name="movement_id" data-change="newmov" required>${movementOptions(e?.movement_id, true)}</select></label>
      <div id="newmov" hidden><label class="f">Nome do movimento<input name="mv_name"></label>
        <div class="two"><label class="f">Categoria<select name="mv_cat">${CAT_ORDER.map(c => `<option>${esc(c)}</option>`).join('')}</select></label>
        <label class="f">Medida<select name="mv_unit">${Object.entries(UNITS).map(([k, u]) => `<option value="${k}">${esc(u.label)}</option>`).join('')}</select></label></div></div>
      <label class="f">Data<input type="date" name="date" value="${esc(e?.date || todayStr())}" required></label>
      <label class="f">Observação (opcional)<input name="notes" value="${esc(e?.notes || '')}" placeholder="Ex.: 1RM, 3 tentativas"></label>
      <button class="btn wide">${e ? 'Salvar' : 'Marcar PR'}</button>
      ${e ? '<button type="button" class="btn danger wide" style="margin-top:10px" data-act="del-event">Excluir este PR e todos os resultados</button>' : ''}
    </form>`, { event: e });
}

function sheetResult(e, memberId, existing) {
  const mv = movById(e.movement_id), admin = isAdmin();
  const mid = memberId || existing?.member_id;
  const hs = mid ? history(mid, mv.id).filter(r => r.event_id !== e.id) : [];
  const b = bestOf(mv.unit, hs);
  openSheet(`${sheetHead(esc(mv.name), fmtDate(e.date) + (e.notes ? ' · ' + esc(e.notes) : ''))}
    <form data-form="result">
      ${admin && !mid ? `<label class="f">Aluno<select name="member_id" required><option value="">Escolha…</option>${S.members.filter(m => m.active).map(m => `<option value="${esc(m.id)}">${esc(m.name)}</option>`).join('')}</select></label>`
        : admin ? `<p><b>${esc(memById(mid)?.name)}</b></p>` : ''}
      ${b ? `<p class="small" style="margin-top:0">Recorde anterior: <b>${esc(fmtFull(mv.unit, b.value))}</b> em ${fmtShort(b.date)}</p>` : ''}
      ${valueFields(mv.unit, existing?.value)}
      <label class="f">Observação (opcional)<input name="notes" value="${esc(existing?.notes || '')}"></label>
      <button class="btn wide">Salvar resultado</button>
      ${existing ? '<button type="button" class="btn danger wide" style="margin-top:10px" data-act="del-result">Apagar resultado</button>' : ''}
    </form>`, { event: e, member: mid, existing });
}

function sheetOld(memberId, movId, existing) {
  const mv0 = movById(movId), who = memById(memberId);
  openSheet(`${sheetHead(existing ? 'Editar PR' : 'Adicionar PR', isAdmin() && who ? esc(who.name) : 'Lance um PR que você já tem, com a data em que fez. Ele entra no seu gráfico de evolução.')}
    <form data-form="old">
      <label class="f">Movimento<select name="movement_id" data-change="oldmov" required>${mv0 ? '' : '<option value="">Escolha o movimento…</option>'}${movementOptions(movId, false)}</select></label>
      <label class="f">Data em que fez<input type="date" name="date" max="${todayStr()}" value="${esc(existing?.date || todayStr())}" required></label>
      <div id="oldval">${mv0 ? valueFields(mv0.unit, existing?.value) : ''}</div>
      <label class="f">Observação (opcional)<input name="notes" value="${esc(existing?.notes || '')}"></label>
      <button class="btn wide">Salvar PR</button>
      ${existing ? '<button type="button" class="btn danger wide" style="margin-top:10px" data-act="del-result">Apagar este PR</button>' : ''}
    </form>`, { member: memberId, existing });
}

function sheetWod(w) {
  openSheet(`${sheetHead(w ? 'Editar treino' : 'Novo treino')}
    <form data-form="wod">
      <div class="two"><label class="f">Data<input type="date" name="date" value="${esc(w?.date || todayStr())}" required></label>
      <label class="f">Time cap (min)<input name="cap" inputmode="numeric" value="${esc(w?.cap_minutes ?? '')}" placeholder="Opcional"></label></div>
      <label class="f">Nome do treino<input name="title" value="${esc(w?.title || '')}" placeholder="Ex.: Fran, Chipper, EMOM 20" required></label>
      <label class="f">Score<select name="score_type">${Object.entries(SCORE_TYPES).map(([k, l]) => `<option value="${k}"${w?.score_type === k ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
      <label class="f">Descrição<textarea name="description" placeholder="21-15-9&#10;Thruster 43/30 kg&#10;Pull-up">${esc(w?.description || '')}</textarea></label>
      <button class="btn wide">${w ? 'Salvar' : 'Cadastrar treino'}</button>
      ${w ? '<button type="button" class="btn danger wide" style="margin-top:10px" data-act="del-wod">Excluir treino e scores</button>' : ''}
    </form>`, { wod: w });
}

function sheetWodResult(w, memberId, existing) {
  const admin = isAdmin(), mid = memberId || existing?.member_id;
  const fin = existing ? existing.finished : true, rx = existing ? existing.rx : true;
  const timed = w.score_type === 'tempo';
  const radio = (name, val, on, label) => `<label class="chip${on ? ' on' : ''}"><input type="radio" name="${name}" value="${val}"${on ? ' checked' : ''} hidden data-change="radio">${label}</label>`;
  openSheet(`${sheetHead(esc(w.title), `${fmtDate(w.date)}${w.cap_minutes ? ' · cap ' + esc(w.cap_minutes) + ' min' : ''}`)}
    ${w.description ? `<div class="invite small" style="white-space:pre-wrap;color:var(--ink)">${esc(w.description)}</div>` : ''}
    <form data-form="wodresult">
      ${admin && !mid ? `<label class="f">Aluno<select name="member_id" required><option value="">Escolha…</option>${S.members.filter(m => m.active).map(m => `<option value="${esc(m.id)}">${esc(m.name)}</option>`).join('')}</select></label>`
        : admin ? `<p><b>${esc(memById(mid)?.name)}</b></p>` : ''}
      <div class="small" style="font-weight:600;color:var(--ink);margin-bottom:6px">Como fez?</div>
      <div class="chips">${radio('rx', '1', rx, 'RX')}${radio('rx', '0', !rx, 'Scaled')}</div>
      ${timed ? `<div class="small" style="font-weight:600;color:var(--ink);margin-bottom:6px">Fechou dentro do cap?</div>
        <div class="chips">${radio('fin', '1', fin, 'Sim, fechei')}${radio('fin', '0', !fin, 'Não fechei')}</div>
        <div id="fin-yes"${fin ? '' : ' hidden'}>${valueFields('tempo', fin ? existing?.value : null)}</div>
        <div id="fin-no"${fin ? ' hidden' : ''}><label class="f">Repetições feitas até o cap<input name="reps" inputmode="numeric" value="${!fin && existing ? esc(existing.value) : ''}"></label></div>`
        : valueFields(w.score_type, existing?.value)}
      <label class="f">Observação (opcional)<input name="notes" value="${esc(existing?.notes || '')}" placeholder="Ex.: pull-up com elástico"></label>
      <button class="btn wide">Salvar score</button>
      ${existing ? '<button type="button" class="btn danger wide" style="margin-top:10px" data-act="del-wod-result">Apagar score</button>' : ''}
    </form>`, { wod: w, member: mid, existing });
}

function inviteText(m) {
  const url = location.origin + location.pathname;
  return `Oi, ${firstName(m.name)}! Seu acesso ao ${GYM} PRs:\n${url}\n\n1. Toque em "Primeiro acesso"\n2. E-mail: ${m.email}\n3. Crie sua senha\n4. Código: ${m.invite_code}`;
}
function sheetMember(m) {
  if (!m) {
    openSheet(`${sheetHead('Adicionar aluno')}
      <form data-form="member">
        <label class="f">Nome<input name="name" required autocomplete="off"></label>
        <label class="f">E-mail<input name="email" type="email" required autocomplete="off" autocapitalize="off"></label>
        <label class="f">Sexo (para o ranking)<select name="sex"><option value="">—</option><option value="F">Feminino</option><option value="M">Masculino</option></select></label>
        <button class="btn wide">Adicionar e gerar convite</button>
      </form>`, {});
    return;
  }
  const pending = !m.user_id;
  openSheet(`${sheetHead(esc(m.name), esc(m.email))}
    ${!m.is_admin ? `<div class="invite"><div class="small">${pending ? 'Código de convite' : 'Já fez o primeiro acesso. Código usado'}</div><div class="code">${esc(m.invite_code)}</div>
      ${pending ? `<div class="row" style="margin-top:12px"><a class="btn sm" href="https://wa.me/?text=${encodeURIComponent(inviteText(m))}" target="_blank" rel="noopener">Enviar no WhatsApp</a>
      <button class="btn sm ghost" data-act="copy-invite">Copiar mensagem</button></div>` : ''}</div>` : ''}
    <form data-form="member">
      <label class="f">Nome<input name="name" value="${esc(m.name)}" required></label>
      <label class="f">Sexo (para o ranking)<select name="sex"><option value="">—</option><option value="F"${m.sex === 'F' ? ' selected' : ''}>Feminino</option><option value="M"${m.sex === 'M' ? ' selected' : ''}>Masculino</option></select></label>
      <button class="btn wide">Salvar</button>
    </form>
    <div class="list" style="margin-top:12px">
      <button class="btn ghost wide" data-act="member-evo">Ver evolução</button>
      ${!m.is_admin ? `<button class="btn ghost wide" data-act="reset-access">${pending ? 'Gerar novo código' : 'Resetar acesso (esqueceu a senha / trocou de e-mail)'}</button>
      <button class="btn danger wide" data-act="toggle-member">${m.active ? 'Desativar aluno' : 'Reativar aluno'}</button>` : ''}
    </div>`, { member: m });
}

/* ================= ações ================= */
async function refresh() { await loadAll(); render(); }
async function guard(fn) { try { await fn(); } catch (err) { toast(err.message || String(err)); } }

const ACT = {
  tab: el => { S.tab = el.dataset.k; S.view = null; render(); scrollTo(0, 0); },
  set: el => { S[el.dataset.k] = el.dataset.v; render(); },
  back: () => { S.view = null; render(); },
  close: () => closeSheet(),
  'new-event': () => sheetEvent(null),
  'edit-event': el => sheetEvent(evById(el.dataset.id)),
  'open-event': el => {
    const e = evById(el.dataset.id);
    if (isAdmin()) { S.view = { name: 'event', id: e.id }; render(); scrollTo(0, 0); }
    else sheetResult(e, S.me.id, S.pr_results.find(r => r.event_id === e.id && r.member_id === S.me.id));
  },
  'admin-result': el => sheetResult(evById(el.dataset.id), null, null),
  'add-old': el => sheetOld(el.dataset.member, el.dataset.mov || '', null),
  'edit-attempt': el => {
    const r = S.pr_results.find(x => x.id === el.dataset.id); if (!r) return;
    if (r.event_id) sheetResult(evById(r.event_id), r.member_id, r); else sheetOld(r.member_id, r.movement_id, r);
  },
  'edit-result': el => { const r = S.pr_results.find(x => x.id === el.dataset.id); sheetResult(evById(r.event_id), r.member_id, r); },
  'rank-evo': el => { S.view = { name: 'movement', member: el.dataset.member, mov: S.rankMov }; render(); scrollTo(0, 0); },
  'open-mov': el => { S.view = { name: 'movement', member: el.dataset.member, mov: el.dataset.mov }; render(); scrollTo(0, 0); },
  'new-wod': () => sheetWod(null),
  'edit-wod': el => sheetWod(wodById(el.dataset.id)),
  'open-wod': el => {
    const w = wodById(el.dataset.id);
    if (isAdmin()) { S.view = { name: 'wod', id: w.id }; render(); scrollTo(0, 0); }
    else sheetWodResult(w, S.me.id, S.wod_results.find(r => r.wod_id === w.id && r.member_id === S.me.id));
  },
  'admin-wod-result': el => sheetWodResult(wodById(el.dataset.id), null, null),
  'edit-wod-result': el => { const r = S.wod_results.find(x => x.id === el.dataset.id); sheetWodResult(wodById(r.wod_id), r.member_id, r); },
  'new-member': () => sheetMember(null),
  'open-member': el => sheetMember(memById(el.dataset.id)),
  'member-evo': () => { const m = S.ctx.member; closeSheet(); S.tab = 'evo'; S.evoMember = m.id; S.view = null; render(); },
  'copy-invite': () => guard(async () => { await navigator.clipboard.writeText(inviteText(S.ctx.member)); toast('Mensagem copiada'); }),
  'reset-access': () => guard(async () => {
    const m = S.ctx.member;
    if (m.user_id && !confirm(`Resetar o acesso de ${m.name}? Ele(a) vai precisar entrar de novo com um código novo. Os PRs continuam salvos.`)) return;
    await DB.rpc('reset_member_access', { p_member: m.id });
    await loadAll(); render(); sheetMember(memById(m.id)); toast('Novo código gerado');
  }),
  'toggle-member': () => guard(async () => {
    const m = S.ctx.member;
    await DB.update('members', m.id, { active: !m.active });
    closeSheet(); await refresh(); toast(m.active ? 'Aluno desativado' : 'Aluno reativado');
  }),
  'del-event': () => guard(async () => {
    if (!confirm('Excluir este PR e todos os resultados lançados nele?')) return;
    await DB.remove('pr_events', S.ctx.event.id); closeSheet(); S.view = null; await refresh(); toast('PR excluído');
  }),
  'del-result': () => guard(async () => {
    if (!confirm('Apagar este resultado?')) return;
    await DB.remove('pr_results', S.ctx.existing.id); closeSheet(); await refresh(); toast('Resultado apagado');
  }),
  'del-wod': () => guard(async () => {
    if (!confirm('Excluir este treino e todos os scores?')) return;
    await DB.remove('wods', S.ctx.wod.id); closeSheet(); S.view = null; await refresh(); toast('Treino excluído');
  }),
  'del-wod-result': () => guard(async () => {
    if (!confirm('Apagar este score?')) return;
    await DB.remove('wod_results', S.ctx.existing.id); closeSheet(); await refresh(); toast('Score apagado');
  }),
  logout: () => guard(async () => { await DB.signOut(); S.me = null; S.view = null; S.tab = 'prs'; loginScreen('login'); })
};

const CHANGE = {
  rankMov: el => { S.rankMov = el.value; render(); },
  evoMember: el => { S.evoMember = el.value; render(); },
  oldmov: el => { const mv = movById(el.value); $('#oldval').innerHTML = mv ? valueFields(mv.unit) : ''; },
  newmov: el => { $('#newmov').hidden = el.value !== '__new'; $('#newmov input').required = el.value === '__new'; },
  radio: el => {
    el.closest('.chips').querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c.querySelector('input').checked));
    if (el.name === 'fin') { $('#fin-yes').hidden = el.value !== '1'; $('#fin-no').hidden = el.value === '1'; }
  }
};

const FORM = {
  async event(fd) {
    let movement_id = fd.get('movement_id');
    if (movement_id === '__new') {
      const name = String(fd.get('mv_name') || '').trim(); if (!name) throw new Error('Digite o nome do movimento');
      movement_id = (await DB.insert('movements', { name, category: fd.get('mv_cat'), unit: fd.get('mv_unit') })).id;
    }
    const row = { movement_id, date: fd.get('date'), notes: String(fd.get('notes') || '').trim() || null };
    const editing = !!S.ctx.event;
    if (editing) await DB.update('pr_events', S.ctx.event.id, row); else await DB.insert('pr_events', row);
    closeSheet(); S.prMode = 'dias'; await refresh(); toast(editing ? 'PR atualizado' : 'PR marcado');
  },
  async result(fd) {
    const { event, existing } = S.ctx, mv = movById(event.movement_id);
    const member_id = S.ctx.member || fd.get('member_id'); if (!member_id) throw new Error('Escolha o aluno');
    const value = readValue(mv.unit, fd);
    const row = { event_id: event.id, member_id, value, notes: String(fd.get('notes') || '').trim() || null };
    if (existing) await DB.update('pr_results', existing.id, { value: row.value, notes: row.notes });
    else await DB.upsert('pr_results', row, 'event_id,member_id');
    const prevBest = bestOf(mv.unit, history(member_id, mv.id).filter(r => r.event_id !== event.id));
    closeSheet(); await refresh();
    toast(prevBest && isBetter(mv.unit, value, prevBest.value) ? `Novo recorde! ${deltaTxt(mv.unit, value, prevBest.value)}` : 'Resultado salvo');
  },
  async old(fd) {
    const mv = movById(fd.get('movement_id')); if (!mv) throw new Error('Escolha o movimento');
    const date = String(fd.get('date') || ''); if (!date) throw new Error('Informe a data');
    if (date > todayStr()) throw new Error('A data não pode ser no futuro');
    const value = readValue(mv.unit, fd), notes = String(fd.get('notes') || '').trim() || null;
    const { member, existing } = S.ctx;
    const prevBest = bestOf(mv.unit, history(member, mv.id).filter(r => r.id !== existing?.id));
    if (existing) await DB.update('pr_results', existing.id, { movement_id: mv.id, date, value, notes });
    else await DB.insert('pr_results', { member_id: member, event_id: null, movement_id: mv.id, date, value, notes });
    closeSheet(); await refresh();
    toast(prevBest && isBetter(mv.unit, value, prevBest.value) ? `Novo recorde! ${deltaTxt(mv.unit, value, prevBest.value)}` : 'PR salvo');
  },
  async wod(fd) {
    const cap = String(fd.get('cap') || '').trim();
    const row = { date: fd.get('date'), title: String(fd.get('title')).trim(), description: String(fd.get('description') || '').trim() || null, score_type: fd.get('score_type'), cap_minutes: cap ? parseInt(cap, 10) : null };
    if (S.ctx.wod) await DB.update('wods', S.ctx.wod.id, row); else await DB.insert('wods', row);
    closeSheet(); await refresh(); toast('Treino salvo');
  },
  async wodresult(fd) {
    const { wod, existing } = S.ctx;
    const member_id = S.ctx.member || fd.get('member_id'); if (!member_id) throw new Error('Escolha o aluno');
    const rx = fd.get('rx') === '1';
    let finished = true, value;
    if (wod.score_type === 'tempo') {
      finished = fd.get('fin') === '1';
      if (finished) value = readValue('tempo', fd);
      else { value = Number(String(fd.get('reps') || '').trim()); if (!(value > 0)) throw new Error('Informe as repetições feitas'); }
    } else value = readValue(wod.score_type, fd);
    const row = { wod_id: wod.id, member_id, value, rx, finished, notes: String(fd.get('notes') || '').trim() || null };
    if (existing) await DB.update('wod_results', existing.id, { value, rx, finished, notes: row.notes });
    else await DB.upsert('wod_results', row, 'wod_id,member_id');
    closeSheet(); await refresh(); toast('Score salvo');
  },
  async member(fd) {
    const m = S.ctx.member;
    if (m) {
      await DB.update('members', m.id, { name: String(fd.get('name')).trim(), sex: fd.get('sex') || null });
      closeSheet(); await refresh(); toast('Salvo'); return;
    }
    const row = { name: String(fd.get('name')).trim(), email: String(fd.get('email')).trim().toLowerCase(), sex: fd.get('sex') || null };
    const created = await DB.insert('members', row);
    await loadAll(); render(); sheetMember(memById(created.id) || created); toast('Aluno adicionado. Envie o convite!');
  }
};

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const fn = ACT[el.dataset.act]; if (!fn) return;
  if (el.tagName !== 'A') e.preventDefault();
  fn(el, e);
});
document.addEventListener('change', e => { const el = e.target.closest('[data-change]'); if (el && CHANGE[el.dataset.change]) CHANGE[el.dataset.change](el); });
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
  else if (mode === 'inactive') body = `${head('Seu acesso está desativado. Fale com o coach.')}<button class="btn ghost wide" data-act="logout">Sair</button>`;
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
  async setup(fd) { await DB.rpc('claim_admin', { p_name: String(fd.get('name')).trim() }); await afterLogin(); },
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
  render();
}

async function boot() {
  if (DB.onRecovery) DB.onRecovery(() => { RECOVERY = true; loginScreen('newpw'); });
  try {
    const s = await DB.session();
    if (s) await afterLogin(); else if (!RECOVERY) loginScreen('login');
  } catch (err) { loginScreen('login', err.message); }
}
boot();

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
