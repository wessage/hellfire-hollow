/* ====================================================================
   v11 - shots leave the real muzzle at the hero's height, and every attack
   effect stands on the surface under the hero (pillars, platforms)
   ==================================================================== */
/* bullet height while flying: from the muzzle down/up to the target's chest */
function bzP(b){if(b.z0===undefined)return 38;const f=b.dd>1?clamp(Math.hypot(b.x-b.sx,b.y-b.sy)/b.dd,0,1):1;return b.z0+(b.zt-b.z0)*f}
/* where the pistol muzzle really is (in the fully aimed pose), in world coordinates */
function muzzleW(q,yaw){
 const rg=q.P.rg;if(!rg)return null;
 try{const ps0=buildPose(q,rg,{}),a=clonePs(ps0);gunPose(q.P,a);const ps=blendPs(ps0,a,1),R=solveRig(ps,wtype(q.WP||WP)),d=R.bR;
  return toW(q.P,yaw,[R.hR[0]+d[0]*24,R.hR[1]+d[1]*24,R.hR[2]+d[2]*24])}catch(e){return null}}
{const _sh11=shoot;shoot=function(dtOn){const n0=pbul.length;_sh11(dtOn);
 if(pbul.length>n0){const b=pbul[pbul.length-1],yaw=Math.atan2(P.fy,P.fx),m=muzzleW(cur,yaw);
  let mx=P.x+P.fx*26,my=P.y+P.fy*26,mz=P.z+38;if(m&&isFinite(m[0]+m[1]+m[2])){mx=m[0];my=m[1];mz=m[2]}
  b.x=mx;b.y=my;b.sx=mx;b.sy=my;b.z0=mz;
  const t=nearest(9999);let zt=mz,dd=1;if(t){zt=(t.fly?t.z:0)+34;dd=Math.max(40,Math.hypot(t.x-mx,t.y-my))}
  b.zt=zt;b.dd=dd;
  for(let i=0;i<5;i++)parts.push({x:mx+P.fx*3,y:my+P.fy*3,z:mz-34,vx:P.fx*rnd(80,260)+rnd(-60,60),vy:P.fy*rnd(80,260)+rnd(-60,60),t:.16,m:.16,c:i%2?'#fff3b0':'#ffb347',s:rnd(2,4)});
  /* the spent casing flies out of the gun's side at gun height */
  const cs=parts[parts.length-6];if(cs&&cs.c==='#d9b25a'){cs.x=mx-P.fx*12;cs.y=my-P.fy*12;cs.z=mz-34}}}}

/* effects made while a hero acts stand on the floor/pillar under the effect, not on the room floor */
{const _pl11=player;player=function(dt,inp){const nr=rings.length,np=parts.length,nf=fts.length,A_=rings,B_=parts,C_=fts;
 _pl11(dt,inp);
 if(rings===A_)for(let i=nr;i<rings.length;i++){const q=rings[i];if(q.z===undefined)q.z=gnd(q.x,q.y,P.z)}
 if(parts===B_)for(let i=np;i<parts.length;i++){const q=parts[i];if(q.z===undefined)q.z=gnd(q.x,q.y,P.z)}
 if(fts===C_)for(let i=nf;i<fts.length;i++){const q=fts[i];if(q.z===undefined)q.z=Math.hypot(q.x-P.x,q.y-P.y)<30?gnd(P.x,P.y,P.z):0}}}

/* Rift Cut wind-up circle + glow rise with the hero */
function drawJC(){if(sk.fired)return;const t=clamp(sk.t/.42,0,1),tg=sk.tgt&&!sk.tgt.dead?sk.tgt:null,ox=tg?tg.x:P.x,oy=tg?tg.y:P.y,p=pj(P.x,P.y),R=150*(1-t*.8)+30,gold=sk.t>.3&&sk.t<.42;
 wd(ox,oy,()=>{ctx.lineWidth=3;for(let i=0;i<2;i++){ctx.strokeStyle=gold?'rgba(255,225,120,.95)':'rgba(130,200,255,'+(.3+t*.6)+')';ctx.beginPath();ctx.arc(0,0,R+i*14,0,7);ctx.stroke()}
  for(let i=0;i<8;i++){const a=i/8*6.283+sk.t*4;ctx.save();ctx.translate(Math.cos(a)*R,Math.sin(a)*R);ctx.rotate(a+Math.PI);ctx.fillStyle=gold?'rgba(255,230,140,.9)':'rgba(185,228,255,'+(.3+t*.6)+')';ctx.beginPath();ctx.moveTo(0,-4);ctx.lineTo(60,0);ctx.lineTo(0,4);ctx.closePath();ctx.fill();ctx.restore()}},tg?(tg.fly?tg.z:gnd(tg.x,tg.y,P.z)):gnd(P.x,P.y,P.z));
 const cy=p.y-(50+P.z)*p.s,g=ctx.createRadialGradient(p.x,cy,4,p.x,cy,115*p.s);g.addColorStop(0,'rgba(120,190,255,'+.45*t+')');g.addColorStop(1,'rgba(120,190,255,0)');ctx.fillStyle=g;ctx.fillRect(p.x-125*p.s,cy-125*p.s,250*p.s,250*p.s)}
