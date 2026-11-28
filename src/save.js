/* ====================================================================
   v14 SAVE FILES - like Ocarina of Time: three files.
   In the menu (equipment / skills / shop / status box) press BACK
   (Circle / B / Shift, or the SAVE button on touch) and the game asks
   which file to save to. On the title screen choose CONTINUE to load.
   ==================================================================== */
const SAVE={slot:null,ui:null};
const SKEY=i=>'hh_save_'+i;
function saveInfo(i){try{const s=localStorage.getItem(SKEY(i));if(!s)return null;const d=JSON.parse(s);return d&&d.v?d:null}catch(e){return null}}
function canSave(){const q=PL[0];if(!q||!q.room)return'Nothing to save yet.';if(TUT&&TUT.on)return'You cannot save in the practice room.';if(state==='over')return'You cannot save now.';return''}
function packWorld(){
 return JSON.stringify(world,(k,v)=>{if(k==='B')return undefined;if(k==='ret'&&v&&typeof v==='object')return{__ret:[v.x,v.y]};
  if(v&&typeof v==='object'&&(k==='e'||k==='tgt'||k==='lock'||k==='R'))return undefined;return v})}
function unpackWorld(s){const w=JSON.parse(s);
 const fix=r=>{if(!r||typeof r!=='object')return;r.B=null;if(r.secRoom){fix(r.secRoom);if(r.secRoom.ret&&r.secRoom.ret.__ret){const[x,y]=r.secRoom.ret.__ret;r.secRoom.ret=w[y]&&w[y][x]||r}}};
 for(const row of w)for(const r of row)fix(r);return w}
function saveGame(i){const why=canSave();if(why)return why;
 try{flushP();flushR();
  const pls=PL.map(q=>{let R=q.room;if(R&&R.sec&&R.ret)R=R.ret;return{rx:R?R.x:1,ry:R?R.y:0,hp:Math.max(1,q.P.hp),max:q.P.max,dt:q.P.dtMeter||0,classId:q.P.classId,look:q.P.look,inv:q.inv,wi:q.wi,orbs:q.orbs,score:q.score,kills:q.kills,maxCombo:q.maxCombo}});
  const d={v:1,when:Date.now(),realm,wave,guard,difI,mode:campaignMode,heroClass,heroLook,p2:PL.length>1,pls,prog:PROG,world:packWorld(),
   summary:{realm,hearts:Math.round((PL[0].P.max||12)/2),orbs:PL[0].orbs,mode:DIF.n,area:(PL[0].room&&PL[0].room.th!=null?['Whispering Woods','Sunken Ruins','Violet Crypt','Hellfire Depths'][PL[0].room.th]:'')||'',open:campaignMode==='openworld'}};
  localStorage.setItem(SKEY(i),JSON.stringify(d));SAVE.slot=i;return''}
 catch(e){return'Could not save ('+(e&&e.message||e)+')'}}
function loadGame(i){const d=saveInfo(i);if(!d)return false;
 try{p2want=!!d.p2;TUT.on=false;reset();
  realm=d.realm||1;wave=d.wave||0;guard=d.guard||0;difI=d.difI||0;DIF=DIFS[difI]||DIFS[0];if(d.mode)campaignMode=d.mode;if(d.heroClass!=null)heroClass=d.heroClass;if(d.heroLook)heroLook=d.heroLook;
  if(d.prog){Object.assign(PROG,d.prog);saveProg()}
  flushP();flushR();curR=null;cur=null;
  const W2=unpackWorld(d.world);world=W2;
  PL.forEach((q,n)=>{const s=d.pls[n]||d.pls[0];const R=(world[s.ry]&&world[s.ry][s.rx])||world[1][0];
   q.P.max=s.max||12;q.P.hp=Math.min(q.P.max,s.hp||q.P.max);q.P.dtMeter=s.dt||0;if(s.classId!=null)q.P.classId=s.classId;if(s.look)q.P.look=s.look;
   q.inv=(s.inv&&s.inv.length)?s.inv:[START,OCW];q.wi=Math.min(s.wi||0,q.inv.length-1);q.WP=q.inv[q.wi];q.orbs=s.orbs||0;q.score=s.score||0;q.kills=s.kills||0;q.maxCombo=s.maxCombo||0;
   q.sk=null;q.P.dead=0;q.P.z=0;q.P.vz=0;q.P.inv=1.5});
  for(const q of PL){const s=d.pls[q.i]||d.pls[0];const R=(world[s.ry]&&world[s.ry][s.rx])||world[1][0];
   const cy=(A.y1+A.y2)/2;q.P.x=A.x1+110;q.P.y=cy+(PL.length>1?(q.i?45:-45):0);enterRoomFor(q,R)}
  for(const q of PL){useR(q.room);q.P.x=A.x1+110;flushR()}
  SAVE.slot=i;state='play';banner={t:2.4,txt:'FILE '+(i+1)+' LOADED'};return true}
 catch(e){try{glitch('load',e)}catch(_){}try{reset();state='title'}catch(_){}return false}}
