/* ====================================================================
   v22 GAUNTLET - an endless arena mode, enraged bosses, and the last two
   flat bosses become 3D models (every boss is 3D now).
   - Title menu: GAUNTLET. One arena, wave after wave, more and tougher
     demons each round, a boss every 5th wave, and the arena changes realm
     after every boss. Your best wave is kept.
   - Bosses ENRAGE below a third of their health: a roar, a shockwave,
     a red burning aura, faster attacks.
   - 3D Watcher: a floating eyeball with a turning iris, veins, a ring of
     runes, orbiting eyelets and hanging tendrils.
   - 3D Hollow Duelist: an armored knight with a horned helm, glowing
     visor, pauldrons, a torn cape and a long sword he raises to strike.
   ==================================================================== */
const GA={on:false,wave:0,next:0,best:0,R:null,kills:0};
try{GA.best=+localStorage.getItem('hh_gauntlet')||0}catch(e){}
function gaSaveBest(){if(GA.wave>GA.best){GA.best=GA.wave;try{localStorage.setItem('hh_gauntlet',String(GA.best))}catch(e){}}}

/* ---------- title menu entry ---------- */
{const _ti22=tItems;tItems=function(){const L=_ti22();L.splice(3,0,['GAUNTLET','Endless waves in one arena. A boss every 5th wave. Best: wave '+GA.best+'.']);return L}}
{const _ta22=tAct;tAct=function(i,dir){const it=tItems()[i];if(it&&it[0]==='GAUNTLET'){sfx(700,.06,'triangle',.06);gaStart();return}return _ta22(i,dir)}}

function gaStart(){GA.on=false;reset();gaBegin();state='play'}
function gaBegin(){GA.on=true;GA.wave=0;GA.next=1.2;GA.kills=0;
 let R=null;for(const row of world)for(const r of row)if(r.type==='fight'&&(!R||r.w>R.w))R=r;
 if(!R)return;GA.R=R;R.gauntlet=1;R.tablet=null;R.chestObj=null;R.secretObj=null;
 for(const q of PL){q.P.x=A.x1+120+q.i*40;q.P.y=(A.y1+A.y2)/2;q.P.z=0;q.P.vz=0;enterRoomFor(q,R)}
 banner={t:2.4,txt:'THE GAUNTLET'}}

/* the run restarts in the arena after a death; anything else ends the mode */
{const _rs22=reset;reset=function(){const keep=GA.on&&state==='over';GA.on=false;const r=_rs22.apply(this,arguments);if(keep)gaBegin();return r}}

