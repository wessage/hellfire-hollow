/* ====================================================================
   v13 MENU, SKILLS & SHOP
   - D-pad UP (controller), Tab (keyboard) or the MENU button (touch) opens a
     pause menu built like Ocarina of Time's: four pages on the sides of a box
     that turns in 3D (L1 / R1, left / right, or tap the arrows).
   - EQUIPMENT: pick your weapon.  SKILLS: put any skill you own in the three
     skill inputs, or leave one empty.  SHOP: spend red orbs at a golden
     Divinity Statue.  STATUS: your run.
   - New skills: Stinger, Helm Breaker, Million Stab, Spirit Swords.
   ==================================================================== */
const PROG=(()=>{let p=null;try{p=JSON.parse(localStorage.getItem('hh_prog')||'null')}catch(e){}
 const d={own:['jc','sh','st'],slot:{jc:'jc',sh:'sh',st:'st'},hearts:0};p=Object.assign(d,p||{});if(!Array.isArray(p.own))p.own=d.own;if(!p.slot||typeof p.slot!=='object')p.slot={jc:'jc',sh:'sh',st:'st'};return p})();
function saveProg(){try{localStorage.setItem('hh_prog',JSON.stringify(PROG))}catch(e){}}
const SLOTS=[{k:'jc',n:'BACK',how:{ps:'R1 + △ + stick back',xbox:'RB + Y + stick back',nin:'R + X + stick back',kb:'Q + J + move back',touch:'RIFT button'}},
 {k:'sh',n:'FORWARD',how:{ps:'R1 + △ + stick forward',xbox:'RB + Y + stick forward',nin:'R + X + stick forward',kb:'Q + J + move forward',touch:'STORM button'}},
 {k:'st',n:'CIRCLE',how:{ps:'R1 + ○',xbox:'RB + B',nin:'R + A',kb:'Q + Shift',touch:'RUSH button'}}];
/* every skill: base three + four new ones you can buy */
const SKL={jc:{n:'RIFT CUT',s:'RIFT',d:'Slice the air. Press again at the gold flash for the big run-through.',cd:()=>SK.jc.cd},
 sh:{n:'BLADE STORM',s:'STORM',d:'Spin forward in a storm of cuts.',cd:()=>SK.sh.cd},
 st:{n:'SHADOW RUSH',s:'RUSH',d:'Dash through enemies, cutting all of them.',cd:()=>SK.st.cd},
 stg:{n:'STINGER',s:'STING',d:'A lightning lunge that pierces far ahead.',cd:()=>1.6,price:150},
 hb:{n:'HELM BREAKER',s:'HELM',d:'Leap up and smash down with a shockwave.',cd:()=>3,price:250},
 ms:{n:'MILLION STAB',s:'STAB',d:'A blur of rapid stabs, then a launching finisher.',cd:()=>4,price:350},
 ss:{n:'SPIRIT SWORDS',s:'SWORDS',d:'Eight phantom swords rain down on nearby demons.',cd:()=>8,price:600}};
const slotSkill=k=>{const v=PROG.slot[k];return v===undefined?k:v};
function slotCd(q,k){const id=slotSkill(k);return id&&SKL[id]?SKL[id].cd():1}
const padAr=q=>{const g=(PADL[(q&&q.i?kinds[1]:padKind)||'xbox']||PADL.xbox);return[g[5]+'+'+g[3]+'+↓',g[5]+'+'+g[1],g[5]+'+'+g[3]+'+↑']};
function slotRows(q,ar){return[['jc',0],['st',1],['sh',2]].map(([k,j])=>{const id=slotSkill(k);return[k,id&&SKL[id]?SKL[id].n:'- EMPTY -',ar[j]]})}

/* ---------- skills: route each input slot to the skill equipped in it ---------- */
{const _ss=startSkill;startSkill=function(k){
 const id=slotSkill(k);if(!id)return;
 if(id==='jc'||id==='sh'||id==='st'){_ss(id);if(id!==k)skCd[k]=Math.max(skCd[k]||0,SK[id].cd);return}
 if(!NSK[id])return;const t=nearest(340);if(t){const d=dist(P,t)||1;P.fx=(t.x-P.x)/d;P.fy=(t.y-P.y)/d}
 sk={k:id,t:0,n:0,set:new Set(),tgt:t,slot:k};skCd[k]=SKL[id].cd();P.swing=0;P.dashT=0;P.lx=P.ly=0;P.tauntT=0;P.inv=Math.max(P.inv,NSK[id].inv);
 banner={t:1.1,txt:SKL[id].n};sfx(360,.12,'sine',.07);NSK[id].start&&NSK[id].start()}}
