/* ====================================================================
   v10 PART 5 - combat: a different move set for every weapon, taunts,
   weapon skills, and the Rift Cut that carries the hero through the foes
   ==================================================================== */
const MVH={
 Sword:[[{sh:'arc',rc:1,ang:1.25,dm:1,kb:280}],[{sh:'arc',rc:1,ang:1.25,dm:1,kb:280}],[{sh:'arc',rc:1.18,all:1,dm:2,kb:460}]],
 Greatsword:[[{sh:'arc',rc:1.1,ang:1,dm:1.05,kb:380,shk:5}],[{sh:'arc',rc:1.2,ang:1.9,dm:1.1,kb:400,shk:6}],[{sh:'circ',off:62,r:98,dm:2.2,kb:540,shk:16,slam:1}]],
 'Twin Blades':[[{sh:'arc',rc:.95,ang:1.1,dm:1,kb:200}],[{sh:'arc',rc:.95,ang:1.1,dm:1,kb:200}],[{sh:'arc',rc:1.1,ang:1.6,dm:1,kb:240,at:0},{sh:'arc',rc:1.1,ang:1.6,dm:1.1,kb:400,at:.07}]],
 Spear:[[{sh:'line',rc:1,w:12,dm:1,kb:300}],[{sh:'line',rc:1.08,w:14,dm:1.05,kb:320}],[{sh:'line',rc:1.55,w:17,dm:2,kb:540}]],
 Scythe:[[{sh:'arc',rc:1,ang:1.9,dm:1,kb:240}],[{sh:'arc',rc:1,ang:1.9,dm:1,kb:240}],[{sh:'arc',rc:1.12,all:1,dm:.8,kb:-150,at:0},{sh:'arc',rc:1.12,all:1,dm:.8,kb:-150,at:.15},{sh:'arc',rc:1.2,all:1,dm:1.3,kb:480,at:.3}]]};
const LUN={Sword:[320,320,180],Greatsword:[220,170,120],'Twin Blades':[250,250,430],Spear:[330,360,640],Scythe:[200,200,60]};
const SWSFX={Sword:[[260,'sawtooth'],[300,'sawtooth'],[170,'sawtooth']],Greatsword:[[110,'sawtooth'],[100,'sawtooth'],[70,'square']],'Twin Blades':[[520,'triangle'],[560,'triangle'],[380,'sawtooth']],Spear:[[420,'square'],[460,'square'],[300,'sawtooth']],Scythe:[[200,'triangle'],[180,'triangle'],[140,'sawtooth']]};
function queueHit(t,f){(P.hq||(P.hq=[])).push({t,f})}
function hitCut(e){const p=pj(e.x,e.y),y0=p.y-36*p.s-(e.fly?e.z*p.s:0),a=Math.atan2(P.fy*VS,P.fx)+Math.PI/2+rnd(-.8,.8),L=rnd(34,58)*p.s;
 cuts.push({x1:p.x-Math.cos(a)*L,y1:y0-Math.sin(a)*L,x2:p.x+Math.cos(a)*L,y2:y0+Math.sin(a)*L,w:2.4,t:.22,m:.22,d:0})}
/* one hit of a weapon move: shape 'arc' (sweep), 'line' (thrust) or 'circ' (area slam) */
function meleeHit(o,m){
 const reach=68*WP.rc*(o.rc||1);let n=0;
 for(const e of enemies){
  if(e.st==='spawn'||e.dead)continue;if(e.fly&&!(P.z>22||e.z<30))continue;
  const dx=e.x-P.x,dy=e.y-P.y,d=Math.hypot(dx,dy)||1,fw=dx*P.fx+dy*P.fy,lat=Math.abs(dx*P.fy-dy*P.fx);let ok;
  if(o.sh==='arc')ok=d<reach+e.r&&(o.all||Math.abs(Math.atan2(P.fx*dy-P.fy*dx,P.fx*dx+P.fy*dy))<o.ang*WP.ar||d<e.r+24);
  else if(o.sh==='line')ok=fw>-e.r*.3&&fw<reach+e.r&&lat<e.r+o.w;
  else ok=Math.hypot(e.x-(P.x+P.fx*o.off),e.y-(P.y+P.fy*o.off))<o.r+e.r;
  if(!ok)continue;n++;const sg=o.kb<0?-1:1;
  dmg(e,o.dm*m,sg*dx/d,sg*dy/d,Math.abs(o.kb));if(o.dm>=.7)hitCut(e)}
 if(o.sh!=='circ')for(const b of ebul)if(Math.hypot(b.x-P.x,b.y-P.y)<reach+14){b.life=0;burst(b.x,b.y,6,'#9fd0ff');gain(3,3);say(b.x,b.y-10,'DEFLECT','#9fd0ff');sfx(1100,.06,'triangle')}
 if(o.shk)shake=Math.max(shake,o.shk);
 if(o.slam){const cx=P.x+P.fx*o.off,cy=P.y+P.fy*o.off;crackRing(cx,cy,130);burst(cx,cy,26,'#ffb15a',320);sfx(60,.35,'sawtooth',.14);sfx(120,.2,'square',.08);hitstop=Math.max(hitstop,.06)}
 return n}

