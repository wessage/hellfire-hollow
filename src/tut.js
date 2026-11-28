/* ====================================================================
   v11 TUTORIAL - a practice hall with monsters that cannot hurt you and
   step-by-step prompts that match what you are playing on:
   touch screen (the real on-screen buttons light up), PlayStation, Xbox,
   Switch controllers (the real button names) or keyboard.
   ==================================================================== */
const TUT={on:false,i:0,t:0,g:{},mv:0,lx:0,ly:0,done:false,adv:0,go:false,skip:false,tap:null,l3:false,spawnT:0,prev:{}};
/* which kind of input was used last (a controller can also send key events on Android, so a key right after a pad press counts as the pad) */
try{addEventListener('keydown',e=>{TUT.tk=performance.now()})}catch(e){}
try{cv.addEventListener('pointerdown',e=>{if(e.pointerType!=='mouse')TUT.tt=performance.now()})}catch(e){}
function tutDev(){const k=TUT.tk||0,p=TUT.tp||0,t=TUT.tt||0,m=Math.max(k,p,t);
 if(!m)return hasPad[0]?'pad':TC.on?'touch':'kb';
 if(m===t&&t>0)return'touch';
 if(hasPad[0]&&p&&m-p<250)return'pad';
 return m===k?'kb':'pad'}
const PADL={ps:{0:'✕',1:'○',2:'□',3:'△',4:'L1',5:'R1',6:'L2',7:'R2',8:'SELECT',9:'OPTIONS',10:'L3',11:'R3'},
 xbox:{0:'A',1:'B',2:'X',3:'Y',4:'LB',5:'RB',6:'LT',7:'RT',8:'VIEW',9:'MENU',10:'LS',11:'RS'},
 nin:{0:'B',1:'A',2:'Y',3:'X',4:'L',5:'R',6:'ZL',7:'ZR',8:'-',9:'+',10:'LS',11:'RS'}};
