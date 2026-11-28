/* one human player (Sol may be running on his own) */
function soloish(){return PL.length<2||!!(PL[1]&&PL[1].ai&&!hasPad[1])}
/* ====================================================================
   v16 COMPANION - leave the hero alone and he notices: he turns to you,
   talks, and you can answer (3 choices). Take a break and he sits down
   too; ignore him and he wanders, practises, whistles and sits.
   His lines know your run (kills, realm, orbs, weapon, style, time).
   ==================================================================== */
const COMP={idle:0,st:'none',say:null,opts:null,optT:0,tgt:null,next:0,sitT:0,w:0,act:'',prevShoot:false,c:-1,lastLine:''};
const pickL=a=>{let s;do{s=a[Math.floor(Math.random()*a.length)]}while(a.length>1&&s===COMP.lastLine);COMP.lastLine=s;return s};
const CL={
 ask:["Hey... you still there?","Yo, partner. You fall asleep on me?","Hello? The demons won't slay themselves.","...Is this thing on?","You went quiet. Everything okay out there?"],
 here:["Good. Thought I lost you.","There you are. Let's make some noise.","Then let's move. I'm getting rusty.","Alright! Back to business."],
 brk:["Fine by me. I'll take five too.","Go on. I'll keep the seat warm.","Break time. Wake me if something explodes.","Sure. Even demon hunters need a breather."],
 sit:["Nice and quiet.","*yawns*","My feet hurt. Demons don't take breaks, but I do.","Still here. Just so you know.","I could get used to this.","*hums a song from the ocarina*"],
 alone:["Guess I'm talking to myself...","Fine. I'll look around.","Hm. Nobody home."],
 wander:["Hm. What's this?","Practice makes perfect.","*whistles*","These ruins are older than they look.","I swear that wall just moved."],
 back:["Back to it!","Oh! You're back.","Finally. Let's go!","There you are. Where were we?"],
 danger:["Uh, partner? We've got company!","Hey! Wake up! Demons!","A little help here?!"],
 lore:["I don't remember much before the Hollow. Just fire. And a voice.","Blue fire, red fire... the Hollow burns every color.","Someday I'll find out who built these ruins.","If we ever reach the open world, bring snacks.","Tip: press the skill again when the ring flashes gold. Trust me.","Golden statues love red orbs. So do I, honestly."]};
const WOP={Sword:"Simple, sharp, never lets me down.",Greatsword:"Heavy. Every swing feels like an earthquake.",'Twin Blades':"Two blades, twice the style.",Spear:"Long reach. They never see it coming.",Scythe:"A little dramatic? Maybe. Effective? Definitely."};
function compFact(q){const P=q.P,wt=wtype(q.WP||WP),h=new Date().getHours(),m=String(new Date().getMinutes()).padStart(2,'0');
 const area=q.room&&q.room.th!=null?['the Whispering Woods','the Sunken Ruins','the Violet Crypt','the Hellfire Depths'][q.room.th]||'this place':'this place';
 const L=[`You've cut down ${q.kills||0} demons so far. Not bad.`,`Realm ${realm}. ${area[0].toUpperCase()+area.slice(1)} gives me the creeps.`,`${q.orbs||0} red orbs. That golden statue sells better skills, you know.`,`This ${q.WP?q.WP.name:wt}? ${WOP[wt]||'It works.'}`,
  `It's ${((h+11)%12)+1}:${m} where you are. ${h>=22||h<6?"Shouldn't you be asleep?":'Plenty of time to fight.'}`,`${Math.ceil(P.hp/2)} hearts left. ${P.hp<P.max/2?"Let's find some health soon.":"I'm feeling good."}`,pickL(CL.lore),pickL(CL.lore)];
 return L[Math.floor(Math.random()*L.length)]}