/* ---------- the basic attack: each weapon has its own three-step combo ---------- */
function swingSword(dtOn){
 const t=nearest(160);if(t){const d=dist(P,t)||1;P.fx=(t.x-P.x)/d;P.fy=(t.y-P.y)/d}
 const wt=wtype(WP),sp=MVT[wt];
 P.step=P.chain>0?(P.step+1)%3:0;const st=P.step,s=sp[st],ratio=clamp(WP.sp/((WT.find(w=>w.t===wt)||WT[0]).sp),.8,1.25);
 P.swing=P.swingMax=s[0]*ratio;P.atkCool=s[1]*ratio;P.chain=P.atkCool+.3;
 const air=P.z>gnd(P.x,P.y,P.z)+8;if(air)P.vz=Math.max(P.vz,110);
 P.lx=P.fx*LUN[wt][st]*(air?.5:1);P.ly=P.fy*LUN[wt][st]*(air?.5:1);
 const sf=SWSFX[wt][st];sfx(sf[0],.1,sf[1],.07);
 const m=(dtOn?2:1)*WP.dm*(Math.random()<WP.cr?2:1);
 for(const h of MVH[wt][st]){const o=h;queueHit(s[2]*P.swingMax+(h.at||0),()=>meleeHit(o,m))}}

/* ---------- taunt ---------- */
const TAUNT_LINES=['TAUNT!','COME ON!','IS THAT ALL?','TOO EASY','SHOW ME MORE','HA!'];
function tauntGain(){
 const near=enemies.some(e=>!e.dead&&e.st!=='spawn'&&dist(P,e)<260),f=Math.pow(.6,P.tn||0)*(near?1.4:1),a=Math.max(4,24*f);
 gain(a,6);P.tn=(P.tn||0)+1;P.tnT=7;
 say(P.x,P.y-86,TAUNT_LINES[Math.floor(rnd(0,TAUNT_LINES.length))]+(near?' +':''),'#ffd36a');
 rings.push({x:P.x,y:P.y,t:.55,m:.55,sc:130});burst(P.x,P.y,18,'#ffd36a',230);sfx(520,.08,'triangle',.07);sfx(780,.12,'triangle',.07)}
{const _pl10=player;player=function(dt,inp){
 P.tcd=(P.tcd||0)-dt;P.tnT=(P.tnT||0)-dt;if(P.tnT<=0)P.tn=0;
 if(P.hq&&P.hq.length){for(let i=P.hq.length-1;i>=0;i--){const h=P.hq[i];h.t-=dt;if(h.t<=0){P.hq.splice(i,1);h.f()}}}
 const g0=gnd(P.x,P.y,P.z);
 if(inp.taunt&&!sk&&!(P.tauntT>0)&&P.swing<=0&&P.dashT<=0&&!WP.oc&&P.tcd<=0&&P.z<=g0+2){P.tauntT=P.tauntMax=1.05;P.tauntG=0;P.tcd=.9;P.tauntHp=P.hp;P.lx=P.ly=0;sfx(300,.1,'sine',.05)}
 if(P.tauntT>0){
  P.tauntT-=dt;P.mv=0;const pr=1-P.tauntT/P.tauntMax;
  if(!P.tauntG&&pr>=.42){P.tauntG=1;tauntGain()}
  if(sk||P.hp<P.tauntHp-.01||P.z>g0+3||(pr>=.5&&(bufAtk>0||bufDash>0||inp.shoot)))P.tauntT=0;
  else{const i2=Object.assign({},inp,{mx:0,my:0,atk:false,dash:false,shoot:false,sk:null});const ba=bufAtk,bd=bufDash;bufAtk=0;bufDash=0;_pl10(dt,i2);if(pr<.5){bufAtk=ba;bufDash=bd}return}}
 _pl10(dt,inp);
 if(P.dashT>0)ghostPush(cur,.24)}}

