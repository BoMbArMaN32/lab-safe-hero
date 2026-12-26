/* Lab Safe Hero · title.js
   The scene beside the start panel: the working laboratory by day, ceiling lights on, two people at
   the fume hood, a wall monitor that reports the chosen incident, and the move that opens the game. */
(function(){
'use strict';
const T=window.THREE, L=window.LSH; if(!T||!L||!L.print||!L.headF) return;
const {Batch,finish:F,clamp,lerp,smooth,rng}=L, V3=T.Vector3, PI=Math.PI, HP=PI/2;

/* Camera set-ups. `a` = shape the shot was composed for; fx, fy = the part to keep when the screen has
   another shape (the same numbers as object-position of the still picture, so the two line up). */
const SHOTS={
  day:{p:[-1.22,1.50,-1.16],t:[-5.10,1.22,-3.38],f:51.2,a:.92,fx:.52,fy:.47}
};

function makeTitle(stage,o){
  const {scene,renderer,camera}=stage, {lab,hero,mate}=o, M=lab.M, K=lab.parts, calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const set=new T.Group(); scene.add(set);

  /* ---------- what the room reflects: ceiling panels over mid-grey walls, so shapes get a light side and a shaded side ---------- */
  const es=new T.Scene();
  { const g=new T.SphereGeometry(10,32,20), a=g.attributes.position, c=new Float32Array(a.count*3); for(let i=0;i<a.count;i++){ const k=smooth(-.35,.95,a.getY(i)/10); c.set([lerp(.23,.56,k),lerp(.255,.60,k),lerp(.262,.62,k)],i*3); } g.setAttribute('color',new T.BufferAttribute(c,3)); es.add(new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,side:T.BackSide}))); }
  const pane=(x,y,z,w,h,r,g,b)=>{ const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(r,g,b),side:T.DoubleSide})); m.position.set(x,y,z); m.lookAt(0,0,0); es.add(m); };
  pane(3.2,4.2,-2.2,3.0,1.0,5.2,5.0,4.6); pane(-2.6,4.6,.8,2.4,.8,3.0,3.1,3.2); pane(4.6,1.0,-3.4,1.6,2.2,1.5,1.5,1.45); pane(-5,1.2,2.4,1.2,2.0,.9,1.05,1.15);
  const pm=new T.PMREMGenerator(renderer), keepTM=renderer.toneMapping; renderer.toneMapping=T.NoToneMapping; const roomRT=pm.fromScene(es,.02,.1,40); renderer.toneMapping=keepTM; pm.dispose(); const dayEnv=scene.environment;

  /* ---------- ceiling, cart and other pieces that only belong to this shot ---------- */
  const tile=document.createElement('canvas'); tile.width=tile.height=128; { const g=tile.getContext('2d'); g.fillStyle='#e9edeb'; g.fillRect(0,0,128,128); const r=rng(4); for(let i=0;i<260;i++){ g.fillStyle=`rgba(120,134,130,${.10+r()*.16})`; g.fillRect(r()*128,r()*128,1.4,1.4); } g.fillStyle='#fbfcfb'; g.fillRect(0,0,128,4); g.fillRect(0,0,4,128); g.fillStyle='#b4bfbb'; g.fillRect(0,4,128,1.5); g.fillRect(4,0,1.5,128); }
  const tt=new T.CanvasTexture(tile); tt.colorSpace=T.SRGBColorSpace; tt.wrapS=tt.wrapT=T.RepeatWrapping; tt.repeat.set(24,17); tt.anisotropy=8;
  const ceil=new T.Mesh(new T.PlaneGeometry(14.4,10.4),new T.MeshStandardMaterial({map:tt,roughness:.95,emissive:0xffffff,emissiveMap:tt,emissiveIntensity:.62})); ceil.rotation.x=HP; ceil.position.y=2.798; set.add(ceil);

  const values=(g,w,h)=>{ const F2=(q,z)=>{ g.font=`${q} ${h*z}px 'IBM Plex Sans Thai',sans-serif`; }; g.fillStyle='#061211'; g.fillRect(0,0,w,h); g.textBaseline='middle'; [['Na','140','#f3c64b'],['K','4.1','#4fe08a'],['Cl','103','#e8f1ee'],['CO₂','24','#5fb4ff']].forEach(([a,b,c],i)=>{ const y=h*(.15+i*.233); g.fillStyle=c; g.textAlign='left'; F2(500,.125); g.fillText(a,w*.07,y+h*.02); g.textAlign='right'; F2(600,.215); g.fillText(b,w*.66,y); g.fillStyle='rgba(180,214,206,.55)'; g.textAlign='left'; F2(400,.09); g.fillText('mmol/L',w*.71,y+h*.04); }); };
  lab.own(set,()=>{ const {s,p,g,e}=lab.cur(), at=lab.at;
    // instrument cart in the foreground
    at(-3.42,0,-3.18,.42,()=>{ const w=.78,d=.46; [[.90,.024],[.36,.020]].forEach(([y,t])=>s.rbox(M.brushed,w,t,d,0,y-t/2,0,{r:.006,s:2,t:.12})); [[0,d/2,w,.012],[0,-d/2,w,.012]].forEach(([x,z,a,b])=>s.rbox(M.steel,a,.045,b,x,.912,z,{r:.004})); [-1,1].forEach(q=>s.rbox(M.steel,.012,.045,d,q*w/2,.912,0,{r:.004}));
      [-1,1].forEach(a=>[-1,1].forEach(b=>{ s.cyl(M.steel,.0125,.0125,.80,a*(w/2-.02),.50,b*(d/2-.02),{seg:12}); s.cyl(M.rubber,.040,.040,.026,a*(w/2-.02),.045,b*(d/2-.02),{rz:HP,seg:18}); s.rbox(M.brushed,.02,.05,.045,a*(w/2-.02),.085,b*(d/2-.02),{r:.004}); })); s.pipe(M.steel,[[w/2,.86,-d/2+.03],[w/2+.07,.93,-d/2+.03],[w/2+.07,.93,d/2-.03],[w/2,.86,d/2-.03]],.0105,{seg:10,f:.05});
      K.tubeRack(-.18,.900,.06,.10,M.blue,11); K.amber(.17,.900,-.06,.24,.046,K.LB.hcl,.25,M.red); K.duran(.28,.900,.05,.20,.042,K.LIQ[1],.42,K.LB.naoh,.1); K.beaker(.075,.900,.10,.095,.036,K.LIQ[0],.5); K.flask(-.02,.900,-.10,.15,.046,K.LIQ[3],.30);
      s.rbox(M.blue,.24,.085,.12,-.22,.402,.02,{r:.003}); s.rbox(M.offw,.26,.12,.2,.16,.42,0,{r:.006}); });
    // recessed LED panels in the ceiling
    [-5.4,-3.0,-.6].forEach(x=>[-3.3,-.9].forEach(z=>at(x,2.79,z,0,()=>{ s.rbox(M.offw,1.24,.02,.64,0,0,0,{r:.004}); e.rbox(M.lamp,1.18,.006,.58,0,-.012,0,{r:.002}); })));
    // arm and housing of the wall monitor (its picture is drawn below)
    at(-6.80,1.90,-4.02,HP-.16,()=>{ s.rbox(M.dark,.98,.575,.038,0,0,0,{r:.010,s:2}); s.rbox(M.black,.95,.545,.004,0,0,.0185,{r:.002}); s.rbox(M.dark,.16,.16,.14,0,0,-.08,{r:.01}); e.ball(M.led_g,.004,.45,-.272,.021); });
    // blood analyser on its own trolley, still working through the night's samples
    at(-6.50,0,-4.02,1.10,()=>{ const w=.60,d=.46; [.80,.24].forEach(y=>s.rbox(M.brushed,w,.022,d,0,y-.011,0,{r:.006,s:2,t:.14})); [-1,1].forEach(a=>[-1,1].forEach(b=>{ s.cyl(M.steel,.0125,.0125,.74,a*(w/2-.02),.43,b*(d/2-.02),{seg:10}); s.cyl(M.rubber,.034,.034,.024,a*(w/2-.02),.036,b*(d/2-.02),{rz:HP,seg:16}); }));
      s.rbox(M.offw,.56,.22,.38,0,.915,-.02,{r:.024,s:3,t:.12}); s.rbox(M.offw,.56,.28,.22,0,1.150,-.10,{r:.028,s:3,t:.12}); s.rbox(M.dark,.50,.13,.012,0,.905,.172,{r:.006}); s.rbox(M.dark,.375,.245,.026,-.065,1.155,.032,{r:.010,rx:-.20}); at(-.065,1.155,.032,0,()=>K.screen(.350,.220,0,0,.0142,0,values),-.20); s.rbox(M.dark,.095,.20,.012,.195,1.150,.014,{r:.005});
      K.tubeRack(.02,.812,.200,0,M.blue,11); e.rbox(M.lamp,.40,.006,.004,0,.982,.176,{r:.001}); [0,1,2].forEach(i=>e.ball(i<2?M.led_g:M.led_o,.0050,.195,1.215-i*.034,.021)); K.cable(M.dark,[[.20,.98,-.21],[.33,.72,-.25],[.30,.36,-.27],[.10,.10,-.31]],.006);
      K.duran(-.19,.242,.03,.21,.046,K.LIQ[2],.55,K.LB.nacl,.2); K.duran(-.07,.242,-.05,.21,.046,K.LIQ[1],.50,K.LB.pbs,-.1); s.rbox(M.offw,.22,.14,.26,.15,.312,0,{r:.005}); });
  });

  /* ---------- the wall monitor ---------- */
  const MW=720, MH=414, mc=document.createElement('canvas'); mc.width=MW; mc.height=MH; const mg=mc.getContext('2d'), mt=new T.CanvasTexture(mc); mt.colorSpace=T.SRGBColorSpace; mt.anisotropy=8;
  const screen=new T.Mesh(new T.PlaneGeometry(.93,.535),new T.MeshBasicMaterial({map:mt,color:new T.Color(1.25,1.25,1.25)})); { const a=new T.Group(); a.position.set(-6.80,1.90,-4.02); a.rotation.y=HP-.16; screen.position.z=.0212; a.add(screen); set.add(a); }
  let kase={code:'M3',name:'สารเคมีกระเด็นเข้าตา'};
  const wrap=x=>x-Math.floor(x), ROWS=[['ลมตู้ดูดควัน','m/s','#4fe08a',t=>.10*Math.sin(t*9)+.06*Math.sin(t*23)+.05*Math.sin(t*41),()=>'0.52'],['แก๊สติดไฟ','%LEL','#f3c64b',t=>.02*Math.sin(t*31),()=>'0'],['น้ำที่ล้างตา','psi','#5fb4ff',t=>{ const k=wrap(t*.9); return .55*Math.exp(-k*7)*Math.sin(k*26); },()=>'42'],['อุณหภูมิห้อง','°C','#ff8d7a',t=>.30*Math.sin(t*1.7)+.05*Math.sin(t*19),()=>'24.6'],['ตู้เย็นเลือด','°C','#6fe3e6',t=>{ const k=wrap(t*.42); return (k<.5?k*2:2-k*2)*.9-.45; },()=>'4.1']];
  const ALERT={M3:[2,'42','#5fb4ff'],M5:[3,'39.8','#ff6a55'],M6:[1,'18','#f3c64b']}, wave={M5:t=>.55-.28*wrap(t*.05)*3+.05*Math.sin(t*19),M6:t=>.42+.16*Math.sin(t*2.1)+.07*Math.sin(t*13)};
  const drawMonitor=t=>{ const al=ALERT[kase.code], g=mg, font=(w,s)=>{ g.font=`${w} ${s}px 'IBM Plex Sans Thai',sans-serif`; }; g.fillStyle='#04100f'; g.fillRect(0,0,MW,MH); g.textBaseline='middle'; g.textAlign='left';
    g.fillStyle='#f3c64b'; g.fillRect(18,16,MW-150,46); g.fillStyle='#141203'; font(700,29); g.fillText(kase.code,32,41); font(600,26); g.fillText(kase.name,86,41); g.fillStyle='#dfeeea'; g.textAlign='right'; font(500,28); const d=new Date(); g.fillText(String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0'),MW-22,41);
    const x0=22, x1=470, y0=78, h=(MH-y0-10)/5, sweep=(t*.16)%1; g.strokeStyle='rgba(120,190,180,.13)'; g.lineWidth=1; for(let i=0;i<=5;i++){ g.beginPath(); g.moveTo(x0,y0+i*h); g.lineTo(MW-18,y0+i*h); g.stroke(); }
    ROWS.forEach(([name,unit,c,f0,v],i)=>{ const cy=y0+(i+.5)*h, hot=al&&al[0]===i, f=hot&&wave[kase.code]||f0; if(hot){ g.globalAlpha=kase.code==='M3'?.20:.18+.16*(Math.sin(t*5)>0?1:0); g.fillStyle=al[2]; g.fillRect(486,y0+i*h+3,MW-486-14,h-6); g.globalAlpha=1; } g.strokeStyle=c; g.lineWidth=3; g.lineJoin='round'; g.beginPath(); let pen=false; for(let k=0;k<=150;k++){ const u=k/150, gap=sweep-u, on=!(gap<0&&gap>-.045), tt2=t-(gap<0?gap+1:gap)*6; if(!on){ pen=false; continue; } const X=lerp(x0,x1,u), Y=cy+7-f(tt2)*h*.42; pen?g.lineTo(X,Y):g.moveTo(X,Y); pen=true; } g.stroke();
      g.fillStyle=c; g.textAlign='left'; font(500,18); g.fillText(name,x0,cy-h*.33); g.textAlign='right'; font(500,46); g.fillText(hot?al[1]:v(),MW-92,cy+3); g.textAlign='left'; font(500,19); g.fillText(unit,MW-84,cy+12); }); mt.needsUpdate=true; };

  /* ---------- light: one ceiling panel in front of the two people is the key and draws crisp shadows, a cooler one
     behind them edges the white coats against the wall ---------- */
  const lamps=new T.Group(); scene.add(lamps); const aim=(l,x,y,z,tx,ty,tz)=>{ l.position.set(x,y,z); l.target.position.set(tx,ty,tz); lamps.add(l); lamps.add(l.target); return l; };
  const key=aim(new T.SpotLight(0xfffaf3,40,9,.60,.75,2),-2.85,2.74,-3.25,-4.95,.72,-3.05); key.castShadow=true; { const h=key.shadow, n=stage.coarse?1024:2048; h.autoUpdate=false; h.needsUpdate=true; h.mapSize.set(n,n); h.camera.near=.5; h.camera.far=7; h.bias=-.0005; h.normalBias=.014; h.radius=1.6; }
  const rim=aim(new T.SpotLight(0xe6f2ff,17,6,.80,.8,2),-6.35,2.72,-1.05,-4.95,1.05,-3.0);
  const wash=aim(new T.SpotLight(0xeefaff,30,9,.62,1,2),-3.6,2.74,-1.2,-6.9,1.75,-3.0);
  const inner=new T.PointLight(0xfff5e8,.50,2.4,2); inner.position.set(-4.5,2.06,-4.40); lamps.add(inner);

  /* ---------- people ---------- */
  const mask=(C,c)=>{ const b=new Batch(), m=F(c,.84,0,.5), H=L.FACE_Y, zc=.012, R=(th,y)=>{ const s=Math.sin(th), k=Math.cos(th); let r=.24; for(let i=0;i<16;i++) r-=L.headF(s*r,y,zc+k*r)*.9; return r; };
    const f=(u,v)=>{ v=clamp(v,0,1); const q=(u-.5)*2, side=Math.abs(q), th=q*1.42, y0=lerp(-.158,-.098,smooth(.35,1,side)), y1=lerp(-.014,-.030,smooth(.2,1,side)), y=lerp(y0,y1,v), cup=lerp(.166,.150,Math.abs(v-.55)*1.2)*lerp(1,.86,smooth(0,.62,side)); let r=Math.max(R(th,y)+.0045,side<.62?cup:0); r+=.0016*Math.sin(v*PI*7)*smooth(1,.7,side)*smooth(0,.12,v)*smooth(1,.88,v); if(v<.05||v>.95) r-=.0022; return [Math.sin(th)*r,H+y,zc+Math.cos(th)*r]; };
    b.sheet(m,f,44,22,{two:true}); [1,-1].forEach(s=>[[.10,-.094,.010],[.92,-.036,.022]].forEach(([v,,dy])=>{ const a=f(s>0?1:0,v); b.tube(F(0xf2f4f2,.8,0,.4),[a,[s*.1455,a[1]+dy*.6,.030],[s*.1500,H+(v<.5?-.036:.012),-.004],[s*.1470,H-.006,-.024]],.0017,{seg:6}); })); const q=b.mesh(C.mats[1],C.head.in); q.frustumCulled=false; return q; };
  const sizes=[hero.head.scale.x,mate.head.scale.x], masks=[mask(hero,0x8fc3cf),mask(mate,0x8fc3cf)];
  hero.head.scale.setScalar(1.0); mate.head.scale.setScalar(1.0);
  [hero,mate].forEach(C=>{ C.setCoat(true); C.setGloves(true); C.setGlasses('on'); }); mate.root.visible=true;
  const own=(par,fn)=>{ const g=new T.Group(); par.add(g); lab.own(g,fn); return g; };
  // a flask in the left hand, a pipette in the right hand
  const flaskG=own(hero.body,()=>{ K.flask(0,-.075,0,.175,.056,F(0x2fa7d8,.10),.34); }), pipG=own(hero.body,()=>{ const {s,e}=lab.cur(); s.cyl(M.offw,.0105,.0145,.105,0,.030,0,{seg:14}); s.cyl(M.offw,.0040,.0100,.085,0,-.062,0,{seg:12}); s.cyl(M.blue,.0140,.0125,.018,0,.090,0,{seg:14}); s.cyl(M.white,.0055,.0055,.026,0,.110,0,{seg:10}); s.cyl(M.offw,.0018,.0042,.055,0,-.130,0,{seg:10,b:0}); s.rbox(M.offw,.009,.012,.040,0,.066,-.018,{r:.003}); });
  const padG=own(mate.body,()=>{ const {s,e}=lab.cur(); s.rbox(M.dark,.190,.262,.009,0,0,0,{r:.006,s:2}); s.rbox(M.offw,.186,.258,.006,0,0,-.0055,{r:.005,s:2}); s.cyl(M.black,.008,.008,.002,-.070,.106,-.0092,{rx:HP,seg:16}); s.rbox(M.blue,.070,.030,.001,0,-.020,-.0088,{r:0}); K.screen(.172,.238,0,0,.0052,0,(g,w,h)=>{ g.fillStyle='#0a2a27'; g.fillRect(0,0,w,h); g.fillStyle='#2b8f82'; g.fillRect(0,0,w,h*.13); for(let i=0;i<7;i++){ g.fillStyle=i<4?'#4fd08a':'#3c5b57'; g.fillRect(w*.08,h*(.20+i*.105),h*.05,h*.05); g.fillStyle='#5f8d87'; g.fillRect(w*.20,h*(.21+i*.105),w*(.55+(i*7%4)*.06),h*.026); } },{px:900}); });

  const POSE={ hero:{g:{hx:0,ry:.02,cx:.09,cy:.02,nx:.20,ny:-.02,nz:0,hz:.01},A:[{p:[.065,1.095,.375],F:[-.62,.10,.78],N:[-.74,-.18,-.62],shut:1,pole:[.75,-.75,-.25]},{p:[-.085,1.300,.385],F:[.42,-.20,.88],N:[.86,-.12,-.42],shut:1,pole:[-.85,-.55,-.25]}]},
    mate:{g:{hx:0,ry:0,cx:.05,cy:0,nx:.30,ny:.04,nz:0},A:[{p:[.115,1.045,.330],F:[-.55,.35,.76],N:[-.62,.35,-.70],shut:1,pole:[.75,-.8,-.25]},{p:[-.120,1.040,.325],F:[.50,.35,.78],N:[.64,.35,-.70],shut:1,pole:[-.75,-.8,-.25]}]} };
  const spot={hero:[-4.92,-3.80,2.45],mate:[-5.107,-2.394,2.28]};
  const q1=new V3(), inHand=(C,i,g,x,y,z)=>{ const h=C.hands[i]; q1.set(0,-.088,.010).applyQuaternion(h.quaternion).add(h.position); g.position.set(q1.x+x,q1.y+y,q1.z+z); };
  const people=(dt,time)=>{ if(!calm){ const w=wrap(time/13), g=smooth(.50,.56,w)*smooth(.80,.73,w); POSE.hero.A[1].p[1]=1.300+.012*Math.sin(time*.8); POSE.mate.g.ny=.04+.55*g; POSE.mate.g.nx=.30-.24*g; } // she pipettes; he looks up from the checklist now and then
    [['hero',hero],['mate',mate]].forEach(([k,C])=>{ const a=spot[k]; C.root.position.set(a[0],0,a[1]); C.root.rotation.y=a[2]; C.animate(dt,time,false,'set','happy',POSE[k]); });
    inHand(hero,0,flaskG,-.010,-.045,.012); inHand(hero,1,pipG,.006,.010,.004); q1.copy(mate.hands[0].position).add(mate.hands[1].position).multiplyScalar(.5); padG.position.set(q1.x,q1.y+.055,q1.z+.055); padG.rotation.set(.95,PI,0); };

  /* ---------- the picture ---------- */
  let on=true, acc=9, began=-1, rising=null; const look=new V3(), mouse={x:0,y:0,X:0,Y:0}, swing=e=>{ if(e.pointerType!=='touch'){ mouse.X=e.clientX/innerWidth*2-1; mouse.Y=e.clientY/innerHeight*2-1; } }; if(!calm) addEventListener('pointermove',swing,{passive:true});
  /* The picture belongs to the part of the window that the start panel leaves free (`o.frame()`), and fills it the way
     `background-size:cover` does, so it lands exactly on the still picture shown while the page loads. */
  const aimCam=(dt,time)=>{ const r=o.frame(), s=SHOTS.day, full=Math.max(r.h,r.w/s.a), wide=full*s.a, e=1-Math.exp(-3*dt); if(began<0) began=time; const k=calm?0:smooth(0,3,time-began); mouse.x+=(mouse.X-mouse.x)*e; mouse.y+=(mouse.Y-mouse.y)*e;
    camera.position.set(s.p[0]+k*(.018*Math.sin(time*.23)+.040*mouse.x),s.p[1]+k*(.010*Math.sin(time*.31+1)-.024*mouse.y),s.p[2]+k*(.018*Math.cos(time*.19)-.050*mouse.x)); look.set(...s.t);
    camera.fov=s.f; camera.setViewOffset(wide,full,(wide-r.w)*s.fx-r.x,(full-r.h)*s.fy-r.y,innerWidth,innerHeight); camera.lookAt(look); renderer.setScissor(r.x,innerHeight-r.y-r.h,r.w,r.h); };
  const show=v=>{ set.visible=lamps.visible=v; stage.sun.visible=!v; scene.environment=v?roomRT.texture:dayEnv; };
  /* nothing is drawn behind the white panel, and the time saved goes into a finer picture on ordinary screens */
  renderer.setScissorTest(true); if(!stage.coarse) stage.finer(1.25);
  show(true); drawMonitor(3.2); stage.layer.style.display='none';

  const update=(dt,time)=>{ people(dt,time); aimCam(dt,time); acc+=dt; if(acc>.085){ acc=0; drawMonitor(time); } };
  /* The start page can stay open for a long time, so it is kept lighter than the game itself: 30 pictures a second
     are plenty for moves this slow. */
  let due=1, n=0; const tick=(raw,time)=>{ due+=raw; if(due<(calm?.20:.030)) return; const dt=Math.min(due,.1); update(dt,calm?6.1:time); if(n<4||n%4===0) key.shadow.needsUpdate=true; n++; if(!calm) stage.pace(due,46); stage.render(); due=0; };
  /** both people take their pose before the first picture */
  const warm=()=>{ for(let i=0;i<24;i++) people(.1,calm?6.1:0); };
  /** put the room and both people back the way the game expects them; the camera then climbs for `sec` seconds */
  const drop=o=>{ o.removeFromParent(); o.traverse(q=>{ if(q.geometry) q.geometry.dispose(); }); };
  const leave=sec=>{ if(!on) return; on=false; removeEventListener('pointermove',swing); rising=sec>0?{t:0,d:sec,p:camera.position.clone(),l:look.clone()}:null; show(false); renderer.setScissorTest(false); stage.finer(1); stage.layer.style.display=''; camera.clearViewOffset(); stage.fit();
    [[hero,L.LOOKS.player],[mate,L.LOOKS.helper]].forEach(([C,k],i)=>{ C.setGloves(!!k.gloves); C.setGlasses(k.glasses||'on'); C.head.scale.setScalar(sizes[i]); }); mate.root.visible=false;
    [set,lamps,flaskG,pipG,padG,...masks].forEach(drop); [key,roomRT,tt,mt].forEach(x=>x.dispose()); };
  /** called after the game has placed its own camera */
  const rise=dt=>{ const q=rising; if(!q) return; q.t+=dt; const k=smooth(0,q.d,q.t); camera.position.lerpVectors(q.p,stage.view.pos,k); look.lerpVectors(q.l,stage.view.look,k); camera.lookAt(look); if(k>=1) rising=null; };
  return {get on(){ return on; },update,tick,warm,leave,rise,setCase(c){ kase=c; acc=9; }};
}
Object.assign(L,{makeTitle});
})();
