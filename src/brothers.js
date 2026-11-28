/* ====================================================================
   v17 BROTHERS - the story: three brothers fell into the Hollow.
   RYN (player 1, blue) and SOL (player 2, orange) woke up together.
   VESPER, the dark-haired eldest, never came back... until now.
   - The heroes react to what happens (hits, kills, bosses, chests,
     secrets, new realms, low health, style rank).
   - With two players in the same room, the brothers talk to each other.
   - The figure in the intro is Vesper. Find him behind a tune door
     (a secret room) and duel him.
   ==================================================================== */
const BRO=['RYN','SOL'],VNAME='VESPER';
const BRS={b:[null,null],cd:[0,0],prev:[{},{}],ban:null,banT:40,met:false};
function bubble(i,txt,dur){if(i===0){cSay(txt,dur);return}BRS.b[1]={txt,t:0,dur:dur||Math.max(2.6,txt.length*.07+1.4)}}
const pk=a=>a[Math.floor(Math.random()*a.length)];
/* ---------- lore lines for the idle chats ---------- */
CL.lore.push("Sol would love this place. He loves anything that explodes.","Vesper... where did you go?","Three of us fell in. Two of us woke up.","If you see a guy who looks like me but grumpier, that's my brother.");
CL.ask.push("Sol? ...Oh. It's just you. Hey.");
/* ---------- reacting to the game ---------- */
const BK2={
 hit:[["Ugh!","That one hurt.","Watch it!","Okay, that stung."],["Ow! Hey!","Not the face!","Cheap shot!","Ha, that tickled. ...Ow."]],
 low:[["I'm running on fumes here!","Need a heart. Now.","Not looking good..."],["I need a breather, bro!","Hearts! Anyone got hearts?!","Ryn, cover me!"]],
 multi:[["Three at once!","Too easy.","Next!","That's how it's done."],["Boom! Did you see that?!","Count 'em, Ryn!","I'm on fire! Literally!"]],
 rank:[["Now we're stylish.","S rank. Not bad.","Smokin'..."],["SSS, baby!","Ryn, look at my rank!","Style points for days!"]],
 boss:[["That's a big one...","Stay sharp.","Here it comes."],["Oh, it's HUGE!","Dibs on the killing blow!","Big guy, big fall."]],
 clear:[["Clear.","Room's clean.","Moving on."],["Next room!","Clear! Who's keeping score?","Easy!"]],
 chest:[["Ooh, new toy.","Let's see what you can do.","Mine now."],["Shiny!","Can I keep it?","Finders keepers!"]],
 secret:[["A secret room? Nice.","Nobody's been here in a while.","Hidden for a reason..."],["Ooh, secret stuff!","Told you that wall was weird!","Hello, treasure!"]],
 realm:[["Deeper we go.","New realm. Same demons.","It's getting hotter down here."],["New place! Let's wreck it!","Ryn, this realm looks angry.","Deeper, deeper..."]],
 heal:[["Much better.","Thanks, I needed that.","Back in it."],["Ahh, sweet heart.","Good as new!","Let's go again!"]],
 down:[["Sol! Get up!","Hang on, bro!","Not on my watch!"],["RYN!","Bro, don't you dare!","Get back up, Ryn!"]]};
