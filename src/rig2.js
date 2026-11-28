/* ====================================================================
   v10 PART 2 - drawing the skeleton (cartoon-3D, depth sorted)
   ==================================================================== */
function hull2(pts){pts=pts.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]);if(pts.length<3)return pts;const cr=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]),lo=[],up=[];
 for(const p of pts){while(lo.length>=2&&cr(lo[lo.length-2],lo[lo.length-1],p)<=0)lo.pop();lo.push(p)}
 for(let i=pts.length-1;i>=0;i--){const p=pts[i];while(up.length>=2&&cr(up[up.length-2],up[up.length-1],p)<=0)up.pop();up.push(p)}
 lo.pop();up.pop();return lo.concat(up)}
/* v17: every body panel is shaded (light from the top left, darker underneath) instead of flat */
function shadeFill(pts,fill){if(typeof fill!=='string'||fill[0]!=='#'||fill.length!==7)return fill;let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const p of pts){if(p[0]<x0)x0=p[0];if(p[0]>x1)x1=p[0];if(p[1]<y0)y0=p[1];if(p[1]>y1)y1=p[1]}
 if(!(x1-x0>2&&y1-y0>2)||!isFinite(x0+y0+x1+y1))return fill;const g=ctx.createLinearGradient(x0,y0,x0+(x1-x0)*.45,y1);g.addColorStop(0,shade10(fill,.22));g.addColorStop(.5,fill);g.addColorStop(1,shade10(fill,-.3));return g}
function rpoly(pts,fill,k,tint,lw){if(pts.length<3)return;ctx.beginPath();ctx.moveTo(pts[0][0],pts[0][1]);for(let i=1;i<pts.length;i++)ctx.lineTo(pts[i][0],pts[i][1]);ctx.closePath();
 if(!tint){ctx.lineJoin='round';ctx.lineWidth=lw||1.6;ctx.strokeStyle=OUTC;ctx.stroke()}ctx.fillStyle=tint?fill:shadeFill(pts,fill);ctx.fill()}
function rchain(pts,ws,cols,k,tint){ctx.lineCap='round';ctx.lineJoin='round';
 if(!tint){ctx.strokeStyle=OUTC;for(let i=0;i<pts.length-1;i++){ctx.lineWidth=ws[i]*k+2;ctx.beginPath();ctx.moveTo(pts[i][0],pts[i][1]);ctx.lineTo(pts[i+1][0],pts[i+1][1]);ctx.stroke()}}
 for(let i=0;i<pts.length-1;i++){ctx.strokeStyle=tint||cols[i];ctx.lineWidth=ws[i]*k;ctx.beginPath();ctx.moveTo(pts[i][0],pts[i][1]);ctx.lineTo(pts[i+1][0],pts[i+1][1]);ctx.stroke()}
 /* round limbs: a soft highlight down the lit side and a shadow down the other */
 if(!tint)for(let i=0;i<pts.length-1;i++){const c=cols[i];if(typeof c!=='string'||c[0]!=='#'||c.length!==7)continue;const w=ws[i]*k;if(w<3)continue;
  ctx.lineWidth=w*.32;ctx.strokeStyle=shade10(c,-.32);ctx.beginPath();ctx.moveTo(pts[i][0]+w*.28,pts[i][1]+w*.2);ctx.lineTo(pts[i+1][0]+w*.28,pts[i+1][1]+w*.2);ctx.stroke();
  ctx.lineWidth=w*.22;ctx.strokeStyle=shade10(c,.28);ctx.beginPath();ctx.moveTo(pts[i][0]-w*.24,pts[i][1]-w*.18);ctx.lineTo(pts[i+1][0]-w*.24,pts[i+1][1]-w*.18);ctx.stroke()}}
function rline(a,b,w,c){ctx.lineCap='round';ctx.strokeStyle=c;ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke()}

const HSP=[[-.2,0,1,15,.9],[-.1,.55,.85,13,.9],[-.1,-.55,.85,13,.9],[.2,0,.98,12,.4],[-.55,.45,.7,13,1],[-.55,-.45,.7,13,1],[-.78,0,.55,12,1.1],[-.3,.85,.4,9,1],[-.3,-.85,.4,9,1]];
const BANG=[[.82,.0,.6,10,-.15],[.72,.5,.5,9,-.1],[.72,-.5,.5,9,-.1]];

