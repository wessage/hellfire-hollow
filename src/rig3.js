/* ====================================================================
   v10 PART 3 - weapon move sets, skill poses, taunt, and composition
   ==================================================================== */
const stance=(ps,f,spread,leadLeft)=>{const lead=leadLeft?ps.fL:ps.fR,rear=leadLeft?ps.fR:ps.fL,sg=leadLeft?-1:1;
 lead[0]=f;lead[1]=sg*spread;lead[2]=4;rear[0]=-f*.6-4;rear[1]=-sg*spread;rear[2]=4};
const SWP={};
/* ---- SWORD: fast diagonal cuts, then a full spinning slash ---- */
SWP.Sword=(s,p,ps)=>{
 if(s===0){const u=U10(p,.2,.5,.3);ps.wR=hv(lerp(78,-62,u),lerp(52,-26,u),.96);ps.wL=hv(lerp(-70,-112,u),-15,.7);
  ps.lean=lerp(.02,.32,u);ps.twist=lerp(.55,-.55,u);ps.roll=lerp(-.1,.14,u);ps.hip[0]=lerp(-2,8,eo3(u));ps.hip[2]-=lerp(0,3,u);stance(ps,lerp(2,15,eo3(u)),8,true)}
 else if(s===1){const u=U10(p,.2,.5,.3);ps.wR=hv(lerp(-68,90,u),lerp(-28,44,u),.96);ps.wL=hv(lerp(-100,-60,u),-20,.7);
  ps.lean=lerp(.3,.1,u);ps.twist=lerp(-.55,.6,u);ps.roll=lerp(.12,-.12,u);ps.hip[0]=lerp(8,10,u);stance(ps,lerp(15,10,u),8,false)}
 else{const u=U10(p,.16,.84,.2);ps.spin=u*Math.PI*2;ps.wR=hv(88,lerp(-8,14,sstep(0,1,p)),1);ps.wL=hv(-88,-6,1);ps.lean=.16;
  ps.hip[2]+=7*Math.sin(clamp(p,0,1)*Math.PI)-4*(1-sstep(0,.18,p));stance(ps,4,9,true)}}
/* ---- GREATSWORD: slow, huge, two hands; chop, sweep, ground slam ---- */
SWP.Greatsword=(s,p,ps)=>{ps.grip2=1;ps.gap=-13;
 if(s===0){const u=U10(p,.4,.64,.28);ps.wR=hv(0,lerp(128,-32,u),lerp(.8,1,u));ps.lean=lerp(-.3,.5,u);ps.hip[2]-=lerp(0,9,u);ps.hip[0]=lerp(-4,12,eo3(u));ps.twist=.12;stance(ps,lerp(0,18,eo3(u)),9,true)}
 else if(s===1){const u=U10(p,.4,.66,.26);ps.wR=hv(lerp(114,-120,u),lerp(8,-16,u),1);ps.twist=lerp(.85,-.95,u);ps.lean=lerp(.18,.34,u);ps.hip[2]-=lerp(2,8,u);ps.roll=lerp(.15,-.15,u);stance(ps,lerp(2,14,eo3(u)),11,false)}
 else{const u=U10(p,.46,.66,.22),hop=p<.62?26*Math.sin(p/.62*Math.PI):0,cr=sstep(.62,.7,p)*(1-sstep(.74,1,p));
  ps.wR=hv(0,lerp(112,-36,u),lerp(.9,1,u));ps.lean=lerp(-.3,.58,u);ps.hip[2]+=hop-cr*14;ps.hip[0]=lerp(-4,14,u);ps.sqy=1-.06*cr;ps.sqx=1+.05*cr;
  if(hop>2){ps.fL=[6,-8,4+hop*.5];ps.fR=[-6,8,4+hop*.35]}else stance(ps,16,13,true)}}
