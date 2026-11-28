/* ====================================================================
   v10 PART 1 - a living 3D hero: skeleton, inverse kinematics, cloth,
   hair, weapons and blade trails. Everything is drawn from joints, so
   he turns, steps, breathes, jumps and swings like a real character.
   ==================================================================== */
const vadd=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],vsub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],vmul=(a,s)=>[a[0]*s,a[1]*s,a[2]*s],
 vdot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],vlen=a=>Math.hypot(a[0],a[1],a[2]),
 vnrm=a=>{const l=Math.hypot(a[0],a[1],a[2])||1;return[a[0]/l,a[1]/l,a[2]/l]},
 vcross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const lerp=(a,b,t)=>a+(b-a)*t,sstep=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)},
 eo3=t=>{t=clamp(t,0,1);return 1-Math.pow(1-t,3)},ei2=t=>{t=clamp(t,0,1);return t*t},D2R=Math.PI/180;
const angd=(a,b)=>{let d=(a-b)%(Math.PI*2);if(d>Math.PI)d-=Math.PI*2;if(d<-Math.PI)d+=Math.PI*2;return d};
/* direction from azimuth (+ = toward his right) and elevation, degrees */
const sph=(az,el)=>{az*=D2R;el*=D2R;return[Math.cos(el)*Math.cos(az),Math.cos(el)*Math.sin(az),Math.sin(el)]};
/* hand/weapon descriptor: hand direction from the shoulder, arm extension, blade direction, roll */
const hv=(az,el,rc,baz,bel,roll)=>{const d=sph(az,el),b=baz===undefined?d:sph(baz,bel);return[d[0],d[1],d[2],rc,b[0],b[1],b[2],roll||0]};
const hd=(d,rc,b,roll)=>{d=vnrm(d);b=b?vnrm(b):d;return[d[0],d[1],d[2],rc,b[0],b[1],b[2],roll||0]};
/* anticipation -> strike -> follow through. returns about -w .. 1 */
function U10(t,a,b,w){if(t<a)return -w*eo3(t/a);if(t<b){const s=(t-a)/(b-a);return -w+(1+w)*Math.pow(s,1.5)}return 1+(t-b)/(1-b)*.06}
const ARM=33,LEG1=25,LEG2=25;

/* ---------- joint math ---------- */
function ik2(root,target,l1,l2,pole){
 let d=vsub(target,root),L=vlen(d);const m=l1+l2-.05;if(L>m){d=vmul(d,m/L);L=m}if(L<1)L=1;
 const u=vmul(d,1/L),a=(l1*l1-l2*l2+L*L)/(2*L),h=Math.sqrt(Math.max(0,l1*l1-a*a));
 let pp=vsub(pole,vmul(u,vdot(pole,u)));if(vlen(pp)<1e-3)pp=[0,0,1];pp=vnrm(pp);
 return{mid:vadd(vadd(root,vmul(u,a)),vmul(pp,h)),end:vadd(root,d)}}

/* ---------- palettes ---------- */
const RPAL=[{coat:'#2d54ad',coatD:'#1b3374',coatL:'#4f7ad8',trim:'#d6deee',shirt:'#17141d',sash:'#cf2c44',pants:'#2a2938',pantsD:'#181722',boot:'#0f0e14',buckle:'#9aa3b8',brace:'#505769',glove:'#18151c',skin:'#f1c7a5',hair:'#eef1fa',hairD:'#aeb8d4',eye:'#6bd6ff'},
 {coat:'#c3552b',coatD:'#7e2f17',coatL:'#e8803f',trim:'#ffe2b8',shirt:'#1b1410',sash:'#2f78e0',pants:'#2e2622',pantsD:'#1a1412',boot:'#120d0b',buckle:'#d3b27a',brace:'#5e4a3d',glove:'#1c1512',skin:'#e8b996',hair:'#ffe3b3',hairD:'#cf9a62',eye:'#ffb45e'}];
