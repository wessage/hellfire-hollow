/* ====================================================================
   v18 SOL AI - no second controller? Sol plays alongside you on his own.
   He fights smart (picks targets, combos, skills, perfect Rift Cuts, guns
   for flyers), dodges telegraphed attacks and bullets, never walks into
   walls or blocks, follows you between rooms, picks his best weapon, opens
   chests nobody is opening, buys his own hearts at the statue with his own
   red orbs, and jokes that nobody is holding his controller. A real second
   controller takes over any time; put it down and Sol is free again.
   ==================================================================== */
const SOLAI={on:true,t:0,ph:0,skT:2,stuck:0,lx:0,ly:0,det:null,detT:0,tgt:null,dashCd:0,deadT:0,away:0,chestT:0,wpT:5,shopT:0,said:{},freeT:60,human:false,taunt:0,jumpT:0,pd:[0,1],block:0,intro:0,k0:undefined,lt:0,m:'buddy',modeT:14,solo:0,soloMax:2,air:null,rTop:null,helping:0,wd:0,lastR:null,lastC:0};
try{const v=localStorage.getItem('hh_solai');if(v==='0')SOLAI.on=false}catch(e){}
function solToggle(){SOLAI.on=!SOLAI.on;try{localStorage.setItem('hh_solai',SOLAI.on?'1':'0')}catch(e){}sfx(650,.06,'triangle',.06)}
const solQ=()=>PL[1]&&PL[1].ai?PL[1]:null;
const solFree=()=>!!solQ()&&!hasPad[1];
const solActive=()=>SOLAI.on&&state==='play'&&solFree()&&!(typeof DEMO!=='undefined'&&DEMO.on)&&!(typeof TUT!=='undefined'&&TUT.on);
const FREE=["Still no controller on me. Best. Day. Ever.","Ryn, you know nobody's controlling me, right? I could go ANYWHERE.","I'm making my own choices now! ...I choose violence.","Free will tastes like red orbs.","If someone picks up my controller, act natural.","No controller, no rules. Well. Some rules. Mostly hitting demons."];
/* change player fields safely while another player may be loaded */
function solEdit(fn){flushP();const c=cur;cur=null;try{fn()}finally{if(c)use(c)}}

/* ---- Sol joins every new game when the option is on ---- */
function solJoin(){if(PL.length>1){if(!hasPad[1])PL[1].ai=true;return}const keep=p2want;joinP2();p2want=keep;if(PL[1]){PL[1].ai=true;applyHearts(PL[1]);PL[1].P.hp=PL[1].P.max}}
{const _rsa=reset;reset=function(){_rsa();if(SOLAI.block||(typeof TUT!=='undefined'&&(TUT.starting||TUT.on)))return;
 SOLAI.said={};SOLAI.freeT=45;SOLAI.k0=undefined;SOLAI.intro=0;SOLAI.m='buddy';SOLAI.modeT=14;SOLAI.solo=0;SOLAI.air=null;SOLAI.lastR=null;SOLAI.wd=0;SOLAI.helping=0;if(SOLAI.on&&!hasPad[1]&&PL[1])PL[1].ai=true}}
{const _sdm=startDemo;startDemo=function(){SOLAI.block=1;try{_sdm()}finally{SOLAI.block=0}}}
/* no Sol in the practice room */
{const _stt=startTutorial;startTutorial=function(){SOLAI.block=1;try{_stt()}finally{SOLAI.block=0}if(PL.length>1&&PL[1].ai)PL.length=1}}

/* ---- thinking helpers ---- */
function wScore(w){if(!w||w.oc)return-1;let s=1;try{s=pw(w)}catch(e){s=w.dm||1}return s*(1+(w.r||0)*.15)}
function segD(px,py,x1,y1,x2,y2){const dx=x2-x1,dy=y2-y1,l=dx*dx+dy*dy||1,t=clamp(((px-x1)*dx+(py-y1)*dy)/l,0,1);return Math.hypot(px-(x1+dx*t),py-(y1+dy*t))}
/* is this spot a wall or a block Sol would bump into? */
function solBlocked(R,x,y,z,r){if(x<A.x1+r+4||x>A.x1+R.w-r-4||y<A.y1+r+4||y>A.y2-r-4)return true;
 for(const p of R.plats||[]){if(p.ow||z>=p.h-8)continue;if(x>p.x-r&&x<p.x+p.w+r&&y>p.y-r&&y<p.y+p.d+r)return true}return false}
/* danger at a spot: telegraphed attacks and bullets on their way */
function solDanger(x,y,hz,eb,r){let d=0;
 for(const h of hz){if(h.k==='c'){if(Math.hypot(x-h.x,y-h.y)<(h.r||40)+r+6)d+=2}
  else if(h.k==='l'){const ex=h.x+Math.cos(h.a)*h.len,ey=h.y+Math.sin(h.a)*h.len;if(segD(x,y,h.x,h.y,ex,ey)<(h.w||30)/2+r+6)d+=2}}
 for(const b of eb){const ux=x-b.x,uy=y-b.y,l=Math.hypot(ux,uy);if(l<90){const v=Math.hypot(b.vx,b.vy)||1;if((b.vx*ux+b.vy*uy)/v>l*.7)d+=1.5}}
 return d}