function drawRig(R,X){
 const ps=R.ps,k=X.k,pal=X.pal,tint=X.tint,wt=X.wt,c0=Math.cos(X.yaw),s0=Math.sin(X.yaw),VSc=VS;
 const S=p=>{const ox=p[0]*c0-p[1]*s0,oy=p[0]*s0+p[1]*c0;return[X.x+ox*k,X.y+oy*k*VSc-p[2]*k,oy]};
 const WY=v=>v[0]*s0+v[1]*c0;       /* world "toward the camera" part of a direction */
 const items=[],push=(d,f)=>items.push([d,f]),C=c=>tint||c;
 const hip=R.hip,hf=R.hf,hr=R.hr,hu=R.hu;
 /* ---- legs ---- */
 for(const sd of[1,-1]){
  const hj=sd>0?R.hjR:R.hjL,kn=sd>0?R.knR:R.knL,an=sd>0?R.anR:R.anL,a=S(hj),b=S(kn),c=S(an);
  const fd=R.fh,toe=S([an[0]+fd[0]*10.5,an[1]+fd[1]*10.5,Math.max(1.2,an[2]-3)]),heel=S([an[0]-fd[0]*3.5,an[1]-fd[1]*3.5,Math.max(1.5,an[2]-1.5)]);
  const sb=S([kn[0]+(an[0]-kn[0])*.42,kn[1]+(an[1]-kn[1])*.42,kn[2]+(an[2]-kn[2])*.42]);
  push((a[2]+b[2]+c[2])/3+(sd>0?.02:0),()=>{
   rchain([a,b,sb],[10.6,8.8],[C(pal.pants),C(pal.pants)],k,tint);
   rchain([sb,c],[9.2],[C(pal.boot)],k,tint);
   rchain([heel,toe],[6.4],[C(pal.boot)],k,tint);
   if(!tint){rline(S([kn[0]+(an[0]-kn[0])*.4+fd[0]*.5,kn[1]+(an[1]-kn[1])*.4,kn[2]+(an[2]-kn[2])*.4]),sb,1.4*k,pal.buckle);const m=[(sb[0]+c[0])/2,(sb[1]+c[1])/2];rline([m[0]-3.4*k,m[1]],[m[0]+3.4*k,m[1]],1.5*k,pal.buckle)}})}
 /* ---- coat tails ---- */
 const cs=X.rg.coat,hz=hip[2],fh=R.fh,rh=R.rh,sway=[cs[0],cs[1]],lift=Math.min(5,Math.abs(X.rg.lf)*.02);
 const mkp=(a,b,z)=>[hip[0]+fh[0]*a+rh[0]*b,hip[1]+fh[1]*a+rh[1]*b,z];
 const panels=[
  {a:[mkp(-6,-10,hz+4),mkp(-6,10,hz+4),mkp(-10+sway[0]*1.25,13+sway[1]*.5,hz-27+lift),mkp(-10+sway[0]*1.25,-13+sway[1]*.5,hz-27+lift)],back:1},
  {a:[mkp(5,10,hz+4),mkp(-6,10,hz+4),mkp(-8+sway[0]*.9+ps.fR[0]*.25,15+sway[1]*.6,hz-24+lift),mkp(7+sway[0]*.5+ps.fR[0]*.35,13.5+sway[1]*.3,hz-23+lift)]},
  {a:[mkp(5,-10,hz+4),mkp(-6,-10,hz+4),mkp(-8+sway[0]*.9+ps.fL[0]*.25,-15+sway[1]*.6,hz-24+lift),mkp(7+sway[0]*.5+ps.fL[0]*.35,-13.5+sway[1]*.3,hz-23+lift)]}];
 for(const pn of panels){const sp=pn.a.map(S),d=(sp[0][2]+sp[1][2]+sp[2][2]+sp[3][2])/4+(pn.back?-.4:0);
  push(d,()=>{const top=Math.min(sp[0][1],sp[1][1]),bot=Math.max(sp[2][1],sp[3][1]);let f=C(pal.coat);
   if(!tint){const g=ctx.createLinearGradient(0,top,0,bot+1);g.addColorStop(0,pal.coatL);g.addColorStop(.35,pal.coat);g.addColorStop(1,pal.coatD);f=g}
   rpoly(sp,f,k,tint,1.7);if(!tint){rline(sp[3],sp[2],1.7*k,pal.trim);}})}
 /* ---- torso ---- */
 {const W0=vadd(hip,vmul(R.s,4)),Cs=R.Cs,rt=R.rt,ft=R.ft,P=(c,a,b)=>S(vadd(vadd(c,vmul(rt,a)),vmul(ft,b)));
  const pts=hull2([P(W0,-11.5,-7),P(W0,11.5,-7),P(W0,11.5,7),P(W0,-11.5,7),P(Cs,-15.5,-8),P(Cs,15.5,-8),P(Cs,15.5,8),P(Cs,-15.5,8)]);
  const vis=clamp(WY(ft)*2.4,-1,1),dth=(S(R.W)[2]);
  push(dth,()=>{let f=C(pal.coat);if(!tint){const g=ctx.createLinearGradient(0,Math.min(...pts.map(p=>p[1])),0,Math.max(...pts.map(p=>p[1])));g.addColorStop(0,pal.coatL);g.addColorStop(.5,pal.coat);g.addColorStop(1,pal.coatD);f=g}
   rpoly(pts,f,k,tint,1.9);
   if(!tint){
    if(vis>.04){ctx.globalAlpha=Math.min(1,vis*1.2)*(ctx.globalAlpha||1);
     const t0=P(Cs,-5.2,8.3),t1=P(Cs,5.2,8.3),b1=P(W0,3.6,7.4),b0=P(W0,-3.6,7.4);rpoly([t0,t1,b1,b0],pal.shirt,k,false,1.2);
     const n0=P(Cs,-3,8.4),n1=P(Cs,3,8.4),n2=S(vadd(vadd(Cs,vmul(R.s,-9)),vmul(ft,8.4)));ctx.fillStyle=pal.skin;ctx.beginPath();ctx.moveTo(n0[0],n0[1]);ctx.lineTo(n1[0],n1[1]);ctx.lineTo(n2[0],n2[1]);ctx.closePath();ctx.fill();
     rline(P(Cs,-5.6,8.5),P(W0,-4,7.6),1.5*k,pal.trim);rline(P(Cs,5.6,8.5),P(W0,4,7.6),1.5*k,pal.trim);
     ctx.globalAlpha=1}
    else if(vis<-.04){ctx.globalAlpha=Math.min(1,-vis*1.2);rline(P(Cs,0,-8.4),P(W0,0,-7.4),1.6*k,pal.coatD);rline(P(Cs,-8,-8.2),P(Cs,8,-8.2),1.4*k,pal.trim);ctx.globalAlpha=1}
    }})
  /* sash band */
  const Wb=vadd(hip,vmul(R.s,9.5)),bp=hull2([P(vadd(Wb,[0,0,-2.6]),-12,-7.8),P(vadd(Wb,[0,0,-2.6]),12,-7.8),P(vadd(Wb,[0,0,-2.6]),12,7.8),P(vadd(Wb,[0,0,-2.6]),-12,7.8),P(vadd(Wb,[0,0,2.6]),-12,-7.8),P(vadd(Wb,[0,0,2.6]),12,-7.8),P(vadd(Wb,[0,0,2.6]),12,7.8),P(vadd(Wb,[0,0,2.6]),-12,7.8)]);
  push(dth+.15,()=>{rpoly(bp,C(pal.sash),k,tint,1.4);
   /* sash tails */
   const o=P(vadd(Wb,[0,0,0]),-9,5),sx=sway[0]*.9,sy=sway[1]*.6,t1=S(vadd(vadd(o,[0,0,0]),[0,0,0]));
   const q0=S(vadd(vadd(Wb,vmul(rt,-9)),vmul(ft,6))),q1=S(vadd(vadd(Wb,vmul(rt,-6)),vmul(ft,6))),q2=S([Wb[0]+fh[0]*(4+sx)+rh[0]*(-11+sy),Wb[1]+fh[1]*(4+sx)+rh[1]*(-11+sy),Wb[2]-17]),q3=S([Wb[0]+fh[0]*(5+sx)+rh[0]*(-7+sy),Wb[1]+fh[1]*(5+sx)+rh[1]*(-7+sy),Wb[2]-15]);
   rpoly([q0,q1,q3,q2],C(pal.sash),k,tint,1.2)});
  /* collar */
  const cl=hull2([P(vadd(Cs,[0,0,0]),-12,-8),P(vadd(Cs,[0,0,0]),12,-8),P(vadd(Cs,vmul(R.s,5)),-8,-8),P(vadd(Cs,vmul(R.s,5)),8,-8),P(vadd(Cs,vmul(R.s,5)),-9,3),P(vadd(Cs,vmul(R.s,5)),9,3)]);
  push(dth-.35,()=>{rpoly(cl,C(pal.coatD),k,tint,1.4)})}
 /* ---- arms ---- */
 for(const sd of[1,-1]){
  const sh=sd>0?R.sR:R.sL,el=sd>0?R.elR:R.elL,hd_=sd>0?R.hR:R.hL,a=S(sh),b=S(el),c=S(hd_);
  push((a[2]+b[2]+c[2])/3+(sd>0?.05:0),()=>{
   rchain([a,b],[8.4],[C(pal.coat)],k,tint);
   const m=S([el[0]+(hd_[0]-el[0])*.55,el[1]+(hd_[1]-el[1])*.55,el[2]+(hd_[2]-el[2])*.55]);
   rchain([b,c],[6.4],[C(pal.coatD)],k,tint);
   if(!tint){rchain([m,c],[6.9],[pal.brace],k,false);rline([m[0]-.8*k,m[1]-.8*k],[m[0]+.8*k,m[1]+.8*k],0,pal.trim)}
   ctx.fillStyle=C(pal.glove);ctx.beginPath();ctx.arc(c[0],c[1],3.9*k,0,7);ctx.fill();if(!tint){ctx.lineWidth=1.3;ctx.strokeStyle=OUTC;ctx.stroke()}})}
 /* ---- weapon(s) ---- */
 const gunOn=ps.gun>.45,ocOn=ps.oc>.45;
 if(!gunOn&&!ocOn){
  push(S(R.hR)[2]+.4,()=>drawWeaponModel(R.w,wt,X,S,1));
  if(R.wl&&ps.twin>.5)push(S(R.hL)[2]+.4,()=>drawWeaponModel(R.wl,wt,X,S,-1))}
 else if(gunOn){push(S(R.hR)[2]+.4,()=>drawPistol(R,X,S))}
 else if(ocOn){const m=S(vmul(vadd(R.hR,R.hL),.5));push(m[2]+.5,()=>{ctx.fillStyle='#6fb7ff';ctx.strokeStyle='#10202f';ctx.lineWidth=1.5;ctx.beginPath();ctx.ellipse(m[0],m[1],10*k,6*k,-.4,0,7);ctx.fill();ctx.stroke();
   ctx.fillStyle='#10202f';for(let i=0;i<4;i++){ctx.beginPath();ctx.arc(m[0]+(i*4-6)*k,m[1]-1*k,1.2*k,0,7);ctx.fill()}})}
 /* ---- head + hair ---- */
 {const hc=R.hc,H=S(hc),hr_=10.4*k,P3=(f,r,u)=>vadd(hc,vadd(vadd(vmul(hf,f),vmul(hr,r)),vmul(hu,u))),hl=X.rg.hair,hfy=WY(hf);
  const hairC=C(pal.hair),hairD=C(pal.hairD);
  /* back volume */
  const bk=S(P3(-3.5+hl[0]*.3,0,2.5));
  push(H[2]-hfy*7.5,()=>{ctx.fillStyle=hairC;ctx.beginPath();ctx.arc(bk[0],bk[1],hr_*1.03,0,7);ctx.fill();if(!tint){ctx.lineWidth=1.6;ctx.strokeStyle=OUTC;ctx.stroke();ctx.strokeStyle=hairD;ctx.lineWidth=1.2;for(let i=0;i<3;i++){ctx.beginPath();ctx.arc(bk[0]+(i-1)*hr_*.22,bk[1]-hr_*.1,hr_*(.55+i*.12),Math.PI*(1.12+i*.08),Math.PI*(1.88-i*.05));ctx.stroke()}}});
  const spike=(sp,fl)=>{const bd=vnrm([sp[0],sp[1],sp[2]]),base=P3(bd[0]*9.4,bd[1]*9.4,bd[2]*9.4),len=sp[3],sw=sp[4],
    tipd=[bd[0]*.55-sw*.5+hl[0]*.045,bd[1]*.75+hl[1]*.05,bd[2]*.55+.7],tl=vnrm(tipd),
    tip=P3(bd[0]*9.4+tl[0]*len,bd[1]*9.4+tl[1]*len,bd[2]*9.4+tl[2]*len),b0=S(base),t0=S(tip),sidew=vmul(vnrm(vcross(tl,bd)),4.4),
    s1=S(vadd(base,sidew)),s2=S(vsub(base,sidew));
   return[b0[2]+(fl?1.2:0),()=>{rpoly([s1,t0,s2],hairC,k,tint,1.4);if(!tint)rline(b0,t0,1*k,hairD)}]};
  for(const sp of HSP){const it=spike(sp,0);push(it[0],it[1])}
  push(H[2],()=>{if(tint){ctx.fillStyle=tint;ctx.beginPath();ctx.arc(H[0],H[1],hr_,0,7);ctx.fill();return}
   const g=ctx.createRadialGradient(H[0]-hr_*.3,H[1]-hr_*.4,hr_*.2,H[0],H[1],hr_*1.1);g.addColorStop(0,pal.skin);g.addColorStop(1,shade10(pal.skin,-.25));
   ctx.fillStyle=g;ctx.beginPath();ctx.arc(H[0],H[1],hr_,0,7);ctx.fill();ctx.lineWidth=1.6;ctx.strokeStyle=OUTC;ctx.stroke();
   if(hfy>.12){ctx.globalAlpha=Math.min(1,(hfy-.12)*3);
    for(const sdd of[-1,1]){const e=S(P3(8.6,sdd*3.9,.8)),by=S(P3(8.5,sdd*4.3,3.8)),by2=S(P3(8.2,sdd*2,3.1));
     ctx.fillStyle='#fff';ctx.beginPath();ctx.ellipse(e[0],e[1],2.5*k,3.2*k,0,0,7);ctx.fill();
     ctx.fillStyle=pal.eye;ctx.beginPath();ctx.ellipse(e[0],e[1]+.2*k,1.8*k,2.7*k,0,0,7);ctx.fill();ctx.fillStyle='#0b0b14';ctx.beginPath();ctx.arc(e[0],e[1]+.3*k,1*k,0,7);ctx.fill();
     rline(by,by2,1.5*k,'#2a2230')}
    const mo=S(P3(8.6,0,-4.2)),ml=S(P3(8.4,-2.4,-3.8)),mr=S(P3(8.4,2.4,-3.8));ctx.strokeStyle='#7a3a3a';ctx.lineWidth=1.3*k;ctx.beginPath();ctx.moveTo(ml[0],ml[1]);ctx.quadraticCurveTo(mo[0],mo[1]+(ps.smile>0?3.5:.2)*k,mr[0],mr[1]);ctx.stroke();
    ctx.globalAlpha=1}});
  for(const sp of BANG){const it=spike(sp,1);push(H[2]+1.6,it[1])}}
 items.sort((a,b)=>a[0]-b[0]);for(const it of items)it[1]()}

