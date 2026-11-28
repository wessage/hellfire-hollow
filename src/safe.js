/* ====================================================================
   v11 SAFETY NET - one glitch can never freeze or black out the game again.
   (A single bad number used to make the canvas throw inside the frame
   loop, which stopped the loop for good: black screen, no touch, music
   still playing.)
   ==================================================================== */
const GLT={n:0,t:0,d:0,gx:0,gy:0,toast:0,log:[],burst:[],hard:0};
/* count save()/restore() so a half-drawn frame can be unwound */
{const sv=ctx.save,rs=ctx.restore;ctx.save=function(){GLT.d++;return sv.call(this)};ctx.restore=function(){GLT.d=Math.max(0,GLT.d-1);return rs.call(this)}}
const finiteN=v=>typeof v!=='number'||isFinite(v);
function fixNums(o,def,seen,d){if(!o||typeof o!=='object'||d>3||seen.has(o))return 0;seen.add(o);let n=0;
 for(const k in o){if(k==='room'||k==='B'||k==='o'||k==='tgt'||k==='lock'||k==='e'||k==='WP'||k==='ret'||k==='secRoom')continue;const v=o[k];
  if(typeof v==='number'){if(!isFinite(v)){o[k]=def&&def[k]!==undefined?def[k]:0;n++}}
  else if(v&&typeof v==='object')n+=fixNums(v,null,seen,d+1)}return n}
function dirty(o,seen,d){if(!o||typeof o!=='object'||d>3||seen.has(o))return false;seen.add(o);
 for(const k in o){const v=o[k];if(typeof v==='number'&&!isFinite(v))return true;if(v&&typeof v==='object'&&k!=='room'&&k!=='B'&&k!=='o'&&k!=='tgt'&&k!=='lock'&&k!=='e'&&k!=='WP'&&dirty(v,seen,d+1))return true}return false}
function heal(){
 const cx=(A.x1+A.x2)/2,cy=(A.y1+A.y2)/2;
 for(const q of PL){const p=q.P;
  if(!finiteN(p.x)||!finiteN(p.y)){p.x=GLT.gx||cx;p.y=GLT.gy||cy}
  if(!finiteN(p.z)||!finiteN(p.vz)){p.z=0;p.vz=0}
  if(p.rg&&dirty(p.rg,new Set(),0))p.rg=undefined;
  fixNums(p,{x:p.x,y:p.y},new Set(),0);fixNums(q,null,new Set(),0);q.cam=null;
  if(typeof p.inv!=='number'||!isFinite(p.inv))p.inv=0}
 /* drop effects/enemies/bullets that carry a bad number, in every room a hero stands in */
 const rooms=new Set(PL.map(q=>q.room));
 for(const R of rooms){if(!R)continue;if(!R.B)continue;const b=R.B,live=(R===curR);
  for(const nm of['enemies','ebul','pbul','parts','drops','fts','cuts','rings','trail','ghosts']){
   const arr=live?globalThis[nm]||eval(nm):b[nm];if(!arr)continue;
   for(let i=arr.length-1;i>=0;i--)if(dirty(arr[i],new Set(),0))arr.splice(i,1)}}
 if(!finiteN(shake))shake=0;if(!finiteN(hitstop))hitstop=0;if(!finiteN(flash))flash=0;if(!finiteN(invT))invT=0;if(!finiteN(fade))fade=0;if(!finiteN(CAMX))CAMX=cx;}
