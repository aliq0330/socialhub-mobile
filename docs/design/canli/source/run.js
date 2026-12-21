const { chromium } = require('playwright'); const fs=require('fs'); const path=require('path');
const R='/home/user/socialhub-mobile/assets/avatars';
(async()=>{
  const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
  const p=await b.newPage(); p.on('pageerror',e=>console.log('ERR',e.message)); p.on('console',m=>{ if(m.type()==='error') console.log('CON',m.text()); });
  await p.route('http://r.local/**', r=>{ const u=new URL(r.request().url()).pathname;
    if(u==='/') return r.fulfill({contentType:'text/html',body:'<html><body><script src="/b.js"></script></body></html>'});
    if(u==='/b.js') return r.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(__dirname,'b.js'))});
    const f=path.join(R,u.replace(/^\/a\//,'')); if(!fs.existsSync(f)) return r.fulfill({status:404});
    r.fulfill({body:fs.readFileSync(f),contentType:f.endsWith('jpg')?'image/jpeg':'application/octet-stream'}); });
  await p.goto('http://r.local/');
  const jobs=JSON.parse(fs.readFileSync(process.argv[2]));
  if(jobs==='info'){ console.log(JSON.stringify(await p.evaluate(()=>window.info()))); }
  else for(const [name,o] of Object.entries(jobs)){
    try{ const d=await p.evaluate(o=>window.shot(o),o); fs.writeFileSync('/tmp/claude-0/s/083285910220/scratchpad/shots/'+name+'.png',Buffer.from(d.split(',')[1],'base64')); console.log('ok',name);}catch(e){console.log('fail',name,e.message.slice(0,300));}
  }
  await b.close();
})();
