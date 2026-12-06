// Uso: node modelo/render.js <arquivo.html> <pasta-saida> <prefixo>
// Renderiza cada <div class="s"> do HTML em JPG 1080x1350.
const { chromium } = require('playwright');
const path = require('path');
const { execFileSync } = require('child_process');
(async () => {
  const [html, out, prefix] = process.argv.slice(2);
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 1 });
  await p.goto('file://' + path.resolve(html), { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  const slides = await p.locator('div.s').all();
  for (let i = 0; i < slides.length; i++) {
    const png = path.join(out, `${prefix}_${String(i + 1).padStart(2, '0')}.png`);
    await slides[i].screenshot({ path: png });
  }
  await b.close();
  execFileSync('python3', ['-I', '-c', `
import glob,os
from PIL import Image
for f in sorted(glob.glob(os.path.join(${JSON.stringify(out)},'*.png'))):
    Image.open(f).convert('RGB').save(f[:-4]+'.jpg',quality=90,optimize=True); os.remove(f)
`]);
  console.log(slides.length + ' slides');
})();