const NSK={
 stg:{inv:.35,start(){sk.x0=P.x;sk.y0=P.y;sfx(900,.12,'sawtooth',.05)},
  up(dt,m){const t=sk.t;if(t<.22){const v=1250;P.x+=P.fx*v*dt;P.y+=P.fy*v*dt;ghostPush(cur,.25,'255,210,120')}
   for(const e of enemies){if(e.st==='spawn'||e.dead||sk.set.has(e))continue;if(dist(P,e)<P.r+e.r+26){sk.set.add(e);dmg(e,3.2*m,P.fx,P.fy,620);hitCut(e);shake=Math.max(shake,7);hitstop=Math.max(hitstop,.05)}}
   if(t>=.22&&!sk.e){sk.e=1;rings.push({x:P.x+P.fx*30,y:P.y+P.fy*30,t:.35,m:.35,sc:90});burst(P.x+P.fx*30,P.y+P.fy*30,14,'#ffd36a',260)}
   if(t>.34)sk=null}},
 hb:{inv:.9,start(){sk.g0=gnd(P.x,P.y,P.z);P.vz=560;sfx(500,.1,'triangle',.06)},
  up(dt,m){const t=sk.t,g=gnd(P.x,P.y,P.z);
   if(t<.34){P.vz-=1500*dt}else if(!sk.d){sk.d=1;P.vz=-1150;sfx(220,.15,'sawtooth',.06)}else P.vz-=2400*dt;
   P.z+=P.vz*dt;P.x+=P.fx*120*dt;P.y+=P.fy*120*dt;if(t>.2)ghostPush(cur,.2,'255,150,90');
   if(sk.d&&P.z<=g){P.z=g;P.vz=0;if(!sk.hit){sk.hit=1;crackRing(P.x+P.fx*20,P.y+P.fy*20,150,g);rings.push({x:P.x,y:P.y,z:g,t:.55,m:.55,sc:170});burst(P.x,P.y,30,'#ffb15a',340);shake=16;hitstop=.08;sfx(60,.4,'sawtooth',.14);sfx(120,.25,'square',.08);
     for(const e of enemies){if(e.st==='spawn'||e.dead)continue;const d=dist(P,e);if(d<130+e.r){const dx=(e.x-P.x)/(d||1),dy=(e.y-P.y)/(d||1);dmg(e,3.6*m,dx,dy,520);hitCut(e);e.stun=Math.max(e.stun||0,.6)}}}
    if(t>sk.ht0+.25||!sk.ht0)sk.ht0=sk.ht0||t;if(t>sk.ht0+.22)sk=null}
   if(sk&&t>1.6){P.z=Math.max(P.z,g);P.vz=0;sk=null}}},
 ms:{inv:.5,start(){},
  up(dt,m){const t=sk.t,iv=.065,N=14;P.x+=P.fx*30*dt;P.y+=P.fy*30*dt;
   if(sk.n<N&&t>=sk.n*iv){sk.n++;meleeHit({sh:'line',rc:1.25,w:16,dm:.42,kb:40},m);sfx(700+sk.n*25,.03,'square',.03)}
   if(sk.n>=N&&!sk.f&&t>=N*iv+.1){sk.f=1;meleeHit({sh:'line',rc:1.45,w:22,dm:2.2,kb:460},m);shake=Math.max(shake,9);burst(P.x+P.fx*60,P.y+P.fy*60,18,'#9fd0ff',300);sfx(180,.2,'sawtooth',.08)}
   if(t>N*iv+.35)sk=null}},
 ss:{inv:.6,start(){const foes=enemies.filter(e=>!e.dead&&e.st!=='spawn'&&dist(P,e)<420).sort((a,b)=>dist(P,a)-dist(P,b));
   for(let i=0;i<8;i++){const e=foes.length?foes[i%foes.length]:null,a=i/8*6.283;const x=e?e.x+rnd(-10,10):P.x+Math.cos(a)*90,y=e?e.y+rnd(-8,8):P.y+Math.sin(a)*60;
    SPSW.push({R:room,x,y,z:260+i*20,vz:0,t:-.12*i-.2,e,m:sk?1:1,done:0,ang:rnd(-.3,.3)})}sfx(1200,.3,'sine',.05)},
  up(dt,m){if(sk.t>.5)sk=null}}};
/* falling phantom swords (live in the room they were cast in) */
let SPSW=[];
function spswTick(dt){for(const s of SPSW){s.t+=dt;if(s.t<0||s.done)continue;s.vz-=2600*dt;s.z+=s.vz*dt;if(s.e&&!s.e.dead){s.x+=(s.e.x-s.x)*Math.min(1,dt*10);s.y+=(s.e.y-s.y)*Math.min(1,dt*10)}
  if(s.z<=0){s.z=0;s.done=1;s.dt=0;if(s.R===room){const m=(P.dtT>0?1.5:1)*(WP.dm||1);for(const e of enemies){if(e.dead||e.st==='spawn')continue;if(Math.hypot(e.x-s.x,e.y-s.y)<e.r+30){dmg(e,1.5*m,0,0,80);hitCut(e)}}
    burst(s.x,s.y,12,'#bfe3ff',220);rings.push({x:s.x,y:s.y,t:.3,m:.3,sc:60});sfx(1500,.05,'triangle',.04);shake=Math.max(shake,3)}}}
 for(const s of SPSW)if(s.done)s.dt=(s.dt||0)+dt;SPSW=SPSW.filter(s=>!s.done||s.dt<.5)}
