// node shot.cjs jobs.json  -> [{out, ...shot params}]
const http=require('http'),fs=require('fs'),path=require('path');const {chromium}=require('playwright');
const roots={'/repo/':path.resolve(__dirname,'../..')+'/','/w/':process.cwd()+'/'};
const srv=http.createServer((q,s)=>{const u=decodeURIComponent(q.url.split('?')[0]);if(u==='/'){s.end('<body><script src="/w/view.js"></script>');return;}for(const k in roots)if(u.startsWith(k)){const p=path.join(roots[k],u.slice(k.length));if(fs.existsSync(p)){s.setHeader('content-type',{'.js':'text/javascript','.png':'image/png','.jpg':'image/jpeg'}[path.extname(p)]||'application/octet-stream');fs.createReadStream(p).pipe(s);return;}}s.statusCode=404;s.end();});
srv.listen(0,async()=>{const port=srv.address().port;const jobs=JSON.parse(fs.readFileSync(process.argv[2]));const N=Math.min(+(process.argv[3]||3),jobs.length);
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});let i=0,bad=0;
 await Promise.all(Array.from({length:N},async()=>{const p=await b.newPage();p.on('pageerror',e=>console.log('ERR',e.message));await p.goto(`http://localhost:${port}/`);await p.waitForFunction('window.ready');
  while(i<jobs.length){const j=jobs[i++];try{const d=await p.evaluate(x=>window.shot(x),j);fs.mkdirSync(path.dirname(j.out),{recursive:true});fs.writeFileSync(j.out,Buffer.from(d.split(',')[1],'base64'));}catch(e){bad++;console.log('FAIL',j.out,e.message.split('\n')[0]);}}}));
 await b.close();srv.close();console.log('shots',jobs.length,'failed',bad);});