/* ---------- weapon models ---------- */
function drawWeaponModel(w,wt,X,S,side){
 const k=X.k,tint=X.tint,o=S(w.o),h=S([w.o[0]+w.dir[0]*w.back,w.o[1]+w.dir[1]*w.back,w.o[2]+w.dir[2]*w.back]),t=S(w.tip),col=X.wcol||'#cfe6ff',dt=X.dtOn;
 const dx=t[0]-o[0],dy=t[1]-o[1],L=Math.hypot(dx,dy)||1,ux=dx/L,uy=dy/L,nx=-uy,ny=ux,glow=dt?'#ff4d6d':col;
 const edge=w.edge?S([w.o[0]+w.edge[0]*10,w.o[1]+w.edge[1]*10,w.o[2]+w.edge[2]*10]):[o[0]+nx,o[1]+ny];let es=Math.sign((edge[0]-o[0])*nx+(edge[1]-o[1])*ny)||1;
 const P=(d,n)=>[o[0]+ux*d+nx*n*es,o[1]+uy*d+ny*n*es],at=f=>[o[0]+dx*f,o[1]+dy*f];
 const sh=(c)=>tint||c,halo=(a,b,wd)=>{ctx.save();ctx.globalAlpha=(ctx.globalAlpha||1)*.3;rline(a,b,wd*k,glow);ctx.restore()};
 const blade=(w0,w1,tipLen,fill)=>{const a=at(w.back/(w.len+w.back)),b=t;const bl=[ [a[0]+nx*w0*k,a[1]+ny*w0*k],[b[0]-ux*tipLen*k+nx*w1*k,b[1]-uy*tipLen*k+ny*w1*k],[b[0],b[1]],[b[0]-ux*tipLen*k-nx*w1*k,b[1]-uy*tipLen*k-ny*w1*k],[a[0]-nx*w0*k,a[1]-ny*w0*k]];
  if(!tint)halo(a,b,w0*3.2+3);rpoly(bl,fill,k,tint,1.6);
  if(!tint){rline(a,[b[0]-ux*tipLen*k,b[1]-uy*tipLen*k],1.1*k,'#fff');rline([a[0]+nx*w0*.55*k,a[1]+ny*w0*.55*k],[b[0]-ux*(tipLen+3)*k+nx*w1*.5*k,b[1]-uy*(tipLen+3)*k+ny*w1*.5*k],1*k,glow)}};
 const grip=(a,b,wd)=>rline(a,b,wd*k+(tint?0:2),tint||OUTC),grip2=(a,b,wd,c)=>rline(a,b,wd*k,sh(c));
 const guard=(f,len,c)=>{const g=at(f);rline([g[0]+nx*len*k,g[1]+ny*len*k],[g[0]-nx*len*k,g[1]-ny*len*k],3.2*k+(tint?0:2),tint||OUTC);rline([g[0]+nx*len*k,g[1]+ny*len*k],[g[0]-nx*len*k,g[1]-ny*len*k],3.2*k,sh(c))};
 if(wt==='Sword'){
  grip(o,at(w.back/(w.len+w.back)),4);grip2(o,at(w.back/(w.len+w.back)),4,'#3a2a1c');
  blade(2.6,2.3,7,tint||(dt?'#ffd0d6':'#dfe9f7'));guard(w.back/(w.len+w.back),6.2,'#d2ad5f');ctx.fillStyle=sh('#d2ad5f');ctx.beginPath();ctx.arc(o[0],o[1],2.4*k,0,7);ctx.fill()}
 else if(wt==='Greatsword'){
  grip(o,at(w.back/(w.len+w.back)),5);grip2(o,at(w.back/(w.len+w.back)),5,'#2a2030');
  blade(6.3,5.4,12,tint||(dt?'#e8b8c2':'#b6c2d6'));guard(w.back/(w.len+w.back),10.5,'#8e6a3a');ctx.fillStyle=sh('#8e6a3a');ctx.beginPath();ctx.arc(o[0],o[1],3.3*k,0,7);ctx.fill()}
 else if(wt==='Twin Blades'){
  const a=at(w.back/(w.len+w.back)),bend=5*k*(side||1),m=[(a[0]+t[0])/2+nx*bend*es,(a[1]+t[1])/2+ny*bend*es];
  grip(o,a,3.6);grip2(o,a,3.6,'#34242e');
  if(!tint)halo(a,t,7);
  ctx.beginPath();ctx.moveTo(a[0]+nx*2.4*k,a[1]+ny*2.4*k);ctx.quadraticCurveTo(m[0]+nx*3.2*k,m[1]+ny*3.2*k,t[0],t[1]);ctx.quadraticCurveTo(m[0]-nx*1.2*k,m[1]-ny*1.2*k,a[0]-nx*2.4*k,a[1]-ny*2.4*k);ctx.closePath();
  if(!tint){ctx.lineWidth=1.6;ctx.strokeStyle=OUTC;ctx.stroke()}ctx.fillStyle=sh(dt?'#ffc4cc':'#e4ecfa');ctx.fill();
  if(!tint){ctx.strokeStyle=glow;ctx.lineWidth=1.1*k;ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.quadraticCurveTo(m[0]+nx*1.6*k,m[1]+ny*1.6*k,t[0],t[1]);ctx.stroke()}
  guard(w.back/(w.len+w.back),4.2,'#7f7f96')}
 else if(wt==='Spear'){
  const head=at(1-.2),tt=t;
  grip(o,head,3.2);grip2(o,head,3.2,'#6f4b2c');if(!tint)rline(o,head,1*k,'#9b7448');
  ctx.fillStyle=sh('#c8c0b4');ctx.beginPath();ctx.arc(o[0],o[1],2.1*k,0,7);ctx.fill();
  const hh=[[head[0]+nx*4.8*k,head[1]+ny*4.8*k],[head[0]+ux*8*k+nx*5.6*k,head[1]+uy*8*k+ny*5.6*k],[tt[0],tt[1]],[head[0]+ux*8*k-nx*5.6*k,head[1]+uy*8*k-ny*5.6*k],[head[0]-nx*4.8*k,head[1]-ny*4.8*k]];
  if(!tint)halo(head,tt,9);rpoly(hh,tint||(dt?'#ffd0d6':'#e4eaf4'),k,tint,1.6);if(!tint)rline(head,[tt[0]-ux*3*k,tt[1]-uy*3*k],1*k,'#fff');
  const tw=Math.sin(time*9+o[0]*.05);rline(head,[head[0]-ux*10*k+nx*(5+tw*2.5)*k,head[1]-uy*10*k+ny*(5+tw*2.5)*k],2.6*k,tint||'#cf2c44');
  guard(.8,3,'#bba37a')}
 else{ /* scythe */
  const top=at(1-.06);grip(o,top,3.4);grip2(o,top,3.4,'#3b2a46');if(!tint)rline(o,top,1*k,'#6b4d7d');
  ctx.fillStyle=sh('#9a8aa8');ctx.beginPath();ctx.arc(o[0],o[1],2.1*k,0,7);ctx.fill();
  const dirE=w.edge||[0,1,0],eP=S([w.tip[0]+dirE[0]*30-w.dir[0]*9,w.tip[1]+dirE[1]*30-w.dir[1]*9,w.tip[2]+dirE[2]*30-w.dir[2]*9]),
   eM=S([w.tip[0]+dirE[0]*17-w.dir[0]*1,w.tip[1]+dirE[1]*17-w.dir[1]*1,w.tip[2]+dirE[2]*17-w.dir[2]*1]),
   eI=S([w.tip[0]+dirE[0]*17-w.dir[0]*8,w.tip[1]+dirE[1]*17-w.dir[1]*8,w.tip[2]+dirE[2]*17-w.dir[2]*8]),r0=top;
  if(!tint)halo(top,eP,8);
  ctx.beginPath();ctx.moveTo(r0[0]-ux*2*k,r0[1]-uy*2*k);ctx.quadraticCurveTo(eM[0],eM[1],eP[0],eP[1]);ctx.quadraticCurveTo(eI[0],eI[1],r0[0]-ux*7*k,r0[1]-uy*7*k);ctx.closePath();
  if(!tint){ctx.lineWidth=1.6;ctx.strokeStyle=OUTC;ctx.stroke()}ctx.fillStyle=sh(dt?'#ffc4cc':'#cfc6dc');ctx.fill();
  if(!tint){ctx.strokeStyle=glow;ctx.lineWidth=1.1*k;ctx.beginPath();ctx.moveTo(r0[0]-ux*2*k,r0[1]-uy*2*k);ctx.quadraticCurveTo(eM[0],eM[1],eP[0],eP[1]);ctx.stroke()}
  guard(.9,3,'#7a5a8a')}}
function drawPistol(R,X,S){const k=X.k,hnd=S(R.hR),d=R.bR,mz=S([R.hR[0]+d[0]*22,R.hR[1]+d[1]*22,R.hR[2]+d[2]*22]),bk=S([R.hR[0]-d[0]*4,R.hR[1]-d[1]*4,R.hR[2]-d[2]*4]);
 ctx.lineCap='round';rline(bk,mz,6.6*k+2,OUTC);rline(bk,mz,6.6*k,'#6f7684');rline([bk[0],bk[1]-1.4*k],[mz[0],mz[1]-1.4*k],2*k,'#c8cfdb');
 rline([bk[0],bk[1]],[bk[0]-1*k,bk[1]+9*k],5*k+2,OUTC);rline([bk[0],bk[1]],[bk[0]-1*k,bk[1]+9*k],5*k,'#4a3020');
 if(X.flash>0){const g=ctx.createRadialGradient(mz[0],mz[1],1,mz[0],mz[1],17*k);g.addColorStop(0,'#fff');g.addColorStop(.4,'#ffd45a');g.addColorStop(1,'rgba(255,120,30,0)');ctx.fillStyle=g;ctx.fillRect(mz[0]-18*k,mz[1]-18*k,36*k,36*k)}}
