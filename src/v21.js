/* ====================================================================
   v21 OVERDRIVE - the game gets loud.
   - Kill-cam: killing a boss freezes time, zooms in, letterboxes the
     screen, flashes an anime "impact frame" and slams DEMON SLAIN.
     Clearing a room gets a short slow-motion beat.
   - Perfect Dodge -> WITCH TIME: dash through an attack at the last
     moment and the world (enemies, bullets, hazards) slows to a crawl.
   - Rank-up stingers: reaching A / S / SS / SSS plays a power chord
     (SS and SSS add an impact frame).
   - Inferno Surge: Demon Surge now sets the hero on fire (flame aura,
     embers, a shockwave and a roar when it starts).
   - Soul shatter: enemies burst into glowing shards that bounce.
   - Adaptive battle drums under the music (kick, snare, hats, boss toms)
     that build with the fight and your style rank.
   - Heartbeat at low health, lightning storms in the Crypt and the
     Hollow, drifting embers, film grade.
   - The Ember Drake is now a full 3D dragon.
   Respects prefers-reduced-motion (no impact frames, flashes or zoom).
   ==================================================================== */
const OD={ts:1,slow:0,slowT:0,slowM:0,zoom:1,zT:1,zf:null,lb:0,lbT:0,imp:0,lines:0,card:null,wt:0,wtM:0,
 lt:0,ltT:rnd(4,9),bolt:null,beat:0,hb:0,embers:[],buf:null,rm:false,s16:0,noise:null,on:true,lastRk:[0,0],lastDt:[0,0],grade:1};
try{OD.rm=!!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches)}catch(e){}
const odHuman=q=>q&&(q.i===0?!(typeof DEMO!=='undefined'&&DEMO.on):!!hasPad[1]);
const odTut=()=>typeof TUT!=='undefined'&&TUT.on;

/* ---------- cinematic director ---------- */
/* slow: time scale while active, dur: real seconds, zoom: target zoom, lb: letterbox 0..1, at: world focus */
function odCine(o){
 if(OD.slowT>0&&(o.pri||0)<(OD.pri||0))return;OD.pri=o.pri||0;
 OD.slow=o.slow===undefined?1:o.slow;OD.slowT=o.dur||1;OD.slowM=OD.slowT;
 OD.zT=OD.rm?1:(o.zoom||1);OD.lbT=o.lb||0;OD.zf=o.at?{x:o.at.x,y:o.at.y,z:(o.at.z||0)+(o.at.fly?o.at.z||0:0),R:room}:null;
 if(o.imp&&!OD.rm)OD.imp=o.imp;if(o.lines)OD.lines=o.lines;
 if(o.card)OD.card={txt:o.card,sub:o.sub||'',col:o.col||'#ff4d4d',t:0,d:o.cardT||2.2}}

/* ---------- sound helpers ---------- */
function odAC(){try{AC=AC||new(window.AudioContext||window.webkitAudioContext)();if(AC.state==='suspended')AC.resume();return AC}catch(e){return null}}
function odNoise(){const a=odAC();if(!a)return null;if(OD.noise)return OD.noise;const n=a.sampleRate*.5,b=a.createBuffer(1,n,a.sampleRate),d=b.getChannelData(0);for(let i=0;i<n;i++)d[i]=Math.random()*2-1;return OD.noise=b}
function odHit(kind,vol,t0){const a=odAC();if(!a)return;try{const t=(t0||a.currentTime);
 if(kind==='kick'){const o=a.createOscillator(),g=a.createGain();o.type='sine';o.frequency.setValueAtTime(150,t);o.frequency.exponentialRampToValueAtTime(42,t+.12);g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.001,t+.22);o.connect(g).connect(a.destination);o.start(t);o.stop(t+.24);return}
 if(kind==='tom'){const o=a.createOscillator(),g=a.createGain();o.type='triangle';o.frequency.setValueAtTime(110,t);o.frequency.exponentialRampToValueAtTime(60,t+.18);g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.001,t+.25);o.connect(g).connect(a.destination);o.start(t);o.stop(t+.26);return}
 const nb=odNoise();if(!nb)return;const s=a.createBufferSource(),f=a.createBiquadFilter(),g=a.createGain();s.buffer=nb;
 if(kind==='snare'){f.type='bandpass';f.frequency.value=1800;f.Q.value=.7;g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.001,t+.16)}
 else if(kind==='hat'){f.type='highpass';f.frequency.value=7000;g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.001,t+.04)}
 else if(kind==='thunder'){f.type='lowpass';f.frequency.setValueAtTime(900,t);f.frequency.exponentialRampToValueAtTime(80,t+1.6);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+.05);g.gain.exponentialRampToValueAtTime(.001,t+1.8);s.loop=true}
 else if(kind==='whoosh'){f.type='bandpass';f.Q.value=1.2;f.frequency.setValueAtTime(300,t);f.frequency.exponentialRampToValueAtTime(3000,t+.35);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+.15);g.gain.exponentialRampToValueAtTime(.001,t+.45)}
 else if(kind==='boom'){f.type='lowpass';f.frequency.setValueAtTime(1200,t);f.frequency.exponentialRampToValueAtTime(60,t+.9);g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.001,t+1.1);s.loop=true}
 s.connect(f).connect(g).connect(a.destination);s.start(t);s.stop(t+(kind==='thunder'?1.9:kind==='boom'?1.2:kind==='whoosh'?.5:.2))}catch(e){}}
