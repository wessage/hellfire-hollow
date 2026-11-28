const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const pg=await b.newPage({viewport:{width:960,height:540}});const errs=[];pg.on('pageerror',e=>errs.push(e.message));
 await pg.goto('file:///home/claude/v10/hellfire-v11.html');await pg.waitForTimeout(300);
 const SEC=+(process.argv[2]||240);
 const res=await pg.evaluate(async(SEC)=>{window.requestAnimationFrame=()=>0;let t=performance.now();state='title';TS2.t=1;COMP.off=true;tAct(0,1);const B=[];const _b=bubble;bubble=function(i,x,d){if(i===1)B.push(Math.round(time)+'s '+x);return _b(i,x,d)};
  const rooms=new Set(),trail=[];let last=null,deaths=0,wd=false,inBlock=0,frames=0;
  for(let f=0;f<60*SEC;f++){t+=16.7;const q=PL[0];q.P.hp=q.P.max;q.P.inv=1;frame(t);const s=PL[1];if(!s)continue;frames++;
   if(s.room!==last){last=s.room;rooms.add(s.room.x+','+s.room.y);trail.push(Math.round(time)+'s '+s.room.x+','+s.room.y+(s.room.cleared?'c':''))}
   if(s.P.dead&&!wd)deaths++;wd=s.P.dead;
   if(!s.P.dead)for(const p of s.room.plats||[]){if(p.ow||s.P.z>=p.h-8)continue;if(s.P.x>p.x+3&&s.P.x<p.x+p.w-3&&s.P.y>p.y+3&&s.P.y<p.y+p.d-3){inBlock++;break}}}
  let cl=0;for(const row of world)for(const r of row)if(r.cleared)cl++;
  return{rooms:rooms.size,cleared:cl,kills:PL[1].kills,deaths,inBlock,frames,hp:PL[1].P.hp+'/'+PL[1].P.max,inv:PL[1].inv.map(w=>w.name),trail,B,gl:GLT.n||0}},SEC);
 console.log(JSON.stringify(res,null,1));console.log('errs',errs.slice(0,5));await b.close()})();