const OUTC='#0c0710';
function rigPal(q){const b=Object.assign({},RPAL[q.i?1:0]),L=q.P.look;
 if(L&&typeof LOOKS!=='undefined'){const hc=LOOKS.hair[L.hair|0],sc=LOOKS.skin[L.skin|0],ec=LOOKS.eyes[L.eyes|0];if(hc){b.hair=hc;b.hairD=shade10(hc,-.28)}if(sc)b.skin=sc;if(ec)b.eye=ec}
 return b}
function shade10(c,f){const n=parseInt(c.slice(1),16),r=n>>16&255,g=n>>8&255,b=n&255,t=f<0?0:255,p=Math.abs(f);
 return'rgb('+Math.round(r+(t-r)*p)+','+Math.round(g+(t-g)*p)+','+Math.round(b+(t-b)*p)+')'}

/* ---------- per-player rig state ---------- */
function rgOf(q){return q.P.rg||(q.P.rg={yaw:Math.atan2(q.P.fy||1,q.P.fx||0),hyaw:Math.atan2(q.P.fy||1,q.P.fx||0),px:q.P.x,py:q.P.y,lt:-1,vx:0,vy:0,lf:0,lr:0,sp:0,ph:0,amp:0,idle:0,hurt:0,land:0,hp:q.P.hp,air:false,vzp:0,
 lead:0,coat:[0,0],hair:[0,0],rb:[],rb2:[],flip:0,dj:0,wt:{atk:0,gun:0,oc:0,taunt:0,sk:0},last:null,ls:0,lastStep:0,swT:0,sample:-1,tide:0,jumpT:9})}
function wtype(w){const t=w&&w.t;return t==='Greatsword'||t==='Twin Blades'||t==='Spear'||t==='Scythe'?t:'Sword'}

/* update everything that depends on elapsed time (called once per frame per hero) */
function rigTick(q){
 const P=q.P,rg=rgOf(q);let dt=time-rg.lt;if(rg.lt<0){rg.lt=time;rg.px=P.x;rg.py=P.y;return rg}
 if(dt<=0)return rg;dt=Math.min(dt,.05);rg.lt=time;
 let mvx=(P.x-rg.px)/dt,mvy=(P.y-rg.py)/dt;if(Math.hypot(P.x-rg.px,P.y-rg.py)>240){mvx=mvy=0}
 rg.px=P.x;rg.py=P.y;const kv=Math.min(1,dt*12);rg.vx+=(mvx-rg.vx)*kv;rg.vy+=(mvy-rg.vy)*kv;rg.sp=Math.hypot(rg.vx,rg.vy);
 const air=P.z>gnd(P.x,P.y,P.z)+3;
 /* facing: hips follow, chest leads */
 const want=Math.atan2(P.fy,P.fx),act=P.swing>0||P.gunT>0||sk||P.tauntT>0||P.dashT>0;
 const rate=act?36:(rg.sp>30?17:12),dd=angd(want,rg.yaw);rg.yaw+=clamp(dd,-rate*dt,rate*dt);rg.lead=angd(want,rg.yaw);
 const c=Math.cos(rg.yaw),s=Math.sin(rg.yaw);rg.lf+=((rg.vx*c+rg.vy*s)-rg.lf)*kv;rg.lr+=((-rg.vx*s+rg.vy*c)-rg.lr)*kv;
 /* walk cycle */
 const moving=rg.sp>24&&!air&&P.dashT<=0;rg.amp+=((moving?clamp(rg.sp/210,0,1.5):0)-rg.amp)*Math.min(1,dt*(moving?10:7));
 if(moving)rg.ph+=dt*(7.5+rg.sp/210*5);
 /* events */
 if(P.hp<rg.hp-.01)rg.hurt=.4;rg.hp=P.hp;rg.hurt=Math.max(0,rg.hurt-dt);
 if(rg.air&&!air)rg.land=clamp(.14+Math.max(0,-rg.vzp)/1800,.14,.34);else rg.land=Math.max(0,rg.land-dt);
 if(!rg.air&&air&&P.vz>200)rg.jumpT=0;rg.jumpT+=dt;
 if(air&&P.dj&&!rg.dj)rg.flip=.46;rg.dj=air?P.dj:0;rg.flip=Math.max(0,rg.flip-dt);
 rg.air=air;rg.vzp=P.vz;
 const still=!moving&&!air&&!act&&rg.sp<15;rg.idle=still?rg.idle+dt:0;
 /* overlay weights */
 const W=rg.wt,go=(k,on,r)=>{W[k]+=((on?1:0)-W[k])*Math.min(1,dt*r)};
 go('atk',P.swing>0,P.swing>0?40:9);go('gun',P.gunT>0,P.gunT>0?40:8);go('oc',!!(WP&&WP.oc),10);go('taunt',P.tauntT>0,16);go('sk',!!sk,40);
 if(P.swing>0)rg.last={wt:wtype(WP),step:P.step,p:1-P.swing/P.swingMax};else if(rg.last)rg.last.p=1;
 /* cloth + hair lag behind motion */
 const lt=[clamp(-rg.lf*.11,-22,16),clamp(-rg.lr*.08,-12,12)],kc=Math.min(1,dt*9);
 rg.coat[0]+=(lt[0]-rg.coat[0])*kc;rg.coat[1]+=(lt[1]-rg.coat[1])*kc;
 const lh=[clamp(-rg.lf*.05-(air?P.vz*.012:0),-14,12),clamp(-rg.lr*.05,-8,8)],kh=Math.min(1,dt*6);
 rg.hair[0]+=(lh[0]-rg.hair[0])*kh;rg.hair[1]+=(lh[1]-rg.hair[1])*kh;
 return rg}