function drawSpsw(){for(const s of SPSW){if(s.R!==room||s.t<0)continue;const p=pj(s.x,s.y),k=p.s,y=p.y-s.z*k,al=s.done?1-s.dt/.5:1;
 ctx.save();ctx.globalAlpha*=al;ctx.globalCompositeOperation='lighter';ctx.translate(p.x,y);ctx.rotate(s.ang);
 ctx.fillStyle='rgba(150,210,255,.35)';ctx.fillRect(-7*k,-90*k,14*k,90*k);ctx.fillStyle='#dff2ff';ctx.beginPath();ctx.moveTo(0,4*k);ctx.lineTo(-4*k,-10*k);ctx.lineTo(-3*k,-62*k);ctx.lineTo(3*k,-62*k);ctx.lineTo(4*k,-10*k);ctx.closePath();ctx.fill();
 ctx.fillStyle='#9fd0ff';ctx.fillRect(-11*k,-66*k,22*k,4*k);ctx.fillRect(-2*k,-80*k,4*k,14*k);ctx.restore()}}
{const _fxm=drawFX;drawFX=function(){_fxm();drawSpsw()}}
{const _us=updSkill;updSkill=function(dt,inp){if(sk&&NSK[sk.k]){sk.t+=dt;const m=(P.dtT>0?1.5:1)*(WP.dm||1);NSK[sk.k].up(dt,m);P.x=clamp(P.x,A.x1+P.r,A.x2-P.r);P.y=clamp(P.y,A.y1+P.r,A.y2-P.r);return}_us(dt,inp)}}
{const _stp=step;step=function(dt){_stp(dt);if(state==='play'&&SPSW.length){for(const q of PL){if(!q.room)continue;useR(q.room);use(q);spswTick(dt/Math.max(1,PL.length));flushP();flushR()}}}}
/* poses and blade trails for the new skills */
{const _sp=skillPose;skillPose=function(wt,s,ps,rg){
 if(s.k==='stg')return _sp(wt,Object.assign({},s,{k:'st',t:Math.min(s.t,.22)}),ps,rg);
 if(s.k==='hb'){SWP[wt]?SWP[wt](2,s.d?.62:.2,ps):0;return ps}
 if(s.k==='ms'){const p=(s.t*15)%1;SWP[wt]?SWP[wt](s.f?2:0,s.f?.6:.35+p*.4,ps):0;return ps}
 if(s.k==='ss')return _sp(wt,{k:'jc',t:Math.min(.4,s.t*1.6),fired:0},ps,rg);
 return _sp(wt,s,ps,rg)}}
{const _ro=ribbonOn;ribbonOn=function(rg,wt){if(sk&&(sk.k==='stg'||sk.k==='hb'||sk.k==='ms'))return true;return _ro(rg,wt)}}
/* touch skill buttons show the skill that is in each slot */
{const _tlm=tLayout;tLayout=function(){const L=_tlm();for(const b of L){if(b.n==='jc'||b.n==='sh'||b.n==='st'){const id=slotSkill(b.n);b.l=id&&SKL[id]?SKL[id].s:'-'}}
 if(state==='play')L.push({n:'menu',x:W-80,y:30,r:20,c:'#ffd36a',l:'MENU'});return L}}

/* ---------- red orb shop at golden Divinity Statues ---------- */
const SHOPI=[
 {id:'stg',k:'skill'},{id:'hb',k:'skill'},{id:'ms',k:'skill'},{id:'ss',k:'skill'},
 {id:'heart',k:'heart',n:'BLUE ORB (+1 max heart)',d:'Permanently adds a heart. Up to 4.',price:()=>300+PROG.hearts*150},
 {id:'potion',k:'potion',n:'GOLD ORB (full heal)',d:'Refills your hearts right now.',price:()=>60},
 {id:'surge',k:'surge',n:'DEVIL STAR (full surge)',d:'Fills your Demon Surge meter.',price:()=>80},
 {id:'rare',k:'weapon',r:1,n:'RARE WEAPON',d:'A random rare weapon.',price:()=>220},
 {id:'leg',k:'weapon',r:3,n:'LEGENDARY WEAPON',d:'A random legendary weapon. Very expensive!',price:()=>1500}];
