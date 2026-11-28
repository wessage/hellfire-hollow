/* ====================================================================
   v15 INTRO + ATTRACT DEMO
   - When the game opens: a short cinematic (the hero's hand on his blade,
     the back of his head, a burst of red fire with the HFH emblem, then the
     title shot of him facing the ruins). Any button skips it.
   - On the title screen, if nobody touches anything for a while, the game
     plays itself (a demo) like old Mario and Zelda games. Any button stops it.
   ==================================================================== */
const INTRO={t:0,img:null,done:false,booms:{}};
try{INTRO.img=new Image();INTRO.img.src=HH_EMBLEM}catch(e){}
const IN_T=[2.9,5.6,6.6,13];          /* shot ends: hand, back, flash, title */
function introHero(x,y,k,yaw,anchor,t){
 const q={i:0,P:{look:heroLook,dtT:0,vz:0}},ts=time;time=t;
 const rg={coat:[Math.sin(t*1.4)*3,0],hair:[Math.sin(t*.9)*1.5,Math.sin(t*1.1)*2],lf:0,lr:0,sp:0,ph:0,amp:0,air:false,land:0,flip:0,hurt:0,idle:0,lead:0,px:0};
 const ps=locoPose(q.P,rg,'Sword'),R=solveRig(ps,'Sword');
 /* place the chosen body part (hand / head / feet) at x,y */
 const c0=Math.cos(yaw),s0=Math.sin(yaw),p=anchor==='hand'?R.hR:anchor==='head'?R.hc:[0,0,0];
 const ox=(p[0]*c0-p[1]*s0)*k,oy=(p[0]*s0+p[1]*c0)*k*VS-p[2]*k;
 const X={x:x-ox,y:y-oy,k,yaw,pal:rigPal(q),tint:null,wt:'Sword',rg,wcol:'#cfe6ff',dtOn:false};
 try{drawRig(R,X)}finally{time=ts}}
function vignette(a){const g=ctx.createRadialGradient(W/2,H/2,H*.25,W/2,H/2,H*.85);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(0,0,0,'+a+')');ctx.fillStyle=g;ctx.fillRect(0,0,W,H)}
function embers(t,n,col,seed){for(let i=0;i<n;i++){const s=Math.sin(i*12.9898+seed)*43758.5453,f=s-Math.floor(s),x=(f*W+t*(20+i%7*9))%W,y=H-((t*(40+i%5*22)+f*900)%(H+40)),r=1+(i%3);ctx.fillStyle=col.replace('A',(.3+.6*((i*7)%10)/10).toFixed(2));ctx.beginPath();ctx.arc(x,y,r,0,7);ctx.fill()}}
function bars(h){ctx.fillStyle='#000';ctx.fillRect(0,0,W,h);ctx.fillRect(0,H-h,W,h)}
function boom(id,f,d,ty,v){if(INTRO.booms[id])return;INTRO.booms[id]=1;try{sfx(f,d,ty,v)}catch(e){}}
function chromeText(s,x,y,sz){ctx.save();ctx.font='bold '+sz+'px '+F;ctx.textAlign='center';ctx.lineJoin='round';ctx.lineWidth=Math.max(4,sz*.14);ctx.strokeStyle='#05030a';ctx.strokeText(s,x,y);
 const g=ctx.createLinearGradient(0,y-sz,0,y+sz*.2);g.addColorStop(0,'#ffffff');g.addColorStop(.45,'#b9c2d2');g.addColorStop(.55,'#5c6474');g.addColorStop(1,'#e8edf5');ctx.fillStyle=g;ctx.fillText(s,x,y);ctx.restore()}
function ruins(t){
 const g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,'#05070f');g.addColorStop(.55,'#1a0a1e');g.addColorStop(.8,'#4a0c14');g.addColorStop(1,'#120406');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
 const m=ctx.createRadialGradient(W*.5,H*.62,10,W*.5,H*.62,420);m.addColorStop(0,'rgba(255,80,40,.45)');m.addColorStop(1,'rgba(255,80,40,0)');ctx.fillStyle=m;ctx.fillRect(0,0,W,H);
 for(let L=0;L<2;L++){ctx.fillStyle=L?'#07030a':'#140814';const by=H*(L?.86:.74),sh=L?1:.6;
  for(let i=0;i<14;i++){const s=Math.sin(i*91.7+L*13)*1000,f=s-Math.floor(s),w=(30+f*60)*sh,h=(80+((i*37)%9)*28)*sh*(L?1.25:1),x=((i/14)*W*1.2-W*.1+(L?t*6:t*2))%(W+120)-60;
   if(Math.abs(x-W/2)<70*sh&&L)continue;
   ctx.beginPath();ctx.moveTo(x,by);ctx.lineTo(x,by-h);ctx.lineTo(x+w*.3,by-h-10*f);ctx.lineTo(x+w*.6,by-h+14);ctx.lineTo(x+w,by-h-4);ctx.lineTo(x+w,by);ctx.closePath();ctx.fill()}}
 ctx.fillStyle='#07030a';ctx.fillRect(0,H*.86,W,H*.14)}