/* a new game uses the first empty file */
{const _rsv=reset;reset=function(){_rsv();if(SAVE.slot==null||state==='title'){const k=[0,1,2].find(i=>!saveInfo(i));SAVE.slot=k==null?0:k}}}

/* ---------- the save question inside the menu (OoT style) ---------- */
function openSaveUI(){const why=canSave();if(why){MENU.msg=why;MENU.msgT=2.5;return}SAVE.ui={cur:SAVE.slot==null?0:SAVE.slot,t:0,done:''};sfx(600,.08,'triangle',.05)}
{const _ma=menuAct;menuAct=function(q,back){if(back&&!(MENU.page===1&&MENU.pick>=0)){openSaveUI();return}_ma(q,back)}}
{const _mt=menuTick;menuTick=function(dt,I,J){
 if(!SAVE.ui)return _mt(dt,I,J);const u=SAVE.ui;u.t+=dt;MENU.t+=dt;if(MENU.msgT>0)MENU.msgT-=dt;
 if(u.done){if(u.t>1.1){SAVE.ui=null}return}
 const uy=Math.abs(I.my)>.6&&Math.abs(MENU.lmy)<=.6?Math.sign(I.my):0;MENU.lmy=I.my;MENU.lmx=I.mx;
 if(u.t<.15)return;
 if(uy){u.cur=(u.cur+uy+4)%4;sfx(500,.03,'square',.03)}
 if(I.dash||I.pause){SAVE.ui=null;return}
 if(I.confirm||I.atk){if(u.cur===3){SAVE.ui=null;return}const err=saveGame(u.cur);u.done=err||'Saved to FILE '+(u.cur+1)+'!';u.ok=!err;u.t=0;sfx(err?200:880,.15,'triangle',.07);if(!err)sfx(1320,.25,'triangle',.06)}}}
function fileLine(i){const d=saveInfo(i);if(!d)return['FILE '+(i+1),'- empty -',''];const s=d.summary||{};const dt=new Date(d.when);
 return['FILE '+(i+1),(s.open?'Open world':'Realm '+s.realm)+(s.area?'  '+s.area:'')+'   '+s.hearts+' hearts   '+s.orbs+' orbs   '+(s.mode||''),dt.toLocaleDateString()+' '+dt.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})]}