/* ---------- weapon skills ---------- */
const RUSH={Sword:{spd:1100,rad:16,dm:3,kb:520,t:.24},Greatsword:{spd:920,rad:30,dm:3.6,kb:640,t:.26},'Twin Blades':{spd:1280,rad:18,dm:1.9,kb:420,t:.22,twice:1},
 Spear:{spd:1320,rad:22,dm:3.3,kb:560,t:.24},Scythe:{spd:1020,rad:36,dm:2.4,kb:-170,t:.26,end:1}};
const STH={Sword:[{sh:'arc',rc:1.15,all:1,dm:.9,kb:140},{sh:'arc',rc:1.3,all:1,dm:2,kb:460}],Greatsword:[{sh:'arc',rc:1.25,ang:1.6,dm:1.4,kb:300,shk:6},{sh:'circ',off:50,r:106,dm:2.6,kb:520,shk:16,slam:1}],
 'Twin Blades':[{sh:'arc',rc:1.05,all:1,dm:.55,kb:100},{sh:'arc',rc:1.2,all:1,dm:1.6,kb:420}],Spear:[{sh:'line',rc:1.15,w:15,dm:.9,kb:140},{sh:'line',rc:1.6,w:18,dm:2.2,kb:520}],
 Scythe:[{sh:'arc',rc:1.2,all:1,dm:1.3,kb:-120},{sh:'arc',rc:1.35,all:1,dm:2,kb:480}]};
const ADV={Sword:90,Greatsword:60,'Twin Blades':140,Spear:170,Scythe:70};
function startSkill(k){const t=nearest(340);if(t){const d=dist(P,t)||1;P.fx=(t.x-P.x)/d;P.fy=(t.y-P.y)/d}
 sk={k,t:0,n:0,set:new Set(),tgt:t};skCd[k]=SK[k].cd;P.swing=0;P.dashT=0;P.lx=P.ly=0;P.tauntT=0;P.inv=Math.max(P.inv,k==='jc'?.7:k==='st'?.4:.9);
 if(k!=='jc')banner={t:1.1,txt:SK[k].n};sfx(k==='jc'?260:320,.15,'sine',.07)}
function distSeg(o,a,b){const dx=b.x-a.x,dy=b.y-a.y,l2=dx*dx+dy*dy||1,t=clamp(((o.x-a.x)*dx+(o.y-a.y)*dy)/l2,0,1);return Math.hypot(o.x-(a.x+dx*t),o.y-(a.y+dy*t))}
function riftLine(a,b,w,t,ext){const pa=pj(a.x,a.y),pb=pj(b.x,b.y),ya=pa.y-(36+a.z)*pa.s,yb=pb.y-(36+b.z)*pb.s,dx=pb.x-pa.x,dy=yb-ya,L=Math.hypot(dx,dy)||1,ux=dx/L,uy=dy/L;
 cuts.push({x1:pa.x-ux*ext,y1:ya-uy*ext,x2:pb.x+ux*ext,y2:yb+uy*ext,w,t,m:t,d:0})}