const shopName=it=>it.k==='skill'?SKL[it.id].n:it.n,shopDesc=it=>it.k==='skill'?SKL[it.id].d:it.d,shopPrice=it=>it.k==='skill'?SKL[it.id].price:it.price();
function shopOwned(it){return it.k==='skill'?PROG.own.includes(it.id):it.k==='heart'?PROG.hearts>=4:false}
function nearStatue(q){const R=q.room;if(!R||!R.plats)return false;return R.plats.some(p=>p.statue&&Math.hypot(q.P.x-(p.x+p.w/2),q.P.y-(p.y+p.d/2))<110)}
function applyHearts(q){const base=12;q.P.max=Math.max(q.P.max,base+PROG.hearts*2)}
function buy(q,it){use(q);const price=shopPrice(it);
 if(!nearStatue(q))return'Stand next to a golden Divinity Statue to buy.';
 if(shopOwned(it))return'You already have that.';
 if(orbs<price)return'Not enough red orbs ('+orbs+' / '+price+').';
 orbs-=price;sfx(880,.12,'triangle',.07);sfx(1320,.2,'triangle',.06);
 if(it.k==='skill'){PROG.own.push(it.id);const empty=SLOTS.find(s=>!slotSkill(s.k));if(empty)PROG.slot[empty.k]=it.id;saveProg();flushP();return'Learned '+SKL[it.id].n+'! Equip it on the SKILLS page.'}
 if(it.k==='heart'){PROG.hearts++;saveProg();for(const o of PL){applyHearts(o);o.P.hp=o.P.max}flushP();return'Max hearts up!'}
 if(it.k==='potion'){P.hp=P.max;flushP();return'Hearts refilled.'}
 if(it.k==='surge'){P.dtMeter=100;flushP();return'Demon Surge is full.'}
 if(it.k==='weapon'){const w=genWeapon(it.r);w.r=Math.max(w.r,it.r);w.col=RAR[w.r][1];q.inv.push(w);flushP();return'Got '+RAR[w.r][0]+' '+w.name+' ('+w.t+')!'}
 flushP();return''}
/* every realm's first room gets a statue (it is a small solid pedestal you can stand on) */
{const _nr=newRealm;newRealm=function(){_nr();try{const R=world[1][0],cy=(A.y1+A.y2)/2;if(R&&!R.plats.some(p=>p.statue))R.plats.push({x:A.x1+R.w/2+150,y:cy-120,w:56,d:40,h:18,sk:R.th||0,ow:0,sc:1,t:'blk',statue:1});for(const q of PL)applyHearts(q),q.P.hp=q.P.max}catch(e){}}}
{const _dp=drawPlat;drawPlat=function(pl){if(!pl.statue)return _dp(pl);drawStatue(pl)}}
function drawStatue(pl){const cx=pl.x+pl.w/2,cy=pl.y+pl.d/2,p=pj(cx,cy),k=p.s,h=pl.h,gl=.5+.5*Math.sin(time*3);
 const near=(RP||[]).some(q=>!q.P.dead&&Math.hypot(q.P.x-cx,q.P.y-cy)<110);
 wd(cx,cy,()=>{ctx.fillStyle='rgba(255,200,90,'+(.12+.1*gl)+')';ctx.beginPath();ctx.arc(0,0,70,0,7);ctx.fill()});
 const x=p.x,y=p.y,K=k;
 ctx.fillStyle='#3a2c18';ctx.fillRect(x-30*K,y-h*K,60*K,h*K);ctx.fillStyle='#6b5530';ctx.beginPath();ctx.ellipse(x,y-h*K,30*K,10*K,0,0,7);ctx.fill();
 const top=y-h*K,g=ctx.createLinearGradient(x-22*K,top-120*K,x+22*K,top);g.addColorStop(0,'#fff1b8');g.addColorStop(.45,'#e0a83a');g.addColorStop(1,'#7a4c12');
 ctx.fillStyle=g;ctx.strokeStyle='#2a1606';ctx.lineWidth=2;
 ctx.beginPath();ctx.moveTo(x-20*K,top);ctx.lineTo(x-14*K,top-70*K);ctx.lineTo(x-30*K,top-92*K);ctx.lineTo(x-22*K,top-98*K);ctx.lineTo(x-8*K,top-84*K);ctx.lineTo(x+8*K,top-84*K);ctx.lineTo(x+22*K,top-98*K);ctx.lineTo(x+30*K,top-92*K);ctx.lineTo(x+14*K,top-70*K);ctx.lineTo(x+20*K,top);ctx.closePath();ctx.fill();ctx.stroke();
 ctx.beginPath();ctx.arc(x,top-100*K,12*K,0,7);ctx.fill();ctx.stroke();
 for(const sd of[-1,1]){ctx.beginPath();ctx.moveTo(x+sd*8*K,top-82*K);ctx.quadraticCurveTo(x+sd*46*K,top-130*K,x+sd*58*K,top-70*K);ctx.quadraticCurveTo(x+sd*34*K,top-96*K,x+sd*10*K,top-72*K);ctx.closePath();ctx.fill();ctx.stroke()}
 ctx.save();ctx.globalCompositeOperation='lighter';const o=ctx.createRadialGradient(x,top-60*K,2,x,top-60*K,26*K);o.addColorStop(0,'rgba(255,60,90,'+(.7+.3*gl)+')');o.addColorStop(1,'rgba(255,60,90,0)');ctx.fillStyle=o;ctx.beginPath();ctx.arc(x,top-60*K,26*K,0,7);ctx.fill();ctx.restore();
 if(near)T('DIVINITY STATUE - open the MENU to shop',x,top-142*K,12,'#ffe27a')}

