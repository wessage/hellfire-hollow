const fs=require('fs'),vm=require('vm');
const code=fs.readFileSync(process.argv[2]||'check8.js','utf8');
const noop=()=>{};const bad=(n,...a)=>{if(a.some(v=>typeof v==='number'&&!isFinite(v)))throw new Error(n+' non-finite '+a)};
const grad={addColorStop:(o,c)=>{if(!(o>=0&&o<=1))throw new Error('colorstop '+o)}};
const ctx=new Proxy({}, {get:(t,k)=>{
 if(k==='arc')return(x,y,r,...a)=>{bad('arc',x,y,r);if(r<0)throw new Error('arc neg radius '+r)};
 if(k==='ellipse')return(x,y,rx,ry,...a)=>{bad('ellipse',x,y,rx,ry);if(rx<0||ry<0)throw new Error('ellipse neg')};
 if(k==='createRadialGradient')return(...a)=>{bad('radial',...a);if(a[2]<0||a[5]<0)throw new Error('radial neg');return grad};
 if(k==='createLinearGradient')return(...a)=>{bad('linear',...a);return grad};
 if(k==='getTransform')return()=>({inverse:()=>({transformPoint:p=>({x:p.x,y:p.y})})});
 if(k==='lineTo'||k==='moveTo'||k==='fillRect'||k==='quadraticCurveTo')return(...a)=>bad(String(k),...a);
 if(k==='getImageData')return()=>({data:new Uint8ClampedArray(16)});
 if(k==='drawImage')return(img,...a)=>{if(!img)throw new Error('drawImage no img');bad('drawImage',...a.filter(v=>typeof v==='number'))};
 if(k in t)return t[k];return noop},set:(t,k,v)=>{t[k]=v;return true}});
const H={},els={};
const mkEl=(id)=>els[id]||(els[id]={getContext:()=>ctx,width:0,height:0,style:{},classList:{toggle:noop,add:noop,remove:noop},addEventListener:(ev,fn)=>{(H[id+':'+ev]||(H[id+':'+ev]=[])).push(fn)},focus:noop,setPointerCapture:noop,textContent:'',value:'auto',getBoundingClientRect:()=>({left:0,top:0,width:960,height:540}),toDataURL:()=>'data:,'});
const sandbox={console,Math,Set,Object,Array,Number,String,JSON,Date,setInterval:noop,requestAnimationFrame:noop,localStorage:{getItem:()=>null,setItem:noop},
 document:{getElementById:mkEl,createElement:()=>mkEl('x'+Math.random()),body:{classList:{toggle:noop,add:noop}},documentElement:{requestFullscreen:noop}},
 navigator:{getGamepads:()=>sandbox.__gp||[]},performance:{now:()=>0},addEventListener:noop,
 Image:class{constructor(){this.width=0;this.height=0;this.complete=false}set src(v){this._s=v;this.width=100;this.height=120;this.complete=true}get src(){return this._s}addEventListener(){}},AudioContext:undefined};
