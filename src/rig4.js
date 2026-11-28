/* ====================================================================
   v10 PART 4 - blade ribbons that follow the weapon, afterimages, FX
   ==================================================================== */
const RIB={Sword:{c:'255,255,255',g:'120,190,255',life:.28,w:3.2,frac:.58},Greatsword:{c:'255,246,214',g:'255,150,60',life:.38,w:5.2,frac:.62},
 'Twin Blades':{c:'240,255,255',g:'110,255,225',g2:'255,120,230',life:.22,w:2.2,frac:.8},Spear:{c:'255,255,240',g:'255,226,130',life:.24,w:2.4,frac:.5},
 Scythe:{c:'246,236,255',g:'190,110,255',life:.4,w:4.2,frac:1}};
const toW=(P0,yaw,v)=>{const c=Math.cos(yaw),s=Math.sin(yaw);return[P0.x+(v[0]*c-v[1]*s)*.94,P0.y+(v[0]*s+v[1]*c)*.94,P0.z+v[2]*.94]};
function ribbonOn(rg,wt){
 if(sk){const t=sk.t;
  if(sk.k==='st'||sk.k==='sh')return true;
  if(sk.k==='jc'){if(sk.run)return !sk.run.fin;return !!sk.fired&&t-sk.ft<.26}}
 if(P.swing>0&&rg.last){const sp=MVT[rg.last.wt][rg.last.step],p=rg.last.p;return p>=sp[3]&&p<=sp[4]}
 return false}
function ribSample(R,ps,yaw,wt,which){
 const w=which?R.wl:R.w;if(!w)return null;
 const rb=RIB[wt];let tip,base;
 if(wt==='Scythe'){const e=w.edge||[0,1,0];tip=[w.tip[0]+e[0]*30-w.dir[0]*9,w.tip[1]+e[1]*30-w.dir[1]*9,w.tip[2]+e[2]*30-w.dir[2]*9];base=[w.tip[0]-w.dir[0]*4,w.tip[1]-w.dir[1]*4,w.tip[2]-w.dir[2]*4]}
 else{tip=w.tip;const L=w.len*rb.frac;base=[w.tip[0]-w.dir[0]*L,w.tip[1]-w.dir[1]*L,w.tip[2]-w.dir[2]*L]}
 const a=toW(P,yaw,tip),b=toW(P,yaw,base);return{tx:a[0],ty:a[1],tz:a[2],bx:b[0],by:b[1],bz:b[2],t0:time}}
function sampleRibbon(q,rg,ps,R,X,wt){
 if(rg.ribT===time)return;rg.ribT=time;
 const rb=RIB[wt],on=ribbonOn(rg,wt);
 rg.rb=rg.rb.filter(s=>time-s.t0<rb.life);rg.rb2=(rg.rb2||[]).filter(s=>time-s.t0<rb.life);
 if(on){
  /* re-pose a few moments between this frame and the last so fast swings make smooth arcs */
  const kind=sk?'skt':'p',cur=sk?sk.t:(rg.last?rg.last.p:0),prevV=(rg.rsKind===kind&&rg.rsStep===(sk?sk.k:rg.last.step)&&rg.rsV!==undefined&&cur>=rg.rsV)?rg.rsV:null;
  const nSub=prevV!==null&&cur-prevV>0?(sk&&sk.run?1:3):0;
  for(let i=nSub;i>=1;i--){const v=lerp(cur,prevV,i/(nSub+1)),ov=kind==='skt'?{skt:v}:{p:v},ps2=buildPose(q,rg,ov),R2=solveRig(ps2,wt),yw=rg.yaw+ps2.spin;
   if(sk&&sk.run)break;const a=ribSample(R2,ps2,yw,wt,0);if(a)rg.rb.push(a);if(R2.wl&&ps2.twin>.5){const b=ribSample(R2,ps2,yw,wt,1);if(b)rg.rb2.push(b)}}
  const a=ribSample(R,ps,X.yaw,wt,0);if(a)rg.rb.push(a);if(R.wl&&ps.twin>.5){const b=ribSample(R,ps,X.yaw,wt,1);if(b)rg.rb2.push(b)}
  rg.rsKind=kind;rg.rsV=cur;rg.rsStep=sk?sk.k:rg.last.step}
 else{rg.rsV=undefined}}
function drawRibbon(arr,sty,K,col2,dtOn){
 const n=arr.length;if(n<2)return;
 const gc=dtOn?'255,70,100':(col2||sty.g),cc=dtOn?'255,220,230':sty.c;
 ctx.save();ctx.globalCompositeOperation='lighter';ctx.lineCap='round';ctx.lineJoin='round';
 const pr=s=>{const a=pj(s.tx,s.ty),b=pj(s.bx,s.by),al=1-(time-s.t0)/sty.life,tp=.3+.7*clamp(al,0,1),tx=a.x,ty=a.y-s.tz*a.s,bx=b.x,by=b.y-s.bz*b.s;return[tx,ty,tx+(bx-tx)*tp,ty+(by-ty)*tp,al]};
 let pv=pr(arr[0]);
 for(let i=1;i<n;i++){const c=pr(arr[i]),al=clamp(Math.min(pv[4],c[4]),0,1);
  if(al>0&&Math.hypot(c[0]-pv[0],c[1]-pv[1])<420){
   ctx.fillStyle='rgba('+gc+','+(al*.42)+')';ctx.beginPath();ctx.moveTo(pv[2],pv[3]);ctx.lineTo(pv[0],pv[1]);ctx.lineTo(c[0],c[1]);ctx.lineTo(c[2],c[3]);ctx.closePath();ctx.fill();
   ctx.strokeStyle='rgba('+cc+','+(al*.9)+')';ctx.lineWidth=Math.max(.8,sty.w*K*al);ctx.beginPath();ctx.moveTo(pv[0],pv[1]);ctx.lineTo(c[0],c[1]);ctx.stroke()}
  pv=c}
 ctx.restore()}