function odChord(fs,d,type,v){for(const f of fs)sfx(f,d,type,v)}

/* ---------- adaptive battle drums (16ths at the music tempo) ---------- */
setInterval(()=>{try{if(!mus||state!=='play'||!OD.on)return;const a=odAC();if(!a||a.state!=='running')return;
 const rooms=PL.map(q=>q.room).filter(R=>R&&R.B),en=rooms.some(R=>(R===curR?enemies:R.B.enemies).some(e=>!e.dead)),
  boss=rooms.some(R=>(R===curR?enemies:R.B.enemies).some(e=>(e.t==='boss'||e.t==='vesper')&&!e.dead&&e.st!=='spawn')),
  q0=PL[0],r=q0?rkOf(q0===cur?style:q0.style||0):0,s=OD.s16=(OD.s16+1)%16,slow=OD.slowT>0||OD.wt>0,V=.11;
 if(!en)return;if(slow&&s%4)return;
 if(s===0||s===8||(boss||r>=4)&&(s===6||s===10)||r>=6&&s===14)odHit('kick',V*1.1);
 if(s===4||s===12)odHit('snare',V*.55);
 if(r>=3&&s===15)odHit('snare',V*.3);
 if(s%2===0||r>=3)odHit('hat',V*(s%4===2?.22:.12));
 if(boss&&(s===13||s===14||s===15))odHit('tom',V*.5)}catch(e){}},115);

/* ---------- time: slow motion, witch time, timers ---------- */
{const _st21=step;step=function(dt){
 const real=dt;
 /* cinematic slow-mo (eases back to normal over the last third) */
 if(OD.slowT>0){OD.slowT-=real;const k=OD.slowT/OD.slowM;OD.ts=k>.33?OD.slow:OD.slow+(1-OD.slow)*(1-k/.33);if(OD.slowT<=0){OD.ts=1;OD.zT=1;OD.lbT=0;OD.pri=0}}else OD.ts=1;
 if(OD.wt>0){OD.wt-=real;if(OD.wt<=0){OD.wt=0;sfx(300,.2,'sine',.05);sfx(600,.2,'sine',.04)}}
 OD.zoom+=(OD.zT-OD.zoom)*Math.min(1,real*(OD.zT>OD.zoom?9:4));OD.lb+=(OD.lbT-OD.lb)*Math.min(1,real*7);
 if(OD.card){OD.card.t+=real;if(OD.card.t>OD.card.d)OD.card=null}
 if(OD.lines>0)OD.lines-=real;
 _st21(hitstop>0?dt:dt*OD.ts);/* hit-stop freezes in real time, then the slow motion plays */
 if(state!=='play')return;
 try{odTick(real)}catch(e){}}}

/* enemies, their bullets and hazards run slow during witch time */
{const _sr21=stepRoom;stepRoom=function(dt,pls){if(OD.wt>0){const d=DIF,ts=d.ts;d.ts=ts*.22;try{_sr21(dt,pls)}finally{d.ts=ts}}else _sr21(dt,pls);
 try{odDodge(pls)}catch(e){}}}
{const _hz21=updHz;updHz=function(dt,pls){_hz21(OD.wt>0?dt*.22:dt,pls)}}

function odDodge(pls){
 for(const q of pls){const p=q.P;if(p.dead||!(p.dashT>0)||!odHuman(q)||odTut())continue;if((q.odWtCd||0)>time)continue;
  let near=false;const R=p.r+26;
  for(const b of ebul){if(b.life<=0)continue;const dx=p.x-b.x,dy=p.y-b.y,d=Math.hypot(dx,dy);if(d<(b.r||6)+R&&(b.vx*dx+b.vy*dy)>0){near=true;break}}
  const hz=room&&room.B&&room.B.hz;
  if(!near&&hz)for(const h of hz){
   if(h.k==='c'&&!h.done&&h.t<.35&&Math.hypot(p.x-h.x,p.y-h.y)<h.r+p.r+16){near=true;break}
   if(h.k==='l'&&h.t<.3&&h.dmg>0&&segDist(p.x,p.y,h.x,h.y,h.a,h.len)<h.w/2+p.r+18){near=true;break}
   if(h.k==='r'&&Math.abs(Math.hypot(p.x-h.x,p.y-h.y)-h.r)<(h.w||8)+p.r+14){near=true;break}}
  if(!near)for(const e of enemies){if(e.dead||e.st==='spawn')continue;const d=Math.hypot(p.x-e.x,p.y-e.y);
   if((e.st==='lunge'||(e.st==='wind'&&e.tm<.2))&&d<e.r+p.r+40){near=true;break}
   if((e.t==='boss'||e.t==='vesper')&&(e.st==='atk'||e.act)&&d<e.r+p.r+46){near=true;break}}
  if(!near)continue;
  q.odWtCd=time+3.5;OD.wt=2.4;p.inv=Math.max(p.inv||0,.45);
  use(q);gain(14,10);say(p.x,p.y-74,'PERFECT DODGE','#9fe8ff');flushP();
  rings.push({x:p.x,y:p.y,t:.6,m:.6,sc:180});
  odCine({slow:.35,dur:.35,zoom:1.08,lb:.35,at:p,pri:0});
  sfx(1200,.25,'sine',.05);sfx(1800,.4,'triangle',.03);odHit('whoosh',.18);
  break}}