function glitch(where,e){
 GLT.n++;const now=performance.now();GLT.burst=GLT.burst.filter(t=>now-t<4000);GLT.burst.push(now);
 const msg=where+': '+(e&&e.message?e.message:String(e))+' @ '+String((e&&e.stack||'').split('\n')[1]||'').trim().slice(0,90);
 const fresh=msg!==GLT.last;GLT.last=msg;if(fresh){GLT.log.unshift(msg);GLT.log.length=Math.min(GLT.log.length,5)}GLT.toast=6;GLT.where=where;
 try{localStorage.setItem('hh_glitch',JSON.stringify({n:GLT.n,log:GLT.log,when:new Date().toISOString()}))}catch(_){}
 /* many glitches in a few seconds: stop whatever is stuck */
 if(GLT.burst.length>=8){GLT.burst.length=0;GLT.hard++;
  try{for(const q of PL){q.sk=null;q.P.sk=null;q.P.hq=[];q.P.swing=0;q.P.dashT=0;q.P.tauntT=0;q.P.lock=null}sk=null;
   for(const nm of['enemies','ebul','pbul','parts','cuts','rings','trail','ghosts','fts'])try{eval(nm).length=0}catch(_){}hitstop=0;flash=0;invT=0;fade=0}catch(_){}
  }}
{const _st=step;step=function(dt){try{if(!(dt>=0))dt=0;_st(dt);if(fade>1)fade=1;
  const p=PL[0]&&PL[0].P;if(p&&isFinite(p.x+p.y)){GLT.gx=p.x;GLT.gy=p.y}
  for(const q of PL)if(!finiteN(q.P.x)||!finiteN(q.P.y)||!finiteN(q.P.z)||!finiteN(q.cam)){heal();break}
  if((GLT.t=(GLT.t+1)%20)===0){let bad=false;
   for(const q of PL){if(!finiteN(q.P.x)||!finiteN(q.P.y)||!finiteN(q.P.z)||!finiteN(q.cam)){bad=true;break}
    const b=q.room&&q.room.B;if(b)for(const nm of['enemies','ebul','pbul','drops']){const a=b[nm];if(a)for(let i=0;i<a.length;i++){const o=a[i];if(!finiteN(o.x)||!finiteN(o.y)||!finiteN(o.hp)||!finiteN(o.z)){bad=true;break}}if(bad)break}
    if(bad)break}
   if(bad)heal()}}
 catch(e){glitch('update',e);try{heal()}catch(_){}}}}
{const _rn=render;render=function(){
 const d0=GLT.d;
 try{if(ctx.isContextLost&&ctx.isContextLost())return;for(const q of PL)if(!finiteN(q.cam))q.cam=null;_rn()}
 catch(e){glitch('draw',e);try{while(GLT.d>d0)ctx.restore();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';ctx.shadowBlur=0;
   try{flushP()}catch(_){}try{flushR()}catch(_){}heal();_rn()}
  catch(e2){try{while(GLT.d>d0)ctx.restore();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.fillStyle='#0b0508';ctx.fillRect(0,0,W,H);T('Recovering...',W/2,H/2,22,'#ffd0d8')}catch(_){}}}
 if(GLT.toast>0){GLT.toast-=1/60;try{ctx.save();ctx.globalAlpha=Math.min(1,GLT.toast);T('Fixed a glitch ('+(GLT.where||'?')+'). Details: pause menu',10,H-8,12,'#ffd0d8','left');ctx.restore()}catch(_){}}}}
{const _fr=frame;frame=function(now){window.__hhBeat=(window.__hhBeat||0)+1;try{_fr(now)}catch(e){glitch('frame',e);try{heal()}catch(_){}try{requestAnimationFrame(frame)}catch(_){}}}}
/* a hidden/backgrounded app pauses instead of running blind */
try{document.addEventListener('visibilitychange',()=>{if(document.hidden&&state==='play')state='pause'})}catch(_){}
/* the Android app calls this when it comes back to the front */
window.__hhResume=function(){try{if(AC&&AC.state==='suspended')AC.resume()}catch(_){}last=performance.now();for(const k in keys)keys[k]=false};
/* errors from timers (music etc.) are logged but never stop anything */
try{addEventListener('error',e=>{GLT.last='window: '+(e&&e.message);try{localStorage.setItem('hh_glitch',JSON.stringify({n:++GLT.n,log:[GLT.last],when:new Date().toISOString()}))}catch(_){}})}catch(_){}
/* pause screen shows the last glitch (so it can be reported) */
{const _rp=render;render=function(){_rp();if(state==='pause'&&GLT.last){try{ctx.save();ctx.globalAlpha=.8;T('last glitch: '+GLT.last.slice(0,110),W/2,H-6,9,'#8a7a80');ctx.restore()}catch(_){}}}}

/* every drawing piece is guarded on its own: if one object fails to draw, only that object is skipped
   (the rest of the frame still draws) and its name goes in the glitch log */
function guardDraw(names){for(const n of names){const f=window[n];if(typeof f!=='function'||f.__g)continue;
 const g=function(){const d0=GLT.d;try{return f.apply(this,arguments)}catch(e){try{while(GLT.d>d0)ctx.restore();ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';ctx.shadowBlur=0}catch(_){}glitch(n,e);if(GLT.hf!==time){GLT.hf=time;try{heal()}catch(_){}}}};g.__g=1;window[n]=g}}
guardDraw(['drawEnemy','drawPlayer','drawPlat','drawChest','drawTablet','drawPortal','drawFX','drawSwing','drawTrail','drawHz','drawHzAir','drawBG','drawAmbient','drawTorches','drawDoors','drawDrop','drawLock','drawJC','hudP','drawMini','bossExtra','drawTut','lighting','drawPlatShadows','drawPauseExtra','drawHeroCreator','drawRibbon']);
/* the title screen shows the last glitch so it can be read and reported */
{const _rt=render;render=function(){_rt();if(state==='title'){let g=null;try{g=JSON.parse(localStorage.getItem('hh_glitch')||'null')}catch(_){}
 if(g&&g.log&&g.log[0]){try{ctx.save();ctx.globalAlpha=.85;T('Last glitch: '+String(g.log[0]).slice(0,120),W/2,H-10,10,'#c9a0aa');ctx.restore()}catch(_){}}}}}