/* ---------- drawSwing now draws the real blade trail (and replaces the flat arc that hung below him in the air) ---------- */
function drawSwing(){
 const rg=P.rg;if(!rg)return;const wt=wtype(WP),sty=RIB[wt],K=pj(P.x,P.y).s;
 drawRibbon(rg.rb,sty,K,null,P.dtT>0);if(rg.rb2&&rg.rb2.length)drawRibbon(rg.rb2,sty,K,sty.g2,P.dtT>0);
 ctx.globalAlpha=1}

/* ---------- afterimages: glowing silhouettes of the hero ---------- */
function ghostPush(q,life,col){const rg=q.P.rg;if(!rg||!rg.ps)return;trail.push({g:1,x:q.P.x,y:q.P.y,z:q.P.z,yaw:rg.X?rg.X.yaw:rg.yaw,ps:rg.ps,wt:wtype(q.WP||WP),t:life,m:life,col:col||'120,190,255'})}
function drawRigLite(R,X){
 const S=p=>{const c=Math.cos(X.yaw),s=Math.sin(X.yaw);return[X.x+(p[0]*c-p[1]*s)*X.k,X.y+(p[0]*s+p[1]*c)*X.k*VS-p[2]*X.k]};
 ctx.lineCap='round';ctx.lineJoin='round';
 const ch=(a,b,c,w)=>{const A=S(a),B=S(b),C=S(c);ctx.lineWidth=w*X.k;ctx.beginPath();ctx.moveTo(A[0],A[1]);ctx.lineTo(B[0],B[1]);ctx.lineTo(C[0],C[1]);ctx.stroke()};
 ctx.strokeStyle=ctx.fillStyle=X.tint;
 ch(R.hjR,R.knR,R.anR,8.5);ch(R.hjL,R.knL,R.anL,8.5);ch(R.sR,R.elR,R.hR,7);ch(R.sL,R.elL,R.hL,7);
 const a=S(vadd(R.hip,[0,0,3])),b=S(R.Cs);ctx.lineWidth=24*X.k;ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke();
 const h=S(R.hc);ctx.beginPath();ctx.arc(h[0],h[1],10.5*X.k,0,7);ctx.fill();
 const o=S(R.w.o),t=S(R.w.tip);ctx.lineWidth=3.4*X.k;ctx.beginPath();ctx.moveTo(o[0],o[1]);ctx.lineTo(t[0],t[1]);ctx.stroke();
 if(R.wl&&R.ps.twin>.5){const o2=S(R.wl.o),t2=S(R.wl.tip);ctx.beginPath();ctx.moveTo(o2[0],o2[1]);ctx.lineTo(t2[0],t2[1]);ctx.stroke()}}
function drawTrail(){
 for(const q of trail){if(!q.g)continue;const p=pj(q.x,q.y),K=p.s,al=clamp(q.t/q.m,0,1),X={x:p.x,y:p.y-q.z*K,k:K*.94,yaw:q.yaw+q.ps.spin,tint:'rgba('+q.col+','+(.5*al)+')',wt:q.wt};
  ctx.save();ctx.globalCompositeOperation='lighter';drawRigLite(solveRig(q.ps,q.wt),X);ctx.restore()}}

/* ---------- extra FX: ground cracks from heavy slams ---------- */
{const _fx10=drawFX;drawFX=function(){_fx10();
 for(const q of rings){if(q.k!=='crack')continue;const k=1-q.t/q.m;
  wd(q.x,q.y,()=>{ctx.save();ctx.globalCompositeOperation='lighter';ctx.lineCap='round';
   for(let i=0;i<q.n;i++){const a=q.a[i],r0=8,r1=24+(q.sc||130)*eo3(k*1.6)*q.l[i];ctx.strokeStyle='rgba(255,'+(150+i*7)+',70,'+(1-k)+')';ctx.lineWidth=4*(1-k)+1;
    ctx.beginPath();ctx.moveTo(Math.cos(a)*r0,Math.sin(a)*r0);const am=a+q.j[i];ctx.lineTo(Math.cos(am)*(r0+r1)*.55,Math.sin(am)*(r0+r1)*.55);ctx.lineTo(Math.cos(a)*r1,Math.sin(a)*r1);ctx.stroke()}
   const g=ctx.createRadialGradient(0,0,4,0,0,60+k*60);g.addColorStop(0,'rgba(255,170,80,'+(.5*(1-k))+')');g.addColorStop(1,'rgba(255,120,40,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,120,0,7);ctx.fill();ctx.restore()},q.z||0)}}}
function crackRing(x,y,sc,z){const n=11,a=[],l=[],j=[];for(let i=0;i<n;i++){a.push(i/n*Math.PI*2+rnd(-.2,.2));l.push(rnd(.55,1));j.push(rnd(-.35,.35))}rings.push({x,y,z:z===undefined?gnd(x,y,P.z):z,t:.9,m:.9,sc:sc||120,k:'crack',n,a,l,j})}
