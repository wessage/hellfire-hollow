/* ====================================================================
   v11 3D BOSSES - the Hollow Wyrm, Web Weaver and Stone Colossus are now
   built from lit 3D parts that turn to face you and are drawn in depth
   order. The wyrm's body is a real chain of links that can never come
   apart: it re-forms behind the head after burrowing or lunging.
   ==================================================================== */
const B3D={};
const bsz=e=>(.85+(e.tier||0)*.12)*((BK[e.kind]||{}).s||1);
function b3V(e){const p=pj(e.x,e.y),y0=e.yw||0;return{x:p.x,y:p.y,ps:p.s,k:p.s*bsz(e),yaw:y0+angd(Math.PI/2,y0)*.3,z:e.jz||0,wy:e.y,bs:bsz(e)}}
function b3S(V,v){const c=Math.cos(V.yaw),s=Math.sin(V.yaw);return[V.x+(v[0]*c-v[1]*s)*V.k,V.y+(v[0]*s+v[1]*c)*V.k*VS-(v[2]+V.z)*V.k]}
/* world-y of a local point: used to sort parts front-to-back */
function b3D(V,v){const c=Math.cos(V.yaw),s=Math.sin(V.yaw);return V.wy+(v[0]*s+v[1]*c)*V.bs+v[2]*.002}
const OUT3='#10040a';
/* lit ball: light from the upper left */
function ball(x,y,r,c1,c2,spec){if(!(r>0))return;
 const g=ctx.createRadialGradient(x-r*.38,y-r*.42,r*.08,x,y,r);g.addColorStop(0,spec||c1);g.addColorStop(.42,c1);g.addColorStop(1,c2);
 ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,7);ctx.fill();ctx.lineWidth=1.6;ctx.strokeStyle=OUT3;ctx.stroke()}
/* tapered limb with an outline and a soft top highlight */
function tube(a,b,ra,rb,fill,hi){
 const seg=(c,ex)=>{const dx=b[0]-a[0],dy=b[1]-a[1],L=Math.hypot(dx,dy)||1,nx=-dy/L,ny=dx/L,A=ra+ex,B=rb+ex;ctx.fillStyle=c;ctx.beginPath();
  ctx.moveTo(a[0]+nx*A,a[1]+ny*A);ctx.lineTo(b[0]+nx*B,b[1]+ny*B);ctx.lineTo(b[0]-nx*B,b[1]-ny*B);ctx.lineTo(a[0]-nx*A,a[1]-ny*A);ctx.closePath();ctx.fill();
  ctx.beginPath();ctx.arc(a[0],a[1],A,0,7);ctx.fill();ctx.beginPath();ctx.arc(b[0],b[1],B,0,7);ctx.fill()};
 seg(OUT3,1.4);seg(fill,0);
 if(hi){ctx.save();ctx.globalAlpha*=.45;ctx.strokeStyle=hi;ctx.lineCap='round';ctx.lineWidth=Math.max(1,(ra+rb)*.22);ctx.beginPath();ctx.moveTo(a[0]-ra*.3,a[1]-ra*.45);ctx.lineTo(b[0]-rb*.3,b[1]-rb*.45);ctx.stroke();ctx.restore()}}
function spike3(a,b,w,c){const dx=b[0]-a[0],dy=b[1]-a[1],L=Math.hypot(dx,dy)||1,nx=-dy/L*w/2,ny=dx/L*w/2;ctx.fillStyle=c;ctx.beginPath();ctx.moveTo(a[0]+nx,a[1]+ny);ctx.lineTo(b[0],b[1]);ctx.lineTo(a[0]-nx,a[1]-ny);ctx.closePath();ctx.fill();ctx.lineWidth=1.3;ctx.strokeStyle=OUT3;ctx.stroke()}
function glow3(x,y,r,c){ctx.save();ctx.globalCompositeOperation='lighter';const g=ctx.createRadialGradient(x,y,0,x,y,r*2.6);g.addColorStop(0,c);g.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r*2.6,0,7);ctx.fill();ctx.restore();ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(x,y,Math.max(.8,r*.45),0,7);ctx.fill()}
/* faceted rock (for the golem) */
function rock3(x,y,r,c1,c2,seed){if(!(r>0))return;ctx.beginPath();for(let i=0;i<9;i++){const a=i/9*6.283+seed,k=.84+.18*Math.sin(seed*7+i*2.3),px=x+Math.cos(a)*r*k,py=y+Math.sin(a)*r*k*.92;if(i)ctx.lineTo(px,py);else ctx.moveTo(px,py)}ctx.closePath();
 const g=ctx.createLinearGradient(x-r*.7,y-r*.8,x+r*.6,y+r*.8);g.addColorStop(0,c1);g.addColorStop(1,c2);ctx.fillStyle=g;ctx.fill();ctx.lineWidth=2;ctx.strokeStyle=OUT3;ctx.stroke();
 ctx.save();ctx.globalAlpha*=.35;ctx.strokeStyle='#fff';ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(x-r*.55,y-r*.25);ctx.lineTo(x-r*.1,y-r*.62);ctx.lineTo(x+r*.35,y-r*.5);ctx.stroke();ctx.restore()}