function bark(i,kind,force){if(BRS.cd[i]>0&&!force)return;if(!force&&Math.random()<.45)return;const L=BK2[kind][i?1:0];bubble(i,pk(L));BRS.cd[i]=7+Math.random()*4}
function sameRoom(){return PL.length<2||PL[0].room===PL[1].room}
function awareTick(dt){
 if(state!=='play'||(typeof TUT!=='undefined'&&TUT.on)||(typeof DEMO!=='undefined'&&DEMO.on)||COMP.off)return;
 for(const q of PL){const i=q.i?1:0,pv=BRS.prev[i],P=q.P;BRS.cd[i]=Math.max(0,BRS.cd[i]-dt);
  if(i===1&&!sameRoom()){pv.init=0;continue}
  if(!pv.init){Object.assign(pv,{init:1,hp:P.hp,kills:q.kills||0,kt:[],rank:0,room:q.room,inv:(q.inv||[]).length,realm,dead:P.dead,cleared:q.room&&q.room.cleared});continue}
  if(P.hp<pv.hp-.5&&!P.dead){if(P.hp<=2&&!pv.lowSaid){bark(i,'low',true);pv.lowSaid=1}else bark(i,'hit')}
  if(P.hp>pv.hp+.5&&pv.hp>0){bark(i,'heal');if(P.hp>2)pv.lowSaid=0}
  const k=q.kills||0;if(k>pv.kills){for(let n=pv.kills;n<k;n++)pv.kt.push(time)}pv.kt=pv.kt.filter(t=>time-t<2.2);if(pv.kt.length>=3){bark(i,'multi');pv.kt=[]}
  const r=(()=>{try{use(q);const v=rk();flushP();return v}catch(e){return 0}})();if(r>=4&&pv.rank<4)bark(i,'rank');pv.rank=r;
  if(q.room!==pv.room){const R=q.room;if(R){if(R.sec)bark(i,'secret',true);else{const b=R.B&&R.B.enemies&&R.B.enemies.some(e=>e.t==='boss');if(b)bark(i,'boss',true)}}pv.cleared=R&&R.cleared}
  else if(q.room&&q.room.cleared&&!pv.cleared){bark(i,'clear')}
  pv.cleared=q.room&&q.room.cleared;
  if((q.inv||[]).length>pv.inv)bark(i,'chest',true);
  if(realm!==pv.realm)bark(i,'realm',true);
  if(PL.length>1){const o=PL[1-i];if(o&&o.P.dead&&!BRS.prev[1-i].deadSaid&&o.room===q.room){bark(i,'down',true);BRS.prev[1-i].deadSaid=1}if(o&&!o.P.dead)BRS.prev[1-i].deadSaid=0}
  pv.hp=P.hp;pv.kills=k;pv.room=q.room;pv.inv=(q.inv||[]).length;pv.realm=realm;pv.dead=P.dead}
 banterTick(dt)}
/* ---------- the brothers talk to each other ---------- */
const BANTER=[
 [[0,"You ever think about Vesper?"],[1,"Every day. He's out there, Ryn."],[0,"Then we find him."]],
 [[1,"Bet I can clear the next room faster than you."],[0,"You said that last room."],[1,"And I was RIGHT."],[0,"You were not."]],
 [[1,"Mom always said you were the serious one."],[0,"Someone had to be."],[1,"Boooring."]],
 [[0,"Your hair's on fire again."],[1,"It's a style choice."],[0,"It's literally on fire."]],
 [[1,"Why is everything down here trying to eat us?"],[0,"Because we taste like victory."],[1,"...That was terrible."],[0,"I know."]],
 [[0,"Stay close. I'm not losing another brother."],[1,"...Yeah. Same."]],
 [[1,"If Vesper's down here, he's probably brooding somewhere dramatic."],[0,"On top of a pillar. In the rain."],[1,"With his coat flapping. Classic Vesper."]],
 [[1,"Hey Ryn, who's the coolest brother?"],[0,"Vesper."],[1,"WOW."]],
 [[0,"Tune tablets... Vesper used to play the ocarina."],[1,"Badly."],[0,"...Badly. But he played."]]];
