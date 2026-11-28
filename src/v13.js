/* ====================================================================
   v13 - lock-on keeps your facing, 3D regular demons
   ==================================================================== */

/* ---------- lock-on with no enemy: hold the lock button and the hero keeps
   facing the same way (strafing), so forward / back skill inputs work anywhere ---------- */
{const _plk=player;player=function(dt,inp){
 const free=inp&&inp.r1&&!(WP&&WP.oc)&&!(P.lock&&!P.lock.dead);
 if(free){if(!P.hfOn){P.hfOn=1;P.hfx=P.fx;P.hfy=P.fy}}else P.hfOn=0;
 _plk(dt,inp);
 if(free&&P.hfOn&&!sk&&!(P.dashT>0)){P.fx=P.hfx;P.fy=P.hfy}}}

/* ---------- 3D demons ---------- */
const M3D={};
/* cheap toon ball for small enemies (no gradient: fast on tablets) */
function ballT(x,y,r,c1,c2,hi){if(!(r>0))return;ctx.fillStyle=OUT3;ctx.beginPath();ctx.arc(x,y,r+1.3,0,7);ctx.fill();ctx.fillStyle=c2;ctx.beginPath();ctx.arc(x,y,r,0,7);ctx.fill();
 ctx.fillStyle=c1;ctx.beginPath();ctx.arc(x-r*.16,y-r*.2,r*.78,0,7);ctx.fill();if(hi!==false){ctx.fillStyle='rgba(255,255,255,.4)';ctx.beginPath();ctx.ellipse(x-r*.38,y-r*.45,r*.26,r*.17,-.5,0,7);ctx.fill()}}
function eyeG(x,y,r,c){ctx.fillStyle=c;ctx.beginPath();ctx.arc(x,y,r*1.9,0,7);ctx.globalAlpha*=.35;ctx.fill();ctx.globalAlpha/=.35;ctx.beginPath();ctx.arc(x,y,r,0,7);ctx.fill();ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(x,y,r*.4,0,7);ctx.fill()}
function m3Face(e){const T=tgt(e);let want=Math.atan2(T.y-e.y,T.x-e.x);if(e.st==='lunge'&&(e.dx||e.dy))want=Math.atan2(e.dy,e.dx);
 if(typeof e.yw!=='number'||!isFinite(e.yw))e.yw=want;e.yw+=angd(want,e.yw)*.18;
 const mv=Math.hypot(e.x-(e.mx3===undefined?e.x:e.mx3),e.y-(e.my3===undefined?e.y:e.my3));e.mx3=e.x;e.my3=e.y;e.sp3=(e.sp3||0)*.8+Math.min(8,mv)*.2;e.ph3=(e.ph3||0)+e.sp3*.12}
function m3V(e,z){const p=pj(e.x,e.y),sc=e.elite?1.15:1,y0=e.yw||0;return{x:p.x,y:p.y,ps:p.s,k:p.s*sc,yaw:y0+angd(Math.PI/2,y0)*.25,z:z||0,wy:e.y,bs:sc}}
function m3Draw(V,parts){const P3=v=>b3S(V,v);parts.sort((a,b)=>b3D(V,a.v)-b3D(V,b.v));for(const o of parts)o.f(P3)}