/* per-frame bookkeeping after the game updated */
function odTick(dt){
 /* rank-up stingers, surge ignition */
 for(const q of PL){const st=q===cur?style:(q.style||0),r=rkOf(st);
  if(r>OD.lastRk[q.i]&&r>=3&&!odTut()){const f=[0,0,0,330,392,494,587][r];odChord([f,f*1.26,f*1.5],.35,'square',.035);if(r>=5&&!OD.rm)OD.imp=Math.max(OD.imp,1)}
  OD.lastRk[q.i]=r;
  const on=q.P.dtT>0;if(on&&!OD.lastDt[q.i]&&q.room){odIgnite(q)}OD.lastDt[q.i]=on}
 /* shards */
 const rooms=new Set(PL.map(q=>q.room));for(const R of rooms){const b=R&&R.B;if(!b||!b.shd||!b.shd.length)continue;
  for(const s of b.shd){s.t-=dt;s.x+=s.vx*dt;s.y+=s.vy*dt;s.vz-=900*dt;s.z+=s.vz*dt;s.a+=s.va*dt;if(s.z<0){s.z=0;s.vz=-s.vz*.42;s.vx*=.7;s.vy*=.7;s.va*=.7}}
  b.shd=b.shd.filter(s=>s.t>0)}
 /* heartbeat */
 const lo=PL.some(q=>odHuman(q)&&!q.P.dead&&q.P.hp<=q.P.max*.25);
 if(lo){OD.hb+=dt;if(OD.hb>.85){OD.hb=0;OD.beat=1;sfx(55,.12,'sine',.14);setTimeout(()=>{try{sfx(48,.1,'sine',.1)}catch(e){}},170)}}else OD.hb=0;
 OD.beat=Math.max(0,OD.beat-dt*2.2);
 /* storms in the Crypt and the Hollow */
 const R0=PL[0]&&PL[0].room;
 if(R0&&(R0.th===2||R0.th===3)&&!OD.rm){OD.ltT-=dt;if(OD.ltT<=0){OD.ltT=rnd(6,14);OD.lt=1;OD.bolt=odBolt();setTimeout(()=>odHit('thunder',.22),rnd(150,700))}}
 OD.lt=Math.max(0,OD.lt-dt*3)}

function odIgnite(q){const sv=cur,sr=curR;if(!q.room.B)return;useR(q.room);use(q);const p=q.P;
 rings.push({x:p.x,y:p.y,t:.7,m:.7,sc:260});rings.push({x:p.x,y:p.y,t:.45,m:.45,sc:150});burst(p.x,p.y,40,'#ff7a2a',380);shake=Math.max(shake,14);
 for(const e of enemies){if(e.dead||e.st==='spawn'||e.t==='boss'||e.t==='vesper')continue;const d=dist(p,e)||1;if(d<170){e.kx=(e.x-p.x)/d*520;e.ky=(e.y-p.y)/d*520;e.stun=Math.max(e.stun||0,.4)}}
 say(p.x,p.y-80,'INFERNO','#ffb04a');flushP();if(sv)use(sv);if(sr&&sr.B)useR(sr);
 odChord([65,98,130],.6,'sawtooth',.05);odHit('boom',.25);
 if(odHuman(q))odCine({slow:.25,dur:.5,zoom:1.12,lb:.4,at:p,imp:1,lines:.4,pri:1})}

function odBolt(){const pts=[];let x=rnd(120,W-120),y=0;pts.push([x,y]);while(y<rnd(170,230)){y+=rnd(14,30);x+=rnd(-26,26);pts.push([x,y])}return{pts,br:pts.length>4?{i:Math.floor(pts.length/2),dx:rnd(-1,1)>0?1:-1}:null}}