function cSay(txt,dur){COMP.say={txt,t:0,dur:dur||Math.max(2.6,txt.length*.07+1.4)}}
function compOpts(){COMP.opts=["I'm here!","Taking a break.","Tell me something."];COMP.optT=0}
function compChoose(i,q){COMP.opts=null;
 if(i===0){cSay(pickL(CL.here));COMP.st='none';COMP.idle=0}
 else if(i===1){cSay(pickL(CL.brk));COMP.st='sit';COMP.sitT=0;COMP.next=14}
 else{cSay(compFact(q),4.2);COMP.st='ask2';COMP.next=4.4}}
function compLive(q){return enemies.filter(e=>!e.dead&&e.st!=='spawn').length}
/* the activity pose (sit / wave / talk / yawn) blended over the normal pose */
{const _bp=buildPose;buildPose=function(q,rg,ov){let ps=_bp(q,rg,ov);const P=q.P;if(!P||!P.cw||P.cw<.01||sk)return ps;const a=clonePs(ps),t=time;
 if(P.cact==='sit'){a.hip=[-8,0,15];a.fR=[22,8,3];a.fL=[24,-9,3];a.lean=-.16;a.twist=0;a.roll=0;a.hp=.12+Math.sin(t*.7)*.03;a.hy=Math.sin(t*.3)*.3;
  if(!a.twin)a.wR=hv(-4,80,.5,-120,38);a.wL=hv(-25,-35,.75);a.sqy=1}
 else if(P.cact==='wave'){a.wL=hv(-70,62+Math.sin(t*11)*16,.95);a.hy=0;a.hp=-.05}
 else if(P.cact==='talk'){a.hy=Math.sin(t*2.2)*.12;a.hp=Math.sin(t*3.1)*.04;a.wL=hv(-40,-10+Math.sin(t*4)*10,.7)}
 else if(P.cact==='yawn'){a.wL=hv(-30,85,.95);a.hp=-.22;a.lean=-.05}
 return blendPs(ps,a,P.cw)}}