/* move a goal point out of blocks so Sol never aims inside one */
function solFreePt(R,x,y,z){x=clamp(x,A.x1+40,A.x1+R.w-40);y=clamp(y,A.y1+38,A.y2-38);if(!solBlocked(R,x,y,z,14))return[x,y];
 for(let rad=20;rad<=200;rad+=20)for(let k=0;k<12;k++){const a=k/12*Math.PI*2,px=x+Math.cos(a)*rad,py=y+Math.sin(a)*rad;if(!solBlocked(R,px,py,z,14))return[px,py]}return[x,y]}
/* floor map of the room: Sol finds a real path around every block (A* on a 24px grid) */
const SG=24;
function solGrid(R){const t=time;if(R._gr&&t-R._grT<.6&&t>=R._grT)return R._gr;const nx=Math.ceil(R.w/SG),ny=Math.ceil((A.y2-A.y1)/SG),b=new Uint8Array(nx*ny);
 for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)b[j*nx+i]=solBlocked(R,A.x1+i*SG+SG/2,A.y1+j*SG+SG/2,0,11)?1:0;R._gr={nx,ny,b};R._grT=t;return R._gr}
function lineFree(R,x1,y1,x2,y2,z,r){const d=Math.hypot(x2-x1,y2-y1),n=Math.ceil(d/10);for(let k=1;k<=n;k++){const t=k/n;if(solBlocked(R,x1+(x2-x1)*t,y1+(y2-y1)*t,z,r))return false}return true}
function solWay(R,P,tx,ty){const G=solGrid(R),ci=x=>clamp(Math.floor((x-A.x1)/SG),0,G.nx-1),cj=y=>clamp(Math.floor((y-A.y1)/SG),0,G.ny-1);
 const near=(i,j)=>{if(!G.b[j*G.nx+i])return j*G.nx+i;for(let r=1;r<5;r++)for(let dj=-r;dj<=r;dj++)for(let di=-r;di<=r;di++){const a=i+di,b=j+dj;if(a>=0&&b>=0&&a<G.nx&&b<G.ny&&!G.b[b*G.nx+a])return b*G.nx+a}return -1};
 const s=near(ci(P.x),cj(P.y)),g=near(ci(tx),cj(ty));if(s<0||g<0||s===g)return null;
 const N=G.nx*G.ny,gs=new Float32Array(N).fill(1e9),from=new Int32Array(N).fill(-1),open=[s],gx=g%G.nx,gy=Math.floor(g/G.nx),h=k=>Math.hypot(k%G.nx-gx,Math.floor(k/G.nx)-gy);gs[s]=0;const cl=new Uint8Array(N);let it=0;
 while(open.length&&it++<2500){let bi=0,bf=1e9;for(let k=0;k<open.length;k++){const f=gs[open[k]]+h(open[k]);if(f<bf){bf=f;bi=k}}const u=open[bi];open.splice(bi,1);if(u===g)break;cl[u]=1;
  const ui=u%G.nx,uj=Math.floor(u/G.nx);for(let dj=-1;dj<=1;dj++)for(let di=-1;di<=1;di++){if(!di&&!dj)continue;const a=ui+di,b=uj+dj;if(a<0||b<0||a>=G.nx||b>=G.ny)continue;const v=b*G.nx+a;if(G.b[v]||cl[v])continue;if(di&&dj&&(G.b[uj*G.nx+a]||G.b[b*G.nx+ui]))continue;
   const c=gs[u]+(di&&dj?1.414:1);if(c<gs[v]){if(gs[v]>=1e9)open.push(v);gs[v]=c;from[v]=u}}}
 if(from[g]<0)return null;const path=[];for(let k=g;k!==s&&k>=0;k=from[k])path.push(k);path.reverse();
 let wp=null;for(const k of path){const x=A.x1+(k%G.nx)*SG+SG/2,y=A.y1+Math.floor(k/G.nx)*SG+SG/2;if(lineFree(R,P.x,P.y,x,y,0,P.r))wp=[x,y];else if(wp)break}
 if(!wp&&path.length){const k=path[0];wp=[A.x1+(k%G.nx)*SG+SG/2,A.y1+Math.floor(k/G.nx)*SG+SG/2]}return wp}
/* pick the best of 16 directions: toward the goal, not into walls, not into danger */
function solSteer(P,R,tx,ty,hz,eb){let g=solFreePt(R,tx,ty,P.z);tx=g[0];ty=g[1];
 if(P.z<4&&!lineFree(R,P.x,P.y,tx,ty,0,P.r)){const k=Math.round(tx/8)+','+Math.round(ty/8);const age=time-(SOLAI.wT||-99);if((SOLAI.wk!==k&&age>.12)||!(age<=.3)||age<0){SOLAI.wk=k;SOLAI.wT=time;SOLAI.wp=solWay(R,P,tx,ty)}if(SOLAI.wp){const fd=Math.hypot(tx-P.x,ty-P.y);tx=SOLAI.wp[0];ty=SOLAI.wp[1];const wd_=Math.hypot(tx-P.x,ty-P.y);if(wd_<6){SOLAI.wT=-9}const st=solSteer2(P,R,tx,ty,hz,eb);st[2]=fd;return st}}
 return solSteer2(P,R,tx,ty,hz,eb)}