/* ---------- pose construction ---------- */
function newPs(){return{hip:[0,0,45],lean:0,roll:0,twist:0,flip:0,spin:0,hy:0,hp:0,
 fL:[0,-7.5,4],fR:[0,7.5,4],
 wR:hv(25,-45,.6,12,48),wL:hv(-80,-70,.85),grip2:0,gap:0,twin:0,glow:0,sqx:1,sqy:1,gun:0,oc:0,smile:0,eh:[0,1,0],yawOff:0}}
function clonePs(a){const b={};for(const k in a){const v=a[k];b[k]=Array.isArray(v)?v.slice():v}return b}
function blendPs(a,b,t){if(t<=.001)return a;if(t>=.999)return b;const r={};for(const k in a){const x=a[k],y=b[k];if(Array.isArray(x))r[k]=x.map((v,i)=>v+(y[i]-v)*t);else if(typeof x==='number')r[k]=x+(y-x)*t;else r[k]=y}return r}

/* carried weapon: idle, walking */
const CARRY={
 Sword:{wR:hv(24,-42,.6,10,52),grip2:0,twin:0},
 Greatsword:{wR:hv(18,-28,.6,12,66),grip2:1,gap:-13,twin:0},
 'Twin Blades':{wR:hv(32,-48,.55,22,24),wL:hv(-32,-48,.55,-22,24),twin:1},
 Spear:{wR:hv(14,-8,.7,6,64),grip2:1,gap:22,twin:0},
 Scythe:{wR:hv(20,-14,.62,-18,72),grip2:1,gap:22,twin:0}};
const WLEN={Sword:50,Greatsword:76,'Twin Blades':27,Spear:88,Scythe:66},WBACK={Sword:7,Greatsword:15,'Twin Blades':3,Spear:40,Scythe:38};

