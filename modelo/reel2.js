// Reels animado a partir do carrossel (v2: texto palavra por palavra, elementos entrando, transições variadas, barra de progresso, trilha).
// Uso: node modelo/reel2.js <slides.html> <pasta-saida> <prefixo> "<titulo de cima>" "<pilula de baixo>"
// Gera <prefixo>_reel.mp4 (1080x1920, com trilha) e <prefixo>_reel_capa.jpg
const { chromium } = require('playwright');
const path = require('path'); const fs = require('fs');
const { spawn, execFileSync } = require('child_process');
(async () => {
  const [html, out, prefix, title, pill] = process.argv.slice(2);
  const FPS = 30;
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  await p.goto('file://' + path.resolve(html), { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  const info = await p.evaluate(({ title, pill }) => {
    const css = document.createElement('style');
    css.textContent = `
      html,body{margin:0;width:1080px;height:1920px;overflow:hidden;background:#14110f}
      #bgx{position:absolute;inset:0;background:radial-gradient(ellipse 700px 600px at 0% 0%,rgba(255,106,19,.35),transparent 70%),radial-gradient(ellipse 700px 600px at 100% 100%,rgba(255,106,19,.30),transparent 70%),#14110f}
      .wrap{position:absolute;left:0;top:285px;width:1080px;height:1350px;overflow:hidden;-webkit-mask-image:linear-gradient(transparent,#000 70px,#000 1280px,transparent)}
      .wrap>.s{position:absolute;left:0;top:0;transform-origin:50% 50%}
      .foot span:first-child{visibility:hidden}
      .w{display:inline-block;white-space:pre}
      .hl{display:inline-block}
      #top{position:absolute;left:50%;top:110px;transform:translateX(-50%) rotate(-1.5deg);background:#f6f2ec;color:#14110f;font:900 60px Inter;letter-spacing:-1px;padding:14px 34px;border-radius:18px;white-space:nowrap;box-shadow:0 10px 0 #ff6a13}
      #bar{position:absolute;left:60px;right:60px;top:60px;display:flex;gap:10px}
      #bar i{flex:1;height:8px;border-radius:4px;background:rgba(255,255,255,.18);overflow:hidden;display:block}
      #bar i b{display:block;height:100%;width:100%;background:#ff6a13;transform-origin:0 50%;transform:scaleX(0)}
      #pill{position:absolute;left:50%;top:1715px;transform:translateX(-50%);background:#ff6a13;color:#14110f;font:700 40px Inter;padding:20px 40px;border-radius:44px;white-space:nowrap}`;
    document.head.appendChild(css);
    document.querySelectorAll('.cta').forEach(e => { if (/arrasta/i.test(e.textContent)) e.remove(); });
    document.querySelectorAll('body style').forEach(st => document.head.appendChild(st));
    const slides = [...document.querySelectorAll('div.s')];
    document.body.innerHTML = '';
    const bg = document.createElement('div'); bg.id = 'bgx'; document.body.appendChild(bg);
    const wraps = slides.map(s => { const w = document.createElement('div'); w.className = 'wrap'; w.appendChild(s); document.body.appendChild(w); return w; });
    const top = document.createElement('div'); top.id = 'top'; top.textContent = title; document.body.appendChild(top);
    const bar = document.createElement('div'); bar.id = 'bar'; bar.innerHTML = slides.map(() => '<i><b></b></i>').join(''); document.body.appendChild(bar);
    const pl = document.createElement('div'); pl.id = 'pill'; pl.textContent = pill; document.body.appendChild(pl);
    // quebra títulos em palavras
    const split = el => {
      [...el.childNodes].forEach(n => {
        if (n.nodeType === 3) {
          const parts = n.textContent.split(/(\s+)/);
          const frag = document.createDocumentFragment();
          parts.forEach(t => { if (!t) return; if (/^\s+$/.test(t)) frag.appendChild(document.createTextNode(t)); else { const s = document.createElement('span'); s.className = 'w'; s.textContent = t; frag.appendChild(s); } });
          n.replaceWith(frag);
        } else if (n.nodeType === 1 && n.classList.contains('hl')) n.classList.add('w');
      });
    };
    const n = slides.length;
    const D = slides.map((_, i) => i === 0 ? 2.8 : i === n - 1 ? 3.6 : 3.2);
    const S = []; let acc = 0; D.forEach(d => { S.push(acc); acc += d; });
    const T = acc, X = 0.38, ms = x => x * 1000;
    const kinds = ['slide', 'punch', 'up', 'slide', 'punch', 'up'];
    const ENTER = {
      slide: [{ transform: 'translateX(100%)' }, { transform: 'translateX(0)' }],
      punch: [{ transform: 'scale(1.35)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }],
      up: [{ transform: 'translateY(100%)' }, { transform: 'translateY(0)' }],
    };
    const EXIT = {
      slide: [{ transform: 'translateX(0)', opacity: 1 }, { transform: 'translateX(-35%)', opacity: 0 }],
      punch: [{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(.85)', opacity: 0 }],
      up: [{ transform: 'translateY(0)', opacity: 1 }, { transform: 'translateY(-25%)', opacity: 0 }],
    };
    const whoosh = [];
    slides.forEach((s, i) => {
      const w = wraps[i], k = kinds[i % kinds.length];
      const t0 = S[i];
      if (i > 0) { w.animate(ENTER[k], { duration: ms(X), delay: ms(t0 - X / 2), fill: 'both', easing: 'cubic-bezier(.2,.9,.3,1)' }); whoosh.push(+(t0 - X / 2).toFixed(2)); }
      if (i < n - 1) { const k2 = kinds[(i + 1) % kinds.length]; w.animate(EXIT[k2], { duration: ms(X), delay: ms(S[i + 1] - X / 2), fill: 'forwards', easing: 'ease-in' }); }
      s.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.045)' }], { duration: ms(D[i] + X), delay: ms(t0), fill: 'both', easing: 'linear' });
      // progresso
      bar.children[i].firstChild.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: ms(D[i]), delay: ms(t0), fill: 'both', easing: 'linear' });
      // títulos palavra por palavra
      let base = i === 0 ? 0 : 0.2;
      const heads = [...s.querySelectorAll('.h,.quote,.t')];
      let words = [];
      heads.forEach(h => { split(h); words.push(...h.querySelectorAll('.w')); });
      const step = Math.min(0.11, 0.9 / Math.max(1, words.length));
      words.forEach((wd, j) => i === 0 ? wd.animate([{ transform: 'none' }, { transform: 'translateY(-10px) scale(1.12)', offset: .5 }, { transform: 'none' }], { duration: 300, delay: ms(t0 + j * step), fill: 'both' }) : wd.animate([{ transform: 'translateY(40px) scale(1.5)', opacity: 0 }, { transform: 'translateY(-6px) scale(.97)', opacity: 1, offset: .7 }, { transform: 'none', opacity: 1 }], { duration: 300, delay: ms(t0 + base + j * step), fill: 'both', easing: 'ease-out' }));
      let after = base + words.length * step + 0.15;
      s.querySelectorAll('.hl').forEach(h => h.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.18) rotate(-2deg)' }, { transform: 'scale(1)' }], { duration: 380, delay: ms(t0 + after), fill: 'both' }));
      // demais elementos entram em cascata
      const rest = [...s.children].filter(c => !c.classList.contains('foot') && !c.matches('.h,.quote,.t') && c.tagName !== 'STYLE');
      const pillEl = s.querySelector('.pill,.tag');
      rest.forEach((c, j) => {
        const isPill = c === pillEl;
        const d = isPill ? 0.05 : after + 0.05 + (j - (pillEl ? 1 : 0)) * 0.16;
        const fromT = c.tagName === 'svg' || c.classList.contains('draw') ? 'scale(.8)' : 'translateY(60px)';
        const keep = getComputedStyle(c).transform; const end = keep === 'none' ? 'none' : keep;
        c.animate([{ transform: fromT + (end === 'none' ? '' : ' ' + end), opacity: 0 }, { transform: end, opacity: 1 }], { duration: 380, delay: ms(t0 + Math.max(0.05, d)), fill: 'both', easing: 'cubic-bezier(.2,.9,.3,1.2)' });
      });
    });
    top.animate([{ transform: 'translateX(-50%) rotate(-1.5deg) scale(1)' }, { transform: 'translateX(-50%) rotate(1deg) scale(1.04)' }, { transform: 'translateX(-50%) rotate(-1.5deg) scale(1)' }], { duration: 1600, iterations: Infinity });
    pl.animate([{ transform: 'translateX(-50%) scale(1)' }, { transform: 'translateX(-50%) scale(1.07)' }, { transform: 'translateX(-50%) scale(1)' }], { duration: 1200, iterations: Infinity });
    document.getAnimations().forEach(a => a.pause());
    window.__seek = t => document.getAnimations().forEach(a => { a.currentTime = t * 1000; });
    return { T, whoosh, last: S[n - 1] + 0.6, cover: 2.0 };
  }, { title, pill });

  const mute = path.join(out, `.${prefix}_mudo.mp4`), wav = path.join(out, `.${prefix}.wav`), mp4 = path.join(out, `${prefix}_reel.mp4`);
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', mute], { stdio: ['pipe', 'inherit', 'inherit'] });
  const N = Math.round(info.T * FPS);
  for (let i = 0; i < N; i++) {
    await p.evaluate(t => window.__seek(t), i / FPS);
    const buf = await p.screenshot({ type: 'jpeg', quality: 92 });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
  }
  ff.stdin.end(); await new Promise(r => ff.on('close', r));
  await p.evaluate(t => window.__seek(t), info.cover);
  await p.screenshot({ path: path.join(out, `${prefix}_reel_capa.jpg`), type: 'jpeg', quality: 92 });
  await b.close();
  execFileSync('python3', [path.join(__dirname, 'jogos', 'musica.py'), wav, String(info.T), info.last.toFixed(2), '', info.whoosh.join(',')]);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', mute, '-i', wav, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', mp4]);
  fs.rmSync(mute); fs.rmSync(wav);
  console.log(`${mp4} ${info.T.toFixed(1)}s ${N} quadros`);
})();
