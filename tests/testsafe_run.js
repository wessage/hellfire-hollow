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


const body=fs.readFileSync('safe_body.js','utf8');
vm.runInContext(code+';globalThis.__run=function(){'+body+'};',sandbox,{filename:'game.js'});
try{console.log(sandbox.__run())}catch(e){console.log('ERR',e.stack.split(String.fromCharCode(10)).slice(0,9).join(String.fromCharCode(10)))}
