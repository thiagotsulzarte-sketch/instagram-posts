// Uso: node modelo/reel.js <arquivo.html> <pasta-saida> <prefixo> "<titulo de cima>" "<pilula de baixo>"
// Gera <pasta-saida>/<prefixo>_reel.mp4 (1080x1920) e <prefixo>_reel_capa.jpg a partir dos slides do carrossel.
// Esconde o "n/total" do rodapé e as chamadas "Arrasta", que não fazem sentido em vídeo.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const { execFileSync } = require('child_process');

(async () => {
  const [html, out, prefix, title, pill] = process.argv.slice(2);
  const tmp = fs.mkdtempSync(path.join(out, '.reel-'));
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 1 });
  await p.goto('file://' + path.resolve(html), { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  await p.addStyleTag({ content: '.foot span:first-child{visibility:hidden}' });
  await p.evaluate(() => document.querySelectorAll('.cta').forEach(e => { if (/arrasta/i.test(e.textContent)) e.style.visibility = 'hidden'; }));
  const slides = await p.locator('div.s').all();
  for (let i = 0; i < slides.length; i++) {
    await slides[i].screenshot({ path: path.join(tmp, `s${String(i + 1).padStart(2, '0')}.png`) });
  }
  await b.close();

  const py = `
import sys, glob, os
from PIL import Image, ImageDraw, ImageFont, ImageFilter
tmp, title, pill = sys.argv[1:4]
W,H=1080,1920
F="/usr/share/fonts/opentype/inter/"
f1=ImageFont.truetype(F+"Inter-Black.otf",58); f2=ImageFont.truetype(F+"Inter-Bold.otf",40)
for src in sorted(glob.glob(os.path.join(tmp,"s*.png"))):
    bg=Image.new("RGB",(W,H),(20,17,15))
    m=Image.new("L",(W,H),0); d=ImageDraw.Draw(m)
    d.ellipse((-450,-450,450,450),fill=90); d.ellipse((W-450,H-450,W+450,H+450),fill=90)
    bg.paste((255,106,19),(0,0),m.filter(ImageFilter.GaussianBlur(160)))
    bg.paste(Image.open(src).convert("RGB"),(0,285))
    d=ImageDraw.Draw(bg)
    w=d.textlength(title,font=f1); d.text(((W-w)/2,110),title,font=f1,fill=(246,242,236))
    w=d.textlength(pill,font=f2); x=(W-w)/2
    d.rounded_rectangle((x-36,1715,x+w+36,1800),radius=42,fill=(255,106,19))
    d.text((x,1733),pill,font=f2,fill=(20,17,15))
    bg.save(src[:-4]+".jpg",quality=95)
`;
  execFileSync('python3', ['-I', '-c', py, tmp, title, pill]);

  const n = slides.length, X = 0.4;
  const durs = Array.from({ length: n }, (_, i) => (i === 0 ? 2.5 : i === n - 1 ? 3.5 : 4.0));
  const args = ['-y', '-loglevel', 'error'];
  durs.forEach((d, i) => args.push('-loop', '1', '-t', String(d), '-i', path.join(tmp, `s${String(i + 1).padStart(2, '0')}.jpg`)));
  args.push('-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo');
  const fc = durs.map((_, i) => `[${i}:v]scale=1080:1920,format=yuv420p,fps=30,setsar=1[v${i}]`);
  let prev = 'v0', off = 0;
  for (let i = 1; i < n; i++) {
    off += durs[i - 1] - X;
    fc.push(`[${prev}][v${i}]xfade=transition=slideleft:duration=${X}:offset=${off.toFixed(2)}[x${i}]`);
    prev = `x${i}`;
  }
  const mp4 = path.join(out, `${prefix}_reel.mp4`);
  args.push('-filter_complex', fc.join(';'), '-map', `[${prev}]`, '-map', `${n}:a`, '-shortest',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', mp4);
  execFileSync('ffmpeg', args);
  fs.copyFileSync(path.join(tmp, 's01.jpg'), path.join(out, `${prefix}_reel_capa.jpg`));
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`${mp4} (${n} slides)`);
})();
