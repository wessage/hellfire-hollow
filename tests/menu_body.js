 state='title';TS2.t=1;COMP.off=true;/*INTROSKIP*/if(typeof SOLAI!=="undefined")SOLAI.on=false;
 const ID='Wireless Controller (STANDARD GAMEPAD Vendor: 054c)';
 const pad=(i,btn,ax)=>({index:i,connected:true,id:ID,mapping:'standard',axes:ax||[0,0,0,0],buttons:Array.from({length:17},(_,n)=>({pressed:btn.includes(n)}))});
 let t=0;const fr=(n,f)=>{for(let i=0;i<n;i++){t+=16.7;globalThis.__gp=f?f(i):[pad(0,[])];frame(t)}};
 const ok=(c,m)=>{if(!c)throw new Error('FAIL: '+m)};const log=[];const tap=(b,ax)=>{fr(2,()=>[pad(0,b,ax)]);fr(2)};
 fr(3);fr(2,()=>[pad(0,[0])]);fr(3);ok(state==='play','play');
 const q=PL[0];
 /* 1. lock-on with no enemies keeps facing */
 useR(q.room);enemies.length=0;q.room.cleared=1;flushR();q.P.fx=1;q.P.fy=0;
 let same=true;for(let k=0;k<60;k++){fr(1,()=>[pad(0,[5],[Math.cos(k/7),Math.sin(k/7),0,0])]);if(Math.abs(q.P.fx-1)>.01)same=false}
 const moved=q.P.x;ok(same,'facing held while lock is held (fx '+q.P.fx.toFixed(2)+')');
 q.skCd={jc:0,st:0,sh:0};fr(2,()=>[pad(0,[5,3],[-1,0,0,0])]);fr(1,()=>[pad(0,[5])]);ok(q.sk&&q.sk.k==='jc','rift cut with lock and stick back, no enemy');fr(60);
 log.push('lock-on facing ok');
 /* 2. open and turn the menu */
 tap([12]);fr(12);ok(state==='menu','dpad up opens menu');const p0=MENU.page;tap([5]);fr(30);ok(MENU.page===(p0+1)%4,'R1 turns page '+p0+'->'+MENU.page);tap([],[1,0,0,0]);fr(30);ok(MENU.page===(p0+2)%4,'stick right turns');tap([1]);ok(!!SAVE.ui,'circle asks to save');fr(12);tap([1]);ok(!SAVE.ui,'circle cancels save');tap([9]);ok(state==='play','options closes');
 log.push('menu open/turn/close ok');
 /* 3. shop at the statue */
 const st=q.room.plats.find(p=>p.statue);ok(st,'statue in first room');use(q);P.x=st.x+st.w/2;P.y=st.y+st.d+30;orbs=5000;flushP();
 tap([12]);fr(12);ok(state==='menu'&&MENU.page===2,'menu opens on SHOP next to statue');
 for(let i=0;i<4;i++){MENU.cur[2]=i;tap([0])}
 ok(['stg','hb','ms','ss'].every(id=>PROG.own.includes(id)),'bought 4 skills: '+PROG.own.join(','));
 MENU.cur[2]=4;const mx0=q.P.max;tap([0]);ok(q.P.max===mx0+2,'heart bought '+mx0+'->'+q.P.max);
 MENU.cur[2]=8;const n0=q.inv.length;tap([0]);ok(q.inv.length===n0+1&&q.inv[q.inv.length-1].r===3,'legendary bought');
 log.push('shop ok, orbs left '+q.orbs);
 /* 4. equip each new skill in the BACK slot and use it */
 for(const id of['stg','hb','ms','ss']){
  MENU.page=1;MENU.pick=-1;MENU.cur[1]=0;tap([0]);ok(MENU.pick===0,'slot picked');MENU.cur[1]=PROG.own.indexOf(id);tap([0]);ok(PROG.slot.jc===id,'equipped '+id);
  tap([9]);ok(state==='play','closed');
  useR(q.room);enemies.length=0;for(let i=0;i<3;i++){const e=mk('imp',q.P.x+70+i*30,q.P.y+(i-1)*30,0);e.st='chase';e.tm=0;e.hp=e.mx=50;enemies.push(e)}flushR();
  q.P.fx=1;q.P.fy=0;q.skCd={jc:0,st:0,sh:0};const hp0=[50,50,50];
  fr(2,()=>[pad(0,[5,3],[-1,0,0,0])]);fr(1,()=>[pad(0,[5])]);ok(q.sk&&q.sk.k===id,id+' starts ('+(q.sk&&q.sk.k)+')');
  let k=0;while(q.sk&&k++<200)fr(1);ok(!q.sk,id+' ends');fr(30);
  useR(q.room);const hurt=enemies.filter(e=>e.hp<50).length+(3-enemies.length);flushR();ok(hurt>0,id+' damaged something');
  ok(isFinite(q.P.x+q.P.y+q.P.z),id+' finite');ok(q.P.z<5,id+' back on ground z='+q.P.z.toFixed(1));
  tap([12]);fr(12);}
 /* 5. empty slot does nothing */
 MENU.page=1;MENU.pick=-1;MENU.cur[1]=0;tap([0]);MENU.cur[1]=PROG.own.length;tap([0]);ok(PROG.slot.jc===null,'slot emptied');tap([9]);
 q.skCd={jc:0,st:0,sh:0};fr(2,()=>[pad(0,[5,3],[-1,0,0,0])]);fr(1,()=>[pad(0,[5])]);ok(!q.sk||q.sk.k!=='jc','empty slot starts nothing');
 PROG.slot.jc='jc';
 log.push('skills ok');
 return log.join(' ; ')+' ; glitches '+GLT.n;
