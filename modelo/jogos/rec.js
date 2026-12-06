const { chromium } = require('playwright'); const { spawn } = require('child_process'); const path=require('path');
(async()=>{
  const [html,out,fps='30']=process.argv.slice(2);
  const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1080,height:1920}});
  await p.goto('file://'+path.resolve(html)); await p.evaluate(()=>document.fonts.load('900 40px Inter'));
  const T=await p.evaluate(()=>window.T_END); const N=Math.round(T*fps);
  const ff=spawn('ffmpeg',['-y','-loglevel','error','-f','image2pipe','-framerate',fps,'-c:v','mjpeg','-i','-','-f','lavfi','-i','anullsrc=r=44100:cl=stereo','-shortest','-c:v','libx264','-preset','medium','-crf','20','-pix_fmt','yuv420p','-c:a','aac','-movflags','+faststart',out],{stdio:['pipe','inherit','inherit']});
  for(let i=0;i<N;i++){
    const d=await p.evaluate(t=>{draw(t);return document.getElementById('c').toDataURL('image/jpeg',.92).split(',')[1]},i/fps);
    if(!ff.stdin.write(Buffer.from(d,'base64'))) await new Promise(r=>ff.stdin.once('drain',r));
  }
  ff.stdin.end(); await new Promise(r=>ff.on('close',r)); await b.close(); console.log(N+' frames');
})();