/* small Rift Cut: a quick flick in the weapon's own style */
function smallCut(t,m){
 const wt=wtype(WP);
 if(t){const p=pj(t.x,t.y),y0=p.y-38*p.s-(t.fly?t.z*p.s:0),dx=t.x-P.x,dy=t.y-P.y,d=Math.hypot(dx,dy)||1,ux=dx/d,uy=dy/d;
  const L=(g,len,w,dl)=>{len*=p.s;cuts.push({x1:p.x-Math.cos(g)*len,y1:y0-Math.sin(g)*len,x2:p.x+Math.cos(g)*len,y2:y0+Math.sin(g)*len,w,t:.45,m:.45,d:dl})};
  let k=1.6,kb=90,sc=90;
  if(wt==='Sword'){for(let i=0;i<4;i++)L(rnd(0,Math.PI),rnd(50,90),2.5,i*.03)}
  else if(wt==='Greatsword'){L(1.45,125,6.5,0);L(1.7,95,4,.05);k=2.3;kb=200;sc=130;shake=Math.max(shake,7)}
  else if(wt==='Twin Blades'){L(.62,85,3,0);L(-.62,85,3,.04);L(0,60,2,.08);k=1.5;kb=60}
  else if(wt==='Spear'){const pa=pj(P.x,P.y),ya=pa.y-(38+P.z)*pa.s,ex=p.x-pa.x,ey=y0-ya,l=Math.hypot(ex,ey)||1;cuts.push({x1:pa.x,y1:ya,x2:p.x+ex/l*140,y2:y0+ey/l*140,w:4.5,t:.5,m:.5,d:0});
   for(const o of enemies){if(o===t||o.dead||o.st==='spawn')continue;const fw=(o.x-P.x)*ux+(o.y-P.y)*uy,lat=Math.abs((o.x-P.x)*uy-(o.y-P.y)*ux);if(fw>0&&fw<d+260&&lat<o.r+20)dmg(o,1.1*m,ux,uy,160)}k=1.8;kb=220}
  else{L(-.2,90,3.5,0);L(.55,80,3,.04);L(-.9,80,3,.08);k=1.7;kb=-120}
  rings.push({x:t.x,y:t.y,t:.4,m:.4,sc});burst(t.x,t.y,10,'#9fd0ff',220);dmg(t,k*m,kb<0?-ux:ux,kb<0?-uy:uy,Math.abs(kb));t.stun=Math.max(t.stun,.3);hitstop=.05
 }else rings.push({x:P.x,y:P.y,t:.35,m:.35,sc:90});
 sfx(900,.1,'triangle',.05);sfx(200,.1,'sine',.06)}
/* BIG Rift Cut: the hero streaks through every foe, cutting as he goes, then the rift tears open */
function startRun(m){
 const pool=[];for(const e of enemies){if(e.st==='spawn'||e.dead)continue;if(dist(P,e)<340)pool.push(e)}
 const order=[];let c={x:P.x,y:P.y};while(pool.length){pool.sort((a,b)=>dist(a,c)-dist(b,c));const e=pool.shift();order.push(e);c=e}
 const N=order.length?clamp(order.length*3,6,12):5,passes=[];for(let i=0;i<N;i++)passes.push(order.length?order[i%order.length]:null);
 sk.run={passes,i:0,u:0,N,pt:order.length>6?.07:.085,m,c0:{x:P.x,y:P.y},segs:[],fin:false,ft:0,hit:false,dir:Math.atan2(P.fy,P.fx),hs:new Set(),gx:P.x,gy:P.y,gz:P.z};
 for(const e of order)e.stun=Math.max(e.stun||0,e.t==='boss'?1.2:2.8);
 for(const b of ebul)if(dist(b,P)<340)b.life=0;
 P.inv=Math.max(P.inv,3.5);P.lx=P.ly=0;beginPass();
 rings.push({x:P.x,y:P.y,t:.5,m:.5,sc:220});flash=.45;sfx(55,.4,'sawtooth',.14);sfx(1800,.2,'triangle',.06);banner={t:1.4,txt:'JUST!'};say(P.x,P.y-70,'RIFT CUT!','#ffe27a')}
function beginPass(){
 const r=sk.run,e=r.passes[r.i];r.A={x:P.x,y:P.y,z:P.z};let tx,ty,tz=gnd(P.x,P.y,P.z+10);
 if(e&&!e.dead){tx=e.x;ty=e.y;tz+=e.fly?(e.z||0):0;e.lx=e.x;e.ly=e.y}
 else if(e){tx=e.lx;ty=e.ly}
 else{const a=r.dir+r.i/r.N*Math.PI*2+.5;tx=r.c0.x+Math.cos(a)*80;ty=r.c0.y+Math.sin(a)*80}
 let dx=tx-r.A.x,dy=ty-r.A.y,d=Math.hypot(dx,dy);if(d<10){const a=rnd(0,6.28);dx=Math.cos(a);dy=Math.sin(a);d=1}
 let ux=dx/d,uy=dy/d;
 if(r.i>0&&d<140){const j=rnd(-1.1,1.1),cj=Math.cos(j),sj=Math.sin(j),nx=ux*cj-uy*sj,ny=ux*sj+uy*cj;ux=nx;uy=ny}
 r.B={x:clamp(tx+ux*90,A.x1+14,A.x2-14),y:clamp(ty+uy*90,A.y1+14,A.y2-14),z:tz};r.e=e;r.hit=false;r.ux=ux;r.uy=uy;P.fx=ux;P.fy=uy}
