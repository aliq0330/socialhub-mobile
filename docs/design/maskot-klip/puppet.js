// The mascot as a paper puppet: every part is a mesh whose points are moved by simple functions. Coordinates are those of the source picture (1312 x 1199).
import * as THREE from './three.js';
const W=1312,H=1199;
export const ss=(a,b,x)=>{x=Math.min(1,Math.max(0,(x-a)/(b-a)));return x*x*(3-2*x)};
const rot=(x,y,cx,cy,a)=>{const c=Math.cos(a),s=Math.sin(a),u=x-cx,v=y-cy;return [cx+u*c-v*s,cy+u*s+v*c]};
export const REST={x:0,y:0,sx:1,sy:1,lean:0,hip:0,footL:0,footR:0,head:0,headY:0,earL:0,earR:0,tuft:0,jaw:1,eyeL:1,eyeR:1,armL:0,armR:0,handL:0,handR:0,tail:0,tip:0,bell:0};
export async function makePuppet(cw,ch,ox,oy,k){
  const cv=document.createElement('canvas');const r=new THREE.WebGLRenderer({canvas:cv,alpha:true,antialias:true,preserveDrawingBuffer:true});
  r.setSize(cw,ch,false);r.setClearColor(0,0);r.outputColorSpace=THREE.LinearSRGBColorSpace;
  const cam=new THREE.OrthographicCamera(0,cw,0,ch,-10,10),sc=new THREE.Scene(),L={};
  const order=['tail','body','head','brow','eyeL','eyeR','shutL','shutR','bell','armL','armR'];
  const file={eyeL:'eyeOpen',eyeR:'eyeOpen',shutL:'eyeShut',shutR:'eyeShut'};
  for(const [i,n] of order.entries()){
    const t=await new THREE.TextureLoader().loadAsync(`p/${file[n]||n}.png`);t.colorSpace=THREE.NoColorSpace;t.premultiplyAlpha=true;t.anisotropy=8;t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;
    const g=new THREE.PlaneGeometry(1,1,64,60);const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({map:t,transparent:true,depthTest:false,side:THREE.DoubleSide,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor}));
    m.renderOrder=i;m.frustumCulled=false;sc.add(m);L[n]={m,g,uv:g.attributes.uv,p:g.attributes.position};
  }
  return {canvas:cv,draw(q){const P={...REST,...q};
    const body=(x,y)=>{const h=Math.max(0,(1165-y)/600);
      const f=ss(960,1060,y);y-=f*(x<664?P.footL:P.footR);
      x+=P.hip*Math.exp(-(((y-880)/170)**2))*ss(1150,1000,y);
      x+=P.lean*h*h; return [x,y]};
    const neck=body(672,590),lr=P.lean*2/600*.55;
    const head=(x,y)=>{
      const R=Math.hypot(x-660,y-400);
      if(y<330){const w=ss(330,410,R);if(x<575)[x,y]=rot(x,y,440,190,P.earL*w);else if(x>800)[x,y]=rot(x,y,905,200,P.earR*w)}
      x+=P.tuft*ss(140,10,y)*ss(110,40,Math.abs(x-730));
      if(y>441&&y<598){const w=ss(125,50,Math.abs(x-707)),s=P.jaw;const o=y<528?441+(y-441)*s:441+87*s+(y-528)*(157-87*s)/70;y+=(o-y)*w}
      [x,y]=rot(x,y,672,580,P.head+lr);return [x+neck[0]-672,y+neck[1]-590+P.headY]};
    const eye=(e,cy)=>(x,y)=>[x,cy+(y-cy)*e];
    const arm=(px,py,d,a,h)=>(x,y)=>{const u=(px-x)*d,w=ss(-15,95,u),w2=ss(110,190,u);
      let [X,Y]=rot(x,y,px-d*165,py+38,h*w2);[X,Y]=rot(X,Y,px,py,a*w);return body2(X,Y,px,py)};
    const sh=(px,py)=>{const b=body(px,py);return [b[0]-px,b[1]-py]};
    const body2=(x,y,px,py)=>{const s=sh(px,py);const r=rot(x,y,px,py,lr);return [r[0]+s[0],r[1]+s[1]]};
    const F={body,head,
      brow:(x,y)=>head(x+4*P.eyeR,y-37*ss(0,.6,P.eyeR)),
      eyeL:(x,y)=>head(...eye(P.eyeL,392)(x,y)),
      eyeR:(x,y)=>{let X=850+(x-570)*.84,Y=367+(y-354)*.88;return head(...eye(P.eyeR,398)(X,Y))},
      shutL:(x,y)=>head(572-(x-850)*1.08,(y-385)*1.08+374),shutR:head,
      tail:(x,y)=>{const d=Math.hypot(x-470,y-1020);[x,y]=rot(x,y,352,905,P.tip*ss(960,820,y));[x,y]=rot(x,y,470,1020,P.tail*ss(20,230,d));const b=body(500,1000);return [x+b[0]-500,y+b[1]-1000]},
      bell:(x,y)=>{[x,y]=rot(x,y,689,614,P.bell);return body2(x,y,689,614)},
      armL:arm(528,668,1,P.armL,P.handL),armR:arm(815,668,-1,-P.armR,-P.handR)};
    for(const n of order){const l=L[n];l.m.visible=true;
      if(n=='eyeL')l.m.visible=P.eyeL>.16;if(n=='shutL')l.m.visible=P.eyeL<=.16;if(n=='eyeR')l.m.visible=P.eyeR>.16;if(n=='shutR')l.m.visible=P.eyeR<=.16;
      for(let i=0;i<l.p.count;i++){let [x,y]=F[n](l.uv.getX(i)*W,(1-l.uv.getY(i))*H);
        x=664+(x-664)*P.sx+P.x;y=1170+(y-1170)*P.sy+P.y;l.p.setXYZ(i,ox+x*k,oy+y*k,0)}
      l.p.needsUpdate=true}
    r.render(sc,cam);return cv}}
}