const PADC={ps:{0:'#6f9cff',1:'#ff6f83',2:'#ff9be0',3:'#5fdc9f'},xbox:{0:'#5fdc7f',1:'#ff6a6a',2:'#6f9cff',3:'#ffd45a'},nin:{}};
/* chip tokens: {l:label,c:colour,w:'+'|'then'|'txt'} */
const cB=n=>({b:n});
const cA=()=>({b:'A'});
const rsChip=c=>{if(c.b===undefined)return c;const k=padKind||'xbox';if(c.b==='A')c={b:k==='nin'?1:0};return{l:(PADL[k]||PADL.xbox)[c.b],c:(PADC[k]||{})[c.b]||'#d6dcec',r:c.b<4}};
const cK=s=>({l:s,c:'#d6dcec',k:1}),cT=s=>({l:s,t:1}),cP={l:'+',p:1};
const AIRQ=()=>P.z>gnd(P.x,P.y,P.z)+8;
const TS=[
 {ti:'MOVE',tx:()=>'Walk around the room.',kb:[cK('W'),cK('A'),cK('S'),cK('D'),cT('or arrow keys')],pad:[cT('LEFT STICK')],tc:['stick'],mons:0,ok:()=>TUT.mv>320},
 {ti:'JUMP',tx:()=>'Jump! Try hopping onto the stone blocks.',kb:[cK('SPACE')],pad:[cB(0)],tc:['jump'],mons:0,ok:e=>e.jump},
 {ti:'DOUBLE JUMP',tx:()=>'Press jump again while you are in the air.',kb:[cK('SPACE'),cT('twice')],pad:[cB(0),cT('twice')],tc:['jump'],mons:0,ok:e=>e.dj},
 {ti:'DASH',tx:()=>'Dash to dodge. You are safe while dashing.',kb:[cK('SHIFT')],pad:[cB(1)],tc:['dash'],mons:0,ok:e=>e.dash},
 {ti:'SWORD',tx:()=>'Slash the imps with your weapon. Hit 3 times.',kb:[cK('J')],pad:[cB(3)],tc:['atk'],mons:2,ok:(e,g)=>(g.n=(g.n||0)+(e.swing?1:0))>=3},
 {ti:'3-HIT COMBO',tx:()=>'Keep tapping: the third hit is a big finisher!',kb:[cK('J'),cT('x3')],pad:[cB(3),cT('x3')],tc:['atk'],mons:2,ok:e=>e.swing&&P.step===2},
 {ti:'AIR ATTACK',tx:()=>'Jump, then attack in the air. The blade follows you!',kb:[cK('SPACE'),cP,cK('J')],pad:[cB(0),cP,cB(3)],tc:['jump','atk'],mons:2,ok:e=>e.swing&&AIRQ()},
 {ti:'GUN',tx:()=>'Shoot the imps. Hold the button to keep firing.',kb:[cK('L'),cT('hold')],pad:[cB(2),cT('hold')],tc:['shoot'],mons:2,ok:(e,g)=>(g.n=(g.n||0)+(e.shot?1:0))>=3},
 {ti:'LOCK ON',tx:()=>'Hold lock-on near an imp. Your attacks aim at it.',kb:[cK('Q'),cT('hold')],pad:[cB(5),cT('hold')],tc:['lock'],mons:2,ok:e=>e.lock},
 {ti:'SHADOW RUSH',tx:()=>'Dash THROUGH the imps with a skill rush.',kb:[cK('Q'),cP,cK('SHIFT')],pad:[cB(5),cP,cB(1)],tc:['st'],mons:3,ok:e=>e.sk==='st'},
 {ti:'BLADE STORM',tx:()=>'Whirl your blades. Push the stick TOWARD the imps while you attack.',kb:[cK('Q'),cP,cK('J'),cT('+ move toward imps')],pad:[cB(5),cP,cB(3),cT('+ stick toward imps')],tc:['sh'],mons:3,ok:e=>e.sk==='sh'},
 {ti:'RIFT CUT',tx:()=>'Pull the stick BACK (away from the imps) while you attack.',kb:[cK('Q'),cP,cK('J'),cT('+ move away from imps')],pad:[cB(5),cP,cB(3),cT('+ stick away from imps')],tc:['jc'],mons:3,ok:e=>e.sk==='jc'},
 {ti:'PERFECT RIFT',tx:()=>'Start a Rift Cut, then press the skill again when the ring flashes GOLD!',kb:[cK('Q'),cP,cK('J'),cT('+ away, then again at the flash')],pad:[cB(5),cP,cB(3),cT('+ back, then again at the flash')],tc:['jc'],mons:3,ok:e=>e.run},
 {ti:'TAUNT',tx:()=>'Taunt to raise your STYLE rank. It gives less every time!',kb:[cK('T')],pad:[cB(8),cT('or'),cB(11)],tc:['taunt'],mons:2,ok:e=>e.taunt},
 {ti:'WEAPONS',tx:()=>'Switch weapons. Each one fights in its own way!',kb:[cK('R'),cT('or'),cK('F')],pad:[cB(4),cT('or'),cB(6)],tc:['prev','next'],mons:2,ok:e=>e.wp},
 {ti:'OCARINA',tx:()=>'Keep switching until you hold the Spirit Ocarina.',kb:[cK('R'),cT('or'),cK('F')],pad:[cB(4),cT('or'),cB(6)],tc:['prev','next'],mons:0,enter:tutClear,ok:()=>!!WP.oc},
 {ti:'PLAY NOTES',tx:()=>'Play 3 notes. Every button is a different note.',kb:[cK('SPACE'),cK('I'),cK('K'),cK('J'),cK('L')],pad:[cA(),cT('+ RIGHT STICK up / down / left / right')],tc:['A','U','D','L','R'],mons:0,ok:(e,g)=>(g.n=(g.n||0)+(e.note?1:0))>=3},
 {ti:'TUNE DOOR',tx:()=>'A tune tablet appeared! Play the 5 notes floating above it, in order.',kb:[cK('SPACE'),cT('= A'),cK('I'),cK('K'),cK('J'),cK('L'),cT('= arrows')],pad:[cA(),cT('= A note'),cT('RIGHT STICK = arrow notes')],tc:['A','U','D','L','R'],mons:0,enter:tutTablet,ok:()=>!!(room.tablet&&room.tablet.open)},
 {ti:'SECRET PORTAL',tx:()=>'It opened! Switch to a weapon, then walk into the glowing portal.',kb:[cK('R'),cT('then'),cK('W'),cK('A'),cK('S'),cK('D')],pad:[cB(4),cT('then'),cT('LEFT STICK')],tc:['next','stick'],mons:0,ok:e=>e.portal},
 {ti:'MENU',tx:()=>'Open the menu to change skills, weapons and shop. Then close it.',kb:[cK('TAB')],pad:[cT('D-PAD UP')],tc:['menu'],mons:0,ok:()=>!!TUT.menuSeen}];