/* ---------- the menu (an Ocarina of Time style turning box of pages) ---------- */
const MENU={open:false,page:0,rot:0,from:0,dir:0,cur:[0,0,0,0],pick:-1,msg:'',msgT:0,req:false,lmx:0,lmy:0,lr1:false,q:0,t:0};
const MPAGES=['EQUIPMENT','SKILLS','SHOP','STATUS'];
const MFW=640,MFH=372;let mCan=null,mCan2=null;
function mkMC(){try{const c=document.createElement('canvas');c.width=MFW;c.height=MFH;return c}catch(e){return null}}
function openMenu(qi){if(state!=='play')return;MENU.open=true;MENU.lmx=1;MENU.lmy=-1;MENU.lr1=true;try{TUT.menuSeen=1}catch(e){}MENU.q=qi||0;MENU.pick=-1;MENU.msg='';MENU.dir=0;MENU.rot=0;MENU.t=0;state='menu';sfx(520,.08,'triangle',.06);sfx(780,.12,'triangle',.05);
 if(nearStatue(PL[MENU.q]||PL[0]))MENU.page=2}
function closeMenu(){MENU.open=false;if(state==='menu')state='play';sfx(400,.08,'triangle',.05)}
function turnMenu(d){if(MENU.dir)return;MENU.from=MENU.page;MENU.page=(MENU.page+d+4)%4;MENU.dir=d;MENU.rot=0;MENU.pick=-1;sfx(300,.12,'sine',.05)}
function menuRows(pg,q){if(pg===0)return q.inv.length;if(pg===1)return MENU.pick>=0?PROG.own.length+1:3;if(pg===2)return SHOPI.length;return 0}
function menuAct(q,back){const pg=MENU.page,c=MENU.cur[pg];
 if(back){if(pg===1&&MENU.pick>=0){MENU.pick=-1;return}closeMenu();return}
 if(pg===0){if(q.inv[c]){q.wi=c;q.WP=q.inv[c];if(cur===q)WP=q.WP;MENU.msg='Equipped '+q.WP.name;MENU.msgT=2;sfx(700,.08,'triangle',.06)}}
 else if(pg===1){if(MENU.pick<0){MENU.pick=c;MENU.cur[1]=0;return}
  const slot=SLOTS[MENU.pick].k,id=c<PROG.own.length?PROG.own[c]:null;
  if(id){for(const s of SLOTS)if(slotSkill(s.k)===id&&s.k!==slot)PROG.slot[s.k]=slotSkill(slot)}
  PROG.slot[slot]=id;saveProg();MENU.msg=id?SKL[id].n+' -> '+SLOTS[MENU.pick].n:SLOTS[MENU.pick].n+' is now empty';MENU.msgT=2.5;MENU.cur[1]=MENU.pick;MENU.pick=-1;sfx(760,.1,'triangle',.06)}
 else if(pg===2){MENU.msg=buy(q,SHOPI[c]);MENU.msgT=3}}
function menuTick(dt,I,J){
 MENU.t+=dt;if(MENU.msgT>0)MENU.msgT-=dt;
 if(MENU.dir){MENU.rot+=dt/.38;if(MENU.rot>=1){MENU.rot=0;MENU.dir=0}return}
 const q=PL[MENU.q]||PL[0];if(!q){closeMenu();return}
 if(MENU.t<.15){MENU.lmx=I.mx;MENU.lmy=I.my;MENU.lr1=I.r1;return}
 const ux=Math.abs(I.mx)>.6&&Math.abs(MENU.lmx)<=.6?Math.sign(I.mx):0,uy=Math.abs(I.my)>.6&&Math.abs(MENU.lmy)<=.6?Math.sign(I.my):0;MENU.lmx=I.mx;MENU.lmy=I.my;
 const r1e=I.r1&&!MENU.lr1;MENU.lr1=I.r1;
 if(I.pause||(MENU.tab&&MENU.t>.2)){MENU.tab=0;closeMenu();return}MENU.tab=0;
 const td=ux||((r1e||I.mrt)?1:0)||((I.next||I.prev||I.mlt)?-1:0);if(td){turnMenu(td);return}
 if(uy){const n=menuRows(MENU.page,q);if(n)MENU.cur[MENU.page]=(MENU.cur[MENU.page]+uy+n)%n;sfx(500,.03,'square',.03)}
 if(I.dash)menuAct(q,true);else if(I.confirm||I.atk)menuAct(q,false)}