function locoPose(P,rg,wt){
 const ps=newPs(),t=time,amp=rg.amp,ph=rg.ph,air=rg.air,sp=rg.sp,run=clamp(sp/210,0,1.5);
 const bc=CARRY[wt];ps.wR=bc.wR.slice();if(bc.wL)ps.wL=bc.wL.slice();ps.grip2=bc.grip2;ps.gap=bc.gap||0;ps.twin=bc.twin;
 const br=Math.sin(t*2.1+(rg.px||0)*.01);
 if(!air){
  const bob=Math.abs(Math.sin(ph))*2.6*amp,sw=Math.sin(ph);
  ps.hip[2]=45-bob*1+br*.45*(1-amp)-run*1.6;ps.hip[1]=sw*1.7*amp+Math.sin(t*.9)*1.1*(1-amp);
  const dx=rg.sp>5?rg.lf/rg.sp:0,dy=rg.sp>5?rg.lr/rg.sp:0,st=16*amp,lf=9*amp;
  for(let i=0;i<2;i++){const th=ph+(i?Math.PI:0),s=Math.sin(th),c=Math.cos(th),f=i?ps.fL:ps.fR,side=i?-1:1;
   f[0]=dx*st*s;f[1]=side*7.5+dy*st*s+(side*1.3*amp);f[2]=4+lf*Math.max(0,c)}
  ps.lean=.04+run*.1+br*.012;ps.twist=-sw*.2*amp;ps.roll=Math.sin(t*.9)*.018*(1-amp)+sw*.04*amp;
  ps.hy=Math.sin(t*.6)*.22*(1-amp)+rg.lead*.5;ps.hp=Math.sin(t*.8)*.04;
  /* free arm swings, the weapon arm sways softly */
  const fs=sw*.62*amp;
  if(!ps.twin&&!ps.grip2){ps.wL=hd([Math.sin(fs)*.95,-.3,-Math.cos(fs)],.9)}
  else if(ps.twin){ps.wL=hv(-32-fs*10,-48+Math.cos(ph)*8*amp,.55,-22,24);ps.wR=hv(32+fs*10,-48-Math.cos(ph)*8*amp,.55,22,24)}
  if(wt==='Sword'){ps.wR[1]=ps.wR[1];ps.wR=hv(24+sw*4*amp,-42+bob*2,.6+sw*.03,10,52+br*2)}
  /* idle: relaxed breathing and, after a few seconds, the weapon rests on the shoulder */
  const rest=sstep(3.4,4.2,rg.idle);
  if(rest>0&&!ps.twin){const sh=hv(-4,80,.5,-120,38);ps.wR=ps.wR.map((v,i)=>v+(sh[i]-v)*rest);ps.lean-=.04*rest;ps.hip[2]-=1.2*rest;ps.hy+=.3*rest}
  if(P.dtT>0){ps.hip[2]-=1;ps.lean+=.06}
 }else{
  /* air: tucked legs going up, stretched coming down */
  const up=clamp(P.vz/430,-1,1),jt=rg.jumpT;
  ps.hip[2]=45;ps.lean=.1+(up<0?.06:0);ps.twist=0;
  ps.fR=[-8+up*3,7.5,4+(up>0?19:4)];ps.fL=[10-up*2,-7.5,4+(up>0?9:-2)];
  ps.hip[2]+=up>0?0:3;
  ps.wL=hv(-60,18,.9);if(!ps.twin&&!ps.grip2)ps.wL=hv(-55,26+up*10,.95);
  ps.hy=0;ps.hp=up*.1;
 }
 if(rg.land>0){const l=rg.land/.3;ps.hip[2]-=9*l;ps.lean+=.25*l;ps.fR[0]-=4*l;ps.fL[0]+=5*l;ps.fR[2]=4;ps.fL[2]=4;ps.sqy=1-.07*l;ps.sqx=1+.05*l}
 if(rg.flip>0)ps.flip=(1-rg.flip/.46)*Math.PI*2;
 if(rg.hurt>0){const h=rg.hurt/.4;ps.lean-=.45*h;ps.hip[2]-=3*h;ps.hy-=.3*h;ps.wR=hv(40,60,.8,70,20);ps.wL=hv(-70,60,.8);ps.twist+=.3*h}
 return ps}

