const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const pg=await b.newPage({viewport:{width:960,height:540}});const errs=[];pg.on('pageerror',e=>errs.push(e.message));
 await pg.goto('file:///home/claude/v10/hellfire-v11.html');await pg.waitForTimeout(300);
 const out=await pg.evaluate(()=>{window.requestAnimationFrame=()=>0;let t=performance.now();state='title';TS2.t=1;COMP.off=true;tAct(0,1);const L=[];
  const run=n=>{for(let i=0;i<n;i++){t+=16.7;PL[0].P.hp=PL[0].P.max;PL[0].P.inv=1;frame(t)}};run(30);
  const flags=()=>{let n=0,sec=0;for(const row of world)for(const r of row)if(r.secRoom){sec++;if(r.secRoom.vesper)n++}return n+'/'+sec};
  L.push('realm1 vesper rooms '+flags());
  // realm 1 secret boss room gives a normal guardian
  let S=null,H=null;for(const row of world)for(const r of row)if(r.secRoom&&!S){S=r.secRoom;H=r}
  if(S){S.type='boss';S.cleared=0;enterRoomFor(PL[0],S);flushP();run(5);L.push('realm1 secret enemies '+JSON.stringify(S.B.enemies.map(e=>e.t)));}
  for(let k=0;k<6;k++){realm=3;newRealm();L.push('realm3 try'+k+' vesper rooms '+flags())}
  let V=null;for(const row of world)for(const r of row)if(r.secRoom&&r.secRoom.vesper)V=r.secRoom;
  enterRoomFor(PL[0],V);flushP();if(PL[1])enterRoomFor(PL[1],V);flushP();run(60);L.push('vesper room enemies '+JSON.stringify(V.B.enemies.map(e=>e.t))+' VES.e ok '+(VES.e&&V.B.enemies.includes(VES.e)));
  // simulate the room being rebuilt: must be Vesper again, never a normal guardian
  const back=V.ret;enterRoomFor(PL[0],back);flushP();if(PL[1]){enterRoomFor(PL[1],back);flushP()}run(30);L.push('after leaving: VES.e='+(VES.e?'set':'null')+' V.B='+(V.B?'kept':'null'));
  enterRoomFor(PL[0],V);flushP();run(60);L.push('re-enter enemies '+JSON.stringify(V.B.enemies.map(e=>e.t)));
  // beat him: other tune doors give normal guardians from now on, his room stays empty
  const ve=V.B.enemies.find(e=>e.t==='vesper');useR(V);use(PL[0]);dmg(ve,99999,1,0,10);flushP();flushR();run(60*16);
  L.push('beat='+PROG.vesperBeat+' inv has Duskfang='+PL[0].inv.some(w=>/Duskfang/.test(w.name)));
  realm=3;newRealm();L.push('after beat, vesper rooms '+flags());
  return L});
 console.log(out.join('\n'),errs);await b.close()})();