/* inputs: D-pad up / Tab / MENU button open it */
{const _pdm=padRead;padRead=function(p,I,slot){const prv=prevs[p.index]||{},up=!!(p.buttons[12]&&p.buttons[12].pressed)&&!prv[12];_pdm(p,I,slot);
 if(up&&state==='play'&&!(PL[slot||0]&&PL[slot||0].WP&&PL[slot||0].WP.oc)){MENU.req=true;MENU.reqQ=slot||0}}}
try{addEventListener('keydown',e=>{if(e.code==='Tab'){e.preventDefault();if(state==='play'){MENU.req=true;MENU.reqQ=0}else if(state==='menu')MENU.tab=1}})}catch(e){}
{const _trm=touchRead;touchRead=function(I){const m=TC.prs&&TC.prs.menu;_trm(I);if(m&&state==='play'){MENU.req=true;MENU.reqQ=0}}}
{const _frm=frame;frame=function(now){
 if(MENU.req){MENU.req=false;if(state==='play')openMenu(MENU.reqQ)}
 if(state==='menu'){const dt=Math.max(0,Math.min(.05,(now-last)/1000));last=now;const IN=readInputs();INP=IN;try{menuTick(dt,IN[0]||mkInp(),IN[1]||mkInp())}catch(e){glitch&&glitch('menu',e);closeMenu()}render();requestAnimationFrame(frame);return}
 _frm(now)}}
/* touch: tap tabs, arrows, rows, the buttons at the bottom */
{const _utm=uiTap;uiTap=function(x,y){if(state!=='menu')return _utm(x,y);const q=PL[MENU.q]||PL[0];
 if(MENU.dir)return;
 if(y<66){for(let i=0;i<4;i++){const tx=480+(i-1.5)*150;if(Math.abs(x-tx)<70){if(i!==MENU.page){const d=((i-MENU.page+4)%4)===3?-1:1;turnMenu(d)}return}}}
 if(x<150&&y>150&&y<420){turnMenu(-1);return}if(x>810&&y>150&&y<420){turnMenu(1);return}
 if(y>478){if(x<480)menuAct(q,true);else menuAct(q,false);return}
 const lx=x-(480-MFW/2),ly=y-(270-MFH/2)-8;if(lx<0||lx>MFW||ly<0||ly>MFH)return;
 const n=menuRows(MENU.page,q);if(!n)return;const row=rowAt(MENU.page,lx,ly);if(row>=0&&row<n){if(MENU.cur[MENU.page]===row)menuAct(q,false);else MENU.cur[MENU.page]=row}}}
function rowAt(pg,lx,ly){if(pg===1){if(MENU.pick<0)return lx<330&&ly>70?Math.floor((ly-70)/86):-1;return lx>330&&ly>64?Math.floor((ly-64)/34):-1}return pg===2?(ly>60?Math.floor((ly-60)/29):-1):(ly>64?Math.floor((ly-64)/40):-1)}