/* clear leftover imps before the quiet ocarina lessons */
function tutClear(){for(const e of enemies){if(e.dead)continue;burst(e.x,e.y,12,'#9fe8ff',200);e.dead=1}}
/* a tune tablet close to the hero, and the portal it opens */
function tutTablet(){
 /* tablet and portal go on open floor near the hero (never on a block, so the portal can be walked into) */
 const free=(x,y,r)=>!room.plats.some(p=>x>p.x-r&&x<p.x+p.w+r&&y>p.y-r&&y<p.y+p.d+r);
 let best=null;for(let k=0;k<40&&!best;k++){const a=k*.61,d=150+(k%4)*30,x=clamp(P.x+Math.cos(a)*d,A.x1+120,A.x2-220),y=clamp(P.y+Math.sin(a)*d*.6,A.y1+70,A.y2-90),px=clamp(x+150,A.x1+80,A.x2-70),py=clamp(y+60,A.y1+60,A.y2-60);
  if(free(x,y,40)&&free(px,py,50)&&Math.hypot(P.x-x,P.y-y)<300)best={x,y,px,py}}
 if(!best)best={x:clamp(P.x+160,A.x1+120,A.x2-220),y:P.y,px:clamp(P.x+300,A.x1+80,A.x2-70),py:clamp(P.y+60,A.y1+60,A.y2-60)};
 room.tablet={x:best.x,y:best.y,z:0,song:['A','R','L','U','D'],open:0,px:best.px,py:best.py,pg:{}};
 burst(best.x,best.y,24,'#9fe8ff',220);sfx(520,.2,'triangle',.06)}
/* the on-screen text for each way to play */
function tutChips(S,dev){return(dev==='touch'?[]:dev==='pad'?S.pad:S.kb).map(rsChip)}
function tutSkipLabel(dev){return dev==='touch'?'tap SKIP':dev==='pad'?'skip: '+((PADL[padKind]||PADL.xbox)[10]):'skip: N'}

/* ---------- start / stop ---------- */
function startTutorial(){
 TUT.starting=true;reset();TUT.starting=false;
 const q=PL[0],R=q.room,cy=(A.y1+A.y2)/2;
 Object.assign(R,{tut:1,type:'tutorial',w:48*22,cleared:1,locked:0,chestObj:null,secretObj:null,tablet:null,th:0,plats:[]});
 R.plats.push({x:A.x1+640,y:cy-70,w:105,d:80,h:44,sk:0,ow:0,sc:1,t:'blk'},{x:A.x1+745,y:cy-70,w:105,d:80,h:88,sk:0,ow:0,sc:1,t:'blk'},{x:A.x1+420,y:cy+110,w:120,d:70,h:44,sk:0,ow:0,sc:1,t:'blk'});
 const mw=(t,n)=>Object.assign({},START,{t,name:n},WT.find(w=>w.t===t)||{});
 q.inv=[START,mw('Greatsword','Great Cleaver'),mw('Twin Blades','Twin Fangs'),mw('Spear','Hollow Spear'),mw('Scythe','Reaper Scythe'),OCW];q.wi=0;q.WP=START;
 Object.assign(TUT,{menuSeen:0,on:true,i:0,t:0,g:{},mv:0,lx:0,ly:0,done:false,adv:0,skip:false,tap:null,spawnT:0,prev:{},doneT:0});
 flushP();flushR();curR=null;useR(R);fade=1;banner={t:2.4,txt:'PRACTICE ROOM'};flushR();state='play'}
{const _rs=reset;reset=function(){if(!TUT.starting)TUT.on=false;_rs()}}
{const _hu=hurt;hurt=function(n,air){if(TUT.on)return false;return _hu(n,air)}}
{const _dd=drawDoors;drawDoors=function(){if(room&&room.tut)return;_dd()}}
{const _dm=drawMini;drawMini=function(){if(room&&room.tut)return;_dm()}}

