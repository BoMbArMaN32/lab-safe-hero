/* Lab Safe Hero · people.js
   The people: sculpted once, dressed (scrubs, lab coat, gloves, glasses), and posed with
   simple two-bone reach so hands really go to the eyes, the bottle or the eyewash bowl.
   Everything is modelled in metres, standing, facing +z; x>0 is the person's own left. */
(function(){
'use strict';
const T=window.THREE, L=window.LSH; if(!T||!L||!L.print) return;
const {Batch,sculpt,sd,finish:F,clamp,lerp,smooth,noise2,TAU}=L, {egg,ball,limb,join,cut,both}=sd, V3=T.Vector3, Q4=T.Quaternion, PI=Math.PI, HP=PI/2;

/* resting joints (left side; the right side mirrors x) */
const J={hip:[0,.79,0],chest:[0,1.015,0],neck:[0,1.285,-.012],face:[0,1.455,0],sh:[.200,1.178,-.008],el:[.262,.952,-.004],wr:[.300,.735,.046],th:[.092,.79,0],kn:[.094,.42,.010],an:[.096,.082,-.012]}, HS=1.14, HAND=1.12;
const HIP=0,CH=1,HD=2,UL=3,EL=4,FL=5,UR=6,ER=7,FR=8,TL=9,KL=10,SL=11,TR=12,KR=13,SR=14;
const v3=a=>new V3(a[0],a[1],a[2]), mir=g=>{ const P=g.P.slice(), N=g.N.slice(), I=[]; for(let i=0;i<P.length;i+=3){ P[i]=-P[i]; N[i]=-N[i]; } for(let i=0;i<g.I.length;i+=3) I.push(g.I[i],g.I[i+2],g.I[i+1]); return {P,N,I}; };
const mix=(a,b,k)=>({r:lerp(a.r,b.r,k),g:lerp(a.g,b.g,k),b:lerp(a.b,b.b,k),ro:lerp(a.ro,b.ro,k),me:0,cl:lerp(a.cl,b.cl,k),a:1});

/* ---------- shapes ---------- */
/** body cross-sections [y, half width, half depth, z] joined smoothly from bottom to top */
function loft(rows,n=2.3){ const y0=rows[0][0], y1=rows[rows.length-1][0], N=220, t=new Float32Array((N+1)*3), at=(i,k)=>rows[clamp(i,0,rows.length-1)][k];
  for(let i=0;i<=N;i++){ const y=lerp(y0,y1,i/N); let j=0; while(j<rows.length-2&&rows[j+1][0]<y) j++; const f=(y-rows[j][0])/(rows[j+1][0]-rows[j][0]); for(let k=0;k<3;k++){ const a=at(j-1,k+1),b=at(j,k+1),c=at(j+1,k+1),d=at(j+2,k+1); t[i*3+k]=b+0.5*f*(c-a+f*(2*a-5*b+4*c-d+f*(3*(b-c)+d-a))); } }
  return (x,y,z)=>{ const q=clamp((y-y0)/(y1-y0),0,1)*N, i=Math.min(N-1,q|0), f=q-i, a=lerp(t[i*3],t[i*3+3],f), b=lerp(t[i*3+1],t[i*3+4],f), c=lerp(t[i*3+2],t[i*3+5],f), k=Math.pow(Math.pow(Math.abs(x)/a,n)+Math.pow(Math.abs(z-c)/b,n),1/n); let d=(k-1)*Math.min(a,b); if(y>y1) d=Math.max(d,y-y1); else if(y<y0) d=Math.max(d,y0-y); return d; }; }
const gauss=(x,m,s)=>{ x=(x-m)/s; return Math.exp(-x*x); }, grad=(f,x,y,z,o)=>{ const e=.002, a=f(x+e,y,z)-f(x-e,y,z), b=f(x,y+e,z)-f(x,y-e,z), c=f(x,y,z+e)-f(x,y,z-e), l=Math.hypot(a,b,c)||1; o[0]=a/l; o[1]=b/l; o[2]=c/l; return o; };

const HEM=.50, coatL=loft([[.48,.229,.175,-.004],[.62,.216,.165,-.004],[.75,.204,.155,-.002],[.86,.193,.146,0],[.95,.184,.139,.002],[1.02,.180,.135,.004],[1.09,.182,.137,.004],[1.15,.181,.131,0],[1.195,.164,.113,-.006],[1.232,.117,.092,-.012],[1.275,.082,.078,-.014]]);
const coatS=(x,y,z)=>join(coatL(x,y,z),limb(Math.abs(x),y,z,0,1.216,-.012,.178,1.172,-.008,.047,.070),.05);
const coatW=(x,y,z)=>{ let d=coatS(x,y,z); if(Math.abs(d)>.06) return d; const th=Math.atan2(x,z), k=smooth(.98,.54,y), X=Math.abs(x);
  d-=k*(.0078*Math.sin(th*6+1.3*Math.sin(th*2+.4)+y*2.5)+.0032*Math.sin(th*11+2+y*5)); d-=gauss(y,.985,.055)*.0030*Math.sin(y*92+th*2.4*(x>0?1:-1)+1.5*Math.sin(th*3+.5))*smooth(.02,.11,X); d-=gauss(y,1.11,.05)*.0028*Math.sin(y*62+X*80+1.2)*smooth(.06,.15,X); return d; };
/** a garment body as one open sheet of cloth: inside, hem, outside, up to the neckline, with a front opening; open(y,R) is the half angle of the gap */
function shell(f,hem,top,NU,open,o={}){ const P=[],N=[],I=[],g=[0,0,0], rows=[], th0=o.wall||.012, k=o.step||.0125; for(let i=0;i<7;i++) rows.push([lerp(hem+.16,hem+.009,i/6),th0,-1]); rows.push([hem+.0008,th0*.54,0],[hem+.0060,.0006,1]); for(let y=hem+.018;y<top-.216;y+=k) rows.push([y,0,1]); for(let y=top-.210;y<top-.036;y+=k*.78) rows.push([y,0,1]); for(let y=top-.034;y<top-.001;y+=k*.34) rows.push([y,0,1]); rows.push([top-.0005,.006,1],[top-.007,th0,-1]);
  const front=y=>{ let z=.30; for(let k=0;k<14;k++) z-=f(.004,y,z)*.95; return z; }, prev=new Float32Array(NU+1).fill(.24);
  rows.forEach(([y,ins,sg])=>{ const w=open(y,Math.max(.07,front(y))); for(let i=0;i<=NU;i++){ const u=i/NU, th=lerp(w,TAU-w,u), s=Math.sin(th), c=Math.cos(th); let r=prev[i]+.05; for(let k=0;k<9;k++) r-=f(s*r,y,c*r)*.98; prev[i]=r; grad(f,s*r,y,c*r,g); const e=(i===0||i===NU)&&w>1e-4?.0085:0, t=ins+e; let nx=g[0]*(sg||.2),ny=g[1]*(sg||.2)-(sg?0:1),nz=g[2]*(sg||.2); if(e&&sg>0){ const q=i?1:-1; nx=nx*.5+.8*c*q; nz=nz*.5-.8*s*q; } const l=Math.hypot(nx,ny,nz)||1; P.push(s*r-g[0]*t,y-g[1]*t*.4,c*r-g[2]*t); N.push(nx/l,ny/l,nz/l); } });
  for(let j=0;j<rows.length-1;j++) for(let i=0;i<NU;i++){ const a=j*(NU+1)+i, b=a+1, c=a+NU+2, d=a+NU+1; I.push(a,b,c,a,c,d); } return {P,N,I}; }
const coatShell=()=>shell(coatW,HEM,1.2625,112,(y,R)=>y>1.050?Math.asin(Math.min(.96,.070*(y-1.050)/.207/R)):y<.70?(.70-y)*.075/R:0);
const VN=y=>.060*(y-1.112)/.120, scrubShell=()=>shell((x,y,z)=>scrubF(x,y,z),.772,1.2490,84,(y,R)=>y>1.112?Math.asin(Math.min(.96,VN(y)/R)):0,{step:.0150,wall:.010});
/** sewn-on cloth lying on the coat: P(u,v) gives a point, edges tuck under */
function sewn(b,m,f,P,o={}){ const nu=o.nu||12, nv=o.nv||16, eu=1/nu, ev=1/nv, off=o.off||.005, n=[0,0,0], put=(p,h)=>{ grad(f,p[0],p[1],p[2],n); const d=f(p[0],p[1],p[2]); p[0]+=n[0]*(h-d); p[1]+=n[1]*(h-d); p[2]+=n[2]*(h-d); };
  b.sheet(m,(u,v)=>{ u=clamp(u,0,1); v=clamp(v,0,1); const k=clamp(Math.min(u/eu,(1-u)/eu,o.openV?1:Math.min(v/ev,(1-v)/ev)),0,1), p=P(clamp((u-eu)/(1-2*eu),0,1),o.openV?v:clamp((v-ev)/(1-2*ev),0,1)), free=p.length>3; if(p[2]==null){ p[2]=.24; for(let i=0;i<16;i++) p[2]-=f(p[0],p[1],p[2])*.9; } const h=lerp(o.under==null?-.003:o.under,off,k); if(!free||f(p[0],p[1],p[2])<h){ put(p,h); put(p,h); } return p; },nu,nv,{two:o.two}); }
const curve=p=>{ const c=new T.CatmullRomCurve3(p.map(q=>new V3(q[0],q[1],q[2]||0)),false,'centripetal'), o=new V3(); return t=>{ c.getPoint(clamp(t,0,1),o); return [o.x,o.y,o.z]; }; };
function tailor(b,m){ const flip=s=>s>0?u=>u:u=>1-u;
  sewn(b,m,coatW,(u,v)=>{ const y=lerp(HEM+.006,1.046,v); return [lerp(-.019,.028,u)+Math.max(0,.70-y)*.045,y]; },{off:.0055,nu:7,nv:54});
  const I=curve([[.001,1.034],[.036,1.118],[.070,1.202]]), O=curve([[.014,1.026],[.070,1.076],[.118,1.140],[.132,1.184]]); [-1,1].forEach(s=>{ const f=flip(s); sewn(b,m,coatS,(u,v)=>{ const a=I(v), c=O(v), k=f(u); return [s*lerp(a[0],c[0],k),lerp(a[1],c[1],k)]; },{off:s>0?.0092:.0080,nu:13,nv:24}); });
  const CI=curve([[0,1.292,-.098],[.054,1.291,-.086],[.086,1.286,-.044],[.090,1.266,.008],[.081,1.234,.054],[.067,1.206,.084]]), CO=curve([[0,1.228,-.140],[.076,1.226,-.122],[.128,1.220,-.068],[.148,1.211,-.004],[.142,1.197,.050],[.117,1.190,.090]]); sewn(b,m,coatS,(u,v)=>{ const w=v*2-1, a=CI(Math.abs(w)), c=CO(Math.abs(w)), k=1-u, s=w<0?-1:1, B=.009*Math.sin(k*PI); return [s*lerp(a[0],c[0],k)*(1+B*2),lerp(a[1],c[1],k)+B,lerp(a[2],c[2],k),1]; },{off:.0100,nu:14,nv:64,two:true,under:.003});
  [-1,1].forEach(s=>{ const x0=s*.119; sewn(b,m,coatW,(u,v)=>[x0+lerp(-.057,.057,u),lerp(.700,.836,v)+smooth(.32,0,v)*.013*Math.pow(Math.abs(u*2-1),6)],{off:.0070,nu:18,nv:20}); sewn(b,m,coatW,(u,v)=>[x0+lerp(-.0585,.0585,u),lerp(.812,.841,v)],{off:.0105,nu:18,nv:6}); });
  sewn(b,m,coatW,(u,v)=>[lerp(.066,.140,u),lerp(.984,1.068,v)+smooth(.32,0,v)*.008*Math.pow(Math.abs(u*2-1),6)],{off:.0066,nu:14,nv:14}); sewn(b,m,coatW,(u,v)=>[lerp(.065,.141,u),lerp(1.050,1.071,v)],{off:.0098,nu:14,nv:6}); }
/** stitched end of a sleeve or trouser leg: a band with a real opening; up points from the opening back into the garment */
function hemBand(b,m,c,up,ro,h,o={}){ const M4=new T.Matrix4().compose(v3(c),new Q4().setFromUnitVectors(new V3(0,1,0),up.clone().normalize()),new V3(1,1,1)), ri=ro-(o.w||.010); b.save(); b.m.multiply(M4); b.lathe(m,[[0,.014],[ri,.014],[ri,.0035],[ri+.0028,0],[ro-.0028,0],[ro,.003],[ro,h-.0035],[ro-.0035,h],[ro-.0085,h+.0015]],0,0,0,{seg:36}); b.load(); }
/* arm coordinate: metres from the shoulder, angle round the arm */
const AD=v3(J.wr).sub(v3(J.sh)).normalize(), A1=new V3(0,0,1).addScaledVector(AD,-AD.z).normalize(), A2=new V3().crossVectors(AD,A1);
const armQ=(x,y,z,o)=>{ x-=J.sh[0]; y-=J.sh[1]; z-=J.sh[2]; o[0]=x*AD.x+y*AD.y+z*AD.z; o[1]=Math.atan2(x*A2.x+y*A2.y+z*A2.z,x*A1.x+y*A1.y+z*A1.z); return o; }, q2=[0,0];
const FD=v3(J.wr).sub(v3(J.el)).normalize(), UD=v3(J.el).sub(v3(J.sh)).normalize(), along=(p,d,k)=>[p[0]+d.x*k,p[1]+d.y*k,p[2]+d.z*k];
const sleeveF=(x,y,z)=>{ let d=join(limb(x,y,z,.182,1.168,-.008,J.el[0],J.el[1],J.el[2],.0765,.067),limb(x,y,z,J.el[0],J.el[1],J.el[2],J.wr[0],J.wr[1],J.wr[2],.067,.0595),.03); if(Math.abs(d)<.03){ armQ(x,y,z,q2); const q=q2[0], a=q2[1];
    d-=gauss(q,.235,.052)*.0052*Math.sin(q*108+1.5*Math.sin(a+.6)+.9*Math.sin(a*2))*(.62+.38*Math.cos(a-.4))+gauss(q,.385,.035)*.0026*Math.sin(q*140+1.6*Math.sin(a+2))*(.6+.4*Math.sin(a))+.0028*Math.sin(q*28+a*2+1)*smooth(.04,.14,q)+gauss(q,.08,.045)*.0030*Math.sin(q*70+a*1.6); }
  return Math.max(d,(x-J.wr[0])*FD.x+(y-J.wr[1])*FD.y+(z-J.wr[2])*FD.z-.003); };
const scrubL=loft([[.75,.183,.134,-.002],[.82,.180,.131,-.001],[.90,.175,.128,.001],[1.00,.169,.123,.004],[1.09,.171,.125,.004],[1.15,.168,.118,0],[1.195,.151,.100,-.006],[1.232,.104,.080,-.012],[1.260,.074,.069,-.014]]);
const scrubF=(x,y,z)=>{ const X=Math.abs(x); let d=join(scrubL(x,y,z),limb(X,y,z,0,1.208,-.012,.168,1.166,-.008,.041,.062),.05); if(Math.abs(d)>.06) return d; const th=Math.atan2(x,z); return d-smooth(1.05,.84,y)*.0036*Math.sin(th*6+1.5*Math.sin(th*2))-gauss(y,.95,.06)*.0030*Math.sin(y*92+2*Math.sin(th*3))*smooth(.02,.10,X)-gauss(y,1.10,.05)*.0024*Math.sin(y*60+X*80)*smooth(.05,.14,X); };
/** neckline and chest pocket of the scrub top */
function scrubTrim(b,m){ [-1,1].forEach(s=>sewn(b,m,scrubF,(u,v)=>{ const y=lerp(1.100,1.246,v), w=s>0?u:1-u; return [s*(Math.max(0,VN(y))-.004+w*.0165),y]; },{off:.0048,nu:6,nv:20,under:-.004})); sewn(b,m,scrubF,(u,v)=>[lerp(.056,.128,u),lerp(.985,1.066,v)+smooth(.32,0,v)*.008*Math.pow(Math.abs(u*2-1),6)],{off:.0050,nu:12,nv:12}); }
const SE=[lerp(J.sh[0],J.el[0],.66),lerp(J.sh[1],J.el[1],.66),lerp(J.sh[2],J.el[2],.66)];
const shortF=(x,y,z)=>{ let d=limb(x,y,z,.172,1.162,-.008,SE[0],SE[1],SE[2],.0685,.0700); armQ(x,y,z,q2); d-=.0028*Math.sin(q2[0]*80+2*Math.sin(q2[1]*2))*smooth(.02,.1,q2[0]); return Math.max(d,(x-SE[0])*UD.x+(y-SE[1])*UD.y+(z-SE[2])*UD.z); };
const barelF=(x,y,z)=>join(limb(x,y,z,.186,1.150,-.008,J.el[0],J.el[1],J.el[2],.050,.0425),limb(x,y,z,J.el[0],J.el[1],J.el[2],J.wr[0]-FD.x*.012,J.wr[1]-FD.y*.012,J.wr[2]-FD.z*.012,.0435,.0290),.03);
const trouserF=(x,y,z)=>{ const X=Math.abs(x); let d=join(limb(X,y,z,.088,.77,0,J.kn[0],J.kn[1],J.kn[2],.0835,.0790),limb(X,y,z,J.kn[0],J.kn[1],J.kn[2],.096,.08,-.008,.0790,.0760),.03); if(y>.52) d=join(d,egg(X,y,z,0,.800,-.004,.163,.128,.115),.032); const a=Math.atan2(X-.095,z), s=x>0?0:1.7;
  d-=gauss(y,.41,.055)*.0044*Math.sin(y*88+1.6*Math.sin(a+s)+.8*Math.sin(a*2))*(.65-.35*Math.cos(a))+gauss(y,.135,.045)*.0052*Math.sin(y*100+1.9*Math.sin(a+1+s))*(.7+.3*Math.sin(a+s))+.0026*Math.sin(y*24+a*2+s); return Math.max(d,.058-y,y-.872); };
const shoeF=(x,y,z)=>{ let d=join(ball(x,y,z,.081,.050,-.042,.0405),limb(x,y,z,.081,.052,-.035,.0855,.040,.088,.041,.0385),.03); d=join(d,ball(x,y,z,.087,.036,.118,.0345),.04); d=join(d,limb(x,y,z,.081,.06,-.028,.081,.092,-.030,.040,.0375),.02); return Math.max(d,.017-y); };
const soleF=(x,y,z)=>{ const k=clamp((z+.043)/.163,0,1), d=Math.hypot(x-lerp(.081,.087,k),z-lerp(-.043,.120,k))-(.0435-.0035*Math.sin(k*PI)); return both(d,Math.abs(y-.012)-.012,.006); };
/* shoes are drawn slim and widened to fit the legs */
const wide=p=>[(p[0]-.081)*1.24+.096,p[1]*1.14,p[2]*1.10+.013], shoeWide=g=>{ for(let i=0;i<g.P.length;i+=3){ const q=wide([g.P[i],g.P[i+1],g.P[i+2]]), a=g.N[i]/1.24, b=g.N[i+1]/1.14, c=g.N[i+2]/1.10, l=Math.hypot(a,b,c)||1; g.P[i]=q[0]; g.P[i+1]=q[1]; g.P[i+2]=q[2]; g.N[i]=a/l; g.N[i+1]=b/l; g.N[i+2]=c/l; } return g; };

/* head, measured from its middle */
const EYE=[.0535,.0030,.1015], EYR=.0288;
const skullF=(x,y,z)=>{ const X=Math.abs(x); let d=egg(X,y,z,0,.035,-.014,.136,.148,.150); d=join(d,egg(X,y,z,0,-.052,.024,.120,.108,.108),.09); d=join(d,ball(X,y,z,.060,-.054,.070,.049),.05); return join(d,ball(X,y,z,0,-.130,.074,.036),.06); };
const headF=(x,y,z)=>{ const X=Math.abs(x); let d=skullF(x,y,z);
  if(z>.05){ d=join(d,limb(X,y,z,0,.046,.121,.058,.049,.106,.012,.010),.035); d=cut(d,egg(X,y,z,EYE[0],.002,.1610,.0410,.0330,.0400),.026); d=join(d,limb(X,y,z,0,.010,.128,0,-.038,.1485,.0082,.0155),.024); d=join(d,ball(X,y,z,.0130,-.0455,.1405,.0100),.012); d=join(d,limb(X,y,z,0,-.0905,.1325,.025,-.0925,.1225,.0066,.0035),.011); d=join(d,limb(X,y,z,0,-.1055,.1310,.020,-.1035,.1225,.0080,.0045),.013); }
  if(X>.10){ let e=egg(X,y,z,.139,-.004,-.006,.017,.037,.025); e=cut(e,egg(X,y,z,.158,-.001,.003,.015,.024,.015),.010); d=join(d,e,.012); } return d; };
const neckF=(x,y,z)=>join(limb(x,y,z,0,1.19,-.020,0,1.37,-.012,.070,.060),egg(x,y,z,0,1.120,-.004,.150,.126,.102),.050);
/** surface height in front of the face at (x,y) */
const faceZ=(x,y)=>{ let z=.20; for(let i=0;i<40;i++){ const d=headF(x,y,z); z-=d*.8; if(d<2e-4) break; } return z; };

/** left hand: wrist at the origin, fingers along -y, palm towards -x, thumb towards +z */
function handF(c){ const seg=[], add=(a,b,r1,r2)=>seg.push([a,b,r1,r2]); [[.0275,.060,.0100],[.0095,.067,.0102],[-.0085,.063,.0098],[-.0255,.051,.0088]].forEach(([z,len,r],i)=>{ let p=[0,-.084+Math.abs(i-1.2)*.0025,z], a=.16+c*1.05; [.46,.30,.24].forEach((f,j)=>{ const l=len*f, q=[p[0]-Math.sin(a)*l,p[1]-Math.cos(a)*l,p[2]+(1.4-i)*.055*l*(1-c)]; add(p,q,r*(1-j*.05),r*(.95-j*.06)); p=q; a+=.24+c*(j?0.75:1.15); }); });
  const th=c>.5?[[-.004,-.018,.022],[-.024,-.046,.043],[-.050,-.062,.036]]:[[-.004,-.018,.024],[-.010,-.050,.048],[-.015,-.079,.055]];
  return (x,y,z)=>{ let d=egg(x,y,z,0,-.048,0,.0170,.050,.0375); d=join(d,egg(x,y,z,0,.012,0,.0225,.050,.0262),.022); d=join(d,ball(x,y,z,-.006,-.032,.018,.0165),.02); let f=1; for(const [a,b,r1,r2] of seg) f=join(f,limb(x,y,z,a[0],a[1],a[2],b[0],b[1],b[2],r1,r2),.0035); d=join(d,f,.010); const t=join(limb(x,y,z,th[0][0],th[0][1],th[0][2],th[1][0],th[1][1],th[1][2],.0145,.0118),limb(x,y,z,th[1][0],th[1][1],th[1][2],th[2][0],th[2][1],th[2][2],.0118,.0098),.006); return Math.max(join(d,t,.012),y-.045); }; }

/* ---------- hair: combed strands that follow the skull ---------- */
const SK=[0,.035,-.014], SR3=[.136,.148,.150];
const table=(t,x)=>{ x=clamp(x,t[0][0],t[t.length-1][0]); let i=0; while(i<t.length-2&&t[i+1][0]<x) i++; const a=t[Math.max(0,i-1)],b=t[i],c=t[i+1],d=t[Math.min(t.length-1,i+2)], f=(x-b[0])/(c[0]-b[0]); return b[1]+0.5*f*(c[1]-a[1]+f*(2*a[1]-5*b[1]+4*c[1]-d[1]+f*(3*(b[1]-c[1])+d[1]-a[1]))); };
/** strands run from `pole` (point on the skull) out to the hairline; line/thick are tables over the angle 0 (up) … 180 (down) */
function combed(b,m,o){ const n2=noise2(o.seed||3), dir=v3(o.pole).sub(v3(SK)); dir.set(dir.x/SR3[0],dir.y/SR3[1],dir.z/SR3[2]).normalize(); const up=new V3(0,1,0).addScaledVector(dir,-dir.y); if(up.length()<.2) up.set(0,0,1).addScaledVector(dir,-dir.z); up.normalize(); const rt=new V3().crossVectors(up,dir), D=new V3(), N=o.ridges||44;
  const f=(u,v)=>{ const th=u*TAU, deg=Math.abs(th>PI?TAU-th:th)*180/PI, sg=th>PI?-1:1, ph=table(o.line,deg)*PI/180*v, c=Math.cos(ph), s=Math.sin(ph), tw=th+(o.twist||0)*(1-v); D.copy(dir).multiplyScalar(c).addScaledVector(up,s*Math.cos(tw)).addScaledVector(rt,s*Math.sin(tw)); const hs=w=>n2(((w%64)+64)%64,1.5)*.6+n2(((w*2.3)%64+64)%64,v*2+7)*.4-.5, k=lerp(hs(u*N),hs((u-1)*N),smooth(.90,1,u)), edge=smooth(1,.80,v);
    const t=table(o.thick,deg)*Math.pow(edge,.55)*(1+(o.lift?o.lift(deg,v,sg):0))-.0045*(1-edge)+(o.ridge||.0075)*k*edge*smooth(0,.12,v); D.set(D.x*SR3[0],D.y*SR3[1],D.z*SR3[2]).normalize(); let R=.215; for(let i=0;i<7;i++) R-=skullF(SK[0]+D.x*R,SK[1]+D.y*R,SK[2]+D.z*R)*.96; R+=t; return [SK[0]+D.x*R,SK[1]+D.y*R,SK[2]+D.z*R]; };
  b.sheet(m,f,o.nu||200,o.nv||20); }
/** a flat tapered lock along a curve; w, t = half width / half thickness over 0..1 */
function lock(b,m,pts,w,t,o={}){ const c=new T.CatmullRomCurve3(pts.map(v3),false,'centripetal'), O=v3(o.from||SK), P=new V3(), Tn=new V3(), N=new V3(), S=new V3(), R=o.ridges||0; b.sheet(m,(u,v)=>{ const k=clamp(v,0,1); c.getPoint(k,P); c.getTangent(k,Tn); N.copy(P).sub(O).addScaledVector(Tn,-Tn.dot(N.copy(P).sub(O))).normalize(); S.crossVectors(Tn,N); const a=-u*TAU, x=Math.cos(a), y=Math.sin(a), e=1+(R?(o.amp||.10)*Math.sin(R*a+3*Math.sin(v*5)):0); return [P.x+S.x*x*w(k)*e+N.x*y*t(k)*e,P.y+S.y*x*w(k)*e+N.y*y*t(k)*e,P.z+S.z*x*w(k)*e+N.z*y*t(k)*e]; },o.nu||(R?R*5:14),o.nv||18); }

/* ---------- one-time sculpting shared by everybody ---------- */
let SH=null; const shapes=()=>SH||(SH=(()=>{ const t0=performance.now(), r={};
  r.coat=coatShell(); r.sleeve=sculpt(sleeveF,[.08,.70,-.11],[.40,1.28,.13],.0105); r.sleeveR=mir(r.sleeve);
  r.scrub=scrubShell(); r.short=sculpt(shortF,[.08,.98,-.10],[.34,1.25,.10],.0105); r.shortR=mir(r.short); r.arm=sculpt(barelF,[.11,.69,-.08],[.36,1.24,.10],.0098); r.armR=mir(r.arm);
  r.legs=sculpt(trouserF,[-.22,.03,-.16],[.22,.99,.16],.0122); r.shoe=shoeWide(sculpt(shoeF,[.02,.0,-.10],[.14,.14,.17],.0072)); r.sole=shoeWide(sculpt(soleF,[.02,-.01,-.10],[.14,.035,.18],.0065)); r.shoeR=mir(r.shoe); r.soleR=mir(r.sole);
  r.head=sculpt(headF,[-.18,-.20,-.19],[.18,.21,.19],.0060); r.neck=sculpt((x,y,z)=>Math.max(neckF(x,y,z),1.06-y),[-.17,1.04,-.13],[.17,1.45,.12],.0110); r.hand=sculpt(handF(0),[-.075,-.175,-.055],[.04,.06,.08],.0046); r.fist=sculpt(handF(.82),[-.085,-.175,-.055],[.04,.06,.08],.0046); r.handR=mir(r.hand); r.fistR=mir(r.fist); r.ms=performance.now()-t0; return r; })());

/* ---------- skin weights ---------- */
const wTorso=(x,y)=>{ const c=smooth(.95,1.09,y); if(y>.86) return [CH,c,HIP,1-c]; const k=smooth(.86,.64,y)*.86, l=smooth(-.075,.075,x); return [HIP,1-k,TL,k*l,TR,k*(1-l)]; };
const wArm=s=>(x,y,z)=>{ x*=s; const d=((x-J.el[0])*(UD.x+FD.x)+(y-J.el[1])*(UD.y+FD.y)+(z-J.el[2])*(UD.z+FD.z))/2, U=s>0?UL:UR; if(d<0){ const k=smooth(-.055,0,d); return [U,1-k,U+1,k]; } const k=smooth(0,.055,d); return [U+1,1-k,U+2,k]; };
const wLeg=(x,y)=>{ const A=x>0?TL:TR; if(y>.62){ const k=smooth(.86,.66,y); return [HIP,1-k,A,k]; } const d=J.kn[1]-y; if(d<0){ const k=smooth(-.065,0,d); return [A,1-k,A+1,k]; } const k=smooth(0,.065,d); return [A+1,1-k,A+2,k]; };
const wNeck=(x,y)=>{ const k=smooth(1.235,1.315,y); return [CH,1-k,HD,k]; };
class Skin{ constructor(){ this.b=new Batch(); this.i=[]; this.w=[]; this.n=0; } to(fn){ const P=this.b.P; for(;this.n<this.b.n;this.n++){ const k=this.n*3, a=fn(P[k],P[k+1],P[k+2]); for(let j=0;j<8;j+=2){ this.i.push(a[j]||0); this.w.push(a[j+1]||0); } } return this; }
  geometry(){ const g=this.b.geometry(); g.setAttribute('skinIndex',new T.BufferAttribute(new Uint8Array(this.i),4)); g.setAttribute('skinWeight',new T.BufferAttribute(new Float32Array(this.w),4)); return g; } }

/* ---------- a person ---------- */
function makeChar(stage,o){
  const G=shapes(), {scene}=stage, C={ph:0,blinkT:1+Math.random()*3,override:null,overT:0,shakeT:0,bubbleT:0,tagOn:true,mv:0};
  const root=C.root=new T.Group(), body=C.body=new T.Group(); root.scale.setScalar(o.size||1); root.add(body); scene.add(root);
  const skinned=L.solidMaterial(), rigid=L.solidMaterial(), glassM=L.glassMaterial(), handM=L.solidMaterial(); const lensM=L.glassMaterial({envMapIntensity:.45}); C.mats=[skinned,rigid,handM]; C.mats.forEach(m=>m.userData.shadeMul={value:1});
  const skin=F(o.skin,.50,0,1), blush=F(o.blush||0xd97a62,.5,0,1), lips=F(o.lips||0xb85c50,.38,0,1), coat=F(o.coat||0xf4f5f3,.86,0,.55), scrub=F(o.scrub,.86,0,.6), pants=F(o.pants,.9,0,.65), hair=F(o.hair,.40,0,.25), dark=F(0x1b1716,.5), shoe=F(o.shoe,.42,0,.05), sole=F(o.sole||0xf2f1ec,.6), white=F(0xf6f6f2,.35), tie=F(o.tie||0xdb6420,.6,0,.4), H=J.face;
  /* bones: flat list, each placed directly */
  const bones=[], inv=[], bp=[J.hip,J.chest,J.neck,J.sh,J.el,J.el,0,0,0,J.th,J.kn,J.kn,0,0,0]; for(let i=0;i<15;i++){ let p=bp[i]; if(!p){ const q=bp[i-3]; p=[-q[0],q[1],q[2]]; bp[i]=p; } const b=new T.Bone(); b.position.set(p[0],p[1],p[2]); body.add(b); bones.push(b); inv.push(new T.Matrix4().makeTranslation(-p[0],-p[1],-p[2])); }
  const skel=new T.Skeleton(bones,inv), geos=[], sm=(sk)=>{ const g=sk.geometry(), m=new T.SkinnedMesh(g,skinned); m.castShadow=m.receiveShadow=true; m.frustumCulled=false; m.userData.noPick=true; m.bind(skel,new T.Matrix4()); body.add(m); geos.push(g); return m; };
  const joint=(p,par)=>{ const g=new T.Group(), q=new T.Group(); q.position.set(-p[0],-p[1],-p[2]); g.add(q); g.position.set(p[0],p[1],p[2]); (par||body).add(g); g.in=q; return g; }, rm=(b,g,mat,k)=>{ if(k) for(let i=2;i<b.S.length;i+=4) b.S[i]=k/L.AO_MAX; const m=b.mesh(mat||rigid,g.in||g); m.frustumCulled=false; if(!k){ m.geometry.userData.node=g.in||g; geos.push(m.geometry); } else m.castShadow=false; return m; };

  /* clothes */
  const under=new Skin(); under.b.raw(pants,G.legs); [1,-1].forEach(s=>hemBand(under.b,pants,[s*.096,.046,-.008],new V3(0,1,0),.0805,.036)); under.to(wLeg); under.b.raw(scrub,G.scrub); scrubTrim(under.b,scrub); under.to(wTorso); under.b.raw((x,y,z)=>mix(skin,blush,.10+.16*smooth(1.30,1.24,y)),G.neck); under.to(wNeck); sm(under);
  const arms=new Skin(); [[G.short,G.arm,1],[G.shortR,G.armR,-1]].forEach(([a,c,s])=>{ arms.b.raw(scrub,a); hemBand(arms.b,scrub,along([s*SE[0],SE[1],SE[2]],new V3(s*UD.x,UD.y,UD.z),.009),new V3(-s*UD.x,-UD.y,-UD.z),.0745,.026,{w:.012}); arms.b.raw(skin,c); arms.to(wArm(s)); }); C.bare=sm(arms);
  const ct=new Skin(), cb=ct.b, zc=(x,y,k)=>{ let z=.2; for(let i=0;i<30;i++) z-=(k||coatW)(x,y,z)*.8; return z; }; cb.raw(coat,G.coat); tailor(cb,coat); ct.to(wTorso); [[G.sleeve,1],[G.sleeveR,-1]].forEach(([a,s])=>{ cb.raw(coat,a); hemBand(cb,coat,along([s*J.wr[0],J.wr[1],J.wr[2]],new V3(s*FD.x,FD.y,FD.z),.011),new V3(-s*FD.x,-FD.y,-FD.z),.0650,.040); ct.to(wArm(s)); });
  const btn=F(0xe4e2da,.3); [1.012,.922,.832,.742].forEach(y=>{ const z=zc(.004,y)+.0082; cb.cyl(btn,.0098,.0098,.0045,.004,y,z,{rx:HP,seg:18,b:.0016}); [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([a,b])=>cb.cyl(dark,.0012,.0012,.001,.004+a*.0025,y+b*.0025,z+.0023,{rx:HP,seg:5,b:0})); ct.to(()=>wTorso(.0,y)); });
  // cuff buttons, pens and badge
  [[.084,M(0x2566ad)],[.099,M(0x16191b)]].forEach(([x,m],i)=>{ const z=zc(x,1.07)+.0048; cb.cyl(m,.0048,.0048,.058,x,1.070,z,{seg:10,rz:.05-i*.06}); cb.rbox(M(0xc6cccd,.25,1),.0032,.029,.0024,x,1.068,z+.0072,{r:.0008,rz:.05-i*.06}); });
  { const x=.121, y=1.004, z=zc(x,y)+.0125, ry=.55; cb.rbox(M(0x2b3234,.4),.010,.022,.006,x-.002,y+.047,z-.003,{r:.002,ry}); cb.rbox(white,.052,.072,.0032,x,y,z,{r:.0015,ry}); cb.rbox(M(o.badge||0x13804f,.4),.050,.018,.0036,x+.0001,y+.026,z,{r:.001,ry}); cb.rbox(M(0xc8d5d2,.4),.018,.022,.0036,x-.0105,y-.002,z+.0077,{r:.001,ry}); [[.013,.004,.018],[.013,-.005,.022],[0,-.022,.036]].forEach(([dx,dy,w])=>cb.rbox(M(0x5b6a68,.5),w,.0035,.0036,x+dx*Math.cos(ry),y+dy,z-dx*Math.sin(ry),{r:.0005,ry})); }
  ct.to(()=>[CH,1]); C.coat=sm(ct);
  function M(c,r=.4,m=0){ return F(c,r,m); }

  /* feet */
  C.feet=[1,-1].map(s=>{ const g=joint([s*J.an[0],J.an[1],J.an[2]]), b=new Batch(); b.raw(shoe,s>0?G.shoe:G.shoeR); b.raw(sole,s>0?G.sole:G.soleR); for(let i=0;i<4;i++){ const z=.022+i*.018, y=.088-i*.0052; b.tube(o.lace?M(o.lace,.7):sole,[[.061,y-.013,z-.002],[.072,y+.001,z+.002],[.0845,y+.0035,z+.003],[.097,y+.001,z+.002],[.107,y-.013,z-.002]].map(q=>{ const w=wide(q); w[0]*=s; return w; }),.0034,{n:9,seg:6}); } rm(b,g); return g; });
  /* hands: open and closed, colour comes from the material so gloves can go on and off */
  const paper=F(0xffffff,.52,0,.18), knuck=(x,y,z)=>{ const k=smooth(-.07,-.10,y)*.10+smooth(-.13,-.15,y)*.12; return {r:1,g:1-k*.55,b:1-k*.7,ro:.5,me:0,cl:.2,a:1}; };
  C.hands=[1,-1].map(s=>{ const g=new T.Group(); body.add(g); const mk=q=>{ const b=new Batch(); b.raw(knuck,q,0,0,0,{s:HAND}); const m=b.mesh(handM,g); m.frustumCulled=false; return m; }; g.open=mk(s>0?G.hand:G.handR); g.fist=mk(s>0?G.fist:G.fistR); g.fist.visible=false; const cf=new Batch(); cf.lathe(paper,[[.0245,-.006],[.0290,.006],[.0325,.022],[.0345,.052],[.0325,.052],[.0305,.022]].map(q=>[q[0]*HAND,q[1]*HAND]),0,0,0,{seg:24}); g.cuff=cf.mesh(handM,g); return g; });

  /* head */
  const hd=C.head=joint(J.neck), hb=new Batch(); hd.scale.setScalar(HS); const hx=(fn)=>hb.at(H[0],H[1],H[2],0,fn);
  hx(()=>{ hb.raw((x,y,z)=>{ const X=Math.abs(x); let c=mix(skin,blush,.34*gauss(Math.hypot(X-.070,(y+.042)*1.15),0,.034)*(z>0?1:0)+.20*gauss(Math.hypot(x,y+.042),0,.018)*(z>.12?1:0)+.26*smooth(.128,.145,X)+.14*gauss(Math.hypot(X-.052,y-.008),0,.034)*(z>.05?1:0)+.05); if(z>.10&&X<.034){ const m=Math.max(gauss(y,-.0905+X*X*-2.2,.0062)*smooth(.031,.020,X),gauss(y,-.1062+X*X*3,.0074)*smooth(.027,.016,X)); c=mix(c,lips,m*(o.lipTint||.62)); } return c; },G.head); });
  o.hairdo(hb,hair,H); rm(hb,hd);
  /* eyes, lids, brows, mouths */
  C.eyes=[]; C.lids=[]; C.brows=[]; const iris=M(o.eye||0x4a2a17,.08), irisD=M(0x1c0f09,.06), pup=M(0x050404,.04), scl=M(0xf4f1ec,.12), lidC=mix(skin,blush,.20);
  [1,-1].forEach(s=>{ const c=[s*EYE[0],H[1]+EYE[1],EYE[2]], e=joint(c,hd.in), b=new Batch(), r=EYR-.0014; b.at(c[0],c[1],c[2],0,()=>{ const A=[0,.23,.26,.49,.53,.66,.9,1.25,1.6]; const m=[pup,pup,iris,irisD,scl,scl,scl,scl]; b.lathe(pup,A.slice().reverse().map((a,i)=>[Math.sin(a)*r,Math.cos(a)*r*(a<.50?1.012:1),m[Math.max(0,A.length-2-i)]]),0,0,0,{rx:HP,seg:32}); b.ball(M(0xffffff,.2),.0023,.0056,.0072,r*.950,{seg:10}); }); rm(b,e,null,.92); C.eyes.push(e);
    const L2=joint(c,hd.in), l=new Batch(), lash=o.lash||.0013; l.at(c[0],c[1],c[2],0,()=>{ l.ball(lidC,EYR+.0008,0,0,0,{t1:HP,seg:30}); const pts=[]; for(let i=0;i<=22;i++){ const a=-.18+(PI+.36)*i/22; pts.push([Math.cos(a)*(EYR+.0012),.0004,Math.sin(a)*(EYR+.0012)]); } l.tube(dark,pts,t=>lash*(.55+.75*Math.sin(t*PI)+(s>0?1-t:t)*(o.wing||0)),{raw:true,seg:7}); }); rm(l,L2,null,.88); L2.open=-.36; C.lids.push(L2);
    const L3=joint(c,hd.in), k=new Batch(); k.at(c[0],c[1],c[2],0,()=>k.ball(lidC,EYR+.0005,0,0,0,{t0:HP,t1:PI,seg:30})); rm(k,L3,null,.88); L3.open=.30; L3.rotation.x=.30; C.lids.push(L3);
    const bc=[s*.056,H[1]+.056,faceZ(.056,.056)], br=joint(bc,hd.in), w=new Batch(), cv=curve([[.027,.0500],[.045,.0585],[.066,.0590],[.088,.0480]]), pts=[]; for(let i=0;i<=10;i++){ const q=cv(i/10); pts.push([s*q[0],q[1],faceZ(q[0],q[1])+.0018]); } w.at(0,H[1],0,0,()=>lock(w,mix(hair,skin,.10),pts,t=>(o.brow||.0050)*(.82+.45*Math.sin(t*2.4))*smooth(1.05,.50,t)*smooth(-.10,.10,t),t=>.0036*smooth(1.05,.6,t)*smooth(-.10,.10,t),{from:[0,0,0],nv:20,nu:12})); rm(w,br,null,.9); C.brows.push(br); });
  const mouth=fn=>{ const g=joint([0,H[1]-.098,.13],hd.in), b=new Batch(); b.at(0,H[1],0,0,()=>fn(b)); rm(b,g,null,.95); return g; }, my=(x,k,y0)=>y0+k*x*x;
  C.mouthN=mouth(b=>{ const p=[]; for(let i=0;i<=16;i++){ const x=-.031+.062*i/16, y=my(x,7.5,-.0985); p.push([x,y,faceZ(x,y)+.0004]); } b.tube(M(0x6b2f28,.6),p,t=>.0008+.0011*Math.sin(t*PI),{raw:true,seg:7}); });
  const openM=(w,h,y,teeth)=>b=>{ const z=faceZ(0,y); b.ball(M(0x3a1013,.5),1,0,y,z-.006,{sx:w,sy:h,sz:.0095,seg:22}); if(teeth) b.rbox(M(0xf4f1ea,.25),w*1.45,h*.62,.006,0,y+h*.30,z+.0004,{r:.0028}); b.torus(lips,1,.16,0,y,z+.0002,{seg:30}); };
  const ringM=(w,h,y,teeth)=>b=>{ const z=(x,yy)=>faceZ(x,yy)+.0006, pts=[]; for(let i=0;i<=26;i++){ const a=i/26*TAU, x=Math.cos(a)*w, yy=y+Math.sin(a)*h+(teeth?-6*x*x:0); pts.push([x,yy,z(x,yy)]); } const base=b.v(0,y,z(0,y)-.001,0,0,1,M(0x3a1013,.55)); pts.forEach(q=>b.v(q[0],q[1],q[2],0,0,1,M(0x3a1013,.55))); for(let i=1;i<=26;i++) b.I.push(base,base+i,base+i+1); if(teeth){ const T1=M(0xf6f3ec,.22); b.sheet(T1,(u,v)=>{ const x=(u-.5)*w*1.72, yy=y+(v-.5)*h*1.15*Math.sqrt(Math.max(.05,1-(x/w)*(x/w)))-6*x*x; return [x,yy,z(x,yy)+.0008]; },12,3); b.tube(M(0x7a4a44,.6),[-.8,-.4,0,.4,.8].map(k=>[k*w*.98,y-6*k*k*w*w*.96,z(k*w,y)+.0012]),.0006,{seg:5}); } b.tube(mix(skin,lips,.72),pts,.0021,{raw:true,seg:7,closed:true}); };
  C.mouthH=mouth(ringM(.0225,.0078,-.0985,true)); C.mouthO=mouth(ringM(.0165,.0150,-.1010,false)); C.mouthH.visible=C.mouthO.visible=false;
  C.tears=[1,-1].map(s=>{ const b=new Batch({alpha:true}); b.ball(F(0xbfe6f7,.04,0,0,.55),.0052,0,0,0,{sy:1.35,sz:.6,seg:12}); const m=b.mesh(glassM,hd.in,false); m.receiveShadow=false; m.visible=false; m.s=s; return m; });
  /* safety glasses */
  { const g=C.glasses=joint([0,H[1]+.012,-.004],hd.in), b=new Batch(), q=new Batch({alpha:true}), fr=M(o.frame||0x1f5fa8,.35), y=H[1]; const cv=(x)=>.1565-3.9*x*x, side=(u)=>(u-.5)*.166;
    b.tube(fr,[-.083,-.062,-.040,-.018,0,.018,.040,.062,.083].map(x=>[x,y+.0345-.55*x*x,cv(x)]),.0036,{seg:8}); [1,-1].forEach(s=>{ b.tube(fr,[[s*.083,y+.0305,cv(.083)],[s*.104,y+.026,.112],[s*.131,y+.022,.070],[s*.1435,y+.018,.020],[s*.1450,y+.012,-.012],[s*.1420,y-.014,-.040]],t=>.0036-.0006*t,{seg:7}); b.rbox(fr,.006,.020,.022,s*.0975,y+.022,.118,{r:.0025,ry:s*.95}); }); b.tube(M(0xb9cdd2,.25),[[-.0135,y-.012,.1525],[-.0088,y+.007,.1548],[0,y+.013,.1552],[.0088,y+.007,.1548],[.0135,y-.012,.1525]],.0019,{seg:7});
    const lens=F(0xe4f3f5,.03,0,0,.055); q.sheet(lens,(u,v)=>{ const x=side(u), b0=-.026+.0+(Math.abs(x)<.017?(.017-Math.abs(x))*1.5:0)+Math.max(0,Math.abs(x)-.06)*.5, y1=.0340-.55*x*x; return [x,y+lerp(b0,y1,v),cv(x)+.004*Math.sin(v*PI)]; },26,6,{two:true}); rm(b,g,null,1).castShadow=true; const m=q.mesh(lensM,g.in,false); m.receiveShadow=false; m.renderOrder=3; }

  if(o.tail) C.tail=o.tail({hd,joint,rm,hair,tie,H});

  /* soft shade in the standing pose, plus the contact shade under the feet */
  const FW=512,FH=64,fp=new Float32Array(FW*FH*3),fn=new Float32Array(FW*FH*3),fs=new Uint8Array(FW*FH),fb={x0:-1.1,x1:1.1,z0:-1.1,z1:1.1,w:FW,h:FH}; for(let j=0;j<FH;j++) for(let i=0;i<FW;i++){ const k=(i+j*FW)*3; fp[k]=lerp(-1.1,1.1,(i+.5)/FW); fp[k+1]=.004; fp[k+2]=lerp(-1.1,1.1,(j+.5)/FH); fn[k+1]=1; }

  /* name tag and speech */
  let tagW=0, tagH=0; const tag=document.createElement('div'); tag.className='nm3'; stage.layer.appendChild(tag); const bub=document.createElement('div'); bub.className='say3'; bub.style.display='none'; stage.layer.appendChild(bub); C.tagEl=tag; C.bubEl=bub; C.name=t=>{ tag.textContent=t; tagW=0; }; C.name(o.tag||'');
  C.say=(t,s)=>{ bub.textContent=t; C.bubbleT=s||2.5; }; const top=new V3(); C.labels=()=>{ const on=root.visible; hd.getWorldPosition(top); const y=top.y+.44; if(on&&C.bubbleT>0){ stage.place(bub,top.x,y+.05,top.z,'-100%'); tag.style.display='none'; } else { bub.style.display='none'; if(on&&C.tagOn&&tag.textContent){ const q=stage.place(tag,top.x,y,top.z,'-100%'); if(q){ if(!tagW){ tagW=tag.offsetWidth/2+2; tagH=tag.offsetHeight; } tag.style.opacity=stage.taken.some(b=>q[0]-tagW<b[2]&&q[0]+tagW>b[0]&&q[1]-tagH<b[3]&&q[1]>b[1])?0:1; } } else tag.style.display='none'; } }; // an object's label wins over the name

  /* wardrobe */
  let wore=true; C.setCoat=on=>{ on=!!on; C.coat.visible=on; C.bare.visible=!on; if(on!==wore){ wore=on; bake(on); } }; C.reset=()=>{}; const skinC=new T.Color(o.skin), gloveC=new T.Color(o.glove||0x5b86d6); C.setGloves=on=>{ handM.color.copy(on?gloveC:skinC); C.hands.forEach(h=>h.cuff.visible=on); }; let gx=0,gxT=0; C.setGlasses=m=>{ gxT=m==='on'?0:1; C.glasses.visible=m!=='off'; }; C.setCoat(true); C.setGloves(!!o.gloves); C.setGlasses(o.glasses||'on'); gx=gxT;
  C.shade=k=>C.mats.forEach(m=>{ m.userData.shadeMul.value=k; });

  /* ---------- movement ---------- */
  const l1=v3(J.el).distanceTo(v3(J.sh)), l2=v3(J.wr).distanceTo(v3(J.el)), k1=v3(J.kn).distanceTo(v3(J.th)), k2=v3(J.an).distanceTo(v3(J.kn));
  const mB=new T.Matrix4(), X=new V3(), Y=new V3(), Z=new V3(), frame=(d,h,q)=>{ X.copy(d).normalize(); Z.copy(h).addScaledVector(X,-h.dot(X)).normalize(); Y.crossVectors(Z,X); mB.makeBasis(X,Y,Z); return q.setFromRotationMatrix(mB); };
  const mkLimb=(a,b,c,pole)=>{ const A=v3(a),B=v3(b),Cc=v3(c),u=B.clone().sub(A).normalize(),f=Cc.clone().sub(B).normalize(),h=new V3().crossVectors(u,f).normalize(); return {h:h.clone(),u0:frame(u,h,new Q4()).invert(),f0:frame(f,h,new Q4()).invert(),pole:v3(pole),el:new V3(),qu:new Q4(),qf:new Q4(),wr:new V3(),u:new V3(),f:new V3()}; };
  const Ls=[1,-1].map(s=>mkLimb([s*J.sh[0],J.sh[1],J.sh[2]],[s*J.el[0],J.el[1],J.el[2]],[s*J.wr[0],J.wr[1],J.wr[2]],[s*.5,-.35,-.8])), Gs=[1,-1].map(s=>mkLimb([s*J.th[0],J.th[1],J.th[2]],[s*J.kn[0],J.kn[1],J.kn[2]],[s*J.an[0],J.an[1],J.an[2]],[s*.10,0,1]));
  const dv=new V3(), pv=new V3(), hv=new V3(), qq=new Q4(), solve=(q,A,W,a,b)=>{ dv.copy(W).sub(A); let d=dv.length()||1e-4; dv.divideScalar(d); const D=clamp(d,Math.abs(a-b)+.02,(a+b)*.9985); q.wr.copy(A).addScaledVector(dv,D); const x=(a*a-b*b+D*D)/(2*D), y=Math.sqrt(Math.max(0,a*a-x*x)); pv.copy(q.pole).addScaledVector(dv,-q.pole.dot(dv)).normalize(); q.el.copy(A).addScaledVector(dv,x).addScaledVector(pv,y); q.u.copy(q.el).sub(A); q.f.copy(q.wr).sub(q.el); hv.crossVectors(q.u,q.f).normalize(); frame(q.u,hv,q.qu).multiply(q.u0); frame(q.f,hv,q.qf).multiply(q.f0); };
  /** hand turn from "fingers point to F, palm looks to N" */
  const hx3=new V3(), hy3=new V3(), hz3=new V3(), handQ=(s,F0,N0,out)=>{ hy3.set(-F0[0],-F0[1],-F0[2]).normalize(); hx3.set(-s*N0[0],-s*N0[1],-s*N0[2]); hx3.addScaledVector(hy3,-hx3.dot(hy3)).normalize(); hz3.crossVectors(hx3,hy3); mB.makeBasis(hx3,hy3,hz3); return out.setFromRotationMatrix(mB); };
  const p={hy:0,hz:0,hx:0,rx:0,ry:0,cx:0,cy:0,cz:0,nx:0,ny:0,nz:0,lid:0,low:0,brow:0,browY:0}, H1=[v3([J.wr[0],J.wr[1],J.wr[2]]),v3([-J.wr[0],J.wr[1],J.wr[2]])], HQ=[new Q4(),new Q4()], HF=[1,1], tq=[new Q4(),new Q4()], tw=[new V3(),new V3()], foot=[new V3(),new V3()], fpit=[0,0], E=new T.Euler(), qh=new Q4(), qc=new Q4(), qn=new Q4(), t3=new V3(), pc=new V3(), pn=new V3(), ps=new V3(), rootInv=new T.Matrix4();
  C.pose=p; let ready=false; const Kd=(k,v,r)=>{ p[k]+=(v-p[k])*r; };
  C.toLocal=(x,y,z)=>{ root.updateMatrixWorld(); return t3.set(x,y,z).applyMatrix4(rootInv.copy(root.matrixWorld).invert()).clone(); };

  C.animate=(dt,time,moving,state,expr,x={})=>{ const r=ready?1-Math.exp(-11*dt):1, rf=ready?1-Math.exp(-16*dt):1; C.mv+=((moving?1:0)-C.mv)*(ready?1-Math.exp(-12*dt):1); const mv=C.mv, sp=x.speed||2.6; if(moving) C.ph=(C.ph+dt*sp/1.52)%1;
    const cy=C.ph*TAU, hurt=expr==='hurt', br=Math.sin(time*1.7+(o.off||0)), sway=Math.sin(time*.55+(o.off||0)); let g={hy:-.004+.002*br,hz:0,hx:sway*.008,rx:0,ry:sway*.02,cx:.012+.008*br,cy:sway*.02,cz:0,nx:.02,ny:Math.sin(time*.37+(o.off||0))*.10*(1-mv),nz:sway*.015};
    if(mv>.01){ g.hy=lerp(g.hy,-.050+.020*Math.cos(cy*2+.6),mv); g.rx=.07*mv; g.ry=lerp(g.ry,.13*Math.sin(cy),mv); g.cx=lerp(g.cx,.07,mv); g.cy=lerp(g.cy,-.17*Math.sin(cy),mv); g.nx-=.10*mv; g.ny+=.05*Math.sin(cy)*mv; }
    // hands: [x,y,z, space(0 body,1 head), fingers dir, palm dir, closed, elbow pole]
    const S0=s=>{ const w=Math.sin(cy+(s>0?PI:0)); return {p:[lerp(s*(J.wr[0]+.002*br),s*(.232-.05*Math.max(0,w)),mv),lerp(J.wr[1]+.002*br,.915+.085*w,mv),lerp(J.wr[2]+.006*br,.115+.215*w,mv)],free:1,shut:mv>.5?1:0}; };
    let A=[S0(1),S0(-1)], sh=0, open=false; const face=(s,dx=0,dy=0)=>({p:[s*(.078+dx),-.082+dy,.178],head:1,F:[-s*.42,.90,-.02],N:[0,.05,-1],shut:0,pole:[s*.75,-.75,.10]});
    switch(state){
      case 'stand': case 'bake': g={hy:0,hz:0,hx:0,rx:0,ry:0,cx:0,cy:0,cz:0,nx:0,ny:0,nz:0}; if(state==='bake') A=[1,-1].map(s=>({p:[s*.59,.94,.06]})); break;
      case 'set': Object.assign(g,x.g); if(x.A) A=x.A; break;   // a pose handed in by the start-screen scene
      case 'hurt': g.cx+=.14; g.nx+=.24; g.hy-=.012; A=moving?[{p:[.17,1.17+.02*Math.sin(cy),.44],F:[-.1,.55,.8],N:[0,-.4,.9],pole:[.6,-.8,-.1]},face(-1,-.028)]:[face(1),face(-1)]; if(!moving) sh=.0035; break;
      case 'flush': { const e=x.bowl||{z:.455,y:.985}; g.hz=-.06; g.hy=-.030; g.rx=.28; g.cx=.48; g.nx=.60; g.ry=0; g.ny=0; g.nz=0; g.cy=0; g.hx=0; A=x.lidsOpen?[1,-1].map(s=>({p:[s*.150,-.070,.150],head:1,F:[-s*.80,.52,.05],N:[-s*.35,-.2,-.9],pole:[s*.9,-.5,.1]})):[1,-1].map(s=>({p:[s*.205,e.y+.030,e.z-.075],F:[-s*.22,-.30,.92],N:[-s*.35,-.93,-.2],pole:[s*.8,-.2,-.7]})); break; }
      case 'rub': { const w=Math.sin(time*24)*.014; g.nx+=.20; g.cx+=.08; A=[1,-1].map(s=>Object.assign(face(s,.008+w*s*.6,.028+w),{shut:1})); sh=.006; break; }
      case 'help': { const w=Math.sin(time*11)*.055; g.cx-=.05; g.nx-=.14; A=[{p:[.315+w,1.60,.13],F:[.12+w*3,1,.05],N:[0,.05,1],pole:[1,-.35,-.3]},{p:[-.105,-.135,.165],head:1,F:[.10,.95,.12],N:[.96,-.05,-.35],pole:[-.8,-.8,.1]}]; open=true; break; }
      case 'pour': { g.cx+=.12; g.nx+=.22; A[1]=x.grip?{p:x.grip,F:x.gripF||[.35,-.10,.93],N:x.gripN||[.93,-.05,-.30],shut:1,pole:[-.75,-.65,-.35]}:{p:[-.10,1.02,.44],F:[0,0,1],N:[1,0,0],shut:1}; A[0]={p:[.14,.935,.44],F:[-.35,-.35,.85],N:[-.2,-1,0],pole:[.7,-.4,-.6]}; break; }
      case 'spray': { const w=Math.sin(time*5.5)*.028; g.cx+=.10; g.nx+=.10; g.cy+=w; A=[{p:[.140+w,1.072,.372],F:[-.92,-.12,.28],N:[0,-1,-.1],shut:1,pole:[.8,-.6,-.2]},{p:[-.300,.862,.115],F:[.16,-1,.04],N:[1,0,0],shut:1,pole:[-.7,-.2,-.7]}]; break; }
      case 'point': g.cy-=.12; A[1]={p:[-.155,1.19,.47],F:[0,.02,1],N:[.55,-.8,0],pole:[-.6,-.8,-.1]}; break; }
    if(x.carry&&state!=='spray'){ const w=Math.sin(cy)*mv; A[1]=x.carry==='hang'?{p:[-.342,.772,.045+.045*w],F:[.16,-1,.02],N:[1,0,0],shut:1,pole:[-.6,-.2,-.8]}:{p:[-.150,1.005+.010*w,.350],F:[.42,.16,.90],N:[.80,-.25,-.42],shut:1,pole:[-.8,-.75,-.2]}; }
    if(C.shakeT>0){ C.shakeT-=dt; sh=Math.max(sh,.012); }
    for(const k in g) Kd(k,g[k],k[0]==='h'||k==='rx'?r:r); body.position.x=sh?Math.sin(time*41)*sh:body.position.x*.7;
    /* trunk */
    qh.setFromEuler(E.set(p.rx,p.ry,0,'YXZ')); bones[HIP].position.set(J.hip[0]+p.hx,J.hip[1]+p.hy,J.hip[2]+p.hz); bones[HIP].quaternion.copy(qh);
    pc.set(0,J.chest[1]-J.hip[1],0).applyQuaternion(qh).add(bones[HIP].position); qc.setFromEuler(E.set(p.cx,p.cy,p.cz,'YXZ')).premultiply(qh); bones[CH].position.copy(pc); bones[CH].quaternion.copy(qc);
    pn.set(J.neck[0],J.neck[1]-J.chest[1],J.neck[2]).applyQuaternion(qc).add(pc); qn.setFromEuler(E.set(p.nx,p.ny,p.nz,'YXZ')).premultiply(qc); bones[HD].position.copy(pn); bones[HD].quaternion.copy(qn); hd.position.copy(pn); hd.quaternion.copy(qn);
    /* arms */
    for(let i=0;i<2;i++){ const s=i?-1:1, a=A[i], q=Ls[i], U=i?UR:UL; t3.set(a.p[0],a.p[1],a.p[2]); if(a.head) t3.set(a.p[0],a.p[1]+H[1]-J.neck[1],a.p[2]-J.neck[2]).multiplyScalar(HS).applyQuaternion(qn).add(pn); else if(a.free&&!a.F){ t3.x+=p.hx; } H1[i].lerp(t3,rf);
      const pl=a.pole||[s*.5,-.35,-.8]; q.pole.lerp(ps.set(pl[0],pl[1],pl[2]),r); ps.set(s*J.sh[0],J.sh[1]-J.chest[1],J.sh[2]).applyQuaternion(qc).add(pc); solve(q,ps,H1[i],l1,l2);
      bones[U].position.copy(ps); bones[U].quaternion.copy(q.qu); bones[U+1].position.copy(q.el); bones[U+1].quaternion.copy(q.qu).slerp(q.qf,.5); bones[U+2].position.copy(q.el); bones[U+2].quaternion.copy(q.qf);
      const h=C.hands[i]; h.position.copy(q.wr); if(a.F){ handQ(s,a.F,a.N,qq); if(a.head) qq.premultiply(qn); } else { const f=q.f.clone().normalize(); handQ(s,[f.x-s*.06,f.y,f.z+.05],[-s*.92,0,-.38],qq); } if(ready) HQ[i].slerp(qq,rf); else HQ[i].copy(qq); h.quaternion.copy(HQ[i]); h.fist.visible=!!a.shut; h.open.visible=!a.shut; }
    /* legs: feet stay on the ground while they carry weight */
    for(let i=0;i<2;i++){ const s=i?-1:1, q=Gs[i], K=i?TR:TL; let k=(C.ph+(i?.5:0))%1, z, y=0, pt; const ST=.44, zf=.300*sp/2.6, zb=.345*sp/2.6; if(k<ST){ k/=ST; z=lerp(zf,-zb,k); pt=k<.18?lerp(-.28,0,k/.18):k>.55?smooth(.55,1,k)*.62:0; y=k>.55?smooth(.55,1,k)*.055:0; } else { k=(k-ST)/(1-ST); const e=k*k*(3-2*k); z=lerp(-zb,zf,e); y=.055*(1-k)+.150*Math.pow(Math.sin(k*PI),1.1); pt=lerp(.62,-.28,smooth(.1,.95,k))+.25*Math.sin(k*PI); }
      const st=state==='flush'?(i?-.04:.10):(i?.012:-.012), w=state==='flush'?.030:0; foot[i].set(s*(J.an[0]+w*(1-mv)-.022*mv),J.an[1]+y*mv,J.an[2]+lerp(st,z,mv)); fpit[i]=pt*mv; ps.set(s*J.th[0],0,0).applyQuaternion(qh).add(bones[HIP].position); solve(q,ps,foot[i],k1,k2);
      bones[K].position.copy(ps); bones[K].quaternion.copy(q.qu); bones[K+1].position.copy(q.el); bones[K+1].quaternion.copy(q.qu).slerp(q.qf,.5); bones[K+2].position.copy(q.el); bones[K+2].quaternion.copy(q.qf); const f=C.feet[i]; f.position.copy(q.wr); f.rotation.set(fpit[i],s*.10*(1-mv),0,'YXZ'); }
    /* face */
    let lid=0,low=0; if(hurt){ lid=.96; low=.35; if(state==='flush') lid=x.lidsOpen?.18:.92; } else { C.blinkT-=dt; if(C.blinkT<0) C.blinkT=2.2+Math.random()*3.2; const b=C.blinkT; lid=b<.16?Math.sin(b/.16*PI):0; }
    p.lid+=(lid-p.lid)*(hurt?r:1); p.low+=(low-p.low)*r; Kd('brow',hurt?1:0,r); C.lids[0].rotation.x=C.lids[2].rotation.x=lerp(-.40,.34,p.lid); C.lids[1].rotation.x=C.lids[3].rotation.x=lerp(.46,.22,p.low);
    C.brows.forEach((b,i)=>{ const s=i?-1:1; b.rotation.z=s*(-.24*p.brow+.10*(open?1:0)); b.position.y=H[1]+.056-.006*p.brow+(open?.008:0); }); const ex=clamp(-p.ny*.6,-.2,.2)+(1-mv)*.10*Math.sin(Math.floor(time*.45+(o.off||0))*2.4), ey=.05*Math.sin(Math.floor(time*.31)*1.7); C.eyes.forEach(e=>{ e.rotation.y+=(ex-e.rotation.y)*r; e.rotation.x+=(ey-e.rotation.x)*r; });
    C.mouthO.visible=open; C.mouthH.visible=hurt&&!open; C.mouthN.visible=!hurt&&!open; C.tears.forEach((m,i)=>{ m.visible=hurt&&state!=='rub'; if(m.visible){ const u=(time*.7+i*.45)%1, xx=.060+.010*u, yy=-.028-u*.085; m.position.set(m.s*xx,H[1]+yy,faceZ(xx,yy)+.001); m.scale.setScalar(smooth(0,.12,u)*(1-.4*u)); } });
    gx+=(gxT-gx)*(ready?1-Math.exp(-9*dt):1); C.glasses.rotation.x=-1.02*gx; C.glasses.position.set(0,H[1]+.012+.036*gx,-.004+.014*gx);
    if(C.tail){ C.tail.rotation.x+=((moving?-.42+.10*Math.sin(cy*2):.02*br)+(-p.rx-p.cx-p.nx)*.55-C.tail.rotation.x)*(ready?1-Math.exp(-7*dt):1); C.tail.rotation.z+=((moving?.22*Math.sin(cy):0)-C.tail.rotation.z)*(ready?1-Math.exp(-7*dt):1); }
    if(C.bubbleT>0) C.bubbleT-=dt; ready=true; };
  /* every garment as it stands right now, so arms held away from the body do not leave dark patches on it */
  const standing=g=>{ const P=g.attributes.position, N=g.attributes.normal, n=P.count, p=new Float32Array(n*3), q=new Float32Array(n*3), si=g.attributes.skinIndex&&g.attributes.skinIndex.array, sw=si&&g.attributes.skinWeight.array, bm=skel.boneMatrices, w=new Float32Array(16), k=si?null:g.userData.node.matrixWorld.elements;
    for(let i=0;i<n;i++){ let m=k; if(si){ m=w; w.fill(0); for(let j=0;j<4;j++){ const f=sw[i*4+j]; if(f>0){ const o=si[i*4+j]*16; for(let t=0;t<16;t++) w[t]+=bm[o+t]*f; } } } const x=P.array[i*3],y=P.array[i*3+1],z=P.array[i*3+2],a=N.array[i*3],b=N.array[i*3+1],c=N.array[i*3+2]; for(let r=0;r<3;r++){ p[i*3+r]=m[r]*x+m[4+r]*y+m[8+r]*z+m[12+r]; q[i*3+r]=m[r]*a+m[4+r]*b+m[8+r]*c; } const l=Math.hypot(q[i*3],q[i*3+1],q[i*3+2])||1; q[i*3]/=l; q[i*3+1]/=l; q[i*3+2]/=l; }
    return {p,q}; };
  const baked={}; /** shade depends on whether the coat is on, so each outfit is baked the first time it is worn */
  const bake=on=>{ const tg=geos.filter(g=>g!==(on?C.bare:C.coat).geometry); if(!baked[on]){ const kp=root.position.clone(), kr=root.rotation.y, ks=root.scale.x, first=!C.info; root.position.set(0,0,0); root.rotation.y=0; root.scale.setScalar(1); const best=[]; ['stand','bake'].forEach((pose,turn)=>{ body.position.x=0; C.reset(); C.animate(0,0,false,pose,'happy'); root.updateMatrixWorld(true); skel.update();
      const now=tg.map(standing), occ=[]; tg.forEach((g,i)=>{ if(g.attributes.position.count>900){ const q=new T.BufferGeometry(); q.setAttribute('position',new T.BufferAttribute(now[i].p,3)); q.setIndex(g.index); occ.push(q); } });
      C.info=L.bakeShade(stage.renderer,occ,[{pos:fp,nrm:fn,count:FW*FH,put:(i,v)=>{ if(first&&!turn) fs[i]=v; }}].concat(tg.map((g,i)=>Object.assign(L.shadeOf(g),{pos:now[i].p,nrm:now[i].q}))),{size:1024,up:56,down:18,floor:fb,sunDir:L.SUN_DIR,albedo:.5,sun:.85,ground:.55,fill:.12,offset:.007,box:[[-.62,-.01,-.42],[.62,1.80,.42]]}); occ.forEach(q=>q.dispose()); tg.forEach((g,i)=>{ const a=g.attributes.surf.array; if(!turn) best[i]=a.slice(); else if(g.attributes.skinIndex) for(let k=2;k<a.length;k+=4) best[i][k]=Math.max(best[i][k],a[k]); if(turn&&(g===C.coat.geometry||g===C.bare.geometry)){ const p=g.attributes.position.array; for(let v=0;v<a.length/4;v++){ const x=Math.abs(p[v*3]), y=p[v*3+1]; if(y>1.02&&x>.09) best[i][v*4+2]=Math.max(best[i][v*4+2],128*smooth(.09,.14,x)*smooth(1.02,1.08,y)); } } }); }); baked[on]=best; root.position.copy(kp); root.rotation.y=kr; root.scale.setScalar(ks); C.reset(); }
    tg.forEach((g,i)=>{ g.attributes.surf.array.set(baked[on][i]); g.attributes.surf.needsUpdate=true; }); };
  C.reset=()=>{ ready=false; }; bake(true);
  { const c=document.createElement('canvas'); c.width=c.height=64; const g=c.getContext('2d'), im=g.createImageData(64,64), ref=Math.max(1,fs[3+3*FW]); for(let j=0;j<64;j++) for(let i=0;i<64;i++){ let v=0; for(let b=-1;b<=1;b++) for(let k=-8;k<16;k++) v+=fs[clamp(i*8+k,0,FW-1)+clamp(j+b,0,FH-1)*FW]; v=clamp(v/72/ref,0,1); const e=Math.min(1,(32-Math.hypot(i-31.5,j-31.5))/8), q=(i+j*64)*4; im.data[q]=34; im.data[q+1]=44; im.data[q+2]=52; im.data[q+3]=Math.round(255*clamp(((1-v)*1.16-.07)*Math.max(0,e),0,.74)); } g.putImageData(im,0,0); const t=new T.CanvasTexture(c); t.colorSpace=T.SRGBColorSpace; const m=C.blob=new T.Mesh(new T.PlaneGeometry(2.2,2.2),new T.MeshBasicMaterial({map:t,transparent:true,depthWrite:false,toneMapped:false,opacity:.8})); m.rotation.x=-HP; m.position.y=.0045; m.renderOrder=1; root.add(m); }
  C.animate(0,0,false,'idle','happy'); return C;
}

/* ---------- hairstyles ---------- */
const ponyCap=(b,m,H)=>b.at(H[0],H[1],H[2],0,()=>{ combed(b,m,{pole:[0,.062,-.162],seed:5,ridges:46,line:[[0,141],[22,141],[44,135],[62,124],[80,110],[95,92],[112,80],[135,68],[158,58],[180,54]],thick:[[0,.022],[40,.021],[70,.017],[95,.012],[130,.010],[180,.010]],ridge:.0070,nu:230,nv:22});
  // swept fringe
  const Z=(x,y,k)=>{ let z=.21; for(let i=0;i<14;i++) z-=skullF(x,y,z)*.9; return Math.max(z,-.02)+k; };
  [[[.030,.150,.070,.012],[-.010,.126,0,.016],[-.060,.098,0,.017],[-.106,.052,0,.014],[-.128,.004,0,.008]],[[.034,.146,.075,.010],[.004,.117,0,.014],[-.036,.094,0,.015],[-.080,.066,0,.013],[-.112,.028,0,.008]],[[.030,.150,.070,.012],[.062,.122,0,.015],[.094,.082,0,.015],[.120,.036,0,.012],[.130,-.010,0,.006]]].forEach((q,i)=>lock(b,m,q.map(([x,y,z,k])=>[x,y,Z(x,y,k)]),t=>[.027,.022,.024][i]*Math.pow(Math.sin(PI*Math.min(1,t*.80+.17)),.8),t=>.0085*Math.sin(PI*Math.min(1,t*.86+.13)),{ridges:9,amp:.07,nv:22})); });
const ponyTail=({hd,joint,rm,hair,tie,H})=>{ const c=[0,H[1]+.062,-.176], g=joint(c,hd.in), b=new Batch(); b.at(0,H[1],0,0,()=>{ lock(b,hair,[[0,.062,-.150],[0,.066,-.192],[0,.040,-.228],[0,-.030,-.247],[0,-.110,-.243],[0,-.185,-.226],[.004,-.235,-.206]],t=>Math.max(.0012,.0215+.0290*Math.pow(Math.sin(PI*Math.min(1,t*1.02)),1.7)-.022*smooth(.55,1.0,t)),t=>Math.max(.0012,.0205+.0235*Math.pow(Math.sin(PI*Math.min(1,t*1.02)),1.7)-.021*smooth(.55,1.0,t)),{ridges:13,amp:.075,nu:78,nv:30,from:[0,.0,-.1]}); b.torus(tie,.0245,.0100,0,.0650,-.182,{seg:26,seg2:9,rx:.10}); }); rm(b,g); return g; };
const shortCap=(b,m,H)=>b.at(H[0],H[1],H[2],0,()=>{ combed(b,m,{pole:[.012,.172,-.075],seed:9,ridges:42,twist:.5,line:[[0,79],[25,82],[45,92],[62,104],[78,106],[92,104],[110,102],[135,100],[180,98]],thick:[[0,.030],[30,.027],[55,.016],[80,.009],[120,.008],[180,.009]],lift:(d,v)=>d<50?.35*Math.sin(v*PI)*(1-d/50):0,ridge:.0090,nu:220,nv:22});
  const Z=(x,y,k)=>{ let z=.21; for(let i=0;i<14;i++) z-=skullF(x,y,z)*.9; return Math.max(z,-.02)+k; }; [[-.070,.020],[-.040,.027],[-.008,.030],[.026,.028],[.058,.022]].forEach(([x,h],i)=>lock(b,m,[[x*.8+.01,.160,.035],[x*.92+.005,.170,Z(x,.150,.006)],[x+.004,.150+h*.3,Z(x,.128,.022)],[x-.010,.128,Z(x,.118,.020)],[x-.022,.112,Z(x,.108,.010)]],t=>.021*Math.pow(Math.sin(PI*Math.min(1,t*.78+.20)),.8),t=>.0105*Math.sin(PI*Math.min(1,t*.84+.15)),{ridges:7,amp:.09,nv:18})); });

const LOOKS={
  player:{skin:0xecbd95,blush:0xe0826a,lips:0xc0605a,scrub:0xdf7434,pants:0x40608f,hair:0x2a1a14,shoe:0xf1efe8,sole:0xffffff,badge:0x0b433d,eye:0x4a2a18,lash:.0016,wing:.8,brow:.0040,hairdo:ponyCap,tail:ponyTail,glasses:'up',glove:0x5f8fdc,gloves:false,off:0},
  helper:{skin:0xd9a274,blush:0xc26a50,lips:0xa85a4c,lipTint:.4,scrub:0x2b8a83,pants:0x3b4552,hair:0x17120f,shoe:0x2f3437,sole:0xd8d8d2,lace:0x16191b,badge:0xdb6420,eye:0x33200f,lash:.0010,brow:.0056,hairdo:shortCap,glasses:'on',glove:0x5f8fdc,gloves:true,size:1.05,off:2.2}
};
Object.assign(L,{makeChar,LOOKS,peopleShapes:shapes,headF,FACE_Y:J.face[1]});
})();