/* page painting (on an offscreen canvas c) */
function PT(c,s,x,y,sz,col,al){c.font='bold '+sz+'px '+F;c.textAlign=al||'left';c.fillStyle='#000';c.fillText(s,x+1.5,y+1.5);c.fillStyle=col;c.fillText(s,x,y)}
function wrapT(c,s,x,y,w,sz,col){const words=String(s).split(' ');let line='',yy=y;const cw=sz*.6;for(const wd_ of words){if((line+wd_).length*cw>w&&line){PT(c,line,x,yy,sz,col);line='';yy+=sz+4}line+=wd_+' '}if(line)PT(c,line,x,yy,sz,col)}
function devKind(){const d=typeof tutDev==='function'?tutDev():'kb';return d==='pad'?(padKind||'xbox'):d}
function paintPage(c,pg){const q=PL[MENU.q]||PL[0];use(q);flushP();
 const g=c.createLinearGradient(0,0,0,MFH);g.addColorStop(0,'#2a1530');g.addColorStop(1,'#120812');c.fillStyle=g;c.fillRect(0,0,MFW,MFH);
 c.strokeStyle='#c9a24a';c.lineWidth=4;c.strokeRect(2,2,MFW-4,MFH-4);c.strokeStyle='rgba(201,162,74,.4)';c.lineWidth=1;c.strokeRect(10,10,MFW-20,MFH-20);
 PT(c,MPAGES[pg],MFW/2,40,24,'#ffd36a','center');PT(c,'RED ORBS '+q.orbs,MFW-22,40,14,'#ff6a86','right');
 const cr=MENU.cur[pg],sel=(i,y,h,x0,w)=>{if(i===cr){c.fillStyle='rgba(255,90,120,.28)';c.fillRect(x0||20,y-h+8,w||MFW-40,h);c.strokeStyle='#ff7a96';c.strokeRect((x0||20)+.5,y-h+8.5,(w||MFW-40)-1,h-1)}};
 if(pg===0){q.inv.forEach((w,i)=>{if(i>7)return;const y=64+i*40+26;sel(i,y,38);const on=i===q.wi;PT(c,(on?'▶ ':'  ')+w.name,32,y,16,RAR[w.r][1]);PT(c,RAR[w.r][0]+' '+w.t,330,y,13,'#cbb8c0');
   if(!w.oc){const bars=[['PWR',w.dm/2.4],['RCH',w.rc/1.6],['SPD',w.sp/1.4]];bars.forEach((b,j)=>{const bx=470+j*54;c.fillStyle='#2a1a22';c.fillRect(bx,y-11,44,7);c.fillStyle=['#ff6a6a','#6ac6ff','#9be08a'][j];c.fillRect(bx,y-11,44*clamp(b[1],0,1),7);PT(c,b[0],bx,y+6,9,'#9a8a90')})}else PT(c,'plays songs',470,y,12,'#9fe8ff')})}
 else if(pg===1){const dk=devKind();
  SLOTS.forEach((s,i)=>{const y=70+i*86;if(MENU.pick<0)sel(i,y+70,80,20,300);else if(MENU.pick===i){c.fillStyle='rgba(255,211,106,.2)';c.fillRect(20,y-2,300,80)}
   const id=slotSkill(s.k);PT(c,s.n,34,y+22,13,'#c9b9c4');PT(c,s.how[dk]||s.how.kb,34,y+40,11,'#9fe8ff');PT(c,id?SKL[id].n:'- EMPTY -',34,y+64,18,id?'#fff':'#7a6a70')});
  if(MENU.pick>=0){PT(c,'Choose a skill for '+SLOTS[MENU.pick].n,340,60,13,'#ffd36a');
   [...PROG.own,null].forEach((id,i)=>{const y=64+i*34+26;sel(i,y,32,334,286);PT(c,id?SKL[id].n:'- leave empty -',346,y,15,id?'#fff':'#9a8a90')});
   const hid=PROG.own[cr];if(hid)wrapT(c,SKL[hid].d,346,MFH-40,270,11,'#c9b9c4')}
  else{PT(c,'SKILLS YOU OWN',346,70,13,'#ffd36a');PROG.own.forEach((id,i)=>PT(c,'• '+SKL[id].n,350,96+i*24,13,'#e6d6dc'));wrapT(c,'Pick a slot, then a skill. Buy more skills at a golden Divinity Statue.',346,MFH-58,270,11,'#9a8a90')}}
 else if(pg===2){const ns=nearStatue(q);
  SHOPI.forEach((it,i)=>{const y=60+i*29+22;sel(i,y,28);const own=shopOwned(it),pr=shopPrice(it),can=ns&&!own&&q.orbs>=pr;PT(c,shopName(it),32,y,14,own?'#7a6a70':can?'#fff':'#b8a8b0');PT(c,own?'OWNED':pr+' orbs',MFW-32,y,14,own?'#7fe39a':q.orbs>=pr?'#ff8aa0':'#7a5a62','right')});
  const it=SHOPI[cr];if(it)wrapT(c,shopDesc(it),32,MFH-16,MFW-64,11,'#c9b9c4');
  if(!ns){c.fillStyle='rgba(10,4,10,.72)';c.fillRect(20,52,MFW-40,MFH-90);PT(c,'Find a golden DIVINITY STATUE',MFW/2,170,20,'#ffd36a','center');PT(c,'(every realm has one in its first room)',MFW/2,198,13,'#c9b9c4','center');PT(c,'Stand next to it and open this menu to shop.',MFW/2,224,13,'#c9b9c4','center')}}
 else{const L=[['Red orbs',q.orbs],['Hearts',(q.P.max/2)+' (bought +'+PROG.hearts+')'],['Kills',q.kills],['Best combo',q.maxCombo],['Score',q.score],['Realm',realm],['Mode',DIF.n],['Weapons carried',q.inv.length]];
  L.forEach((r,i)=>{const y=82+i*30;PT(c,r[0],36,y,14,'#c9b9c4');PT(c,String(r[1]),220,y,14,'#fff')});
  PT(c,'EQUIPPED SKILLS',390,82,13,'#ffd36a');SLOTS.forEach((s,i)=>{const id=slotSkill(s.k);PT(c,s.n+': '+(id?SKL[id].n:'empty'),390,108+i*24,12,'#e6d6dc')});
  wrapT(c,'Tip: red orbs come from demons. Spend them at golden statues on new skills, hearts and weapons.',390,210,220,11,'#9a8a90')}}