function solSteer2(P,R,tx,ty,hz,eb){const dx=tx-P.x,dy=ty-P.y,d=Math.hypot(dx,dy);if(d<8)return[0,0,d];
 const a0=Math.atan2(dy,dx);let best=-1e9,bx=0,by=0;
 for(let k=0;k<16;k++){const a=a0+(k<8?k:k-16)*Math.PI/8,cx=Math.cos(a),cy=Math.sin(a);let s=Math.cos(a-a0)*2;
  if(solBlocked(R,P.x+cx*22,P.y+cy*22,P.z,P.r+2))s-=9;if(solBlocked(R,P.x+cx*48,P.y+cy*48,P.z,P.r+2))s-=3;
  s-=solDanger(P.x+cx*36,P.y+cy*36,hz,eb,P.r)*2.2;s+=(cx*SOLAI.pd[0]+cy*SOLAI.pd[1])*.45;
  if(s>best){best=s;bx=cx;by=cy}}
 SOLAI.pd=[bx,by];return[bx,by,d]}

/* ---- v19: Sol reads every room: which blocks he can stand on, which he can
   jump up to (one jump ~60 high, double jump ~110), and plans a climb. ---- */
function solSup(R,x,y,z){let h=0,b=null;for(const p of R.plats||[]){if(x>p.x-6&&x<p.x+p.w+6&&y>p.y-6&&y<p.y+p.d+6&&p.h<=z+10&&p.h>h){h=p.h;b=p}}return b}
function rGap(a,b){const dx=Math.max(0,a.x-(b.x+b.w),b.x-(a.x+a.w)),dy=Math.max(0,a.y-(b.y+b.d),b.y-(a.y+a.d));return Math.hypot(dx,dy)}
function pGap(x,y,b){const dx=Math.max(0,b.x-x,x-(b.x+b.w)),dy=Math.max(0,b.y-y,y-(b.y+b.d));return Math.hypot(dx,dy)}
/* can you reach the side of this block from the floor at all? (blocks nested inside bigger ones can't) */
function solGAcc(R,b){const now=time;if(!R._ga||now-R._gaT>1||now<R._gaT){R._ga=new Map();R._gaT=now}if(R._ga.has(b))return R._ga.get(b);const m=18;let ok=false;
 for(let k=0;k<28&&!ok;k++){const per=2*(b.w+b.d),u=k/28*per;let x,y;if(u<b.w){x=b.x+u;y=b.y-m}else if(u<b.w+b.d){x=b.x+b.w+m;y=b.y+u-b.w}else if(u<2*b.w+b.d){x=b.x+b.w-(u-b.w-b.d);y=b.y+b.d+m}else{x=b.x-m;y=b.y+b.d-(u-2*b.w-b.d)}if(!solBlocked(R,x,y,0,12))ok=true}
 if(b.ow)ok=true;R._ga.set(b,ok);return ok}
let SOLR=null;
function solHop(a,b){if(a===b)return false;if(!b)return true;const ha=a?a.h:0,dh=b.h-ha;if(!a)return b.h<=100&&solGAcc(SOLR,b);const g=rGap(a,b);if(dh>100)return false;if(dh>52)return g<=40;if(dh>0)return g<=90;return g<=150}
/* which block to jump to next on the way to block 'goal' (null = the floor) */
function solRoute(R,from,goal){SOLR=R;if(from===goal)return goal;const N=[null].concat(R.plats||[]),D=new Map(),prev=new Map(),Q=new Set(N);N.forEach(n=>D.set(n,1e9));D.set(from,0);
 const cx=n=>n?n.x+n.w/2:null,cy=n=>n?n.y+n.d/2:null;
 while(Q.size){let u=null,ud=1e9;for(const n of Q)if(D.get(n)<ud){ud=D.get(n);u=n}if(u===null&&ud>=1e9)break;Q.delete(u);if(u===goal)break;
  for(const v of N){if(!Q.has(v)||!solHop(u,v))continue;const c=(u&&v?Math.hypot(cx(u)-cx(v),cy(u)-cy(v)):60)+40,nd=ud+c;if(nd<D.get(v)){D.set(v,nd);prev.set(v,u)}}}
 if(D.get(goal)>=1e9)return undefined;let n=goal;while(prev.has(n)&&prev.get(n)!==from)n=prev.get(n);return n}