/* main brain: runs inside the hero's update */
{const _plc=player;player=function(dt,inp){
 const q=cur;if(COMP.off||!q||q.i||!soloish()||(typeof TUT!=='undefined'&&TUT.on)||(typeof DEMO!=='undefined'&&DEMO.on)||!inp){if(q&&q.P)q.P.cw=Math.max(0,(q.P.cw||0)-dt*3);return _plc(dt,inp)}
 const real=Math.hypot(inp.mx,inp.my)>.25||inp.atk||inp.jump||inp.dash||inp.shoot||inp.r1||inp.sk||inp.taunt||inp.next||inp.prev||inp.dt||inp.sel>=0;
 /* answering: X / A, Circle / B, Square / X  -  or 1 2 3  -  or tap */
 if(COMP.opts){let c=-1;if(COMP.c>=0){c=COMP.c;COMP.c=-1}else if(inp.jump)c=0;else if(inp.dash)c=1;else if(inp.shoot&&!COMP.prevShoot)c=2;COMP.prevShoot=!!inp.shoot;
  if(inp.sel>=0&&inp.sel<3)c=inp.sel;
  if(c>=0){compChoose(c,q);inp=Object.assign({},inp,{jump:false,dash:false,shoot:false,sel:-1,atk:false});sfx(800,.05,'triangle',.05)}
  else{COMP.optT+=dt;inp=Object.assign({},inp,{jump:false,dash:false,shoot:false,sel:-1});
   if(COMP.optT>14){COMP.opts=null;cSay(pickL(CL.alone));COMP.st='wander';COMP.next=3;COMP.tgt=null}}
  if(Math.hypot(inp.mx,inp.my)>.25){COMP.opts=null;COMP.st='none';COMP.idle=0}}
 else if(real){if(COMP.st==='sit'||COMP.st==='wander')cSay(pickL(CL.back),2);if(COMP.st!=='none'){COMP.st='none'}COMP.idle=0;COMP.prevShoot=!!inp.shoot}
 else COMP.idle+=dt;
 const P=q.P;let want=0,act='';
 const busy=sk||P.dead||state!=='play'||(WP&&WP.oc&&P.ocN);
 if(!busy&&!COMP.opts){
  const live=COMP.st!=='none'||COMP.idle>18?compLive(q):0;
  if(COMP.st==='none'&&COMP.idle>22){if(live){if(COMP.idle>26&&!COMP.dz){cSay(pickL(CL.danger));COMP.dz=1}}else{COMP.st='ask';COMP.dz=0;cSay(pickL(CL.ask),3);compOpts()}}
  if(COMP.st!=='none'&&live&&COMP.st!=='ask'){cSay(pickL(CL.danger));COMP.st='none';COMP.idle=10}
  if(COMP.st==='ask2'){COMP.next-=dt;if(COMP.next<=0){COMP.st='ask';compOpts()}}
  if(COMP.st==='sit'){P.fx=.8;P.fy=.6;want=1;act=COMP.sitT>40&&Math.sin(time*.4)>.97?'yawn':'sit';COMP.sitT+=dt;COMP.next-=dt;if(COMP.next<=0){COMP.next=16+Math.random()*10;cSay(pickL(CL.sit))}}
  if(COMP.st==='wander'){COMP.next-=dt;COMP.sitT+=dt;
   if(COMP.sitT>45){COMP.st='sit';COMP.sitT=0;cSay("I'm sitting down. Wake me when you're back.")}
   else{if(!COMP.tgt||COMP.next<=0){const a=Math.random()*6.283;COMP.tgt={x:clamp(P.x+Math.cos(a)*rnd(90,260),A.x1+60,A.x2-60),y:clamp(P.y+Math.sin(a)*rnd(50,140),A.y1+50,A.y2-50),wait:rnd(1.5,4),mode:Math.random()};COMP.next=8;if(Math.random()<.45)cSay(pickL(CL.wander))}
    const dx=COMP.tgt.x-P.x,dy=COMP.tgt.y-P.y,d=Math.hypot(dx,dy);
    if(d>14){inp=Object.assign({},inp,{mx:dx/d*.55,my:dy/d*.55})}
    else{COMP.tgt.wait-=dt;if(COMP.tgt.mode<.3&&Math.sin(time*7)>.92)inp=Object.assign({},inp,{atk:true});else if(COMP.tgt.mode>.8){want=1;act='wave';P.fx=0;P.fy=1}if(COMP.tgt.wait<=0)COMP.tgt=null}}}}
 if((COMP.say&&COMP.say.t<COMP.say.dur)||COMP.opts){if(!act&&COMP.st!=='wander'){want=Math.max(want,.9);act=act||'talk';if(COMP.st!=='sit'){P.fx=0;P.fy=1}}}
 if(want>0)P.cact=act;P.cw=(P.cw||0)+((want>0?1:0)-(P.cw||0))*Math.min(1,dt*(want>0?3:6));
 if(COMP.st==='sit'&&!busy){inp=Object.assign({},inp,{mx:0,my:0})}
 if(COMP.say){COMP.say.t+=dt;const n=Math.floor(COMP.say.t*38);if(n>(COMP.say.n||0)&&n<=COMP.say.txt.length&&n%2===0)sfx(520+(n%5)*40,.02,'square',.012);COMP.say.n=n;if(COMP.say.t>COMP.say.dur+.4)COMP.say=null}
 _plc(dt,inp);
 if(COMP.st==='sit'&&!busy){P.lx=0;P.ly=0}}}
/* D-pad left / down / right choose the left / middle / right answer */
{const _pdc=padRead;padRead=function(p,I,slot){const prv=prevs[p.index]||{},e=n=>!!(p.buttons[n]&&p.buttons[n].pressed)&&!prv[n],l=e(14),d=e(13),r=e(15);_pdc(p,I,slot);
 if(state==='play'&&!(slot||0)){if(COMP.opts){if(l)COMP.c=0;else if(d)COMP.c=1;else if(r)COMP.c=2}}}}