function drawItems(it){it.sort((a,b)=>a.d-b.d);for(const o of it)o.f()}

/* ---------- facing + the wyrm's chain body (runs with the boss AI) ---------- */
{const _ai3=bossAI;bossAI=function(e,dt,d,ux,uy){_ai3(e,dt,d,ux,uy);if(!B3D[e.kind])return;
 const T=tgt(e);let want=Math.atan2(T.y-e.y,T.x-e.x);
 if(e.st==='atk'&&typeof e.ang==='number'&&(e.cur==='bite'||e.cur==='pounce'))want=e.ang;
 if(typeof e.yw!=='number'||!isFinite(e.yw))e.yw=want;e.yw+=angd(want,e.yw)*Math.min(1,dt*5);
 const vx=e.x-(e.lx3===undefined?e.x:e.lx3),vy=e.y-(e.ly3===undefined?e.y:e.ly3);e.lx3=e.x;e.ly3=e.y;e.spd3=(e.spd3||0)*.8+(dt>0?Math.hypot(vx,vy)/dt:0)*.2;
 e.wk3=(e.wk3||0)+dt*Math.min(1,e.spd3/60);
 if(e.kind==='wyrm')wyrmBody(e,dt)}}
function wyrmBody(e,dt){wyrmChain(e,dt);if(e.hide)return;const N=e.seg.length,bs=bsz(e);
 /* the body is solid: heroes on the ground are pushed out of it */
 for(const q of RP){const p=q.P;if(!p||p.dead||p.z>34)continue;
  for(let i=1;i<N;i++){const s=e.seg[i],r=(19-i*.9)*bs*.8+p.r,dx=p.x-s.x,dy=p.y-s.y,dd=Math.hypot(dx,dy);if(dd<r&&dd>.01){p.x=s.x+dx/dd*r;p.y=s.y+dy/dd*r}}}}
function wyrmChain(e,dt){
 const N=13,bs=bsz(e),L=17*bs;
 /* the head may be drawn before its first AI update: give it a facing so the body can be laid out */
 if(typeof e.yw!=='number'||!isFinite(e.yw)){const T=tgt(e);e.yw=Math.atan2(T.y-e.y,T.x-e.x);if(!isFinite(e.yw))e.yw=Math.PI}
 const lay=()=>{const a=e.yw+Math.PI;e.seg=[];let x=e.x,y=e.y,ang=a;for(let i=0;i<N;i++){ang+=Math.sin(i*.9)*.35;x+=Math.cos(ang)*L;y+=Math.sin(ang)*L;
   if(x<A.x1+20||x>A.x2-20){ang=Math.PI-ang;x=clamp(x,A.x1+20,A.x2-20)}if(y<A.y1+20||y>A.y2-20){ang=-ang;y=clamp(y,A.y1+20,A.y2-20)}e.seg.push({x,y})}};
 if(!e.seg||e.seg.length!==N||e.seg.some(p=>!isFinite(p.x)||!isFinite(p.y)))lay();
 if(e.hide){lay();e.hid3=1;return}
 if(e.hid3){e.hid3=0;e.emT=0}
 if(dt)e.emT=Math.min(1,(e.emT===undefined?1:e.emT)+dt*1.8);
 /* far jump (lunge, teleport): rebuild instead of stretching across the room */
 if(Math.hypot(e.seg[0].x-e.x,e.seg[0].y-e.y)>L*3)lay();
 let px=e.x,py=e.y;
 for(const s of e.seg){let dx=s.x-px,dy=s.y-py,dd=Math.hypot(dx,dy);if(dd<.001){dx=-Math.cos(e.yw);dy=-Math.sin(e.yw);dd=1}
  if(dd>L){s.x=px+dx/dd*L;s.y=py+dy/dd*L}else if(dd<L*.55){s.x=px+dx/dd*L*.55;s.y=py+dy/dd*L*.55}
  s.x=clamp(s.x,A.x1+12,A.x2-12);s.y=clamp(s.y,A.y1+12,A.y2-12);px=s.x;py=s.y}
}