M3D.imp=function(e,w){
 const c1=w?'#fff':'#e04a62',c2=w?'#ddd':'#6a1024',bone=w?'#fff':'#eadfc4',wd_=e.st==='wind',lu=e.st==='lunge',ph=e.ph3||0,mv=Math.min(1,(e.sp3||0)/2.5);
 const V=m3V(e,0),hop=Math.abs(Math.sin(ph))*3*mv,K=V.k,P=[];
 for(const sd of[-1,1]){const g=Math.sin(ph+(sd>0?Math.PI:0))*7*mv;
  P.push({v:[g*.5,sd*6,10],f:S=>{tube(S([0,sd*6,22+hop]),S([3+g*.6,sd*7,11]),4.2*K,3.4*K,c2,null);tube(S([3+g*.6,sd*7,11]),S([g*1.2,sd*7,1]),3.4*K,2.6*K,c2,null);ballT(...S([g*1.2+3,sd*7,2]),3.2*K,c2,'#2a0610',false)}})}
 P.push({v:[-14,0,30],f:S=>{const t=Math.sin(time*6+e.x)*5;tube(S([-8,0,28+hop]),S([-22,t*.4,24]),3.2*K,2.4*K,c2,null);tube(S([-22,t*.4,24]),S([-32,t,40]),2.4*K,1.6*K,c2,null);spike3(S([-32,t,40]),S([-38,t*1.2,52]),6*K,bone)}});
 P.push({v:[0,0,34],f:S=>{const c=S([0,0,34+hop]);ballT(c[0],c[1],15*K,c1,c2);const b=S([7,0,31+hop]);ballT(b[0],b[1],8*K,w?'#fff':'#f08a8a',c1,false)}});
 for(const sd of[-1,1]){const raise=wd_?1:0,fw=lu?14:0,sw=Math.sin(ph+(sd>0?0:Math.PI))*5*mv;
  P.push({v:[4,sd*16,36],f:S=>{const sh=S([2,sd*12,43+hop]),el=S([4+fw*.5+sw,sd*18,32+raise*18+hop]),cl=S([12+fw+sw,sd*16,24+raise*36+hop]);tube(sh,el,3.6*K,3*K,c1,null);tube(el,cl,3*K,2.4*K,c1,null);
   for(let i=-1;i<=1;i++){const a=S([12+fw+sw,sd*16+i*2,24+raise*36+hop]),b=S([17+fw+sw,sd*16+i*2.5,20+raise*42+hop]);spike3(a,b,2.4*K,bone)}}})}
 P.push({v:[5,0,58],f:S=>{const h=S([4,0,57+hop]);ballT(h[0],h[1],12.5*K,c1,c2);
  for(const sd of[-1,1]){spike3(S([1,sd*7,64+hop]),S([-6,sd*13,84+hop]),7*K,bone)}}});
 P.push({v:[16,0,58],f:S=>{for(const sd of[-1,1]){const q=S([14,sd*4.5,59+hop]);eyeG(q[0],q[1],2.3*K,'#ffe14d')}const m1=S([15,-4,51+hop]),m2=S([15,4,51+hop]);ctx.strokeStyle='#fff';ctx.lineWidth=1.6*K;ctx.beginPath();ctx.moveTo(m1[0],m1[1]);ctx.lineTo(m2[0],m2[1]);ctx.stroke()}});
 m3Draw(V,P)};