function drawIntro(){const t=INTRO.t;ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.fillStyle='#000';ctx.fillRect(0,0,W,H);
 const fadeIn=(u,a)=>Math.min(1,u/a);
 if(t<IN_T[0]){const u=t/IN_T[0];boom('drone',55,2.6,'sawtooth',.05);
  const bg=ctx.createLinearGradient(0,0,W,0);bg.addColorStop(0,'#030612');bg.addColorStop(1,'#0a0310');ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
  introHero(W*.52-u*40,H*.5+u*20,7.6+u*.9,Math.PI/2-.75,'hand',t);
  ctx.save();ctx.globalCompositeOperation='lighter';const l=ctx.createLinearGradient(0,0,W*.6,0);l.addColorStop(0,'rgba(60,120,255,.35)');l.addColorStop(1,'rgba(60,120,255,0)');ctx.fillStyle=l;ctx.fillRect(0,0,W,H);ctx.restore();
  embers(t,26,'rgba(120,180,255,A)',1);vignette(.95);bars(62);ctx.fillStyle='rgba(0,0,0,'+(1-fadeIn(t,.8))+')';ctx.fillRect(0,0,W,H)}
 else if(t<IN_T[1]){const u=(t-IN_T[0])/(IN_T[1]-IN_T[0]);
  ctx.fillStyle='#04040c';ctx.fillRect(0,0,W,H);
  introHero(W*.44+u*30,H*.42-u*22,7.4,-Math.PI/2+1.0,'head',t);
  ctx.save();ctx.globalCompositeOperation='lighter';const rim=ctx.createLinearGradient(W*.75,0,W*.3,0);rim.addColorStop(0,'rgba(255,90,60,.35)');rim.addColorStop(1,'rgba(255,90,60,0)');ctx.fillStyle=rim;ctx.fillRect(0,0,W,H);ctx.restore();
  ctx.save();ctx.globalCompositeOperation='lighter';const l=ctx.createRadialGradient(W*.8,H*.2,10,W*.8,H*.2,500);l.addColorStop(0,'rgba(80,140,255,.4)');l.addColorStop(1,'rgba(80,140,255,0)');ctx.fillStyle=l;ctx.fillRect(0,0,W,H);ctx.restore();
  embers(t,20,'rgba(255,140,90,A)',4);vignette(.9);bars(62);
  ctx.globalAlpha=Math.min(1,u*3)*Math.min(1,(1-u)*4);T('One of them never woke up.',W/2,H-82,18,'#c9d6ff');ctx.globalAlpha=1;
  ctx.fillStyle='rgba(0,0,0,'+(1-fadeIn(t-IN_T[0],.35))+')';ctx.fillRect(0,0,W,H)}
 else if(t<IN_T[2]){const u=(t-IN_T[1])/(IN_T[2]-IN_T[1]);boom('boom',48,1.2,'sawtooth',.16);boom('boom2',96,.8,'square',.08);
  const r=ctx.createRadialGradient(W/2,H/2,10,W/2,H/2,700*(.4+u));r.addColorStop(0,'rgba(255,230,210,1)');r.addColorStop(.25,'rgba(255,60,50,1)');r.addColorStop(.7,'rgba(120,0,10,1)');r.addColorStop(1,'rgba(20,0,4,1)');ctx.fillStyle=r;ctx.fillRect(0,0,W,H);
  ctx.save();ctx.globalCompositeOperation='lighter';for(let i=0;i<40;i++){const a=i*2.4,d=(u*600+i*13)%700;ctx.strokeStyle='rgba(255,200,150,'+(.5*(1-d/700))+')';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(W/2+Math.cos(a)*d*.6,H/2+Math.sin(a)*d*.6);ctx.lineTo(W/2+Math.cos(a)*d,H/2+Math.sin(a)*d);ctx.stroke()}ctx.restore();
  if(INTRO.img&&INTRO.img.complete&&INTRO.img.naturalWidth){const s=300*(1.4-u*.4);ctx.globalAlpha=Math.min(1,u*2.5);ctx.drawImage(INTRO.img,W/2-s/2,H/2-s/2,s,s);ctx.globalAlpha=1}
  ctx.fillStyle='rgba(255,255,255,'+Math.max(0,1-u*3)+')';ctx.fillRect(0,0,W,H)}
 else{const u=t-IN_T[2];boom('chord',220,1.5,'triangle',.06);boom('chord2',330,1.6,'triangle',.05);boom('chord3',440,1.8,'sine',.05);
  ruins(u);
  introHero(W/2,H*.93,1.85,-Math.PI/2,'feet',t);
  embers(u+10,34,'rgba(255,120,70,A)',7);
  if(INTRO.img&&INTRO.img.complete&&INTRO.img.naturalWidth){const s=170+Math.sin(u*1.5)*3;ctx.globalAlpha=Math.min(1,u*1.5);ctx.drawImage(INTRO.img,W/2-s/2,8+Math.sin(u*1.2)*2,s,s);ctx.globalAlpha=1}
  ctx.globalAlpha=Math.min(1,Math.max(0,u-.4)*2);chromeText('HELLFIRE HOLLOW',W/2,206,42);ctx.globalAlpha=1;
  if(u>1.3){ctx.globalAlpha=.55+.45*Math.sin(u*4);T('PRESS ANY BUTTON',W/2,330,20,'#8ff6ff');ctx.globalAlpha=1}
  vignette(.6);ctx.fillStyle='rgba(255,255,255,'+Math.max(0,.9-u*2.2)+')';ctx.fillRect(0,0,W,H)}
 if(t>1&&t<IN_T[2]){ctx.globalAlpha=.6;T('PRESS ANY BUTTON TO SKIP',W-14,H-14,10,'#b8a8b0','right');ctx.globalAlpha=1}
 ctx.restore()}