/* keyboard 1 2 3 and touch taps choose answers */
{const _kbc=kbInput;kbInput=function(){const I=_kbc();if(COMP.opts&&state==='play'){for(let n=1;n<=3;n++)if(pr['Digit'+n]){COMP.c=n-1;I.sel=-1}}return I}}
{const _trc=touchRead;touchRead=function(I){const tap=TC.tap,tx=TC.tapX,ty=TC.tapY;_trc(I);if(COMP.opts&&tap&&state==='play'){for(let i=0;i<3;i++){const x=W/2+(i-1)*240;if(Math.abs(tx-x)<112&&Math.abs(ty-446)<24){COMP.c=i}}}}}
/* speech bubble + answers */
function wrapLines(s,max){const w=s.split(' '),L=[];let l='';for(const x of w){if((l+' '+x).trim().length>max&&l){L.push(l);l=x}else l=(l+' '+x).trim()}if(l)L.push(l);return L}
function drawComp(){if(state!=='play'||!soloish())return;const q=PL[0];if(!q||!q.room)return;
 if(COMP.say){const P=q.P,p=pj(P.x,P.y),k=p.s,hx=p.x,hy=p.y-(P.z+112)*k-(P.cact==='sit'&&P.cw>.5?-28*k:0);
  const shown=COMP.say.txt.slice(0,Math.floor(COMP.say.t*38)),L=wrapLines(COMP.say.txt,30),Ls=wrapLines(shown,30),w=Math.min(330,Math.max(...L.map(s=>s.length))*8.6+28),h=L.length*18+18;
  const bx=clamp(hx-w/2,8,W-w-8),by=Math.max(46,hy-h-20),al=Math.min(1,COMP.say.t*6,(COMP.say.dur+.4-COMP.say.t)*3);
  ctx.save();ctx.globalAlpha=al;ctx.fillStyle='rgba(250,248,252,.95)';tRR(bx,by,w,h,12);ctx.fill();ctx.strokeStyle='#1a0a14';ctx.lineWidth=2.5;ctx.stroke();
  ctx.beginPath();ctx.moveTo(clamp(hx,bx+16,bx+w-16)-8,by+h-1);ctx.lineTo(clamp(hx,bx+16,bx+w-16)+8,by+h-1);ctx.lineTo(hx,Math.min(hy-4,by+h+16));ctx.closePath();ctx.fillStyle='rgba(250,248,252,.95)';ctx.fill();
  ctx.font='bold 14px '+F;ctx.textAlign='left';ctx.fillStyle='#1a0a14';Ls.forEach((s,i)=>ctx.fillText(s,bx+14,by+24+i*18));ctx.restore()}
 if(COMP.opts){const dk=typeof tutDev==='function'?tutDev():'kb',G=PADL[padKind||'xbox']||PADL.xbox,keys=dk==='pad'?['\u25C0','\u25BC','\u25B6']:dk==='kb'?['1','2','3']:['TAP','TAP','TAP'];
  ctx.save();for(let i=0;i<3;i++){const x=W/2+(i-1)*240,y=446;ctx.fillStyle='rgba(10,6,14,.85)';tRR(x-112,y-22,224,44,10);ctx.fill();ctx.strokeStyle='#8ff6ff';ctx.lineWidth=2;ctx.stroke();
   ctx.fillStyle='#8ff6ff';ctx.beginPath();ctx.arc(x-88,y,14,0,7);ctx.fill();T(keys[i],x-88,y+5,keys[i].length>1?10:15,'#0a0610');T(COMP.opts[i],x+12,y+5,14,'#fff')}ctx.restore()}}
{const _rc=render;render=function(){_rc();try{drawComp()}catch(e){}}}