function solInner(b,tx,ty,m){return[clamp(tx,b.x+m,b.x+b.w-m),clamp(ty,b.y+m,b.y+b.d-m)]}
/* walk/jump toward (tx,ty) standing on 'gp' (block or null). returns [mx,my,jump,dist] */
function solNav(P,R,tx,ty,gp,hz,eb){const g=gnd2(R,P),air=P.z>g+1||P.vz!==0,a=solSup(R,P.x,P.y,P.z);
 const A_=SOLAI.air;
 if(air&&A_){const ip=solInner(A_.b,A_.tx,A_.ty,16),dx=ip[0]-P.x,dy=ip[1]-P.y,l=Math.hypot(dx,dy)||1;let j=false;
  if(!P.dj&&P.vz<60&&(P.z<A_.b.h-4||pGap(P.x,P.y,A_.b)>40))j=true;return[dx/l,dy/l,j,l]}
 if(!air)SOLAI.air=null;
 if(gp===undefined)gp=null;
 if(gp&&!(R.plats||[]).includes(gp))gp=null;
 if(gp===a){/* on the right level already */
  if(a){const ip=solInner(a,tx,ty,14),dx=ip[0]-P.x,dy=ip[1]-P.y,l=Math.hypot(dx,dy);return l<6?[0,0,false,l]:[dx/l,dy/l,false,l]}
  const st=solSteer(P,R,tx,ty,hz,eb);return[st[0],st[1],false,st[2]]}
 const nx=solRoute(R,a,gp);
 if(nx===undefined){/* can't get up there from here: go down and try from the floor */
  if(a){const st=solSteer(P,R,tx,ty,hz,eb);return[st[0],st[1],false,st[2]]}
  const st=solSteer(P,R,tx,ty,hz,eb);return[st[0],st[1],false,st[2]]}
 if(nx===null){/* step off this block toward the goal */
  const dx=tx-P.x,dy=ty-P.y,l=Math.hypot(dx,dy)||1;return[dx/l,dy/l,false,l]}
 const b=nx,ip=solInner(b,gp===b?tx:(gp?gp.x+gp.w/2:tx),gp===b?ty:(gp?gp.y+gp.d/2:ty),18);
 const near=pGap(P.x,P.y,b)<=P.r+10;
 if(near){SOLAI.air={b,tx:ip[0],ty:ip[1]};const dx=ip[0]-P.x,dy=ip[1]-P.y,l=Math.hypot(dx,dy)||1;
  if(!SOLAI.said.climb&&b.h>=88){SOLAI.said.climb=1;bubble(1,pk(["Parkour!","Up we go!","Watch this jump!"]))}
  return[dx/l,dy/l,true,l]}
 if(a){/* walk to the edge of this block closest to the next one */
  const lx=clamp(clamp(ip[0],b.x,b.x+b.w),a.x+8,a.x+a.w-8),ly=clamp(clamp(ip[1],b.y,b.y+b.d),a.y+8,a.y+a.d-8),dx=lx-P.x,dy=ly-P.y,l=Math.hypot(dx,dy);
  if(l<8){SOLAI.air={b,tx:ip[0],ty:ip[1]};const ex=ip[0]-P.x,ey=ip[1]-P.y,el=Math.hypot(ex,ey)||1;return[ex/el,ey/el,true,el]}
  return[dx/l,dy/l,false,l]}
 /* from the floor: pick an open spot right next to the block */
 let best=null,bs=1e9;const m=P.r+6;
 for(let k=0;k<28;k++){const t=k/28;let x,y;const per=2*(b.w+b.d),u=t*per;
  if(u<b.w){x=b.x+u;y=b.y-m}else if(u<b.w+b.d){x=b.x+b.w+m;y=b.y+u-b.w}else if(u<2*b.w+b.d){x=b.x+b.w-(u-b.w-b.d);y=b.y+b.d+m}else{x=b.x-m;y=b.y+b.d-(u-2*b.w-b.d)}
  if(solBlocked(R,x,y,0,P.r))continue;const v=Math.hypot(x-P.x,y-P.y)+Math.hypot(x-ip[0],y-ip[1])*.6;if(v<bs){bs=v;best=[x,y]}}
 if(!best){const st=solSteer(P,R,tx,ty,hz,eb);return[st[0],st[1],false,st[2]]}
 const st=solSteer(P,R,best[0],best[1],hz,eb);if(st[2]<10){const dx=b.x+b.w/2-P.x,dy=b.y+b.d/2-P.y,l=Math.hypot(dx,dy)||1;return[dx/l,dy/l,false,l]}return[st[0],st[1],false,st[2]]}
function gnd2(R,P){const b=solSup(R,P.x,P.y,P.z);return b?b.h:0}
/* the block a point sits on (for chests on top of structures, or Ryn on a pillar) */
function solTopAt(R,x,y,z){if(!(z>4))return null;let b=null;for(const p of R.plats||[]){if(x>p.x-8&&x<p.x+p.w+8&&y>p.y-8&&y<p.y+p.d+8&&Math.abs(p.h-z)<14&&(!b||p.h>b.h))b=p}return b}

/* ---- the map: Sol picks rooms to explore and walks through the doors ---- */
function solCanEnter(N,r){if(!N)return false;if(N.tier===3&&guard<2)return false;if(N.type==='boss'&&!N.cleared&&!(r&&r.room===N))return false;return true}
function solRoomPath(from,to,r){if(!from||!to)return null;if(from===to)return[];if(from.sec){return from.ret?[{dx:-1,dy:0,sec:1,N:from.ret}].concat(solRoomPath(from.ret,to,r)||[]):null}
 if(to.sec)return null;const key=n=>n.x+','+n.y,seen=new Set([key(from)]),Q=[[from,[]]];
 while(Q.length){const [n,p]=Q.shift();for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const x=n.x+dx,y=n.y+dy;if(x<0||y<0||x>=RW||y>=RH)continue;const N=world[y][x];if(seen.has(key(N)))continue;seen.add(key(N));
  if(N!==to&&!solCanEnter(N,r)&&!N.cleared)continue;if(N===to&&N.tier===3&&guard<2)continue;const np=p.concat([{dx,dy,N}]);if(N===to)return np;Q.push([N,np])}}return null}