/* the arena spawns its own waves */
{const _sp22=spawnRoom;spawnRoom=function(r){if(GA.on&&r===GA.R)return;return _sp22(r)}}
function gaWave(){const R=GA.R;if(!R||!R.B)return;useR(R);GA.wave++;const w=GA.wave,boss=w%5===0;
 R.th=Math.floor((w-1)/5)%4;R.cleared=0;
 const k=DIF.cnt*(1+.5*(PL.length-1)),sc=1+w*.07,L=[];
 const nI=Math.round((3+w*.9)*k*(boss?.35:1)),nA=Math.round(w/2.2*k*(boss?.4:1)),nB=Math.round(Math.max(0,w-2)/3*k*(boss?.3:1)),nW=Math.round(Math.max(0,w-3)/3.5*k*(boss?.3:1));
 for(let i=0;i<nI;i++)L.push('imp');for(let i=0;i<nA;i++)L.push('archer');for(let i=0;i<nB;i++)L.push('brute');for(let i=0;i<nW;i++)L.push('wisp');
 const live=PL.filter(q=>!q.P.dead).map(q=>q.P),far=(x,y)=>live.every(p=>Math.hypot(x-p.x,y-p.y)>230);
 L.slice(0,24).forEach((t,i)=>{let x,y,j=0;do{x=rnd(A.x1+40,A.x2-40);y=rnd(A.y1+40,A.y2-40)}while(!far(x,y)&&++j<30);const e=mk(t,x,y,.4+i*.08);e.hp=e.mx=Math.round(e.hp*sc);enemies.push(e)});
 if(boss){const b=mkBoss(Math.min(3,1+Math.floor(w/10)));b.hp=b.mx=Math.round(b.hp*(1+w*.04));enemies.push(b);banner={t:2.8,txt:'WAVE '+w+' - '+b.name.toUpperCase()}}
 else banner={t:1.8,txt:'WAVE '+w};
 sfx(220,.25,'sawtooth',.06);sfx(330,.25,'sawtooth',.05);try{odHit('boom',.2)}catch(e){}
 flushR()}
{const _rc22=roomClear;roomClear=function(){if(GA.on&&room===GA.R){room.cleared=1;
  if(GA.wave>0){gaSaveBest();for(const q of PL){if(q.room!==room)continue;if(q.P.dead){q.P.dead=0;q.P.hp=Math.ceil(q.P.max/2);q.P.inv=2;say(q.P.x,q.P.y-40,'REVIVED!','#7fe39a')}else q.P.hp=Math.min(q.P.max,q.P.hp+2)}
   say((A.x1+A.x2)/2,A.y1+120,'WAVE '+GA.wave+' CLEARED','#ffd36a');sfx(900,.2,'triangle',.07);
   if(GA.wave%5===0){/* a weapon chest after every boss */const c={x:(A.x1+A.x2)/2,y:(A.y1+A.y2)/2,w:genWeapon(Math.min(3,1+Math.floor(GA.wave/10))),open:0,z:0};room.chestObj=c}}
  GA.next=GA.wave>0?3:1.2;return}
 return _rc22.apply(this,arguments)}}
/* no leaving the arena */
{const _dm22=doMove;doMove=function(m){if(GA.on&&m.pl.room===GA.R)return;return _dm22(m)}}
{const _rt22=roomTitle;roomTitle=function(){if(GA.on&&room===GA.R)return 'THE GAUNTLET - WAVE '+GA.wave+'   (BEST '+GA.best+')';return _rt22()}}

/* ---------- per-frame: next wave, enrage ---------- */
{const _st22=step;step=function(dt){_st22(dt);if(state==='over'&&GA.on)gaSaveBest();if(state!=='play')return;
 if(GA.on&&GA.R&&GA.R.B&&GA.R.cleared){GA.next-=dt;if(GA.next<=0)gaWave()}
 const rooms=new Set(PL.map(q=>q.room));for(const R of rooms){if(!R||!R.B)continue;const L=R===curR?enemies:R.B.enemies;
  for(const e of L){if(e.t!=='boss'||e.dead||e.enr||e.st==='spawn'||!(e.hp<e.mx*.33))continue;e.enr=1;e.sp*=1.18;
   const sr=curR;useR(R);rings.push({x:e.x,y:e.y,t:.8,m:.8,sc:320});rings.push({x:e.x,y:e.y,t:.5,m:.5,sc:180});burst(e.x,e.y,40,'#ff3030',380);shake=Math.max(shake,16);if(sr&&sr.B)useR(sr);
   sfx(70,.8,'sawtooth',.1);sfx(52,.9,'square',.06);try{odHit('boom',.3);odCine({slow:.3,dur:.6,zoom:1.15,lb:.5,at:e,lines:.4,pri:1,card:'ENRAGED',col:'#ff4040',cardT:1.2})}catch(_){}}}}}
/* enraged bosses recover from attacks faster */
{const _ak22=atkK;atkK=function(e,dt,d,ux,uy,p2){const r=_ak22(e,dt,d,ux,uy,p2);if(e.enr&&e.st==='chase'&&e.cd>0&&!e.cdE){e.cd*=.65;e.cdE=1}if(e.st==='atk')e.cdE=0;return r}}

