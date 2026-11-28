 state='title';TS2.t=1;COMP.off=true;/*INTROSKIP*/if(typeof SOLAI!=="undefined")SOLAI.on=false;

 const ID='Wireless Controller (STANDARD GAMEPAD Vendor: 054c)';
 const pad=(i,btn,ax)=>({index:i,connected:true,id:ID,mapping:'standard',axes:ax||[0,0,0,0],buttons:Array.from({length:17},(_,n)=>({pressed:btn.includes(n)}))});
 let t=0;const fr=(n,f)=>{for(let i=0;i<n;i++){t+=16.7;globalThis.__gp=f?f(i):[pad(0,[])];frame(t)}};
 const ok=(c,m)=>{if(!c)throw new Error('FAIL: '+m)};const log=[];
 fr(3);ok(state==='title','title');
 /* pad triangle on the title opens the tutorial */
 fr(2,()=>[pad(0,[3])]);fr(2);ok(TUT.on&&state==='play','tutorial starts from the title with the pad: '+state+' '+TUT.on);
 const q=PL[0];ok(q.room.tut,'practice room');
 const prog=[];let idx=0;const step=(name,f,n)=>{const my=idx++;let k=0;while(TUT.i<=my&&!TUT.done&&k++<(n||400))f(k);if(TUT.i<=my&&!TUT.done)throw new Error('FAIL: step '+name+' did not complete (stuck at '+TUT.i+' '+TS[TUT.i].ti+')');if(TUT.i===my+1)fr(70);prog.push(name)};
 /* 1 move */
 step('move',k=>fr(1,()=>[pad(0,[],[k%120<60?1:-1,0,0,0])]),600);
 step('jump',k=>fr(1,()=>[pad(0,k%50<3?[0]:[])]),200);
 step('double jump',k=>fr(1,()=>[pad(0,k%40<2||(k%40>10&&k%40<13)?[0]:[])]),300);
 step('dash',k=>fr(1,()=>[pad(0,k%40<2?[1]:[],[1,0,0,0])]),200);
 /* fight steps: face enemies */
 const near=()=>{useR(q.room);const e=enemies.filter(o=>!o.dead)[0];flushR();return e};
 step('sword',k=>{const e=near();use(q);if(e){P.x=e.x-50;P.y=e.y;P.fx=1;P.fy=0}flushP();fr(1,()=>[pad(0,k%16<2?[3]:[])])},900);
 step('combo',k=>{const e=near();use(q);if(e){P.x=e.x-50;P.y=e.y;P.fx=1;P.fy=0}flushP();fr(1,()=>[pad(0,k%14<2?[3]:[])])},900);
 step('air attack',k=>{const e=near();use(q);if(e&&P.z<5){P.x=e.x-60;P.y=e.y;P.fx=1;P.fy=0}flushP();fr(1,()=>[pad(0,k%60<2?[0]:(k%60>12&&k%60<14)?[3]:[])])},1200);
 step('gun',k=>fr(1,()=>[pad(0,[2])]),400);
 step('lock',k=>{const e=near();use(q);if(e){P.x=e.x-90;P.y=e.y}flushP();fr(1,()=>[pad(0,[5])])},400);
 step('rush',k=>{const e=near();use(q);if(e){P.x=e.x-120;P.y=e.y;P.fx=1;P.fy=0}P.hp=P.max;skCd.st=0;flushP();fr(1,()=>[pad(0,k%30<2?[5,1]:[5])])},600);
 step('storm',k=>{const e=near();use(q);if(e){P.x=e.x-80;P.y=e.y;P.fx=1;P.fy=0}skCd.sh=0;flushP();fr(1,()=>[pad(0,k%40<3?[5,3]:[5],[1,0,0,0])])},600);
 step('rift',k=>{const e=near();use(q);if(e){P.x=e.x-80;P.y=e.y;P.fx=1;P.fy=0}skCd.jc=0;flushP();fr(1,()=>[pad(0,k%40<3?[5,3]:[5],[-1,0,0,0])])},600);
 /* perfect rift: wait the window */
 step('perfect rift',k=>{const e=near();use(q);if(!q.sk&&e){P.x=e.x-80;P.y=e.y;P.fx=1;P.fy=0;skCd.jc=0}const s=q.sk;flushP();
   if(!s)fr(1,()=>[pad(0,[5,3],[-1,0,0,0])]);else if(s.k==='jc'&&s.t>.33&&s.t<.42)fr(1,()=>[pad(0,[5,3],[-1,0,0,0])]);else fr(1,()=>[pad(0,[5])])},1500);
 step('taunt',k=>fr(1,()=>[pad(0,k<3?[8]:[])]),400);
 step('weapons',k=>fr(1,()=>[pad(0,k<3?[4]:[])]),400);
 step('ocarina',k=>fr(1,()=>[pad(0,k%10<2&&!PL[0].WP.oc?[4]:[])]),400);
 step('notes',k=>fr(1,()=>[pad(0,k%12<3?[0]:[])]),400);
 const SONGB={A:0,R:15,L:14,U:12,D:13};
 step('tune door',k=>{const t=PL[0].room.tablet;const song=t?t.song:['A'];const i=Math.floor(k/14)%song.length;fr(1,()=>[pad(0,k%14<4?[SONGB[song[i]]]:[])])},800);
 step('portal',k=>{const t=PL[0].room.tablet,p=PL[0].P;if(PL[0].WP.oc){fr(1,()=>[pad(0,k%10<2?[4]:[])]);return}const dx=t.px-p.x,dy=t.py-p.y,d=Math.hypot(dx,dy)||1;fr(1,()=>[pad(0,[],[dx/d,dy/d,0,0])])},900);
 step('menu',k=>{if(state==='menu'){fr(1,()=>[pad(0,k%6<2?[9]:[])]);return}fr(1,()=>[pad(0,k%20<2?[12]:[])])},600);
 ok(TUT.done,'tutorial done flag');
 fr(90);
 fr(2,()=>[pad(0,[0])]);fr(3);ok(state==='title'&&!TUT.on,'returns to title: '+state+' '+TUT.on);
 /* the skip key completes any step; pause item opens the tutorial too */
 fr(2,()=>[pad(0,[])]);fr(2,()=>[pad(0,[0])]);fr(3);ok(state==='play','start a normal run');
 pauseAct(8);ok(TUT.on&&state==='play','pause menu tutorial item');
 const i0=TUT.i;TUT.skip=true;fr(70);ok(TUT.i>i0,'skip works');
 /* quit to title clears tutorial */
 pauseAct(7);ok(!TUT.on&&state==='title','quit clears tutorial');
 /* heroes cannot die in the tutorial */
 startTutorial();fr(30);use(PL[0]);P.hp=1;flushP();fr(60);ok(PL[0].P.hp>=PL[0].P.max-1,'hp refills');
 log.push('steps '+prog.length+' ok: '+prog.join(','));
 return log.join(' ; ')+' ; final state='+state;