function banterTick(dt){
 if(PL.length<2||!sameRoom()){BRS.ban=null;return}
 const calm=!(enemies&&PL[0].room&&PL[0].room.B&&PL[0].room.B.enemies.some(e=>!e.dead&&e.st!=='spawn'));
 if(!BRS.ban){BRS.banT-=dt;if(BRS.banT<=0&&calm&&!PL.some(q=>q.P.dead)){BRS.ban={s:pk(BANTER),i:0,t:0};BRS.banT=70+Math.random()*50}return}
 const b=BRS.ban;b.t-=dt;if(!calm){BRS.ban=null;return}
 if(b.t<=0){if(b.i>=b.s.length){BRS.ban=null;return}const[w,l]=b.s[b.i++];bubble(w,l,Math.max(2.4,l.length*.065+1.2));b.t=Math.max(2.4,l.length*.065+1.2)+.2}}
{const _stb=step;step=function(dt){_stb(dt);try{awareTick(dt)}catch(e){}if(BRS.b[1]){BRS.b[1].t+=dt;if(BRS.b[1].t>BRS.b[1].dur+.4)BRS.b[1]=null}}}
/* bubbles for both brothers (shared screen only) */
function drawBub(q,b,name){if(!b||!q||!q.room)return;const P=q.P,p=pj(P.x,P.y),k=p.s,hx=p.x,hy=p.y-(P.z+112)*k-(P.cact==='sit'&&P.cw>.5?-28*k:0);
 const shown=b.txt.slice(0,Math.floor(b.t*38)),L=wrapLines(b.txt,30),Ls=wrapLines(shown,30),w=Math.min(330,Math.max(name.length+2,...L.map(s=>s.length))*8.6+28),h=L.length*18+30;
 const bx=clamp(hx-w/2,8,W-w-8),by=Math.max(46,hy-h-20),al=Math.min(1,b.t*6,(b.dur+.4-b.t)*3);if(al<=0)return;
 ctx.save();ctx.globalAlpha=al;ctx.fillStyle='rgba(250,248,252,.95)';tRR(bx,by,w,h,12);ctx.fill();const bc=name===VNAME?'#5a7cff':q.i?'#c3552b':'#2d54ad';ctx.strokeStyle=bc;ctx.lineWidth=3;ctx.stroke();
 ctx.beginPath();const tx=clamp(hx,bx+16,bx+w-16);ctx.moveTo(tx-8,by+h-1);ctx.lineTo(tx+8,by+h-1);ctx.lineTo(hx,Math.min(hy-4,by+h+16));ctx.closePath();ctx.fillStyle='rgba(250,248,252,.95)';ctx.fill();
 ctx.font='bold 11px '+F;ctx.textAlign='left';ctx.fillStyle=bc;ctx.fillText(name,bx+14,by+16);
 ctx.font='bold 14px '+F;ctx.fillStyle='#1a0a14';Ls.forEach((s,i)=>ctx.fillText(s,bx+14,by+34+i*18));ctx.restore()}
function drawComp(){if(state!=='play'||!PL[0])return;
 if(!sameRoom()){return}
 if(COMP.say)drawBub(PL[0],COMP.say,BRO[0]);if(PL[1]&&BRS.b[1])drawBub(PL[1],BRS.b[1],BRO[1]);
 if(VES.say&&VES.e&&!VES.e.dead&&VES.e.room===PL[0].room)drawBub({i:2,P:{x:VES.e.x,y:VES.e.y,z:0},room:1},VES.say,VNAME);
 if(COMP.opts&&soloish()){const dk=typeof tutDev==='function'?tutDev():'kb',keys=dk==='pad'?['◀','▼','▶']:dk==='kb'?['1','2','3']:['TAP','TAP','TAP'];
  ctx.save();for(let i=0;i<3;i++){const x=W/2+(i-1)*240,y=446;ctx.fillStyle='rgba(10,6,14,.85)';tRR(x-112,y-22,224,44,10);ctx.fill();ctx.strokeStyle='#8ff6ff';ctx.lineWidth=2;ctx.stroke();
   ctx.fillStyle='#8ff6ff';ctx.beginPath();ctx.arc(x-88,y,14,0,7);ctx.fill();T(keys[i],x-88,y+5,keys[i].length>1?10:15,'#0a0610');T(COMP.opts[i],x+12,y+5,14,'#fff')}ctx.restore()}}

/* ==================== VESPER, the lost brother ==================== */
const VPAL={coat:'#1c2340',coatD:'#0b0f22',coatL:'#34406e',trim:'#8fb4ff',shirt:'#0b0a10',sash:'#3f6bff',pants:'#15151f',pantsD:'#0a0a10',boot:'#07070a',buckle:'#8fa0c8',brace:'#2a3048',glove:'#0d0c12',skin:'#ecd0bc',hair:'#16171f',hairD:'#050508',eye:'#7fd0ff'};
const VES={e:null,say:null,saidHalf:false};
function vSay(txt,dur){VES.say={txt,t:0,dur:dur||Math.max(2.6,txt.length*.07+1.4)}}
/* the intro figure is Vesper: dark coat, black hair */
{const _ih=introHero;introHero=function(x,y,k,yaw,anchor,t){const rp=rigPal;rigPal=()=>Object.assign({},VPAL);try{_ih(x,y,k,yaw,anchor,t)}finally{rigPal=rp}}}
function spawnVesper(R){const cy=(A.y1+A.y2)/2,e=mk('imp',A.x1+R.w*.62,cy,0);
 Object.assign(e,{t:'vesper',name:VNAME,r:20,hp:0,st:'spawn',tm:2.6,yw:Math.PI,act:'',at:0,cd:1.2,phase:1,guard:0,rg:null,ghost:0,z:0});
 const hp=Math.round(70*(1+(realm-1)*.45)*DIF.hp*(1+.45*(PL.length-1)));e.hp=e.mx=hp;enemies.push(e);VES.e=e;VES.e.room=R;VES.saidHalf=false;
 banner={t:3,txt:'VESPER - THE LOST BROTHER'};vSay("You're slow, "+(PL.length>1?'both of you':'Ryn')+".",3.2);
 BRS.vT=1.2}