/* red aura under and around an enraged boss */
{const _de22=drawEnemy;drawEnemy=function(e){
 if(e.t==='boss'&&e.enr&&!e.dead&&!e.hide&&e.st!=='spawn')try{const p=pj(e.x,e.y),k=p.s,r=(e.r+26)*k,pu=.6+.4*Math.sin(time*8);
  ctx.save();ctx.globalCompositeOperation='lighter';const g=ctx.createRadialGradient(p.x,p.y,r*.2,p.x,p.y,r*1.6);g.addColorStop(0,'rgba(255,40,30,'+(.35*pu)+')');g.addColorStop(1,'rgba(255,0,0,0)');ctx.fillStyle=g;ctx.beginPath();ctx.ellipse(p.x,p.y,r*1.6,r*.7,0,0,7);ctx.fill();
  for(let i=0;i<10;i++){const s=(time*.8+i*.1)%1,a=i*2.4,x=p.x+Math.cos(a)*r*.8*(1-s*.4),y=p.y-s*150*k;ctx.globalAlpha=(1-s);ctx.fillStyle=i%2?'#ff5030':'#ffb040';ctx.fillRect(x-2,y-2,4,4)}ctx.restore()}catch(_){}
 return _de22(e)}}

/* ---------- 3D WATCHER ---------- */
B3D.eye=function(e,w,C,V){if(e.hide)return;
 const z=58+Math.sin(time*2)*6,ch=e.st==='atk'?Math.min(1,e.at/.5):0,S=1.05,K=V.k*S,P3=v=>b3S(V,[v[0]*S,v[1]*S,v[2]*S]),DD=v=>b3D(V,[v[0]*S,v[1]*S,v[2]*S]),it=[],add=(v,f)=>it.push({d:DD(v),f});
 const flesh=w?'#fff':'#efe2dc',flesh2=w?'#ddd':'#9a6f86',gl=C.gl;
 /* tendrils hanging below */
 for(let i=0;i<8;i++){const a=i/8*6.283,bx=Math.cos(a)*22,by=Math.sin(a)*22,pts=[];for(let j=0;j<6;j++){const sw=Math.sin(time*2.5+i+j*.7)*j*2.4;pts.push([bx*(1+j*.08)+sw,by*(1+j*.08)+Math.cos(time*2+i+j)*j*1.5,z-26-j*10])}
  add([bx,by,z-50],()=>{for(let j=0;j<pts.length-1;j++)tube(P3(pts[j]),P3(pts[j+1]),(5-j*.7)*K,(4.3-j*.7)*K,w?'#fff':C.c3,w?'#fff':C.c1)})}
 /* rune ring: back half, then front half */
 const ring=(front)=>()=>{ctx.save();ctx.globalCompositeOperation='lighter';ctx.strokeStyle=gl;ctx.lineWidth=2.4*K;ctx.globalAlpha*=.75;
  for(let i=0;i<36;i++){const a=i/36*6.283+time*.7,b=a+6.283/36*.7,pa=[Math.cos(a)*74,Math.sin(a)*74,z+Math.sin(a+time)*8],pb=[Math.cos(b)*74,Math.sin(b)*74,z+Math.sin(b+time)*8];
   const fr=b3D(V,pa)>V.wy;if(fr!==front)continue;const A_=P3(pa),B_=P3(pb);ctx.beginPath();ctx.moveTo(A_[0],A_[1]);ctx.lineTo(B_[0],B_[1]);ctx.stroke();if(i%4===0){ctx.fillStyle=gl;ctx.fillRect(A_[0]-2*K,A_[1]-2*K,4*K,4*K)}}ctx.restore()};
 it.push({d:V.wy-.01,f:ring(false)});it.push({d:V.wy+40,f:ring(true)});
 /* orbiting eyelets */
 for(let i=0;i<5;i++){const a=time*1.4+i/5*6.283,v=[Math.cos(a)*64,Math.sin(a)*64,z-6+Math.sin(time*3+i)*6];
  add(v,()=>{const c=P3(v);ball(c[0],c[1],8*K,flesh,flesh2);const f=P3([v[0]+6,v[1],v[2]]);ctx.fillStyle=gl;ctx.beginPath();ctx.arc(c[0]+(f[0]-c[0])*.5,c[1]+(f[1]-c[1])*.5,3.4*K,0,7);ctx.fill();ctx.fillStyle='#0a0206';ctx.beginPath();ctx.arc(c[0]+(f[0]-c[0])*.55,c[1]+(f[1]-c[1])*.55,1.5*K,0,7);ctx.fill()})}
 /* the eye itself, with horns and a turning iris */
 add([0,0,z],()=>{const c=P3([0,0,z]),R=44*K;
  for(const sd of[-1,1])spike3(P3([-18,sd*24,z+30]),P3([-40,sd*34,z+62]),12*K,C.bone);
  ball(c[0],c[1],R,flesh,flesh2,w?'#fff':'#fff8f4');
  /* iris: on the side of the ball the eye looks toward */
  const f=P3([44,0,z]),dx=f[0]-c[0],dy=f[1]-c[1],dl=Math.hypot(dx,dy)||1,ux=dx/dl,uy=dy/dl,vis=Math.min(1,dl/R+.25),ix=c[0]+dx*.7,iy=c[1]+dy*.7,ir=(22+ch*5)*K;
  ctx.save();ctx.beginPath();ctx.arc(c[0],c[1],R,0,7);ctx.clip();
  ctx.strokeStyle='rgba(190,30,50,.55)';ctx.lineWidth=1.4*K;for(let i=0;i<9;i++){const a=i/9*6.283+.3;ctx.beginPath();ctx.moveTo(c[0]-ux*R*.6+Math.cos(a)*R*.9,c[1]-uy*R*.6+Math.sin(a)*R*.9);ctx.quadraticCurveTo(c[0]+Math.cos(a+.4)*R*.6,c[1]+Math.sin(a+.4)*R*.6,ix+Math.cos(a)*ir,iy+Math.sin(a)*ir);ctx.stroke()}
  ctx.translate(ix,iy);ctx.rotate(Math.atan2(uy,ux));ctx.scale(Math.max(.35,1-vis*.55+.45*(1-vis)),1);
  const g=ctx.createRadialGradient(0,0,ir*.2,0,0,ir);g.addColorStop(0,w?'#fff':'#fff6a0');g.addColorStop(.45,gl);g.addColorStop(1,w?'#ddd':C.c2);ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,ir,0,7);ctx.fill();
  ctx.fillStyle='#0a0206';ctx.beginPath();ctx.ellipse(0,0,ir*.22*(1-ch*.5),ir*(.7+ch*.2),0,0,7);ctx.fill();ctx.fillStyle='rgba(255,255,255,.85)';ctx.beginPath();ctx.arc(-ir*.35,-ir*.4,ir*.18,0,7);ctx.fill();ctx.restore();
  /* eyelids */
  ctx.save();ctx.strokeStyle=w?'#ddd':C.c2;ctx.lineWidth=5*K;ctx.beginPath();ctx.arc(c[0],c[1],R*.98,-2.6,-.55);ctx.stroke();ctx.restore();
  if(ch>0){ctx.save();ctx.globalCompositeOperation='lighter';const g2=ctx.createRadialGradient(ix,iy,0,ix,iy,ir*2.4);g2.addColorStop(0,'rgba(255,255,220,'+(.6*ch)+')');g2.addColorStop(1,'rgba(255,80,80,0)');ctx.fillStyle=g2;ctx.beginPath();ctx.arc(ix,iy,ir*2.4,0,7);ctx.fill();ctx.restore()}});
 drawItems(it)};

