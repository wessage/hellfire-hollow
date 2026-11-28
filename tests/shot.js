// usage: node shot.js <html> <outprefix> [seconds]
const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const pg=await b.newPage({viewport:{width:960,height:540}});const errs=[];pg.on('pageerror',e=>errs.push(e.message));
 await pg.goto('file://'+require('path').resolve(process.argv[2]));await pg.waitForTimeout(300);
 const out=process.argv[3],SEC=+(process.argv[4]||20);
 await pg.evaluate(()=>{window.__raf=window.requestAnimationFrame;window.requestAnimationFrame=()=>0;state='title';TS2.t=1;COMP.off=true;tAct(0,1);window.__t=performance.now()});
 for(let s=0;s<SEC;s++){
  const info=await pg.evaluate(()=>{for(let f=0;f<60;f++){window.__t+=16.7;const q=PL[0];q.P.hp=Math.max(q.P.hp,3);frame(window.__t)}return {st:state,room:PL[0].room&&PL[0].room.x+','+PL[0].room.y,en:enemies.length,gl:GLT.n,last:GLT.last||''}});
  if(s%4===3){await pg.screenshot({path:out+'_'+s+'.png'});console.log(s,JSON.stringify(info))}}
 console.log('errs',errs.slice(0,5));await b.close()})();