sandbox.window=sandbox;sandbox.__H=H;vm.createContext(sandbox);
const test=`
;globalThis.__run=function(){state='title';TS2.t=1;COMP.off=true;/*INTROSKIP*/if(typeof SOLAI!=="undefined")SOLAI.on=false;
 const ID='Wireless Controller (STANDARD GAMEPAD Vendor: 054c)';
 const pad=(i,btn,ax,extra)=>Object.assign({index:i,connected:true,id:ID,mapping:'standard',axes:ax||[0,0,0,0],buttons:Array.from({length:17},(_,n)=>({pressed:btn.includes(n)}))},extra||{});
 let t=0;const fr=(n,f)=>{for(let i=0;i<n;i++){t+=16.7;globalThis.__gp=f?f(i):[pad(0,[])];frame(t)}};
 const log=[];const ok=(c,m)=>{if(!c)throw new Error('FAIL: '+m)};
 const ptr=(ev,id,x,y)=>{for(const f of (__H['g:'+ev]||[]))f({pointerType:'touch',pointerId:id,clientX:x,clientY:y,preventDefault(){}})};
 fr(3);fr(2,()=>[pad(0,[0])]);fr(1);ok(state==='play','play');
 const clearRoom=()=>{useR(PL[0].room);enemies.length=0;PL[0].room.cleared=1;flushR()};
 // ===== 1. old controls still work
 clearRoom();PL[0].P.hp=12;
 useR(PL[0].room);enemies.push(mk('imp',PL[0].P.x+80,PL[0].P.y+60,0));enemies[0].st='chase';flushR();PL[0].P.fx=0;PL[0].P.fy=1;
 fr(2,()=>[pad(0,[5,3],[0,-1,0,0])]);fr(3,()=>[pad(0,[5],[0,0,0,0])]);
 ok(PL[0].sk&&PL[0].sk.k==='jc','R1+Tri+back Rift Cut');fr(90);ok(!PL[0].sk,'rift ends');
 PL[0].skCd.jc=0;PL[0].skCd.sh=0;PL[0].skCd.st=0;
 useR(PL[0].room);enemies.length=0;enemies.push(mk('imp',PL[0].P.x+80,PL[0].P.y+60,0));enemies[0].st='chase';enemies[0].hp=enemies[0].mx=99;flushR();PL[0].P.fx=0;PL[0].P.fy=1;
 fr(2,()=>[pad(0,[5,3],[0,1,0,0])]);fr(3,()=>[pad(0,[5],[0,0,0,0])]);ok(PL[0].sk&&PL[0].sk.k==='sh','Blade Storm');
 fr(90);PL[0].skCd.st=0;fr(2,()=>[pad(0,[5,1],[0,0,0,0])]);fr(3,()=>[pad(0,[5],[0,0,0,0])]);ok(PL[0].sk&&PL[0].sk.k==='st','Shadow Rush');fr(40);
 clearRoom();useR(PL[0].room);enemies.length=0;flushR();
 fr(2,()=>[pad(0,[3])]);fr(1);ok(PL[0].P.swing>0||PL[0].P.atkCool>0,'triangle sword');
 fr(40);fr(3,()=>[pad(0,[2])]);ok(PL[0].P.gunT>0||PL[0].P.gunCd>0,'square gun');
 fr(40);PL[0].P.z=0;fr(2,()=>[pad(0,[0])]);ok(PL[0].P.z>0||PL[0].P.vz>0,'cross jump');
 fr(60);
 // ===== 2. ocarina inputs: every way to play a C note must register
 const n0=PL[0].wi;fr(2,()=>[pad(0,[4])]);fr(1);ok(PL[0].wi!==n0&&PL[0].WP.oc,'L1 cycles to ocarina');
 const mk6=(btn,ax,mapping)=>pad(0,btn,ax,{mapping,axes:ax});
 const modes={
  'standard stick':{U:()=>pad(0,[],[0,0,0,-1]),D:()=>pad(0,[],[0,0,0,1]),L:()=>pad(0,[],[0,0,-1,0]),R:()=>pad(0,[],[0,0,1,0]),A:()=>pad(0,[0])},
  'dpad':{U:()=>pad(0,[12]),D:()=>pad(0,[13]),L:()=>pad(0,[14]),R:()=>pad(0,[15]),A:()=>pad(0,[0])},
  'face buttons':{U:()=>pad(0,[3]),D:()=>pad(0,[13]),L:()=>pad(0,[2]),R:()=>pad(0,[1]),A:()=>pad(0,[0])},
  'raw linux layout (stick on axes 3,4)':{U:()=>mk6([],[0,0,-1,0,-1,-1],''),D:()=>mk6([],[0,0,-1,0,1,-1],''),L:()=>mk6([],[0,0,-1,-1,0,-1],''),R:()=>mk6([],[0,0,-1,1,0,-1],''),A:()=>mk6([0],[0,0,-1,0,0,-1],'')},
  'raw android layout (stick on axes 2,3)':{U:()=>mk6([],[0,0,0,-1,0,0],''),D:()=>mk6([],[0,0,0,1,0,0],''),L:()=>mk6([],[0,0,-1,0,0,0],''),R:()=>mk6([],[0,0,1,0,0,0],''),A:()=>mk6([0],[0,0,0,0,0,0],'')}};
 for(const [name,m] of Object.entries(modes)){
  delete prevs[0].rs;delete prevs[0].rest;
  fr(6,()=>[m.A===undefined?pad(0,[]):(name.startsWith('raw')?mk6([],name.includes('linux')?[0,0,-1,0,0,-1]:[0,0,0,0,0,0],''):pad(0,[]))]);
  PL[0].P.ocBuf.length=0;
  const play=(song)=>{for(const n of song){fr(4,()=>[m[n]()]);fr(4,()=>[name.startsWith('raw')?mk6([],name.includes('linux')?[0,0,-1,0,0,-1]:[0,0,0,0,0,0],''):pad(0,[])])}};
  play(['A','D','R','L','U']);ok(PL[0].P.ocBuf.join()==='A,D,R,L,U','ocarina buffer via '+name+': '+PL[0].P.ocBuf.join());
 }
 log.push('ocarina plays via 5 input styles');
 // modifiers: R1 = +1, R2 = -1; bend with left stick
 const note=(btnA,ax,extraBtn)=>pad(0,[0].concat(extraBtn||[]),ax||[0,0,0,0]);
 PL[0].P.ocBuf.length=0;
 fr(5,()=>[note(0,[0,0,0,0],[5])]);ok(PL[0].P.ocSt===1,'R1 raises A by one semitone, got '+PL[0].P.ocSt);ok(PL[0].P.ocBuf.slice(-1)[0]==='A+','buffer marks A+: '+PL[0].P.ocBuf.join());fr(4);
 fr(5,()=>[note(0,[0,0,0,0],[7])]);ok(PL[0].P.ocSt===-1,'R2 lowers A one semitone');ok(PL[0].P.ocBuf.slice(-1)[0]==='A-','buffer marks A-');fr(4);
 fr(5,()=>[note(0,[0,-1,0,0],[7])]);ok(PL[0].P.ocSt===-1+2||PL[0].P.ocSt===1,'stick up bends up (+2) with Z: '+PL[0].P.ocSt);fr(4);
 fr(5,()=>[note(0,[0,1,0,0],[7])]);ok(PL[0].P.ocSt===-3,'lowest pitch is B3 (-3): '+PL[0].P.ocSt+' '+pitchName(PL[0].P.ocSt));ok(pitchName(-3)==='B3','B3 name '+pitchName(-3));fr(4);
 fr(5,()=>[pad(0,[3,5],[0,-1,0,0])]);ok(PL[0].P.ocSt===12+1+2,'highest pitch is F5: '+PL[0].P.ocSt+' '+pitchName(PL[0].P.ocSt));ok(pitchName(15)==='F5','F5 name');fr(4);
 // sharp/flat matching
 ok(ocProg(['A','D+','R'],['A','D+'])===2&&ocProg(['A','D+','R'],['A','D'])===0&&ocProg(['A','D','R'],['A','D+'])===2,'ocProg rules');
 // heal song
 PL[0].P.hp=4;PL[0].P.ocBuf.length=0;
 const pl2=(n)=>{fr(4,()=>[modes['standard stick'][n]()]);fr(4)};
 for(const n of HEAL)pl2(n);ok(PL[0].P.hp>4,'healing song heals: '+PL[0].P.hp);
 // buffer keeps notes over a long pause (8s), clears after
 PL[0].P.ocBuf.length=0;pl2('A');fr(300);ok(PL[0].P.ocBuf.length===1,'buffer survives 5 seconds');
 // ===== 3. world generation: every structure kind must be reachable, inside the room, with a clear portal
 const reach=(r)=>{ // conservative: gap<=90 horizontally, climb<=50 per hop, ground reaches platforms of height<=50
  const L=r.plats.filter(p=>!p.sc).map(p=>p.mv?[p.mv.x0,p.mv.x0+p.mv.ax+p.w,p.y,p.y+p.d,p.h]:[p.x,p.x+p.w,p.y,p.y+p.d,p.h]);
  const seen=new Set(),q=[];L.forEach((p,i)=>{if(p[4]<=50){seen.add(i);q.push(i)}});
  while(q.length){const a=L[q.shift()];L.forEach((b,i)=>{if(seen.has(i))return;const gx=Math.max(0,Math.max(a[0],b[0])-Math.min(a[1],b[1])),gy=Math.max(0,Math.max(a[2],b[2])-Math.min(a[3],b[3])),g=Math.hypot(gx,gy);if(g<=95&&b[4]-a[4]<=55){seen.add(i);q.push(i)}})}
  return seen.size===L.length||L.every((p,i)=>seen.has(i)||p[4]<=0)};
 const kinds={},prizes={};let tabs=0,chests=0,badReach=0;
 for(let k=0;k<80;k++){reset();for(const r of world.flat()){
   if(r.struct)kinds[r.struct]=(kinds[r.struct]||0)+1;
   for(const p of r.plats){ok(Number.isFinite(p.x+p.y+p.w+p.d+p.h),'finite platform');const x0=p.mv?p.mv.x0:p.x,x1=p.mv?p.mv.x0+p.mv.ax+p.w:p.x+p.w;ok(x0>=A.x1&&x1<=A.x1+r.w,'platform inside room width '+r.struct+' '+x0+' '+x1+' '+r.w);ok(p.y>=A.y1&&p.y+p.d<=A.y2,'platform inside room depth '+r.struct+' '+p.y+' '+(p.y+p.d))}
   if(r.struct&&!reach(r)){badReach++;log.push('UNREACHABLE '+r.struct)}
   if(r.tablet){tabs++;const T=r.tablet;ok(T.song.length===5,'song len');ok(T.px>=A.x1+20&&T.px<=A.x1+r.w-20&&T.py>A.y1&&T.py<A.y2,'portal inside room');
    ok(!r.plats.some(p=>{const x0=p.mv?p.mv.x0:p.x,x1=p.mv?p.mv.x0+p.mv.ax+p.w:p.x+p.w;return T.px>x0-30&&T.px<x1+30&&T.py>p.y-30&&T.py<p.y+p.d+30}),'portal clear of platforms in '+r.struct);ok(r.secRoom,'secret room exists');
    ok(T.song.every(n=>/^[ADRLU][+-]?$/.test(n)),'song format '+T.song.join());}
   if(r.secretObj){chests++;ok(r.secretObj.z>0,'chest on top')}}}
 ok(Object.keys(kinds).length===7,'all 7 structure kinds appear: '+JSON.stringify(kinds));ok(badReach===0,'all structures reachable');
 log.push('structures '+JSON.stringify(kinds)+' tablets '+tabs+' chests '+chests);
 // ===== 4. tablets: real melody opens the door
 let songsWithMods=0;
 for(let k=0;k<12;k++){
  let found=null;for(let g=0;g<80&&!found;g++){reset();state='play';found=world.flat().find(r=>r.tablet)}
  ok(found,'tablet room');const R=found,T=R.tablet;enterRoomFor(PL[0],R);useR(R);enemies.length=0;R.cleared=1;flushR();
  fr(2,()=>[pad(0,[4])]);fr(2);ok(PL[0].WP.oc,'ocarina equipped');
  PL[0].P.x=T.x;PL[0].P.y=T.y;PL[0].P.z=T.z;PL[0].P.vz=0;fr(2);
  PL[0].P.ocBuf.length=0;
  const bt={A:[0],U:[3],D:[13],L:[2],R:[1]};
  const playS=(song)=>{for(const n of song){const base=n[0],mod=n[1]==='+'?[5]:n[1]==='-'?[7]:[];fr(4,()=>[pad(0,bt[base].concat(mod))]);fr(4)}};
  playS(['A','A','A']);ok(!T.open,'wrong notes do not open');
  PL[0].P.ocBuf.length=0;playS(T.song.slice(0,3));ok(T.pg&&T.pg[0]===3,'progress shows 3 of 5: '+JSON.stringify(T.pg));PL[0].P.ocBuf.length=0;
  playS(T.song);ok(T.open,'tablet opens with right song '+T.song.join()+' buf '+PL[0].P.ocBuf.join());if(T.song.some(n=>n.length>1))songsWithMods++;
  PL[0].P.x=T.px;PL[0].P.y=T.py;PL[0].P.z=0;fr(4);ok(PL[0].room.sec===1,'portal leads to secret room');
  for(let j=0;j<500;j++){fr(1,()=>[pad(0,j%6===0?[3]:[2],[Math.sin(j/20),Math.cos(j/25),0,0])]);PL[0].P.hp=12}
  useR(PL[0].room);enemies.length=0;flushR();fr(5);
  const c=PL[0].room.chestObj;ok(c,'secret chest');PL[0].P.x=c.x-15;PL[0].P.y=c.y;PL[0].P.z=0;fr(5);ok(c.open,'secret chest opens');
  PL[0].P.x=A.x1+10;PL[0].P.y=(A.y1+A.y2)/2;fr(5);ok(PL[0].room===R,'returned')}
 log.push('tablet song->portal->secret room x12 (songs with #/b: '+songsWithMods+')');
 // tablet must not open when standing too far away
 {let found=null;for(let g=0;g<80&&!found;g++){reset();state='play';found=world.flat().find(r=>r.tablet)}const R=found,T=R.tablet;enterRoomFor(PL[0],R);useR(R);enemies.length=0;R.cleared=1;flushR();fr(2,()=>[pad(0,[4])]);fr(2);
  PL[0].P.x=T.x+700;PL[0].P.y=T.y;PL[0].P.z=0;fr(2);for(const n of T.song){fr(4,()=>[pad(0,{A:[0],U:[3],D:[13],L:[2],R:[1]}[n[0]].concat(n[1]==='+'?[5]:n[1]==='-'?[7]:[]))]);fr(4)}ok(!T.open,'too far: no open')}
 // ===== 5. moving lifts carry the player
 {let found=null;for(let g=0;g<200&&!found;g++){reset();state='play';found=world.flat().find(r=>r.plats.some(p=>p.mv))}
  if(found){const mv=found.plats.find(p=>p.mv);enterRoomFor(PL[0],found);useR(found);enemies.length=0;found.cleared=1;flushR();
   PL[0].P.x=mv.x+mv.w/2;PL[0].P.y=mv.y+mv.d/2;PL[0].P.z=mv.h;PL[0].P.vz=0;const x0=PL[0].P.x;let moved=0,onTop=0;for(let k=0;k<200;k++){fr(1);moved=Math.max(moved,Math.abs(PL[0].P.x-x0));if(Math.abs(PL[0].P.z-mv.h)<3)onTop++}
   ok(moved>20&&onTop>150,'lift carries player: moved '+Math.round(moved)+' ontop '+onTop);log.push('lift carried player '+Math.round(moved)+'px')}else log.push('no lift found')}
 // floating slab: walk under it and land on it from above
 {const R=PL[0].room;R.plats=[{x:400,y:250,w:120,d:80,h:88,ow:1,sk:0,t:'slab'}];PL[0].P.x=460;PL[0].P.y=290;PL[0].P.z=0;fr(10);ok(PL[0].P.z===0,'can stand under a floating slab');
  PL[0].P.z=150;PL[0].P.vz=0;fr(60);ok(Math.abs(PL[0].P.z-88)<1,'lands on a floating slab: '+PL[0].P.z)}
 // ===== 6. every boss type, every attack
 let bossRuns=0;
 for(const kind of Object.keys(BK)){
  reset();state='play';const br=world.flat().find(r=>r.type==='boss'&&r.tier===3);enterRoomFor(PL[0],br);useR(br);world._kb=[kind];enemies.length=0;br.B.hz=[];const b=mkBoss(3);ok(b.kind===kind,'forced kind '+kind);b.st='chase';b.tm=0;enemies.push(b);flushR();
  const atks=kind==='tyrant'?BATK:BK[kind].atk.concat(OLDA);
  for(const a of atks){useR(br);b.st='atk';b.cur=a;b.at=0;b.fired=0;b.sh=0;b.n=-1;b.hide=0;b.ghost=0;b.hp=b.mx;b.dead=false;if(!enemies.includes(b))enemies.push(b);flushR();
   let done=false;for(let k=0;k<420&&!done;k++){fr(1,()=>[pad(0,k%9===0?[3]:[2],[Math.sin(k/15),Math.cos(k/21),0,0])]);PL[0].P.hp=12;if(b.st==='chase'&&k>5)done=true}
   ok(done,kind+' attack '+a+' finishes (st='+b.st+' at='+b.at+')');bossRuns++;
   ok(Number.isFinite(b.x+b.y),kind+' position finite');ok(b.x>=A.x1&&b.x<=A.x2&&b.y>=A.y1&&b.y<=A.y2,kind+' stays in room '+a+' '+Math.round(b.x)+','+Math.round(b.y))}
  // phase 2 + kill
  useR(br);b.hp=b.mx*.3;b.ghost=0;b.hide=0;flushR();fr(300,k=>[pad(0,[3],[Math.sin(k/15),0,0,0])]);
  useR(br);b.hide=0;b.ghost=0;dmg(b,99999,1,0,100);flushR();fr(60);ok(!enemies.some(e=>e.t==='boss'),kind+' dies');
 }
 log.push('7 boss types x all attacks OK ('+bossRuns+' runs)');
 // boss immune while ghost
 {reset();state='play';const br=world.flat().find(r=>r.type==='boss'&&r.tier===1);enterRoomFor(PL[0],br);useR(br);const b=enemies.find(e=>e.t==='boss');const hp=b.hp;b.ghost=1;dmg(b,5,1,0,100);ok(b.hp===hp,'ghost = immune');b.ghost=0;dmg(b,5,1,0,100);ok(b.hp<hp,'normal damage works');flushR()}
 // distinct bosses in one realm
 {const seen=new Set();reset();for(let k=0;k<3;k++){seen.add(takeKind())}ok(seen.size===3,'3 different bosses per realm')}
 // ===== 7. touch controls
 reset();state='play';fr(3);
 ptr('pointerdown',1,100,400);ptr('pointermove',1,170,400);fr(1);ok(TC.on,'touch mode on');ok(TC.sx>.5,'virtual stick right '+TC.sx);
 const px0=PL[0].P.x;fr(20);ok(PL[0].P.x>px0+20,'stick moves player');ptr('pointerup',1,170,400);fr(2);ok(Math.abs(TC.sx)<.01,'stick released');
 for(const L of tLayout())ok(L.x>=0&&L.x<=W&&L.y>=0&&L.y<=H,'button on screen '+L.n);
 PL[0].P.z=0;ptr('pointerdown',2,815,465);fr(2);ok(PL[0].P.z>0||PL[0].P.vz>0,'touch jump');ptr('pointerup',2,815,465);fr(40);
 clearRoom();ptr('pointerdown',3,815,335);fr(2);ok(PL[0].P.swing>0||PL[0].P.atkCool>0,'touch sword');ptr('pointerup',3,815,335);fr(30);
 ptr('pointerdown',4,735,400);fr(3);ok(PL[0].P.gunT>0||PL[0].P.gunCd>0,'touch gun');ptr('pointerup',4,735,400);fr(30);
 ptr('pointerdown',5,895,400);fr(2);ok(PL[0].P.dashT>0||PL[0].P.dashCd>0,'touch dash');ptr('pointerup',5,895,400);fr(30);
 useR(PL[0].room);enemies.push(mk('imp',PL[0].P.x+80,PL[0].P.y+60,0));enemies[0].st='chase';enemies[0].hp=enemies[0].mx=99;flushR();PL[0].skCd.jc=0;
 ptr('pointerdown',6,725,300);fr(2);ok(PL[0].sk&&PL[0].sk.k==='jc','touch RIFT button starts Rift Cut');ptr('pointerup',6,725,300);fr(80);
 // touch weapon cycle -> ocarina layout -> notes
 let tries=0;while(!PL[0].WP.oc&&tries++<8){ptr('pointerdown',7,630,505);fr(2);ptr('pointerup',7,630,505);fr(2)}
 ok(PL[0].WP.oc,'touch weapon cycle reaches ocarina');ok(tLayout().some(b=>b.n==='MR'),'ocarina touch layout');
 PL[0].P.ocBuf.length=0;ptr('pointerdown',8,715,440);fr(4);ptr('pointerup',8,715,440);fr(3);ptr('pointerdown',9,925,395);fr(4);ptr('pointerup',9,925,395);fr(3);
 ptr('pointerdown',10,195,292);ptr('pointerdown',11,865,338);fr(5);ok(PL[0].P.ocBuf.join()==='A,R,U+','touch ocarina notes+modifier (hold): '+PL[0].P.ocBuf.join());ptr('pointerup',10,195,292);ptr('pointerup',11,865,338);fr(3);
 ok(TC.lat===0,'latch cleared after the held-modifier note: '+TC.lat);
 {const tap=(id,x,y,f=4)=>{ptr('pointerdown',id,x,y);fr(f);ptr('pointerup',id,x,y);fr(3)};
  PL[0].P.ocBuf.length=0;
  tap(20,75,292,1);ok(TC.lat===-1,'tap Z b arms flat');
  ptr('pointerdown',21,865,452);fr(4);ok(PL[0].P.ocSt===2&&PL[0].P.ocBuf.slice(-1)[0]==='D-','latched flat applies to C-down: ocSt '+PL[0].P.ocSt+' buf '+PL[0].P.ocBuf.join());ok(TC.lat===-1,'latch still on while the note is held');ptr('pointerup',21,865,452);fr(3);
  ok(TC.lat===0,'latch used up after the note');
  tap(22,865,452);ok(PL[0].P.ocBuf.slice(-1)[0]==='D','next note is plain: '+PL[0].P.ocBuf.join());
  tap(23,195,292,1);ok(TC.lat===1,'tap R # arms sharp');tap(24,195,292,1);ok(TC.lat===0,'tap R # again disarms');
  tap(25,195,292,1);tap(26,75,292,1);ok(TC.lat===-1,'arming flat replaces sharp');tap(27,75,292,1);ok(TC.lat===0,'tap again disarms');
  tap(28,195,292,1);tap(29,865,338);ok(PL[0].P.ocBuf.slice(-1)[0]==='U+','sharp then C-up: '+PL[0].P.ocBuf.join());
  tap(30,195,292,1);ok(TC.lat===1,'armed again');
  // unequip ocarina -> latch resets
  let t2=0;while(PL[0].WP.oc&&t2++<8){tap(31,630,505,2)}
  ok(!PL[0].WP.oc&&TC.lat===0,'latch resets when the ocarina is put away');
  t2=0;while(!PL[0].WP.oc&&t2++<8){tap(32,630,505,2)}
  ok(PL[0].WP.oc,'ocarina back in hand');
  // fast release of a held gamepad modifier keeps the sharp (grace)
  TC.on=false;touchSet(false);PL[0].P.ocBuf.length=0;fr(3);
  fr(2,()=>[note(0,[0,0,0,0],[5])]);fr(3,()=>[note(0,[0,0,0,0],[])]);ok(PL[0].P.ocBuf.slice(-1)[0]==='A+'&&PL[0].P.ocSt===1,'quick R1 release keeps sharp inside the grace window: '+PL[0].P.ocBuf.join()+' st '+PL[0].P.ocSt);fr(8);
 }
 // pause by touch + menu taps
 ptr('pointerdown',12,W-30,30);fr(2);ptr('pointerup',12,W-30,30);fr(2);ok(state==='pause','touch pause');
 const dif0=difI;ptr('pointerdown',13,600,170+1*34);ptr('pointerup',13,600,170+1*34);fr(2);ok(difI!==dif0,'tap changes difficulty');
 ptr('pointerdown',14,400,170+4*34);ptr('pointerup',14,400,170+4*34);fr(2);ok(touchMode!=='auto','tap changes touch mode');touchMode='auto';
 ptr('pointerdown',15,400,170+0*34);ptr('pointerup',15,400,170+0*34);fr(2);ok(state==='play','tap resume');
 // title + over taps
 reset();state='title';TS2.t=1;TS2.cur=0;fr(2);ptr('pointerdown',16,480,252);fr(2);ok(state==='play','tap starts game');
 PL[0].P.hp=0;PL[0].P.dead=1;fr(3);state='over';overT=2;fr(1);ptr('pointerdown',17,480,300);fr(3);ok(state==='play','tap restarts after death');
 // ===== 8. right-stick setup (calibration) with a weird controller
 fr(2,()=>[pad(0,[9])]);fr(1);ok(state==='pause','pause');pI=5;fr(2,()=>[pad(0,[0])]);fr(1);ok(CALIB,'setup opens');
 const wid={id:'Odd Pad (Vendor: 1234)',mapping:''};const rest=[0,0,0,0,0,0,-1,-1];
 fr(3,()=>[pad(0,[],rest.slice(),wid)]);
 fr(12,()=>[pad(0,[],[0,0,0,0,-.95,0,-1,-1],wid)]);ok(CALIB.step===1,'calibration sees stick up on axis 4');
 fr(3,()=>[pad(0,[],rest.slice(),wid)]);fr(12,()=>[pad(0,[],[0,0,0,.95,0,0,-1,-1],wid)]);ok(CALIB.step===2,'calibration sees stick right on axis 3');
 ok(CAL['Odd Pad (Vendor: 1234)']&&CAL['Odd Pad (Vendor: 1234)'].xi===3&&CAL['Odd Pad (Vendor: 1234)'].yi===4,'calibration saved');
 fr(2,()=>[pad(0,[9],rest.slice(),wid)]);fr(2);ok(!CALIB,'setup closed');
 // after calibration the odd pad plays C notes
 if(state==='pause'){fr(2,()=>[pad(0,[9],rest.slice(),wid)]);fr(2)}
 ok(state==='play','back in game');let tr2=0;while(!PL[0].WP.oc&&tr2++<8){fr(2,()=>[pad(0,[4],rest.slice(),wid)]);fr(2,()=>[pad(0,[],rest.slice(),wid)])}
 PL[0].P.ocBuf.length=0;fr(5,()=>[pad(0,[],[0,0,0,0,-.9,0,-1,-1],wid)]);fr(3,()=>[pad(0,[],rest.slice(),wid)]);fr(5,()=>[pad(0,[],[0,0,0,.9,0,0,-1,-1],wid)]);
 ok(PL[0].P.ocBuf.join()==='U,R','odd pad plays C-up and C-right after setup: '+PL[0].P.ocBuf.join());
 // ===== 9. two players, difficulty, pause, long random run
 fr(3,()=>[pad(0,[]),pad(1,[0])]);fr(2);ok(PL.length===2,'p2 joins');
 for(let k=0;k<500;k++){fr(1,()=>[pad(0,k%7==0?[3]:[2],[Math.sin(k/20),Math.cos(k/25),0,0]),pad(1,k%5==0?[3,5]:[2],[-Math.sin(k/22),Math.sin(k/17),0,0])])}
 for(const tier of[1,2,3]){const br=world.flat().find(r=>r.type==='boss'&&r.tier===tier);enterRoomFor(PL[0],br);enterRoomFor(PL[1],br);for(let k=0;k<400;k++)fr(1,()=>[pad(0,k%3==0?[3]:[2],[Math.sin(k/20),Math.cos(k/25),0,0]),pad(1,k%4==0?[2]:[])])}
 difI=3;DIF=DIFS[3];reset();state='play';fr(500,()=>[pad(0,[3,2],[Math.sin(t/300),0,0,0])]);
 return log.join(' ; ')+' ; final state='+state;
};`;
vm.runInContext(code+test,sandbox,{filename:'game.js'});
try{console.log(sandbox.__run())}catch(e){console.log('ERR',e.stack.split('\n').slice(0,8).join('\n'))}