/* ---------- 3D HOLLOW DUELIST ---------- */
B3D.knight=function(e,w,C,V){if(e.hide)return;
 const S=1.0,K=V.k*S,P3=v=>b3S(V,[v[0]*S,v[1]*S,v[2]*S]),DD=v=>b3D(V,[v[0]*S,v[1]*S,v[2]*S]),it=[],add=(v,f)=>it.push({d:DD(v),f});
 const steel=w?'#fff':'#b6c0d0',steel2=w?'#ddd':'#4a5468',dark=w?'#ddd':'#1e2432',cape=w?'#fff':C.c1,cape2=w?'#ddd':C.c2,gl=C.gl;
 const mv=Math.min(1,(e.spd3||0)/50),ph=(e.wk3||0)*9,br=Math.sin(time*2.6)*1.2,atk=e.st==='atk',rise=atk&&(e.cur==='blade'||e.cur==='guard'||e.cur==='leap')?Math.min(1,e.at/.35):0,dash=atk&&(e.cur==='dashes'||e.cur==='blink')?1:0,lean=dash*10;
 /* legs */
 for(const sd of[-1,1]){const g=ph+(sd>0?0:Math.PI),sw=Math.sin(g)*12*mv,lf=Math.max(0,Math.cos(g))*8*mv;const hip=[lean*.3,sd*9,48+br],kn=[6+sw*.6+lean*.2,sd*10,25+lf],ft=[sw,sd*10,lf];
  add([2,sd*10,24],()=>{tube(P3(hip),P3(kn),7*K,6*K,steel2,steel);tube(P3(kn),P3(ft),6*K,4.5*K,steel2,steel);const k_=P3(kn);ball(k_[0],k_[1],4.6*K,steel,dark);const f=P3(ft),f2=P3([ft[0]+9,ft[1],ft[2]+1]);tube(f,f2,4.6*K,3.6*K,dark,steel)})}
 /* torn cape behind */
 add([-14,0,50],()=>{const pts=[];const n=7;for(let i=0;i<=n;i++){const t=i/n,y=(t-.5)*36;pts.push([-8,y*.8,90+br])}for(let i=n;i>=0;i--){const t=i/n,y=(t-.5)*44,fl=Math.sin(time*4+i*1.3)*5-dash*16;pts.push([-22+fl-mv*8,y,14+(i%2)*9+Math.sin(time*5+i)*3])}
  const p=pts.map(P3);const g=ctx.createLinearGradient(p[0][0],p[0][1],p[p.length-1][0],p[p.length-1][1]+30);g.addColorStop(0,cape);g.addColorStop(1,cape2);polyF(p,g)});
 /* body */
 add([0,0,56],()=>{const c=P3([lean*.4,0,56+br]);ball(c[0],c[1],12*K,dark,'#0a0c12')});
 add([4,0,74],()=>{const c=P3([2+lean*.6,0,74+br]);ball(c[0],c[1],18*K,steel,steel2,w?'#fff':'#eef4ff');
  const a=P3([16+lean*.6,0,82+br]),b=P3([18+lean*.6,0,64+br]);ctx.strokeStyle=cape;ctx.lineWidth=4*K;ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke();const r=P3([18+lean*.6,0,76+br]);glow3(r[0],r[1],2.6*K,gl)});
 /* off arm (left) */
 {const sh=[2+lean*.6,-17,86+br],el=[10,-20,68+br],hd=[16,-16,56+br];add([8,-19,70],()=>{tube(P3(sh),P3(el),5*K,4.4*K,steel2,steel);tube(P3(el),P3(hd),4.4*K,3.6*K,steel2,steel);const h=P3(hd);ball(h[0],h[1],4*K,dark,'#000')})}
 /* sword arm (right): raised for big strikes, forward on dashes */
 const sh=[2+lean*.6,17,86+br],el=rise?[6,22,108]:[12+lean*.5,22,68+br],hd=rise?[14,16,124]:[24+lean,18,64+br+dash*6];
 const tipDir=rise?[.35,-.1,1]:[1,-.05,dash?0:.12],L=74,tip=[hd[0]+tipDir[0]*L,hd[1]+tipDir[1]*L,hd[2]+tipDir[2]*L];
 add(rise?[4,20,90]:[24,20,70],()=>{tube(P3(sh),P3(el),5*K,4.4*K,steel2,steel);tube(P3(el),P3(hd),4.4*K,3.6*K,steel2,steel);
  const h=P3(hd),gA=P3([hd[0]-tipDir[2]*0+0,hd[1]-9,hd[2]]),gB=P3([hd[0],hd[1]+9,hd[2]]),pm=P3([hd[0]-tipDir[0]*12,hd[1]-tipDir[1]*12,hd[2]-tipDir[2]*12]),t=P3(tip),b0=P3([hd[0]+tipDir[0]*6,hd[1]+tipDir[1]*6,hd[2]+tipDir[2]*6]);
  tube(pm,h,2.4*K,2.4*K,dark);tube(gA,gB,2.2*K,2.2*K,C.bone);
  const dx=t[0]-b0[0],dy=t[1]-b0[1],dl=Math.hypot(dx,dy)||1,nx=-dy/dl*3.4*K,ny=dx/dl*3.4*K;ctx.fillStyle=w?'#fff':'#eaf2ff';ctx.beginPath();ctx.moveTo(b0[0]+nx,b0[1]+ny);ctx.lineTo(t[0],t[1]);ctx.lineTo(b0[0]-nx,b0[1]-ny);ctx.closePath();ctx.fill();ctx.lineWidth=1.4;ctx.strokeStyle=OUT3;ctx.stroke();
  ctx.save();ctx.globalCompositeOperation='lighter';ctx.strokeStyle=gl;ctx.lineWidth=1.6*K;ctx.shadowColor=gl;ctx.shadowBlur=10;ctx.beginPath();ctx.moveTo(b0[0],b0[1]);ctx.lineTo(b0[0]+dx*.85,b0[1]+dy*.85);ctx.stroke();ctx.restore();ball(h[0],h[1],4*K,dark,'#000')});
 /* pauldrons */
 for(const sd of[-1,1])add([2,sd*18,88],()=>{const c=P3([2+lean*.6,sd*18,88+br]);ball(c[0],c[1],10*K,steel,steel2,w?'#fff':'#f4f8ff');spike3(P3([2+lean*.6,sd*22,94+br]),P3([-4+lean*.6,sd*30,108+br]),5*K,C.bone)});
 /* helm with a visor slit, glowing eyes and horns */
 add([6,0,104],()=>{const c=P3([4+lean*.8,0,104+br]);ball(c[0],c[1],12*K,steel,steel2,w?'#fff':'#ffffff');
  const v1=P3([14+lean*.8,-6,104+br]),v2=P3([14+lean*.8,6,104+br]);ctx.strokeStyle='#05060a';ctx.lineWidth=3.2*K;ctx.beginPath();ctx.moveTo(v1[0],v1[1]);ctx.lineTo(v2[0],v2[1]);ctx.stroke();
  for(const sd of[-1,1]){const ey=P3([14+lean*.8,sd*3.4,104+br]);glow3(ey[0],ey[1],1.8*K,gl);spike3(P3([2+lean*.8,sd*9,112+br]),P3([-12+lean*.8,sd*16,130+br]),5*K,cape)}});
 /* guard stance: a shimmering barrier */
 if(e.ghost>0&&!w)it.push({d:V.wy+60,f:()=>{const c=P3([8,0,70]);ctx.save();ctx.strokeStyle='rgba(159,208,255,.8)';ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(c[0],c[1],46*K,70*K,0,0,7);ctx.stroke();ctx.fillStyle='rgba(159,208,255,.12)';ctx.fill();ctx.restore()}});
 drawItems(it)};

/* ---------- game over screen in the gauntlet ---------- */
{const _rn22=render;render=function(){_rn22();if(state==='over'&&GA.on){try{ctx.save();ctx.setTransform(1,0,0,1,0,0);T('GAUNTLET - REACHED WAVE '+GA.wave,W/2,400,22,'#ffd36a');T('BEST: WAVE '+GA.best,W/2,426,16,'#ffd0d8');ctx.restore()}catch(e){}}}}