/* ---------- per-frame logic (runs inside the room logic of the practice hall) ---------- */
function tutEnemies(want){
 TUT.spawnT-=1/60;
 const n=enemies.filter(e=>!e.dead).length;
 if(n<want&&TUT.spawnT<=0){TUT.spawnT=.9;const a=rnd(0,6.283),x=clamp(P.x+Math.cos(a)*rnd(190,300),A.x1+70,A.x2-70),y=clamp(P.y+Math.sin(a)*rnd(110,190),A.y1+60,A.y2-60);const e=mk('imp',x,y,0);e.hp=e.mx=Math.max(6,Math.round(e.hp*.8));enemies.push(e)}}
function tutTick(dt,pls){
 const q=PL[0];if(!q||q.P.dead&&false)return;use(q);
 P.hp=P.max;P.dead=0;
 const pv=TUT.prev,gh=gnd(P.x,P.y,P.z),air=P.z>gh+5;
 TUT.t+=dt;
 if(Math.hypot(P.x-TUT.lx,P.y-TUT.ly)<80)TUT.mv+=Math.hypot(P.x-TUT.lx,P.y-TUT.ly);TUT.lx=P.x;TUT.ly=P.y;
 const ev={jump:air&&!pv.air&&P.vz>0||(air&&!pv.air),dj:!!P.dj&&!pv.dj,dash:P.dashT>0&&!(pv.dash>0),swing:P.swing>0&&!(pv.swing>0),shot:P.gunT>0&&!(pv.gun>0),
  sk:sk&&!pv.sk?sk.k:null,run:!!(sk&&sk.run),taunt:P.tauntT>0&&!(pv.taunt>0),lock:!!P.lock&&!pv.lock,wp:pv.wp&&pv.wp!==WP.name,note:!!P.ocN&&P.ocT!==pv.ocT,portal:!!(room.tablet&&room.tablet.open&&Math.hypot(P.x-room.tablet.px,P.y-room.tablet.py)<44&&P.z<20)};
 pv.air=air;pv.dj=!!P.dj;pv.dash=P.dashT;pv.swing=P.swing;pv.gun=P.gunT;pv.sk=sk?sk.k:null;pv.taunt=P.tauntT;pv.lock=!!P.lock;pv.wp=WP.name;pv.ocT=P.ocT;
 if(TUT.done){TUT.doneT+=dt;return}
 const S=TS[TUT.i];
 tutEnemies(S.mons||0);
 if(TUT.adv>0){TUT.adv-=dt;if(TUT.adv<=0){TUT.i++;TUT.g={};TUT.t=0;if(TS[TUT.i]&&TS[TUT.i].enter)try{TS[TUT.i].enter()}catch(e){}if(TUT.i>=TS.length){TUT.done=true;TUT.doneT=0;banner={t:2.5,txt:'TUTORIAL COMPLETE'};sfx(880,.3,'triangle',.08);sfx(1320,.4,'triangle',.07)}}return}
 let ok=false;try{ok=!!S.ok(ev,TUT.g)}catch(e){ok=false}
 if(TUT.skip){TUT.skip=false;ok=true;TUT.skipped=1}
 if(ok){TUT.adv=.9;TUT.ok=TUT.skipped?0:1;TUT.skipped=0;sfx(660,.1,'triangle',.07);sfx(990,.16,'triangle',.07);for(let i=0;i<14;i++)parts.push({x:P.x,y:P.y,z:P.z,vx:rnd(-120,120),vy:rnd(-120,40),t:.6,m:.6,c:'#8dffb0',s:rnd(2,4)})}}
{const _rl=roomLogic;roomLogic=function(dt,pls){if(room&&room.tut){fade=Math.max(0,fade-dt*3);room.locked=false;tutTick(dt,pls);return}_rl(dt,pls)}}