/* v20: Vesper waits behind ONE tune door, and only in the last realm (realm 3).
   That room always holds him (never a normal guardian) until you beat him once. */
{const _sr=spawnRoom;spawnRoom=function(r){if(r&&r.sec&&r.vesper&&!PROG.vesperBeat&&!(typeof TUT!=='undefined'&&TUT.on)){spawnVesper(r);return}
 if(r&&r.sec&&r.vesper&&PROG.vesperBeat){r.cleared=1;return}_sr(r)}}
function vesperRoom(){if(realm!==3||PROG.vesperBeat||typeof TUT!=='undefined'&&TUT.on)return null;const cy=(A.y1+A.y2)/2,secs=[];for(const row of world)for(const r of row)if(r&&r.secRoom)secs.push(r);
 let H=secs.find(r=>r.secRoom.type==='boss')||secs[0];
 if(!H){/* no tune door in this realm yet: build one */
  const c=[];for(const row of world)for(const r of row)if(r&&r.type==='fight'&&!r.plats.length&&r.x>0)c.push(r);
  for(const r of c.sort(()=>Math.random()-.5)){const S=placeStruct(r);if(!S)continue;const top=S.top,bb={x:Math.min(...S.plats.map(p=>p.mv?p.mv.x0:p.x)),x2:Math.max(...S.plats.map(p=>p.mv?p.mv.x0+p.mv.ax+p.w:p.x+p.w))},left=bb.x-90>A.x1+60;
   r.tablet={x:top.x+top.w/2,y:top.y+top.d/2,z:top.h,song:mkSong(r.th,true),open:0,px:left?bb.x-80:bb.x2+80,py:S.oy+S.bd/2};
   r.secRoom={x:-1,y:-1,w:48*20,th:2,seen:0,cleared:0,type:'boss',n:0,chest:0,chestObj:null,secretObj:null,tablet:null,plats:[],locked:0,tier:3,sec:1,ret:r,B:null};r.plats.push(...S.plats);r.struct=S.kind;H=r;break}}
 if(!H)return null;const S=H.secRoom;S.type='boss';S.cleared=0;S.chestObj=null;S.secretObj=null;S.vesper=1;S.tier=3;S.B=null;return H}
{const _nrv=newRealm;newRealm=function(){_nrv();VES.e=null;VES.say=null;VES.end=null;BRS.vT=0;try{if(vesperRoom())BRS.vHint=5}catch(e){}}}
{const _rsv=reset;reset=function(){VES.e=null;VES.say=null;VES.end=null;BRS.vT=0;_rsv()}}
{const _lgv=loadGame;loadGame=function(i){VES.e=null;VES.say=null;VES.end=null;BRS.vT=0;const r=_lgv(i);
 try{let has=false;for(const row of world)for(const R of row)if(R&&R.secRoom&&R.secRoom.vesper)has=true;if(!has&&realm===3)vesperRoom()}catch(e){}return r}}
/* never show his bar or his words unless he is really there */
{const _svc=step;step=function(dt){_svc(dt);const e=VES.e;if(e&&!VES.end&&!e.dead){const R=e.room,L=R&&R.B?(curR===R?enemies:R.B.enemies):null;if(!L||!L.includes(e)){VES.e=null;VES.say=null}}
 if(BRS.vHint>0&&state==='play'){BRS.vHint-=dt;if(BRS.vHint<=0)bubble(0,PL.length>1?"Sol... I can feel him. Vesper is somewhere in this realm. Behind one of the tune doors.":"I can feel him... Vesper is somewhere in this realm. Behind one of the tune doors.",4.5)}}}