/* ---- TWIN BLADES: quick alternating flicks, then a crossing double slash ---- */
SWP['Twin Blades']=(s,p,ps)=>{ps.twin=1;
 if(s===0){const u=U10(p,.2,.46,.3);ps.wR=hv(lerp(82,-50,u),lerp(14,-4,u),lerp(.85,1,u));ps.wL=hv(-46,22,.55,-22,10);ps.lean=lerp(.05,.3,u);ps.twist=lerp(.5,-.4,u);ps.hip[0]=lerp(-2,9,eo3(u));stance(ps,lerp(3,13,eo3(u)),8,true)}
 else if(s===1){const u=U10(p,.2,.46,.3);ps.wL=hv(lerp(-82,52,u),lerp(14,-4,u),lerp(.85,1,u));ps.wR=hv(46,22,.55,22,10);ps.lean=lerp(.05,.3,u);ps.twist=lerp(-.5,.4,u);ps.hip[0]=lerp(-2,9,eo3(u));stance(ps,lerp(3,13,eo3(u)),8,false)}
 else{const u=U10(p,.28,.56,.35);ps.wR=hv(lerp(88,-38,u),lerp(62,-42,u),lerp(.7,1,u));ps.wL=hv(lerp(-88,38,u),lerp(62,-42,u),lerp(.7,1,u));
  ps.lean=lerp(-.02,.52,u);ps.hip[0]=lerp(-6,24,eo3(u));ps.hip[2]-=lerp(0,8,u);stance(ps,lerp(0,22,eo3(u)),10,true)}}
/* ---- SPEAR: thrusts that reach far, then a charging impale ---- */
SWP.Spear=(s,p,ps)=>{ps.grip2=1;ps.gap=22;
 if(s===0){const u=U10(p,.28,.5,.35);ps.wR=hv(lerp(30,2,u),lerp(16,6,u),lerp(.12,1,eo3(clamp(u,0,1))));ps.lean=lerp(-.08,.4,u);ps.twist=lerp(.65,-.1,u);ps.hip[0]=lerp(-6,16,eo3(u));stance(ps,lerp(2,22,eo3(u)),8,true)}
 else if(s===1){const u=U10(p,.28,.5,.35);ps.wR=hv(lerp(-24,-4,u),lerp(26,14,u),lerp(.12,1,eo3(clamp(u,0,1))));ps.lean=lerp(-.05,.36,u);ps.twist=lerp(-.6,.1,u);ps.hip[0]=lerp(-6,16,eo3(u));stance(ps,lerp(2,22,eo3(u)),8,false)}
 else{const u=U10(p,.34,.58,.3);ps.wR=hv(0,lerp(72,3,u),lerp(.5,1,u));ps.lean=lerp(-.22,.56,u);ps.hip[0]=lerp(-8,30,eo3(u));ps.hip[2]-=lerp(0,7,u);stance(ps,lerp(0,26,eo3(u)),8,true)}}
/* ---- SCYTHE: wide reaping arcs, then a soul whirlwind ---- */
SWP.Scythe=(s,p,ps)=>{ps.grip2=1;ps.gap=22;
 if(s===0){const u=U10(p,.34,.62,.3);ps.wR=hv(lerp(120,-108,u),lerp(-20,-8,u),1);ps.twist=lerp(.95,-1,u);ps.lean=lerp(.15,.4,u);ps.roll=lerp(.2,-.2,u);ps.hip[2]-=lerp(0,5,u);stance(ps,lerp(2,14,eo3(u)),12,true)}
 else if(s===1){const u=U10(p,.34,.62,.3);ps.wR=hv(lerp(-108,120,u),lerp(24,36,u),1);ps.twist=lerp(-1,.95,u);ps.lean=lerp(.3,.1,u);ps.roll=lerp(-.2,.2,u);stance(ps,lerp(14,8,u),12,false)}
 else{const u=U10(p,.14,.88,.12);ps.spin=u*Math.PI*5;ps.wR=hv(92,lerp(-4,14,Math.sin(p*Math.PI)),1);ps.lean=.2;ps.hip[2]+=9*Math.sin(clamp(p,0,1)*Math.PI);stance(ps,3,10,true);ps.roll=.12}}