/* ---------- inputs: skip, title / pause entry, completion ---------- */
{const _kb=kbInput;kbInput=function(){const I=_kb();if(pr.KeyN&&TUT.on)TUT.skip=true;if(state==='title'&&pr.KeyH)TUT.go=true;if(TUT.on&&TUT.done&&TUT.doneT>1&&(pr.Enter||pr.Space))TUT.exit=true;return I}}
{const _pd=padRead;padRead=function(p,I,slot){const b=n=>!!(p.buttons[n]&&p.buttons[n].pressed),prv=prevs[p.index]||{},e3=b(3)&&!prv[3],e0=b(0)&&!prv[0],e9=b(9)&&!prv[9],l3=b(10)&&!prv[10];
 _pd(p,I,slot);
 if(I.any||Math.hypot(p.axes[0]||0,p.axes[1]||0)>.45)TUT.tp=performance.now();
 if(state==='title'&&e3)TUT.go=true;
 if(TUT.on&&l3)TUT.skip=true;
 if(TUT.on&&TUT.done&&TUT.doneT>1&&(e0||e9))TUT.exit=true}}
{const _tr=touchRead;touchRead=function(I){const tap=TC.tap,tx=TC.tapX,ty=TC.tapY,sp=TC.prs&&TC.prs.skip;_tr(I);
 if(TUT.on&&state==='play'){if(sp)TUT.skip=true;if(tap&&TUT.done&&TUT.doneT>1)TUT.exit=true}}}
{const _tl=tLayout;tLayout=function(){const L=_tl();if(TUT.on&&state==='play'&&!TUT.done)L.push({n:'skip',x:480,y:505,r:20,c:'#ffd0d8',l:'SKIP'});return L}}
{const _ut=uiTap;uiTap=function(x,y){if(state==='title'&&x>W/2+10&&x<W/2+250&&y>458&&y<514){TUT.go=true;sfx(700,.08,'triangle',.06);return}_ut(x,y)}}
{const _pi=pauseItems;pauseItems=function(){const L=_pi();L.push(['TUTORIAL','PRACTICE ROOM']);return L}}
{const _pa=pauseAct;pauseAct=function(i,dir){if(i===8){startTutorial();return}_pa(i,dir)}}
{const _fr=frame;frame=function(now){
 if(state==='title'&&TUT.go){TUT.go=false;startTutorial()}
 if(TUT.exit){TUT.exit=false;if(TUT.on){reset();state='title'}}
 _fr(now)}}

/* ---------- drawing ---------- */
function tRR(x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.lineTo(x+w-r,y);ctx.quadraticCurveTo(x+w,y,x+w,y+r);ctx.lineTo(x+w,y+h-r);ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);ctx.lineTo(x+r,y+h);ctx.quadraticCurveTo(x,y+h,x,y+h-r);ctx.lineTo(x,y+r);ctx.quadraticCurveTo(x,y,x+r,y);ctx.closePath()}
function chipW(c){return c.p?18:c.t?8+String(c.l).length*7.2:Math.max(30,14+String(c.l).length*10.5)}
function drawChips(chips,cx,cy){
 let tot=0;for(const c of chips)tot+=chipW(c)+7;tot-=7;let x=cx-tot/2;
 for(const c of chips){const w=chipW(c);
  if(c.p){T('+',x+w/2,cy+6,19,'#ffd36a')}
  else if(c.t){ctx.font='bold 13px '+F;T(c.l,x+w/2,cy+5,13,'#c9b9c4')}
  else{const wob=1+.06*Math.sin(time*6);ctx.save();ctx.translate(x+w/2,cy);ctx.scale(wob,wob);
   ctx.fillStyle='rgba(12,8,18,.95)';ctx.strokeStyle=c.c;ctx.lineWidth=2.4;
   if(c.r||(String(c.l).length===1&&!c.k)){ctx.beginPath();ctx.arc(0,0,15,0,7);ctx.fill();ctx.stroke()}else{tRR(-w/2,-15,w,30,8);ctx.fill();ctx.stroke()}
   T(c.l,0,6,String(c.l).length>2?13:17,c.c);ctx.restore()}
  x+=w+7}}
function drawTouchHints(S){
 const L=tLayout(),pul=.5+.5*Math.sin(time*7);
 for(const n of S.tc){
  if(n==='stick'){const x=TC.ox||130,y=TC.oy||420;ctx.save();ctx.strokeStyle='rgba(255,230,120,'+(.35+.5*pul)+')';ctx.lineWidth=3;ctx.beginPath();ctx.arc(x,y,58+4*pul,0,7);ctx.stroke();
   for(const a of[0,1.571,3.142,4.712]){ctx.beginPath();ctx.moveTo(x+Math.cos(a)*70,y+Math.sin(a)*70);ctx.lineTo(x+Math.cos(a)*92,y+Math.sin(a)*92);ctx.stroke()}ctx.restore();T('DRAG',x,y-80,14,'#ffe27a');continue}
  const b=L.find(o=>o.n===n);if(!b)continue;
  ctx.save();ctx.strokeStyle='rgba(255,230,120,'+(.45+.55*pul)+')';ctx.lineWidth=4;ctx.beginPath();ctx.arc(b.x,b.y,b.r+7+4*pul,0,7);ctx.stroke();ctx.restore();
  T(n==='lock'||n==='shoot'?'HOLD':'TAP',b.x,b.y-b.r-14-3*pul,13,'#ffe27a')}}
