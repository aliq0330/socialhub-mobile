import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
const L=new GLTFLoader(), T=new THREE.TextureLoader();
const cache=new Map(); const once=(k,f)=>{ if(!cache.has(k)) cache.set(k,f()); return cache.get(k); };
const tex=(u,srgb)=>once(u,()=>T.loadAsync(u).then(t=>{t.flipY=false;t.colorSpace=srgb?THREE.SRGBColorSpace:THREE.NoColorSpace;t.anisotropy=4;return t;}));
const bin=u=>once(u,()=>fetch(u).then(r=>{if(!r.ok)throw new Error(u+r.status);return r.arrayBuffer();}));
const glb=async u=>L.parseAsync((await bin(u)).slice(0),'');
const mask=(m)=>{const b=atob(m.mask);return (t)=>(b.charCodeAt(t>>3)>>(t&7))&1;};
let R;
window.shot=async({sex,items=[],clip='',time=0,cams=[{az:0}],w=420,h=760,bg='#dfe3ea',nobodymask=false,plain=false,cols=0,hideBody=false,bodyGlb='',bodyBase='',flat=false,smooth=true,facePatch='',wire=false})=>{
  if(!R){R=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});R.outputColorSpace=THREE.SRGBColorSpace;R.toneMapping=THREE.ACESFilmicToneMapping;R.toneMappingExposure=1.05;}
  const S=new THREE.Scene();S.background=new THREE.Color(bg);
  S.add(new THREE.HemisphereLight(0xffffff,0x9a9aa8,2.0));const k=new THREE.DirectionalLight(0xfff4e6,2.2);k.position.set(1.5,3,3);S.add(k);const r=new THREE.DirectionalLight(0xdfe8ff,1.0);r.position.set(-2,2.5,-2.5);S.add(r);
  const A='/repo/assets/avatars/';
  const g=await glb(bodyGlb||A+sex+'.glb');let body;g.scene.traverse(n=>{if(n.isSkinnedMesh)body=n;});S.add(g.scene);body.frustumCulled=false;
  body.material=plain?new THREE.MeshStandardMaterial({color:0xd8a888,roughness:.8}):new THREE.MeshStandardMaterial({map:await tex(bodyBase||A+sex+'_base.jpg',true),normalMap:await tex(A+sex+'_normal.jpg'),metalnessMap:await tex(A+sex+'_mr.jpg'),roughnessMap:await tex(A+sex+'_mr.jpg'),metalness:1,roughness:1,side:THREE.DoubleSide});
  if(flat)body.material=new THREE.MeshBasicMaterial({map:await tex(bodyBase||A+sex+'_base.jpg',true)});
  else if(smooth&&!plain)body.material.onBeforeCompile=sh=>{sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vR;varying float vN;').replace('#include <begin_vertex>','#include <begin_vertex>\nvR=position;vN=normalize(normal).z;');sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vR;varying float vN;').replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nfloat sf=smoothstep(0.,.25,vN)*smoothstep(1.41,1.47,vR.y)*(1.-smoothstep(.12,.16,abs(vR.x)));normal=normalize(mix(normal,nonPerturbedNormal,sf));');};
  const ms=[];let i=0;const made=[];
  for(const it of items){const q=await glb(it.glb);let m;q.scene.traverse(n=>{if(n.isMesh)m=n;});const lk=m.userData.garmentLook||{};
    const mat=new THREE.MeshStandardMaterial({color:it.color??0xffffff,map:it.base?await tex(it.base,true):null,normalMap:it.normal?await tex(it.normal):null,roughness:lk.roughness??.85,metalness:lk.metalness??0,side:THREE.DoubleSide});
    if(it.base&&lk.wrap==='repeat')for(const t of [mat.map,mat.normalMap,it.alpha?await tex(it.alpha):null])if(t){t.wrapS=t.wrapT=THREE.RepeatWrapping;t.needsUpdate=true;}
    if(it.alpha){mat.alphaMap=await tex(it.alpha);mat.alphaTest=lk.alphaTest??.45;}
    if(it.wire){mat.wireframe=true;}
    let mesh;if(m.isSkinnedMesh){mesh=new THREE.SkinnedMesh(m.geometry,mat);body.parent.add(mesh);mesh.bind(body.skeleton,body.bindMatrix);}else{mesh=new THREE.Mesh(m.geometry,mat);S.add(mesh);}
    mesh.frustumCulled=false;mesh.renderOrder=++i;made.push([mesh,lk,it.glb]);if(m.userData.hidesBodyTriangles&&!nobodymask)ms.push(mask(m.userData.hidesBodyTriangles));}
  const hem=Math.min(...made.map(x=>x[1].hem??9));if(hem<9)for(const [m,,u] of made)if(/_shoes_/.test(u)){const ix=m.geometry.index.array,P=m.geometry.attributes.position,o=[];for(let t=0;t<ix.length;t+=3)if(Math.min(P.getY(ix[t]),P.getY(ix[t+1]),P.getY(ix[t+2]))<hem+.03)o.push(ix[t],ix[t+1],ix[t+2]);m.geometry.setIndex(o);}
  if(facePatch){const q=JSON.parse(new TextDecoder().decode(await bin(facePatch+'_patch.json')));const G=new THREE.BufferGeometry();G.setAttribute('position',new THREE.Float32BufferAttribute(q.pos,3));G.setAttribute('normal',new THREE.Float32BufferAttribute(q.nor,3));G.setAttribute('uv',new THREE.Float32BufferAttribute(q.uv,2));G.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(q.j,4));G.setAttribute('skinWeight',new THREE.Float32BufferAttribute(q.w,4));G.setIndex(q.idx);
    const fm=new THREE.MeshStandardMaterial(plain?{color:0xd8a888,roughness:.8,wireframe:wire}:{map:await tex(facePatch+'_newface.png',true),roughness:sex==='male'?.45:.65,metalness:0,side:THREE.DoubleSide,wireframe:wire});const me=new THREE.SkinnedMesh(G,fm);body.parent.add(me);me.bind(body.skeleton,body.bindMatrix);me.frustumCulled=false;ms.push(mask({mask:q.mask}));}
  if(ms.length){const ix=body.geometry.index.array,o=[];for(let t=0;t<ix.length/3;t++)if(!ms.some(f=>f(t)))o.push(ix[t*3],ix[t*3+1],ix[t*3+2]);body.geometry.setIndex(o);}
  if(hideBody)body.visible=false;
  if(clip){const c=await glb(A+'clips.glb');const own=c.animations.find(a=>a.name===clip+(sex==='female'?'.f':''))||c.animations.find(a=>a.name===clip);if(!own)throw new Error('clip '+clip+' '+c.animations.map(a=>a.name));const mx=new THREE.AnimationMixer(g.scene);const cl=own.clone();if(!own.name.endsWith('.f')&&sex==='female'){let h1,h2;g.scene.traverse(n=>{if(/Hips$/.test(n.name))h1=n;});c.scene.traverse(n=>{if(/Hips$/.test(n.name))h2=n;});const q=h1.position.y/h2.position.y;for(const t of cl.tracks)if(/Hips\.position$/.test(t.name))t.values=t.values.map(v=>v*q);}mx.clipAction(cl).play();mx.setTime(time*cl.duration);}
  S.updateMatrixWorld(true);
  const C=cols||cams.length,Rr=Math.ceil(cams.length/C);R.setSize(w*C,h*Rr);R.setScissorTest(true);
  const head=body.skeleton.bones.find(b=>/Head$/.test(b.name)),hips=body.skeleton.bones.find(b=>/Hips$/.test(b.name)),lf=body.skeleton.bones.find(b=>/LeftFoot$/.test(b.name)),v=new THREE.Vector3();
  cams.forEach((c,n)=>{const cam=c.ortho?new THREE.OrthographicCamera(-c.ortho*w/h/2,c.ortho*w/h/2,c.ortho/2,-c.ortho/2,.05,50):new THREE.PerspectiveCamera(c.fov??24,w/h,.05,50);let t=new THREE.Vector3(0,c.y??.95,0);if(c.at==='head'){head.getWorldPosition(v);t.copy(v).y+=c.dy??.08;}if(c.at==='hips'){hips.getWorldPosition(v);t.copy(v).y+=c.dy??0;}if(c.at==='chest'){hips.getWorldPosition(v);t.copy(v).y+=.35;}if(c.at==='feet'){t.set(0,.12,.05);}
    const d=c.d??4.8,az=(c.az??0)*Math.PI/180,el=(c.el??4)*Math.PI/180;cam.position.set(t.x+d*Math.sin(az)*Math.cos(el),t.y+d*Math.sin(el),t.z+d*Math.cos(az)*Math.cos(el));cam.lookAt(t);
    const x=(n%C)*w,y=(Rr-1-Math.floor(n/C))*h;R.setViewport(x,y,w,h);R.setScissor(x,y,w,h);R.render(S,cam);});
  body.geometry.dispose();
  return R.domElement.toDataURL('image/png');
};
window.ready=true;
