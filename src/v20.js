/* ====================================================================
   v20 - the Horned Tyrant is now a full 3D demon lord (no more blobs),
   a new boss joins the rotation (the Hex Matriarch, a floating witch with
   curse circles, lance fans and skull storms), and a new weapon type:
   the Katana (fast, long reach, built-in critical hits).
   ==================================================================== */

/* ---------- small helpers ---------- */
function hull2(pts){pts=pts.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]);const cr=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);const lo=[],up=[];
 for(const p of pts){while(lo.length>=2&&cr(lo[lo.length-2],lo[lo.length-1],p)<=0)lo.pop();lo.push(p)}
 for(let i=pts.length-1;i>=0;i--){const p=pts[i];while(up.length>=2&&cr(up[up.length-2],up[up.length-1],p)<=0)up.pop();up.push(p)}
 up.pop();lo.pop();return lo.concat(up)}
function polyF(pts,fill,line){if(!pts.length)return;ctx.beginPath();ctx.moveTo(pts[0][0],pts[0][1]);for(let i=1;i<pts.length;i++)ctx.lineTo(pts[i][0],pts[i][1]);ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(line!==false){ctx.lineWidth=1.6;ctx.strokeStyle=OUT3;ctx.stroke()}}
const lerp3=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];

/* ---------- 3D HORNED TYRANT ---------- */
B3D.tyrant=function(e,w,C,V){
 const mv=Math.min(1,(e.spd3||0)/30),ph=(e.wk3||0)*6,br=Math.sin(time*2.2)*2,atk=e.st==='atk'?Math.min(1,e.at/.45):0,slam=e.st==='atk'&&(e.cur==='slam'||e.cur==='charge')?1:0;
 const S=1.2,K=V.k*S,P3=v=>b3S(V,[v[0]*S,v[1]*S,v[2]*S]),DD=v=>b3D(V,[v[0]*S,v[1]*S,v[2]*S]),it=[],add=(v,f)=>it.push({d:DD(v),f});
 const skin=w?'#fff':C.c1,dark=w?'#ddd':C.c2,mid=w?'#eee':C.c3,bone=C.bone,gl=C.gl,lean=atk*6;
 /* digitigrade legs with hooves */
 for(const sd of[-1,1]){const g=ph+(sd>0?0:Math.PI),sw=Math.sin(g)*14*mv,lf=Math.max(0,Math.cos(g))*9*mv;
  const hip=[0,sd*17,52+br*.3],knee=[15+sw*.5,sd*21,32+lf],hock=[-5+sw,sd*22,15+lf],hoof=[6+sw,sd*22,lf];
  add([4,sd*20,26],()=>{tube(P3(hip),P3(knee),10.5*K,7.5*K,mid,skin);tube(P3(knee),P3(hock),7*K,5*K,mid,skin);tube(P3(hock),P3(hoof),5*K,6*K,dark);
   const h=P3(hoof);ball(h[0],h[1],6*K,'#2a2228','#0a0608');const kk=P3([knee[0]+5,knee[1],knee[2]+2]);spike3(kk,P3([knee[0]+14,knee[1]*1.05,knee[2]+8]),4*K,bone)})}
 /* tail */
 const tl=[];for(let i=0;i<8;i++){const sw=Math.sin(time*2.4+i*.7)*i*3.2;tl.push([-18-i*10,sw,54-i*4+Math.sin(time*1.7+i)*2])}
 add([-40,0,40],()=>{for(let i=0;i<tl.length-1;i++)tube(P3(tl[i]),P3(tl[i+1]),(8-i)*K,(7.2-i)*K,mid,skin);const a=P3(tl[tl.length-1]),b=P3([tl[tl.length-1][0]-14,tl[tl.length-1][1],tl[tl.length-1][2]+4]);spike3(a,b,9*K,bone)});
 /* wings */
 const fl=Math.sin(time*3)*8+atk*18;
 for(const sd of[-1,1]){const root=[-12,sd*16,100+br],tip=[-34,sd*78,140+fl],m1=[-44,sd*66,96+fl*.5],m2=[-34,sd*44,76],m3=[-20,sd*26,80];
  add([-36,sd*40,100],()=>{const pts=[root,tip,m1,m2,m3].map(P3);ctx.save();ctx.globalAlpha*=.88;const g=ctx.createLinearGradient(pts[0][0],pts[0][1],pts[1][0],pts[1][1]);g.addColorStop(0,dark);g.addColorStop(1,w?'#fff':'hsl('+((e.hue+330)%360)+',45%,22%)');polyF(pts,g);ctx.restore();
   tube(pts[0],pts[1],2.6*K,1.4*K,bone);tube(pts[1],pts[2],1.6*K,1*K,bone);tube(pts[0],pts[3],1.6*K,1*K,bone);spike3(pts[1],P3([tip[0]-4,tip[1]*1.08,tip[2]+12]),3*K,bone)})}
 /* body */
 add([0,0,52],()=>{const c=P3([0,0,54]);ball(c[0],c[1],17*K,mid,dark)});
 add([4,0,68],()=>{const c=P3([4+lean*.5,0,70+br]);ball(c[0],c[1],20*K,skin,dark)});
 add([8,0,88],()=>{const c=P3([7+lean,0,88+br]);ball(c[0],c[1],26*K,skin,dark,w?'#fff':'hsl('+e.hue+',60%,70%)');
  /* armored chest plate and a burning rune */
  ctx.save();ctx.globalAlpha*=.9;const a=P3([26+lean,-14,98+br]),b=P3([30+lean,0,92+br]),d=P3([26+lean,14,98+br]),f=P3([22+lean,0,76+br]);polyF([a,b,d,f],w?'#fff':'#2a2430');ctx.restore();
  const r=P3([30+lean,0,90+br]);glow3(r[0],r[1],4*K,gl)});
 /* back spikes */
 for(let i=0;i<4;i++){const z=72+i*10;add([-20,0,z],()=>{spike3(P3([-16,0,z+br]),P3([-32-i*2,0,z+12+br]),7*K,bone)})}
 /* arms (2 or 4) with claws */
 const na=e.arms>=4?2:1;
 for(let a=0;a<na;a++)for(const sd of[-1,1]){const up=atk*(a?20:46),sh=[4+lean,sd*31,98-a*20+br],el=[18+lean+up*.2,sd*46,76-a*16+up*.6+br],hd=[34+lean+up*.3,sd*42,58-a*12+up*1.4+br-slam*18];
  add([12,sd*44,80-a*16],()=>{const s=P3(sh),l=P3(el),h=P3(hd);tube(s,l,9*K,7*K,mid,skin);tube(l,h,7*K,6*K,mid,skin);ball(h[0],h[1],7*K,skin,dark);
   for(let c=-1;c<=1;c++)spike3(h,P3([hd[0]+12,hd[1]+c*5,hd[2]-6+up*.2]),3*K,bone)});
  if(a===0)add([4,sd*33,104],()=>{const p=P3(sh);ball(p[0],p[1],13*K,w?'#fff':'#3a3040','#0d0a10');spike3(P3([sh[0],sh[1],sh[2]+6]),P3([sh[0]-6,sh[1]*1.35,sh[2]+24]),8*K,bone);spike3(P3([sh[0]+4,sh[1]*1.1,sh[2]+2]),P3([sh[0]+8,sh[1]*1.45,sh[2]+14]),6*K,bone)})}
 /* head: jaw, glowing eyes, horns */
 const hz=112+br,hx=20+lean*1.3;
 add([hx,0,hz],()=>{const h=P3([hx,0,hz]),j=P3([hx+6,0,hz-9]);ball(j[0],j[1],10*K,mid,dark);ball(h[0],h[1],15*K,skin,dark);
  for(const sd of[-1,1])spike3(P3([hx+10,sd*5,hz-12]),P3([hx+12,sd*6,hz-3]),2.6*K,'#f4efe4');
  const n=Math.max(2,e.eyes||2);for(let i=0;i<n;i++){const yy=(i-(n-1)/2)*5.2,zz=hz+3+(Math.abs(yy)<3&&n>2?4:0),q=P3([hx+13,yy,zz]);glow3(q[0],q[1],2.6*K,gl)}
  const nh=Math.min(5,Math.max(2,e.horns||2));
  for(let i=0;i<nh;i++){const sd=i%2?-1:1,row=Math.floor(i/2),big=row===0;const pts=[];for(let j=0;j<5;j++){const u=j/4;pts.push([hx-2-u*(big?22:12)-row*4,sd*(9+u*(big?24:14)+row*3),hz+8+u*(big?26:18)-u*u*(big?18:6)+row*4])}
   if(i===4){pts.length=0;for(let j=0;j<5;j++){const u=j/4;pts.push([hx+2-u*4,0,hz+12+u*22])}}
   for(let j=0;j<4;j++)tube(P3(pts[j]),P3(pts[j+1]),(big?5:3.6)*(1-j*.2)*K,(big?5:3.6)*(1-(j+1)*.2)*K,bone,'#fff');spike3(P3(pts[3]),P3(lerp3(pts[3],pts[4],1.5)),(big?3:2.2)*K,bone)}});
 drawItems(it)};