/* per-weapon timing: [duration, cooldown, hit time (fraction), ribbon start, ribbon end] for the three steps */
const MVT={
 Sword:[[.2,.25,.34,.18,.82],[.2,.25,.34,.18,.82],[.34,.45,.44,.14,.9]],
 Greatsword:[[.4,.46,.55,.4,.9],[.42,.48,.55,.38,.92],[.66,.78,.64,.55,.95]],
 'Twin Blades':[[.14,.17,.4,.12,.9],[.14,.17,.4,.12,.9],[.3,.4,.5,.3,.92]],
 Spear:[[.22,.26,.44,.28,.9],[.22,.26,.44,.28,.9],[.4,.5,.52,.3,.95]],
 Scythe:[[.3,.34,.52,.3,.88],[.3,.34,.52,.3,.88],[.56,.7,.4,.12,.97]]};

/* skill pose library (t is seconds into the skill) */
function skillPose(wt,sk,ps,rg){
 const k=sk.k,t=sk.t;
 if(k==='jc'){
  if(sk.run){return runPose(wt,sk,ps)}
  if(!sk.fired){const c=clamp(t/.42,0,1),e=eo3(c);ps.glow=c;
   if(wt==='Sword'){ps.wR=hv(128,-34,.55,152,6);ps.wL=hv(14,-22,.62);ps.twist=.75*e;ps.lean=.28*e;ps.hip[2]-=6*e;stance(ps,8,10,true)}
   else if(wt==='Greatsword'){ps.grip2=1;ps.gap=-13;ps.wR=hv(0,108,.95);ps.lean=-.28*e;ps.hip[2]-=3*e;stance(ps,6,12,true)}
   else if(wt==='Twin Blades'){ps.twin=1;ps.wR=hv(10,12,.55,-42,10);ps.wL=hv(-10,12,.55,42,10);ps.lean=.18*e;ps.hip[2]-=4*e;stance(ps,6,9,true)}
   else if(wt==='Spear'){ps.grip2=1;ps.gap=22;ps.wR=hv(2,8,.72);ps.lean=.2*e;ps.twist=.2*e;ps.hip[2]-=3*e;stance(ps,16,9,true)}
   else{ps.grip2=1;ps.gap=22;ps.wR=hv(64,58,.72,164,38);ps.twist=.65*e;ps.lean=-.08*e;ps.hip[2]-=3*e;stance(ps,6,12,true)}
   return ps}
  const p=clamp((t-sk.ft)/.3,0,1),m={Sword:0,Greatsword:0,'Twin Blades':2,Spear:0,Scythe:0}[wt];
  SWP[wt](m,.3+p*.7,ps);return ps}
 if(k==='st'){const u=clamp(t/.24,0,1);ps.sqx=1.1;ps.sqy=.94;
  if(wt==='Sword'){ps.wR=hv(0,2,1);ps.wL=hv(-150,-10,.8);ps.lean=.55;ps.hip[2]-=10;ps.hip[0]=10;ps.fL=[18,-7,4];ps.fR=[-24,7,6]}
  else if(wt==='Greatsword'){ps.grip2=1;ps.gap=-13;ps.wR=hv(lerp(150,28,u),lerp(-26,52,u),1);ps.lean=.5;ps.hip[2]-=9;ps.hip[0]=9;ps.fL=[16,-8,4];ps.fR=[-22,8,6]}
  else if(wt==='Twin Blades'){ps.twin=1;ps.wR=hv(158,-4,.9,166,-6);ps.wL=hv(-158,-4,.9,-166,-6);ps.lean=.6;ps.hip[2]-=11;ps.hip[0]=12;ps.fL=[18,-7,4];ps.fR=[-26,7,7]}
  else if(wt==='Spear'){ps.grip2=1;ps.gap=22;ps.wR=hv(0,3,1);ps.lean=.55;ps.hip[2]-=10;ps.hip[0]=12;ps.fL=[20,-7,4];ps.fR=[-26,7,6]}
  else{ps.grip2=1;ps.gap=22;ps.wR=hv(104,-28,1);ps.spin=u*Math.PI*2;ps.lean=.3;ps.hip[2]-=7;ps.fL=[10,-8,4];ps.fR=[-14,8,5]}
  return ps}
 /* sh: blade storm */
 const iv=STM[wt].iv,fr=(t%iv)/iv,tt=t/(STM[wt].n*iv);
 if(wt==='Sword'){ps.spin=Math.PI*2*3*tt;ps.wR=hv(90,8,1);ps.wL=hv(-90,0,1);ps.lean=.14;ps.hip[2]+=6+3*Math.sin(t*20);stance(ps,2,9,true)}
 else if(wt==='Greatsword'){SWP.Greatsword(0,.22+.78*fr,ps);}
 else if(wt==='Twin Blades'){ps.twin=1;ps.spin=Math.PI*2*5*tt;ps.wR=hv(90,2,1);ps.wL=hv(-90,2,1);ps.lean=.18;ps.hip[2]+=5;stance(ps,2,9,true)}
 else if(wt==='Spear'){SWP.Spear(0,.3+.7*fr,ps)}
 else{ps.grip2=1;ps.gap=22;ps.spin=Math.PI*2*2*tt;ps.wR=hv(92,4,1);ps.lean=.18;ps.hip[2]+=6;stance(ps,2,10,true)}
 return ps}
