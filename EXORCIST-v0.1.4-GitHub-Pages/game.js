'use strict';

try{window.opener=null}catch(_){} // Same-origin guild tab can pass browser-session Auth without any token or name in the URL.
function initializeGame(){
const $=id=>document.getElementById(id), canvas=$('game'), ctx=canvas.getContext('2d');
const W=360,H=480, DEFENSE_Y=300, GATE_Y=445;
ctx.imageSmoothingEnabled=false;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), rand=(a,b)=>a+Math.random()*(b-a), distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y), pick=a=>a[Math.floor(Math.random()*a.length)];
const palette={
 violet:{name:'紫',title:'紫 · 基礎型態',dark:'#251735',shadow:'#50356a',base:'#8152ad',light:'#b888d5',hi:'#e8c4ed',horn:'#d5ad5d',horn2:'#f6dc8b',glow:'#d897ff',eye:'#f0e0b1'},
 red:{name:'紅',title:'紅 · 熾焰型態',dark:'#35151c',shadow:'#94342b',base:'#d95036',light:'#fb8650',hi:'#ffd099',horn:'#f7a940',horn2:'#fff0b0',glow:'#ff7853',eye:'#fff0b3'},
 green:{name:'綠',title:'綠 · 草木型態',dark:'#243023',shadow:'#50743e',base:'#7eaa46',light:'#b6da5e',hi:'#e2fba2',horn:'#bcdf66',horn2:'#e6f89c',glow:'#a9ef63',eye:'#f5d161'},
 blue:{name:'藍',title:'藍 · 深海型態',dark:'#162c43',shadow:'#246782',base:'#329bbf',light:'#72cddd',hi:'#c6f3ef',horn:'#85e0e6',horn2:'#dafff2',glow:'#65d7ff',eye:'#e3fbff'}
};
const beats={red:'green',green:'blue',blue:'red'}, counter={green:'red',blue:'green',red:'blue'}, colors=['red','green','blue'];
const zh=c=>palette[c].name+'色';
function poly(g,points,col){ // integer scan-line rasterization keeps handmade art truly pixel-edged
  g.fillStyle=col;
  const ymin=Math.floor(Math.min(...points.map(p=>p[1]))), ymax=Math.ceil(Math.max(...points.map(p=>p[1])));
  for(let y=ymin;y<ymax;y++){let cuts=[];for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length];if((a[1]<=y+.5&&b[1]>y+.5)||(b[1]<=y+.5&&a[1]>y+.5))cuts.push(a[0]+(y+.5-a[1])*(b[0]-a[0])/(b[1]-a[1]));} cuts.sort((a,b)=>a-b);for(let i=0;i<cuts.length;i+=2){const x=Math.ceil(cuts[i]-.5),end=Math.ceil(cuts[i+1]-.5);g.fillRect(x,y,end-x,1)}}
}
function rect(g,x,y,w,h,c){g.fillStyle=c;g.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h))}
function makeSprite(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');g.imageSmoothingEnabled=false;draw(g);return c}
function pixelAsset(key){return PIXEL_IMAGES[key]}
const heroSprites={};for(const c of [...Object.keys(palette),'rider','speed']){const spr=pixelAsset('hero-'+c);heroSprites[c]={normal:spr,absorb:spr}}
// Rider forms upgrade only the neutral base form. A medium elemental seal takes visual priority until released.
// Permanent boss seals and their buffs remain active in either form.
const riderForm=p=>p?.seal?.type==='medium'?null:p?.bossSeals?.length>=2?'speed':p?.bossSeals?.length===1?'rider':null;
const heroKey=p=>riderForm(p)||p?.color||'violet';
const riderShots={rider:pixelAsset('shot-wrench'),speed:pixelAsset('shot-ironball')};
const families=['nature','myth'],tierNames={normal:'小怪',medium:'中怪',boss:'魔王'};
const familyName=f=>f==='myth'?'神話':'自然';
const monsters={},seals={},shots={};
for(const f of families){monsters[f]={};seals[f]={};for(const c of colors){monsters[f][c]={};seals[f][c]={};for(const tier of ['normal','medium','boss']){
 monsters[f][c][tier]=pixelAsset(f+'-'+c+'-'+tier);
 seals[f][c][tier]=pixelAsset('seal-'+f+'-'+c+'-'+tier);
}}}
for(const c of Object.keys(palette))shots[c]=[0,1,2].map(i=>pixelAsset('shot-'+c+'-'+i));
const sealArt=d=>seals[d.family][d.color][d.type];
const monsterArt=e=>monsters[e.family][e.color][e.type];
const sealLabel=d=>d?zh(d.color)+tierNames[d.type]+'玉璽':'空位';
function drawCanvas(id,sprite){const c=$(id),g=c.getContext('2d');g.clearRect(0,0,c.width,c.height);g.imageSmoothingEnabled=false;if(!sprite){g.strokeStyle='#6b557c';g.setLineDash([2,2]);g.strokeRect(4.5,3.5,c.width-9,c.height-7);g.setLineDash([]);return}let s=Math.min((c.width-4)/sprite.width,(c.height-4)/sprite.height);g.drawImage(sprite,Math.round((c.width-sprite.width*s)/2),Math.round((c.height-sprite.height*s)/2),Math.round(sprite.width*s),Math.round(sprite.height*s))}
function drawSealIcon(d){drawCanvas('sealIcon',d?sealArt(d):null)}
drawCanvas('hero',heroSprites.violet.normal);drawCanvas('portrait',heroSprites.violet.normal);
const bg=PIXEL_IMAGES['arena-background'];
const keys=new Set(), touchKeys=new Map();
const joystick={id:null,pointerId:null,x:0,y:0,cx:0,cy:0,radius:34};
const stick=$('joystick'), stickKnob=$('joystickKnob');
const actionButtons=Array.from(document.querySelectorAll('[data-key]'));
const touchDevice=window.matchMedia ? window.matchMedia('(pointer:coarse)').matches : false;
// Touch identifiers and pointer identifiers are different namespaces. Native
// touch events keep the two thumbs independent on Safari and Android.
const nativeTouch='ontouchstart' in window||(navigator.maxTouchPoints>0&&typeof window.TouchEvent==='function');
const touchId=t=>'touch:'+t.identifier,pointerId=e=>'pointer:'+e.pointerId;
let state='start',game=null,last=performance.now(),hudTick=0,muted=false,audio=null,leaderboard=[];
const touchHas=key=>{for(const value of touchKeys.values())if(value===key)return true;return false};
const pressed=key=>keys.has(key)||touchHas(key);
function resetStick(){
 const id=joystick.pointerId;joystick.id=null;joystick.pointerId=null;joystick.x=0;joystick.y=0;
 stickKnob.style.transform='translate3d(0,0,0)';stick.classList.remove('held');
 if(id!==null&&stick.hasPointerCapture?.(id))try{stick.releasePointerCapture(id)}catch{}
}
function clearInputs(){
 keys.clear();touchKeys.clear();resetStick();
 for(const b of actionButtons)b.classList.remove('held');
}
function applyStick(e){
 const dx=e.clientX-joystick.cx,dy=e.clientY-joystick.cy,length=Math.hypot(dx,dy);
 const rad=joystick.radius,visual=Math.min(length,rad);
 const ux=length>0?dx/length:0,uy=length>0?dy/length:0;
 const dead=rad*.12,mag=clamp((length-dead)/(rad*.82-dead),0,1);
 joystick.x=ux*mag;joystick.y=uy*mag;
 stickKnob.style.transform='translate3d('+Math.round(ux*visual)+'px,'+Math.round(uy*visual)+'px,0)';
}
function beginStick(id,point,captureId=null){
 if(state!=='playing'||joystick.id!==null||touchKeys.has(id))return false;
 const bounds=stick.getBoundingClientRect();
 joystick.id=id;joystick.pointerId=captureId;
 joystick.cx=bounds.left+bounds.width/2;joystick.cy=bounds.top+bounds.height/2;
 joystick.radius=Math.max(20,(bounds.width-44)/2);
 if(captureId!==null)try{stick.setPointerCapture(captureId)}catch{}
 stick.classList.add('held');applyStick(point);return true
}
function beginAction(id,button){
 if(state!=='playing'||id===joystick.id||touchKeys.has(id))return false;
 const key=button.dataset.key;
 touchKeys.set(id,key);button.classList.add('held');
 if(key==='KeyX')expel();
 if(key==='Space'&&game.player.shotCD<=0&&!pressed('KeyZ')&&!pressed('KeyK'))playerShot();
 return true
}
function finishContact(id){
 // Never reset the other hand when one contact finishes.
 if(joystick.id===id){resetStick();return}
 const key=touchKeys.get(id);if(!key)return;
 touchKeys.delete(id);
 if(!touchHas(key))for(const button of actionButtons){if(button.dataset.key===key)button.classList.remove('held')}
}
const usePointer=e=>!(nativeTouch&&e.pointerType==='touch');
const prevent=e=>{if(e.cancelable)e.preventDefault()};
stick.addEventListener('pointerdown',e=>{
 if(!usePointer(e)||state!=='playing'||(e.pointerType==='mouse'&&e.button!==0))return;
 prevent(e);beginStick(pointerId(e),e,e.pointerId);
});
for(const button of actionButtons){
 button.addEventListener('pointerdown',e=>{
  if(!usePointer(e)||state!=='playing'||(e.pointerType==='mouse'&&e.button!==0))return;
  prevent(e);
  if(beginAction(pointerId(e),button))try{button.setPointerCapture(e.pointerId)}catch{}
 });
 button.addEventListener('contextmenu',e=>prevent(e));
}
document.addEventListener('pointermove',e=>{
 if(usePointer(e)&&pointerId(e)===joystick.id){prevent(e);applyStick(e)}
},{passive:false,capture:true});
for(const type of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(type,e=>{
 if(usePointer(e))finishContact(pointerId(e))
},{capture:true});
stick.addEventListener('contextmenu',e=>prevent(e));
if(nativeTouch){
 // One central listener handles each changed touch; a tap never changes
 // the standing joystick's vector or cancels a different finger.
 document.addEventListener('touchstart',e=>{
  if(state!=='playing')return;
  let handled=false;
  for(const t of e.changedTouches){
   const button=t.target?.closest?.('[data-key]');
   if(t.target?.closest?.('#joystick')){beginStick(touchId(t),t);handled=true}
   else if(button&&actionButtons.includes(button)){beginAction(touchId(t),button);handled=true}
  }
  if(handled||isArcadeTarget(e.target))prevent(e)
 },{passive:false,capture:true});
 document.addEventListener('touchmove',e=>{
  if(state!=='playing')return;
  for(const t of e.changedTouches){if(touchId(t)===joystick.id)applyStick(t)}
  if(joystick.id!==null||touchKeys.size>0||isArcadeTarget(e.target))prevent(e)
 },{passive:false,capture:true});
 for(const type of ['touchend','touchcancel'])document.addEventListener(type,e=>{
  let handled=false;
  for(const t of e.changedTouches){
   const id=touchId(t);if(id===joystick.id||touchKeys.has(id)){finishContact(id);handled=true}
  }
  if(handled)prevent(e)
 },{passive:false,capture:true});
}
// Legacy browser scores remain untouched and cannot be attributed to a new locked identity.
const rankingModule=import('./cloud-ranking.js?v=guest-width1220');
let rankState='連接雲端排行榜…',roundPlayer=null;
function rankStatus(message){rankState=message;for(const id of ['rankStatus','mobileRankStatus'])$(id).textContent=message}
// Load and play original sound-effect clips, allowing simultaneous sounds.
const soundFiles=new Map(),soundBuffers=new Map(),mediaPools=new Map();
let audioReady=Promise.resolve();
for(const [key,path] of Object.entries(SOUND_ASSETS)){
 if(location.protocol!=='file:')soundFiles.set(key,fetch(path).then(r=>{if(!r.ok)throw new Error('音效 '+path);return r.arrayBuffer()}).catch(()=>null));
 else {const media=new Audio(path);media.preload='auto';mediaPools.set(key,[media])}
}
function audioBuffer(key){
 if(!audio||!soundFiles.has(key))return Promise.resolve(null);
 if(!soundBuffers.has(key))soundBuffers.set(key,soundFiles.get(key).then(bytes=>bytes?audio.decodeAudioData(bytes.slice(0)):null).catch(()=>null));
 return soundBuffers.get(key);
}
function playMedia(key){
 const path=SOUND_ASSETS[key];if(!path||muted)return;
 try{let pool=mediaPools.get(key);if(!pool){pool=[];mediaPools.set(key,pool)}
  let player=pool.find(a=>a.paused||a.ended);
  if(!player){player=new Audio(path);player.preload='auto';if(pool.length<6)pool.push(player)}
  player.currentTime=0;const playing=player.play();if(playing&&playing.catch)playing.catch(()=>{});
 }catch{}
}
function tone(freq=220,dur=.08,type='square',vol=.03,end=freq){
 if(muted)return;
 const key=[freq,dur,type,vol,Math.max(20,end)].join('|');
 if(!SOUND_ASSETS[key])return;
 if(location.protocol==='file:'){playMedia(key);return}
 try{
  audio=audio||new(window.AudioContext||window.webkitAudioContext)();
  if(audio.state!=='running'&&audio.state!=='suspended')return;
  Promise.all([audioBuffer(key),audioReady]).then(([buffer])=>{
   if(muted)return;
   if(!buffer){playMedia(key);return}
   if(audio.state!=='running')return;
   const source=audio.createBufferSource();source.buffer=buffer;source.connect(audio.destination);source.onended=()=>source.disconnect();source.start()
  }).catch(()=>{});
 }catch{playMedia(key)}
}
function activateAudio(){
 if(muted||location.protocol==='file:')return;
 try{audio=audio||new(window.AudioContext||window.webkitAudioContext)();audioReady=audio.resume().catch(()=>{});for(const key of Object.keys(SOUND_ASSETS))audioBuffer(key)}catch{}
}
function scoreRows(){const rows=leaderboard.slice(0,10);const label=rankState==='雲端排行榜'?'雲端排行榜（'+rows.length+'/10）':rankState;for(const id of ['rankStatus','mobileRankStatus'])$(id).textContent=label;for(const id of ['leaders','mobileLeaders']){const el=$(id);el.replaceChildren();if(!rows.length){let li=document.createElement('li');li.textContent=rankState==='雲端排行榜'?'尚無挑戰紀錄':rankState;el.append(li)}for(let i=0;i<rows.length;i++){const li=document.createElement('li'),span=document.createElement('span'),b=document.createElement('b');span.textContent=(i+1)+'. '+rows[i].name;b.textContent=String(rows[i].score).padStart(6,'0');li.append(span,b);el.append(li)}}$('best').textContent=String(rows[0]?.score||0).padStart(6,'0')}
scoreRows();
rankingModule.then(m=>m.watchScores(rows=>{leaderboard=rows;rankStatus('雲端排行榜');scoreRows()},()=>{leaderboard=[];rankStatus('雲端排行榜暫時無法讀取');scoreRows()})).catch(()=>{leaderboard=[];rankStatus('雲端排行榜暫時無法讀取');scoreRows()});
const fmt=t=>{t=Math.max(0,Math.ceil(t));return String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0')};
const waveColor=n=>colors[(n-1+Math.floor((n-1)/3))%3];
const WAVE_SECONDS=25;
const waveFamily=n=>families[Math.floor((n-1)/3)%families.length];
const waveRound=n=>Math.floor((n-1)/3)+1;
const hasBuff=(p,c)=>p.bossSeals.some(d=>d.color===c);
function newGame(){
 roundPlayer=rankingModule.then(m=>m.getPlayer()).then(player=>({player}),error=>({error}));
 game={time:0,wave:1,waveTime:0,spawnClock:.4,score:0,kills:0,captured:0,streak:0,combo:1,health:5,maxHealth:5,gate:8,spawnCount:0,player:{x:180,y:396,color:'violet',seal:null,bossSeals:[],shield:0,shieldCD:0,waterCD:10,shotCD:0,expelCD:0,immune:0,absorb:false},enemies:[],bullets:[],danger:[],drops:[],expels:[],particles:[],floating:[],message:'擊倒魔物，封印玉璽',msgT:5,flash:0,bossSpawned:false,stageFlash:1.8,shake:0};
 state='playing';clearInputs();setOverlay(null);$('pause').textContent='暫停';hud(true);activateAudio();tone(220,.18,'triangle',.05,440);document.activeElement?.blur();
}
function setOverlay(name){document.body.classList.toggle('in-game',state==='playing');if(state==='playing')clearBrowserSelection();const o=$('overlay');o.classList.toggle('hidden',!name);for(const id of ['startMenu','helpMenu','pauseMenu','endMenu','ranksMenu'])$(id).classList.toggle('hidden',id!==name)}
function msg(s,t=2.1){game.message=s;game.msgT=t}
function home(){state='start';game=null;clearInputs();setOverlay('startMenu');$('pause').textContent='暫停';hud(true)}
function pause(){if(state==='playing'){state='paused';clearInputs();setOverlay('pauseMenu');$('pause').textContent='繼續'}else if(state==='paused'){state='playing';clearInputs();setOverlay(null);$('pause').textContent='暫停';last=performance.now();document.activeElement?.blur()}}

function guestCodeValue(){const code=$('guestCode').value;return /^([A-Za-z0-9]{4}|[㐀-䶿一-鿿]{2}|[㐀-䶿一-鿿][A-Za-z0-9]{2}|[A-Za-z0-9][㐀-䶿一-鿿][A-Za-z0-9]|[A-Za-z0-9]{2}[㐀-䶿一-鿿])$/.test(code)?code:''}
function showGuestName(player){const field=$('guestNameField'),input=$('guestCode');field.hidden=player?.kind!=='guest';input.disabled=field.hidden;input.value='';input.setCustomValidity('');if(!field.hidden){try{const code=localStorage.getItem('observer-arcade-guest-code')||'';if(/^([A-Za-z0-9]{4}|[㐀-䶿一-鿿]{2}|[㐀-䶿一-鿿][A-Za-z0-9]{2}|[A-Za-z0-9][㐀-䶿一-鿿][A-Za-z0-9]|[A-Za-z0-9]{2}[㐀-䶿一-鿿])$/.test(code))input.value=code}catch(e){}}}
function rememberGuestName(player,code){if(player.kind!=='guest')return;try{if(code)localStorage.setItem('observer-arcade-guest-code',code);else localStorage.removeItem('observer-arcade-guest-code')}catch(e){}}
$('guestCode').addEventListener('input',()=>{$('guestCode').setCustomValidity('')});
function end(reason){state='ended';clearInputs();$('resultTitle').textContent=reason;$('finalScore').textContent=String(game.score);$('resultStats').textContent='波次 '+game.wave+'　擊倒 '+game.kills+'　封印 '+game.captured+'　'+fmt(game.time);$('saveForm').classList.remove('hidden');$('savedNotice').classList.add('hidden');$('nickname').textContent='確認角色中…';$('saveScoreButton').disabled=true;showGuestName(null);const finished=game;roundPlayer.then(({player,error})=>{if(game===finished&&state==='ended'){$('nickname').textContent=player?.name||'無法確認角色，請重新挑戰';showGuestName(player);$('saveScoreButton').disabled=!player}});setOverlay('endMenu');tone(200,.45,'sawtooth',.04,55);hud(true)}
function isBoss(){return game.wave%3===0}
function addScore(n,x,y){game.score+=n;if(Number.isFinite(x))game.floating.push({x,y,t:.95,text:'+'+n,color:'#f7d588'})}
function burst(x,y,color,count=12,power=65){if(touchDevice)count=Math.min(Math.ceil(count*.65),Math.max(0,120-game.particles.length));for(let i=0;i<count;i++){let a=rand(0,Math.PI*2),v=rand(15,power);game.particles.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,t:rand(.24,.65),life:.65,color,size:Math.random()>.6?3:2})}}
function spawnEnemy(color,type='normal',x=null){
 const boss=type==='boss',medium=type==='medium',level=game.wave, hp=boss?Math.round(30+level*3):Math.min(8,2+Math.floor((level-1)/2))+(medium?1:0);
 const e={x:x??rand(32,328),y:boss?-40:-18,originX:x??0,color,type,family:waveFamily(game.wave),hp,maxhp:hp,age:0,phase:rand(0,6.28),v:boss?42:rand(18,23)+Math.min(22,level*1.8),shot:boss?1.4:rand(2.5,5.4),r:boss?31:medium?16:14,flash:0};
 e.originX=e.x;game.enemies.push(e);return e;
}
function nextWave(){game.wave++;game.waveTime=0;game.spawnClock=.5;game.bossSpawned=false;game.stageFlash=2;msg(game.wave%3===0?'魔王降臨！切換剋制屬性！':'第 '+waveRound(game.wave)+' 輪 · '+familyName(waveFamily(game.wave))+'魔物',3);tone(330,.15,'square',.04,600)}
function damagePlayer(){let p=game.player;if(p.immune>0)return;if(hasBuff(p,'green')&&p.shield>0){p.shield--;p.immune=.35;if(p.shield===0)p.shieldCD=10;burst(p.x,p.y,'#b8ee6e',12,75);msg('護盾抵擋！剩餘 '+p.shield+' 次');tone(440,.09,'triangle',.045,700);hud(true);return}game.health--;p.immune=1.1;game.streak=0;game.combo=1;game.flash=.17;game.shake=.18;burst(p.x,p.y,'#ff7d86',20,90);msg('帝獄受到傷害！');tone(140,.15,'sawtooth',.05,60);if(game.health<=0)end('帝獄戰敗')}
function damageGate(n=1){game.gate=Math.max(0,game.gate-n);game.flash=.15;game.shake=.19;game.streak=0;game.combo=1;burst(rand(70,290),GATE_Y,'#f3a4ec',16,85);msg('有惡魔突破防線！');tone(90,.18,'square',.04,50);if(game.gate<=0)end('封印之門失守')}
function kill(e,attacker,expelled=false){
 const adv=beats[attacker]===e.color;if(adv){game.streak++;game.combo=Math.min(4,1+Math.floor(game.streak/2)*.5)}else if(!expelled){game.streak=0;game.combo=1}
 const boss=e.type==='boss';
 game.kills++;addScore(Math.round((boss?1100:e.type==='medium'?150:100)*game.combo),e.x,e.y);burst(e.x,e.y,palette[e.color].light,boss?50:17,boss?140:85);
 if(Math.random()<(boss?.30:.50))game.drops.push({x:e.x,y:e.y,color:e.color,type:e.type,family:e.family,t:12,pull:false});
 tone(boss?110:310,boss?.4:.07,'triangle',.05,boss?650:600);
 if(boss){game.health++;game.maxHealth=Math.max(game.maxHealth,game.health);const beforeGate=game.gate;game.gate=Math.min(8,game.gate+2);const gateRestored=game.gate-beforeGate;game.shake=.25;nextWave();msg('魔王擊倒！生命 +1 · '+(gateRestored>0?'封印門 +'+gateRestored:'封印門滿血')+(game.drops.some(d=>d.type==='boss'&&d.t===12)?' · 魔王玉璽掉落！':''),3.5);hud(true)}
}
function hit(e,amount,attacker,expelled=false){const mul=beats[attacker]===e.color?2:beats[e.color]===attacker?.5:1;e.hp-=amount*mul;e.flash=.1;burst(e.x,e.y,palette[attacker]?.glow||'#d29efa',3,35);if(e.hp<=0){e.dead=true;kill(e,attacker,expelled)}}
function playerShot(){const p=game.player,c=p.seal?.type==='medium'?p.seal.color:'violet';game.bullets.push({x:p.x,y:p.y-23,v:-300,color:c,t:2,r:hasBuff(p,'red')?6:3,age:0,art:riderForm(p)});p.shotCD=.17;tone(c==='red'?210:c==='green'?370:c==='blue'?510:290,.045,'square',.012,120)}
function expel(){const p=game?.player;if(!p||state!=='playing'||p.expelCD>0)return;if(!p.seal){msg('牢籠沒有額外封印的玉璽');return}const seal=p.seal;game.expels.push({x:p.x,y:p.y-12,...seal,v:-240,r:hasBuff(p,'red')?23:17,t:2.1,already:new Set()});burst(p.x,p.y,palette[seal.color].glow,20,90);p.color='violet';p.seal=null;p.expelCD=.3;msg('玉璽釋放！貫穿沿途魔物');tone(110,.24,'sawtooth',.06,550);hud(true)}
function sealDrop(d){
 const p=game.player;
 if(d.type==='boss'){
  const oldGreen=hasBuff(p,'green'),oldBlue=hasBuff(p,'blue');
  const replaced=p.bossSeals.length===2?p.bossSeals.shift():null;
  p.bossSeals.push({color:d.color,type:d.type,family:d.family});
  if(!hasBuff(p,'green')){p.shield=0;p.shieldCD=0}
  else if(!oldGreen){p.shield=3;p.shieldCD=0}
  if(!hasBuff(p,'blue')||!oldBlue)p.waterCD=10;
  msg('魔王玉璽：'+zh(d.color)+' BUFF'+(replaced?' · 取代'+zh(replaced.color):''),3);
 }else{
  if(p.seal)return false;
  p.seal={color:d.color,type:d.type,family:d.family};
  p.color=d.type==='medium'?d.color:'violet';
  msg('封印'+tierNames[d.type]+'：'+zh(d.color)+'玉璽'+(d.type==='normal'?' · 可釋放':' · 元素渦流'));
 }
 d.t=0;game.captured++;addScore(d.type==='boss'?400:150,p.x,p.y-20);burst(p.x,p.y,palette[d.color].glow,24,100);tone(290,.22,'triangle',.065,880);hud(true);return true
}
function updateBuffs(dt){
 const p=game.player;
 if(hasBuff(p,'green')&&p.shield===0){
  p.shieldCD=Math.max(0,p.shieldCD-dt);
  if(p.shieldCD<=0){p.shield=3;burst(p.x,p.y,'#a9ef63',10,45);msg('護盾已恢復')}
 }
 if(hasBuff(p,'blue')){
  p.waterCD-=dt;
  if(p.waterCD<=0){p.waterCD+=10;if(game.health<game.maxHealth){game.health++;burst(p.x,p.y,'#65d7ff',10,40);msg('流水回復 · 生命 +1')}}
 }
}
function update(dt){
 if(state!=='playing')return;const g=game,p=g.player;g.time+=dt;g.waveTime+=dt;g.spawnClock-=dt;g.msgT-=dt;g.stageFlash=Math.max(0,g.stageFlash-dt);g.flash=Math.max(0,g.flash-dt);g.shake=Math.max(0,g.shake-dt);p.immune=Math.max(0,p.immune-dt);p.shotCD=Math.max(0,p.shotCD-dt);p.expelCD=Math.max(0,p.expelCD-dt);updateBuffs(dt);
 const left=keys.has('ArrowLeft')||keys.has('KeyA'),right=keys.has('ArrowRight')||keys.has('KeyD'),up=keys.has('ArrowUp')||keys.has('KeyW'),down=keys.has('ArrowDown')||keys.has('KeyS');
 p.absorb=pressed('KeyZ')||pressed('KeyK');
 let dx=Number(right)-Number(left),dy=Number(down)-Number(up),v=p.absorb?98:160;
 if(joystick.id!==null){dx=joystick.x;dy=joystick.y}else if(dx&&dy){dx*=.707;dy*=.707}
 p.x=clamp(p.x+dx*v*dt,27,333);p.y=clamp(p.y+dy*v*dt,DEFENSE_Y,417);
 if((pressed('Space')||pressed('KeyJ'))&&!p.absorb&&p.shotCD<=0)playerShot();
 if(isBoss()&&!g.bossSpawned){g.bossSpawned=true;spawnEnemy(waveColor(g.wave),'boss',180)}
 if(g.spawnClock<=0){const c=waveColor(g.wave),forced=g.wave%3===2&&g.waveTime>14?counter[waveColor(g.wave+1)]:null;let col=forced&&Math.random()<.6?forced:(Math.random()<.68?c:pick(colors));const first=g.wave===1&&g.time<2;if(first)col='red';g.spawnCount++;const tier=!first&&(g.spawnCount===2||Math.random()<.30)?'medium':'normal';spawnEnemy(col,tier,first?180:null);if(g.wave>=4&&Math.random()<.25)spawnEnemy(pick(colors),Math.random()<.30?'medium':'normal',rand(36,324));g.spawnClock=isBoss()?3.1:Math.max(.72,1.7-(g.wave-1)*.095)}
 if(!isBoss()&&g.waveTime>=WAVE_SECONDS)nextWave();
 // movement and enemy fire
 for(const e of g.enemies){if(e.dead)continue;e.age+=dt;e.flash=Math.max(0,e.flash-dt);
  if(e.type==='boss'){e.y=Math.min(84,e.y+e.v*dt);if(e.y>=84)e.x=180+Math.sin(e.age*.85)*96;}
  else{e.y+=e.v*dt;e.x=clamp(e.originX+Math.sin(e.age*1.2+e.phase)*17,18,342)}
  e.shot-=dt;if(e.shot<=0&&e.y>24&&e.y<(e.type==='boss'?330:DEFENSE_Y)){
   const boss=e.type==='boss',speed=boss?108:85+Math.min(g.wave*3,38);
   if(boss){ // Preserve the original boss spread and tracking.
    const a=Math.atan2(p.y-e.y,p.x-e.x);
    for(const spread of [-.45,-.22,0,.22,.45]){const aa=a+spread;g.danger.push({x:e.x,y:e.y+8,vx:Math.cos(aa)*speed,vy:Math.sin(aa)*speed,color:e.color,t:6,r:4})}
   }else{
    // Small monsters shoot straight downward; medium monsters aim at the player within ±45° of down.
    const a=e.type==='normal'?0:clamp(Math.atan2(p.x-e.x,p.y-e.y),-Math.PI/4,Math.PI/4);
    g.danger.push({x:e.x,y:e.y+8,vx:Math.sin(a)*speed,vy:Math.cos(a)*speed,color:e.color,t:6,r:3});
   }
   e.shot=boss?Math.max(.88,1.8-g.wave*.05):rand(3.2,6.2);if(boss)tone(90,.11,'triangle',.015,130)
  }
  if(e.type!=='boss'&&e.y>=GATE_Y-7){e.dead=true;damageGate(1);continue}
  if(distance(e,p)<e.r+13){damagePlayer();if(e.type!=='boss'){e.dead=true;burst(e.x,e.y,palette[e.color].base,8,60)}}
 }
 if(state!=='playing')return;
 for(const b of g.bullets){b.y+=b.v*dt;b.t-=dt;b.age+=dt;if(b.y<0)b.t=0;for(const e of g.enemies){if(e.dead||b.t<=0)continue;if(distance(e,b)<e.r+b.r){b.t=0;hit(e,1,b.color);break}}}
 for(const x of g.expels){x.y+=x.v*dt;x.t-=dt;if(x.y< -30)x.t=0;for(const e of g.enemies){if(!e.dead&&!x.already.has(e)&&distance(e,x)<e.r+x.r){x.already.add(e);hit(e,4,x.color,true);burst(e.x,e.y,palette[x.color].glow,8,60)}}}
 for(const b of g.danger){b.x+=b.vx*dt;b.y+=b.vy*dt;b.t-=dt;if(b.x<-8||b.x>368||b.y>480)b.t=0;if(b.t>0&&distance(b,p)<13+b.r){b.t=0;damagePlayer()}}
 if(state!=='playing')return;
 let target=null;
 if(p.absorb){target=g.drops.filter(d=>d.t>0&&(!p.seal||d.type==='boss')&&Math.abs(d.x-p.x)<105&&d.y<p.y+35&&distance(d,p)<300).sort((a,b)=>Number(b.type==='boss')-Number(a.type==='boss')||distance(a,p)-distance(b,p))[0];if(!target&&g.msgT<0)msg(p.seal?'先釋放牢籠玉璽 · 魔王玉璽仍可封印':'靠近掉落的玉璽再封印',1.0)}
 for(const d of g.drops){d.t-=dt;d.pull=d===target;
 if(d.pull){let a=Math.atan2(p.y-d.y,p.x-d.x);d.x+=Math.cos(a)*215*dt;d.y+=Math.sin(a)*215*dt;d.t=Math.max(d.t,1.2);if(distance(d,p)<18)sealDrop(d)}
 else {d.y=Math.min(427,d.y+42*dt)}
 }
 g.bullets=g.bullets.filter(b=>b.t>0);g.expels=g.expels.filter(b=>b.t>0);g.enemies=g.enemies.filter(e=>!e.dead);g.drops=g.drops.filter(d=>d.t>0);g.danger=g.danger.filter(b=>b.t>0);
 for(const v of g.particles){v.x+=v.vx*dt;v.y+=v.vy*dt;v.t-=dt;v.vy+=10*dt}g.particles=g.particles.filter(v=>v.t>0);
 for(const f of g.floating){f.y-=25*dt;f.t-=dt}g.floating=g.floating.filter(f=>f.t>0);
 hudTick+=dt;if(hudTick>.12){hudTick=0;hud()}
}
const hudText=(id,value)=>{const el=$(id),v=String(value);if(el.textContent!==v)el.textContent=v};
function hud(force=false){
 const g=game,p=g?.player,col=p?.color||'violet',form=heroKey(p),wave=g?.wave||1;
 hudText('score',String(g?.score||0).padStart(6,'0'));hudText('combo','×'+(g?.combo||1).toFixed(1));hudText('wave','WAVE '+String(wave).padStart(2,'0'));hudText('phase',g?('第'+waveRound(wave)+'輪 · '+familyName(waveFamily(wave))+(isBoss()?'魔王':'魔物')):'等待挑戰');hudText('clock',fmt(g?.time||0));
 hudText('message',g?(g.msgT>0?g.message:(p.seal?'可釋放玉璽，貫穿魔物':'封印玉璽，取得能力')):'封印之門等待守護者');
 if(force||hud.lastColor!==col){$('currentDot').style.background=palette[col].glow;$('currentDot').style.color=palette[col].glow;}hudText('currentName',form==='rider'?'末日騎士':form==='speed'?'SPEED Rider':palette[col].title);if(force||hud.lastColor!==col)$('currentName').style.color=palette[col].glow;
 hudText('sealName',sealLabel(p?.seal));$('sealName').style.color=p?.seal?palette[p.seal.color].glow:'';
 const sealKey=p?.seal?[p.seal.family,p.seal.color,p.seal.type].join('-'):'';
 if(force||hud.lastForm!==form){drawCanvas('portrait',heroSprites[form].normal);hud.lastForm=form}hud.lastColor=col;
 if(force||hud.sealKey!==sealKey){drawSealIcon(p?.seal);hud.sealKey=sealKey}
 const buffKey=(p?.bossSeals||[]).map(d=>d.family+d.color).join(',');
 if(force||hud.buffKey!==buffKey){
  for(let i=0;i<2;i++){const d=p?.bossSeals[i];for(const prefix of ['bossSlot','mobileBossSlot']){drawCanvas(prefix+i,d?sealArt(d):null);$(prefix+i).setAttribute('aria-label',d?sealLabel(d):'魔王玉璽空位');$(prefix+i).title=d?sealLabel(d):'魔王玉璽空位'}}
  hud.buffKey=buffKey
 }
 for(let i=0;i<2;i++){const d=p?.bossSeals[i];const info=d?(d.color==='green'?(p.shield?'盾 '+p.shield:'盾 '+Math.ceil(p.shieldCD)+'秒'):d.color==='blue'?'回復 '+Math.ceil(p.waterCD)+'秒':'範圍 ↑'):'空位';hudText('bossInfo'+i,info);hudText('mobileBossInfo'+i,d?(d.color==='green'?(p.shield?String(p.shield):Math.ceil(p.shieldCD)+'s'):d.color==='blue'?Math.ceil(p.waterCD)+'s':'↑'):'')}

 function bars(el,value,max){if(el.dataset.value!==String(value)||el.children.length!==max){el.replaceChildren();for(let i=0;i<max;i++){const n=document.createElement('i');if(i>=value)n.className='off';el.append(n)}el.dataset.value=value}}
 bars($('health'),Math.min(g?.health??5,12),Math.min(g?.maxHealth??5,12));bars($('gate'),g?.gate??8,8);hudText('healthTotal',(g?.health??5)+'/'+(g?.maxHealth??5));hudText('mobileHealth','命 '+(g?.health??5)+'/'+(g?.maxHealth??5));hudText('mobileGate','門 '+(g?.gate??8)+'/8');hudText('mobileSeal',p?.seal?(p.seal.type==='medium'?'中':'小')+palette[p.seal.color].name+'玉璽':'空位');if(force||hud.mobileColor!==sealKey){$('mobileSeal').style.color=palette[p?.seal?.color||col].glow;hud.mobileColor=sealKey;}
 const next=waveColor(wave+1),bossWave=wave%3===0?wave:Math.ceil(wave/3)*3,bcol=waveColor(bossWave);
 function forecast(which,c,f){const k=which+'Last',key=c+f;if(hud[k]!==key||force){const a=$(which+'Color'),b=$(which+'Counter');a.textContent=zh(c)+(which==='boss'?'魔王':'魔物');a.style.color=palette[c].glow;b.textContent=zh(counter[c]);b.style.color=palette[counter[c]].glow;drawCanvas(which+'Monster',monsters[f][c][which==='boss'?'boss':'normal']);hud[k]=key}}
 forecast('next',next,waveFamily(wave+1));forecast('boss',bcol,waveFamily(bossWave));
 hudText('nextTime',g?(isBoss()?'魔王擊倒後':fmt(WAVE_SECONDS-g.waveTime)):'00:25');
 hudText('bossTime',g?(isBoss()?'現正出現':fmt((bossWave-wave)*WAVE_SECONDS-g.waveTime)):'00:50');
}
function sprite(g,img,x,y,w,h){g.drawImage(img,Math.round(x-w/2),Math.round(y-h/2),Math.round(w),Math.round(h))}
function spriteFit(g,img,x,y,w,h){let scale=Math.min(w/img.width,h/img.height);sprite(g,img,x,y,img.width*scale,img.height*scale)}
function line(x1,y1,x2,y2,col,width=1){ctx.strokeStyle=col;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(Math.round(x1),Math.round(y1));ctx.lineTo(Math.round(x2),Math.round(y2));ctx.stroke()}
function ring(x,y,r,col){for(let a=0;a<Math.PI*2;a+=.21)rect(ctx,x+Math.cos(a)*r,y+Math.sin(a)*r,2,2,col)}
// Compact, high-contrast in-field HP bars: no hitbox or gameplay changes.
function fieldHealth(x,y,w,hp,max,color,label=''){
 const left=Math.round(x-w/2),top=Math.round(y),ratio=clamp(hp/Math.max(1,max),0,1);
 rect(ctx,left,top,w,11,'#d0b8d8');rect(ctx,left+1,top+1,w-2,9,'#231927');
 const fill=Math.round((w-4)*ratio);
 if(fill>0)rect(ctx,left+2,top+2,fill,7,ratio<=.25?'#e65b68':color);
 ctx.save();ctx.font='bold 8px monospace';ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.lineWidth=2;ctx.strokeStyle='#120b1c';ctx.fillStyle='#fff3e9';
 const text=label+Math.max(0,hp)+'/'+max;
 ctx.strokeText(text,Math.round(x),top+5.5);ctx.fillText(text,Math.round(x),top+5.5);ctx.restore();
}
function draw(t){
 ctx.clearRect(0,0,W,H);ctx.save();
 if(game?.shake>0)ctx.translate(Math.round(rand(-2,2)),Math.round(rand(-2,2)));
 ctx.drawImage(bg,0,0);
 // subtle lava fire at fortress edges, animated ritual circles
 for(let i=0;i<7;i++){let s=t*.001+i*.73, yy=46+i*61;for(let x of [11,348]){rect(ctx,x-3,yy+3,7,6,'#422536');rect(ctx,x-2,yy-4-Math.floor((Math.sin(s*8)+1)*2),4,9,'#a35142');rect(ctx,x-1,yy-2,2,5,'#f3a26a')}}
 for(let i=0;i<5;i++){let xx=40+i*70;rect(ctx,xx,444,3,2,'#e1a6f2')}line(25,GATE_Y,335,GATE_Y,'#98629b',1);
 const f=(Math.sin(t*.003)+1)*.5;ring(180,462,12+f*3,'#b68bda');
 if(!game){ // an intentional attract-mode tableau in the arena
  for(let i=0;i<6;i++){let c=colors[i%3],x=43+(i%3)*137,y=44+Math.floor(i/3)*56+Math.sin(t*.002+i)*4;spriteFit(ctx,monsters.nature[c][i<3?'normal':'medium'],x,y,i<3?32:37,i<3?28:32)}
  spriteFit(ctx,heroSprites.violet.normal,180,395,57,54);
  ctx.restore();return
 }
 const g=game,p=g.player;
 // visual boundary between the arena and the player's defensive zone
 ctx.fillStyle='#7e45990a';ctx.fillRect(22,DEFENSE_Y,316,GATE_Y-DEFENSE_Y);
 for(let x=23;x<337;x+=12)rect(ctx,x,DEFENSE_Y,4,1,'#4b3058');
 // score relics and suction effects
 for(const d of g.drops){const color=palette[d.color].glow;if(d.t<2&&Math.floor(t/90)%2===0)continue;const size=d.type==='boss'?22:d.type==='medium'?19:16;ring(d.x,d.y,size*.52+(Math.sin(t*.009)+1),d.type==='boss'?'#f6cc6a':color);spriteFit(ctx,sealArt(d),d.x,d.y,size,size+1);if(d.pull){for(let k=0;k<7;k++){let q=((k/7+t*.0015)%1),xx=d.x+(p.x-d.x)*q,yy=d.y+(p.y-d.y)*q;rect(ctx,xx,yy,2,2,color)}}}
 if(p.absorb){let col='#c89cf9';for(let i=0;i<4;i++){let r=17+i*8+Math.sin(t*.01+i)*3;for(let a=.8;a<Math.PI*2-.8;a+=.24){const x=p.x+Math.cos(a)*r,y=p.y+2+Math.sin(a)*r*.65;rect(ctx,x,y,2,2,col)}}for(let i=0;i<18;i++){let a=(i/18)*Math.PI*2+t*.004,r=22+((t*.022+i*17)%85);rect(ctx,p.x+Math.cos(a)*r,p.y+Math.sin(a)*r,2,2,'#975fc1')}}
 // projectiles
 for(const b of g.bullets){const size=(b.r>3?1.42:1)*1.5;
  if(b.art){ // Only neutral rider shots use weapon art; elemental shots keep their original sprites.
   ctx.save();ctx.translate(Math.round(b.x),Math.round(b.y));ctx.rotate(b.age*(b.art==='rider'?11:7));spriteFit(ctx,riderShots[b.art],0,0,10*size,10*size);ctx.restore()
  }else{const img=shots[b.color][Math.floor(b.age*15)%3];spriteFit(ctx,img,b.x,b.y,10*size,(b.color==='violet'?10:14)*size)}
 }
 for(const x of g.expels){let c=palette[x.color];ring(x.x,x.y,18,c.glow);ring(x.x,x.y+7,13,c.light);spriteFit(ctx,sealArt(x),x.x,x.y,28,30);for(let j=0;j<8;j++)rect(ctx,x.x+Math.sin(j*2.4+t*.01)*13,x.y+11+j*3,3,4,c.shadow)}
 for(const b of g.danger){let c=palette[b.color];rect(ctx,b.x-b.r-1,b.y-b.r-1,b.r*2+2,b.r*2+2,'#160e21');rect(ctx,b.x-b.r,b.y-b.r,b.r*2,b.r*2,c.light);rect(ctx,b.x-1,b.y-1,2,2,'#fff3db')}
 for(const e of g.enemies){if(e.dead)continue;let bob=Math.sin(e.age*8)*1.2,sz=e.type==='boss'?2.25:e.type==='medium'?1.15:1;ctx.globalAlpha=e.flash>0?.55:1;spriteFit(ctx,monsterArt(e),e.x,e.y+bob,32*sz,28*sz);ctx.globalAlpha=1;
  if(e.type==='boss'){rect(ctx,e.x-43,e.y-43,86,7,'#120c1c');rect(ctx,e.x-41,e.y-41,82*clamp(e.hp/e.maxhp,0,1),3,palette[e.color].glow);ctx.font='bold 8px monospace';ctx.textAlign='center';ctx.fillStyle='#e9c9f3';ctx.fillText('BUG',Math.round(e.x),Math.round(e.y-46))}
  else if(e.hp<e.maxhp){rect(ctx,e.x-9,e.y-17,18,3,'#130f1e');rect(ctx,e.x-8,e.y-16,16*clamp(e.hp/e.maxhp,0,1),1,palette[e.color].glow)}
 }
 // character grounded shadow, base cage, palm effects
 rect(ctx,p.x-25,p.y+26,50,4,'#08061088');
 if(p.immune<=0||Math.floor(p.immune*13)%2===0){spriteFit(ctx,heroSprites[heroKey(p)][p.absorb?'absorb':'normal'],p.x,p.y,57,54)}
 if(p.seal){rect(ctx,p.x-2,p.y+10,4,3,palette[p.seal.color].glow)}
 if(hasBuff(p,'green')&&p.shield>0){for(let i=0;i<p.shield;i++){const a=(-2+i)*.58;rect(ctx,p.x+Math.sin(a)*28-2,p.y-10-Math.cos(a)*21,4,4,'#a9ef63')}ring(p.x,p.y,31,'#619a4a')}
 for(const v of g.particles){ctx.globalAlpha=clamp(v.t/.35,0,1);rect(ctx,v.x,v.y,v.size,v.size,v.color)}ctx.globalAlpha=1;
 ctx.font='bold 10px monospace';ctx.textAlign='center';for(const f of g.floating){ctx.globalAlpha=clamp(f.t/.4,0,1);ctx.fillStyle='#120b16';ctx.fillText(f.text,Math.round(f.x+1),Math.round(f.y+1));ctx.fillStyle=f.color;ctx.fillText(f.text,Math.round(f.x),Math.round(f.y))}ctx.globalAlpha=1;
 // Place both meters after effects so they stay readable during combat.
 fieldHealth(p.x,p.y+29,48,g.health,g.maxHealth,'#db687f');
 fieldHealth(W/2,GATE_Y+20,88,g.gate,8,'#a786e5','GATE ');
 if(g.stageFlash>0){ctx.globalAlpha=Math.min(1,g.stageFlash*1.4);rect(ctx,70,190,220,44,'#140d20e8');rect(ctx,70,190,220,1,'#ac83c5');rect(ctx,70,233,220,1,'#ac83c5');ctx.fillStyle='#e8caf8';ctx.font='bold 20px monospace';ctx.fillText(isBoss()?'BUG':'WAVE '+String(g.wave).padStart(2,'0'),180,217);ctx.globalAlpha=1}
 if(g.flash>0){ctx.fillStyle='#e5556540';ctx.fillRect(0,0,W,H)}ctx.restore()
}
let lastDraw=0,lastVisualState='';
function frame(now){let dt=Math.min(.20,Math.max(0,(now-last)/1000));last=now;while(dt>0&&state==='playing'){const step=Math.min(.025,dt);update(step);dt-=step}if(state==='playing'||state!==lastVisualState||(state==='start'&&now-lastDraw>(touchDevice?32:15))){draw(now);lastDraw=now;lastVisualState=state}requestAnimationFrame(frame)}
function onKey(e,down){if(e.target.tagName==='INPUT')return;const valid=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyA','KeyS','KeyD','Space','KeyJ','KeyZ','KeyK','KeyX','KeyL','Escape','KeyP'];if(!valid.includes(e.code))return;if(state==='playing'||state==='paused')e.preventDefault();
 if(down){if((e.code==='Escape'||e.code==='KeyP')&&!e.repeat){pause();return}if(state==='playing'){if((e.code==='KeyX'||e.code==='KeyL')&&!keys.has(e.code))expel();keys.add(e.code)}}else keys.delete(e.code)}
window.addEventListener('keydown',e=>onKey(e,true));window.addEventListener('keyup',e=>onKey(e,false));window.addEventListener('blur',()=>{clearInputs();if(state==='playing')pause()});document.addEventListener('visibilitychange',()=>{if(document.hidden&&state==='playing')pause()});
// Mobile browser chrome and HUD reflow may emit resize while a thumb is
// still down. Don't reset the live control vector. Only a genuine orientation
// change, leaving the page, pause, or the owning contact's end cancels it.
window.addEventListener('orientationchange',clearInputs);
// Native selection and long-press callouts are not game controls.
// Guard both the Pointer Events and legacy Safari gesture paths.
const isEditable=target=>!!target?.closest?.('input,textarea,[contenteditable="true"]');
const isArcadeTarget=target=>!!target?.closest?.('.cabinet');
const selectionLocked=()=>state==='playing'||!!window.matchMedia?.('(max-width:660px), (pointer:coarse) and (max-width:1100px)').matches;
function clearBrowserSelection(){
 if(isEditable(document.activeElement))return;
 const selection=window.getSelection?.();
 if(selection&&!selection.isCollapsed)selection.removeAllRanges();
}
function preventArcadeSelection(e){
 if(selectionLocked()&&isArcadeTarget(e.target)&&!isEditable(e.target)){
  if(e.cancelable)e.preventDefault();
  clearBrowserSelection();
 }
}
for(const event of ['selectstart','dragstart','contextmenu'])document.addEventListener(event,preventArcadeSelection,{capture:true});
// iOS Safari's legacy multi-finger gesture events must not take over gameplay.
for(const event of ['gesturestart','gesturechange'])document.addEventListener(event,e=>{if(state==='playing')prevent(e)},{passive:false,capture:true});
if(!nativeTouch)document.addEventListener('touchmove',e=>{
 if(state==='playing'&&isArcadeTarget(e.target)&&!isEditable(e.target)&&e.cancelable)e.preventDefault();
},{passive:false,capture:true});
document.addEventListener('selectionchange',()=>{if(state==='playing')clearBrowserSelection()});

let ranksReturn='startMenu';
$('mobileRanks').onclick=()=>{
 if(state==='playing')return;
 ranksReturn=state==='paused'?'pauseMenu':state==='ended'?'endMenu':'startMenu';
 scoreRows();setOverlay('ranksMenu')
};
$('ranksBack').onclick=()=>setOverlay(ranksReturn);
$('start').onclick=newGame;$('retry').onclick=newGame;$('how').onclick=()=>setOverlay('helpMenu');$('back').onclick=()=>setOverlay('startMenu');$('pause').onclick=pause;$('resume').onclick=pause;$('quit').onclick=home;$('endHome').onclick=home;$('sound').onclick=()=>{muted=!muted;$('sound').textContent=muted?'音效 OFF':'音效 ON';if(!muted){activateAudio();tone(400,.09,'triangle',.03,600)}};
$('saveForm').onsubmit=async e=>{
 e.preventDefault();if(state!=='ended'||$('saveScoreButton').disabled)return;
 const finished=game,identity=roundPlayer,button=$('saveScoreButton'),code=guestCodeValue();
 button.disabled=true;$('guestCode').disabled=true;$('savedNotice').textContent='正在同步雲端…';$('savedNotice').classList.remove('hidden');
 try{
  const {player,error}=await identity;if(error||!player)throw Error('無法確認遊玩角色，請重新挑戰');
  const ranking=await rankingModule,result=await ranking.submitScore(player,finished.score,code);
  if(game!==finished||state!=='ended')return;
  rememberGuestName(player,code);$('saveForm').classList.add('hidden');$('savedNotice').textContent=result.improved?'雲端紀錄已登錄':'已保留個人最高紀錄';
 }catch(err){
  if(game!==finished||state!=='ended')return;
  $('savedNotice').textContent='雲端登錄失敗：'+(err.code==='auth/operation-not-allowed'?'旅客驗證尚未開啟':err.code==='PERMISSION_DENIED'||err.code==='permission-denied'?(code?'旅客暱稱尚未開啟，可清空暱稱後重試':'排行榜權限尚未開啟'):err.message||'請稍後重試');
  button.disabled=false;$('guestCode').disabled=$('guestNameField').hidden;
 }
};
hud(true);requestAnimationFrame(frame);

$('start').disabled=false;$('start').textContent='開始挑戰';
}
spritesReady.then(initializeGame).catch(error=>{
 const button=document.getElementById('start');button.disabled=true;button.textContent='素材載入失敗';
 const message=document.getElementById('message');if(message)message.textContent='請確認 assets 資料夾完整或重新整理。';
 console.error(error);
});
