/* Lab Safe Hero · stage.js
   Light, sky, the zooming camera, clicking, and the green name labels. */
(function(){
'use strict';
const T=window.THREE, L=window.LSH; if(!T||!L) return;
const {clamp,lerp,smooth}=L, V3=T.Vector3;

const SUN_DIR=new V3(2.4,9.2,8.0).normalize(), HAZE=0xdbe5e2;

/** sky colour (linear) for a direction; used for the visible dome and for reflections */
function skyAt(d,out){ const y=d.y, k=Math.pow(clamp(y,0,1),0.55), s=Math.max(0,d.dot(SUN_DIR));
  if(y>=0) out.setRGB(lerp(0.70,0.36,k),lerp(0.77,0.52,k),lerp(0.77,0.70,k)); else { const g=smooth(0,-0.12,y); out.setRGB(lerp(0.70,0.36,g),lerp(0.77,0.37,g),lerp(0.77,0.33,g)); }
  const glow=0.55*Math.pow(s,6)+2.6*Math.pow(s,60); out.r+=glow; out.g+=glow*0.92; out.b+=glow*0.78; return out; }

function makeStage(canvas){
  const coarse=matchMedia('(pointer:coarse)').matches, small=Math.min(screen.width,screen.height)<820; L.detail=coarse&&small?1.18:1;
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
  const maxRatio=Math.min(window.devicePixelRatio||1,small?1.75:2); let ratio=maxRatio;
  renderer.setPixelRatio(ratio); renderer.setSize(innerWidth,innerHeight); renderer.toneMapping=T.CustomToneMapping; renderer.toneMappingExposure=1.0;
  renderer.shadowMap.enabled=true; renderer.shadowMap.type=T.PCFSoftShadowMap; renderer.shadowMap.autoUpdate=false;
  const scene=new T.Scene(); scene.background=new T.Color(HAZE); scene.fog=new T.Fog(HAZE,20,62);

  // reflections and sky fill
  const col=new T.Color(), p=new V3();
  const dome=(r,fn,mat)=>{ const g=new T.SphereGeometry(r,48,32), a=g.attributes.position, c=new Float32Array(a.count*3); for(let i=0;i<a.count;i++){ p.fromBufferAttribute(a,i).normalize(); fn(p,col); c.set([col.r,col.g,col.b],i*3); } g.setAttribute('color',new T.BufferAttribute(c,3)); return new T.Mesh(g,mat); };
  const es=new T.Scene(); es.add(dome(10,skyAt,new T.MeshBasicMaterial({vertexColors:true,side:T.BackSide})));
  // soft window-like panels and a dark horizon band give glass and steel something to reflect
  const pane=(x,y,z,w,h,c)=>{ const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(c,c,c*1.03),side:T.DoubleSide})); m.position.set(x,y,z); m.lookAt(0,0,0); es.add(m); };
  pane(5,3.2,3.5,1.6,3.2,2.2); pane(-5.5,3,2.5,1.4,2.8,1.5); pane(3,3.4,-5.5,3.2,1.4,1.3);
  for(let i=0;i<14;i++){ const a=i/14*L.TAU, m=new T.Mesh(new T.PlaneGeometry(2.6,0.9+((i*7)%5)*0.22),new T.MeshBasicMaterial({color:new T.Color(0.20,0.26,0.20),side:T.DoubleSide})); m.position.set(Math.sin(a)*8.5,0.2,Math.cos(a)*8.5); m.lookAt(0,0.2,0); es.add(m); }
  const pm=new T.PMREMGenerator(renderer); renderer.toneMapping=T.NoToneMapping; scene.environment=pm.fromScene(es,0.018,0.1,40).texture; renderer.toneMapping=T.CustomToneMapping; pm.dispose();
  // visible sky
  const skyM=new T.MeshBasicMaterial({vertexColors:true,side:T.BackSide,fog:false,depthWrite:false,toneMapped:false}), hz=new T.Color(HAZE), zn=new T.Color(0xa9cbe0);
  const sky=dome(110,(d,c)=>c.copy(hz).lerp(zn,smooth(0.06,0.75,d.y)),skyM); sky.renderOrder=-10; sky.userData.noPick=true; scene.add(sky); const outdoor={sky};

  const sun=new T.DirectionalLight(new T.Color(1,0.86,0.68),2.15); sun.position.copy(SUN_DIR).multiplyScalar(20); sun.castShadow=true;
  const ms=coarse?1536:2560; sun.shadow.mapSize.set(ms,ms); Object.assign(sun.shadow.camera,{left:-10.2,right:10.2,top:8.6,bottom:-7.6,near:6,far:34}); sun.shadow.bias=-0.0006; sun.shadow.normalBias=0.022; scene.add(sun); scene.add(sun.target);

  const camera=new T.PerspectiveCamera(32,1,0.12,140);
  const fit=()=>{ renderer.setSize(innerWidth,innerHeight); const a=innerWidth/innerHeight; camera.aspect=a; camera.fov=2*Math.atan(Math.tan(16*Math.PI/180)*Math.pow(Math.max(1,1.3/a),0.62))*180/Math.PI; camera.updateProjectionMatrix(); };
  fit();

  /* ----- camera: high angle by default; zooming in glides down to eye level ----- */
  const view={yaw:0.78,pitch:0.9,dip:0.115,dist:11,distT:11,yawT:null,pitchT:null,MIN:2.3,MAX:18,focus:null,blockers:[],lift:0,sx:0,sy:0,shiftX:0,shiftY:0,ready:false,pos:new V3(),look:new V3()};
  view.high=()=>smooth(5.7,9.8,view.dist);                       // 1 = high angle, 0 = eye level
  view.zoomBy=f=>{ view.distT=clamp(view.distT*f,view.MIN,view.MAX); };
  view.turn=(dx,dy)=>{ view.yawT=view.pitchT=null; view.yaw=clamp(view.yaw+dx,0,Math.PI/2); const h=view.high(); view.pitch=clamp(view.pitch+dy*h,0.55,1.25); view.dip=clamp(view.dip+dy*(1-h),0.05,0.95); };
  /** smallest pitch from which furniture no longer hides the person standing at (x,z) */
  const clearPitch=(x,z,dist)=>{ const dx=Math.sin(view.yaw), dz=Math.cos(view.yaw); let need=-1; for(const b of view.blockers){
      let t0=0.05,t1=dist*0.92; const sl=(o,d,a,c)=>{ if(Math.abs(d)<1e-4){ if(o<a||o>c) t1=-1; return; } const u=(a-o)/d,w=(c-o)/d; t0=Math.max(t0,Math.min(u,w)); t1=Math.min(t1,Math.max(u,w)); }; sl(x,dx,b.min.x,b.max.x); sl(z,dz,b.min.z,b.max.z);
      if(t1>t0) need=Math.max(need,Math.atan2(b.max.y-0.62,t0)); } return Math.min(need,1.0); };
  const tp=new V3(), tl=new V3();
  view.update=(dt,px,pz,o={})=>{ view.dist+=(view.distT-view.dist)*(1-Math.exp(-9*dt)); const ease=1-Math.exp(-5.5*dt); ['yaw','pitch'].forEach(k=>{ const g=view[k+'T']; if(g==null) return; view[k]+=(g-view[k])*ease; if(Math.abs(g-view[k])<0.002) view[k+'T']=null; }); const dist=o.maxDist?Math.min(view.dist,o.maxDist):view.dist, h=smooth(5.7,9.8,dist), f=view.focus, x=f?f.x:px, z=f?f.z:pz;
    const want=lerp(view.dip,view.pitch,h), cl=f?-1:clearPitch(px,pz,dist)*(1-h); view.lift+=(Math.max(0,cl-want)-view.lift)*(1-Math.exp(-5*dt));
    const pitch=want+view.lift, ty=f&&f.y!=null?lerp(f.y,0.9,h):lerp(lerp(1.24,1.02,smooth(2.4,5.4,dist)),0.9,h), hh=Math.cos(pitch)*dist;
    tp.set(x+Math.sin(view.yaw)*hh,Math.max(0.35,ty+Math.sin(pitch)*dist),z+Math.cos(view.yaw)*hh); tl.set(x,ty,z);
    if(!view.ready){ view.pos.copy(tp); view.look.copy(tl); view.ready=true; } else { view.pos.lerp(tp,1-Math.exp(-6.5*dt)); view.look.lerp(tl,1-Math.exp(-7.5*dt)); }
    // slide the picture sideways or up so panels do not cover the person
    view.sx+=(view.shiftX-view.sx)*ease; view.sy+=(view.shiftY-view.sy)*ease; if(Math.abs(view.sx)>0.5||Math.abs(view.sy)>0.5) camera.setViewOffset(innerWidth,innerHeight,view.sx,view.sy,innerWidth,innerHeight); else if(camera.view&&camera.view.enabled) camera.clearViewOffset();
    camera.position.copy(view.pos); camera.lookAt(view.look); };

  /* ----- clicking: named boxes, solid blockers, then the floor ----- */
  const ray=new T.Raycaster(), ndc=new T.Vector2(), hitP=new V3(), items=[], solids=[], grown=new T.Box3();
  const seen=o=>{ while(o){ if(o.visible===false) return false; o=o.parent; } return true; };
  const pick=(cx,cy)=>{ const r=canvas.getBoundingClientRect(); ndc.set(((cx-r.left)/r.width)*2-1,-((cy-r.top)/r.height)*2+1); ray.setFromCamera(ndc,camera); const R=ray.ray; let best=null;
    for(const it of items){ if(it.obj&&!seen(it.obj)) continue; for(const b of it.boxes){ if(!R.intersectBox(grown.copy(b).expandByScalar(coarse?0.05:0.015),hitP)) continue; const d=hitP.distanceTo(R.origin)-0.1; if(!best||d<best.d) best={d,id:it.id,point:hitP.clone()}; } }
    for(const b of solids){ if(!R.intersectBox(b,hitP)) continue; const d=hitP.distanceTo(R.origin); if(!best||d<best.d) best={d,id:null,point:hitP.clone()}; }
    if(R.direction.y<-1e-4){ const t=-R.origin.y/R.direction.y; if(!best||t<best.d) best={d:t,id:null,point:R.origin.clone().addScaledVector(R.direction,t)}; } return best; };
  const boxOf=(cx,cy,cz,w,h,d)=>new T.Box3(new V3(cx-w/2,cy-h/2,cz-d/2),new V3(cx+w/2,cy+h/2,cz+d/2));

  /* ----- name labels, name tags and speech, drawn as crisp HTML over the picture ----- */
  const layer=document.createElement('div'); layer.id='tags'; canvas.insertAdjacentElement('afterend',layer);
  const v=new V3(); const place=(el,x,y,z,ay)=>{ v.set(x,y,z).project(camera); if(v.z>1||Math.abs(v.x)>1.15||Math.abs(v.y)>1.2){ el.style.display='none'; return null; } const X=(v.x*0.5+0.5)*innerWidth, Y=(0.5-v.y*0.5)*innerHeight; el.style.display=''; el.style.transform=`translate(${X.toFixed(1)}px,${Y.toFixed(1)}px) translate(-50%,${ay})`; return [X,Y]; };
  const tags=[]; const addTag=(id,text,x,y,z)=>{ const el=document.createElement('div'); el.className='tag3'; el.textContent=text; el.style.display='none'; layer.appendChild(el); tags.push({id,el,x,y,z,on:0,w:0}); };
  const blocked=(x,y,z)=>{ v.set(x,y,z); const d=v.distanceTo(camera.position); ray.set(camera.position,v.clone().sub(camera.position).normalize()); for(const b of view.blockers){ if(ray.ray.intersectBox(b,hitP)&&hitP.distanceTo(camera.position)<d-0.45) return true; } return false; };
  /** show(id) → priority (0 hides); keeps labels from overlapping */
  const taken=[]; const updateTags=(show,keep=[])=>{ const list=[], bars=[]; for(const q of keep){ v.set(q.x,q.y1,q.z); const dc=v.distanceTo(camera.position); v.project(camera); if(v.z>1) continue; const X=(v.x*0.5+0.5)*innerWidth, Y=(0.5-v.y*0.5)*innerHeight, k=innerHeight/(2*Math.tan(camera.fov*Math.PI/360)*dc); bars.push([X-q.r*k,Y,X+q.r*k,Y+(q.y1-q.y0)*k*Math.cos(Math.asin(clamp((camera.position.y-q.y1)/dc,-1,1))),dc]); } for(const t of tags){ const k=show(t); if(k>0&&!blocked(t.x,t.y,t.z)) list.push([k,t]); else if(t.on){ t.on=0; t.el.style.display='none'; } } list.sort((a,b)=>b[0]-a[0]); const used=taken; used.length=0;
    for(const [,t] of list){ const q=place(t.el,t.x,t.y,t.z,'-50%'); if(!q){ t.on=0; continue; } if(!t.w){ t.w=t.el.offsetWidth; t.h=t.el.offsetHeight; } let [sx,sy]=q; for(const b of bars){ if(sx-t.w/2<b[2]&&sx+t.w/2>b[0]&&sy-t.h/2<b[3]&&sy+t.h/2>b[1]&&v.set(t.x,t.y,t.z).distanceTo(camera.position)>b[4]) sx=sx>=(b[0]+b[2])/2?b[2]+t.w/2+6:b[0]-t.w/2-6; } if(sx!==q[0]) t.el.style.transform=`translate(${sx.toFixed(1)}px,${sy.toFixed(1)}px) translate(-50%,-50%)`; t.sx=sx; t.sy=sy;
      const a=[sx-t.w/2-4,sy-t.h/2-3,sx+t.w/2+4,sy+t.h/2+3]; if(used.some(b=>a[0]<b[2]&&a[2]>b[0]&&a[1]<b[3]&&a[3]>b[1])){ t.el.style.display='none'; t.on=0; continue; } used.push(a); t.on=1; } };

  /* ----- keep it smooth on slower machines: lower the drawing resolution step by step ----- */
  let acc=0,frames=0,calm=0; const pace=(dt,limit=24)=>{ if(document.hidden||dt>0.25){ acc=0; frames=0; return; } acc+=dt; frames++; if(acc<1.2) return; const ms=acc/frames*1000; acc=0; frames=0; if(calm>0){ calm--; return; }
    const floor=small?1:0.8; if(ms>limit&&ratio>floor){ ratio=Math.max(floor,ratio*0.85); renderer.setPixelRatio(ratio); fit(); calm=1; } };
  /** draw finer than the screen for the start scene; finer(1) goes back, but never above what `pace` settled on */
  const finer=k=>{ ratio=k>1?Math.min(2,ratio*k):Math.min(ratio,maxRatio); renderer.setPixelRatio(ratio); fit(); };
  /* frame++: three.js r159 leaves the bones as they were in a frame that follows one with a shadow pass, so sleeves would trail the hands */
  let tick=0; const render=()=>{ tick++; renderer.shadowMap.needsUpdate=!coarse||(tick&1)===0||tick<4; renderer.info.render.frame++; renderer.render(scene,camera); };

  const tagOf=id=>tags.find(q=>q.id===id);
  return {renderer,scene,camera,sun,view,outdoor,fit,pick,items,solids,boxOf,layer,place,addTag,tagOf,updateTags,taken,pace,finer,render,coarse,ratio:()=>ratio};
}
Object.assign(L,{makeStage,SUN_DIR,HAZE});
})();
