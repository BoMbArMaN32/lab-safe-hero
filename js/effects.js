/* Lab Safe Hero · effects.js
   Splashes, water drops, smoke, gas, flames, and the broken blood tubes on the floor. */
(function(){
'use strict';
const T=window.THREE, L=window.LSH; if(!T||!L) return;
const {clamp,lerp,smooth,TAU}=L, noise2=L.noise2(41), RND=Math.random, V3=T.Vector3;

/* one soft, slightly lumpy cloud: red = light on it, alpha = how thick it is */
function cloudTexture(){ const n=128, d=new Uint8Array(n*n*4); for(let j=0;j<n;j++) for(let i=0;i<n;i++){ const x=(i+0.5)/n*2-1, y=(j+0.5)/n*2-1, r=Math.hypot(x,y), a=(noise2(x*2.4+7,y*2.4+3)-0.5)*0.62+(noise2(x*5.5+11,y*5.5+9)-0.5)*0.26;
    const k=(j*n+i)*4, t=smooth(0.96,0.12,r+a*0.62)*smooth(1,0.86,r), l=clamp(0.62+a*0.7-(x*0.32+y*0.42)*0.6,0,1); d[k]=d[k+1]=d[k+2]=l*255; d[k+3]=t*255; }
  const tx=new T.DataTexture(d,n,n); tx.magFilter=T.LinearFilter; tx.minFilter=T.LinearMipmapLinearFilter; tx.generateMipmaps=true; tx.needsUpdate=true; return tx; }

const NOISE=`float h1(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
  float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1.,0.)),f.x),mix(h1(i+vec2(0.,1.)),h1(i+vec2(1.,1.)),f.x),f.y); }
  float fbm(vec2 p){ return vn(p)*.55+vn(p*2.03+7.1)*.29+vn(p*4.1+3.7)*.16; }`;

function makeEffects(stage){
  const {scene,camera,renderer}=stage;

  /* ---------- beads: water, acid, blood, little sparks of colour ---------- */
  const NB=420, beadM=new T.MeshStandardMaterial({roughness:0.12,metalness:0,envMapIntensity:1.25}), bead=new T.InstancedMesh(new T.IcosahedronGeometry(1,1),beadM,NB);
  bead.instanceMatrix.setUsage(T.DynamicDrawUsage); bead.setColorAt(0,new T.Color(1,1,1)); bead.instanceColor.setUsage(T.DynamicDrawUsage); bead.frustumCulled=false; bead.count=0; bead.castShadow=false; bead.receiveShadow=false; scene.add(bead);
  const B=[], col=new T.Color(), o3=new T.Object3D(), up=new V3(0,1,0), dir=new V3();
  /** same call as before: position, speed, colour, life, size, gravity */
  const spawn=(x,y,z,vx,vy,vz,color,life,size,grav)=>{ if(B.length>=NB) B.shift(); col.set(color); B.push({x,y,z,vx,vy,vz,r:col.r,g:col.g,b:col.b,life,max:life,size,grav:grav==null?6:grav}); };
  const burst=(x,y,z,color,n,spd,size,grav,life)=>{ for(let i=0;i<n;i++){ const a=RND()*TAU, e=RND()*0.8+0.2; spawn(x,y,z,Math.cos(a)*spd*e,spd*(0.3+RND()*0.7),Math.sin(a)*spd*e,color,life||0.7,size,grav); } };

  /* ---------- clouds: smoke, gas, extinguisher mist, breath of steam ---------- */
  const NC=520, cp=new Float32Array(NC*3), ct=new Float32Array(NC*4), cs=new Float32Array(NC*2), cg=new T.BufferGeometry();
  const ap=new T.BufferAttribute(cp,3), at=new T.BufferAttribute(ct,4), as=new T.BufferAttribute(cs,2); [ap,at,as].forEach(a=>a.setUsage(T.DynamicDrawUsage)); cg.setAttribute('position',ap); cg.setAttribute('aTint',at); cg.setAttribute('aSize',as); cg.setDrawRange(0,0);
  const cm=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{uMap:{value:cloudTexture()},uPx:{value:900}},
    vertexShader:`attribute vec4 aTint; attribute vec2 aSize; uniform float uPx; varying vec4 vC; varying float vR; void main(){ vC=aTint; vR=aSize.y; vec4 m=modelViewMatrix*vec4(position,1.); gl_PointSize=clamp(aSize.x*uPx/max(.2,-m.z),1.,1000.); gl_Position=projectionMatrix*m; }`,
    fragmentShader:`uniform sampler2D uMap; varying vec4 vC; varying float vR; void main(){ float c=cos(vR), s=sin(vR); vec2 q=mat2(c,-s,s,c)*(gl_PointCoord-.5)+.5; vec4 t=texture2D(uMap,q); float a=t.a*vC.a; if(a<.004) discard; gl_FragColor=vec4(vC.rgb*(.72+.42*t.r),a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`});
  const cloud=new T.Points(cg,cm); cloud.frustumCulled=false; cloud.renderOrder=6; scene.add(cloud); const C=[];
  /** o: color, life, size (m), grow (m/s), alpha, rise (upward pull), drag */
  const puff=(x,y,z,vx,vy,vz,o={})=>{ if(C.length>=NC) return; col.set(o.color==null?0xffffff:o.color); C.push({x,y,z,vx,vy,vz,r:col.r,g:col.g,b:col.b,life:o.life||2,max:o.life||2,size:o.size||0.2,grow:o.grow||0.15,a:o.alpha||0.3,rise:o.rise||0,drag:o.drag||0.6,t:RND()*TAU,w:(RND()-0.5)*0.7}); };

  /* ---------- flames ---------- */
  const fg=new T.PlaneGeometry(1,1); fg.translate(0,0.5,0); const flames=[];
  const flameM=(seed)=>new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,blendEquation:T.AddEquation,toneMapped:false,uniforms:{t:{value:0},sd:{value:seed}},
    vertexShader:`varying vec2 u; void main(){ u=uv; vec3 c=(modelMatrix*vec4(0.,0.,0.,1.)).xyz, v=cameraPosition-c; vec3 r=normalize(vec3(v.z,0.,-v.x)); float w=length(modelMatrix[0].xyz), h=length(modelMatrix[1].xyz); gl_Position=projectionMatrix*viewMatrix*vec4(c+r*position.x*w+vec3(0.,1.,0.)*position.y*h,1.); }`,
    fragmentShader:`uniform float t, sd; varying vec2 u; ${NOISE}
      void main(){ float y=u.y, x=(u.x-.5)*2., n=fbm(vec2(x*1.7+sd*9.,y*2.1-t*1.75)), k=fbm(vec2(x*3.9-sd*5.,y*4.4-t*3.1));
        x+=(n-.5)*1.05*y+(k-.5)*.38*y; float w=mix(.60,.10,pow(y,.75))*smoothstep(-.02,.10,y+.05), b=1.-smoothstep(w*.22,w,abs(x)), top=1.-smoothstep(.38,.96,y+(n-.5)*.85), f=clamp(b*top*1.25,0.,1.);
        f*=smoothstep(0.,.07,y); vec3 c=mix(vec3(.86,.17,.03),vec3(1.,.50,.08),smoothstep(.12,.50,f)); c=mix(c,vec3(1.,.83,.34),smoothstep(.45,.80,f)); c=mix(c,vec3(1.,.97,.80),smoothstep(.80,1.,f)*(1.-y));
        float a=smoothstep(.03,.40,f)*.93; gl_FragColor=vec4(c*a,a*mix(.62,.92,f)); }`});
  /** a small fire at x,y,z; set .level (0 = out, 1 = burning, 2.3 = out of control) */
  const flame=(x,y,z,light)=>{ const g=new T.Group(); g.position.set(x,y,z); scene.add(g); const q=[[0,0,0.46,0.66],[-0.13,0.05,0.30,0.44],[0.14,0.04,0.32,0.50],[0.02,-0.10,0.34,0.40],[-0.05,0.12,0.26,0.36],[0.10,-0.12,0.22,0.30]].map(([a,b,w,h],i)=>{ const m=new T.Mesh(fg,flameM(i*0.37+0.11)); m.position.set(a,0,b); m.scale.set(w,h,1); m.frustumCulled=false; m.renderOrder=5; m.userData.w=w; m.userData.h=h; g.add(m); return m; });
    const f={g,level:1,seen:1,light:light||null,q}; if(light){ light.position.set(x,y+0.35,z); } flames.push(f); return f; };

  /** extinguisher: cold white mist from the nozzle to the base of the fire */
  const mist=(ax,ay,az,bx,by,bz,sec)=>{ jets.push({ax,ay,az,bx,by,bz,left:sec,acc:0}); }, jets=[];

  const drop=(A,i)=>{ A[i]=A[A.length-1]; A.pop(); };
  const update=(dt,time)=>{
    for(let i=B.length-1;i>=0;i--){ const p=B[i]; p.life-=dt; if(p.life<=0){ drop(B,i); continue; } p.vy-=p.grav*dt; p.x+=p.vx*dt; p.y+=p.vy*dt; p.z+=p.vz*dt; if(p.y<0.008){ p.y=0.008; p.vx*=0.3; p.vz*=0.3; p.vy=0; } }
    const n=B.length; bead.count=n; for(let i=0;i<n;i++){ const p=B[i], k=p.size*(0.35+0.65*Math.min(1,p.life/p.max*1.6)), v=Math.hypot(p.vx,p.vy,p.vz), st=1+Math.min(1.1,v*0.22*(p.grav>2?1:0)); o3.position.set(p.x,p.y,p.z); if(v>0.05&&st>1.02) o3.quaternion.setFromUnitVectors(up,dir.set(p.vx/v,p.vy/v,p.vz/v)); else o3.quaternion.identity(); o3.scale.set(k/Math.sqrt(st),k*st,k/Math.sqrt(st)); o3.updateMatrix(); bead.setMatrixAt(i,o3.matrix); bead.instanceColor.array.set([p.r,p.g,p.b],i*3); }
    if(n){ bead.instanceMatrix.needsUpdate=true; bead.instanceColor.needsUpdate=true; }
    for(let i=jets.length-1;i>=0;i--){ const j=jets[i]; j.left-=dt; if(j.left<=0){ jets.splice(i,1); continue; } j.acc+=dt; while(j.acc>0.012){ j.acc-=0.012; const s=(Math.sin(time*3.2)*0.16+(RND()-0.5)*0.22), dx=j.bx-j.ax+s*0.5, dy=j.by-j.ay+(RND()-0.5)*0.12, dz=j.bz-j.az+s, L0=Math.hypot(dx,dy,dz)||1, sp=4.6; puff(j.ax,j.ay,j.az,dx/L0*sp,dy/L0*sp,dz/L0*sp,{color:0xf3f8fb,life:0.9+RND()*0.6,size:0.10,grow:0.75,alpha:0.34,drag:2.1,rise:-0.25}); } }
    for(let i=C.length-1;i>=0;i--){ const p=C[i]; p.life-=dt; if(p.life<=0){ drop(C,i); continue; } const d=Math.exp(-p.drag*dt); p.vx*=d; p.vz*=d; p.vy=p.vy*d+p.rise*dt; p.x+=p.vx*dt; p.y+=p.vy*dt; p.z+=p.vz*dt; if(p.y<0.06){ p.y=0.06; p.vy=0; } p.size+=p.grow*dt; p.t+=p.w*dt; }
    const m=C.length; cg.setDrawRange(0,m); if(m){ const cx=camera.position; for(const p of C) p.d=(p.x-cx.x)**2+(p.y-cx.y)**2+(p.z-cx.z)**2; C.sort((a,b)=>b.d-a.d); for(let i=0;i<m;i++){ const p=C[i], u=1-p.life/p.max, a=p.a*smooth(0,0.12,u)*smooth(1,0.35,u); cp.set([p.x,p.y,p.z],i*3); ct.set([p.r,p.g,p.b,a],i*4); cs.set([p.size*2,p.t],i*2); } ap.needsUpdate=at.needsUpdate=as.needsUpdate=true; cm.uniforms.uPx.value=renderer.domElement.height/(2*Math.tan(camera.fov*Math.PI/360)); }
    for(const f of flames){ f.seen+=(f.level-f.seen)*Math.min(1,dt*1.6); const k=f.seen; f.g.visible=k>0.03; if(f.g.visible) f.q.forEach((q,i)=>{ q.material.uniforms.t.value=time*(0.85+i*0.06); q.scale.set(q.userData.w*(0.55+0.45*k),q.userData.h*k*(0.92+0.12*Math.sin(time*7+i*2)),1); }); if(f.light) f.light.intensity=k>0.03?(5.2+Math.sin(time*13)*0.7+Math.sin(time*23+1)*0.6+RND()*0.5)*Math.min(k,2.4):0; }
  };
  return {spawn,burst,puff,mist,flame,update,count:()=>[B.length,C.length]};
}