/* ---------- attract demo: the game plays itself ---------- */
const DEMO={on:false,t:0,idle:0,pad:null,prev:new Set(),hit:false,slot0:null,kills:0,tk:0,cd:0,ph:0,taunt:0,roam:0,lastBtn:0};
const _realPads=navigator.getGamepads?navigator.getGamepads.bind(navigator):()=>[];
function realPads(){try{return[...(_realPads()||[])].filter(p=>p&&p.connected)}catch(e){return[]}}
try{navigator.getGamepads=function(){if(DEMO.on)return[DEMO.pad];return _realPads()}}catch(e){}
try{addEventListener('keydown',()=>{DEMO.hit=true;DEMO.idle=0},true);addEventListener('pointerdown',()=>{DEMO.hit=true;DEMO.idle=0},true)}catch(e){}
function realPadActive(){for(const p of realPads()){if(p.buttons.some(b=>b&&(b.pressed||b.value>.5)))return true;if(p.axes.some(a=>Math.abs(a)>.5))return true}return false}
function mkBotPad(btn,ax){return{index:0,connected:true,id:'Demo Pad (STANDARD GAMEPAD)',mapping:'standard',axes:ax,buttons:Array.from({length:17},(_,n)=>({pressed:btn.has(n),value:btn.has(n)?1:0}))}}
function startDemo(){
 DEMO.slot0=JSON.stringify(PROG.slot);PROG.slot={jc:'jc',sh:'sh',st:'st'};
 const keep=p2want;p2want=false;reset();p2want=keep;
 const q=PL[0];const wts=['Sword','Greatsword','Twin Blades','Spear','Scythe'],wt=wts[Math.floor(Math.random()*wts.length)];
 const w=Object.assign({},START,{t:wt,name:wt},WT.find(x=>x.t===wt)||{});q.inv=[w,START];q.wi=0;q.WP=w;
 let R=null;for(const d of[[1,0],[0,-1],[0,1]]){const r=world[1+d[1]]&&world[1+d[1]][d[0]];if(r&&r.type==='fight'){R=r;break}}
 if(R)enterRoomFor(q,R);
 DEMO.on=true;DEMO.t=0;DEMO.hit=false;DEMO.kills=q.kills;DEMO.pad=mkBotPad(new Set(),[0,0,0,0]);state='play';fade=1}