/* ---------- kill-cam and room clear ---------- */
{const _k21=kill;kill=function(e){const was=e&&e.dead;_k21(e);if(!e||was)return;try{
 const b=room&&room.B;if(b){b.shd=b.shd||[];const n=e.t==='boss'?46:e.t==='brute'?18:10,hue=e.t==='boss'?e.hue||0:{imp:350,archer:220,brute:5,wisp:260}[e.t]||0;
  for(let i=0;i<n;i++){const a=rnd(0,6.283),v=rnd(60,e.t==='boss'?420:260);b.shd.push({x:e.x,y:e.y,z:rnd(10,e.t==='boss'?90:40),vx:Math.cos(a)*v,vy:Math.sin(a)*v*.7,vz:rnd(120,420),a:rnd(0,6),va:rnd(-14,14),s:rnd(3,e.t==='boss'?10:6),t:rnd(.8,1.6),h:hue+rnd(-20,20),l:rnd(45,75)})}}
 OD.lastKill={x:e.x,y:e.y,R:room,t:time};
 if(e.t==='boss'&&!odTut()){
  odCine({slow:.12,dur:2,zoom:1.5,lb:1,at:e,imp:2,lines:1.2,pri:3,card:'DEMON SLAIN',sub:'',col:'#ff3b5c',cardT:2.6});
  odHit('boom',.35);odChord([98,147,196],1.2,'sawtooth',.05);setTimeout(()=>{try{odChord([196,247,294,392],.9,'triangle',.05)}catch(_){}},500)}
 }catch(_){}}}
{const _rc21=roomClear;roomClear=function(){const r=room;_rc21.apply(this,arguments);try{
 if(!r||r.type!=='fight'||odTut())return;const L=OD.lastKill&&OD.lastKill.R===r&&time-OD.lastKill.t<1.5?OD.lastKill:null;if(!L)return;/* the slow beat only follows a real final blow */
 odCine({slow:.3,dur:.9,zoom:1.16,lb:.55,at:L,pri:2,card:'CLEARED',sub:'',col:'#ffd36a',cardT:1.3});odHit('whoosh',.15)}catch(_){}}}

/* big hits flash speed lines */
{const _dm21=dmg;dmg=function(e,n,ux,uy,kb,gun){_dm21(e,n,ux,uy,kb,gun);if(!gun&&n>=4)OD.lines=Math.max(OD.lines,.18)}}

