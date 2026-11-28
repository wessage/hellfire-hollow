 state='title';TS2.t=1;COMP.off=true;/*INTROSKIP*/if(typeof SOLAI!=="undefined")SOLAI.on=false;
 const ID='Wireless Controller (STANDARD GAMEPAD Vendor: 054c)';
 const pad=(i,btn,ax)=>({index:i,connected:true,id:ID,mapping:'standard',axes:ax||[0,0,0,0],buttons:Array.from({length:17},(_,n)=>({pressed:btn.includes(n)}))});
 let t=0;const fr=(n,f)=>{for(let i=0;i<n;i++){t+=16.7;globalThis.__gp=f?f(i):[pad(0,[])];frame(t)}};
 const ok=(c,m)=>{if(!c)throw new Error('FAIL: '+m)};const log=[];
 fr(3);fr(2,()=>[pad(0,[0])]);fr(3);ok(state==='play','play');
 const q=PL[0];
 /* 1. a NaN position: the hero comes back, camera stays finite, no exception reaches the caller */
 q.P.x=NaN;fr(5);ok(isFinite(q.P.x)&&isFinite(q.P.y),'position healed '+q.P.x);ok(isFinite(CAMX),'camera finite');
 log.push('NaN position healed');
 /* 2. a NaN camera that used to latch forever */
 q.cam=NaN;fr(5);ok(isFinite(q.cam)||q.cam==null,'cam healed');log.push('NaN camera healed');
 /* 3. the draw code throws for a while: the loop keeps running and the game keeps updating */
 const _bg=drawBG;let thrown=0;drawBG=function(){thrown++;if(thrown<=10)throw new Error('boom '+thrown);return _bg.apply(this,arguments)};
 const x0=t;const px=q.P.x;fr(40,()=>[pad(0,[],[1,0,0,0])]);
 ok(GLT.n>=5,'glitches counted '+GLT.n);ok(q.P.x>px+30,'hero kept moving during draw errors '+(q.P.x-px));log.push('draw errors survived: '+GLT.n);
 drawBG=_bg;
 /* 4. update throws: still survives */
 const _ps=player;let th2=0;player=function(){th2++;if(th2<=6)throw new Error('upd boom');return _ps.apply(this,arguments)};fr(30);player=_ps;ok(th2>6,'player called again');log.push('update errors survived');
 /* 5. many errors in a row ends in a clean reset, not a freeze */
 const _bg2=drawBG;drawBG=function(){throw new Error('always')};fr(200);drawBG=_bg2;fr(10);log.push('persistent draw error ok, state='+state);
 /* 6. bad enemy: removed instead of poisoning the frame */
 if(state==='title'){fr(2,()=>[pad(0,[0])]);fr(3)}
 useR(PL[0].room);enemies.push(Object.assign(mk('imp',500,300,0),{x:NaN}));flushR();fr(25);useR(PL[0].room);ok(enemies.every(e=>isFinite(e.x)),'bad enemy removed');flushR();log.push('bad enemy removed');
 return log.join(' ; ')+' ; final state='+state+' glitches='+GLT.n;