/* ---------- solve the skeleton ---------- */
function solveRig(ps,wt){
 const R={ps},hip=ps.hip;
 const sl=Math.sin(ps.lean),cl=Math.cos(ps.lean),sr=Math.sin(ps.roll),cr=Math.cos(ps.roll);
 const s=vnrm([sl*cr,sr,cl*cr]);
 const ct=Math.cos(ps.twist),st=Math.sin(ps.twist),rt=vnrm([-st,ct,-sr*.9]),ft=vnrm(vcross(rt,s));
 const hw=-ps.twist*.45,rh=[-Math.sin(hw),Math.cos(hw),0],fh=[Math.cos(hw),Math.sin(hw),0];
 R.hip=hip;R.s=s;R.rt=rt;R.ft=ft;R.rh=rh;R.fh=fh;
 R.W=vadd(hip,vmul(s,9));R.Cs=vadd(hip,vmul(s,33));R.neck=vadd(hip,vmul(s,38));
 R.sR=vadd(vadd(hip,vmul(s,32)),vmul(rt,14.5));R.sL=vsub(vadd(hip,vmul(s,32)),vmul(rt,14.5));
 /* head frame */
 const hy=ps.hy+ps.twist*.6,hp=ps.hp-ps.lean*.5,chp=Math.cos(hp);
 const hf=[chp*Math.cos(hy),chp*Math.sin(hy),Math.sin(hp)],hr=vnrm([-Math.sin(hy),Math.cos(hy),0]),hu=vcross(hf,hr);
 R.hf=hf;R.hr=hr;R.hu=hu;R.hc=vadd(vadd(R.neck,vmul(s,5)),vmul(hu,8.5));
 /* arms */
 const wR=ps.wR,dR=vnrm([wR[0],wR[1],wR[2]]),bR=vnrm([wR[4],wR[5],wR[6]]);
 R.handR=vadd(R.sR,vmul(dR,Math.max(.12,wR[3])*ARM));R.bR=bR;
 const polR=[-.25,.9,-.55],polL=[-.25,-.9,-.55];
 let handL;
 if(ps.grip2){handL=vadd(R.handR,vmul(bR,ps.gap));R.bL=bR}
 else{const wL=ps.wL,dL=vnrm([wL[0],wL[1],wL[2]]);handL=vadd(R.sL,vmul(dL,Math.max(.12,wL[3])*ARM));R.bL=vnrm([wL[4],wL[5],wL[6]])}
 R.handL=handL;
 const aR=ik2(R.sR,R.handR,17,17,polR),aL=ik2(R.sL,handL,17,17,polL);
 R.elR=aR.mid;R.hR=aR.end;R.elL=aL.mid;R.hL=aL.end;
 /* legs */
 const hjR=vadd(hip,vadd(vmul(rh,7.5),[0,0,-2])),hjL=vsub(vadd(hip,[0,0,-2]),vmul(rh,7.5));
 const lR=ik2(hjR,ps.fR,LEG1,LEG2,[1,.18,.12]),lL=ik2(hjL,ps.fL,LEG1,LEG2,[1,-.18,.12]);
 R.hjR=hjR;R.hjL=hjL;R.knR=lR.mid;R.anR=lR.end;R.knL=lL.mid;R.anL=lL.end;
 R.fwdR=fh;
 /* weapon */
 const len=WLEN[wt],back=WBACK[wt];
 R.w={o:vsub(R.hR,vmul(R.bR,back)),tip:vadd(R.hR,vmul(R.bR,len)),dir:R.bR,len,back};
 if(ps.twin){R.wl={o:vsub(R.hL,vmul(R.bL,back)),tip:vadd(R.hL,vmul(R.bL,len)),dir:R.bL,len,back}}
 const eh=ps.eh,e0=vsub(eh,vmul(R.bR,vdot(eh,R.bR)));R.w.edge=vlen(e0)>.05?vnrm(e0):vnrm(vcross(R.bR,[0,0,1]));
 /* whole-body flip about the hips (double jump somersault) */
 if(ps.flip){const c=Math.cos(ps.flip),sn=Math.sin(ps.flip),piv=[hip[0],hip[1],hip[2]-2];
  const xf=p=>{const a=p[0]-piv[0],b=p[1]-piv[1],z=p[2]-piv[2];return[piv[0]+a*c+z*sn,piv[1]+b,piv[2]-a*sn+z*c]},
   xv=v=>[v[0]*c+v[2]*sn,v[1],-v[0]*sn+v[2]*c];
  for(const k of['W','Cs','neck','sR','sL','hc','handR','handL','elR','hR','elL','hL','hjR','hjL','knR','anR','knL','anL','hip'])R[k]=xf(R[k]);
  for(const k of['s','rt','ft','hf','hr','hu','bR','bL'])R[k]=xv(R[k]);
  R.w={o:xf(R.w.o),tip:xf(R.w.tip),dir:xv(R.w.dir),len,back,edge:xv(R.w.edge)};if(R.wl)R.wl={o:xf(R.wl.o),tip:xf(R.wl.tip),dir:xv(R.wl.dir),len,back}}
 return R}