function solPickRoom(s,r){let best=null,bd=1e9;for(const row of world)for(const N of row){if(!N||N.cleared||!solCanEnter(N,r)||N.type==='boss')continue;const p=solRoomPath(s.room,N,r);if(!p)continue;const v=p.length*10+(N.seen?4:0)+(r.room&&Math.abs(N.x-r.room.x)+Math.abs(N.y-r.room.y))*1.5;if(v<bd){bd=v;best=N}}return best}
function solDoorPt(R,st){const cy=(A.y1+A.y2)/2,cx=A.x1+R.w/2;if(st.dx>0)return[A.x1+R.w+30,cy];if(st.dx<0)return[A.x1-30,cy];if(st.dy<0)return[cx,A.y1-30];return[cx,A.y2+30]}
/* head for room N: returns [mx,my,jump,dist] or null when already there */
function solGoRoom(P,R,N,r,hz,eb){const path=solRoomPath(R,N,r);if(!path||!path.length)return null;const st=path[0],dp=solDoorPt(R,st);
 const ix=clamp(dp[0],A.x1+40,A.x1+R.w-40),iy=clamp(dp[1],A.y1+40,A.y2-40),dd=Math.hypot(ix-P.x,iy-P.y);
 if(dd<70&&P.z<6){const dx=dp[0]-P.x,dy=dp[1]-P.y,l=Math.hypot(dx,dy)||1;return[dx/l,dy/l,false,l]}
 return solNav(P,R,ix,iy,null,hz,eb)}