function drawFileBox(title,cur,rows,foot,col){ctx.save();ctx.fillStyle='rgba(6,2,8,.86)';ctx.fillRect(170,110,620,330);ctx.strokeStyle=col||'#c9a24a';ctx.lineWidth=3;ctx.strokeRect(171.5,111.5,617,327);
 T(title,480,150,22,'#ffd36a');
 rows.forEach((r,i)=>{const y=188+i*58;if(i===cur){ctx.fillStyle='rgba(255,90,120,.28)';ctx.fillRect(190,y-24,580,52);ctx.strokeStyle='#ff7a96';ctx.lineWidth=1.5;ctx.strokeRect(190.5,y-23.5,579,51)}
  T(r[0],206,y-2,16,i===cur?'#fff':'#d9c9cf','left');if(r[1])T(r[1],300,y-2,12,'#e6d6dc','left');if(r[2])T(r[2],300,y+16,10,'#9a8a90','left')});
 if(foot)T(foot,480,428,12,'#c9b9c4');ctx.restore()}
{const _dm2=drawMenu;drawMenu=function(){_dm2();if(state!=='menu'||!SAVE.ui)return;const u=SAVE.ui;
 if(u.done){ctx.save();ctx.fillStyle='rgba(6,2,8,.86)';ctx.fillRect(250,220,460,90);ctx.strokeStyle=u.ok?'#8dffb0':'#ff7a96';ctx.lineWidth=3;ctx.strokeRect(251.5,221.5,457,87);T(u.done,480,272,18,u.ok?'#8dffb0':'#ffb0c0');ctx.restore();return}
 const rows=[0,1,2].map(fileLine);rows.push(['CANCEL','','']);
 const dk=devKind(),G=PADL[padKind||'xbox']||PADL.xbox;
 drawFileBox('SAVE YOUR GAME?',u.cur,rows,dk==='touch'?'Tap a file to save there':dk==='kb'?'Up / down choose   Enter save   Shift cancel':'Up / down choose   '+G[0]+' save   '+G[1]+' cancel')}}
/* the bottom touch buttons in the menu become SAVE and CLOSE */
{const _dm3=drawMenu;drawMenu=function(){_dm3();if(state!=='menu'||SAVE.ui)return;const dk=devKind();if(dk!=='touch')return;
 ctx.save();ctx.fillStyle='#120812';ctx.fillRect(250,486,460,40);ctx.fillStyle='rgba(255,255,255,.08)';ctx.fillRect(250,486,140,40);ctx.fillRect(410,486,140,40);ctx.fillRect(570,486,140,40);
 T('SAVE',320,512,14,'#8dffb0');T('CHOOSE',480,512,14,'#ffd36a');T('CLOSE',640,512,14,'#ffd0d8');ctx.restore()}}
{const _ut2=uiTap;uiTap=function(x,y){
 if(state==='menu'&&SAVE.ui){const u=SAVE.ui;if(u.done)return;for(let i=0;i<4;i++){const yy=188+i*58;if(y>yy-24&&y<yy+28&&x>190&&x<770){if(i===3){SAVE.ui=null;return}u.cur=i;const err=saveGame(i);u.done=err||'Saved to FILE '+(i+1)+'!';u.ok=!err;u.t=0;sfx(err?200:880,.15,'triangle',.07);return}}SAVE.ui=null;return}
 if(state==='menu'&&!MENU.dir&&y>478){const q=PL[MENU.q]||PL[0];if(x<400){openSaveUI();return}if(x<560){menuAct(q,false);return}if(MENU.page===1&&MENU.pick>=0){MENU.pick=-1;return}closeMenu();return}
 if(state==='files'){filesTap(x,y);return}
 if(state==='title'&&x>W/2-250&&x<W/2-10&&y>458&&y<514){openFiles();return}
 _ut2(x,y)}}
/* keyboard / pad hint inside the menu mentions saving */
{const _dm4=drawMenu;drawMenu=function(){_dm4();if(state!=='menu'||SAVE.ui)return;const dk=devKind();if(dk==='touch')return;const G=PADL[padKind||'xbox']||PADL.xbox;
 ctx.save();ctx.fillStyle='rgba(6,2,8,.9)';ctx.fillRect(250,486,460,26);T(dk==='kb'?'Shift: SAVE GAME     Tab: close':G[1]+': SAVE GAME     '+G[9]+': close',480,504,13,'#8dffb0');ctx.restore()}}