/* ---------- NEW BOSS: the HEX MATRIARCH ---------- */
BK.witch={t:'Hex Matriarch',s:1.15,r:26,hp:.9,sp:72,atk:['hexring','lances','skulls','curse','blink','summon'],sub:'Queen of Curses'};
{const _km=kindMove;kindMove=function(e,dt,d,ux,uy,sp){if(e.kind!=='witch')return _km(e,dt,d,ux,uy,sp);
 const v=e.sp*sp,R=240,a=(e.oa||(e.oa=rnd(0,6.28)))+e.age*.45,tx=P.x+Math.cos(a)*R,ty=P.y+Math.sin(a)*R*.7,dd=Math.hypot(tx-e.x,ty-e.y)||1,s=Math.min(v*2,dd*3);e.x+=(tx-e.x)/dd*s*dt;e.y+=(ty-e.y)/dd*s*dt}}
{const _ak=atkK;atkK=function(e,dt,d,ux,uy,p2){const a=e.cur;if(e.kind!=='witch'||!['hexring','lances','skulls','curse'].includes(a))return _ak(e,dt,d,ux,uy,p2);
 const t=e.at,aim=Math.atan2(P.y-e.y,P.x-e.x),end=()=>{e.st='chase';e.cd=rnd(.9,1.5)/(p2?1.3:1);e.ghost=0;e.jz=0},cl=(x,y)=>[clamp(x,A.x1+40,A.x2-40),clamp(y,A.y1+40,A.y2-40)];
 if(a==='hexring'){const n=p2?10:8;
  if(t>.15&&!e.fired){e.fired=1;e.cx=P.x;e.cy=P.y;for(let i=0;i<n;i++){const g=i/n*6.283,q=cl(e.cx+Math.cos(g)*150,e.cy+Math.sin(g)*150);HZ({k:'c',x:q[0],y:q[1],r:46,t:.95,m:.95,dmg:2,col:'#d07bff'})}sfx(620,.2,'sine',.06)}
  if(t>.8&&e.fired===1){e.fired=2;for(let i=0;i<n;i++){const g=i/n*6.283+.3,q=cl(e.cx+Math.cos(g)*78,e.cy+Math.sin(g)*78);HZ({k:'c',x:q[0],y:q[1],r:42,t:.85,m:.85,dmg:2,col:'#d07bff'})}HZ({k:'c',x:e.cx,y:e.cy,r:52,t:1,m:1,dmg:2,col:'#ff6ad5'});sfx(760,.2,'sine',.06)}
  if(t>2)end()}
 else if(a==='lances'){if(!e.fired){e.fired=1;const n=p2?7:5;for(let i=0;i<n;i++)HZ({k:'l',x:e.x,y:e.y,a:aim+(i-(n-1)/2)*.27,len:620,w:30,t:.85,t0:.85,dur:.16,dmg:2});sfx(300,.3,'sawtooth',.05)}
  if(p2&&t>1&&e.fired===1){e.fired=2;for(let i=0;i<6;i++)HZ({k:'l',x:e.x,y:e.y,a:aim+(i-2.5)*.27,len:620,w:30,t:.6,t0:.6,dur:.16,dmg:2})}if(t>(p2?1.9:1.4))end()}
 else if(a==='skulls'){const n=p2?4:3;if(t>.35+e.fired*.42&&e.fired<n){const k=e.fired++;for(let i=0;i<10;i++){const g=i/10*6.283+k*.31;ebul.push({x:e.x,y:e.y,vx:Math.cos(g)*165,vy:Math.sin(g)*165,r:10,life:4,col:'#c88cff'})}sfx(420,.12,'triangle',.05)}if(t>.4+n*.42+.4)end()}
 else if(a==='curse'){if(!e.fired){e.fired=1;HZ({k:'c',x:P.x,y:P.y,r:118,t:1.3,m:1.3,dmg:3,col:'#8a3cff'});for(let i=0;i<(p2?5:3);i++){const g=rnd(0,6.283),q=cl(P.x+Math.cos(g)*rnd(150,240),P.y+Math.sin(g)*rnd(150,240));HZ({k:'c',x:q[0],y:q[1],r:52,t:1,m:1,dmg:2,col:'#b06cff'})}sfx(140,.5,'sawtooth',.07)}if(t>1.7)end()}}}