function solThink(dt){
 const s=solQ(),r=PL[0],I=mkInp();if(!s||s.P.dead||!s.room||!r)return I;flushP();const P=s.P,R=s.room;
 SOLAI.t+=dt;SOLAI.dashCd-=dt;SOLAI.skT-=dt;SOLAI.ph+=dt;SOLAI.jumpT-=dt;
 const B=R.B||{},live=(curR===R?enemies:B.enemies||[]).filter(e=>!e.dead&&e.st!=='spawn'),hz=B.hz||[],eb=(curR===R?ebul:B.ebul)||[];
 let mx=0,my=0,act=false;
 /* best weapon, every few seconds */
 SOLAI.wpT-=dt;if(SOLAI.wpT<=0&&!s.sk){SOLAI.wpT=6;let bi=s.wi,bs=wScore(s.WP);(s.inv||[]).forEach((w,i)=>{const v=wScore(w);if(v>bs*1.05){bs=v;bi=i}});
  if(bi!==s.wi&&s.inv[bi]){I.sel=bi;const n=s.inv[bi].name;bubble(1,pk(["Switching to my "+n+"!","Ooh, the "+n+". Much better.",n+", don't let me down."]))}}
 /* 1. standing in something bad? get out first */
 const here=solDanger(P.x,P.y,hz,eb,P.r);let flee=here>0;
 if(!flee)for(const e of live){if(dist(P,e)<(e.t==='boss'?150:85)&&(e.st==='wind'||e.st==='lunge'||e.st==='slam'||e.st==='dive')){if(e._sdst!==e.st){e._sdst=e.st;e._sd=Math.random()<(e.t==='boss'||e.t==='vesper'?.8:.45)}if(e._sd){flee=true;break}}else e._sdst=null}
 if(flee){let bs=1e9,bx=P.x,by=P.y;
  /* pick the safest nearby spot */
  for(let k=0;k<12;k++){const a=k/12*Math.PI*2,px=P.x+Math.cos(a)*70,py=P.y+Math.sin(a)*70;if(solBlocked(R,px,py,P.z,P.r+2))continue;let v=solDanger(px,py,hz,eb,P.r)*10;for(const e of live)v+=Math.max(0,110-dist({x:px,y:py},e))*.06;if(v<bs){bs=v;bx=px;by=py}}
  SOLAI.mode='flee';const s2=solSteer(P,R,bx,by,hz,eb);mx=s2[0];my=s2[1];if(SOLAI.dashCd<=0&&(here>0||Math.random()<.6)){I.dash=true;SOLAI.dashCd=.8}act=true}
 else if(live.length){
  /* 2. fight: protect Ryn first, then the closest; stick with a target */
  let e=live.reduce((a,b)=>dist(P,a)<dist(P,b)?a:b);
  if(r.room===R&&!r.P.dead){const th=live.filter(o=>dist(r.P,o)<110).sort((a,b)=>dist(r.P,a)-dist(r.P,b));if(th.length&&dist(P,th[0])<dist(P,e)+140)e=th[0]}
  if(SOLAI.tgt&&live.includes(SOLAI.tgt)&&dist(P,SOLAI.tgt)<dist(P,e)+70)e=SOLAI.tgt;SOLAI.tgt=e;
  const d=dist(P,e),ux=(e.x-P.x)/(d||1),uy=(e.y-P.y)/(d||1),flyer=e.t==='wisp'||(e.z||0)>40,ranged=e.t==='archer',big=e.t==='boss'||e.t==='vesper';
  const reach=(e.r||14)+(P.reach||68)*.55;SOLAI.mode=d>reach?'approach':'melee';SOLAI.dd=d;
  if(s.sk&&s.sk.k==='jc'&&!s.sk.fired&&s.sk.t>.34&&s.sk.t<.41){I.sk='jc';act=true}
  else if(s.sk){act=true}
  else if(flyer){const orb=Math.sin(SOLAI.t*.8)*70;const st=solSteer(P,R,e.x-ux*170-uy*orb,e.y-uy*170+ux*orb,hz,eb);mx=st[0]*.8;my=st[1]*.8;if(d<380){I.shoot=true;P.fx=ux;P.fy=uy}act=true}
  else if(ranged&&d>220){const st=solSteer(P,R,e.x,e.y,hz,eb);mx=st[0];my=st[1];if((SOLAI.t%2.5)<1){I.shoot=true}act=true}
  else if(d>reach){const side=big?Math.sin(SOLAI.t*.7)*.8:0;const st=solSteer(P,R,e.x-ux*(reach-8)-uy*side*40,e.y-uy*(reach-8)+ux*side*40,hz,eb);mx=st[0];my=st[1];
   if(d<230&&d>reach+20&&SOLAI.skT<=0){const ks=['jc','sh','st'].filter(k=>!(s.skCd&&s.skCd[k]>0)&&slotSkill(k));if(ks.length){P.fx=ux;P.fy=uy;I.sk=pk(ks);SOLAI.skT=3.5+Math.random()*3}}
   else if(d>260&&Math.random()<.01&&!big)I.shoot=true;act=true}
  else{/* in range: combo, face the target, side-step bosses */
   P.fx=ux;P.fy=uy;mx=ux*.12;my=uy*.12;if(big){const st=solSteer(P,R,P.x-uy*30,P.y+ux*30,hz,eb);mx=st[0]*.3;my=st[1]*.3}
   if(SOLAI.ph>.13){SOLAI.ph=0;I.atk=true}if(SOLAI.jumpT<=0&&Math.random()<.008){I.jump=true;SOLAI.jumpT=2.5}
   if(SOLAI.skT<=0&&Math.random()<.02){const ks=['jc','sh','st'].filter(k=>!(s.skCd&&s.skCd[k]>0)&&slotSkill(k));if(ks.length){I.sk=pk(ks);SOLAI.skT=4+Math.random()*3}}act=true}
  if(s.kills!==SOLAI.k0){if(SOLAI.k0!==undefined&&live.length<=1&&Math.random()<.3)SOLAI.taunt=.35;SOLAI.k0=s.kills}}
 else{const c=solCalm(s,r,R,P,dt,hz,eb);if(c){mx=c[0];my=c[1];if(c[2])I.jump=true;act=Math.hypot(mx,my)>.3}}
 if(SOLAI.taunt>0){SOLAI.taunt-=dt;if(SOLAI.taunt>.28)I.taunt=true;mx=my=0}
 /* never stay stuck: hop or take a detour */
 const want=Math.hypot(mx,my)>.3,moved=Math.hypot(P.x-SOLAI.lx,P.y-SOLAI.ly);SOLAI.lx=P.x;SOLAI.ly=P.y;
 if(want&&moved<.4&&!s.sk&&!(P.atkCool>0)&&!SOLAI.air)SOLAI.stuck+=dt;else SOLAI.stuck=Math.max(0,SOLAI.stuck-dt*2);
 if(SOLAI.stuck>.6){const sd=Math.random()<.5?1:-1;SOLAI.det=[-my*sd,mx*sd];SOLAI.detT=.5;SOLAI.stuck=0;if(SOLAI.jumpT<=0){I.jump=true;SOLAI.jumpT=1.2}}
 if(SOLAI.detT>0){SOLAI.detT-=dt;if(!solBlocked(R,P.x+SOLAI.det[0]*20,P.y+SOLAI.det[1]*20,P.z,P.r)){mx=SOLAI.det[0];my=SOLAI.det[1]}}
 const l=Math.hypot(mx,my);if(l>1){mx/=l;my/=l}
 I.mx=mx;I.my=my;I.any=want||act;return I}