/* ---------- Hollow Wyrm ---------- */
B3D.wyrm=function(e,w,C,V){
 if(!e.dead&&e.st!=='rest')try{wyrmChain(e,0)}catch(_){}
 if(e.hide){ctx.save();ctx.translate(V.x,V.y);ctx.scale(V.k,V.k);for(let i=0;i<7;i++){const a=i/7*6.283+time*3;blob(Math.cos(a)*26,-6+Math.sin(a)*6,14,7,'#6a5848','#2a2018')}ctx.restore();return}
 const seg=e.seg||[],N=seg.length,bs=V.bs,em=e.emT===undefined?1:e.emT,sink=(1-eo3(em))*60+(e.ghost>0&&!e.hide?Math.min(1,e.ghost/2)*40:0);
 const bite=e.st==='atk'&&(e.cur==='bite'||e.cur==='spit'),o=bite?Math.min(1,e.at/.5):.12,hz=(e.st==='atk'&&e.cur==='bite'&&e.at>.55?24:46)+Math.sin(time*3)*4-sink;
 const rad=i=>19-i*.9,zOf=i=>{const r=rad(i);return(i<4?lerp(hz,r*.85,(i+1)/4.6):r*.8+Math.max(0,Math.sin(time*3.2-i*.75))*11)-sink*(.6+i*.03)};
 const it=[];
 /* shadows */
 for(let i=N-1;i>=0;i--){const s=seg[i];wd(s.x,s.y,()=>{ctx.fillStyle='rgba(0,0,0,.3)';ctx.beginPath();ctx.ellipse(0,0,rad(i)*bs*1.1,rad(i)*bs*.8,0,0,7);ctx.fill()})}
 const SP=i=>{const s=i<0?e:seg[i],p=pj(s.x,s.y),z=i<0?hz:zOf(i);return[p.x,p.y-z*p.s,p.s*bs]};
 for(let i=0;i<N;i++){const s=seg[i],z=zOf(i),r=rad(i);if(z<-r)continue;
  const a=SP(i-1),b=SP(i),pr=i===0?18:rad(i-1);
  it.push({d:(s.y+(i?seg[i-1].y:e.y))/2-.01,f:()=>tube(a,b,Math.min(pr,r)*.82*a[2],r*.82*b[2],i%2?C.c3:C.c1,null)});
  it.push({d:s.y,f:()=>{ball(b[0],b[1],r*b[2],i%2?C.c3:C.c1,C.c2,w?'#fff':'rgba(255,255,255,.5)');
   ctx.save();ctx.globalAlpha*=.35;ctx.strokeStyle=C.c2;ctx.lineWidth=Math.max(1,r*b[2]*.18);ctx.beginPath();ctx.ellipse(b[0],b[1]+r*b[2]*.15,r*b[2]*.9,r*b[2]*.45,0,.2,Math.PI-.2);ctx.stroke();ctx.restore();
   if(i%2===0&&i<N-2)spike3([b[0],b[1]-r*b[2]*.7],[b[0]-Math.cos(e.yw)*4*b[2],b[1]-r*b[2]*1.7],r*b[2]*.55,C.bone)}})}
 /* head (sorted part by part) */
 const H=Object.assign({},V,{z:0}),P3=v=>b3S(H,v),D3=v=>b3D(H,v);
 const parts=[];
 parts.push({v:[-2,0,hz+4],f:()=>{const c=P3([-2,0,hz+4]);ball(c[0],c[1],19*V.k,C.c1,C.c2,w?'#fff':'rgba(255,255,255,.55)')}});
 parts.push({v:[22,0,hz+2],f:()=>{tube(P3([6,0,hz+3]),P3([40,0,hz-1]),13*V.k,6.5*V.k,C.c1,'#fff')}});
 parts.push({v:[20,0,hz-9],f:()=>{const ja=P3([4,0,hz-6]),jb=P3([34,0,hz-8-o*16]);if(o>.3){ctx.save();ctx.globalAlpha*=.8;ctx.fillStyle=e.cur==='spit'?'#b8ff7a':'#3a0410';ctx.beginPath();ctx.moveTo(ja[0],ja[1]);ctx.lineTo(P3([38,0,hz-2])[0],P3([38,0,hz-2])[1]);ctx.lineTo(jb[0],jb[1]);ctx.closePath();ctx.fill();ctx.restore()}
  tube(ja,jb,9*V.k,4.5*V.k,C.c2,null);for(let j=0;j<4;j++){const t0=P3([12+j*7,0,hz-3]),t1=P3([12+j*7,0,hz-9]);spike3(t0,t1,3.5*V.k,C.bone)}}});
 for(const sd of[-1,1]){
  parts.push({v:[15,sd*10,hz+9],f:()=>{const c=P3([15,sd*10,hz+9]);glow3(c[0],c[1],3.6*V.k,C.gl)}});
  parts.push({v:[-10,sd*12,hz+26],f:()=>{tube(P3([-6,sd*9,hz+16]),P3([-26,sd*17,hz+42]),4.6*V.k,1.2*V.k,C.bone,'#fff')}});
  parts.push({v:[-6,sd*15,hz-2],f:()=>{spike3(P3([-4,sd*14,hz+2]),P3([-18,sd*26,hz-2]),7*V.k,C.c3)}})}
 it.push({d:e.y+.01,f:()=>{parts.sort((a,b)=>D3(a.v)-D3(b.v));for(const p of parts)p.f()}});
 if(sink>2){wd(e.x,e.y,()=>{for(let i=0;i<6;i++){const a=i/6*6.283+time*2;blob(Math.cos(a)*24,Math.sin(a)*8,10,5,'#6a5848','#2a2018')}})}
 drawItems(it)};