/* storm timings used by both pose and logic */
const STM={Sword:{n:5,iv:.12},Greatsword:{n:4,iv:.17},'Twin Blades':{n:8,iv:.075},Spear:{n:6,iv:.1},Scythe:{n:3,iv:.22}};

/* Rift Cut run-through pose: streaking through the targets */
function runPose(wt,sk,ps){const r=sk.run;ps.glow=1;
 if(r.fin){const c=clamp(r.ft/.45,0,1);ps.wR=hv(18,-64,.55,12,-74);ps.wL=hv(-60,-60,.6);ps.hp=-.3*sstep(0,.2,r.ft);ps.lean=.1;ps.hip[2]-=4;ps.glow=1-c*.4;
  if(wt==='Twin Blades'){ps.twin=1;ps.wR=hv(30,-62,.55,22,-70);ps.wL=hv(-30,-62,.55,-22,-70)}
  if(wt==='Greatsword'||wt==='Spear'||wt==='Scythe'){ps.grip2=1;ps.gap=wt==='Greatsword'?-13:22;ps.wR=hv(14,-40,.6,8,-76)}
  return ps}
 const u=clamp(r.u,0,1),sg=r.i%2?-1:1;ps.sqx=1.12;ps.sqy=.93;ps.lean=.55;ps.hip[2]-=10;ps.hip[0]=10;ps.fL=[18,-7,4];ps.fR=[-24,7,6];
 if(wt==='Twin Blades'){ps.twin=1;ps.wR=hv(lerp(70,-60,u)*sg,lerp(14,-12,u),1);ps.wL=hv(lerp(-70,60,u)*sg,lerp(-12,14,u),1)}
 else if(wt==='Spear'){ps.grip2=1;ps.gap=22;ps.wR=hv(0,3,1)}
 else{if(wt!=='Sword'){ps.grip2=1;ps.gap=wt==='Greatsword'?-13:22}ps.wR=hv(lerp(64,-64,u)*sg,lerp(26,-20,u),1);ps.wL=hv(-150,-10,.8)}
 return ps}