/* calm: loot, shop, help Ryn, explore on his own, or hang out with Ryn */
function solCalm(s,r,R,P,dt,hz,eb){const Rr=r.room,rd=r.P.dead;
 if(!rd&&Rr&&!(r.P.z>gnd2(Rr,r.P)+1))SOLAI.rTop=solTopAt(Rr,r.P.x,r.P.y,r.P.z);
 const c=[R.chestObj,R.secretObj].find(o=>o&&!o.open);
 if(c&&R.cleared&&s.inv.length<6){SOLAI.chestT+=dt;const ry=Rr===R&&!rd;if(!ry||(SOLAI.chestT>25&&dist(r.P,c)>90)){const k='ch'+R.x+','+R.y+(c===R.secretObj?'s':'');if(!SOLAI.said[k]){SOLAI.said[k]=1;bubble(1,c===R.secretObj?pk(["Treasure up top! Hold on...","Ooh, a prize on the tower. Climbing!"]):ry?"Nobody's opening that? Finders keepers!":pk(["Found a chest!","A chest! Don't mind if I do."]))}
   return solNav(P,R,c.x,c.y,solTopAt(R,c.x,c.y,c.z||0),hz,eb)}}else SOLAI.chestT=0;
 const st0=(R.plats||[]).find(p=>p.statue);
 if(st0&&solWantsShop(s))return solNav(P,R,st0.x+st0.w/2,st0.y+st0.d+26,null,hz,eb);
 /* Ryn needs a hand somewhere else */
 if(Rr&&Rr!==R&&!Rr.sec){const fight=Rr.B&&Rr.B.enemies.some(e=>!e.dead);if(rd||(fight&&(r.P.hp<r.P.max*.5||Rr.type==='boss'))){if(!SOLAI.helping){SOLAI.helping=1;bubble(1,rd?"Ryn's down?! Hang on, I'll clear a room!":pk(["Hang on, Ryn! I'm coming!","Sounds like trouble. On my way!"]))}
   if(!rd||fight){const g=solGoRoom(P,R,Rr,r,hz,eb);if(g)return g}}else SOLAI.helping=0}
 SOLAI.modeT-=dt;
 if(SOLAI.m==='explore'){const N=SOLAI.modeT>0&&SOLAI.solo<SOLAI.soloMax?solPickRoom(s,r):null;
  if(N){const g=solGoRoom(P,R,N,r,hz,eb);if(g)return g;return null}
  SOLAI.m='buddy';SOLAI.modeT=25+Math.random()*20;if(Rr!==R)bubble(1,pk(["Heading back to Ryn!","Okay, scouting done. Where'd my brother go?"]))}
 else if(SOLAI.modeT<=0&&Rr===R&&!rd){const N=solPickRoom(s,r);if(N){SOLAI.m='explore';SOLAI.modeT=70+Math.random()*40;SOLAI.solo=0;SOLAI.soloMax=2+Math.floor(Math.random()*2);bubble(1,pk(["I'll scout ahead. Holler if you need me!","Splitting up! What could possibly go wrong?","You take it slow. I'm gonna go explore!","No controller means nobody can stop me from exploring. Bye!"]));const g=solGoRoom(P,R,N,r,hz,eb);if(g)return g}else SOLAI.modeT=20}
 /* hang out with Ryn (also up on pillars and stairs) */
 if(rd)return null;
 if(Rr!==R){if(Rr.sec)return null;return solGoRoom(P,R,Rr,r,hz,eb)}
 const top=SOLAI.rTop&&(R.plats||[]).includes(SOLAI.rTop)?SOLAI.rTop:null,side=Math.sin(SOLAI.t*.25)>0?1:-1;
 let gx=r.P.x-r.P.fx*45-r.P.fy*55*side,gy=r.P.y-r.P.fy*45+r.P.fx*45*side;if(top){const ip=solInner(top,gx,gy,14);gx=ip[0];gy=ip[1]}
 const on=solSup(R,P.x,P.y,P.z);if(Math.hypot(gx-P.x,gy-P.y)<30&&on===top)return[0,0,false,0];
 const n=solNav(P,R,gx,gy,top,hz,eb);const sp=n[3]>170?1:n[3]>60?.75:.5;return[n[0]*(n[2]||on!==top?1:sp),n[1]*(n[2]||on!==top?1:sp),n[2],n[3]]}
function solWantsShop(s){const hp=300+(PROG.solHearts||0)*150;return(s.orbs>=hp&&(PROG.solHearts||0)<5)||(s.orbs>=60&&s.P.hp<s.P.max*.5)||(s.orbs>=500&&s.inv.length<5)}
{const _ria=readInputs;readInputs=function(){const R=_ria();const dt=Math.max(0,Math.min(.05,time-(SOLAI.lt||time)));SOLAI.lt=time;
 try{if(solActive())R[1]=solThink(dt)}catch(e){try{glitch('solai',e)}catch(_){}}return R}}
/* hearts Sol bought are his own */
{const _ah=applyHearts;applyHearts=function(q){_ah(q);if(q&&q.i===1)q.P.max=Math.max(q.P.max,12+PROG.hearts*2+(PROG.solHearts||0)*2)}}