function vHurtLine(e,x,y,a,len,w,tt,d){HZ({k:'l',x,y,a,len,w,t:tt,t0:tt,dur:.12,dmg:d||1})}
function vesperUpd(e,dt){
 e.hit=Math.max(0,e.hit-dt);e.x+=e.kx*dt*.35;e.y+=e.ky*dt*.35;const f=Math.pow(.02,dt);e.kx*=f;e.ky*=f;e.guard=Math.max(0,e.guard-dt);e.ghost=Math.max(0,e.ghost-dt);
 if(VES.say){VES.say.t+=dt;if(VES.say.t>VES.say.dur+.4)VES.say=null}
 if(BRS.vT>0){BRS.vT-=dt;if(BRS.vT<=0)bubble(0,PL.length>1?"VESPER?! Sol, it's him!":"Vesper?! I've been looking everywhere!",3)}
 e.tm-=dt;if(e.st==='spawn'){if(e.tm<=0){e.st='chase';e.tm=0}return}
 const T=tgt(e),dx=T.x-e.x,dy=T.y-e.y,d=Math.hypot(dx,dy)||1,ux=dx/d,uy=dy/d;
 const want=Math.atan2(uy,ux);e.yw+=angd(want,e.yw)*Math.min(1,dt*8);
 if(e.hp<e.mx*.5&&e.phase===1){e.phase=2;vSay("Not bad. Now... show me your power.",3);e.cd=.4;flash=.4;shake=10}
 const sp=e.phase>1?1.35:1;e.cd-=dt*sp;
 if(!e.act){
  /* stalk: circle at mid range */
  const ring=170,tang=Math.sin(time*.8+e.x*.01)>0?1:-1,toR=(d-ring)/ring;
  const mx=ux*toR-uy*tang*.8,my=uy*toR+ux*tang*.8,mm=Math.hypot(mx,my)||1;e.x+=mx/mm*150*sp*dt;e.y+=my/mm*150*sp*dt;e.mv=1;
  if(e.cd<=0){const r=Math.random();e.act=d<120?(r<.6?'slash':'tele'):(r<.35?'dash':r<.65?'rift':r<.85?'tele':'swords');if(e.phase<2&&e.act==='swords')e.act='rift';e.at=0;e.fired=0;e.ang=want}}
 else{e.at+=dt*sp;e.mv=0;const a=e.act;
  if(a==='slash'){if(e.at<.4){e.ang=want}else if(!e.fired){e.fired=1;vHurtLine(e,e.x,e.y,e.ang,110,70,.01,1);for(let i=0;i<3;i++)cuts.push({x1:pj(e.x,e.y).x,y1:pj(e.x,e.y).y-40,x2:pj(e.x+Math.cos(e.ang+i*.4-.4)*110,e.y+Math.sin(e.ang+i*.4-.4)*110).x,y2:pj(e.x+Math.cos(e.ang+i*.4-.4)*110,e.y+Math.sin(e.ang+i*.4-.4)*110).y-40,t:.25,m:.25,c:'#9fd0ff'});sfx(1100,.06,'sawtooth',.05)}if(e.at>.75)e.act=''}
  else if(a==='dash'){if(e.at<.45){e.ang=want;if(!e.fired){e.fired=1;vHurtLine(e,e.x,e.y,e.ang,320,46,.45,1)}}else if(e.at<.62){const v=1600;e.x+=Math.cos(e.ang)*v*dt;e.y+=Math.sin(e.ang)*v*dt;e.ghost=.3}if(e.at>.9)e.act=''}
  else if(a==='tele'){if(e.at<.25)e.ghost=1;else if(!e.fired){e.fired=1;const bx=T.x-Math.cos(Math.atan2(T.fy||0,T.fx||1))*60,by=T.y-Math.sin(Math.atan2(T.fy||0,T.fx||1))*60;burst(e.x,e.y,14,'#7fb0ff',200);e.x=bx;e.y=by;burst(e.x,e.y,14,'#7fb0ff',200);e.ang=Math.atan2(T.y-e.y,T.x-e.x);vHurtLine(e,e.x,e.y,e.ang,100,80,.38,1);sfx(1500,.05,'triangle',.05)}if(e.at>.9)e.act=''}
  else if(a==='rift'){if(!e.fired&&e.at>.35){e.fired=1;const n=e.phase>1?6:4;for(let i=0;i<n;i++){const ang=i/n*6.283+Math.random(),rr=i===0?0:rnd(40,120);HZ({k:'c',x:T.x+Math.cos(ang)*rr,y:T.y+Math.sin(ang)*rr,r:46,t:.75+i*.08,m:.75+i*.08,dmg:1,col:'#7fb0ff'})}vSay(pk(["Too slow.","Can you keep up?","Rift."]),1.6)}if(e.at>1.4)e.act=''}
  else if(a==='swords'){if(!e.fired&&e.at>.5){e.fired=1;for(let i=0;i<8;i++){const g=i/8*6.283;ebul.push({x:e.x+Math.cos(g)*50,y:e.y+Math.sin(g)*50,vx:Math.cos(g+1.2)*220,vy:Math.sin(g+1.2)*220,r:9,life:3,col:'#9fd0ff'})}vSay("Spirit swords.",1.4)}if(e.at>1.2)e.act=''}
  if(!e.act)e.cd=rnd(.7,1.4)}
 e.x=clamp(e.x,A.x1+30,A.x2-30);e.y=clamp(e.y,A.y1+30,A.y2-30);
 if(e.hp<=0&&!e.dead){vesperDown(e)}}