M3D.brute=function(e,w){
 const c1=w?'#fff':'#b2574e',c2=w?'#ddd':'#3a1216',bone=w?'#fff':'#d9ccb0',up=e.st==='wind'?clamp(1-e.tm/.8,0,1):0,sl=e.st==='slam'?1:0,ph=e.ph3||0,mv=Math.min(1,(e.sp3||0)/1.6);
 const V=m3V(e,0),K=V.k,P=[],bob=Math.abs(Math.sin(ph))*3*mv;
 for(const sd of[-1,1]){const g=Math.sin(ph+(sd>0?Math.PI:0))*9*mv;P.push({v:[g*.5,sd*13,14],f:S=>{tube(S([0,sd*12,34+bob]),S([4+g*.5,sd*14,16]),9*K,7*K,c2,null);tube(S([4+g*.5,sd*14,16]),S([g,sd*14,2]),7*K,6.5*K,c2,null);ballT(...S([g+4,sd*14,4]),7*K,c2,'#1a0608',false)}})}
 P.push({v:[0,0,56],f:S=>{const c=S([0,0,56+bob]);ballT(c[0],c[1],30*K,c1,c2);
  ctx.save();ctx.strokeStyle=w?'#fff':'#ff8a2c';ctx.lineWidth=2.6*K;ctx.globalAlpha*=.9;const L=[[24,-8,70],[28,-2,60],[25,-9,48],null,[24,9,68],[28,3,58]];ctx.beginPath();let pen=false;for(const v of L){if(!v){pen=false;continue}const q=S([v[0],v[1],v[2]+bob]);if(pen)ctx.lineTo(q[0],q[1]);else ctx.moveTo(q[0],q[1]);pen=true}ctx.stroke();ctx.restore()}});
 for(const sd of[-1,1]){const fz=20+up*70-sl*14,fa=8+up*6+sl*10;
  P.push({v:[0,sd*32,70],f:S=>{const sh=S([0,sd*30,78+bob]);ballT(sh[0],sh[1],14*K,c1,c2);spike3(S([-2,sd*34,88+bob]),S([-8,sd*44,112+bob]),9*K,bone);spike3(S([4,sd*26,88+bob]),S([4,sd*28,114+bob]),9*K,bone)}});
  P.push({v:[fa,sd*40,40],f:S=>{const el=S([4,sd*40,54+up*30+bob]),fi=S([fa,sd*42,fz+bob]);tube(S([0,sd*32,72+bob]),el,9*K,8*K,c1,null);tube(el,fi,8*K,7*K,c1,null);ballT(fi[0],fi[1],12*K,c1,c2)}})}
 P.push({v:[8,0,94],f:S=>{const h=S([8,0,94+bob]);ballT(h[0],h[1],12*K,c1,c2);for(const sd of[-1,1])spike3(S([6,sd*8,102+bob]),S([0,sd*20,118+bob]),8*K,bone)}});
 P.push({v:[20,0,95],f:S=>{for(const sd of[-1,1]){const q=S([18,sd*5,96+bob]);eyeG(q[0],q[1],2.6*K,'#ffb347')}}});
 m3Draw(V,P)};

M3D.archer=function(e,w){
 const c1=w?'#fff':'#9db4ea',c2=w?'#ddd':'#26305a',bone=w?'#fff':'#e6ecf5',hov=16+Math.sin(time*3+e.x)*4,dr=e.st==='wind'?clamp(1-e.tm/.8,0,1):0;
 const V=m3V(e,hov),K=V.k,P=[];
 P.push({v:[0,0,30],f:S=>{const top=S([0,0,58]),bot=S([-2,0,6]);ctx.save();ctx.globalAlpha*=.92;tube(bot,top,15*K,10*K,c2,c1);ctx.restore();
  for(let i=0;i<5;i++){const a=i/5*6.283+time*2,b=S([Math.cos(a)*12-2,Math.sin(a)*12,8]),c=S([Math.cos(a)*15-4,Math.sin(a)*15,-8-Math.sin(time*5+i)*4]);spike3(b,c,7*K,c2)}}});
 P.push({v:[2,0,70],f:S=>{const h=S([0,0,70]);ballT(h[0],h[1],12*K,c1,c2);const f=S([7,0,69]);ctx.fillStyle='#05060c';ctx.beginPath();ctx.ellipse(f[0],f[1],7*K,8*K,0,0,7);ctx.fill();
  for(const sd of[-1,1]){const q=S([12,sd*3.5,71]);eyeG(q[0],q[1],1.8*K,'#7fe0ff')}}});
 for(const sd of[-1,1])P.push({v:[10,sd*12,50],f:S=>{tube(S([0,sd*10,56]),S([14,sd*(sd<0?6:12),48-(sd>0?dr*4:0)]),3*K,2.4*K,c1,null)}});
 P.push({v:[18,0,50],f:S=>{const pts=[];for(let i=0;i<=8;i++){const a=(i/8-.5)*2.2;pts.push(S([16+Math.cos(a)*4,Math.sin(a)*22*.6,50+Math.sin(a)*22]))}ctx.strokeStyle=bone;ctx.lineWidth=2.6*K;ctx.beginPath();pts.forEach((q,i)=>i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1]));ctx.stroke();
  const s0=pts[0],s1=pts[8],mid=S([16-dr*14,0,50]);ctx.strokeStyle='rgba(220,240,255,.8)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(s0[0],s0[1]);ctx.lineTo(mid[0],mid[1]);ctx.lineTo(s1[0],s1[1]);ctx.stroke();
  if(dr>0){const a=S([16-dr*14,0,50]),b=S([40,0,50]);ctx.strokeStyle='#bfe8ff';ctx.lineWidth=2*K;ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke()}}});
 m3Draw(V,P)};

