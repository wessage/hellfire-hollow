const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const pg=await b.newPage({viewport:{width:960,height:540}});const errs=[];pg.on('pageerror',e=>errs.push(e.message));
 await pg.goto('file:///home/claude/v10/hellfire-v11.html');await pg.waitForTimeout(300);
 const res=await pg.evaluate(async()=>{window.requestAnimationFrame=()=>0;let t=performance.now();state='title';TS2.t=1;COMP.off=true;tAct(0,1);
  const run=n=>{for(let i=0;i<n;i++){t+=16.7;PL[0].P.hp=PL[0].P.max;PL[0].P.inv=1;frame(t)}};run(30);
  const out=[];const kinds=['stairs','zig','switch','chain','pillars','bridge','lift'];
  for(let trial=0;trial<21;trial++){const kind=kinds[trial%kinds.length];const q=PL[0],s=PL[1];
   let R=null;for(const row of world)for(const r of row)if(r&&r.type==='fight'&&r!==q.room&&r!==s.room)R=R||r;
   R.cleared=1;R.chestObj=null;R.secretObj=null;R.tablet=null;R.plats=[];
   let S=null;for(let k=0;k<20&&!S;k++){Math.random();S=(()=>{for(let tr=0;tr<30;tr++){const X=mkStruct(kind);if(X)return X}})();}
   const ox=A.x1+300,oy=A.y1+60;S.plats.forEach(p=>{p.x+=ox;p.y+=oy;if(p.mv){p.mv.x0+=ox;p.mv.y0+=oy}});R.plats=S.plats;
   enterRoomFor(q,R);flushP();enterRoomFor(s,R);flushP();useR(R);enemies.length=0;flushR();
   const top=S.top;q.P.x=top.x+top.w/2;q.P.y=top.y+top.d/2;q.P.z=top.h;q.P.vz=0;
   s.P.x=A.x1+60;s.P.y=A.y2-60;s.P.z=0;s.P.vz=0;SOLAI.m='buddy';SOLAI.modeT=999;SOLAI.air=null;SOLAI.wd=0;
   let ok=-1,maxZ=0;for(let f=0;f<60*20;f++){run(1);q.P.x=top.x+top.w/2;q.P.y=top.y+top.d/2;if(q.P.z<top.h-2){q.P.z=top.h;q.P.vz=0}maxZ=Math.max(maxZ,s.P.z);
    if(s.room===R&&Math.abs(s.P.z-top.h)<3&&s.P.vz===0){ok=f;break}}
   out.push(kind+' top='+top.h+' '+(ok>=0?'OK '+(ok/60).toFixed(1)+'s':'FAIL maxZ='+Math.round(maxZ)+' room='+(s.room===R)))}
  return out});
 console.log(res.join('\n'));console.log('errs',errs.slice(0,5));await b.close()})();