/* ---------- CONTINUE on the title screen: pick a file ---------- */
const FILES={cur:0,t:0,lmy:0,erase:-1};
function openFiles(){state='files';FILES.cur=Math.max(0,[0,1,2].findIndex(i=>saveInfo(i)));FILES.t=0;FILES.erase=-1;sfx(600,.08,'triangle',.05)}
function filesTap(x,y){for(let i=0;i<4;i++){const yy=188+i*58;if(y>yy-24&&y<yy+28&&x>190&&x<770){if(i===3){state='title';return}if(FILES.cur===i)filesPick();else FILES.cur=i;return}}state='title'}
function filesPick(){const i=FILES.cur;if(i===3){state='title';return}if(!saveInfo(i)){sfx(200,.1,'square',.04);return}if(!loadGame(i)){state='title'}}
function filesTick(dt,I){FILES.t+=dt;if(FILES.t<.15){FILES.lmy=I.my;return}
 const uy=Math.abs(I.my)>.6&&Math.abs(FILES.lmy)<=.6?Math.sign(I.my):0;FILES.lmy=I.my;
 if(uy){FILES.cur=(FILES.cur+uy+4)%4;FILES.erase=-1;sfx(500,.03,'square',.03)}
 if(I.dash||I.pause){state='title';return}
 if(I.erase&&FILES.cur<3&&saveInfo(FILES.cur)){if(FILES.erase===FILES.cur){try{localStorage.removeItem(SKEY(FILES.cur))}catch(e){}FILES.erase=-1;sfx(150,.2,'sawtooth',.05)}else FILES.erase=FILES.cur;return}
 if(I.confirm){filesPick()}}
{const _kbs=kbInput;kbInput=function(){const I=_kbs();if(state==='title'&&pr.KeyC)FILES.req=1;if(state==='files'){if(pr.Delete||pr.Backspace)I.erase=true;if(pr.ShiftLeft||pr.ShiftRight)I.dash=true}return I}}
{const _pds=padRead;padRead=function(p,I,slot){const prv=prevs[p.index]||{},e2=!!(p.buttons[2]&&p.buttons[2].pressed)&&!prv[2],e3=!!(p.buttons[3]&&p.buttons[3].pressed)&&!prv[3];_pds(p,I,slot);
 if(state==='title'&&e2)FILES.req=1;if(state==='files'&&e3)I.erase=true}}
{const _frs=frame;frame=function(now){
 if(FILES.req){FILES.req=0;if(state==='title')openFiles()}
 if(state==='files'){const dt=Math.max(0,Math.min(.05,(now-last)/1000));last=now;const IN=readInputs();INP=IN;try{filesTick(dt,IN[0]||mkInp())}catch(e){state='title'}render();requestAnimationFrame(frame);return}
 _frs(now)}}
{const _rfs=render;render=function(){if(state==='files'){state='title';try{_rfs()}finally{state='files'}ctx.save();ctx.fillStyle='rgba(6,2,8,.6)';ctx.fillRect(0,0,W,H);ctx.restore();
  const rows=[0,1,2].map(fileLine);rows.push(['BACK','','']);const dk=devKind(),G=PADL[padKind||'xbox']||PADL.xbox;
  drawFileBox(FILES.erase>=0?'PRESS ERASE AGAIN TO DELETE FILE '+(FILES.erase+1):'CONTINUE - CHOOSE A FILE',FILES.cur,rows,dk==='touch'?'Tap a file twice to load it':dk==='kb'?'Up / down choose   Enter load   Delete erase   Shift back':'Up / down choose   '+G[0]+' load   '+G[3]+' erase   '+G[1]+' back',FILES.erase>=0?'#ff5a78':null);return}
 _rfs();
 if(state==='title'){const any=[0,1,2].some(i=>saveInfo(i)),dk=devKind();ctx.save();ctx.fillStyle='rgba(12,8,18,.85)';tRR(W/2-250,462,240,46,12);ctx.fill();ctx.strokeStyle=any?'#8dffb0':'#5a4a50';ctx.lineWidth=2.5;ctx.stroke();
  T('CONTINUE',W/2-148,493,22,any?'#8dffb0':'#7a6a70');drawChips(dk==='touch'?[cT('TAP')]:[dk==='pad'?rsChip(cB(2)):cK('C')],W/2-46,485);ctx.restore()}}}