/* ---------- drawing: inferno aura on the hero ---------- */
{const _dp21=drawPlayer;drawPlayer=function(){
 const on=P&&P.dtT>0&&!P.dead;
 if(on)try{wd(P.x,P.y,()=>{ctx.save();ctx.globalCompositeOperation='lighter';
  for(let i=0;i<9;i++){const a=i/9*6.283+time*1.3,ox=Math.cos(a)*14,ph=time*9+i*1.7,h=46+Math.sin(ph)*14+i%3*8,w=9+Math.sin(ph*1.3)*3;
   const g=ctx.createLinearGradient(0,-4,0,-h);g.addColorStop(0,'rgba(255,90,30,.5)');g.addColorStop(.5,'rgba(255,160,40,.28)');g.addColorStop(1,'rgba(255,230,120,0)');ctx.fillStyle=g;
   ctx.beginPath();ctx.moveTo(ox-w,-2);ctx.quadraticCurveTo(ox-w*.6+Math.sin(ph)*6,-h*.6,ox+Math.sin(ph*.7)*8,-h);ctx.quadraticCurveTo(ox+w*.6+Math.sin(ph)*6,-h*.6,ox+w,-2);ctx.closePath();ctx.fill()}
  const g=ctx.createRadialGradient(0,-40,4,0,-40,70);g.addColorStop(0,'rgba(255,120,40,.35)');g.addColorStop(1,'rgba(255,60,20,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,-40,70,0,7);ctx.fill();
  ctx.restore()},P.z||0)}catch(e){}
 _dp21();
 if(on)try{wd(P.x,P.y,()=>{ctx.save();ctx.globalCompositeOperation='lighter';
  for(let i=0;i<14;i++){const s=(time*.9+i*.137)%1,x=Math.sin(i*12.9+time*2)*18*(1-s*.3),y=-10-s*96;ctx.globalAlpha=(1-s)*.9;ctx.fillStyle=i%2?'#ffcf5a':'#ff6a2a';ctx.fillRect(x-1.5,y-1.5,3,3)}
  ctx.restore()},P.z||0)}catch(e){}}}

/* ---------- drawing: soul shards ---------- */
{const _fx21=drawFX;drawFX=function(){_fx21();const b=room&&room.B;if(!b||!b.shd||!b.shd.length)return;
 ctx.save();for(const s of b.shd){const p=pj(s.x,s.y),k=p.s,al=Math.min(1,s.t*1.6);if(!isFinite(p.x))continue;
  ctx.globalAlpha=al*.35;ctx.fillStyle='#000';ctx.beginPath();ctx.ellipse(p.x,p.y,s.s*k,s.s*k*.4,0,0,7);ctx.fill();
  ctx.globalAlpha=al;ctx.save();ctx.translate(p.x,p.y-s.z*k);ctx.rotate(s.a);const z=s.s*k;
  ctx.fillStyle='hsl('+s.h+',85%,'+s.l+'%)';ctx.beginPath();ctx.moveTo(0,-z);ctx.lineTo(z*.6,z*.5);ctx.lineTo(-z*.7,z*.3);ctx.closePath();ctx.fill();
  ctx.globalCompositeOperation='lighter';ctx.fillStyle='hsla('+s.h+',100%,70%,.5)';ctx.beginPath();ctx.arc(0,0,z*1.3,0,7);ctx.fill();ctx.restore()}
 ctx.restore()}}

/* ---------- 3D EMBER DRAKE ---------- */
B3D.drake=function(e,w,C,V){
 const hov=46+Math.sin(time*2.2)*6,fl=Math.sin(time*6.5),br=e.st==='atk'&&e.cur==='breath',fire=br&&e.at>.8,open=br?Math.min(1,e.at/.6):e.st==='atk'?.3:0;
 const S=1.05,K=V.k*S,P3=v=>b3S(V,[v[0]*S,v[1]*S,v[2]*S]),DD=v=>b3D(V,[v[0]*S,v[1]*S,v[2]*S]),it=[],add=(v,f)=>it.push({d:DD(v),f});
 const skin=w?'#fff':C.c1,dark=w?'#ddd':C.c2,mid=w?'#eee':C.c3,bone=C.bone,ember=w?'#fff':'#ff8a2a',h=hov;
 /* tail: a swaying chain */
 const tl=[];for(let i=0;i<9;i++){const sw=Math.sin(time*2.6-i*.6)*i*2.6;tl.push([-22-i*11,sw,h-2-i*2.2+Math.sin(time*1.9+i)*2])}
 add([-50,0,h-10],()=>{for(let i=0;i<tl.length-1;i++){tube(P3(tl[i]),P3(tl[i+1]),(9.5-i)*K,(8.6-i)*K,mid,skin);if(i%2===0)spike3(P3([tl[i][0],tl[i][1],tl[i][2]+(8-i)*.9]),P3([tl[i][0]-5,tl[i][1],tl[i][2]+(8-i)*.9+7]),4*K,bone)}
  const a=P3(tl[tl.length-1]),z=tl[tl.length-1];spike3(a,P3([z[0]-16,z[1],z[2]+2]),10*K,bone);
  ctx.save();ctx.globalCompositeOperation='lighter';const f=P3([z[0]-12,z[1],z[2]+4]);const g=ctx.createRadialGradient(f[0],f[1],0,f[0],f[1],14*K);g.addColorStop(0,'rgba(255,200,80,.8)');g.addColorStop(1,'rgba(255,80,20,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(f[0],f[1],14*K,0,7);ctx.fill();ctx.restore()});
 /* hind legs tucked under the body, claws dangling */
 for(const sd of[-1,1]){const hip=[-10,sd*13,h-6],kn=[2,sd*16,h-24+fl*1.5],ft=[-8,sd*16,h-36+fl*2];
  add([-4,sd*15,h-24],()=>{tube(P3(hip),P3(kn),8*K,5.5*K,mid,skin);tube(P3(kn),P3(ft),5*K,3.5*K,dark);for(let c=-1;c<=1;c++)spike3(P3(ft),P3([ft[0]+5,ft[1]+c*3,ft[2]-7]),2.4*K,bone)})}
 /* front arms */
 for(const sd of[-1,1]){const sh=[14,sd*12,h+6],el=[22,sd*17,h-8],hd=[30,sd*14,h-14+fl];
  add([22,sd*16,h-6],()=>{tube(P3(sh),P3(el),5.5*K,4*K,mid,skin);tube(P3(el),P3(hd),4*K,3*K,dark);for(let c=-1;c<=1;c++)spike3(P3(hd),P3([hd[0]+7,hd[1]+c*2.5,hd[2]-4]),2*K,bone)})}
 /* wings: big membranes that beat */
 const wb=fl*22,wf=Math.cos(time*6.5)*6;
 for(const sd of[-1,1]){const root=[-2,sd*12,h+12],elb=[-6,sd*52,h+44+wb*.6],tip=[-26,sd*104,h+30+wb],f1=[-44,sd*88,h+4+wb*.8],f2=[-40,sd*62,h-2+wb*.4],f3=[-28,sd*34,h+2],tail=[-22,sd*14,h+6];
  add([-20,sd*56,h+20+wb*.3],()=>{const p=[root,elb,tip,f1,f2,f3,tail].map(P3);ctx.save();ctx.globalAlpha*=.9;
   const g=ctx.createLinearGradient(p[0][0],p[0][1],p[2][0],p[2][1]);g.addColorStop(0,dark);g.addColorStop(.7,w?'#fff':'hsl('+((e.hue+10)%360)+',60%,24%)');g.addColorStop(1,w?'#fff':'hsl('+((e.hue+25)%360)+',80%,40%)');
   polyF([p[0],p[1],p[2],p[3],p[4],p[5],p[6]],g);
   /* glowing veins */
   ctx.globalCompositeOperation='lighter';ctx.strokeStyle='rgba(255,120,40,.35)';ctx.lineWidth=1.4*K;ctx.beginPath();for(const t of[p[3],p[4],p[5]]){ctx.moveTo(p[1][0],p[1][1]);ctx.lineTo(t[0],t[1])}ctx.stroke();ctx.restore();
   tube(p[0],p[1],3.6*K,2.6*K,bone);tube(p[1],p[2],2.6*K,1.4*K,bone);tube(p[1],p[3],1.8*K,1*K,bone);tube(p[1],p[4],1.8*K,1*K,bone);tube(p[1],p[5],1.6*K,1*K,bone);
   spike3(p[1],P3([elb[0]+2,elb[1]*1.04,elb[2]+12]),3.5*K,bone)})}
 /* body: belly glows with the fire inside */
 add([-8,0,h],()=>{const c=P3([-10,0,h]);ball(c[0],c[1],18*K,mid,dark)});
 add([4,0,h+2],()=>{const c=P3([4,0,h+2]);ball(c[0],c[1],22*K,skin,dark,w?'#fff':'hsl('+e.hue+',70%,68%)');
  const gl=fire?1:br?.5+.5*Math.sin(time*30):.25+.15*Math.sin(time*3);const b=P3([10,0,h-8]);ctx.save();ctx.globalCompositeOperation='lighter';const g=ctx.createRadialGradient(b[0],b[1],0,b[0],b[1],20*K);g.addColorStop(0,'rgba(255,200,90,'+(.7*gl)+')');g.addColorStop(1,'rgba(255,70,20,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(b[0],b[1],20*K,0,7);ctx.fill();ctx.restore();
  for(let i=0;i<4;i++)spike3(P3([-12+i*8,0,h+18-i]),P3([-16+i*8,0,h+30-i]),6*K,bone)});
 /* neck: an S curve of links up to the head */
 const nk=[];for(let i=0;i<6;i++){const t=i/5;nk.push([18+t*24,Math.sin(time*1.8+t*2)*3,h+8+Math.sin(t*2.6)*26+t*6-open*t*6])}
 const hd=nk[nk.length-1];
 add([30,0,h+20],()=>{for(let i=0;i<nk.length-1;i++){tube(P3(nk[i]),P3(nk[i+1]),(10-i)*K,(9-i)*K,mid,skin);spike3(P3([nk[i][0],nk[i][1],nk[i][2]+8-i]),P3([nk[i][0]-4,nk[i][1],nk[i][2]+15-i]),4*K,bone)}});
 /* head: skull, horns, snout, hinged jaw, eyes */
 add([hd[0]+8,0,hd[2]],()=>{
  const sk=P3([hd[0]+4,hd[1],hd[2]+2]);ball(sk[0],sk[1],11*K,skin,dark,w?'#fff':'hsl('+e.hue+',70%,72%)');
  for(const sd of[-1,1]){const hb=[hd[0]-2,hd[1]+sd*6,hd[2]+8];tube(P3(hb),P3([hd[0]-14,hd[1]+sd*12,hd[2]+18]),3.4*K,2*K,bone);spike3(P3([hd[0]-14,hd[1]+sd*12,hd[2]+18]),P3([hd[0]-26,hd[1]+sd*14,hd[2]+16]),3.6*K,bone)}
  const sn=[hd[0]+22,hd[1],hd[2]+1-open*2];tube(sk,P3(sn),8*K,5*K,skin,w?'#fff':'hsl('+e.hue+',60%,66%)');
  const jw=[hd[0]+20,hd[1],hd[2]-6-open*10];tube(P3([hd[0]+2,hd[1],hd[2]-3]),P3(jw),5.5*K,3.5*K,mid);
  if(open>.2){ctx.save();ctx.globalCompositeOperation='lighter';const m=P3([hd[0]+18,hd[1],hd[2]-3-open*4]);const g=ctx.createRadialGradient(m[0],m[1],0,m[0],m[1],10*K);g.addColorStop(0,'rgba(255,240,180,.9)');g.addColorStop(1,'rgba(255,90,20,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(m[0],m[1],10*K,0,7);ctx.fill();ctx.restore()}
  for(const sd of[-1,1]){const t=P3([hd[0]+18,hd[1]+sd*3,hd[2]-1]);spike3(t,P3([hd[0]+18,hd[1]+sd*3,hd[2]-6]),1.6*K,'#fff');const ey=P3([hd[0]+8,hd[1]+sd*5,hd[2]+5]);glow3(ey[0],ey[1],2.4*K,ember)}
  /* fire breath: a roaring cone */
  if(fire&&!w){const m=P3([hd[0]+24,hd[1],hd[2]-4]),f=P3([hd[0]+110,hd[1],hd[2]-40]);ctx.save();ctx.globalCompositeOperation='lighter';
   for(let i=0;i<7;i++){const t=(time*4+i/7)%1,x=m[0]+(f[0]-m[0])*t+Math.sin(time*40+i)*4*K,y=m[1]+(f[1]-m[1])*t+Math.cos(time*33+i)*4*K,r=(6+t*26)*K;
    const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,'rgba(255,250,200,'+(.7*(1-t))+')');g.addColorStop(.5,'rgba(255,150,40,'+(.5*(1-t))+')');g.addColorStop(1,'rgba(255,40,10,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,7);ctx.fill()}
   ctx.restore()}});
 drawItems(it)};

/* ---------- screen effects (after the game drew a frame) ---------- */
function odFocus(){const f=OD.zf;if(!f)return{x:W/2,y:H/2};try{const g=viewGroups();if(g.length!==1||g[0].R!==f.R)return null;const p=pj(f.x,f.y);return{x:p.x,y:p.y-(40+(f.z||0))*p.s}}catch(e){return null}}
{const _rn21=render;render=function(){_rn21();if(state!=='play')return;try{odPost()}catch(e){}}}
function odPost(){
 const play=state==='play';
 /* zoom (copy the frame and draw it back larger around the focus) */
 const z=OD.zoom;let F=null;
 if(z>1.004&&!(typeof TC!=='undefined'&&TC.on)){F=odFocus();if(F){
  if(!OD.buf){OD.buf=document.createElement('canvas');OD.buf.width=W;OD.buf.height=H}
  const b=OD.buf.getContext('2d');b.clearRect(0,0,W,H);b.drawImage(cv,0,0);const sw=W/z,sh=H/z,sx=clamp(F.x-sw/2,0,W-sw),sy=clamp(F.y-sh/2,0,H-sh);
  ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(OD.buf,sx,sy,sw,sh,0,0,W,H);ctx.restore();F={x:(F.x-sx)*z,y:(F.y-sy)*z}}}
 ctx.save();ctx.setTransform(1,0,0,1,0,0);
 /* film grade: soft vignette, deeper in the Hollow */
 const th=PL[0]&&PL[0].room?PL[0].room.th:0;
 const vg=ctx.createRadialGradient(W/2,H/2,H*.35,W/2,H/2,H*.95);vg.addColorStop(0,'rgba(0,0,0,0)');vg.addColorStop(1,th===3?'rgba(40,0,0,.5)':'rgba(0,0,0,.38)');ctx.fillStyle=vg;ctx.fillRect(0,0,W,H);
 /* drifting embers in front of everything */
 if(play){const cols=['255,210,120','180,220,255','220,160,255','255,120,50'][th]||'255,200,120';if(OD.embers.length<(th===3?46:26))OD.embers.push({x:rnd(0,W),y:H+10,v:rnd(14,40),s:rnd(1,2.6),ph:rnd(0,6),a:rnd(.25,.7)});
  ctx.globalCompositeOperation='lighter';for(const m of OD.embers){m.y-=m.v/60*OD.ts;m.x+=Math.sin(time*1.3+m.ph)*.4;ctx.fillStyle='rgba('+cols+','+m.a+')';ctx.fillRect(m.x,m.y,m.s,m.s)}
  OD.embers=OD.embers.filter(m=>m.y>-10);ctx.globalCompositeOperation='source-over'}
 /* lightning */
 if(OD.lt>0){ctx.fillStyle='rgba(200,210,255,'+(OD.lt*.22)+')';ctx.fillRect(0,0,W,H);
  if(OD.bolt&&OD.lt>.6){ctx.globalCompositeOperation='lighter';ctx.strokeStyle='rgba(220,230,255,'+OD.lt+')';ctx.shadowColor='#9fb4ff';ctx.shadowBlur=18;ctx.lineWidth=3;ctx.beginPath();OD.bolt.pts.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));
   if(OD.bolt.br){const p=OD.bolt.pts[OD.bolt.br.i];ctx.moveTo(p[0],p[1]);ctx.lineTo(p[0]+OD.bolt.br.dx*40,p[1]+50)}ctx.stroke();ctx.shadowBlur=0;ctx.globalCompositeOperation='source-over'}}
 /* witch time: cold, desaturated world and a clock ring */
 if(OD.wt>0){const a=Math.min(1,OD.wt*2,(2.4-OD.wt)*6);ctx.globalAlpha=a;ctx.globalCompositeOperation='saturation';ctx.fillStyle='hsl(0,0%,50%)';ctx.globalAlpha=a*.6;ctx.fillRect(0,0,W,H);
  ctx.globalCompositeOperation='source-over';ctx.globalAlpha=a*.16;ctx.fillStyle='#2a6bff';ctx.fillRect(0,0,W,H);ctx.globalAlpha=a;
  ctx.strokeStyle='rgba(160,220,255,.55)';ctx.lineWidth=2;const R=Math.min(W,H)*.46,cx=W/2,cy=H/2;ctx.beginPath();ctx.arc(cx,cy,R,0,7);ctx.stroke();
  for(let i=0;i<12;i++){const g=i/12*6.283;ctx.beginPath();ctx.moveTo(cx+Math.cos(g)*(R-10),cy+Math.sin(g)*(R-10));ctx.lineTo(cx+Math.cos(g)*R,cy+Math.sin(g)*R);ctx.stroke()}
  const hd=-Math.PI/2+(1-OD.wt/2.4)*6.283;ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(cx,cy);ctx.lineTo(cx+Math.cos(hd)*R*.2,cy+Math.sin(hd)*R*.2);ctx.stroke();
  T('WITCH TIME',W/2,92,18,'#bfe6ff');ctx.globalAlpha=1}
 /* heartbeat */
 if(OD.beat>0||PL.some(q=>odHuman(q)&&!q.P.dead&&q.P.hp<=q.P.max*.25)){const a=.18+OD.beat*.35;const g=ctx.createRadialGradient(W/2,H/2,H*.3,W/2,H/2,H*.85);g.addColorStop(0,'rgba(120,0,10,0)');g.addColorStop(1,'rgba(160,0,20,'+a+')');ctx.fillStyle=g;ctx.fillRect(0,0,W,H)}
 /* speed lines toward the focus */
 if(OD.lines>0&&!OD.rm){const c=F||odFocus()||{x:W/2,y:H/2};ctx.globalAlpha=Math.min(1,OD.lines*3)*.55;ctx.fillStyle='#fff';
  for(let i=0;i<46;i++){const g=Math.random()*6.283,r0=rnd(140,240),r1=r0+rnd(160,420),w=rnd(.004,.014);ctx.beginPath();ctx.moveTo(c.x+Math.cos(g)*r0,c.y+Math.sin(g)*r0);ctx.lineTo(c.x+Math.cos(g+w)*r1,c.y+Math.sin(g+w)*r1);ctx.lineTo(c.x+Math.cos(g-w)*r1,c.y+Math.sin(g-w)*r1);ctx.closePath();ctx.fill()}
  ctx.globalAlpha=1}
 /* letterbox */
 if(OD.lb>.01){const b=OD.lb*56;ctx.fillStyle='#000';ctx.fillRect(0,0,W,b);ctx.fillRect(0,H-b,W,b)}
 /* title card */
 if(OD.card){const c=OD.card,t=c.t,inT=Math.min(1,t/.18),out=Math.min(1,(c.d-t)/.35),a=Math.max(0,Math.min(inT,out)),sc=1+Math.max(0,1-t/.18)*1.6;
  ctx.globalAlpha=a;ctx.save();ctx.translate(W/2,H-128);ctx.scale(sc,sc);ctx.rotate(-.04);
  ctx.fillStyle='rgba(0,0,0,.55)';ctx.fillRect(-W,-34,W*2,c.sub?70:52);
  ctx.fillStyle=c.col;ctx.fillRect(-W,-36,W*2,2);ctx.fillRect(-W,c.sub?34:16,W*2,2);
  ctx.font='italic 900 44px '+F;ctx.textAlign='center';ctx.lineWidth=6;ctx.strokeStyle='#000';ctx.strokeText(c.txt,0,8);ctx.fillStyle=c.col;ctx.shadowColor=c.col;ctx.shadowBlur=18;ctx.fillText(c.txt,0,8);ctx.shadowBlur=0;
  if(c.sub){ctx.font='bold 14px '+F;ctx.fillStyle='#ffe2e8';ctx.fillText(c.sub,0,28)}ctx.restore();ctx.globalAlpha=1}
 /* impact frame: one inverted frame, then one high-contrast frame */
 if(OD.imp>0&&play){if(OD.imp>=2){ctx.globalCompositeOperation='difference';ctx.fillStyle='#fff';ctx.fillRect(0,0,W,H)}else{ctx.globalCompositeOperation='multiply';ctx.fillStyle='rgba(255,40,60,.6)';ctx.fillRect(0,0,W,H)}ctx.globalCompositeOperation='source-over';OD.imp--}
 ctx.restore()}

/* a new run or a new realm never inherits a running cinematic */
function odClear(){OD.slowT=0;OD.ts=1;OD.zT=1;OD.zoom=1;OD.lbT=0;OD.lb=0;OD.wt=0;OD.card=null;OD.imp=0;OD.lines=0;OD.pri=0;OD.lastRk=[0,0];OD.lastDt=[0,0];}
{const _rs21=reset;reset=function(){odClear();return _rs21.apply(this,arguments)}}
{const _nr21=newRealm;newRealm=function(){odClear();return _nr21.apply(this,arguments)}}
