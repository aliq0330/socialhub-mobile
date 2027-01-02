/**
 * Takes the eight dressed figures of a running Dev Top match (already joined into one mesh and one picture each) out of a web build, for the engine trial (docs/ENGINE-TRIAL.md):
 *   EXPO_PUBLIC_STORE_PICTURES=1 npx expo export -p web --no-minify --output-dir <dist>;  node tools/engines/capture.cjs <dist> <folder>;  node tools/engines/assets.mjs <folder>
 */
const fs=require('fs'),http=require('http'),path=require('path');const [folder,out]=process.argv.slice(2);
const {chromium}=require('playwright');
const T={'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.wasm':'application/wasm'};
const srv=http.createServer((q,s)=>{let f=path.join(folder,path.normalize(decodeURIComponent(q.url.split('?')[0])));if(!fs.existsSync(f)||fs.statSync(f).isDirectory())f=path.join(folder,'index.html');s.setHeader('content-type',T[path.extname(f)]??'application/octet-stream');fs.createReadStream(f).pipe(s)}).listen(0,'127.0.0.1');
(async()=>{await new Promise(r=>srv.once('listening',r));const base=`http://127.0.0.1:${srv.address().port}`;
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'],proxy:process.env.HTTPS_PROXY?{server:process.env.HTTPS_PROXY,bypass:'127.0.0.1'}:undefined});
const c=await b.newContext({viewport:{width:844,height:390},locale:'tr-TR',ignoreHTTPSErrors:false});
await c.addInitScript(()=>localStorage.setItem('games.giantball.options.v1',JSON.stringify({quality:'auto'})));
const p=await c.newPage();p.on('requestfailed',r=>console.log('fail',r.url().slice(0,120),r.failure()?.errorText));p.on('pageerror',e=>console.log('err',String(e).slice(0,200)));
await p.goto(base);await p.getByText('Hesapsız gez').click({timeout:60000});await p.waitForTimeout(1200);
await p.evaluate(to=>{history.pushState({},'',to);dispatchEvent(new PopStateEvent('popstate',{state:{}}))},'/games/solo/giantball');
await p.getByRole('button',{name:/^(Başla|Oyna|Maçı başlat)/}).last().click({timeout:25000});
await p.waitForFunction(()=>globalThis.__drawn?.scenes?.size&&!document.body.innerText.includes('Sahne hazırlanıyor'),null,{timeout:75000,polling:250});
await p.waitForTimeout(6000);
const n=await p.evaluate(()=>{const out=[];for(const sc of globalThis.__drawn.scenes.keys())sc.traverse(o=>{if(o.isSkinnedMesh&&/:one$/.test(o.name)){out.push(o);o.visible=true;let r=o;while(r.parent&&!/^crew/.test(r.name)){r=r.parent}r.visible=true}});globalThis.__ones=out;return out.map(o=>[o.name,o.geometry.index.count/3,o.geometry.attributes.position.count])});
console.log(JSON.stringify(n));await p.waitForTimeout(1500);
fs.mkdirSync(out,{recursive:true});
for(let i=0;i<n.length;i++){const d=await p.evaluate(i=>{const o=globalThis.__ones[i];const R=globalThis.__drawn.renderer,gl=R.getContext();const g=o.geometry;const A=(a)=>{const r=new Array(a.count*a.itemSize);for(let v=0;v<a.count;v++)for(let k=0;k<a.itemSize;k++)r[v*a.itemSize+k]=a.getComponent(v,k);return r};
const tex=R.properties.get(o.material.map).__webglTexture;const s=o.material.map.image.width;const prev=gl.getParameter(gl.FRAMEBUFFER_BINDING);const fb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);const px=new Uint8Array(s*s*4);gl.readPixels(0,0,s,s,gl.RGBA,gl.UNSIGNED_BYTE,px);gl.bindFramebuffer(gl.FRAMEBUFFER,prev);
let bin='';for(let k=0;k<px.length;k+=32768)bin+=String.fromCharCode.apply(null,px.subarray(k,k+32768));
const sk=o.skeleton;let r=o;while(r.parent&&!/^crew/.test(r.name))r=r.parent;
return{name:o.name,size:s,px:btoa(bin),alphaTest:o.material.alphaTest,pos:A(g.attributes.position),nor:A(g.attributes.normal),uv:A(g.attributes.uv),col:A(g.attributes.color),made:A(g.attributes.aMade),ji:A(g.attributes.skinIndex),jw:A(g.attributes.skinWeight),idx:[...g.index.array],bind:o.bindMatrix.elements.slice(),bones:sk.bones.map((b,i)=>({name:b.name,parent:sk.bones.indexOf(b.parent),pos:b.position.toArray(),scale:b.scale.toArray(),inv:sk.boneInverses[i].elements.slice()})),rootScale:o.parent.getWorldScale(o.position.clone()).toArray(),all:(()=>{const l=[];r.traverse(x=>{if(x.isMesh)l.push(x.name+':'+x.visible)});return l})()}},i);
fs.writeFileSync(`${out}/${i}.json`,JSON.stringify(d));console.log(i,d.name,d.size,d.alphaTest,d.rootScale,d.all.join(' ').slice(0,260))}
await b.close();srv.close()})().catch(e=>{console.error(e);process.exit(1)});