function passHit(){
 const r=sk.run,e=r.e,m=r.m;r.hit=true;r.segs.push({a:Object.assign({},r.A),b:Object.assign({},r.B)});
 riftLine(r.A,r.B,5.5,.7,120);
 if(e&&!e.dead){r.hs.add(e);dmg(e,1.2*m,r.ux,r.uy,100);e.stun=Math.max(e.stun,2.2);burst(e.x,e.y,12,'#9fd0ff',280);hitCut(e);
  const p=pj(e.x,e.y),y0=p.y-38*p.s-(e.fly?e.z*p.s:0);for(let i=0;i<3;i++){const g=rnd(0,Math.PI),L=rnd(50,100)*p.s;cuts.push({x1:p.x-Math.cos(g)*L,y1:y0-Math.sin(g)*L,x2:p.x+Math.cos(g)*L,y2:y0+Math.sin(g)*L,w:3,t:.45,m:.45,d:.01*i})}}
 for(const o of enemies){if(o===e||o.dead||o.st==='spawn')continue;if(distSeg(o,r.A,r.B)<o.r+26){r.hs.add(o);dmg(o,.8*m,r.ux,r.uy,100);o.stun=Math.max(o.stun,2.2);burst(o.x,o.y,8,'#9fd0ff',220)}}
 shake=Math.max(shake,6);sfx(520+r.i*70,.07,'sawtooth',.06);sfx(1500+r.i*60,.05,'triangle',.05);gain(3,2)}
function finishRun(){
 const r=sk.run,m=r.m;r.fin=true;r.ft=0;
 for(const e of enemies){if(e.st==='spawn'||e.dead)continue;if(dist(P,e)<380||r.hs.has(e)){const dx=e.x-P.x,dy=e.y-P.y,d=Math.hypot(dx,dy)||1;dmg(e,2.6*m,dx/d,dy/d,260);e.stun=Math.max(e.stun,e.t==='boss'?.5:1.2);burst(e.x,e.y,22,'#9fd0ff',360)}}
 for(const s of r.segs)riftLine(s.a,s.b,8,1,220);
 rings.push({x:P.x,y:P.y,t:.8,m:.8,sc:340},{x:P.x,y:P.y,t:.6,m:.6});
 P.inv=Math.max(P.inv,1);invT=.16;flash=.9;hitstop=.2;shake=20;gain(30,20);say(P.x,P.y-70,'PERFECT RIFT!','#ffe27a');
 sfx(55,.5,'sawtooth',.16);sfx(1800,.3,'triangle',.07);sfx(120,.3,'square',.08)}
function ghostAt(q,x,y,z,life,col){const rg=q.P.rg;if(!rg||!rg.ps)return;trail.push({g:1,x,y,z,yaw:rg.X?rg.X.yaw:rg.yaw,ps:rg.ps,wt:wtype(q.WP||WP),t:life,m:life,col:col||'150,210,255'})}
function updRun(dt){
 const r=sk.run;if(r.fin){r.ft+=dt;if(r.ft>.5)sk=null;return}
 r.u+=dt/r.pt;let guard=0;
 while(r.u>=1&&guard++<4){P.x=r.B.x;P.y=r.B.y;P.z=r.B.z;if(!r.hit)passHit();r.i++;if(r.i>=r.N){finishRun();return}r.u-=1;beginPass()}
 const u=clamp(r.u,0,1);P.x=lerp(r.A.x,r.B.x,u);P.y=lerp(r.A.y,r.B.y,u);P.z=lerp(r.A.z,r.B.z,u);P.vz=0;
 if(!r.hit&&u>=.5)passHit();
 for(let j=1;j<=3;j++){const f=j/3;ghostAt(cur,lerp(r.gx,P.x,f),lerp(r.gy,P.y,f),lerp(r.gz,P.z,f),.2)}
 r.gx=P.x;r.gy=P.y;r.gz=P.z}