M3D.wisp=function(e,w){
 const c1=w?'#fff':'#c4b2ff',c2=w?'#ddd':'#3a2a7a',V=m3V(e,e.z||0),K=V.k,P=[],fl=Math.sin(time*26+e.x);
 for(const sd of[-1,1])P.push({v:[-2,sd*20,32],f:S=>{const r=S([2,sd*5,28]),a=S([8,sd*(30-Math.abs(fl)*8),30+fl*16]),b=S([-14,sd*(34-Math.abs(fl)*8),26+fl*14]),c=S([-10,sd*7,24]);
  ctx.save();ctx.globalAlpha*=.6;ctx.fillStyle=w?'#fff':'#9a86ff';ctx.beginPath();ctx.moveTo(r[0],r[1]);ctx.quadraticCurveTo(a[0],a[1],b[0],b[1]);ctx.lineTo(c[0],c[1]);ctx.closePath();ctx.fill();ctx.restore();ctx.strokeStyle=OUT3;ctx.lineWidth=1.2;ctx.stroke()}});
 P.push({v:[-10,0,22],f:S=>{tube(S([-4,0,24]),S([-16,0,16]),5*K,1.6*K,c2,null);spike3(S([-16,0,16]),S([-22,0,8]),4*K,'#ff5af0')}});
 P.push({v:[0,0,26],f:S=>{const c=S([0,0,26]);ballT(c[0],c[1],11*K,c1,c2)}});
 P.push({v:[9,0,28],f:S=>{for(const sd of[-1,1]){const q=S([9,sd*4,29]);eyeG(q[0],q[1],2.2*K,'#ff5af0')}}});
 m3Draw(V,P)};

{const _de13=drawEnemy;drawEnemy=function(e){
 const f=M3D[e.t];if(!f||e.st==='spawn')return _de13(e);
 const w=e.hit>0,p=pj(e.x,e.y),k=p.s;m3Face(e);
 wd(e.x,e.y,()=>{ctx.fillStyle='rgba(0,0,0,.5)';ctx.beginPath();ctx.ellipse(0,0,e.r*1.4,e.r*1.1,0,0,7);ctx.fill();
  if(e.st==='wind'&&e.t==='brute'){const q=clamp(1-e.tm/.8,0,1);ctx.fillStyle='rgba(255,50,70,'+(.1+q*.15)+')';ctx.beginPath();ctx.arc(0,0,92,0,7);ctx.fill();ctx.strokeStyle='rgba(255,90,100,.8)';ctx.lineWidth=2;ctx.stroke();ctx.fillStyle='rgba(255,50,70,.3)';ctx.beginPath();ctx.arc(0,0,92*q,0,7);ctx.fill()}});
 if(e.elite){const g=ctx.createRadialGradient(p.x,p.y-40*k,5,p.x,p.y-40*k,70*k);g.addColorStop(0,'rgba(255,190,60,.5)');g.addColorStop(1,'rgba(255,190,60,0)');ctx.fillStyle=g;ctx.fillRect(p.x-80*k,p.y-120*k,160*k,160*k)}
 ctx.save();try{f(e,w)}finally{ctx.restore()}
 if(e.t==='brute'){ctx.fillStyle='#000';ctx.fillRect(p.x-24*k,p.y-134*k,48*k,6);ctx.fillStyle='#ff3b4f';ctx.fillRect(p.x-23*k,p.y-133*k,46*k*Math.max(0,e.hp)/e.mx,4)}
 if(e.st==='wind'&&e.t!=='brute')T('!',p.x,p.y-(e.t==='imp'?100:118)*k-(e.t==='wisp'?(e.z||0)*k:0),24,'#ffe14d')}}
