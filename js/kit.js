/* Lab Safe Hero · kit.js
   Modelling kit: everything solid is merged into a few meshes (colour, roughness, metalness and
   baked soft shade live in the vertices), printed labels share one atlas, organic shapes are
   sculpted from distance functions, and soft shade is baked once on the GPU at start-up. */
(function(){
'use strict';
const T=window.THREE; if(!T) return;
const LSH=window.LSH=window.LSH||{};
const V3=T.Vector3, TAU=Math.PI*2;
const clamp=(v,a,b)=>v<a?a:v>b?b:v, lerp=(a,b,k)=>a+(b-a)*k;
const smooth=(a,b,x)=>{ x=clamp((x-a)/(b-a),0,1); return x*x*(3-2*x); };
const AO_MAX=1.5;                       // baked shade is stored as value / AO_MAX in 8 bits

/* ---------- colour response: keeps product colours true, rolls whites off softly ---------- */
T.ShaderChunk.tonemapping_pars_fragment=T.ShaderChunk.tonemapping_pars_fragment.replace(
  'vec3 CustomToneMapping( vec3 color ) { return color; }',
  `vec3 CustomToneMapping( vec3 color ) {
    const float S = 0.76; color *= toneMappingExposure;
    float x = min( color.r, min( color.g, color.b ) );
    color -= x < 0.08 ? x - 6.25 * x * x : 0.04;
    float peak = max( color.r, max( color.g, color.b ) );
    if ( peak < S ) return color;
    float d = 1.0 - S, np = 1.0 - d * d / ( peak + d - S );
    color *= np / peak;
    return mix( color, vec3( np ), 1.0 - 1.0 / ( 0.15 * ( peak - np ) + 1.0 ) );
  }`);

/* ---------- materials ---------- */
const mats={};
/** finish: colour, roughness, metalness, cloth (soft fuzzy edge light), alpha */
function finish(c,ro=0.6,me=0,cl=0,a=1){ const k=c+','+ro+','+me+','+cl+','+a; if(mats[k]) return mats[k];
  const q=new T.Color(c); return mats[k]={r:q.r,g:q.g,b:q.b,ro,me,cl,a}; }

/** opaque material that reads roughness / metalness / shade / cloth from the `surf` attribute */
function solidMaterial(o){
  o=o||{}; const floorMap=o.floorMap; delete o.floorMap;
  const m=new T.MeshStandardMaterial(Object.assign({vertexColors:true},o));
  m.onBeforeCompile=s=>{
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec4 surf; varying vec4 vSurf;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvSurf=surf;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec4 vSurf; uniform float shadeMul;')
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=vSurf.x;')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor=vSurf.y;')
      .replace('#include <aomap_fragment>',`
        float shade=vSurf.z*${AO_MAX.toFixed(1)}*shadeMul, sk=smoothstep(0.88,0.97,vSurf.w), cl=mix(vSurf.w,0.28,sk);
        float nv=saturate(dot(geometryNormal,geometryViewDir));
        vec3 shc=mix(vec3(shade),pow(vec3(max(shade,0.02)),vec3(0.34,0.58,0.70)),sk);
        reflectedLight.indirectDiffuse*=shc*(1.0+cl*0.9*pow(1.0-nv,2.5));
        reflectedLight.indirectSpecular*=saturate(shade*1.15)*(1.0-0.75*cl);
        reflectedLight.directDiffuse*=mix(0.62,1.0,smoothstep(0.05,0.5,shade))*(1.0+cl*0.5*pow(1.0-nv,3.0));
        reflectedLight.directSpecular*=smoothstep(0.02,0.45,shade)*(1.0-0.75*cl);`);
    s.uniforms.shadeMul=m.userData.shadeMul=m.userData.shadeMul||{value:1};
  };
  m.customProgramCacheKey=()=>'lsh-solid'+(o.map?1:0);
  return m;
}
/** clear glass and liquids: reflections stay bright while the body stays see-through */
function glassMaterial(o){
  const m=new T.MeshStandardMaterial(Object.assign({vertexColors:true,transparent:true,depthWrite:false,roughness:0.06,metalness:0,
    blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,blendEquation:T.AddEquation,envMapIntensity:1.25},o||{}));
  m.onBeforeCompile=s=>{ s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
      float gnv=saturate(dot(geometryNormal,geometryViewDir)), rim=pow(1.0-gnv,3.0);
      float ga=saturate(diffuseColor.a+rim*0.35);
      vec3 gd=(reflectedLight.directDiffuse+reflectedLight.indirectDiffuse)*ga, gs=(reflectedLight.directSpecular+reflectedLight.indirectSpecular)*mix(0.42,1.0,smoothstep(0.05,0.09,diffuseColor.a));   // window panes mirror less than glassware
      gl_FragColor=vec4(gd+gs,saturate(ga+max(gs.r,max(gs.g,gs.b))*0.5));`); };
  m.customProgramCacheKey=()=>'lsh-glass';
  return m;
}

/* ---------- geometry batch ---------- */
const E0=new T.Euler(), Q0=new T.Quaternion(), M0=new T.Matrix4(), VA=new V3(), VB=new V3();
const FACES=[[1,2,0,1,'x+'],[2,1,0,-1,'x-'],[2,0,1,1,'y+'],[0,2,1,-1,'y-'],[0,1,2,1,'z+'],[1,0,2,-1,'z-']];
class Batch{
  constructor(o={}){ this.P=[]; this.N=[]; this.C=[]; this.S=[]; this.U=[]; this.I=[]; this.n=0; this.m=new T.Matrix4(); this.st=[];
    this.tess=o.tess||0.45; this.uv=!!o.uv; this.alpha=!!o.alpha; this.fix=o.fix||null; }   // fix: constant atlas point for unprinted parts
  save(){ this.st.push(this.m.clone()); return this; }
  load(){ this.m=this.st.pop(); return this; }
  move(x,y,z,ry=0,rx=0,rz=0,s=1){ E0.set(rx,ry,rz,'YXZ'); M0.compose(VA.set(x,y,z),Q0.setFromEuler(E0),VB.setScalar(s)); this.m.multiply(M0); return this; }
  at(x,y,z,ry,fn,rx,rz,s){ this.save().move(x,y,z,ry||0,rx||0,rz||0,s||1); fn(this); return this.load(); }
  _in(x,y,z,o,fn){ this.save().move(x||0,y||0,z||0,o.ry||0,o.rx||0,o.rz||0,1); fn(); return this.load(); }
  v(x,y,z,a,b,c,m,u,w){ const e=this.m.elements;
    this.P.push(e[0]*x+e[4]*y+e[8]*z+e[12],e[1]*x+e[5]*y+e[9]*z+e[13],e[2]*x+e[6]*y+e[10]*z+e[14]);
    const i=e[0]*a+e[4]*b+e[8]*c, j=e[1]*a+e[5]*b+e[9]*c, k=e[2]*a+e[6]*b+e[10]*c, l=Math.sqrt(i*i+j*j+k*k)||1;
    this.N.push(i/l,j/l,k/l); if(this.alpha) this.C.push(m.r,m.g,m.b,m.a); else this.C.push(m.r,m.g,m.b);
    this.S.push(m.ro,m.me,1/AO_MAX,m.cl); if(this.uv){ const f=this.fix; this.U.push(f?f[0]:u||0,f?f[1]:w||0); } return this.n++; }
  grid(base,nu,nv){ for(let j=0;j<nv-1;j++) for(let i=0;i<nu-1;i++){ const a=base+j*nu+i, b=a+1, c=a+nu+1, d=a+nu; this.I.push(a,b,c,a,c,d); } }
  /** box with rounded edges; o: r radius, s bevel steps, t max quad size, skip faces ('y-z-'), rx ry rz */
  rbox(m,w,h,d,x,y,z,o={}){ const D=[w,h,d], r=Math.max(0,Math.min(o.r==null?0.008:o.r,w*0.49,h*0.49,d*0.49)), s=r>0?(o.s||(r>0.03?3:r>0.012?2:1)):0, tt=o.t||this.tess;
    const ax=D.map(L=>{ const c=L/2-r, a=[]; for(let j=s;j>0;j--) a.push([-c,-Math.tan(Math.PI/4*j/s)]);
      const n=Math.max(1,Math.ceil(2*c/tt)); for(let i=0;i<=n;i++) a.push([-c+2*c*i/n,0]); for(let j=1;j<=s;j++) a.push([c,Math.tan(Math.PI/4*j/s)]); return a; });
    return this._in(x,y,z,o,()=>{ const q=[0,0,0], p=[0,0,0];
      for(const [a,b,c,g,nm] of FACES){ if(o.skip&&o.skip.includes(nm)) continue; const U=ax[a],W=ax[b],base=this.n;
        for(const wv of W) for(const uv of U){ q[a]=uv[1]; q[b]=wv[1]; q[c]=g; const l=Math.hypot(q[0],q[1],q[2]);
          p[a]=uv[0]+r*q[a]/l; p[b]=wv[0]+r*q[b]/l; p[c]=g*(D[c]/2-r)+r*q[c]/l; this.v(p[0],p[1],p[2],q[0]/l,q[1]/l,q[2]/l,m); }
        this.grid(base,U.length,W.length); } }); }
  /** surface of revolution about y; prof = [[r,y,(finish)],…] bottom to top; corners sharper than 50° stay crisp */
  lathe(m,prof,x,y,z,o={}){ const n=prof.length-1, a0=o.a0||0, a1=o.a1==null?TAU:o.a1, R=Math.max(...prof.map(p=>p[0]));
    const seg=o.seg||clamp(Math.round((10+R*110)*(a1-a0)/TAU),6,44), sx=o.sx||1, sz=o.sz||1, S=[];
    for(let j=0;j<n;j++){ const dr=prof[j+1][0]-prof[j][0], dy=prof[j+1][1]-prof[j][1], l=Math.hypot(dr,dy)||1e-9; S.push([dy/l,-dr/l,l]); }
    const joint=j=>{ const a=S[j-1], b=S[j]; if(!a||!b) return null; if(a[0]*b[0]+a[1]*b[1]<0.42) return null; if(a[2]>2.5*b[2]) return a; if(b[2]>2.5*a[2]) return b; const i=a[0]+b[0], k=a[1]+b[1], l=Math.hypot(i,k); return [i/l,k/l]; };
    return this._in(x,y,z,o,()=>{ let cur=m;
      for(let j=0;j<n;j++){ if(prof[j][2]) cur=prof[j][2]; if(prof[j][0]<1e-6&&prof[j+1][0]<1e-6) continue; const base=this.n, na=joint(j)||S[j], nb=joint(j+1)||S[j];
        [[prof[j],na],[prof[j+1],nb]].forEach(([p,q],e)=>{ for(let i=0;i<=seg;i++){ const t=a0+(a1-a0)*i/seg, sn=Math.sin(t), cs=Math.cos(t); this.v(p[0]*sn*sx,p[1],p[0]*cs*sz,q[0]*sn/sx,q[1],q[0]*cs/sz,cur,i/seg,e); } });
        this.grid(base,seg+1,2); } }); }
  /** cylinder / cone centred on y with softened rims; o: b bevel, open 't' 'b' 'tb', seg, rx ry rz */
  cyl(m,rb,rt,h,x,y,z,o={}){ const b=Math.min(o.b==null?0.003:o.b,Math.max(rb,rt)*0.45,h*0.45), op=o.open||'', k=h/2, bb=Math.min(b,rb*0.9), bt=Math.min(b,rt*0.9), p=[];
    if(!op.includes('b')) p.push([0,-k]); if(bb>1e-5){ p.push([rb-bb,-k],[rb,-k+bb]); } else p.push([rb,-k]);
    if(bt>1e-5){ p.push([rt,k-bt],[rt-bt,k]); } else p.push([rt,k]); if(!op.includes('t')) p.push([0,k]);
    return this.lathe(m,p,x,y,z,o); }
  ball(m,r,x,y,z,o={}){ const sx=(o.sx||1)*r, sy=(o.sy||1)*r, sz=(o.sz||1)*r, nu=o.seg||clamp(Math.round(10+r*110),8,32), nv=Math.max(4,Math.round(nu*0.55*((o.t1||Math.PI)-(o.t0||0))/Math.PI)), t0=o.t0||0, t1=o.t1||Math.PI;
    return this._in(x,y,z,o,()=>{ const base=this.n; for(let j=0;j<=nv;j++){ const t=t1+(t0-t1)*j/nv, st=Math.sin(t), ct=Math.cos(t); for(let i=0;i<=nu;i++){ const f=i/nu*TAU, a=st*Math.sin(f), c=st*Math.cos(f); this.v(a*sx,ct*sy,c*sz,a/sx,ct/sy,c/sz,m); } } this.grid(base,nu+1,nv+1); }); }
  torus(m,R,r,x,y,z,o={}){ const nu=o.seg||clamp(Math.round(14+R*90),10,40), nv=o.seg2||8, a1=o.arc||TAU; return this._in(x,y,z,o,()=>{ const base=this.n;
      for(let j=0;j<=nv;j++) for(let i=0;i<=nu;i++){ const u=a1*i/nu, w=TAU*j/nv, c=Math.cos(w), s=Math.sin(w); this.v((R+r*c)*Math.cos(u),(R+r*c)*Math.sin(u),r*s,c*Math.cos(u),c*Math.sin(u),s,m); } this.grid(base,nu+1,nv+1); }); }
  /** smooth cable / hose through points; r number or f(0..1); o: n samples, seg sides, closed, cap */
  tube(m,pts,r,o={}){ const rf=typeof r==='function'?r:()=>r, seg=o.seg||8; let path;
    if(o.raw) path=pts.map(p=>p.isVector3?p.clone():new V3(p[0],p[1],p[2]));
    else { const c=new T.CatmullRomCurve3(pts.map(p=>new V3(p[0],p[1],p[2])),!!o.closed,'centripetal'); path=c.getSpacedPoints(o.n||Math.max(8,Math.round(c.getLength()/0.018))); }
    const n=path.length, tg=path.map((p,i)=>{ const a=path[o.closed?(i-1+n-1)%(n-1):Math.max(0,i-1)], b=path[o.closed?(i+1)%(n-1):Math.min(n-1,i+1)]; return b.clone().sub(a).normalize(); });
    let nr=new V3(0,1,0); if(Math.abs(tg[0].y)>0.9) nr.set(1,0,0); nr.addScaledVector(tg[0],-nr.dot(tg[0])).normalize(); const base=this.n, bi=new V3(); let rows=0;
    const ring=(c,ra,ax,push)=>{ for(let k=0;k<=seg;k++){ const f=k/seg*TAU, a=Math.cos(f), b=Math.sin(f), x=nr.x*a+bi.x*b, y=nr.y*a+bi.y*b, z=nr.z*a+bi.z*b, q=Math.sqrt(1-push*push); this.v(c.x+x*ra,c.y+y*ra,c.z+z*ra,x*q+ax.x*push,y*q+ax.y*push,z*q+ax.z*push,m,k/seg,rows); } rows++; };
    const cap=o.cap!==false&&!o.closed;
    for(let i=0;i<n;i++){ if(i){ nr.addScaledVector(tg[i],-nr.dot(tg[i])).normalize(); } bi.crossVectors(tg[i],nr); const ra=rf(i/(n-1));
      if(i===0&&cap) [[1,0.02],[0.7,0.7]].forEach(([a,b])=>ring(path[0].clone().addScaledVector(tg[0],-ra*a*(o.flat?0.05:0.8)),ra*b,tg[0],-Math.min(0.99,a)));
      ring(path[i],ra,tg[i],0);
      if(i===n-1&&cap) [[0.7,0.7],[1,0.02]].forEach(([a,b])=>ring(path[i].clone().addScaledVector(tg[i],ra*a*(o.flat?0.05:0.8)),ra*b,tg[i],Math.min(0.99,a))); }
    this.grid(base,seg+1,rows); return this; }
  /** pipe along straight runs with rounded bends of radius o.f */
  pipe(m,pts,r,o={}){ const P=pts.map(p=>new V3(p[0],p[1],p[2])), f=o.f||r*2.6, out=[P[0]];
    for(let i=1;i<P.length-1;i++){ const a=P[i-1],b=P[i],c=P[i+1], u=a.clone().sub(b), w=c.clone().sub(b), k=Math.min(f,u.length()*0.49,w.length()*0.49); u.setLength(k); w.setLength(k);
      for(let j=0;j<=6;j++){ const t=j/6; out.push(b.clone().addScaledVector(u,(1-t)*(1-t)).addScaledVector(w,t*t)); } } out.push(P[P.length-1]);
    return this.tube(m,out,r,Object.assign({seg:12,flat:true},o,{raw:true})); }
  /** flat profile pushed along z, softened edges; outline CCW [[x,y],…]; o: b bevel, holes, smooth (deg) */
  slab(m,outline,depth,x,y,z,o={}){ const b=o.b==null?Math.min(0.004,depth*0.3):o.b, cosT=Math.cos((o.smooth==null?40:o.smooth)*Math.PI/180), k=depth/2;
    const ringData=(pts,sg)=>{ const n=pts.length, en=pts.map((p,i)=>{ const q=pts[(i+1)%n], dx=q[0]-p[0], dy=q[1]-p[1], l=Math.hypot(dx,dy)||1e-9; return [dy/l*sg,-dx/l*sg]; });
      return pts.map((p,i)=>{ const a=en[(i-1+n)%n], c=en[i], i0=a[0]+c[0], j0=a[1]+c[1], l=Math.hypot(i0,j0)||1e-9, mx=i0/l, my=j0/l, s=1/Math.max(0.5,mx*c[0]+my*c[1]); return {p,a,c,mx:mx*s,my:my*s,sm:a[0]*c[0]+a[1]*c[1]>cosT,nm:[mx,my]}; }); };
    const area=p=>p.reduce((a,q,i)=>{ const n=p[(i+1)%p.length]; return a+q[0]*n[1]-n[0]*q[1]; },0), turn=(p,ccw)=>(area(p)>0)===ccw?p:p.slice().reverse();
    return this._in(x,y,z,o,()=>{ const rings=[[turn(outline,true),1]].concat((o.holes||[]).map(h=>[turn(h,false),-1])), inset=[];
      rings.forEach(([pts,sg])=>{ const R=ringData(pts,1), n=R.length, ins=R.map(q=>[q.p[0]-q.mx*b,q.p[1]-q.my*b]); inset.push(ins);
        for(let i=0;i<n;i++){ const A=R[i], B=R[(i+1)%n], na=A.sm?A.nm:A.c, nb=B.sm?B.nm:A.c, ia=ins[i], ib=ins[(i+1)%n], base=this.n;
          [[ia,ib,-k,-1],[A.p,B.p,-k+b,0],[A.p,B.p,k-b,0],[ia,ib,k,1]].forEach(([p,q,zz,nz])=>{ const f=nz?0:1; this.v(p[0],p[1],zz,na[0]*f,na[1]*f,nz,m); this.v(q[0],q[1],zz,nb[0]*f,nb[1]*f,nz,m); });
          this.grid(base,2,4); } });
      const flat=[].concat(...inset), tri=T.ShapeUtils.triangulateShape(inset[0].map(p=>new T.Vector2(p[0],p[1])),inset.slice(1).map(h=>h.map(p=>new T.Vector2(p[0],p[1]))));
      [1,-1].forEach(s=>{ const base=this.n; flat.forEach(p=>this.v(p[0],p[1],k*s,0,0,s,m)); tri.forEach(t=>s>0?this.I.push(base+t[0],base+t[1],base+t[2]):this.I.push(base+t[0],base+t[2],base+t[1])); }); }); }
  /** any indexed positions/normals, e.g. a sculpted shape */
  raw(m,g,x=0,y=0,z=0,o={}){ return this._in(x,y,z,o,()=>{ const base=this.n, P=g.P, N=g.N, s=o.s||1; for(let i=0;i<P.length;i+=3) this.v(P[i]*s,P[i+1]*s,P[i+2]*s,N[i],N[i+1],N[i+2],typeof m==='function'?m(P[i],P[i+1],P[i+2],N[i],N[i+1],N[i+2]):m); for(const i of g.I) this.I.push(base+i); }); }
  plane(m,w,h,x,y,z,o={}){ const nu=Math.max(1,Math.ceil(w/(o.t||this.tess)))+1, nv=Math.max(1,Math.ceil(h/(o.t||this.tess)))+1; return this._in(x,y,z,o,()=>{ const base=this.n; for(let j=0;j<nv;j++) for(let i=0;i<nu;i++) this.v(-w/2+w*i/(nu-1),-h/2+h*j/(nv-1),0,0,0,1,m,i/(nu-1),j/(nv-1)); this.grid(base,nu,nv); }); }
  /** printed quad facing +z using an atlas rectangle */
  label(m,rc,w,h,x,y,z,o={}){ return this._in(x,y,z,o,()=>{ const base=this.n, keep=this.fix; this.fix=null; for(let j=0;j<2;j++) for(let i=0;i<2;i++) this.v((i-0.5)*w,(j-0.5)*h,0,0,0,1,m,lerp(rc.u0,rc.u1,i),lerp(rc.v0,rc.v1,j)); this.grid(base,2,2); this.fix=keep; }); }
  /** printed label wrapped round a cylinder of radius r, centred on angle o.ry (0 faces +z) */
  wrap(m,rc,r,h,x,y,z,o={}){ const arc=o.arc||Math.PI, n=o.seg||12; return this._in(x,y,z,o,()=>{ const base=this.n, keep=this.fix; this.fix=null; for(let j=0;j<2;j++) for(let i=0;i<=n;i++){ const t=(i/n-0.5)*arc, s=Math.sin(t), c=Math.cos(t), q=o.r1?lerp(r,o.r1,j):r; this.v(q*s,(j-0.5)*h,q*c,s,0,c,m,lerp(rc.u0,rc.u1,i/n),lerp(rc.v0,rc.v1,j)); } this.grid(base,n+1,2); this.fix=keep; }); }
  /** round printed dial */
  disc(m,rc,r,x,y,z,o={}){ const n=o.seg||36; return this._in(x,y,z,o,()=>{ const keep=this.fix, um=(rc.u0+rc.u1)/2, vm=(rc.v0+rc.v1)/2, ur=(rc.u1-rc.u0)/2, vr=(rc.v1-rc.v0)/2; this.fix=null; const c=this.v(0,0,0,0,0,1,m,um,vm); for(let i=0;i<=n;i++){ const t=i/n*TAU, a=Math.cos(t), b=Math.sin(t); this.v(a*r,b*r,0,0,0,1,m,um+a*ur,vm+b*vr); if(i) this.I.push(c,c+i,c+i+1); } this.fix=keep; }); }
  /** curved sheet from a function (u,v)→[x,y,z]; colour may vary: mf(x,y,z,u,v) */
  sheet(m,f,nu,nv,o={}){ return this._in(o.x,o.y,o.z,o,()=>{ const e=1e-3, pt=(u,v)=>f(u,v), rows=o.two?[1,-1]:[1]; rows.forEach(sg=>{ const base=this.n; for(let j=0;j<=nv;j++) for(let i=0;i<=nu;i++){ const u=i/nu, v=j/nv, p=pt(u,v), a=pt(u+e,v), b=pt(u-e,v), c=pt(u,v+e), d=pt(u,v-e), x1=a[0]-b[0],y1=a[1]-b[1],z1=a[2]-b[2],x2=c[0]-d[0],y2=c[1]-d[1],z2=c[2]-d[2]; let nx=y1*z2-z1*y2, ny=z1*x2-x1*z2, nz=x1*y2-y1*x2; if(Math.hypot(nx,ny,nz)<1e-14) ny=1e-9; const t=o.uvf?o.uvf(p,nx,ny,nz):[u*(o.ur||1),v*(o.vr||1)]; this.v(p[0],p[1],p[2],nx*sg,ny*sg,nz*sg,typeof m==='function'?m(p[0],p[1],p[2],u,v):m,t[0],t[1]); }
      for(let j=0;j<nv;j++) for(let i=0;i<nu;i++){ const a=base+j*(nu+1)+i, b=a+1, c=a+nu+2, d=a+nu+1; if(sg>0) this.I.push(a,b,c,a,c,d); else this.I.push(a,c,b,a,d,c); } }); }); }
  geometry(){ const g=new T.BufferGeometry(); g.setAttribute('position',new T.BufferAttribute(new Float32Array(this.P),3)); g.setAttribute('normal',new T.BufferAttribute(new Float32Array(this.N),3));
    g.setAttribute('color',new T.BufferAttribute(new Float32Array(this.C),this.alpha?4:3)); g.setAttribute('surf',new T.BufferAttribute(Uint8Array.from(this.S,v=>Math.round(clamp(v,0,1)*255)),4,true));
    if(this.uv) g.setAttribute('uv',new T.BufferAttribute(new Float32Array(this.U),2)); g.setIndex(new T.BufferAttribute(this.n>65535?new Uint32Array(this.I):new Uint16Array(this.I),1)); return g; }
  mesh(mat,parent,cast=true){ const me=new T.Mesh(this.geometry(),mat); me.castShadow=cast; me.receiveShadow=true; me.userData.noPick=true; if(parent) parent.add(me); return me; }
}

/* ---------- printed labels ---------- */
class Atlas{
  constructor(size=2048,aniso=4,high=size,k=1){ this.S=size; this.H=high; this.k=k; const c=this.c=document.createElement('canvas'); c.width=size; c.height=high; this.g=c.getContext('2d'); this.g.fillStyle='#fff'; this.g.fillRect(0,0,size,high); this.x=16; this.y=0; this.row=16; this.used=0;
    this.tex=new T.CanvasTexture(c); this.tex.colorSpace=T.SRGBColorSpace; this.tex.anisotropy=aniso; this.white={u0:4/size,u1:6/size,v0:1-6/high,v1:1-4/high}; }
  put(w,h,draw){ w=Math.round(w*this.k); h=Math.round(h*this.k); const p=4, S=this.S, H=this.H; if(this.x+w+2*p>S){ this.x=0; this.y+=this.row; this.row=0; }
    if(this.y+h+2*p>H){ console.warn('label atlas full'); return this.white; }
    const t=document.createElement('canvas'); t.width=w; t.height=h; const g=t.getContext('2d'); draw(g,w,h); const X=this.x, Y=this.y; this.g.drawImage(t,X,Y,w+2*p,h+2*p); this.g.drawImage(t,X+p,Y+p);
    this.x+=w+2*p; this.row=Math.max(this.row,h+2*p); this.tex.needsUpdate=true; return {u0:(X+p)/S,u1:(X+p+w)/S,v0:1-(Y+p+h)/H,v1:1-(Y+p)/H,w,h,X:X+p,Y:Y+p}; }
}

/* ---------- sculpting: distance function → smooth mesh (surface nets) ---------- */
function sculpt(f,lo,hi,cell,o={}){
  cell*=LSH.detail||1; // phones get a slightly coarser model
  const B=4, nx=Math.ceil((hi[0]-lo[0])/cell/B)*B, ny=Math.ceil((hi[1]-lo[1])/cell/B)*B, nz=Math.ceil((hi[2]-lo[2])/cell/B)*B, X=nx+1, Y=ny+1, XY=X*Y;
  const F=new Float32Array(XY*(nz+1)).fill(1e9), id=new Int32Array(XY*(nz+1)).fill(-1), act=[], reach=B*cell*0.87*(o.reach||1.25);
  for(let k=0;k<nz;k+=B) for(let j=0;j<ny;j+=B) for(let i=0;i<nx;i+=B) if(Math.abs(f(lo[0]+(i+B/2)*cell,lo[1]+(j+B/2)*cell,lo[2]+(k+B/2)*cell))<reach) act.push(i,j,k);
  for(let a=0;a<act.length;a+=3) for(let k=act[a+2],ke=k+B;k<=ke;k++) for(let j=act[a+1],je=j+B;j<=je;j++) for(let i=act[a],ie=i+B;i<=ie;i++){ const q=i+j*X+k*XY; if(F[q]===1e9) F[q]=f(lo[0]+i*cell,lo[1]+j*cell,lo[2]+k*cell); }
  const P=[], N=[], I=[], c=[0,0,0,0,0,0,0,0], OF=[0,1,X,X+1,XY,XY+1,XY+X,XY+X+1], ED=[0,1,2,3,4,5,6,7,0,2,1,3,4,6,5,7,0,4,1,5,2,6,3,7], e=cell*(o.eps||0.3);
  for(let a=0;a<act.length;a+=3) for(let k=act[a+2],ke=k+B;k<ke;k++) for(let j=act[a+1],je=j+B;j<je;j++) for(let i=act[a],ie=i+B;i<ie;i++){
    const q=i+j*X+k*XY; let s=0; for(let t=0;t<8;t++){ c[t]=F[q+OF[t]]; if(c[t]<0) s|=1<<t; } if(s===0||s===255) continue;
    let x=0,y=0,z=0,n=0; for(let t=0;t<24;t+=2){ const u=ED[t], w=ED[t+1]; if((c[u]<0)===(c[w]<0)) continue; const r=c[u]/(c[u]-c[w]); x+=(u&1)+((w&1)-(u&1))*r; y+=((u>>1)&1)+(((w>>1)&1)-((u>>1)&1))*r; z+=(u>>2)+((w>>2)-(u>>2))*r; n++; }
    x=lo[0]+(i+x/n)*cell; y=lo[1]+(j+y/n)*cell; z=lo[2]+(k+z/n)*cell; let gx=0,gy=1,gz=0;
    for(let it=0;it<2;it++){ const A=f(x+e,y-e,z-e), Bq=f(x-e,y-e,z+e), C=f(x-e,y+e,z-e), D=f(x+e,y+e,z+e); gx=A-Bq-C+D; gy=-A-Bq+C+D; gz=-A+Bq-C+D; const l=Math.sqrt(gx*gx+gy*gy+gz*gz)||1; gx/=l; gy/=l; gz/=l;
      if(it===0){ const d=clamp((A+Bq+C+D)/4,-cell*0.6,cell*0.6); x-=gx*d; y-=gy*d; z-=gz*d; } }
    id[q]=P.length/3; P.push(x,y,z); N.push(gx,gy,gz); }
  const quad=(a,b,c2,d,fl)=>{ if(a<0||b<0||c2<0||d<0) return; if(fl) I.push(a,b,c2,a,c2,d); else I.push(a,c2,b,a,d,c2); };
  for(let a=0;a<act.length;a+=3) for(let k=act[a+2],ke=k+B;k<ke;k++) for(let j=act[a+1],je=j+B;j<je;j++) for(let i=act[a],ie=i+B;i<ie;i++){ const q=i+j*X+k*XY, s=F[q]<0;
    if(j&&k&&(F[q+1]<0)!==s) quad(id[q],id[q-X],id[q-X-XY],id[q-XY],!s===false);
    if(i&&k&&(F[q+X]<0)!==s) quad(id[q],id[q-XY],id[q-XY-1],id[q-1],!s===false);
    if(i&&j&&(F[q+XY]<0)!==s) quad(id[q],id[q-1],id[q-1-X],id[q-X],!s===false); }
  return {P,N,I};
}
/* distance-function vocabulary */
const sd={
  ball:(x,y,z,cx,cy,cz,r)=>Math.sqrt((x-cx)**2+(y-cy)**2+(z-cz)**2)-r,
  /** ellipsoid (good near the surface) */
  egg(x,y,z,cx,cy,cz,a,b,c){ x-=cx; y-=cy; z-=cz; const k0=Math.sqrt((x/a)**2+(y/b)**2+(z/c)**2), k1=Math.sqrt((x/(a*a))**2+(y/(b*b))**2+(z/(c*c))**2); return k0<1e-4?-Math.min(a,b,c):k0*(k0-1)/k1; },
  /** capsule whose radius changes from r1 to r2 */
  limb(x,y,z,ax,ay,az,bx,by,bz,r1,r2){ const px=x-ax,py=y-ay,pz=z-az,dx=bx-ax,dy=by-ay,dz=bz-az, t=clamp((px*dx+py*dy+pz*dz)/(dx*dx+dy*dy+dz*dz),0,1), i=px-dx*t,j=py-dy*t,k=pz-dz*t; return Math.sqrt(i*i+j*j+k*k)-(r1+(r2-r1)*t); },
  box(x,y,z,cx,cy,cz,a,b,c,r){ const i=Math.abs(x-cx)-a+r, j=Math.abs(y-cy)-b+r, k=Math.abs(z-cz)-c+r; return Math.sqrt(Math.max(i,0)**2+Math.max(j,0)**2+Math.max(k,0)**2)+Math.min(Math.max(i,j,k),0)-r; },
  join(a,b,k){ const h=Math.max(k-Math.abs(a-b),0)/k; return Math.min(a,b)-h*h*k*0.25; },
  cut(a,b,k){ const h=Math.max(k-Math.abs(a+b),0)/k; return Math.max(a,-b)+h*h*k*0.25; },
  both(a,b,k){ const h=Math.max(k-Math.abs(a-b),0)/k; return Math.max(a,b)+h*h*k*0.25; }
};

/* ---------- soft shade bake ----------
   Looks at the still room from many directions; every vertex (and every texel of the floor map)
   adds up how much sky and sun-lit floor it can see. */
function bakeShade(renderer,occluders,targets,o){
  const W=512, gl=renderer.getContext(); let n=0; targets.forEach(t=>{ t.at=n; n+=Math.ceil(t.count/W)*W; }); const H=n/W, S=o.size||1024;
  const pd=new Float32Array(n*4), nd=new Float32Array(n*4);
  targets.forEach(t=>{ for(let i=0;i<t.count;i++){ const q=(t.at+i)*4, k=i*3; pd[q]=t.pos[k]; pd[q+1]=t.pos[k+1]; pd[q+2]=t.pos[k+2]; pd[q+3]=1; nd[q]=t.nrm[k]; nd[q+1]=t.nrm[k+1]; nd[q+2]=t.nrm[k+2]; } });
  const ft=d=>{ const x=new T.DataTexture(d,W,H,T.RGBAFormat,T.FloatType); x.needsUpdate=true; return x; }, pT=ft(pd), nT=ft(nd);
  const acc=()=>new T.WebGLRenderTarget(W,H,{type:T.HalfFloatType,format:T.RGBAFormat,depthBuffer:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter}), up=acc(), dn=acc(), out=new T.WebGLRenderTarget(W,H,{depthBuffer:false});
  const dt=new T.DepthTexture(S,S,T.UnsignedIntType), dr=new T.WebGLRenderTarget(S,S,{depthTexture:dt,minFilter:T.NearestFilter,magFilter:T.NearestFilter});
  const occ=new T.Scene(), om=new T.MeshBasicMaterial({colorWrite:false,side:T.DoubleSide}); occluders.forEach(g=>{ const m=new T.Mesh(g.geo||g,om); if(g.m){ m.matrixAutoUpdate=false; m.matrix.copy(g.m); } m.frustumCulled=false; occ.add(m); });
  const cam=new T.OrthographicCamera(-1,1,1,-1,0,1), flat=new T.OrthographicCamera(-1,1,1,-1,0,1), quad=new T.Mesh(new T.PlaneGeometry(2,2)), qs=new T.Scene(); quad.frustumCulled=false; qs.add(quad);
  const vs='varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
  const add=new T.ShaderMaterial({vertexShader:vs,depthTest:false,depthWrite:false,transparent:true,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,blendEquation:T.AddEquation,
    uniforms:{pT:{value:pT},nT:{value:nT},dT:{value:dt},fT:{value:null},VP:{value:new T.Matrix4()},dir:{value:new V3()},off:{value:o.offset||0.012},mode:{value:0},w:{value:1},fBox:{value:new T.Vector4()},fUV:{value:new T.Vector2()},bounce:{value:new V3(o.albedo||0.55,o.sun||1.2,o.ground||0.5)}},
    fragmentShader:`varying vec2 vUv; uniform sampler2D pT,nT,dT,fT; uniform mat4 VP; uniform vec3 dir,bounce; uniform float off,w; uniform int mode; uniform vec4 fBox; uniform vec2 fUV;
      void main(){ vec4 p=texture2D(pT,vUv); if(p.w<.5) discard; vec3 n=texture2D(nT,vUv).xyz; float c=dot(n,dir); if(mode==1) c=c>0.?1.:0.; if(c<=0.) discard;
        vec4 q=VP*vec4(p.xyz+n*off+dir*off,1.); vec3 u=q.xyz*.5+.5; float vis=1.; if(u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.) vis=step(min(u.z,1.),texture2D(dT,u.xy).r+1e-5);
        if(mode==1){ gl_FragColor=vec4(0.,0.,vis,0.); return; }
        float L=1.,E=1.; if(mode==2){ float t=(p.y+.001)/max(-dir.y,.02); vec2 f=(p.xz+dir.xz*t-fBox.xy)*fBox.zw; E=bounce.z; L=bounce.z*.8;
          if(f.x>0.&&f.x<1.&&f.y>0.&&f.y<1.){ vec4 a=texture2D(fT,f*fUV); L=bounce.x*(a.r/max(a.g,1e-3)+bounce.y*a.b); } }
        gl_FragColor=vec4(vis*L*c*w,E*c*w,0.,0.); }`});
  const res=new T.ShaderMaterial({vertexShader:vs,depthTest:false,depthWrite:false,uniforms:{a:{value:up.texture},b:{value:dn.texture},fill:{value:o.fill==null?0.1:o.fill}},
    fragmentShader:`varying vec2 vUv; uniform sampler2D a,b; uniform float fill; void main(){ vec4 u=texture2D(a,vUv),d=texture2D(b,vUv); float s=(u.r+d.r)/max(u.g+d.g,1e-3); s=mix(s,1.,fill); gl_FragColor=vec4(s/${AO_MAX.toFixed(1)},u.b,0.,1.); }`});
  const lo=o.box[0], hi=o.box[1], cs=[]; for(let i=0;i<8;i++) cs.push(new V3(i&1?hi[0]:lo[0],i&2?hi[1]:lo[1],i&4?hi[2]:lo[2]));
  const keep={rt:renderer.getRenderTarget(),ac:renderer.autoClear,tm:renderer.toneMapping,sh:renderer.shadowMap.autoUpdate}; renderer.autoClear=false; renderer.toneMapping=T.NoToneMapping; renderer.shadowMap.autoUpdate=false;
  const look=d=>{ const upv=Math.abs(d.y)>0.95?new V3(1,0,0):new V3(0,1,0); cam.position.set(0,0,0); cam.up.copy(upv); cam.lookAt(d.clone().negate()); cam.updateMatrixWorld(); const iv=cam.matrixWorldInverse; const a=new V3(1e9,1e9,1e9), b=new V3(-1e9,-1e9,-1e9); cs.forEach(c=>{ const q=c.clone().applyMatrix4(iv); a.min(q); b.max(q); });
    cam.left=a.x; cam.right=b.x; cam.bottom=a.y; cam.top=b.y; cam.near=-b.z-0.05; cam.far=-a.z+0.05; cam.updateProjectionMatrix(); };
  const pass=(d,mode,w,rt)=>{ look(d); renderer.setRenderTarget(dr); renderer.clear(); renderer.render(occ,cam); add.uniforms.VP.value.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse); add.uniforms.dir.value.copy(d); add.uniforms.mode.value=mode; add.uniforms.w.value=w; quad.material=add; renderer.setRenderTarget(rt); renderer.render(qs,flat); };
  const cc=new T.Color(), ca=renderer.getClearAlpha(); renderer.getClearColor(cc); renderer.setClearColor(0x000000,0); [up,dn].forEach(r=>{ renderer.setRenderTarget(r); renderer.clear(); });
  const nu=o.up||96, nd2=o.down||40, G=Math.PI*(3-Math.sqrt(5)), d=new V3();
  for(let i=0;i<nu;i++){ const y=(i+0.5)/nu, r=Math.sqrt(1-y*y), a=i*G; pass(d.set(Math.cos(a)*r,y,Math.sin(a)*r),0,TAU/nu,up); }
  if(o.sunDir) pass(d.copy(o.sunDir).normalize(),1,1,up);
  if(o.floor){ const f=o.floor; add.uniforms.fT.value=up.texture; add.uniforms.fBox.value.set(f.x0,f.z0,1/(f.x1-f.x0),1/(f.z1-f.z0)); add.uniforms.fUV.value.set(f.w/W,f.h/H);
    for(let i=0;i<nd2;i++){ const y=-(i+0.5)/nd2, r=Math.sqrt(1-y*y), a=i*G; pass(d.set(Math.cos(a)*r,y,Math.sin(a)*r),2,TAU/nd2,dn); } }
  quad.material=res; renderer.setRenderTarget(out); renderer.clear(); renderer.render(qs,flat); const px=new Uint8Array(W*H*4); renderer.readRenderTargetPixels(out,0,0,W,H,px);
  renderer.setRenderTarget(keep.rt); renderer.setClearColor(cc,ca); renderer.autoClear=keep.ac; renderer.toneMapping=keep.tm; renderer.shadowMap.autoUpdate=keep.sh;
  [up,dn,out,dr,dt,pT,nT,add,res,om,quad.geometry].forEach(x=>x.dispose());
  targets.forEach(t=>{ for(let i=0;i<t.count;i++){ const q=(t.at+i)*4; t.put(i,px[q],px[q+1]); } });
  return {points:n,gl:!!gl};
}
/** bake target for a merged mesh: writes into its surf.z */
function shadeOf(geo,m){ const s=geo.attributes.surf; return {pos:m?geo.attributes.position.clone().applyMatrix4(m).array:geo.attributes.position.array,nrm:geo.attributes.normal.array,count:s.count,put:(i,v)=>{ s.array[i*4+2]=v; }}; }

/* small helpers shared by the other files */
function rng(seed){ let s=seed>>>0; return ()=>{ s=(s+0x6D2B79F5)|0; let t=Math.imul(s^s>>>15,1|s); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
function noise2(seed){ const r=rng(seed), p=new Float32Array(4096); for(let i=0;i<4096;i++) p[i]=r(); const at=(i,j)=>p[((i&63)+(j&63)*64)]; return (x,y)=>{ const i=Math.floor(x), j=Math.floor(y); let u=x-i, w=y-j; u=u*u*(3-2*u); w=w*w*(3-2*w); return lerp(lerp(at(i,j),at(i+1,j),u),lerp(at(i,j+1),at(i+1,j+1),u),w); }; }
Object.assign(LSH,{Batch,Atlas,finish,solidMaterial,glassMaterial,sculpt,sd,bakeShade,shadeOf,rng,noise2,clamp,lerp,smooth,AO_MAX,TAU});
})();
