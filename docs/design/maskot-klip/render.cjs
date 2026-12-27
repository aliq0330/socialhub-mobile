const {chromium}=require('playwright'),fs=require('fs');const [,,mode,from,to]=process.argv;(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:1080,height:1920}});p.on('pageerror',e=>console.log(e.message));await p.goto('http://localhost:8123/clip.html');await p.waitForFunction('document.title=="ok"',{timeout:90000});
const put=(f,u)=>fs.writeFileSync(f,Buffer.from(u.split(',')[1],'base64'));
if(mode=='test'){for(const t of from.split(','))put(`t/${t}.jpg`,await p.evaluate(t=>{frame(t);return document.getElementById('c').toDataURL('image/jpeg',.8)},+t))}
else if(mode=='loop'){for(let i=0;i<40;i++)put(`l/${String(i).padStart(3,'0')}.png`,await p.evaluate(t=>loop(t),i/20))}
else for(let i=+from;i<+to;i++)put(`f/${String(i).padStart(4,'0')}.jpg`,await p.evaluate(t=>{frame(t);return document.getElementById('c').toDataURL('image/jpeg',.95)},i/30));
await b.close()})()