function updSkill(dt,inp){
 sk.t+=dt;const m=(P.dtT>0?1.5:1)*WP.dm,wt=wtype(WP);
 if(sk.k==='jc'){
  if(sk.run){updRun(dt);if(sk&&sk.run&&!sk.run.fin)return;if(!sk)return}
  else{
   const tg=sk.tgt&&!sk.tgt.dead&&enemies.includes(sk.tgt)?sk.tgt:null;
   if(!sk.fired){const q=Math.floor(sk.t*14);if(q!==sk.lt){sk.lt=q;sfx(280+sk.t*900,.04,'sine',.03)}
    if(inp&&inp.sk==='jc'&&sk.t>.3&&sk.t<.42)sk.just=1;
    if(sk.just||sk.t>=.42){sk.fired=1;sk.ft=sk.t;if(sk.just)startRun(m);else smallCut(tg||nearest(340),m)}}
   else if(sk.t>sk.ft+.32)sk=null}
 }else if(sk.k==='st'){
  const R=RUSH[wt];P.x+=P.fx*R.spd*dt;P.y+=P.fy*R.spd*dt;ghostPush(cur,.3);
  const sg=R.kb<0?-1:1;
  for(const e of enemies){if(e.st==='spawn'||e.dead||sk.set.has(e))continue;if(dist(P,e)<P.r+e.r+R.rad){sk.set.add(e);dmg(e,R.dm*m,P.fx*sg,P.fy*sg,Math.abs(R.kb));hitCut(e);if(wt==='Greatsword')shake=Math.max(shake,9)}}
  if(R.twice&&!sk.t2&&sk.t>=R.t-.06){sk.t2=1;for(const e of sk.set)if(!e.dead){dmg(e,R.dm*.6*m,P.fx,P.fy,300);hitCut(e)}}
  if(R.end&&!sk.e2&&sk.t>=R.t-.04){sk.e2=1;meleeHit({sh:'arc',rc:1.2,all:1,dm:1.5,kb:380,shk:8},m)}
  if(sk.t>R.t)sk=null;
 }else{
  const S=STM[wt],H=STH[wt];P.x+=P.fx*ADV[wt]*dt;P.y+=P.fy*ADV[wt]*dt;
  if(sk.t>=sk.n*S.iv&&sk.n<S.n){const fin=sk.n===S.n-1;sk.n++;sfx(fin?170:300+sk.n*30,.07,'sawtooth',.06);meleeHit(fin?H[1]:H[0],m)}
  if(sk.t>S.n*S.iv+.2)sk=null}
 if(sk||true){P.x=clamp(P.x,A.x1+P.r,A.x2-P.r);P.y=clamp(P.y,A.y1+P.r,A.y2-P.r)}}

/* ---------- controls: taunt on T, Select / R3, and a touch button ---------- */
{const _kb10=kbInput;kbInput=function(){const I=_kb10();I.taunt=!!pr.KeyT;return I}}
{const _pd10=padRead;padRead=function(p,I,slot){const pv=prevs[p.index]||{},t0=!!(p.buttons[8]&&p.buttons[8].pressed)&&!pv[8],t1=!!(p.buttons[11]&&p.buttons[11].pressed)&&!pv[11];_pd10(p,I,slot);if(t0||t1)I.taunt=true}}
{const _tr10=touchRead;touchRead=function(I){const tp=TC.prs&&TC.prs.taunt;_tr10(I);if(tp&&state==='play')I.taunt=true}}
{const _tl10=tLayout;tLayout=function(){const L=_tl10(),oc=PL[0]&&PL[0].WP&&PL[0].WP.oc;if(state==='play'&&!oc)L.push({n:'taunt',x:938,y:340,r:22,c:'#ffd36a',l:'TAUNT'});return L}}
{const _r10=render;render=function(){_r10();if(state==='pause'&&!CALIB)T('Taunt: T key, Select button, or the TAUNT touch button (raises your style rank)',W/2,521,10,'#ffd36a')}}

/* ---------- the forge shows your hero with the new body ---------- */
function previewHero(){
 const wts=['Sword','Sword','Spear','Greatsword','Twin Blades'],wt=wts[(heroClass|0)%5],t=performance.now()/1000,q={i:0,P:{look:heroLook,dtT:0,vz:0}},ts=time;time=t;
 const rg={coat:[Math.sin(t*1.4)*2,0],hair:[0,Math.sin(t*1.1)],lf:0,lr:0,sp:0,ph:0,amp:0,air:false,land:0,flip:0,hurt:0,idle:0,lead:0,px:0},ps=locoPose(q.P,rg,wt),R=solveRig(ps,wt);
 const X={x:96,y:430,k:1.7,yaw:Math.PI/2+Math.sin(t*.8)*.7,pal:rigPal(q),tint:null,wt,rg,wcol:'#cfe6ff',dtOn:false};
 ctx.fillStyle='rgba(0,0,0,.45)';ctx.beginPath();ctx.ellipse(96,436,52,16,0,0,7);ctx.fill();drawRig(R,X);time=ts}
{const _dc10=drawHeroCreator;drawHeroCreator=function(){_dc10();previewHero()}}
