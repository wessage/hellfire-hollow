/* ====================================================================
   v16 TITLE - the intro's last shot IS the main menu now (like Devil May
   Cry 5): the hero stands in front of the burning ruins under the HFH
   emblem, and the menu sits across the screen with a glowing bar.
   ==================================================================== */
const TS2={cur:0,t:0,lmx:0,lmy:0,fromTitle:false,idle:0,msg:'',msgT:0};
const isPC=()=>!!window.hhNative;
function tItems(){const L=[['NEW GAME','Start a new adventure from the beginning.'],['CONTINUE','Pick a save file and keep playing where you left off.'],['TUTORIAL','Learn every move in the practice room. Monsters there cannot hurt you.'],['DIFFICULTY','Left / right to change. Harder modes have tougher, faster demons.'],['SOL','Left / right. With no 2nd controller, your brother Sol plays on his own.'],['SETTINGS','Music, controller layout, touch controls and full screen.']];if(isPC())L.push(['EXIT','Close the game.']);return L}
/* menu rows: tighter when there are 8 (the PC build adds EXIT) */
function tGap(n){return n>7?[250,29]:[258,33]}
function tAct(i,dir){const it=tItems()[i];if(!it)return;const n=it[0];sfx(700,.06,'triangle',.06);
 if(n==='NEW GAME'){reset();state='play'}
 else if(n==='CONTINUE'){if([0,1,2].some(k=>saveInfo(k)))openFiles();else{TS2.msg='No saved games yet.';TS2.msgT=2}}
 else if(n==='TUTORIAL'){startTutorial()}
 else if(n==='DIFFICULTY'){difI=(difI+(dir||1)+4)%4;DIF=DIFS[difI]}
 else if(n==='SOL'){solToggle()}
 else if(n==='SETTINGS'){state='pause';pI=0;TS2.fromTitle=true}
 else if(n==='EXIT'){try{window.close()}catch(e){}}}
function titleTick(dt,I,J){TS2.t+=dt;if(TS2.msgT>0)TS2.msgT-=dt;
 const n=tItems().length,ux=Math.abs(I.mx)>.6&&Math.abs(TS2.lmx)<=.6?Math.sign(I.mx):0,uy=Math.abs(I.my)>.6&&Math.abs(TS2.lmy)<=.6?Math.sign(I.my):0;TS2.lmx=I.mx;TS2.lmy=I.my;
 if(TS2.t<.25)return;
 if(uy){TS2.cur=(TS2.cur+uy+n)%n;sfx(500,.03,'square',.03)}
 if(ux&&tItems()[TS2.cur][0]==='DIFFICULTY')tAct(TS2.cur,ux);
 if(ux&&tItems()[TS2.cur][0]==='SOL')solToggle();
 if(I.confirm||I.enter||J.confirm)tAct(TS2.cur,1)}
function drawTitle2(){const u=TS2.t+20;ctx.save();ctx.setTransform(1,0,0,1,0,0);
 ruins(u);introHero(W/2,H*.93,1.85,-Math.PI/2,'feet',u);embers(u+10,34,'rgba(255,120,70,A)',7);
 if(INTRO.img&&INTRO.img.complete&&INTRO.img.naturalWidth){const s=170+Math.sin(u*1.5)*3;ctx.drawImage(INTRO.img,W/2-s/2,8+Math.sin(u*1.2)*2,s,s)}
 chromeText('HELLFIRE HOLLOW',W/2,206,42);vignette(.55);
 const L=tItems(),[y0,gap]=tGap(L.length);ctx.globalAlpha=Math.min(1,TS2.t*2.5);
 L.forEach((it,i)=>{const y=y0+i*gap,on=i===TS2.cur;
  if(on){const g=ctx.createLinearGradient(0,0,W,0);g.addColorStop(0,'rgba(0,150,170,0)');g.addColorStop(.2,'rgba(0,150,170,.55)');g.addColorStop(.8,'rgba(0,150,170,.55)');g.addColorStop(1,'rgba(0,150,170,0)');ctx.fillStyle=g;ctx.fillRect(0,y-22,W,30);
   ctx.fillStyle='rgba(120,240,255,.7)';ctx.fillRect(W*.2,y-22,W*.6,1.5);ctx.fillRect(W*.2,y+6.5,W*.6,1.5)}
  let txt=it[0];const dis=it[0]==='CONTINUE'&&![0,1,2].some(k=>saveInfo(k));
  if(it[0]==='DIFFICULTY')txt='DIFFICULTY   ◀ '+DIF.n+' ▶';
  if(it[0]==='SOL')txt='SOL   ◀ '+(SOLAI.on?'AI PARTNER':'OFF')+' ▶';
  T(txt,W/2,y,on?21:18,dis?'#6a6a78':on?'#8ff6ff':'#e8ecf4')});
 const d=TS2.msgT>0?TS2.msg:L[TS2.cur][1];T(d,W/2,y0+L.length*gap+12,13,TS2.msgT>0?'#ffb0c0':'#d8dbe4');
 ctx.globalAlpha=.7;T(hasPad[1]?'Player 2 controller ready: press any button on it to join':'2 PLAYERS: connect a second controller and press any button on it',W/2,H-10,10,'#b8b0c0');ctx.globalAlpha=1;
 ctx.restore()}
/* the title runs here (new menu), the demo still starts when nobody touches anything */
{const _frt=frame;frame=function(now){
 if(state==='title'){const dt=Math.max(0,Math.min(.05,(now-last)/1000));last=now;time+=dt;INP=readInputs();const I=INP[0],J=INP[1];
  if(hasPad[1]&&PL.length<2&&J.any)joinP2();
  if(TUT.go){TUT.go=false;startTutorial()}else if(FILES.req){FILES.req=0;openFiles()}else titleTick(dt,I,J);
  if(I.any||J.any||Math.abs(I.mx)+Math.abs(I.my)>.3||DEMO.hit||realPadActive()){TS2.idle=0;DEMO.hit=false}else TS2.idle+=dt;
  if(state==='title'&&TS2.idle>20){TS2.idle=0;startDemo()}
  render();requestAnimationFrame(frame);return}
 const was=state;_frt(now);
 if(TS2.fromTitle&&was==='pause'&&state==='play'){state='title';TS2.fromTitle=false;TS2.t=0}
 if(state!=='pause')TS2.fromTitle=false}}
{const _rt2=render;render=function(){if(state==='title'){drawTitle2();return}_rt2()}}
{const _ut3=uiTap;uiTap=function(x,y){if(state==='title'){const L=tItems();for(let i=0;i<L.length;i++){const yy=tGap(L.length)[0]+i*tGap(L.length)[1];if(y>yy-24&&y<yy+9){if(TS2.cur===i||L[i][0]!=='DIFFICULTY'&&L[i][0]!=='SOL'){TS2.cur=i;if(L[i][0]==='DIFFICULTY')tAct(i,x<W/2?-1:1);else tAct(i,1)}else{TS2.cur=i;if(L[i][0]==='SOL')solToggle()}return}}return}_ut3(x,y)}}
/* after the intro, start on the menu with NEW GAME (or CONTINUE when there is a save) selected */
try{TS2.cur=[0,1,2].some(k=>saveInfo(k))?1:0}catch(e){}