function drawTut(){
 if(!TUT.on||state!=='play')return;
 const dev=tutDev();ctx.save();ctx.textBaseline='alphabetic';
 if(TUT.done){
  ctx.fillStyle='rgba(8,4,12,.82)';tRR(W/2-270,150,540,230,16);ctx.fill();ctx.strokeStyle='#8dffb0';ctx.lineWidth=3;ctx.stroke();
  T('TUTORIAL COMPLETE!',W/2,205,34,'#8dffb0');
  T('You know every move. Go chain some style!',W/2,245,17,'#fff');
  T('Move, jump, dash, combos, gun, lock-on,',W/2,283,14,'#c9b9c4');T('Shadow Rush, Blade Storm, Rift Cut, taunt, weapons,',W/2,303,14,'#c9b9c4');T('the ocarina and tune doors. Find tablets on top of platforms!',W/2,323,14,'#9fe8ff');
  if(TUT.doneT>1){const pul=.6+.4*Math.sin(time*5);ctx.globalAlpha=pul;T(dev==='touch'?'TAP TO RETURN TO THE TITLE':dev==='pad'?'PRESS '+(PADL[padKind]||PADL.xbox)[0]+' TO RETURN TO THE TITLE':'PRESS ENTER TO RETURN TO THE TITLE',W/2,352,16,'#ffe27a');ctx.globalAlpha=1}
  ctx.restore();return}
 const S=TS[TUT.i];if(!S){ctx.restore();return}
 const w=600,x0=W/2-w/2,y0=64,h=92;
 ctx.fillStyle='rgba(8,4,12,.8)';tRR(x0,y0,w,h,14);ctx.fill();ctx.strokeStyle=TUT.adv>0?'#8dffb0':'#ffd36a';ctx.lineWidth=2.5;ctx.stroke();
 if(TUT.adv>0){T('NICE!',W/2,y0+58,32,'#8dffb0')}
 else{
  T('PRACTICE '+(TUT.i+1)+'/'+TS.length+'  -  '+S.ti,W/2,y0+23,15,'#ffd36a');
  {const tx=S.tx(dev);T(tx,W/2,y0+46,Math.max(11,Math.min(16,Math.floor(570/(tx.length*.62)))),'#fff')}
  if(dev==='touch')T('Tap the glowing button on the screen',W/2,y0+75,14,'#9fe8ff');
  else drawChips(tutChips(S,dev),W/2,y0+71);
  ctx.globalAlpha=.7;T(tutSkipLabel(dev),x0+w-16,y0+h-8,11,'#c9b9c4','right');ctx.globalAlpha=1}
 for(let i=0;i<TS.length;i++){ctx.fillStyle=i<TUT.i?'#8dffb0':i===TUT.i?'#ffd36a':'rgba(255,255,255,.22)';ctx.beginPath();ctx.arc(W/2-(TS.length-1)*7+i*14,y0+h+11,3.4,0,7);ctx.fill()}
 if(dev==='touch'&&TUT.adv<=0)drawTouchHints(S);
 ctx.restore()}
{const _r=render;render=function(){_r();drawTut();
 if(state==='title'){const pul=.5+.5*Math.sin(time*4),dev=tutDev();
  ctx.save();ctx.fillStyle='rgba(12,8,18,.85)';tRR(W/2+10,462,240,46,12);ctx.fill();ctx.strokeStyle='rgba(255,211,106,'+(.6+.4*pul)+')';ctx.lineWidth=2.5;ctx.stroke();
  T('TUTORIAL',W/2+112,493,22,'#ffd36a');
  const c=dev==='pad'?rsChip(cB(3)):cK('H');drawChips(dev==='touch'?[cT('TAP')]:[c],W/2+208,485);ctx.restore()}}}