function vesperDown(e){e.dead=true;VES.e=e;PROG.vesperBeat=1;saveProg();kills++;
 ghosts.push({...e,hit:1,st:'rest',gt:.9});shake=20;hitstop=.25;flash=.8;ebul=[];
 for(let i=0;i<30;i++){const a=rnd(0,6.283);drops.push({x:e.x,y:e.y,vx:Math.cos(a)*150,vy:Math.sin(a)*150,k:'orb',t:0})}
 const w={t:'Sword',name:'Duskfang',r:3,col:'#8fb4ff',dm:2.6,rc:1.25,sp:1.15,fx:'rift',lv:1};
 drops.push({x:e.x,y:e.y,vx:0,vy:0,k:'heart',t:0});try{const q=PL[0];q.inv.push(Object.assign({},START,w));banner={t:3.5,txt:'GOT DUSKFANG (Legendary)'}}catch(_){}
 VES.say=null;VES.end={t:0,x:e.x,y:e.y};bubble(0,"Vesper, wait!",2.2)}
{const _kv=kill;kill=function(e){if(e&&e.t==='vesper'){if(!e.dead)vesperDown(e);return}return _kv(e)}}
{const _ue=updEnemy;updEnemy=function(e,dt){if(e.t==='vesper'){vesperUpd(e,dt);return}_ue(e,dt)}}
{const _dmv=dmg;dmg=function(e,n,ux,uy,kb,gun){if(e.t==='vesper'){if(e.act==='tele'&&e.at<.3){say(e.x,e.y-20,'MISS','#9fd0ff');return}if(Math.random()<(e.phase>1?.22:.14)&&!e.act){e.guard=.5;say(e.x,e.y-20,'PARRY','#9fd0ff');sfx(1800,.04,'square',.05);n*=.2;kb*=.2}}return _dmv(e,n,ux,uy,kb,gun)}}
/* farewell after the duel */
{const _stv=step;step=function(dt){_stv(dt);const v=VES.end;if(!v||state!=='play')return;v.t+=dt;
 if(v.t>2.4&&!v.a){v.a=1;VES.e={x:v.x,y:v.y,room:PL[0].room,dead:false};vSay("...You've grown, little brother.",3)}
 if(v.t>5.6&&!v.b){v.b=1;vSay("Find me at the bottom of the Hollow. Then we talk.",3.4)}
 if(v.t>9.4&&!v.c){v.c=1;burst(v.x,v.y,30,'#7fb0ff',300);VES.e=null;VES.say=null;bubble(0,PL.length>1?"He's alive, Sol. He's ALIVE.":"He's alive... Vesper's alive.",3.2)}
 if(v.t>13){VES.end=null}
 if(VES.say){VES.say.t+=dt;if(VES.say.t>VES.say.dur+.4)VES.say=null}}}