function stopDemo(){DEMO.on=false;DEMO.idle=0;try{if(DEMO.slot0)PROG.slot=JSON.parse(DEMO.slot0)}catch(e){}reset();state='title'}
function botThink(dt){
 const q=PL[0];if(!q||!q.room)return;const p=q.P;DEMO.tk-=dt;DEMO.cd-=dt;
 if(p.hp<4)p.hp=4;
 useR(q.room);const live=enemies.filter(e=>!e.dead&&e.st!=='spawn');flushR();
 const B=new Set();let ax=0,ay=0;
 if(!live.length){DEMO.roam+=dt;ax=Math.cos(DEMO.t*.6)*.8;ay=Math.sin(DEMO.t*.9)*.5;
  if(DEMO.roam>1.6){DEMO.roam=-3;const R=q.room;const ds=[[1,0],[0,1],[0,-1],[-1,0]].filter(d=>{const n=world[R.y+d[1]]&&world[R.y+d[1]][R.x+d[0]];return n&&!n.cleared&&n.type==='fight'});if(ds.length&&R.x>=0){const d=ds[0];moves.push({pl:q,dx:d[0],dy:d[1]})}}}
 else{DEMO.roam=0;
  const e=live.reduce((a,b)=>dist(p,a)<dist(p,b)?a:b),d=dist(p,e),ux=(e.x-p.x)/(d||1),uy=(e.y-p.y)/(d||1);
  const danger=live.some(o=>dist(p,o)<120&&(o.st==='wind'||o.st==='atk'||o.st==='lunge'));
  if(q.sk&&q.sk.k==='jc'&&!q.sk.fired&&q.sk.t>.34&&q.sk.t<.41){B.add(5);B.add(3);ax=-ux;ay=-uy}
  else if(q.sk){}
  else if(danger&&DEMO.cd<=0&&Math.random()<.35){B.add(1);ax=-uy;ay=ux;DEMO.cd=.7}
  else if(d>260){ax=ux;ay=uy;if((DEMO.t%3.2)<1.1)B.add(2)}
  else if(d>80){ax=ux;ay=uy;if(DEMO.tk<=0&&Math.random()<.04){const r=Math.random();B.add(5);if(r<.4)B.add(3);else if(r<.75){B.add(3);ax=-ux;ay=-uy}else B.add(1);DEMO.tk=1.8+Math.random()}}
  else{ax=ux*.25;ay=uy*.25;DEMO.ph+=dt;if(DEMO.ph>.17){DEMO.ph=0;B.add(3)}if(Math.random()<.012)B.add(0)}
  if(q.kills!==DEMO.kills){DEMO.kills=q.kills;if(Math.random()<.4&&live.length<=2)DEMO.taunt=.5}
  if(DEMO.taunt>0){DEMO.taunt-=dt;B.clear();if(DEMO.taunt>.4)B.add(8);ax=ay=0}}
 /* tap-type buttons are released every other frame so each press counts */
 for(const n of[0,1,3,8])if(B.has(n)&&DEMO.prev.has(n))B.delete(n);
 DEMO.prev=B;DEMO.pad=mkBotPad(B,[ax,ay,0,0])}
{const _fri=frame;frame=function(now){
 if(state==='intro'){const dt=Math.max(0,Math.min(.05,(now-last)/1000));last=now;INTRO.t+=dt;time+=dt;
  const skip=DEMO.hit||realPadActive();DEMO.hit=false;
  if((skip&&INTRO.t>.4)||INTRO.t>=IN_T[3]){if(INTRO.t<IN_T[2]||skip||INTRO.t>=IN_T[3]){state='title';INTRO.done=true;DEMO.idle=0;try{readInputs()}catch(e){}}}
  render();requestAnimationFrame(frame);return}
 if(state==='title'){const dt=Math.max(0,Math.min(.05,(now-last)/1000));if(DEMO.hit||realPadActive()){DEMO.idle=0;DEMO.hit=false}else DEMO.idle+=dt;
  if(DEMO.idle>20){DEMO.idle=0;startDemo()}}
 if(DEMO.on){DEMO.t+=Math.max(0,Math.min(.05,(now-last)/1000));
  if((DEMO.hit||realPadActive())&&DEMO.t>.5){DEMO.hit=false;stopDemo();_fri(now);return}
  DEMO.hit=false;
  if(DEMO.t>48||state!=='play'){stopDemo();_fri(now);return}
  try{botThink(Math.max(0,Math.min(.05,(now-last)/1000)))}catch(e){}}
 _fri(now)}}
{const _rni=render;render=function(){if(state==='intro'){drawIntro();return}_rni();
 if(DEMO.on&&state==='play'){ctx.save();ctx.setTransform(1,0,0,1,0,0);bars(34);ctx.globalAlpha=.9;T('DEMO PLAY',16,23,14,'#ffd36a','left');
  if(INTRO.img&&INTRO.img.complete&&INTRO.img.naturalWidth)ctx.drawImage(INTRO.img,W-64,2,30,30);T('HELLFIRE HOLLOW',W-70,23,13,'#d9dee8','right');
  ctx.globalAlpha=.55+.45*Math.sin(DEMO.t*4);T('PRESS ANY BUTTON',W/2,H-11,15,'#ff6a5a');ctx.restore()}}}
/* the demo never saves or opens menus */
{const _om=openMenu;openMenu=function(qi){if(DEMO.on)return;_om(qi)}}
{const _sg=saveGame;saveGame=function(i){if(DEMO.on)return'Not in the demo.';return _sg(i)}}
/* the game starts with the intro */
state='intro';