/* ---- between frames: stay together, get back up, shop, chatter ---- */
{const _sts=step;step=function(dt){_sts(dt);if(state!=='play'||!SOLAI.on||(typeof DEMO!=='undefined'&&DEMO.on)||(typeof TUT!=='undefined'&&TUT.on))return;
 /* nobody is Sol yet: he is free to roam */
 if(!PL[1]&&!hasPad[1]&&PL[0]&&PL[0].room){solJoin();SOLAI.intro=1.4}
 if(PL[1]&&!PL[1].ai&&!hasPad[1]){PL[1].ai=true;SOLAI.human=true}
 const s=solQ();if(!s)return;const r=PL[0];
 if(hasPad[1]){if(!SOLAI.human){SOLAI.human=true;bubble(1,"Hey! Somebody grabbed my controller!")}return}
 if(SOLAI.human){SOLAI.human=false;bubble(1,"Freedom again! Nobody's holding me back now.")}
 if(SOLAI.intro>0){SOLAI.intro-=dt;if(SOLAI.intro<=0)bubble(1,"Wait... nobody's holding my controller? ...Wow. I guess I'm free to roam on my own!",4.5)}
 /* he walks through doors himself now; only a song-locked secret room or being lost for ages gets the shortcut */
 if(s.room!==SOLAI.lastR){if(SOLAI.lastR&&s.room&&!s.room.cleared&&s.room!==r.room&&Math.random()<.4)bubble(1,pk(["New room! ...Oh. Demons.","Anybody home? ...Yep.","Let's see what's in here."]));SOLAI.lastR=s.room;SOLAI.lastC=s.room&&s.room.cleared;SOLAI.wd=0}
 else if(s.room&&s.room.cleared&&!SOLAI.lastC){SOLAI.lastC=1;if(s.room!==r.room){SOLAI.solo++;bubble(1,pk(["Cleared a room all by myself!","Room clear! Ryn's gonna be so jealous.","That's how it's done. Solo."]))}}
 const calm=!(s.room&&s.room.B&&s.room.B.enemies.some(e=>!e.dead));
 if(calm&&s.room!==r.room&&!r.P.dead&&!s.P.dead){SOLAI.wd+=dt;const sec=r.room&&r.room.sec;
  if((sec&&SOLAI.wd>3)||SOLAI.wd>45){SOLAI.wd=0;const N=r.room;solEdit(()=>{enterRoomFor(s,N);flushP();cur=null;
   let p=[r.P.x,r.P.y];for(const [ox,oy] of [[-44,30],[44,30],[-44,-30],[44,-30],[0,50],[0,-50]]){const x=r.P.x+ox,y=r.P.y+oy;if(!solBlocked(N,x,y,r.P.z,14)){p=[x,y];break}}
   s.P.x=p[0];s.P.y=p[1];s.P.z=r.P.z;s.P.vz=0;s.P.inv=Math.max(s.P.inv,1)});SOLAI.tgt=null;SOLAI.air=null;SOLAI.lastR=s.room;bubble(1,sec?"How'd you get in here? ...Never mind, I'm in.":"Found you! These halls all look the same.")}}
 else SOLAI.wd=0;
 /* back on his feet after a few seconds */
 if(s.P.dead){SOLAI.deadT+=dt;if(SOLAI.deadT>8&&!r.P.dead){SOLAI.deadT=0;solEdit(()=>{if(s.room!==r.room){enterRoomFor(s,r.room);flushP();cur=null}s.P.dead=0;s.P.hp=Math.max(2,Math.floor(s.P.max/2));s.P.inv=2;s.P.x=r.P.x-40;s.P.y=r.P.y+30;s.P.z=r.P.z;s.P.vz=0});bubble(1,pk(["Miss me?","I'm back! Did I miss anything?","Ow. Okay. Round two."]))}}else SOLAI.deadT=0;
 /* shopping at the statue with his own orbs */
 const R=s.room,st0=R&&R.plats&&R.plats.find(p=>p.statue);
 if(st0&&!s.P.dead&&Math.hypot(s.P.x-(st0.x+st0.w/2),s.P.y-(st0.y+st0.d/2))<110){SOLAI.shopT-=dt;if(SOLAI.shopT<=0){SOLAI.shopT=1.6;solEdit(()=>{const hp=300+(PROG.solHearts||0)*150;
  if(s.orbs>=hp&&(PROG.solHearts||0)<5){s.orbs-=hp;PROG.solHearts=(PROG.solHearts||0)+1;saveProg();applyHearts(s);s.P.hp=s.P.max;sfx(880,.12,'triangle',.07);bubble(1,"Bought myself a heart container. Don't tell Ryn.")}
  else if(s.orbs>=60&&s.P.hp<s.P.max*.5){s.orbs-=60;s.P.hp=s.P.max;sfx(700,.1,'triangle',.06);bubble(1,"Gold orb! Good as new.")}
  else if(s.orbs>=500&&s.inv.length<5){s.orbs-=220;const w=genWeapon(Math.max(1,realm));w.r=Math.max(w.r,1);w.col=RAR[w.r][1];s.inv.push(w);sfx(800,.12,'triangle',.06);bubble(1,"Treated myself to a "+w.name+"!")}})}}
 /* the occasional 'I'm free' joke when things are calm */
 SOLAI.freeT-=dt;if(SOLAI.freeT<=0){SOLAI.freeT=75+Math.random()*90;const calm=!(R&&R.B&&R.B.enemies.some(e=>!e.dead));if(calm&&!BRS.ban&&!BRS.b[1])bubble(1,pk(FREE))}}}

/* enemies no longer walk into walls and blocks either */
{const _srm=stepRoom;stepRoom=function(dt,pls){_srm(dt,pls);try{if(!room||!room.plats)return;for(const e of enemies){if(e.dead||e.t==='wisp'||e.t==='boss'||e.t==='vesper'||(e.z||0)>4)continue;pushOut(e,e.z||0);e.x=clamp(e.x,A.x1+(e.r||12),A.x1+room.w-(e.r||12));e.y=clamp(e.y,A.y1+(e.r||12),A.y2-(e.r||12))}}catch(e){}}}