/* draw a page face of the turning box, sliced into strips with perspective */
function drawFace(src,ang){const cx=480,cy=278,D=1100,d=MFW/2,N=48;const ca=Math.cos(ang),sa=Math.sin(ang);if(ca<=.02)return;
 for(let i=0;i<N;i++){const u0=i/N-.5,u1=(i+1)/N-.5,X0=u0*MFW*ca+d*sa,Z0=-u0*MFW*sa+d*ca-d,X1=u1*MFW*ca+d*sa,Z1=-u1*MFW*sa+d*ca-d,s0=D/(D-Z0),s1=D/(D-Z1),x0=cx+X0*s0,x1=cx+X1*s1,sm=(s0+s1)/2,hh=MFH/2*sm*.98;
  const sx=i*MFW/N,sw=MFW/N;try{ctx.drawImage(src,sx,0,sw,MFH,Math.min(x0,x1),cy-hh,Math.abs(x1-x0)+.8,hh*2)}catch(e){}
  const sh=(1-ca)*.6;if(sh>.01){ctx.fillStyle='rgba(0,0,0,'+sh+')';ctx.fillRect(Math.min(x0,x1),cy-hh,Math.abs(x1-x0)+.8,hh*2)}}}
function drawMenu(){if(state!=='menu')return;
 mCan=mCan||mkMC();mCan2=mCan2||mkMC();if(!mCan)return;
 ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='rgba(6,2,8,.78)';ctx.fillRect(0,0,W,H);
 const c1=mCan.getContext('2d'),c2=mCan2.getContext('2d'),e=MENU.dir?eo3(Math.min(1,MENU.rot)):0;
 if(MENU.dir){paintPage(c1,MENU.from);paintPage(c2,MENU.page);const a=-MENU.dir*e*Math.PI/2;
  /* the outgoing face turns away, the new one swings in from the side */
  const fa=[[mCan,a],[mCan2,a+MENU.dir*Math.PI/2]].sort((p,q)=>Math.cos(p[1])-Math.cos(q[1]));for(const f of fa)drawFace(f[0],f[1])}
 else{paintPage(c1,MENU.page);drawFace(mCan,0)}
 for(let i=0;i<4;i++){const tx=480+(i-1.5)*150,on=i===MENU.page;ctx.fillStyle=on?'rgba(255,211,106,.25)':'rgba(255,255,255,.06)';ctx.fillRect(tx-66,16,132,34);ctx.strokeStyle=on?'#ffd36a':'#5a4a50';ctx.strokeRect(tx-65.5,16.5,131,33);T(MPAGES[i],tx,39,14,on?'#ffd36a':'#9a8a90')}
 const pul=.5+.5*Math.sin(time*5);T('◀',70,288,34,'rgba(255,211,106,'+(.5+.5*pul)+')');T('▶',890,288,34,'rgba(255,211,106,'+(.5+.5*pul)+')');
 const dk=devKind(),G=PADL[padKind||'xbox']||PADL.xbox;
 const hint=dk==='touch'?'Tap a row to pick it, tap again to use it.  Tap the arrows or tabs to turn the box.':dk==='kb'?'Arrows / WASD move   Enter choose   Shift back   Q / E or left / right turn   Tab close':'Stick / D-pad move   '+G[0]+' choose   '+G[1]+' back   '+G[4]+' / '+G[5]+' or left / right turn   '+G[9]+' close';
 T(hint,480,474,12,'#c9b9c4');
 if(dk==='touch'){ctx.fillStyle='rgba(255,255,255,.08)';ctx.fillRect(250,486,220,40);ctx.fillRect(490,486,220,40);T('BACK / CLOSE',360,512,14,'#ffd0d8');T('CHOOSE',600,512,14,'#ffd36a')}
 if(MENU.msgT>0&&MENU.msg){ctx.globalAlpha=Math.min(1,MENU.msgT);T(MENU.msg,480,456,15,'#8dffb0');ctx.globalAlpha=1}
 ctx.restore()}
{const _rm=render;render=function(){if(state==='menu'){const s0=state;state='play';try{_rm()}finally{state=s0}drawMenu();return}_rm()}}
/* keyboard Q / E also turn the box while the menu is open */
{const _kbm=kbInput;kbInput=function(){const I=_kbm();if(state==='menu'){if(pr.KeyE)I.mrt=true;if(pr.KeyQ)I.mlt=true;if(pr.ShiftLeft||pr.ShiftRight)I.dash=true}return I}}
/* a small reminder on the HUD */
{const _hm=hudP;hudP=function(q,a,b){_hm(q,a,b);if(q.i||state!=='play')return;const dk=devKind();T(dk==='touch'?'':dk==='kb'?'TAB: MENU':'D-PAD ↑: MENU',a+8,H-80,10,'#c9a24a','left')}}