/* ---------- Web Weaver ---------- */
B3D.spider=function(e,w,C,V){
 const mv=Math.min(1,(e.spd3||0)/50),bob=Math.sin(time*10)*1.5*mv,hz=30+bob,P3=v=>b3S(V,v),it=[];
 const ph=(e.wk3||0)*11;
 for(const sd of[-1,1])for(let j=0;j<4;j++){
  const hip=[8-j*6,sd*9,hz],fa=[34,14,-8,-28][j],fb=sd*(48+[0,8,8,0][j]),g=ph+j*Math.PI*.5+(sd>0?Math.PI:0),st=Math.sin(g)*12*mv,lift=Math.max(0,Math.cos(g))*10*mv;
  const foot=[fa+st,fb*1.15,lift],knee=[hip[0]+(foot[0]-hip[0])*.45,hip[1]+(foot[1]-hip[1])*.55,hz+20+lift*.3];
  it.push({d:b3D(V,knee),f:()=>{const H=P3(hip),K=P3(knee),F=P3(foot);tube(H,K,4.6*V.k,3.6*V.k,C.c2,C.c3);tube(K,F,3.6*V.k,1.4*V.k,C.c2,C.c3);ctx.fillStyle=C.bone;ctx.beginPath();ctx.arc(K[0],K[1],2.2*V.k,0,7);ctx.fill()}})}
 it.push({d:b3D(V,[-30,0,0]),f:()=>{const c=P3([-30,0,hz+10]);ball(c[0],c[1],28*V.k,C.c1,C.c2,w?'#fff':'rgba(255,255,255,.45)');
  const m=[P3([-18,0,hz+34]),P3([-30,7,hz+38]),P3([-44,0,hz+34]),P3([-30,-7,hz+38])];ctx.fillStyle=w?'#ddd':'rgba(255,50,60,.85)';ctx.beginPath();m.forEach((q,i)=>i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1]));ctx.closePath();ctx.fill()}});
 it.push({d:b3D(V,[4,0,0]),f:()=>{const c=P3([4,0,hz+3]);ball(c[0],c[1],17*V.k,C.c3,C.c2,w?'#fff':'rgba(255,255,255,.4)')}});
 it.push({d:b3D(V,[22,0,0]),f:()=>{const c=P3([22,0,hz+5]);ball(c[0],c[1],11*V.k,C.c1,C.c2);
  for(let i=0;i<6;i++){const q=P3([30,(i%3-1)*4.5,hz+8+Math.floor(i/3)*5]);glow3(q[0],q[1],1.9*V.k,C.gl)}
  const op=e.st==='atk'&&e.cur==='fangs'?Math.sin(time*20)*3:0;for(const sd of[-1,1])tube(P3([28,sd*4,hz]),P3([35,sd*(3+op*.3),hz-12]),2.4*V.k,.8*V.k,C.bone,null)}});
 drawItems(it)};

