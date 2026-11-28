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
 const q=PL[0];
 const setRoom=()=>{useR(q.room);enemies.length=0;q.room.cleared=1;flushR()};
 const addImps=(n,dx)=>{useR(q.room);enemies.length=0;for(let i=0;i<n;i++){const e=mk('imp',q.P.x+(dx||90)+i*40,q.P.y+(i%2?50:-40),0);e.st='chase';e.hp=e.mx=60;enemies.push(e)}flushR()};
 const wtypes=['Sword','Greatsword','Twin Blades','Spear','Scythe'];
 // ===== 1. every weapon: 3-step combo on the ground and in the air hits, never throws, never makes bad numbers
 for(const wt of wtypes){
  q.WP=Object.assign({},START,{t:wt,name:wt});const base=WT.find(w=>w.t===wt);Object.assign(q.WP,base);
  for(const air of[0,1]){
   setRoom();q.P.hp=q.P.max=12;q.P.x=480;q.P.y=300;q.P.z=0;q.P.vz=0;addImps(3,70);
   const hp0=enemies.map(e=>e.hp);
   if(air){fr(2,()=>[pad(0,[0])]);fr(6)}
   const steps=[];for(let i=0;i<7;i++){fr(1,()=>[pad(0,[3])]);steps.push(q.P.step);fr(14);}
   ok(enemies.some((e,i)=>e.hp<hp0[i])||enemies.length<3,wt+(air?' air':' ground')+' combo hits something');
   ok(steps.includes(2),wt+' reaches finisher (steps '+steps.join('')+')');
   fr(40)}
  log.push(wt+' combo ok')}
 // ===== 2. skills per weapon (normal timing and perfect timing), no stuck state
 for(const wt of wtypes){
  q.WP=Object.assign({},START,{t:wt,name:wt},WT.find(w=>w.t===wt));
  for(const k of['st','sh']){
   setRoom();q.P.hp=12;q.P.x=480;q.P.y=300;q.skCd={jc:0,st:0,sh:0};skCd=q.skCd;addImps(2,90);q.P.fx=1;q.P.fy=0;const hp0=enemies.map(e=>e.hp);
   fr(2,()=>[pad(0,k==='st'?[5,1]:[5,3],k==='st'?[0,0,0,0]:[1,0,0,0])]);fr(2,()=>[pad(0,[5])]);
   ok(q.sk&&q.sk.k===k,wt+' '+k+' starts');fr(80);ok(!q.sk,wt+' '+k+' ends');
   ok(enemies.some((e,i)=>e.hp<hp0[i])||enemies.length<2,wt+' '+k+' damages')}
  // small rift cut
  setRoom();q.skCd={jc:0,st:0,sh:0};addImps(2,100);const hpa=enemies.map(e=>e.hp);fr(2,()=>[pad(0,[5,3],[-1,0,0,0])]);fr(2,()=>[pad(0,[5])]);ok(q.sk&&q.sk.k==='jc',wt+' jc starts');fr(60);ok(!q.sk,wt+' small rift ends');
  ok(enemies.some((e,i)=>e.hp<hpa[i]),wt+' small rift damages');
  // perfect rift cut: press the skill again inside the window (sk.t .3-.42)
  setRoom();q.skCd={jc:0,st:0,sh:0};q.P.x=300;q.P.y=300;addImps(3,110);const hpb=enemies.map(e=>e.hp),x0=q.P.x;
  fr(2,()=>[pad(0,[5,3],[-1,0,0,0])]);fr(1,()=>[pad(0,[5])]);let jt=0;while(q.sk&&q.sk.t<.33&&jt++<60)fr(1,()=>[pad(0,[5])]);
  fr(2,()=>[pad(0,[5,3],[-1,0,0,0])]);fr(1,()=>[pad(0,[5])]);
  ok(q.sk&&q.sk.run,wt+' perfect timing starts the run-through');
  let moved=0,px=q.P.x,py=q.P.y;for(let i=0;i<140&&q.sk;i++){fr(1);moved+=Math.hypot(q.P.x-px,q.P.y-py);px=q.P.x;py=q.P.y}
  ok(!q.sk,wt+' run-through ends');ok(moved>300,wt+' hero actually travelled along the cuts ('+Math.round(moved)+'px)');
  ok(enemies.length<3||enemies.every((e,i)=>e.hp<hpb[i]),wt+' every foe was cut');
  log.push(wt+' skills ok moved '+Math.round(moved))}
 // ===== 3. taunt raises style: keyboard, pad select, touch
 q.WP=Object.assign({},START);setRoom();q.P.x=480;q.P.y=300;q.style=0;style=0;
 fr(2,()=>[pad(0,[8])]);fr(70);use(q);ok(q.style>5||style>5,'pad select taunt raises style: '+q.style+'/'+style);
 flushP();const s1=q.style;
 q.style=0;style=0;fr(70);q.P.tcd=0;q.P.tn=0;
 // keyboard T
 pr.KeyT=1;fr(1);fr(70);
 ok(q.style>5||style>5,'T key taunt raises style: '+q.style+'/'+style);
 // touch button
 q.style=0;style=0;fr(70);q.P.tcd=0;q.P.tn=0;touchSet(true);fr(2);ptr('pointerdown',31,938,340);fr(2);ptr('pointerup',31,938,340);fr(70);
 ok(q.style>5||style>5,'touch taunt raises style: '+q.style+'/'+style);
 log.push('taunt ok');
 // diminishing returns
 q.P.tcd=0;q.P.tn=0;q.style=0;style=0;fr(5);const gains=[];for(let i=0;i<3;i++){const before=q.style;q.P.tcd=0;fr(1,()=>[pad(0,[8])]);fr(70);flushP();gains.push(q.style-before)}
 log.push('taunt gains '+gains.map(g=>g.toFixed(1)).join('/'));
 // ===== 4. two players with different weapons fight and taunt at once, long random run, strict canvas catches NaN
 fr(3,()=>[pad(0,[]),pad(1,[0])]);ok(PL.length===2,'p2 joins');PL[1].WP=Object.assign({},START,{t:'Spear',name:'Spear'},WT.find(w=>w.t==='Spear'));PL[0].WP=Object.assign({},START,{t:'Scythe'},WT.find(w=>w.t==='Scythe'));
 for(let k=0;k<700;k++){fr(1,()=>[pad(0,k%9==0?[3]:k%31==0?[8]:k%47==0?[5,3]:[2],[Math.sin(k/20),Math.cos(k/25),0,0]),pad(1,k%5==0?[3,5]:k%37==0?[0]:[2],[-Math.sin(k/22),Math.sin(k/17),0,0])])}
 log.push('2P random run ok');
 return log.join(' ; ')+' ; final state='+state;
};`;
vm.runInContext(code+test,sandbox,{filename:'game.js'});
try{console.log(sandbox.__run())}catch(e){console.log('ERR',e.stack.split('\n').slice(0,8).join('\n'))}