B3D.witch=function(e,w,C,V){
 const hov=26+Math.sin(time*1.6)*6,cast=e.st==='atk'?Math.min(1,e.at/.35):0,S=1.15,K=V.k*S,P3=v=>b3S(V,[v[0]*S,v[1]*S,(v[2]+hov)*S]),DD=v=>b3D(V,[v[0]*S,v[1]*S,(v[2]+hov)*S]),it=[],add=(v,f)=>it.push({d:DD(v),f});
 const robe=w?'#fff':'hsl('+((e.hue+270)%360)+',38%,20%)',robeL=w?'#fff':'hsl('+((e.hue+270)%360)+',45%,38%)',trim=w?'#fff':'#d8b45a',skin=w?'#fff':'#e8e0ea',gl=w?'#fff':'#d07bff';
 /* floating shadow wisps under her */
 add([0,0,-30],()=>{for(let i=0;i<3;i++){const q=P3([Math.sin(time*2+i*2)*10,Math.cos(time*1.7+i)*10,-14-i*5]);ctx.save();ctx.globalAlpha*=.35-i*.08;ball(q[0],q[1],(16-i*3)*K,'#5a2a7a','#12061c');ctx.restore()}});
 /* robe: a lit cone with a ragged hem */
 add([0,0,20],()=>{const bot=[],top=[];for(let i=0;i<18;i++){const a=i/18*6.283,rr=31+Math.sin(i*2.7+time*3)*2.5;bot.push([Math.cos(a)*rr,Math.sin(a)*rr,Math.sin(time*2.5+i)*3]);top.push([Math.cos(a)*11,Math.sin(a)*11,58])}
  const pb=bot.map(P3),pt=top.map(P3),H=hull2(pb.concat(pt));const c0=P3([0,0,60]),c1=P3([0,0,0]);const g=ctx.createLinearGradient(c0[0]-20*K,c0[1],c1[0]+24*K,c1[1]);g.addColorStop(0,robeL);g.addColorStop(.55,robe);g.addColorStop(1,'#07030c');polyF(H,g);
  /* hem: jagged trim */
  ctx.strokeStyle=trim;ctx.lineWidth=1.6*K;ctx.beginPath();let first=true;for(let i=0;i<18;i++){const a=i/18*6.283,s=Math.sin(a+V.yaw);if(s<-.2)continue;const q=P3([Math.cos(a)*31,Math.sin(a)*31,(i%2?6:0)]);if(first){ctx.moveTo(q[0],q[1]);first=false}else ctx.lineTo(q[0],q[1])}ctx.stroke();
  /* glowing sigil stitched on the front */
  const f=P3([24,0,26]);ctx.save();ctx.globalAlpha*=.8;ctx.strokeStyle=gl;ctx.lineWidth=1.4*K;ctx.beginPath();for(let i=0;i<=5;i++){const a=i*2*6.283/5-1.57,q=P3([26,Math.cos(a)*8,26+Math.sin(a)*8]);if(i)ctx.lineTo(q[0],q[1]);else ctx.moveTo(q[0],q[1])}ctx.stroke();ctx.restore();glow3(f[0],f[1],2*K,gl)});
 /* veil of hair flowing back */
 add([-12,0,62],()=>{tube(P3([-4,0,86]),P3([-16,Math.sin(time*2)*4,56]),9*K,5*K,w?'#fff':'#16101e','#5a4a70');tube(P3([-16,Math.sin(time*2)*4,56]),P3([-22,Math.sin(time*2+1)*6,34]),5*K,2*K,w?'#fff':'#16101e')});
 /* torso and collar */
 add([0,0,64],()=>{const c=P3([0,0,66]);ball(c[0],c[1],12*K,robeL,robe);for(const sd of[-1,1]){spike3(P3([0,sd*9,74]),P3([-6,sd*18,92]),6*K,trim)}const n=P3([6,0,72]);glow3(n[0],n[1],2.4*K,gl)});
 /* head: pale mask, three eyes, a crown of horns */
 add([4,0,84],()=>{const h=P3([3,0,84]);ball(h[0],h[1],10*K,skin,'#7a6a86');
  for(const yy of[-3.4,3.4]){const q=P3([12,yy,85]);glow3(q[0],q[1],1.8*K,gl)}const q3=P3([11.5,0,90]);glow3(q3[0],q3[1],1.5*K,'#ff6ad5');
  ctx.strokeStyle='#4a2a5a';ctx.lineWidth=1*K;const m1=P3([12,-3,79]),m2=P3([13,0,78]),m3=P3([12,3,79]);ctx.beginPath();ctx.moveTo(m1[0],m1[1]);ctx.lineTo(m2[0],m2[1]);ctx.lineTo(m3[0],m3[1]);ctx.stroke();
  for(let i=0;i<5;i++){const a=(i-2)*.42,b=P3([0+Math.cos(a)*2,Math.sin(a)*8,92]),tp=P3([-2+Math.cos(a)*4,Math.sin(a)*14,104+(i===2?8:0)-Math.abs(i-2)*2]);spike3(b,tp,4*K,w?'#fff':'#2a1a34')}});
 /* arms: one holds the staff, one casts */
 const right=[8+cast*14,20,60+cast*34],staffB=[12,-22,-6],staffT=[16,-24,112];
 add([6,18,64],()=>{const s=P3([0,12,72]),el=P3([6,22,62+cast*12]),h=P3(right);tube(s,el,4*K,3.4*K,robe,robeL);tube(el,h,3.4*K,2.8*K,robe,robeL);ball(h[0],h[1],3.6*K,skin,'#7a6a86');if(cast>0)glow3(h[0],h[1],(4+cast*5)*K,gl)});
 add([12,-22,50],()=>{const s=P3([0,-12,72]),el=P3([8,-22,60]),h=P3([12,-22,58]);tube(s,el,4*K,3.4*K,robe,robeL);tube(el,h,3.4*K,2.8*K,robe,robeL);
  tube(P3(staffB),P3(staffT),2.4*K,2*K,w?'#fff':'#3a2418','#8a6a4a');ball(h[0],h[1],3.6*K,skin,'#7a6a86');
  const top=P3(staffT);ctx.save();ctx.strokeStyle=trim;ctx.lineWidth=1.6*K;ctx.beginPath();ctx.ellipse(top[0],top[1]-6*K,8*K,10*K,0,0,7);ctx.stroke();ctx.restore();glow3(top[0],top[1]-6*K,(5+Math.sin(time*5)*1.2)*K,gl)});
 /* orbiting hex candles */
 for(let i=0;i<3;i++){const a=time*1.3+i*2.094,v=[Math.cos(a)*44,Math.sin(a)*44,70+Math.sin(time*2+i)*8];add(v,()=>{const q=P3(v);glow3(q[0],q[1],3*K,i===1?'#ff6ad5':gl)})}
 drawItems(it)};