/* Vesper is drawn with the same hero model, in his dark colours */
function drawVesper(e,alpha){const p=pj(e.x,e.y),k=p.s*1.0,mv=e.mv?1:0;
 e.rg=e.rg||{coat:[0,0],hair:[0,0],lf:0,lr:0,sp:0,ph:0,amp:0,air:false,land:0,flip:0,hurt:0,idle:0,lead:0,px:0};const rg=e.rg;
 rg.amp+=((mv?1:0)-rg.amp)*.15;rg.sp=mv*150;rg.lf=mv*150;rg.ph+=mv*.22;rg.coat=[Math.sin(time*1.7)*3-mv*4,0];rg.hair=[Math.sin(time*1.3)*1.5,0];
 const q={i:0,P:{look:null,dtT:e.phase>1?1:0,vz:0}};let ps=locoPose(q.P,rg,'Sword');
 if(e.act==='slash'||e.act==='tele'||e.act==='dash'){const a=clonePs(ps);(SWP.Sword||(()=>0))(e.act==='dash'?2:e.act==='tele'?1:0,clamp((e.at-.3)/.5,0,1),a);ps=blendPs(ps,a,1)}
 else if(e.act==='rift'||e.act==='swords'){const a=clonePs(ps);try{skillPose('Sword',{k:'jc',t:Math.min(.4,e.at),fired:0},a,rg)}catch(_){}ps=blendPs(ps,a,1)}
 const R=solveRig(ps,'Sword'),X={x:p.x,y:p.y-(e.z||0)*k,k:k*.98,yaw:e.yw,pal:Object.assign({},VPAL),tint:null,wt:'Sword',rg,wcol:'#9fd0ff',dtOn:e.phase>1,flash:0};
 ctx.save();ctx.globalAlpha*=alpha;
 if(e.phase>1){const g=ctx.createRadialGradient(p.x,p.y-50*k,4,p.x,p.y-50*k,80*k);g.addColorStop(0,'rgba(90,140,255,.35)');g.addColorStop(1,'rgba(90,140,255,0)');ctx.fillStyle=g;ctx.fillRect(p.x-90*k,p.y-140*k,180*k,180*k)}
 if(e.hit>0)X.tint='rgba(255,255,255,.9)';
 if(X.tint){drawRigLite(R,X)}else drawRig(R,X);ctx.restore()}
{const _dev=drawEnemy;drawEnemy=function(e){if(e.t!=='vesper')return _dev(e);const p=pj(e.x,e.y);
 wd(e.x,e.y,()=>{ctx.fillStyle='rgba(0,0,0,.5)';ctx.beginPath();ctx.ellipse(0,0,26,18,0,0,7);ctx.fill()});
 if(e.st==='spawn'){const u=clamp(1-e.tm/2.6,0,1);ctx.save();ctx.globalCompositeOperation='lighter';const g=ctx.createRadialGradient(p.x,p.y-50,4,p.x,p.y-50,120*u+10);g.addColorStop(0,'rgba(120,170,255,.6)');g.addColorStop(1,'rgba(120,170,255,0)');ctx.fillStyle=g;ctx.fillRect(p.x-140,p.y-180,280,280);ctx.restore();drawVesper(e,u);return}
 drawVesper(e,e.ghost>0?.35:1);
 if(e.guard>0){ctx.save();ctx.strokeStyle='rgba(160,200,255,'+(e.guard*1.6)+')';ctx.lineWidth=3;ctx.beginPath();ctx.arc(p.x,p.y-50*p.s,46*p.s,0,7);ctx.stroke();ctx.restore()}}}
/* Vesper stays standing during the farewell, then vanishes */
{const _rvf=render;render=function(){_rvf();const v=VES.end;if(state!=='play'||!v||v.c||!PL[0])return;const q=PL[0];
 v.fig=v.fig||{x:v.x,y:v.y,z:0,yw:Math.atan2(q.P.y-v.y,q.P.x-v.x),act:'',phase:1,mv:0,rg:null,hit:0};
 const a=Math.min(1,Math.max(0,(v.t-1.2)/1));ctx.save();try{drawVesper(v.fig,a)}catch(e){}ctx.restore();
 if(VES.say)drawBub({i:2,P:{x:v.x,y:v.y,z:0},room:1},VES.say,VNAME)}}
/* boss bar for Vesper */
{const _rv=render;render=function(){_rv();const e=VES.e;if(state!=='play'||!e||e.dead||!e.mx||!PL[0]||PL[0].room!==e.room)return;
 ctx.save();ctx.fillStyle='rgba(0,0,0,.6)';ctx.fillRect(W/2-220,H-46,440,14);ctx.fillStyle='#6f9cff';ctx.fillRect(W/2-218,H-44,436*Math.max(0,e.hp)/e.mx,10);T('VESPER - THE LOST BROTHER',W/2,H-52,13,'#cfe0ff');ctx.restore()}}
/* the intro tells the story */
{const _di=drawIntro;drawIntro=function(){_di();const t=INTRO.t;ctx.save();ctx.setTransform(1,0,0,1,0,0);
 if(t>.6&&t<IN_T[0]-.1){const a=Math.min(1,(t-.6)*2,(IN_T[0]-.1-t)*3);ctx.globalAlpha=a;T('Three brothers fell into the Hollow.',W/2,H-82,18,'#c9d6ff')}
 ctx.restore()}}