/** rack of blood tubes dropped on the floor: {mess, pad, stands} */
function bloodSpill(lab,scene,X,Z){
  const {own,M,atlas:A}=lab, PR=L.print, F=L.finish, HP=Math.PI/2, wet=F(0x6d0a0e,0.09), film=F(0x7d1115,0.16), tube=F(0xeaf5f4,0.05,0,0,0.20), R=L.rng(77);
  const mess=new T.Group(), pad=new T.Group(), stands=new T.Group(); [mess,pad,stands].forEach(q=>{ q.position.set(X,0,Z); scene.add(q); });
  // pool with a soft raised edge and an uneven outline
  const pool=(m,x,z,rx,rz,h,sd,nu)=>{ const {s}=lab.cur(); s.sheet(m,(u,v)=>{ const a=u*TAU, w=1+0.30*(noise2(Math.cos(a)*1.3+sd,Math.sin(a)*1.3+sd*2.3)-0.5)*2+0.12*(noise2(Math.cos(a)*3.4+sd*3,Math.sin(a)*3.4)-0.5)*2, r=1-v; return [x-Math.cos(a)*rx*w*r,0.002+h*Math.pow(1-Math.pow(r,5),0.5),z+Math.sin(a)*rz*w*r]; },nu||56,9); };
  own(mess,()=>{ const {s,g,p}=lab.cur(); pool(wet,0,0,0.40,0.27,0.0055,3); pool(wet,0.36,0.16,0.13,0.09,0.0042,8,36); pool(wet,-0.40,-0.10,0.10,0.075,0.004,12,32); pool(wet,-0.18,0.30,0.075,0.055,0.0036,19,28);
    for(let i=0;i<34;i++){ const a=R()*TAU, d=0.40+R()*0.42, q=0.006+R()*R()*0.026; s.ball(i%4?wet:film,q,Math.cos(a)*d*1.15,0.0005,Math.sin(a)*d*0.78,{sx:1+R()*0.6,sy:0.16,sz:1,ry:a,t1:HP,seg:12}); }
    // rack lying on its side
    lab.at(0.50,0.045,0.22,0.42,()=>{ const b=F(0x2566ad,0.42); [-0.036,0.036].forEach(y=>{ s.rbox(b,0.30,0.007,0.088,0,y,0,{r:0.003}); }); [-0.147,0.147].forEach(x=>s.rbox(b,0.007,0.078,0.088,x,0,0,{r:0.003})); s.rbox(b,0.29,0.005,0.08,0,0.004,0,{r:0.002}); },HP*0.96,0.05);
    // whole tubes that rolled away, and broken ones
    const caps=[F(0x6a3f93,0.35),F(0xb9281f,0.35),F(0x2f6db3,0.35),F(0x2e8a55,0.35),F(0xd9a11f,0.35)];
    const whole=(x,z,ry,c,fill)=>lab.at(x,0.0082,z,ry,()=>{ s.cyl(caps[c],0.0092,0.0092,0.022,0.055,0,0,{rz:HP,seg:16,b:0.002}); g.cyl(tube,0.0072,0.0072,0.10,-0.004,0,0,{rz:HP,seg:14,b:0}); s.cyl(wet,0.0058,0.0058,0.10*fill,-0.050+0.05*fill,-0.0006,0,{rz:HP,seg:12,b:0}); });
    whole(0.27,-0.24,0.7,0,0.55); whole(-0.52,0.18,2.3,1,0.5); whole(0.66,-0.05,-0.5,2,0.6); whole(0.10,0.40,1.9,4,0.45);
    const shard=(x,z,ry,len,arc,c)=>{ const q=R()*9; lab.at(x,0.004,z,ry,()=>{ g.sheet(tube,(u,v)=>{ const a=(u-0.5)*arc, e=(v-0.5)*len*(1+0.35*Math.sin(u*9+q)*Math.abs(v-0.5)*2); return [Math.sin(a)*0.0075,Math.cos(a)*0.0075-0.0045,e]; },10,6,{two:1}); if(c!=null) s.cyl(caps[c],0.0092,0.0092,0.022,0,0.0055,len*0.5+0.010,{rx:HP,seg:16,b:0.002}); }); };
    shard(-0.10,-0.12,0.9,0.055,3.6,0); shard(0.16,0.07,-0.6,0.042,3.0,1); shard(-0.24,0.10,2.0,0.05,2.6); shard(0.03,0.17,1.3,0.036,2.2); shard(0.22,-0.13,0.2,0.03,2.4); shard(-0.06,0.03,2.7,0.026,1.9); shard(-0.33,-0.22,0.4,0.03,2.0);
    for(let i=0;i<26;i++){ const a=R()*TAU, d=Math.sqrt(R())*0.52, q=0.003+R()*0.006; g.rbox(tube,q*2.2,0.0012,q,Math.cos(a)*d,0.0045+R()*0.002,Math.sin(a)*d*0.72,{r:0,ry:R()*3,rz:(R()-0.5)*0.9}); }
  });
  // folded absorbent cloths laid over the cleaned floor, with the red bag beside them
  own(pad,()=>{ const {s}=lab.cur(), cl=F(0xf2f4f1,0.92,0,0.6), rd=F(0xb3231d,0.38,0,0.2), sheet=(x,z,w,d,ry,sd)=>lab.at(x,0,z,ry,()=>s.sheet(cl,(u,v)=>[(u-0.5)*w,0.006+0.007*noise2(u*5+sd,v*4+sd)+0.006*Math.pow(Math.abs(u-0.5)*2,8)*noise2(v*6,sd),(0.5-v)*d],26,20)); sheet(-0.12,0.02,0.46,0.40,0.12,2); sheet(0.22,-0.03,0.42,0.38,-0.2,7);
    lab.at(0.62,0,0.12,0.3,()=>{ s.sheet(rd,(u,v)=>{ const a=-u*TAU, y=v, r=(y<0.72?0.135*Math.pow(Math.sin(Math.min(1,(y+0.10)*1.12)*Math.PI*0.62+0.35),0.7):lerp(0.095,0.022,smooth(0.72,0.86,y))+smooth(0.88,1,y)*0.05), f=1+0.10*(noise2(Math.cos(a)*2.4+3,Math.sin(a)*2.4+y*3)-0.5)*2+0.05*Math.sin(a*11+y*5)*smooth(0.35,0.9,y); return [Math.cos(a)*r*f,0.002+y*0.34,Math.sin(a)*r*f]; },54,34,{two:1}); }); });
  // folding warning boards
  own(stands,()=>{ const {s,p}=lab.cur(), rc=A.put(230,330,(c,w,h)=>{ c.fillStyle='#f2b81d'; c.fillRect(0,0,w,h); c.strokeStyle='#17191a'; c.lineWidth=w*0.035; PR.rr?(PR.rr(c,w*0.05,w*0.05,w*0.9,h-w*0.1,w*0.05),c.stroke()):c.strokeRect(w*0.05,w*0.05,w*0.9,h-w*0.1);
      c.fillStyle='#17191a'; c.beginPath(); c.moveTo(w/2,h*0.12); c.lineTo(w*0.82,h*0.46); c.lineTo(w*0.18,h*0.46); c.closePath(); c.lineJoin='round'; c.lineWidth=w*0.06; c.stroke(); c.fill(); c.fillStyle='#f2b81d'; c.fillRect(w*0.47,h*0.235,w*0.06,h*0.12); c.beginPath(); c.arc(w/2,h*0.405,w*0.037,0,TAU); c.fill();
      PR.text(c,'ระวัง',w/2,h*0.62,h*0.16,{c:'#17191a',max:w*0.8}); PR.text(c,'พื้นปนเปื้อน',w/2,h*0.78,h*0.088,{c:'#17191a',w:600,max:w*0.84}); PR.text(c,'BIOHAZARD',w/2,h*0.885,h*0.06,{c:'#17191a',w:600,max:w*0.8}); });
    [[-0.80,0.42,0.5],[0.86,0.52,-0.35]].forEach(([x,z,ry])=>lab.at(x,0,z,ry,()=>{ [1,-1].forEach(q=>lab.at(0,0.29,q*0.085,0,()=>{ s.rbox(F(0xf2b81d,0.38),0.30,0.58,0.012,0,0,0,{r:0.006}); if(q>0) p.label(M.paper,rc,0.27,0.40,0,0.045,0.0068); s.rbox(M.black,0.05,0.02,0.02,-0.11,-0.29,0,{r:0.004}); s.rbox(M.black,0.05,0.02,0.02,0.11,-0.29,0,{r:0.004}); },-q*0.27)); })); });
  A.tex.needsUpdate=true; pad.visible=false; stands.visible=false; return {mess,pad,stands};
}
Object.assign(L,{makeEffects,bloodSpill});
})();