/* ---------- NEW WEAPON TYPE: KATANA ---------- */
WT.push({t:'Katana',dm:1.05,rc:1.15,sp:.85,ar:.95});
const KATN=['Moonfang','Silent Rain','Crimson Lotus','Night Heron','Ash Petal','Thousand Cuts','Pale Moon','Storm Crane'];
{const _gw=genWeapon;genWeapon=function(min){const w=_gw(min);if(w&&w.t==='Katana'){w.name=pick(KATN)+(w.r>=2?' Blade':'');w.cr=Math.max(w.cr||0,+(.12+w.r*.04).toFixed(2))}return w}}
{const _dwm=drawWeaponModel;drawWeaponModel=function(w,wt,X,S,side){
 if(wt!=='Sword'||X.noKat||!(typeof WP!=='undefined'&&WP&&WP.t==='Katana'))return _dwm(w,wt,X,S,side);
 const k=X.k,tint=X.tint,dtO=X.dtOn,o=S(w.o),t=S(w.tip),col=X.wcol||'#cfe6ff',glow=dtO?'#ff4d6d':col;
 const dx=t[0]-o[0],dy=t[1]-o[1],L=Math.hypot(dx,dy)||1,ux=dx/L,uy=dy/L,nx=-uy,ny=ux,f=Math.min(.42,(w.back*1.35)/(w.len+w.back)),at=q=>[o[0]+dx*q,o[1]+dy*q],a=at(f);
 const edge=w.edge?S([w.o[0]+w.edge[0]*10,w.o[1]+w.edge[1]*10,w.o[2]+w.edge[2]*10]):[o[0]+nx,o[1]+ny],es=Math.sign((edge[0]-o[0])*nx+(edge[1]-o[1])*ny)||1,sn=-es;
 /* handle with diamond wrap and a red tassel */
 rline(o,a,4.2*k+(tint?0:2),tint||OUTC);rline(o,a,4.2*k,tint||'#1c1418');
 if(!tint){for(let i=1;i<5;i++){const p=at(f*i/5);rline([p[0]+nx*1.8*k,p[1]+ny*1.8*k],[p[0]-nx*1.8*k+ux*2*k,p[1]-ny*1.8*k+uy*2*k],.9*k,'#d8d0c0')}
  const sw=Math.sin(time*4+o[0]*.03)*3*k;rline(o,[o[0]-ux*6*k+sw,o[1]-uy*6*k+7*k],1.6*k,'#c2283c')}
 /* curved single-edged blade with a temper line */
 const bl=L-f*L,mid=[a[0]+dx*(1-f)*.55,a[1]+dy*(1-f)*.55],bend=4.2*k*sn;
 const sp0=[a[0]+nx*sn*1.7*k,a[1]+ny*sn*1.7*k],ed0=[a[0]-nx*sn*1.7*k,a[1]-ny*sn*1.7*k],cS=[mid[0]+nx*(bend+1.3*k*sn),mid[1]+ny*(bend+1.3*k*sn)],cE=[mid[0]+nx*(bend-1.6*k*sn),mid[1]+ny*(bend-1.6*k*sn)];
 if(!tint){ctx.save();ctx.globalAlpha*=.28;ctx.strokeStyle=glow;ctx.lineWidth=7*k;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.quadraticCurveTo(mid[0]+nx*bend,mid[1]+ny*bend,t[0],t[1]);ctx.stroke();ctx.restore()}
 ctx.beginPath();ctx.moveTo(sp0[0],sp0[1]);ctx.quadraticCurveTo(cS[0],cS[1],t[0],t[1]);ctx.quadraticCurveTo(cE[0],cE[1],ed0[0],ed0[1]);ctx.closePath();
 if(!tint){ctx.lineWidth=1.5;ctx.strokeStyle=OUTC;ctx.stroke()}ctx.fillStyle=tint||(dtO?'#ffd0d6':'#e9eef6');ctx.fill();
 if(!tint){ctx.strokeStyle='#ffffff';ctx.lineWidth=.8*k;ctx.beginPath();ctx.moveTo(sp0[0],sp0[1]);ctx.quadraticCurveTo(cS[0],cS[1],t[0],t[1]);ctx.stroke();
  ctx.strokeStyle=glow;ctx.globalAlpha=.75;ctx.lineWidth=.9*k;ctx.beginPath();const n=8;for(let i=0;i<=n;i++){const u=i/n,b=[a[0]+(t[0]-a[0])*u,a[1]+(t[1]-a[1])*u],c=4*u*(1-u)*bend,wv=Math.sin(i*2.4)*.5*k-.6*k*sn;const p=[b[0]+nx*(c+wv),b[1]+ny*(c+wv)];if(i)ctx.lineTo(p[0],p[1]);else ctx.moveTo(p[0],p[1])}ctx.stroke();ctx.globalAlpha=1}
 /* round guard (tsuba) */
 ctx.fillStyle=tint||OUTC;ctx.beginPath();ctx.ellipse(a[0],a[1],4.6*k,2.6*k,Math.atan2(ny,nx),0,7);ctx.fill();ctx.fillStyle=tint||'#b48a3c';ctx.beginPath();ctx.ellipse(a[0],a[1],3.6*k,1.8*k,Math.atan2(ny,nx),0,7);ctx.fill()}}