/* taunt */
function tauntPose(wt,p,ps){const t=time;
 ps.smile=1;ps.hp=.18;ps.lean=-.12;ps.hip[2]-=1.5;ps.twist=Math.sin(p*9)*.1;ps.hy=Math.sin(p*7)*.2;stance(ps,5,11,true);ps.glow=.6*Math.sin(clamp(p,0,1)*Math.PI);
 ps.wL=hv(-10,26+Math.sin(p*38)*14,.9);
 if(wt==='Sword'){ps.wR=hv(24,-30,.6,90+p*1250,52);if(p>.78)ps.wR=hv(8,18,.95,6,18)}
 else if(wt==='Greatsword'){ps.grip2=0;ps.wR=hv(12,-52,.72,5,-82);ps.wL=hv(-12,24+Math.sin(p*38)*14,.9)}
 else if(wt==='Twin Blades'){ps.twin=1;ps.wR=hv(30,-34,.55,p*1000,24);ps.wL=hv(-30,-34,.55,-p*1000,24)}
 else if(wt==='Spear'){ps.grip2=0;ps.wR=hv(8,62,.62,p*900,26)}
 else{ps.grip2=0;ps.wR=hv(30,64,.62,160+Math.sin(p*9)*28,58)}
 return ps}
function gunPose(P,ps){const kick=clamp((P.gunT-.12)/.1,0,1);ps.gun=1;ps.wR=hv(0,4+kick*16,.97-kick*.1);ps.wL=hv(-16,-6,.8);ps.grip2=0;ps.twin=0;ps.lean=.1-kick*.12;ps.twist=-.15;stance(ps,9,9,true);ps.hip[2]-=2}
function ocPose(ps){ps.oc=1;ps.wR=hv(-8,30,.42);ps.wL=hv(8,30,.42);ps.grip2=0;ps.twin=0;ps.hp=.06;ps.roll=Math.sin(time*3)*.04}
function dashPose(P,ps){ps.lean=.62;ps.hip[2]=34;ps.hip[0]=12;ps.fL=[20,-7,5];ps.fR=[-26,7,9];ps.sqx=1.14;ps.sqy=.9;ps.wL=hv(-150,-6,.8);ps.hy=0}

/* ---------- assemble the final pose for one player (globals P, sk, WP are this player's) ---------- */
function buildPose(q,rg,ov){
 const P=q.P,wt=wtype(WP),W=rg.wt;let ps=locoPose(P,rg,wt);
 if(P.dashT>0&&!sk){const a=clonePs(ps);dashPose(P,a);ps=blendPs(ps,a,1)}
 if(W.oc>.01){const a=clonePs(ps);ocPose(a);ps=blendPs(ps,a,W.oc)}
 if(W.gun>.01){const a=clonePs(ps);gunPose(P,a);ps=blendPs(ps,a,W.gun)}
 if(W.taunt>.01){const a=clonePs(ps);tauntPose(wt,P.tauntMax?1-P.tauntT/P.tauntMax:1,a);ps=blendPs(ps,a,W.taunt)}
 if(W.atk>.01&&rg.last){const L=rg.last,a=clonePs(ps),p=ov&&ov.p!==undefined?ov.p:L.p,fn=SWP[L.wt]||SWP.Sword;fn(L.step,clamp(p,0,1),a);
  const b=clonePs(ps);fn(L.step,clamp(p-.04,0,1),b);const ta=vsub([a.wR[4],a.wR[5],a.wR[6]],[b.wR[4],b.wR[5],b.wR[6]]);if(vlen(ta)>1e-4)a.eh=vnrm(ta);
  if(a.grip2&&!a.twin)ps.twin=0;ps=blendPs(ps,a,W.atk)}
 const s=sk||rg.lsk;if(s)rg.lsk=s;
 if(W.sk>.01&&s){const a=clonePs(ps),skx=ov&&ov.skt!==undefined?Object.assign({},s,{t:ov.skt}):s;skillPose(wt,skx,a,rg);
  const eh=(()=>{const b=clonePs(ps);skillPose(wt,Object.assign({},skx,{t:Math.max(0,skx.t-.02)}),b,rg);const ta=vsub([a.wR[4],a.wR[5],a.wR[6]],[b.wR[4],b.wR[5],b.wR[6]]);return vlen(ta)>1e-4?vnrm(ta):null})();if(eh)a.eh=eh;
  ps=blendPs(ps,a,W.sk)}
 /* hurt: stagger on top of everything */
 if(rg.hurt>0&&W.sk<.5){const h=rg.hurt/.4;ps.lean-=.35*h;ps.hip[2]-=2*h;ps.hy-=.3*h}
 return ps}