/* ---------- Stone Colossus ---------- */
B3D.golem=function(e,w,C,V){
 const g1=w?'#fff':'#93806f',g2=w?'#ddd':'#2a201b',mv=Math.min(1,(e.spd3||0)/25),st=Math.sin((e.wk3||0)*5)*12*mv,up=e.st==='atk'&&(e.cur==='quake'||e.cur==='fist'||e.cur==='slam')?Math.min(1,e.at/.6):0,br=Math.sin(time*2.4)*2;
 const S=1.3,P3=v=>b3S(V,[v[0]*S,v[1]*S,v[2]*S]),DD=v=>b3D(V,[v[0]*S,v[1]*S,v[2]*S]),it=[],R=(v,r,sd)=>it.push({d:DD(v),f:()=>{const c=P3(v);rock3(c[0],c[1],r*S*V.k,g1,g2,sd)}});
 for(const sd of[-1,1]){R([sd*st,sd*22,40],19,1+sd);R([sd*st+6,sd*24,13],18,3+sd)}
 R([4,0,70+br],30,4);R([-14,0,104+br],36,5);R([6,0,98+br],40,6);
 it.push({d:DD([44,0,96]),f:()=>{const c=P3([42,0,98+br]);glow3(c[0],c[1],9*S*V.k,C.gl);ctx.save();ctx.strokeStyle=C.gl;ctx.globalAlpha*=.75;ctx.lineWidth=2;const L=[[36,-18,116],[42,-6,104],[38,-16,84],null,[38,16,114],[42,6,102],[38,18,88]];ctx.beginPath();let pen=false;for(const v of L){if(!v){pen=false;continue}const q=P3([v[0],v[1],v[2]+br]);if(pen)ctx.lineTo(q[0],q[1]);else ctx.moveTo(q[0],q[1]);pen=true}ctx.stroke();ctx.restore()}});
 for(const sd of[-1,1]){R([0,sd*54,128+br],22,7+sd);R([10+up*14,sd*64,92+up*40+br],16,9+sd);R([22+up*26,sd*66,56+up*94+br],21,11+sd)}
 R([18,0,146+br],19,13);
 it.push({d:DD([36,0,148]),f:()=>{for(const sd of[-1,1]){const c=P3([33,sd*7,148+br]);glow3(c[0],c[1],3*S*V.k,C.gl)}}});
 drawItems(it)};

/* ---------- draw: bosses with a 3D model skip the flat sprite ---------- */
{const _de3=drawEnemy;drawEnemy=function(e){
 if(e.t!=='boss'||!B3D[e.kind]||e.st==='spawn')return _de3(e);
 const w=e.hit>0,C=bc(e,w);
 if(e.kind!=='wyrm'||!e.hide)wd(e.x,e.y,()=>{ctx.fillStyle='rgba(0,0,0,.5)';ctx.beginPath();ctx.arc(0,0,e.r*1.35,0,7);ctx.fill()});
 wd(e.x,e.y,()=>{if(e.st==='atk')bossTele(e)});
 ctx.save();if(e.ghost>0&&e.kind!=='wyrm')ctx.globalAlpha*=.45;
 try{B3D[e.kind](e,w,C,b3V(e))}finally{ctx.restore()}}}
