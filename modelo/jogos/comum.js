// Base comum dos jogos animados (usado por kettlebell.html e erros.html).
const c=document.getElementById('c'),g=c.getContext('2d');
const OR='#ff6a13',OR2='#ff8a3d',FG='#f6f2ec',BG='#14110f',MUT='#9b948c',GOLD='#ffc861';
const F='Inter, sans-serif';
const ease=t=>t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2, cl=(v,a,b)=>Math.max(a,Math.min(b,v));
function rng(seed){let s=seed;return()=>{s=(s*9301+49297)%233280;return s/233280};}
function rr(x,y,w,h,r){g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath();}
function txt(s,x,y,size,color,weight=900,align='center'){g.font=`${weight} ${size}px ${F}`;g.fillStyle=color;g.textAlign=align;g.textBaseline='middle';g.fillText(s,x,y);}
function txtS(s,x,y,size,color,weight=900,align='center',lw=10){g.font=`${weight} ${size}px ${F}`;g.textAlign=align;g.textBaseline='middle';g.lineWidth=lw;g.lineJoin='round';g.strokeStyle='rgba(0,0,0,.7)';g.strokeText(s,x,y);g.fillStyle=color;g.fillText(s,x,y);}

function bg(){
  g.fillStyle=BG;g.fillRect(0,0,1080,1920);
  let r=g.createRadialGradient(0,0,0,0,0,800);r.addColorStop(0,'rgba(255,106,19,.25)');r.addColorStop(1,'rgba(255,106,19,0)');g.fillStyle=r;g.fillRect(0,0,1080,1920);
  r=g.createRadialGradient(1080,1920,0,1080,1920,900);r.addColorStop(0,'rgba(255,106,19,.22)');r.addColorStop(1,'rgba(255,106,19,0)');g.fillStyle=r;g.fillRect(0,0,1080,1920);
  g.fillStyle='rgba(255,255,255,.035)';for(let y=20;y<1920;y+=34)for(let x=20;x<1080;x+=34)g.fillRect(x,y,3,3);
}
function header(title,sub){
  g.fillStyle='#c4321f';rr(110,36,860,116,58);g.fill();g.strokeStyle=FG;g.lineWidth=6;g.stroke();
  txtS(title,540,96,68,FG,900,'center',8);
  txtS(sub,540,196,40,GOLD,800,'center',8);
}
function coach(x,y,s,talk,happy,point){ // y = pés, s = escala
  g.save();g.translate(x,y);g.scale(s,s);
  g.fillStyle='#2b2b2b';g.fillRect(-48,-230,40,230);g.fillRect(8,-230,40,230);
  g.fillStyle='#111';rr(-60,-18,56,22,10);g.fill();rr(4,-18,56,22,10);g.fill();
  g.fillStyle=OR;rr(-80,-470,160,250,40);g.fill();
  txt('THIAGO',0,-380,30,'#14110f',900);
  g.strokeStyle=OR;g.lineCap='round';g.lineWidth=34;
  g.beginPath();g.moveTo(-74,-440);g.lineTo(-120,-300);g.stroke();
  g.beginPath();g.moveTo(74,-440);if(point)g.lineTo(120,-640);else g.lineTo(120,-300);g.stroke();
  g.fillStyle='#e8b58a';g.beginPath();g.arc(-122,-290,20,0,7);g.fill();
  if(point){g.beginPath();g.arc(122,-652,22,0,7);g.fill();}else{g.beginPath();g.arc(122,-290,20,0,7);g.fill();}
  g.strokeStyle='#ddd';g.lineWidth=4;g.beginPath();g.moveTo(-30,-470);g.lineTo(0,-420);g.lineTo(30,-470);g.stroke();g.fillStyle='#ccc';rr(-12,-428,24,16,4);g.fill();
  g.fillStyle='#e8b58a';g.beginPath();g.arc(0,-560,92,0,7);g.fill();
  g.fillStyle='#14110f';g.beginPath();g.arc(0,-580,94,Math.PI,0);g.fill();g.fillRect(-10,-590,130,22);
  g.fillStyle=OR;g.fillRect(-94,-590,188,10);
  g.fillStyle='#14110f';
  if(happy){g.lineWidth=7;g.strokeStyle='#14110f';g.beginPath();g.arc(-34,-555,14,Math.PI*1.1,Math.PI*1.9);g.stroke();g.beginPath();g.arc(34,-555,14,Math.PI*1.1,Math.PI*1.9);g.stroke();}
  else{g.beginPath();g.arc(-34,-555,9,0,7);g.fill();g.beginPath();g.arc(34,-555,9,0,7);g.fill();}
  g.fillStyle='rgba(255,106,19,.35)';g.beginPath();g.arc(-58,-525,14,0,7);g.fill();g.beginPath();g.arc(58,-525,14,0,7);g.fill();
  g.fillStyle='#14110f';
  if(happy){g.beginPath();g.arc(0,-515,30,0,Math.PI);g.fill();g.fillStyle='#fff';g.fillRect(-20,-515,40,8);}
  else{const o=talk?10+8*Math.abs(Math.sin(talk*14)):4;g.beginPath();g.ellipse(0,-510,20,o,0,0,7);g.fill();}
  g.restore();
}
// LINES: [início, fim, texto, palavras por segundo]. Balão ancorado embaixo à esquerda.
function bubble(t,LINES,o={}){
  const L=LINES.find(l=>t>=l[0]&&t<l[1]); if(!L) return false;
  const x=o.x??30, yb=o.yb??1880, W=o.w??790, size=o.size??44, lh=size+12;
  const words=L[2].split(' '), n=Math.min(words.length,Math.floor((t-L[0])*L[3])+1);
  g.font=`900 ${size}px ${F}`;
  const rows=[[]];let w=0;
  for(const wd of words){const ww=g.measureText(wd+' ').width;if(w+ww>W-70&&rows[rows.length-1].length){rows.push([]);w=0;}rows[rows.length-1].push(wd);w+=ww;}
  const h=rows.length*lh+40, y=yb-h;
  g.fillStyle='rgba(246,242,236,.97)';rr(x,y,W,h,32);g.fill();
  g.beginPath();g.moveTo(x+W-70,y+h-30);g.lineTo(x+W+40,y+h-70);g.lineTo(x+W-80,y+h-6);g.closePath();g.fill();
  let k=0;
  rows.forEach((r,ri)=>{let cx=x+32;r.forEach(wd=>{k++;if(k<=n){g.fillStyle=k===n?OR:'#14110f';g.textAlign='left';g.textBaseline='middle';g.fillText(wd,cx,y+20+lh/2+ri*lh);}cx+=g.measureText(wd+' ').width;});});
  return true;
}
// Tela final com Seguir sendo tocado.
function cta(t,T,o){
  const a=cl((t-T)/.4,0,1);
  g.fillStyle=`rgba(20,17,15,${.94*a})`;g.fillRect(0,0,1080,1920);g.globalAlpha=a;
  txt(o.l1,540,420,72,FG,900);
  txt(o.l2,540,515,56,OR2,900);
  g.fillStyle='rgba(255,106,19,.14)';rr(90,620,900,250,36);g.fill();g.strokeStyle=OR;g.lineWidth=5;g.stroke();
  txt('Manda pra 3 amigos do box',540,700,52,FG,900);
  txt(o.b2,540,770,46,FG,700);
  txt(o.b3,540,830,40,MUT,600);
  const pt=t-(T+2.2);const press=pt>0&&pt<.35;const done=pt>=.35;
  const bw=620,bh=130,by=980+(press?8:0);
  g.fillStyle=done?'#2a2420':OR;rr(540-bw/2,by,bw,bh,65);g.fill();if(done){g.strokeStyle=OR;g.lineWidth=5;g.stroke();}
  txt(done?'Seguindo ✓':'Seguir',540,by+bh/2,58,done?FG:'#14110f',900);
  if(pt>-.7&&pt<1){g.font=`90px ${F}`;g.textAlign='center';g.fillText('👆',640,1150-(pt<0?(-pt)*120:0));}
  txt('@thiagotiefaldi',540,1210,56,FG,900);
  txt(o.foot,540,1290,40,MUT,600);
  g.globalAlpha=1;
}
// Contador redondo
function countdown(x,y,n,p){
  g.fillStyle='rgba(20,17,15,.95)';g.beginPath();g.arc(x,y,62,0,7);g.fill();
  g.strokeStyle='rgba(255,255,255,.15)';g.lineWidth=10;g.beginPath();g.arc(x,y,52,0,7);g.stroke();
  g.strokeStyle=n<=3?'#e5483a':OR;g.beginPath();g.arc(x,y,52,-Math.PI/2,-Math.PI/2+Math.PI*2*(1-p));g.stroke();
  txt(String(n),x,y+2,52,FG,900);
}
// Círculo de resposta que "desenha" de 0 a 1
function ring(x,y,r,p,col=OR){
  if(p<=0)return;g.strokeStyle=col;g.lineWidth=9;g.lineCap='round';
  g.beginPath();g.arc(x,y,r*(1+.25*(1-ease(cl(p*2,0,1)))),-Math.PI/2,-Math.PI/2+Math.PI*2*ease(cl(p,0,1)));g.stroke();
}