/* ---------- drawing the player ---------- */
function drawPlayer(){
 if(P.inv>0&&P.dashT<=0&&!sk&&Math.floor(P.inv*20)%2)return;
 const q=cur,rg=rigTick(q),p=pj(P.x,P.y),K=p.s,gh=gnd(P.x,P.y,P.z),py=p.y-P.z*K,wt=wtype(WP),H1=Math.max(0,P.z-gh);
 wd(P.x,P.y,()=>{ctx.fillStyle='rgba(0,0,0,'+(.55-Math.min(.3,H1/400))+')';ctx.beginPath();ctx.ellipse(0,0,Math.max(10,25-H1*.05),Math.max(10,25-H1*.05),0,0,7);ctx.fill()},gh);
 if(P.dtT>0){const g=ctx.createRadialGradient(p.x,py-52*K,6,p.x,py-52*K,100*K);g.addColorStop(0,'rgba(255,50,100,.55)');g.addColorStop(1,'rgba(255,50,100,0)');ctx.fillStyle=g;ctx.fillRect(p.x-110*K,py-160*K,220*K,220*K)}
 const ps=buildPose(q,rg),R=solveRig(ps,wt);rg.ps=ps;rg.R=R;
 const X={x:p.x,y:py,k:K*.94,yaw:rg.yaw+ps.spin,pal:rigPal(q),tint:null,wt,rg,wcol:WP.col||'#cfe6ff',dtOn:P.dtT>0,flash:P.gunT>.16?1:0};
 rg.X=X;
 /* weapon trail ribbons: sampled from the blade itself, in world space, so they follow in the air */
 sampleRibbon(q,rg,ps,R,X,wt);
 if(ps.glow>.05&&!X.tint){const g=ctx.createRadialGradient(p.x,py-58*K,4,p.x,py-58*K,70*K);const c=P.dtT>0?'255,80,110':'150,210,255';g.addColorStop(0,'rgba('+c+','+(.35*ps.glow)+')');g.addColorStop(1,'rgba('+c+',0)');ctx.fillStyle=g;ctx.fillRect(p.x-80*K,py-140*K,160*K,160*K)}
 if(rg.hurt>.28){ctx.globalAlpha=.9}
 ctx.save();drawRig(R,X);ctx.restore();ctx.globalAlpha=1;
 if(WP.oc){const held=P.ocH||{},by=py-(146)*K;
  ctx.fillStyle='rgba(8,3,12,.6)';ctx.fillRect(p.x-78*K,by-18*K,156*K,64*K);
  OCK.forEach((n,i)=>noteIcon(n,p.x+(i-2)*28*K,by,held[n]?1:.5,K*(held[n]?1.3:1)));
  if(P.ocSt!=null)T(pitchName(P.ocSt,P.ocM<0),p.x,by-24*K,14*K,'#ffe8a0');const bf=P.ocBuf.slice(-5);bf.forEach((n,i)=>noteIcon(n,p.x+(i-(bf.length-1)/2)*20*K,by+30*K,.9,K*.65))}
 if(PL.length>1&&!WP.oc)T(q.i?'P2':'P1',p.x,py-124*K,13,q.i?'#ff9a4a':'#5fb4ff')}
