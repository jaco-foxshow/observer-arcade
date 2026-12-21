'use strict';
const $=id=>document.getElementById(id),canvas=$('game');
let ctx=canvas.getContext('2d',{alpha:false});
ctx.imageSmoothingEnabled=false;
const W=480,H=270,PLAYER_X=102,ROAD_TOP=120,ROAD_BOTTOM=250,DOOR_Y=98,MAX_HP=3,PAY=100,TIP=50,COLLISION_COST=100;
const LANE_Y=[141,184,227],BASE_SPEED=92,OLLIE_PAY=50,AIR_TIP=50,ORDER_BONUS_FACTOR=5,THROW_FRONTAGE=58,ROAD_GAP=68,PHOTO_PAY=200,PHOTO_HALF=48,PHOTO_HERO_HALF=27,PHOTO_MIN_JUMP=12;
const TAU=Math.PI*2,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),pick=a=>a[Math.floor(Math.random()*a.length)],rand=(a,b)=>a+Math.random()*(b-a),money=n=>'$'+Math.round(n).toLocaleString('en-US'),padded=n=>'$'+Math.round(n).toString().padStart(6,'0');
const colors=['#f3be61','#db8067','#7bacb3','#b59cc2','#c1b98a','#85a88b'];
const carColors=['#d76e5a','#6aa3bd','#e9bd59','#8aba8b','#b49ac1','#e9dcc6'];
// The original Taipei route remains one district; eight supplied panoramas form the other districts.
const DISTRICTS=[
 {name:'台北',english:'TAIPEI',scenes:['taipei-station','taipei-memorial','taipei-xinyi']},
 {name:'新竹',english:'HSINCHU',scenes:['scene-hsinchu']},
 {name:'台中',english:'TAICHUNG',scenes:['scene-taichung']},
 {name:'嘉義',english:'CHIAYI',scenes:['scene-chiayi']},
 {name:'台南',english:'TAINAN',scenes:['scene-tainan']},
 {name:'高雄',english:'KAOHSIUNG',scenes:['scene-kaohsiung']},
 {name:'花蓮',english:'HUALIEN',scenes:['scene-hualien']},
 {name:'宜蘭',english:'YILAN',scenes:['scene-yilan']},
 {name:'基隆',english:'KEELUNG',scenes:['scene-keelung']}
];
const districtFor=n=>DISTRICTS[(n-1)%DISTRICTS.length];
const initialOrders=[1,2,2,1,2,2,1,2,2,1,2,2,1,2,2,1,2,2];
let best=0;try{best=Number(localStorage.getItem('pizza-boy-best-v01'))||0}catch(e){}
$('best').textContent=padded(best);
const state={mode:'menu',stage:1,score:0,stock:30,maxStock:30,hp:3,progress:0,speed:BASE_SPEED,stageEnd:3200,lane:1,y:LANE_Y[1],carryPenalty:0,combo:0,peakCombo:0,stageOrdersDone:0,olliePay:0,airPay:0,blockPay:0,lastBlockBonus:0,photoPay:0,photoCount:0,photos:[],settlement:null,trick:'grab',trickTier:0,jumpStart:-100,jumpEnd:-100,t:0,throwUntil:-100,hurtUntil:-100,throwAt:-100,stageStart:0,stageBanner:0,houses:[],obstacles:[],sewers:[],flights:[],fx:[],delivered:0,orders:0,sewerCount:0,loss:0,deliveryPay:0,tipPay:0,sewerPay:0,penaltyPay:0,dirty:true,toastUntil:0,shake:0};
let muted=false;try{muted=localStorage.getItem('pizza-boy-muted')==='1'}catch(e){}
// Web Audio is unlocked on a real interaction, including mobile touch and keyboard.
let audio=null,master=null,sfxBus=null,musicBus=null,resumePromise=null;
const musicVoices=new Set();
let musicNext=0,musicStep=0,musicActive=false;
function audioReady(){
 if(muted)return null;
 try{
  if(!audio){
   const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return null;
   audio=new AC();
   master=audio.createGain();master.gain.value=.54;master.connect(audio.destination);
   sfxBus=audio.createGain();sfxBus.gain.value=.65;sfxBus.connect(master);
   musicBus=audio.createGain();musicBus.gain.value=.62;musicBus.connect(master);
  }
  if(audio.state==='running')return Promise.resolve();
  if(!resumePromise&&audio.state!=='closed'){
   resumePromise=audio.resume().catch(()=>{}).finally(()=>{resumePromise=null});
  }
  return resumePromise;
 }catch(e){return null}
}
for(const event of ['pointerdown','touchend','keydown','click'])document.addEventListener(event,()=>{if(!muted&&(!audio||audio.state!=='running'))audioReady()},{capture:true,passive:true});
function voice(freq,dur,wave,vol,end,t,bus,voices){
 if(!audio||!bus||muted||audio.state!=='running')return;
 try{
  const o=audio.createOscillator(),g=audio.createGain();
  o.type=wave;o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(Math.max(30,end),t+dur);
  g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(Math.max(.002,vol),t+Math.min(.009,dur/3));g.gain.exponentialRampToValueAtTime(.001,t+dur);
  o.connect(g);g.connect(bus);o.start(t);o.stop(t+dur+.02);
  if(voices)voices.add(o);
  o.onended=()=>{if(voices)voices.delete(o);o.disconnect();g.disconnect()};
 }catch(e){}
}
function tone(freq,dur=.08,wave='triangle',vol=.3,end=freq,delay=0){
 if(!audio||audio.state!=='running')return;
 voice(freq,dur,wave,vol,end,audio.currentTime+delay,sfxBus);
}
function playSfx(k){if(k==='throw')tone(420,.10,'triangle',.20,860);else if(k==='jump')tone(210,.23,'sine',.33,610);else if(k==='deliver'){tone(720,.11,'sine',.28,910);tone(1080,.1,'triangle',.18,1300,.065)}else if(k==='tip'){[523,659,784,1047].forEach((f,i)=>tone(f,.16,'triangle',.25,f,i*.065))}else if(k==='sewer'){tone(160,.13,'square',.13,240);tone(880,.16,'sine',.25,1230,.09)}else if(k==='ollie'){tone(Math.min(1100,450+state.combo*40),.12,'triangle',.24,1050);tone(980,.08,'sine',.18,1350,.08)}else if(k==='unlock'){[523,659,784,1047,1319].forEach((f,i)=>tone(f,.15,'triangle',.24,f,i*.068))}else if(k==='photo'){tone(1050,.045,'square',.13,650);tone(420,.055,'triangle',.23,1350,.043);tone(1319,.13,'sine',.22,1568,.11)}else if(k==='hurt'){tone(150,.25,'sawtooth',.23,55)}else if(k==='miss'){tone(200,.12,'triangle',.20,80)}else if(k==='stage'){[392,523,659,784].forEach((f,i)=>tone(f,.2,'triangle',.23,f,i*.1))}else if(k==='end'){[392,330,262].forEach((f,i)=>tone(f,.26,'triangle',.22,f,i*.16))}}

function sfx(k){
 if(muted)return;
 if(audio&&audio.state==='running'){playSfx(k);return}
 const pending=audioReady();
 if(pending)pending.then(()=>{if(!muted&&audio&&audio.state==='running')playSfx(k)});
}
// Original looping 8-bit skate groove: 8 bars; no external audio or copyrighted track.
const melody=[
  72,76,79,null,76,74,72,67, 69,72,76,79,76,null,72,74,
  77,81,79,77,76,74,72,null, 71,74,77,null,79,77,74,71,
  72,76,79,81,79,76,74,72, 69,72,76,null,79,76,72,69,
  77,81,84,81,79,77,76,74, 71,74,79,77,74,71,72,null
];
const bassRoots=[48,45,53,43,48,45,53,43];
const note=m=>440*Math.pow(2,(m-69)/12);
const BEAT=.235;
function stopMusic(){
 if(!musicActive&&!musicVoices.size)return;
 for(const v of musicVoices){try{v.stop()}catch(e){}}
 musicVoices.clear();musicActive=false;musicNext=0;musicStep=0;
}
function musicTick(){
 if(muted||document.hidden||state.mode!=='playing'||!audio||audio.state!=='running'){stopMusic();return}
 const now=audio.currentTime;
 if(!musicActive){musicActive=true;musicNext=now+.03}
 // A paused/backgrounded tab never schedules a backlog.
 if(musicNext<now-.3)musicNext=now+.03;
 while(musicNext<now+.15){
  const i=musicStep%melody.length,m=melody[i],root=bassRoots[Math.floor(i/8)],t=musicNext;
  if(m!==null)voice(note(m),BEAT*.83,'triangle',.19,note(m),t,musicBus,musicVoices);
  if(i%2===0){const b=note(root+(i%4===2?7:0));voice(b,BEAT*.9,'triangle',.23,b,t,musicBus,musicVoices)}
  if(i%4===0)voice(125,.105,'sine',.19,45,t,musicBus,musicVoices);
  if(i%4===2)voice(214,.055,'triangle',.085,89,t,musicBus,musicVoices);
  if(i%2===1)voice(3100,.035,'triangle',.025,1700,t,musicBus,musicVoices);
  musicStep++;musicNext+=BEAT;
 }
}
function soundLabel(){$('sound').textContent=muted?'♫ 靜音':'♫ 音樂＋音效';$('sound').setAttribute('aria-pressed',String(!muted))}
soundLabel();$('sound').onclick=()=>{
 muted=!muted;
 try{localStorage.setItem('pizza-boy-muted',muted?'1':'0')}catch(e){}
 soundLabel();if(master)master.gain.setValueAtTime(muted?0:.54,audio.currentTime);
 if(muted)stopMusic();else{const p=audioReady();if(p)p.then(()=>tone(650,.1))}
};
const presses=new Map(),keys=new Set(),buttons=[...document.querySelectorAll('[data-control]')];
function clearInput(){presses.clear();keys.clear();for(const b of buttons)b.classList.remove('active')}
function updateButtonState(){for(const b of buttons)b.classList.toggle('active',[...presses.values()].includes(b.dataset.control))}
function moveLane(dir){state.lane=clamp(state.lane+dir,0,LANE_Y.length-1);state.y=LANE_Y[state.lane]}
function press(k,id){if(state.mode!=='playing'||presses.has(id))return;presses.set(id,k);updateButtonState();if(k==='throw')throwPizza();if(k==='jump')jump();if(k==='up')moveLane(-1);if(k==='down')moveLane(1)}
function release(id){presses.delete(id);updateButtonState()}
const keyMap={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'throw',ArrowRight:'jump',KeyW:'up',KeyS:'down',KeyA:'throw',KeyD:'jump',Space:'jump'};
window.addEventListener('keydown',e=>{if(state.mode==='help'){if(e.code==='Escape'){e.preventDefault();closeBriefing();return}const k=keyMap[e.code];if(k&&e.code!=='Space'){e.preventDefault();if(!e.repeat)practiceAction(k)}return}if(e.code==='Escape'){if(state.mode==='playing'||state.mode==='paused'){e.preventDefault();pause()}return}const k=keyMap[e.code];if(!k||state.mode!=='playing')return;e.preventDefault();if(!keys.has(e.code)){keys.add(e.code);press(k,'key:'+e.code)}});
window.addEventListener('keyup',e=>{if(keyMap[e.code]){keys.delete(e.code);release('key:'+e.code)}});
// Touch controls use one independent touch ID per finger, avoiding native click/long-press
// actions on a mobile browser. Pointer events are retained for mouse and pen.
const cancelNative=e=>{if(e.cancelable)e.preventDefault()};
let lastTouchAt=-Infinity;
function touchControlStart(e,k){
 cancelNative(e);lastTouchAt=performance.now();
 for(const t of e.changedTouches)press(k,'touch:'+t.identifier)
}
function touchControlEnd(e){
 let own=false;
 for(const t of e.changedTouches){
  const id='touch:'+t.identifier;
  if(presses.has(id)){own=true;release(id)}
 }
 if(own){lastTouchAt=performance.now();cancelNative(e)}
}
for(const b of buttons){
 b.addEventListener('touchstart',e=>touchControlStart(e,b.dataset.control),{passive:false});
 b.addEventListener('touchmove',cancelNative,{passive:false});
 b.addEventListener('pointerdown',e=>{
  if(e.pointerType==='touch'||e.button!==0)return;
  cancelNative(e);try{b.setPointerCapture(e.pointerId)}catch(_){}
  press(b.dataset.control,'pointer:'+e.pointerId)
 });
 for(const ev of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(ev,e=>{
  if(e.pointerType==='touch')return;cancelNative(e);release('pointer:'+e.pointerId)
 });
 for(const ev of ['contextmenu','dragstart','selectstart','dblclick'])b.addEventListener(ev,cancelNative);
 b.addEventListener('click',cancelNative);
}
for(const ev of ['touchend','touchcancel'])document.addEventListener(ev,touchControlEnd,{passive:false});
const playSurface=$('game'),controlSurface=document.querySelector('.controls');
for(const surface of [playSurface,controlSurface]){
 if(!surface)continue;
 surface.addEventListener('contextmenu',cancelNative);
 surface.addEventListener('touchmove',e=>{if(state.mode==='playing')cancelNative(e)},{passive:false})
}
window.addEventListener('blur',()=>{
 // A short-lived mobile control focus change is not an app switch. Actual
 // backgrounding still pauses through visibilitychange below.
 const mobileTouch=[...presses.keys()].some(id=>id.startsWith('touch:'))||performance.now()-lastTouchAt<900;
 if(state.mode==='playing'&&mobileTouch&&!document.hidden)return;
 clearInput();if(state.mode==='playing')pause()
});
document.addEventListener('visibilitychange',()=>{if(document.hidden){clearInput();if(state.mode==='playing')pause()}});
document.addEventListener('dragstart',cancelNative);document.addEventListener('selectstart',e=>{if(state.mode==='playing')cancelNative(e)});
function mode(m){state.mode=m;if(m!=='playing')stopMusic();document.body.classList.toggle('in-game',m==='playing');clearInput();for(const id of ['menu','helpMenu','paused','over','blockReport','rankOverlay'])$(id).classList.toggle('hidden',({menu:'menu',help:'helpMenu',paused:'paused',over:'over',settlement:'blockReport',rank:'rankOverlay'})[m]!==id);$('pause').disabled=m!=='playing'&&m!=='paused';$('pause').textContent=m==='paused'?'▶ 繼續':'Ⅱ 暫停';state.dirty=true}
function toast(s,d=1.4){$('toast').textContent=s;$('toast').classList.add('show');state.toastUntil=state.t+d}
function hideToast(){$('toast').classList.remove('show')}
function stageOrders(n){
 if(n===1)return [...initialOrders];
 const result=[],total=Math.min(42,30+(n-1)*2);let left=total;
 while(left>0){const v=Math.min(left,pick([1,2,2]));result.push(v);left-=v}return result;
}
// Occupy separate horizontal slots across all lanes so even moving animals never overlap other road objects.
function roadSlot(wanted,min,max){
 const objects=[...state.obstacles,...state.sewers];
 const clear=x=>x>=min&&x<=max&&objects.every(o=>Math.abs(o.x-x)>=ROAD_GAP);
 if(clear(wanted))return wanted;
 for(let d=1;d<=Math.ceil(max-min);d++){
  if(clear(wanted-d))return wanted-d;
  if(clear(wanted+d))return wanted+d;
 }
 return null;
}
function buildStage(n,carryPenalty=0){
 const orders=stageOrders(n),spacing=178+Math.min(36,Math.max(0,n-1)*4),start=320;state.stage=n;state.progress=0;state.stageOrdersDone=0;
 state.speed=BASE_SPEED+8*(n-1);state.stageStart=state.t;state.stageBanner=state.t+2.0;
 state.houses=orders.map((need,i)=>({x:start+i*spacing,need,delivered:0,pending:0,color:colors[i%colors.length],roof:pick(['#825061','#7d7750','#566c70','#9f594d']),style:(i+n)%4,done:false,tip:false,passed:false}));
 state.maxStock=orders.reduce((a,v)=>a+v,0);state.carryPenalty=Math.min(state.maxStock,Math.max(0,carryPenalty));state.stock=state.maxStock-state.carryPenalty;
 state.stageEnd=start+(orders.length-1)*spacing+320;state.obstacles=[];state.sewers=[];state.flights=[];state.fx=[];state.settlement=null;state.lane=1;state.y=LANE_Y[1];state.jumpStart=-100;state.jumpEnd=-100;state.throwAt=-100;state.hurtUntil=-100;state.throwUntil=-100;
 // Reserve sewer customers first; each other obstacle takes the nearest clear road slot.
 const sequence=['dog','bike','cat','car','scooter','dog','car','cat','bike','scooter'];
 const sewerIndices=n===1?[3,10]:[2,7,12].filter(i=>i<orders.length-1);
 for(const i of sewerIndices){
  const left=start+i*spacing,lane=(i+n+2)%LANE_Y.length,x=roadSlot(left+spacing*.81,left+26,left+spacing-24);
  if(x!==null)state.sewers.push({x,y:LANE_Y[lane],lane,taken:false,attempted:false})
 }
 for(let i=0;i<orders.length-1;i++){
  if(n===1&&(i===0||i===4||i===9||i===12))continue;
  const left=start+i*spacing,kind=sequence[(i+2*(n-1))%sequence.length],animal=kind==='dog'||kind==='cat';
  const lane=(i*2+n)%LANE_Y.length,y=LANE_Y[lane],x=roadSlot(left+spacing*(n===1?.62:rand(.43,.83)),left+24,left+spacing-24);
  if(x===null)continue;
  state.obstacles.push({x,y,baseY:y,lane,kind,variant:i%3,color:carColors[(i+n)%carColors.length],phase:rand(0,TAU),hit:false,animal});
  if(n>=3&&i%4===2){
   const k=pick(['dog','cat','bike','scooter']),secondLane=(lane+1)%LANE_Y.length,yy=LANE_Y[secondLane],
         xx=roadSlot(clamp(x+ROAD_GAP,left+24,left+spacing-24),left+24,left+spacing-24);
   if(xx!==null)state.obstacles.push({x:xx,y:yy,baseY:yy,lane:secondLane,kind:k,variant:i%3,color:pick(carColors),phase:rand(0,TAU),animal:k==='dog'||k==='cat',hit:false})
  }
 }
 state.obstacles.sort((a,b)=>a.x-b.x);
 const cars=state.obstacles.filter(o=>o.kind==='car');
 if(cars.length){
  // One occasional scout from the first street on; longer streets may have two.
  const scout=pick(cars);scout.scout=true;
  if(n>=3&&cars.length>2&&Math.random()<.5){
   const other=cars.filter(o=>o!==scout&&Math.abs(o.x-scout.x)>spacing*2);
   if(other.length)pick(other).scout=true
  }
 }
 state.dirty=true;toast((n>1?'上區獎金 '+money(state.lastBlockBonus)+' · ':'')+districtFor(n).name+' · 第 '+n+' 街區 · 配給 '+state.stock+' 片'+(state.carryPenalty?'（扣 '+state.carryPenalty+'）':''),3.5)
}
function start(){lockPizzaRound();audioReady();Object.assign(state,{stage:1,score:0,hp:MAX_HP,t:0,delivered:0,orders:0,sewerCount:0,loss:0,deliveryPay:0,tipPay:0,sewerPay:0,penaltyPay:0,combo:0,peakCombo:0,stageOrdersDone:0,olliePay:0,airPay:0,blockPay:0,lastBlockBonus:0,photoPay:0,photoCount:0,photos:[],settlement:null,trick:'grab',trickTier:0,shake:0});clearPhotoViews();buildStage(1);mode('playing');sfx('stage');canvas.focus({preventScroll:true})}
function home(){Object.assign(state,{hp:MAX_HP,score:0,t:0,stage:1,delivered:0,orders:0,deliveryPay:0,tipPay:0,sewerPay:0,penaltyPay:0,sewerCount:0,loss:0,combo:0,peakCombo:0,stageOrdersDone:0,olliePay:0,airPay:0,blockPay:0,lastBlockBonus:0,photoPay:0,photoCount:0,photos:[],settlement:null,trick:'grab',trickTier:0});clearPhotoViews();buildStage(1);hideToast();mode('menu')}
function pause(){if(state.mode==='playing'){hideToast();mode('paused')}else if(state.mode==='paused'){audioReady();mode('playing');canvas.focus({preventScroll:true})}}
$('start').onclick=()=>openBriefing('menu');$('retry').onclick=()=>openBriefing('over');$('begin').onclick=start;$('pause').onclick=pause;$('resume').onclick=pause;$('quit').onclick=home;$('home').onclick=home;$('help').onclick=()=>openBriefing('menu');$('back').onclick=closeBriefing;$('nextBlock').onclick=continueStage;
function worldX(x){return x-state.progress}
function playerWorldX(){return state.progress+PLAYER_X}
function jumpHeight(view=state){if(view.t<view.jumpStart||view.t>=view.jumpEnd)return 0;return Math.sin(Math.PI*(view.t-view.jumpStart)/(view.jumpEnd-view.jumpStart))*34}
function findTarget(){
 const x=playerWorldX(),dy=state.y-DOOR_Y-6;
 // +/-10° from the perpendicular delivery direction, plus the actual doorway's half width.
 const tol=Math.max(0,dy)*Math.tan(Math.PI/18)+10;
 return state.houses.filter(h=>!h.passed&&h.delivered+h.pending<h.need&&Math.abs(h.x-x)<=tol).sort((a,b)=>Math.abs(a.x-x)-Math.abs(b.x-x))[0]||null
}
function fx(x,y,label,col='#ffe087',kind='text'){state.fx.push({x,y,label,col,t:state.t,life:kind==='drop'?.50:.72,kind})}
function trickName(n){return n>=10?'車輛解鎖':n>=7?'倒立':n>=5?'轉身':n>=3?'翻板':'抓板'}
// Keep the original unlock thresholds; vary the actual move per jump, not per photograph.
function currentTrick(n){
 const tier=n>=10?10:n>=7?7:n>=5?5:n>=3?3:0,previousTier=state.trickTier;
 state.trickTier=tier;
 if(tier===0)return 'grab';
 if(tier>previousTier)return tier===10?pick(['heelflip','360','backflip']):tier===7?'handstand':tier===5?'spin':'kickflip';
 const unlocked=tier===10?['kickflip','spin','handstand','heelflip','360','backflip']:tier===7?['grab','kickflip','spin','handstand']:tier===5?['grab','kickflip','spin']:['grab','kickflip'];
 return pick(unlocked.filter(move=>move!==state.trick));
}
function jump(){if(state.t<state.jumpEnd+.06)return;state.trick=currentTrick(state.combo);state.jumpStart=state.t;state.jumpEnd=state.t+.79;sfx('jump')}
function canThrowHere(){const x=playerWorldX();return state.houses.some(h=>!h.passed&&h.delivered+h.pending<h.need&&Math.abs(h.x-x)<=THROW_FRONTAGE)}
function airborne(){return state.t>=state.jumpStart&&state.t<state.jumpEnd}
function visualJumpHeight(view=state){return jumpHeight(view)*(view.combo>=10?1.26:1)}
function throwPizza(){
 if(state.t-state.throwAt<.073)return;
 if(state.stock<=0){toast('披薩送完了！繼續滑到街區終點',1.2);sfx('miss');return}
 if(!canThrowHere())return;
 state.throwAt=state.t;const h=findTarget(),air=airborne();state.stock--;state.throwUntil=state.t+.20;state.dirty=true;sfx('throw');
 const startX=playerWorldX()+3,startY=state.y-20-visualJumpHeight();
 if(h){h.pending++;state.flights.push({startX,startY,targetX:h.x,targetY:DOOR_Y,age:0,duration:.19,house:h,air,spin:rand(0,TAU)})}
 else{state.flights.push({startX,startY,targetX:startX,targetY:DOOR_Y-14,age:0,duration:.20,house:null,spin:rand(0,TAU)});sfx('miss')}
}
function scorePay(n,type){state[type]+=n;state.score= Math.max(0,state.score+n);state.dirty=true}
function arrive(f){
 if(f.house){const h=f.house;h.pending=Math.max(0,h.pending-1);h.delivered++;state.delivered++;scorePay(PAY,'deliveryPay');fx(h.x,DOOR_Y-13,'+$'+PAY,'#ecffae');sfx('deliver');if(f.air){scorePay(AIR_TIP,'airPay');fx(h.x,DOOR_Y-27,'AIR +$'+AIR_TIP,'#a8edff')}if(h.delivered===h.need&&!h.tip){h.tip=true;h.done=true;state.orders++;state.stageOrdersDone++;const tip=TIP*h.need;scorePay(tip,'tipPay');fx(h.x,DOOR_Y-(f.air?41:27),'TIP +$'+tip,'#ffe08a');sfx('tip')}}
 else{state.loss++;fx(f.targetX,f.targetY,'MISS','#ffd3a4','drop')}
}
function collide(o){
 if(o.hit)return;o.hit=true;state.combo=0;state.trick='grab';state.trickTier=0;state.hp=Math.max(0,state.hp-1);state.hurtUntil=state.t+.48;state.shake=state.t+.20;
 if(state.stock>0){state.stock--;state.loss++;fx(playerWorldX()+12,state.y+5,'','', 'drop')}
 const pay=Math.min(COLLISION_COST,state.score);state.score-=pay;state.penaltyPay+=pay;state.dirty=true;fx(playerWorldX(),state.y-33,'−1 HP  −$'+pay,'#ff9e85');toast('撞到了！活力 −1 · COMBO 歸零',1.0);sfx('hurt');if(state.hp<=0)finish()
}
function sewerGive(s){
 s.attempted=true;if(state.stock<=0){fx(s.x,s.y-15,'沒披薩啦','#e6ddbd');return}
 s.taken=true;state.stock--;state.sewerCount++;scorePay(PAY*2,'sewerPay');fx(s.x,s.y-30,'+$'+PAY*2,'#baff9e');sfx('sewer');toast('下水道顧客：雙倍收入！',1.2)
}
function finish(){
 if(state.mode!=='playing')return;const oldBest=best;if(state.score>best){best=state.score;try{localStorage.setItem('pizza-boy-best-v01',String(best))}catch(e){}}
 $('wages').textContent=money(state.score);$('deliveryPay').textContent=money(state.deliveryPay);$('tipPay').textContent=money(state.tipPay);$('olliePay').textContent=money(state.olliePay);$('airPay').textContent=money(state.airPay);$('blockPay').textContent=money(state.blockPay);$('sewerPay').textContent=money(state.sewerPay);$('photoPay').textContent=money(state.photoPay);$('penaltyPay').textContent='−'+money(state.penaltyPay);
 $('resultDetails').textContent='抵達街區 '+state.stage+' · 送達 '+state.delivered+' 片 · 完成 '+state.orders+' 戶 · 最高 COMBO '+state.peakCombo+' · 照片 '+state.photoCount+' 張';
 $('recordNote').textContent=state.score>oldBest?'新紀錄！最高工資 '+money(best):'最高工資 '+money(best);renderPhotos('finalPhotos',state.photos);$('finalPhotoCount').textContent=state.photos.length+' 張';$('finalPhotoNote').textContent=state.photos.some(p=>!p.paid)?'未完成街區的照片保留回顧，不計入獎金。':'';hideToast();mode('over');$('over').querySelector('.menu-card').scrollTop=0;sfx('end');hud();finishPizzaRound(state.score)
}
function clearPhotoViews(){
 for(const id of ['blockPhotos','finalPhotos'])$(id).replaceChildren();
}
function renderPhotos(id,photos){
 const grid=$(id);grid.replaceChildren();
 if(!photos.length){const empty=document.createElement('p');empty.className='photo-empty';empty.textContent='這次沒有星探照片。';grid.append(empty);return}
 for(const p of photos){
  const card=document.createElement('figure');card.className='snapshot';
  const img=document.createElement('img');img.src=p.image;img.alt='第 '+p.stage+' 街區（'+districtFor(p.stage).name+'）的豚跳照片，COMBO '+p.combo;img.width=160;img.height=120;
  const caption=document.createElement('figcaption');
  const detail=document.createElement('span');detail.textContent=districtFor(p.stage).name+' '+String(p.stage).padStart(2,'0')+' · COMBO '+p.combo;
  const pay=document.createElement('b');pay.textContent=p.paid?'+'+money(PHOTO_PAY):'未結算';if(!p.paid)pay.className='unpaid';
  caption.append(detail,pay);card.append(img,caption);grid.append(card)
 }
}
function nextStage(){
 if(state.mode!=='playing')return;
 const leftover=state.stock;
 state.lastBlockBonus=ORDER_BONUS_FACTOR*state.stageOrdersDone*state.stageOrdersDone;
 scorePay(state.lastBlockBonus,'blockPay');
 const photos=state.photos.filter(p=>p.stage===state.stage&&!p.paid);
 const reward=photos.length*PHOTO_PAY;
 if(reward){scorePay(reward,'photoPay');for(const p of photos)p.paid=true}
 state.hp=Math.min(MAX_HP,state.hp+1);
 state.settlement={stage:state.stage+1,leftover};
 if(!photos.length){continueStage();return}
 $('blockTitle').textContent=districtFor(state.stage).name+'街區 '+String(state.stage).padStart(2,'0')+' 完成！';
 $('blockPhotoReward').textContent='+'+money(reward);
 $('blockRewardDetails').textContent=photos.length+' 張照片 · 訂單獎金 '+money(state.lastBlockBonus)+' · 活力 '+state.hp+'/'+MAX_HP;
 renderPhotos('blockPhotos',photos);
 hideToast();mode('settlement');$('blockReport').querySelector('.menu-card').scrollTop=0;sfx('stage');hud();
 $('nextBlock').focus({preventScroll:true})
}
function continueStage(){
 if(!state.settlement)return;
 const {stage,leftover}=state.settlement;
 state.settlement=null;clearPhotoViewsOnBlock();
 buildStage(stage,leftover);mode('playing');sfx('stage');canvas.focus({preventScroll:true})
}
function clearPhotoViewsOnBlock(){$('blockPhotos').replaceChildren()}
function updateObstacle(o,px,dt){
 const dx=o.x-px,notice=clamp(state.speed*1.45,128,350);
 if(o.kind==='dog'){
  // A dog approaches only when the rider is already in its lane.
  o.chasing=dx>0&&dx<notice&&o.lane===state.lane;
  if(o.chasing){
   // A dog may close the gap, but never run into or stack on another obstacle or manhole.
   let limit=-Infinity;
   for(const other of [...state.obstacles,...state.sewers])if(other!==o&&other.x<o.x)limit=Math.max(limit,other.x+ROAD_GAP);
   o.x=Math.max(Math.min(o.x,limit),o.x-Math.min(42,Math.max(22,state.speed*.26))*dt)
  }
  o.y=o.baseY;
 }else if(o.kind==='cat'){
  // Each cat crosses exactly one neighboring lane after a short warning.
  if(!o.catMove&&dx>0&&dx<notice){
   const dir=o.lane===0?1:o.lane===LANE_Y.length-1?-1:o.phase<Math.PI?-1:1;
   o.catMove={from:o.lane,to:o.lane+dir,at:state.t+.27};
  }
  if(o.catMove){
   const m=o.catMove,f=clamp((state.t-m.at)/.30,0,1);
   o.y=LANE_Y[m.from]+(LANE_Y[m.to]-LANE_Y[m.from])*f;
   o.lane=f<.5?m.from:m.to;o.baseY=LANE_Y[o.lane];
  }
 }
}
function clearObstacle(o){
 if(o.hit||o.cleared)return;o.cleared=true;state.combo++;state.peakCombo=Math.max(state.peakCombo,state.combo);
 scorePay(OLLIE_PAY,'olliePay');fx(o.x,o.y-18,'OLLIE +$'+OLLIE_PAY,'#fcf4b3');
 if(state.combo===10){toast('COMBO 10！車輛豚跳解鎖',2.4);sfx('unlock')}else sfx('ollie')
}
function photoFrame(o){
 return {left:o.x-PHOTO_HALF,right:o.x+PHOTO_HALF,
  top:Math.max(0,LANE_Y[Math.max(0,o.lane-1)]-100),bottom:LANE_Y[Math.min(2,o.lane+1)]+12}
}
function photoFits(o,px){
 if(!airborne()||jumpHeight()<PHOTO_MIN_JUMP||state.t<state.hurtUntil||o.hit)return false;
 // Flying over the scout itself is also eligible, after the normal vehicle-clearance rule is met.
 if(state.lane===o.lane&&!o.cleared)return false;
 if(Math.abs(state.lane-o.lane)>1)return false;
 const frame=photoFrame(o),top=state.y-visualJumpHeight()-52,bottom=state.y-visualJumpHeight()+10;
 return px-PHOTO_HERO_HALF>=frame.left&&px+PHOTO_HERO_HALF<=frame.right&&top>=frame.top&&bottom<=frame.bottom;
}
function updateScout(o,px){
 if(!o.scout||o.photoDone)return;
 if(o.x-px<-(PHOTO_HALF-PHOTO_HERO_HALF)){o.photoDone=true;return}
 if(!photoFits(o,px))return;
 o.photoDone=true;o.photoSuccess=true;o.flashUntil=state.t+.23;
 const image=captureScoutPhoto();
 state.photos.push({stage:state.stage,combo:state.combo,trick:state.trick,image,paid:false});
 state.photoCount=state.photos.length;
 fx(o.x,o.y-38,'PHOTO!','#fff3a5');sfx('photo');
}
function update(dt){
 if(state.mode!=='playing')return;
 state.t+=dt;state.progress+=state.speed*dt;
 const px=playerWorldX(),jh=jumpHeight();
 for(const f of state.flights){f.age+=dt;if(f.age>=f.duration&&!f.done){f.done=true;arrive(f)}}state.flights=state.flights.filter(f=>!f.done);
 for(const h of state.houses){if(!h.passed&&h.x<px-65)h.passed=true}
 for(const o of state.obstacles){
  if(o.x-px>370||o.x-px<-70||o.hit||o.cleared)continue;
  updateObstacle(o,px,dt);
  const dx=o.x-px,rx=o.kind==='car'?24:o.kind==='scooter'?15:o.kind==='bike'?14:13;
  if(Math.abs(dx)<rx+8&&o.lane===state.lane){if((o.animal||state.combo>=10)&&jh>9)clearObstacle(o);else collide(o)}
  if(state.mode!=='playing')return;
 }
 for(const o of state.obstacles)if(o.scout)updateScout(o,px);
 for(const s of state.sewers){if(!s.attempted&&Math.abs(s.x-px)<17&&s.lane===state.lane&&jh<8)sewerGive(s);else if(!s.attempted&&s.x<px-25)s.attempted=true}
 state.fx=state.fx.filter(f=>state.t-f.t<f.life);
 if(state.t>state.toastUntil)hideToast();
 if(state.progress>=state.stageEnd&&state.flights.length===0)nextStage();
}
let lastHud='';
function hud(){
 const s=state,hash=[s.score,s.stock,s.maxStock,s.hp,s.stage,Math.round(s.progress/s.stageEnd*100),s.mode,best,s.combo,s.stageOrdersDone].join('|');
 if(hash!==lastHud){lastHud=hash;$('score').textContent=padded(s.score);$('stock').innerHTML=s.stock+' <small>/ '+s.maxStock+'</small>';$('stage').textContent=String(s.stage).padStart(2,'0');$('district').textContent='BLOCK · '+districtFor(s.stage).name;$('best').textContent=padded(best);$('combo').textContent=String(s.combo);$('comboTrick').textContent=trickName(s.combo);$('comboStat').classList.toggle('unlocked',s.combo>=10);$('blockComplete').textContent=s.stageOrdersDone+'/'+s.houses.length;$('progress').style.width=clamp(s.progress/s.stageEnd*100,0,100)+'%';$('hearts').setAttribute('aria-label',s.hp+' 點活力');[...$('hearts').children].forEach((e,i)=>e.classList.toggle('empty',i>=s.hp))}
 const aim=$('aimInfo'),target=s.mode==='playing'?findTarget():null;
 const label=s.mode!=='playing'?'準備外送':s.stock<=0?'披薩已送完':target?'送餐！剩 '+(target.need-target.pending-target.delivered)+' 片':canThrowHere()?'抓準門口！':'注意門口訂單';
 const detail=target?'連按投擲鍵':'↑ ↓ 換道 · ← 送餐 · → 豚跳';
 if(aim.dataset.label!==label){aim.dataset.label=label;aim.querySelector('b').textContent=label;aim.querySelector('span').textContent=detail}
 aim.classList.toggle('ready',target!==null&&s.stock>0)
}
// Low-resolution pixel-art drawing helpers.
function rect(x,y,w,h,c){ctx.fillStyle=c;ctx.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h))}
function poly(points,c){ctx.fillStyle=c;ctx.beginPath();for(let i=0;i<points.length;i++){const [x,y]=points[i];if(i)ctx.lineTo(Math.round(x),Math.round(y));else ctx.moveTo(Math.round(x),Math.round(y))}ctx.closePath();ctx.fill()}
function ellipse(x,y,rx,ry,c){ctx.fillStyle=c;ctx.beginPath();ctx.ellipse(Math.round(x),Math.round(y),rx,ry,0,0,TAU);ctx.fill()}
function line(x1,y1,x2,y2,c,w=1){ctx.strokeStyle=c;ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(Math.round(x1)+.5,Math.round(y1)+.5);ctx.lineTo(Math.round(x2)+.5,Math.round(y2)+.5);ctx.stroke()}
function text(v,x,y,c='#fff4d2',size=10,align='center',bold=true){ctx.fillStyle=c;ctx.font=(bold?'bold ':'')+size+'px "Courier New",monospace';ctx.textAlign=align;ctx.textBaseline='alphabetic';ctx.fillText(v,Math.round(x),Math.round(y))}
function pizza(x,y,scale=1,angle=0){
 ctx.save();ctx.translate(Math.round(x),Math.round(y));ctx.rotate(angle);ctx.scale(scale,scale);
 poly([[-6,-5],[7,-5],[2,7],[-1,7]],'#693d32');poly([[-5,-4],[6,-4],[1,6]],'#ffd163');rect(-6,-6,13,3,'#b96b3a');rect(-3,-2,3,2,'#c34e39');rect(2,0,2,2,'#c34e39');rect(-1,3,2,2,'#b34a32');rect(2,-3,1,1,'#fff0ad');ctx.restore()
}
function tree(x,y,variant=0){ellipse(x,y+4,11,3,'#879859');rect(x-2,y-18,4,20,'#886849');rect(x-1,y-18,1,16,'#bc9765');ellipse(x,y-19,13,11,variant?'#70934f':'#66894e');ellipse(x-8,y-23,7,7,'#8eb66a');ellipse(x+6,y-26,10,8,'#95b96c');rect(x-4,y-30,7,3,'#b3c982')}
function windowArt(x,y){rect(x-1,y-1,17,15,'#684f47');rect(x,y,15,13,'#d4e1c8');rect(x+2,y+2,11,9,'#6e9faa');rect(x+3,y+2,3,8,'#b8d4d0');rect(x+7,y+1,1,11,'#e4d7af');rect(x+1,y+6,13,1,'#e4d7af')}
function drawHouseFallback(h,active){
 const x=worldX(h.x),y=29;if(x<-90||x>W+90)return;
 rect(x-64,88,128,22,h.style%2?'#9eac72':'#aeb77c');rect(x-15,88,30,24,'#d5bb93');rect(x-13,88,26,24,'#e4ceaa');for(let a=0;a<4;a++)rect(x-13,89+a*5,26,1,'#c2a882');
 rect(x-51,y+8,102,59,'#73594d');rect(x-49,y+9,98,57,h.color);rect(x-49,y+61,98,5,'#bd9f7b');
 const roofY=h.style%2?y-13:y-18;
 poly([[x-59,y+12],[x-34,roofY],[x+36,roofY],[x+59,y+12]],'#674f49');
 poly([[x-56,y+10],[x-33,roofY+2],[x+35,roofY+2],[x+55,y+10]],h.roof);
 for(let k=0;k<4;k++)line(x-47+k*3,y+7-k*6,x+48-k*3,y+7-k*6,'#423b3c',1);
 rect(x+28,roofY-8,9,17,'#9e765d');rect(x+26,roofY-10,13,3,'#c7a283');
 windowArt(x-36,y+23);windowArt(x+21,y+23);
 rect(x-11,y+34,22,33,'#60453f');rect(x-9,y+36,18,29,active?'#f6d589':h.done?'#749b65':'#a67855');rect(x-6,y+39,12,11,active?'#fff4b8':'#654f44');rect(x+4,y+54,2,2,'#fff191');rect(x-15,y+67,30,4,active?'#fff3ac':'#a78b6a');
 if(active){rect(x-17,94,34,2,'#fff1a2');rect(x-17,95,2,8,'#fff1a2');rect(x+15,95,2,8,'#fff1a2')}
 if(h.done){rect(x-16,y+2,32,15,'#416e4b');text('OK!',x,y+13,'#e2ffb7',10)}
 else {
  const remaining=h.need-h.delivered-h.pending;rect(x-18,5,36,15,'#453a32');rect(x-17,6,34,13,active?'#ffe396':'#fff0c6');pizza(x-9,12,.70,0);text(String(Math.max(0,remaining)),x+7,17,'#543a2f',12)
  if(h.delivered||h.pending){rect(x-14,22,28,3,'#8d714b');rect(x-14,22,28*(h.delivered+h.pending)/h.need,3,'#d7f19d')}
 }
 if(h.style===0||h.style===2)tree(x-65,100,h.style);
 else{rect(x+56,90,16,5,'#6c8e50');ellipse(x+64,90,10,7,'#759c58');ellipse(x+60,86,5,4,'#a2b76a')}
}
function bgFallback(){
 const p=state.progress,par=p*.20;
 rect(0,0,W,H,'#c9dec1');rect(0,0,W,21,'#b0d1cb');
 for(let i=-1;i<9;i++){const x=((i*75-(par%75))+W*10)%W;rect(x,7,37,6,'#d8e7d1');rect(x+7,4,21,6,'#edf0d8')}
 rect(0,17,W,94,'#a4b77c');rect(0,105,W,13,'#d6c1a0');rect(0,105,W,2,'#c2a485');rect(0,116,W,4,'#8d8d80');
 rect(0,120,W,133,'#626e70');rect(0,120,W,2,'#45575a');rect(0,249,W,4,'#4e5e5c');
 for(let j=0;j<2;j++)for(let i=-1;i<18;i++){const x=i*34-(p%34);rect(x,162+j*43,18,2,'#bfc3a6')}
 for(let i=-2;i<14;i++){const x=i*42-((p*.8)%42);rect(x,127+(i%3+3)%3*27,3,1,'#748184');rect(x+12,242-i%3*6,5,1,'#536266')}
 rect(0,253,W,17,'#c8ad87');rect(0,253,W,2,'#e7cda5');for(let i=-1;i<12;i++){const x=i*49-p%49;rect(x,255,1,10,'#ac946f');rect(x+10,267,17,3,'#879b5e')}
}
function tire(x,y,r=5){ellipse(x,y,r,r,'#27343b');ellipse(x,y,r-2,r-2,'#9aa8a0');ellipse(x,y,1.2,1.2,'#34454b')}
function drawCarFallback(o,x,y){ellipse(x,y+8,23,6,'#455457');rect(x-23,y-8,46,16,'#364950');ellipse(x-9,y-5,14,11,o.color);ellipse(x+11,y-3,14,12,o.color);rect(x-22,y-5,44,8,o.color);poly([[x-15,y-8],[x-10,y-14],[x+10,y-14],[x+17,y-8],[x+13,y+3],[x-13,y+3]],'#354a53');poly([[x-11,y-8],[x-7,y-12],[x+9,y-12],[x+13,y-8],[x+9,y+0],[x-10,y+0]],'#9bbfc5');rect(x-1,y-13,2,14,o.color);rect(x-21,y-7,4,5,'#fff0b1');rect(x-22,y+1,4,4,'#fff0b1');rect(x+20,y-7,3,4,'#a84943');rect(x+20,y+1,3,4,'#a84943');rect(x-17,y+6,9,3,'#263239');rect(x+10,y+6,9,3,'#263239');rect(x-20,y+9,40,2,'#b7b9a7')}
function drawBikeFallback(o,x,y){ellipse(x,y+6,17,3,'#465456');tire(x-10,y+3,7);tire(x+10,y+3,7);const c=['#e0b35c','#d9766d','#9ac9bc'][o.variant%3];line(x-10,y+3,x-4,y-8,c,2);line(x-4,y-8,x+1,y+3,c,2);line(x+1,y+3,x-10,y+3,c,2);line(x+1,y+3,x+6,y-9,c,2);line(x+6,y-9,x+10,y+3,c,2);line(x-4,y-8,x+6,y-9,c,2);rect(x-7,y-11,7,2,'#303b3d');rect(x+6,y-12,6,2,'#d7d8c0');rect(x-2,y-16,5,8,'#d7b08b');ellipse(x,y-18,4,4,'#7b949b');rect(x+3,y-9,4,2,'#ddc295')}
function drawScooterFallback(o,x,y){ellipse(x,y+6,18,4,'#465456');tire(x-11,y+3,6);tire(x+11,y+3,6);const c=['#bad6c2','#d17965','#dec18a'][o.variant%3];ellipse(x-5,y-1,11,6,c);rect(x-5,y-2,15,5,c);ellipse(x+9,y-4,5,10,c);rect(x-12,y-9,12,3,'#364745');rect(x+8,y-15,6,2,'#e8e3cb');rect(x+12,y-10,3,4,'#fff0b0');rect(x-3,y-18,6,10,'#946b57');rect(x-2,y-22,7,5,'#dfb57c');ellipse(x+1,y-24,5,3,'#557785')}
function drawAnimalFallback(o,x,y){let dog=o.kind==='dog';ellipse(x,y+5,10,3,'#465456');const c=dog?'#b68c5c':'#c6b8a4',d=dog?'#6e5842':'#756e61';ellipse(x+2,y-3,9,6,d);ellipse(x+2,y-4,8,5,c);rect(x-3,y+1,3,5,d);rect(x+6,y+1,3,5,d);ellipse(x-7,y-6,5,5,c);if(dog){rect(x-9,y-12,3,5,d);rect(x-4,y-12,3,5,d);rect(x-12,y-5,4,3,'#60473d');line(x+10,y-5,x+14,y-9,d,2)}else{poly([[x-11,y-12],[x-7,y-9],[x-12,y-8]],d);poly([[x-4,y-12],[x-1,y-8],[x-7,y-9]],d);line(x+9,y-4,x+14,y-11,d,2);rect(x+13,y-13,2,4,d)}rect(x-9,y-8,1,1,'#242e31')}
function drawSewer(s,x,y){
 ellipse(x,y,15,7,'#3d5053');ellipse(x,y,12,5,'#929a88');ellipse(x,y,10,4,'#4e6264');for(let i=-2;i<=2;i++)rect(x+i*3,y-1,1,3,'#afad94');
 const dist=s.x-playerWorldX();if(s.taken||dist>160||dist<-30)return;
 const rise=clamp((160-dist)/55,0,1);ctx.save();ctx.translate(0,Math.round((1-rise)*10));
 poly([[x-10,y-2],[x-11,y-12],[x-6,y-19],[x+6,y-19],[x+11,y-12],[x+10,y-1]],'#365e4c');ellipse(x,y-10,9,9,'#7ab56d');rect(x-8,y-15,16,5,'#354d46');rect(x-5,y-13,3,2,'#f6f8c5');rect(x+3,y-13,3,2,'#f6f8c5');rect(x-4,y-6,8,2,'#45634c');rect(x-12,y-3,5,3,'#a4cf84');rect(x+7,y-3,5,3,'#a4cf84');ctx.restore();
 if(!s.attempted){rect(x-16,y-36,32,12,'#21473b');text('2× $',x,y-27,'#beff9d',9)}
}
function board(x,y,jump){
 ctx.save();ctx.translate(Math.round(x),Math.round(y));
 if(jump){ctx.rotate(-.24);rect(-21,-3,42,10,'#293b52');rect(-19,-2,38,8,'#6576ac');rect(-20,-1,3,6,'#c7e2e2');rect(17,-1,3,6,'#c7e2e2');ellipse(-12,1,4,3,'#b6a0c9');line(-15,4,-9,-2,'#e8b356');pizza(0,1,.72,.15);ellipse(13,0,3,3,'#e7a45d');rect(12,-4,4,2,'#bf5541');rect(-13,7,4,3,'#ebcb62');rect(10,7,4,3,'#6dd5de')}
 else{poly([[-24,-1],[-19,2],[19,2],[24,-1],[21,4],[-21,4]],'#213c47');rect(-18,1,36,2,'#c7a68d');rect(-15,4,5,4,'#e7c459');rect(10,4,5,4,'#5fcdda');rect(-14,5,2,2,'#77664c');rect(11,5,2,2,'#527b89')}
 ctx.restore()
}
function drawHeroFallback(x,y,pose='ride',view=state){
 const jh=pose==='jump'?visualJumpHeight(view):0,bob=pose==='ride'?Math.sin(view.t*16)*.9:0;ellipse(x,y+7,20,5,'#455457');ctx.save();ctx.translate(Math.round(x),Math.round(y-jh+bob));
 if(pose==='hurt'&&Math.floor(view.t*16)%2===0){ctx.globalAlpha=.65}
 const jumping=pose==='jump',p=jumping?clamp((view.t-view.jumpStart)/(view.jumpEnd-view.jumpStart),0,1):0,
       trick=jumping?view.trick:'grab',crouch=jumping?4:0,off=pose==='throw'?1:0;
 if(jumping&&view.combo>=10){for(let i=1;i<=4;i++){ctx.globalAlpha=.16*(5-i);rect(-26-i*6,-6+i*2,12,2,'#ffdd64');rect(-21-i*7,-20+i*2,7,2,'#fff4b4')}ctx.globalAlpha=1}
 // Rotate the rider independently of the board; the handstand holds its inverted pose near the apex.
 ctx.save();
 if(trick==='handstand'){const a=Math.PI*clamp(Math.min(p/.19,(1-p)/.19),0,1);ctx.translate(0,-23);ctx.rotate(a);ctx.translate(0,23)}
 else if(trick==='backflip'){ctx.translate(0,-23);ctx.rotate(p*TAU);ctx.translate(0,23)}
 else if(trick==='spin'||trick==='360'){const c=Math.cos(p*TAU);ctx.scale((c<0?-1:1)*Math.max(.22,Math.abs(c)),1);if(trick==='360'){ctx.translate(0,-20);ctx.rotate(Math.sin(p*TAU)*.32);ctx.translate(0,20)}}
 else if(trick==='kickflip'||trick==='heelflip'){ctx.translate(0,-19);ctx.rotate(Math.sin(p*TAU)*.22*(trick==='heelflip'?-1:1));ctx.translate(0,19)}

 // The sculpt's silhouette: round orange face, prominent nose, oversized shoes, backward red cap and tail.
 poly([[-13,-10],[-18,-16],[-19,-22],[-14,-20],[-10,-15],[-5,-11]],'#874b33');poly([[-13,-12],[-17,-17],[-17,-20],[-13,-17],[-7,-11]],'#e88e48');rect(-16,-18,2,3,'#f5b45f');
 poly([[-11,-20],[-11,-8],[-7,-3],[8,-3],[12,-9],[10,-21]],'#824c34');poly([[-9,-20],[-9,-9],[-5,-5],[6,-5],[10,-10],[8,-20]],'#d98143');rect(-6,-18,10,5,'#eda15a');
 // sturdy feet
 poly([[-10,-7],[-12,-2],[-12,1],[-2,1],[0,-4],[1,-8]],'#9b5539');poly([[-9,-6],[-10,-1],[-3,0],[-1,-4]],'#e99150');
 poly([[1,-8],[0,-2],[1,1],[14,1],[16,-2],[13,-5],[8,-7]],'#8b5035');poly([[3,-7],[2,-2],[3,0],[13,0],[14,-2],[11,-4]],'#f1a35b');
 if(pose==='jump'){rect(-7,-9,4,8,'#b86a3e');rect(7,-9,4,8,'#b86a3e')}
 ctx.save();ctx.translate(0,crouch);
 poly([[-14,-36],[-9,-41],[6,-40],[15,-34],[19,-27],[18,-18],[11,-13],[-4,-12],[-13,-17],[-17,-26]],'#8c4c36');
 poly([[-12,-35],[-7,-39],[5,-38],[13,-33],[17,-26],[16,-19],[9,-15],[-4,-14],[-11,-18],[-15,-26]],'#e48a4b');
 rect(-9,-34,8,4,'#f2a95d');poly([[7,-28],[16,-28],[20,-25],[20,-21],[15,-18],[4,-18]],'#f1a15a');rect(16,-24,3,3,'#f8c17b');
 // big glossy eye
 poly([[1,-31],[6,-34],[11,-31],[13,-25],[11,-21],[5,-21],[2,-24]],'#8b5741');
 poly([[2,-31],[6,-33],[10,-30],[11,-25],[10,-22],[6,-22],[3,-24]],'#fff1d4');ellipse(8,-27,3.1,4.3,'#302d2d');rect(7,-30,2,2,'#fff9db');
 rect(10,-17,4,2,'#8e4537');rect(-10,-21,4,2,'#d17b48');
 // backwards red cap
 poly([[-16,-34],[-15,-44],[-9,-47],[3,-48],[11,-44],[13,-38],[12,-34]],'#743c35');poly([[-14,-35],[-13,-43],[-8,-46],[3,-46],[9,-43],[11,-38],[10,-35]],'#bc443c');
 poly([[-11,-44],[-6,-46],[-6,-36],[-12,-36]],'#df6550');rect(1,-45,4,9,'#a13735');poly([[-16,-37],[-27,-32],[-27,-29],[-13,-33],[-9,-35]],'#a73d34');rect(-24,-32,10,2,'#df6850');
 ctx.restore();
 if(jumping&&trick==='handstand'&&p>.19&&p<.81){poly([[-7,-14],[-13,-23],[-13,-40],[-10,-45],[-7,-45],[-6,-39],[-8,-24],[-3,-14]],'#a55e3d');poly([[5,-15],[10,-24],[12,-40],[9,-45],[6,-44],[6,-38],[6,-25],[2,-14]],'#e99b55')}
 else if(pose==='throw'||(jumping&&view.t<view.throwUntil)){poly([[2,-14],[12,-17],[23,-26],[25,-23],[16,-12],[5,-8]],'#9a5638');poly([[4,-13],[12,-15],[23,-24],[24,-23],[15,-11],[6,-9]],'#f1a55d')}
 else if(pose==='jump'){poly([[-6,-12],[-11,-7],[-14,0],[-10,2],[-5,-7]],'#a55e3d');poly([[7,-12],[13,-6],[15,1],[11,3],[6,-5]],'#e38a4a')}
 else {ellipse(9,-12,6,5,'#b56a3e');ellipse(11,-13,5,4,'#efa05b');pizza(19,-10,.72,-.6)}
 ctx.restore();
 ctx.save();
 if(jumping&&(trick==='kickflip'||trick==='heelflip')){const c=Math.cos(p*TAU);ctx.rotate(Math.sin(p*TAU)*.45*(trick==='heelflip'?-1:1));ctx.scale(1,(c<0?-1:1)*Math.max(.18,Math.abs(c)))}
 else if(jumping&&trick==='360'){ctx.rotate(p*TAU)}
 else if(jumping&&trick==='spin'){const c=Math.cos(p*TAU);ctx.scale(Math.max(.22,Math.abs(c)),1)}
 board(0,1,jumping);ctx.restore();
 ctx.restore()
}
// v0.1.5 — independent pixel-art assets, original hitboxes and timing retained.
const ART={};
const artNames=[...DISTRICTS.flatMap(d=>d.scenes),'house-1','house-2','house-3','house-4',
 'hero-ride','hero-throw','hero-grab','hero-headstand','hero-trick-grab','hero-trick-flip','hero-trick-boost','car-yellow','car-blue','car-red','car-cream',
 'scooter-blue','scooter-coral','scooter-mint','bike-bmx','bike-road','bike-city','dog-shiba','dog-dachshund','dog-taiwan',
 'cat-orange','cat-black','cat-tuxedo','fx-dust','fx-launch','fx-flip','fx-spin','fx-star','fx-dash','fx-orbit','fx-max','pizza-flight','fx-delivery','fx-coins','pizza-drop','fx-impact','fx-heart','fx-flash'];
for(const n of artNames){const a=new Image();a.src='assets/'+n+'.webp'+(n==='taipei-station'?'?v=0112':n==='taipei-xinyi'?'?v=0111':'');ART[n]=a}
function art(n){const a=ART[n];return a&&a.complete&&a.naturalWidth>0?a:null}
function artBottom(n,x,y,w,h,flip=false){
 const a=art(n);if(!a)return false;const scale=Math.min(w/a.naturalWidth,h/a.naturalHeight),ww=a.naturalWidth*scale,hh=a.naturalHeight*scale;
 ctx.save();ctx.translate(Math.round(x),Math.round(y));if(flip)ctx.scale(-1,1);
 ctx.drawImage(a,Math.round(-ww/2),Math.round(-hh),Math.max(1,Math.round(ww)),Math.max(1,Math.round(hh)));ctx.restore();return true
}
function artCenter(n,x,y,w,h,flip=false){
 const a=art(n);if(!a)return false;const scale=Math.min(w/a.naturalWidth,h/a.naturalHeight),hh=a.naturalHeight*scale;
 return artBottom(n,x,y+hh/2,w,h,flip)
}
function drawDistrictScene(name,local,alpha=1){
 const a=art(name);if(!a)return;
 const height=106,ratio=a.naturalHeight/height,sourceW=Math.min(a.naturalWidth,W*ratio);
 const offset=Math.round((a.naturalWidth-sourceW)*clamp(local,0,1));
 ctx.save();ctx.globalAlpha=alpha;
 ctx.drawImage(a,offset,0,sourceW,a.naturalHeight,0,0,W,height);ctx.restore()
}
function bg(){
 const p=state.progress,scenes=districtFor(state.stage).scenes;
 const route=clamp(p/Math.max(1,state.stageEnd)*scenes.length,0,scenes.length-.001),i=Math.floor(route),t=route-i;
 if(!art(scenes[i])){bgFallback();return}
 rect(0,0,W,H,'#92bfdf');
 // Taipei retains its three established localities; other districts pan through their supplied art.
 drawDistrictScene(scenes[i],t);
 if(i<scenes.length-1&&t>.95){ctx.save();ctx.globalAlpha=(t-.95)/.05*.72;rect(0,0,W,106,'#9cc9dd');ctx.restore()}
 if(i>0&&t<.05){ctx.save();ctx.globalAlpha=(1-t/.05)*.72;rect(0,0,W,106,'#9cc9dd');ctx.restore()}
 // Sidewalk, curb, three unchanged road lanes, and bottom sidewalk.
 rect(0,104,W,14,'#d1b4a5');rect(0,104,W,1,'#e9d3be');rect(0,110,W,1,'#b29283');
 for(let j=-1;j<36;j++){const x=j*16-p%16;rect(x,104,1,12,'#b29283');rect(x+8,111,1,5,'#b29283')}
 rect(0,116,W,3,'#a94d49');rect(0,119,W,1,'#453942');
 rect(0,120,W,133,'#545a70');rect(0,120,W,2,'#3d4559');rect(0,250,W,3,'#3a4050');
 for(let j=0;j<2;j++)for(let k=-1;k<18;k++)rect(k*34-p%34,162+j*43,18,2,'#e7e8dd');
 for(let k=-1;k<30;k++){const x=k*29-(p*.8)%29;rect(x,128+(k*19+1000)%33,2,1,'#60677a');rect(x+12,238+(k*13+300)%10,2,1,'#4d5364')}
 rect(0,253,W,17,'#c3ab97');rect(0,253,W,2,'#e2ceba');for(let k=-1;k<35;k++){const x=k*16-p%16;rect(x,255,1,15,'#a48c80')}
}
function drawHouse(h,active){
 const x=worldX(h.x);if(x<-95||x>W+95)return;
 const name='house-'+(h.style%4+1);
 if(!art(name)){drawHouseFallback(h,active);return}
 artBottom(name,x+3,104,118,93);
 // Fixed order geometry: the actual hit point remains x, DOOR_Y.
 if(active){ctx.save();ctx.globalAlpha=.76;rect(x-17,94,34,4,'#ffef8e');rect(x-17,90,2,8,'#fff1a2');rect(x+15,90,2,8,'#fff1a2');ctx.restore()}
 if(h.done){rect(x-17,4,34,16,'#416e4b');text('OK!',x,16,'#e2ffb7',10)}
 else{
  const n=Math.max(0,h.need-h.delivered-h.pending);
  rect(x-19,4,38,16,'#453a32');rect(x-18,5,36,14,active?'#ffe396':'#fff0c6');
  if(n===0)text('…',x,16,'#543a2f',12);
  for(let i=0;i<n;i++)pizza(x+(i-(n-1)/2)*13,12,.85,-.12);
  if(h.delivered||h.pending){rect(x-14,22,28,3,'#8d714b');rect(x-14,22,28*(h.delivered+h.pending)/h.need,3,'#d7f19d')}
 }
}
function drawCar(o,x,y){
 const n=['car-red','car-blue','car-yellow','car-cream','car-blue','car-cream'][Math.max(0,carColors.indexOf(o.color))];
 if(!art(n)){drawCarFallback(o,x,y);return}
 ellipse(x,y+7,24,5,'#3e4456');artBottom(n,x,y+9,49,34)
}
function drawScooter(o,x,y){
 const n=['scooter-blue','scooter-coral','scooter-mint'][o.variant%3];if(!art(n)){drawScooterFallback(o,x,y);return}
 ellipse(x,y+6,15,3,'#3e4456');artBottom(n,x,y+7,32,32)
}
function drawBike(o,x,y){
 const n=['bike-bmx','bike-road','bike-city'][o.variant%3];if(!art(n)){drawBikeFallback(o,x,y);return}
 ellipse(x,y+5,14,3,'#3e4456');artBottom(n,x,y+6,31,28)
}
function drawAnimal(o,x,y){
 const n=(o.kind==='dog'?['dog-shiba','dog-dachshund','dog-taiwan']:['cat-orange','cat-black','cat-tuxedo'])[o.variant%3];
 if(!art(n)){drawAnimalFallback(o,x,y);return}
 const bob=o.chasing?Math.sin(state.t*18)*1:0;
 ellipse(x,y+5,12,3,'#3e4456');artBottom(n,x,y+5+bob,25,23,n==='dog-dachshund'||o.kind==='cat')
}
function drawHero(x,y,pose='ride',view=state){
 const jumping=pose==='jump',p=jumping?clamp((view.t-view.jumpStart)/(view.jumpEnd-view.jumpStart),0,1):0,
 jh=jumping?visualJumpHeight(view):0,bob=pose==='ride'?Math.sin(view.t*16)*.6:0,trick=jumping?view.trick:'grab';
 // Draw the real move, including its current animation phase. The camera uses this same renderer.
 const trickArt={grab:'hero-trick-grab',kickflip:'hero-trick-flip',spin:'hero-ride',
  handstand:p>.10&&p<.90?'hero-headstand':'hero-trick-grab',heelflip:'hero-grab',360:'hero-trick-boost',backflip:'hero-trick-grab'};
 let name=jumping?(trickArt[trick]||'hero-trick-grab'):pose==='throw'?'hero-throw':'hero-ride';
 if(jumping&&!art(name))name='hero-grab';
 if(!art(name)){drawHeroFallback(x,y,pose,view);return}
 ellipse(x,y+7,20,5,'#3e4456');
 if(view===state&&pose==='ride'&&state.mode==='playing'){ctx.save();ctx.globalAlpha=.56+.22*Math.sin(view.t*15);artBottom('fx-dust',x-31,y+7,23,10);ctx.restore()}
 if(jumping){
  const ef=view.combo>=10?'fx-max':trick==='handstand'?'fx-spin':trick==='spin'||trick==='360'?'fx-orbit':view.combo>=3?'fx-flip':'fx-launch';
  ctx.save();ctx.globalAlpha=Math.sin(Math.PI*p)*.80;artCenter(ef,x-8,y-jh-17,view.combo>=10?70:53,view.combo>=10?60:42);ctx.restore()
 }
 ctx.save();
 ctx.translate(Math.round(x),Math.round(y-jh+bob+8));
 if(pose==='hurt'&&Math.floor(view.t*16)%2===0)ctx.globalAlpha=.60;
 if(jumping&&trick!=='handstand'){
  const turnAroundCenter=angle=>{ctx.translate(0,-27);ctx.rotate(angle);ctx.translate(0,27)};
  if(trick==='spin'||trick==='360'){
   const c=Math.cos(p*TAU);if(trick==='360')turnAroundCenter(Math.sin(p*TAU)*.48);
   ctx.scale((c<0?-1:1)*Math.max(.4,Math.abs(c)),1);
  }else if(trick==='backflip')turnAroundCenter(p*TAU);
  else if(trick==='kickflip'||trick==='heelflip')turnAroundCenter(Math.sin(p*TAU)*.28*(trick==='heelflip'?-1:1));
  else if(trick==='grab')turnAroundCenter(-Math.sin(Math.PI*p)*.17);
 }
 artBottom(name,0,0,name==='hero-trick-boost'?64:57,57);
 ctx.restore();
}
function artPizza(x,y,scale=1,angle=0){
 if(!art('pizza-flight')){pizza(x,y,scale,angle);return}
 ctx.save();ctx.translate(x,y);ctx.rotate(angle);artCenter('pizza-flight',0,0,19*scale,13*scale);ctx.restore()
}
function eventArt(f,p,x,y){
 const l=f.label||'';
 const n=f.kind==='drop'?'pizza-drop':l.startsWith('OLLIE')?'fx-star':l.startsWith('TIP')||l.startsWith('+$200')?'fx-coins':l.startsWith('PHOTO')?'fx-flash':l.startsWith('−1 HP')?'fx-impact':l.startsWith('+$')||l.startsWith('AIR')?'fx-delivery':null;
 if(n){ctx.save();ctx.globalAlpha=Math.max(0,1-p)*.85;if(f.kind==='drop')artCenter(n,x+7*p,y+14*p,18,14);else artCenter(n,x,y+5,25+p*6,18+p*6);ctx.restore()}
 return n!==null&&!!art(n)
}

function drawScoutCar(o,x,y){
 drawCar(o,x,y);
 // A roof-mounted flash camera and a clearly visible little gold PHOTO sign.
 rect(x-8,y-23,16,9,'#213237');rect(x-6,y-22,12,7,'#e6c680');rect(x-5,y-26,6,4,'#213237');rect(x-4,y-25,4,2,'#f5e8c3');ellipse(x+2,y-18,4,3,'#415257');ellipse(x+2,y-18,2,2,'#a7ded5');
 rect(x-21,y-38,42,11,o.photoSuccess?'#40745b':'#464337');text(o.photoSuccess?'OK!':'PHOTO',x,y-30,'#ffe18b',9);
 if(o.flashUntil>state.t){poly([[x+2,y-29],[x+7,y-22],[x+16,y-20],[x+7,y-16],[x+2,y-8],[x-2,y-16],[x-12,y-20],[x-2,y-23]],'#fff6cc')}
}
function drawPhotoFrame(o){
 if(o.photoDone||o.hit||Math.abs(o.x-playerWorldX())>165)return;
 const f=photoFrame(o),x=worldX(f.left),r=worldX(f.right),y=f.top,b=f.bottom,ready=photoFits(o,playerWorldX()),c=ready?'#fff6bf':'#f2d881b0',l=8;
 for(const [xx,yy,sx,sy] of [[x,y,1,1],[r,y,-1,1],[x,b,1,-1],[r,b,-1,-1]]){
  line(xx,yy,xx+sx*l,yy,c,1);line(xx,yy,xx,yy+sy*l,c,1)
 }
}
// Freeze the real scene at the shutter instant; no later poses or recreated backgrounds.
function captureScoutPhoto(){
 const scene=document.createElement('canvas');scene.width=W;scene.height=H;
 const original=ctx;ctx=scene.getContext('2d',{alpha:false});ctx.imageSmoothingEnabled=false;
 try{draw(true)}finally{ctx=original}
 const photo=document.createElement('canvas');photo.width=160;photo.height=120;
 const pc=photo.getContext('2d',{alpha:false});pc.imageSmoothingEnabled=false;
 const x=clamp(Math.round(PLAYER_X-photo.width/2),0,W-photo.width);
 const y=clamp(Math.round(state.y-visualJumpHeight()-20-photo.height/2),0,H-photo.height);
 pc.drawImage(scene,x,y,photo.width,photo.height,0,0,photo.width,photo.height);
 return photo.toDataURL('image/webp',.88)
}
function draw(photoCapture=false){
 const target=!photoCapture&&state.mode==='playing'?findTarget():null;
 ctx.save();if(!photoCapture&&state.shake>state.t){ctx.translate(Math.round(Math.sin(state.t*97)*2),Math.round(Math.cos(state.t*80)*1))}
 bg();for(const h of state.houses)drawHouse(h,h===target&&state.stock>0);
 if(!photoCapture&&state.mode==='playing')for(const o of state.obstacles)if(o.scout)drawPhotoFrame(o);
 const px=PLAYER_X;
 if(target&&state.stock>0&&state.mode==='playing'){const tx=worldX(target.x);poly([[px,state.y-10],[tx-10,DOOR_Y+5],[tx+10,DOOR_Y+5]],'#f7dd9140');for(let i=0;i<9;i++){let t=i/9;rect(px+(tx-px)*t,state.y-25+(DOOR_Y-state.y+25)*t,2,2,'#fff2a9')}}
 // Depth sort gives the road its 3/4 view.
 const things=[];for(const s of state.sewers){const x=worldX(s.x);if(x>-35&&x<W+35)things.push({y:s.y,draw:()=>drawSewer(s,x,s.y)})}
 for(const o of state.obstacles){const x=worldX(o.x);if(x<-50||x>W+50)continue;things.push({y:o.y,draw:()=>{if(o.kind==='car'){if(o.scout)drawScoutCar(o,x,o.y);else drawCar(o,x,o.y)}else if(o.kind==='bike')drawBike(o,x,o.y);else if(o.kind==='scooter')drawScooter(o,x,o.y);else {drawAnimal(o,x,o.y);if(!o.hit&&!o.cleared&&(o.chasing||(o.catMove&&state.t<o.catMove.at))){rect(x-7,o.y-29,14,10,'#523b38');text(o.kind==='dog'?'!':o.catMove.to>o.catMove.from?'v':'^',x,o.y-21,'#ffdf83',9)}}}})}
 const pose=state.t<state.hurtUntil?'hurt':state.t<state.jumpEnd?'jump':state.t<state.throwUntil?'throw':'ride';
 things.push({y:state.y,draw:()=>drawHero(px,state.y,pose)});things.sort((a,b)=>a.y-b.y).forEach(o=>o.draw());
 for(const f of state.flights){const v=clamp(f.age/f.duration,0,1);const x=worldX(f.startX+(f.targetX-f.startX)*v),y=f.startY+(f.targetY-f.startY)*v-13*Math.sin(Math.PI*v);artPizza(x,y,1.1,f.spin+v*TAU)}
 if(!photoCapture)for(const f of state.fx){const p=clamp((state.t-f.t)/f.life,0,1),x=worldX(f.x),y=f.y-p*15;const painted=eventArt(f,p,x,y);ctx.globalAlpha=1-p*.85;if(f.kind==='drop'&&!painted)pizza(x+7*p,y+14*p,1.0,p*5);if(f.label){text(f.label,x+1,y+1,'#28353a',10);text(f.label,x,y,f.col,10)}ctx.globalAlpha=1}
 if(!photoCapture&&state.mode==='playing'&&state.stageBanner>state.t){const n=state.stage;rect(W/2-76,H/2-19,152,36,'#233a41e8');rect(W/2-75,H/2-18,150,1,'#e7c16a');text('BLOCK '+String(n).padStart(2,'0'),W/2,H/2-3,'#ffe4a0',15);text(districtFor(n).name+' · '+districtFor(n).english,W/2,H/2+10,'#c4dfc3',9)}
 ctx.restore()
}
// A separate practice scene shares the hero artwork, never the real run's progress or stock.
const practiceCanvas=$('practice'),practiceCtx=practiceCanvas.getContext('2d',{alpha:false});
practiceCtx.imageSmoothingEnabled=false;
const practiceLanes=[66,89,112],practiceButtons=[...document.querySelectorAll('[data-demo]')];
const practice={t:0,lane:1,y:89,combo:0,trick:'grab',jumpStart:-100,jumpEnd:-100,throwUntil:-100,flight:null,action:null,actionUntil:0,deliveredUntil:0};
let briefingReturn='menu';
function openBriefing(from='menu'){
 briefingReturn=from;
 Object.assign(practice,{t:0,lane:1,y:practiceLanes[1],combo:0,trick:'grab',jumpStart:-100,jumpEnd:-100,throwUntil:-100,flight:null,action:null,actionUntil:0,deliveredUntil:0});
 $('practiceStatus').textContent='按鍵試試看';
 for(const b of practiceButtons)b.classList.remove('active');
 mode('help');$('briefingContent').scrollTop=0;$('briefingTitle').focus({preventScroll:true});drawPractice(0)
}
function closeBriefing(){mode(briefingReturn);$(briefingReturn==='over'?'retry':'start').focus({preventScroll:true})}
const practiceLabels={up:'向上換道',down:'向下換道',throw:'投擲披薩',jump:'豚跳'};
function practiceAction(k){
 if(state.mode!=='help'||!practiceLabels[k])return;
 if(k==='up'||k==='down')practice.lane=clamp(practice.lane+(k==='up'?-1:1),0,2);
 if(k==='jump'&&practice.t>=practice.jumpEnd+.02){
  practice.jumpStart=practice.t;practice.jumpEnd=practice.t+.79;practice.trick='grab';sfx('jump')
 }
 if(k==='throw'){
  practice.throwUntil=practice.t+.25;practice.flight={t:practice.t,x:114,y:practice.y-13-visualJumpHeight(practice)*.68};sfx('throw')
 }
 practice.action=k;practice.actionUntil=practice.t+(k==='jump'?.83:.65);
 $('practiceStatus').textContent=practiceLabels[k];
 for(const b of practiceButtons)b.classList.toggle('active',b.dataset.demo===k)
}
for(const b of practiceButtons){
 b.addEventListener('click',()=>practiceAction(b.dataset.demo));
 b.addEventListener('contextmenu',e=>e.preventDefault())
}
function drawPractice(dt){
 const q=practice;
 q.t+=dt;
 const goal=practiceLanes[q.lane];q.y+=(goal-q.y)*Math.min(1,dt*20);
 if(q.action&&q.t>=q.actionUntil){q.action=null;for(const b of practiceButtons)b.classList.remove('active');$('practiceStatus').textContent='按鍵試試看'}
 if(q.flight&&q.t-q.flight.t>=.35){q.flight=null;q.deliveredUntil=q.t+.65;sfx('deliver')}
 const original=ctx;ctx=practiceCtx;
 try {
  // Practice uses the same Taipei layers, storefront artwork and street palette as gameplay.
  rect(0,0,320,128,'#92bfdf');
  const skyline=art('taipei-xinyi');
  if(skyline)ctx.drawImage(skyline,0,0,320,46);
  rect(0,45,320,9,'#d1b4a5');
  for(let k=0;k<27;k++){rect(k*13,45,1,9,'#b29283');rect(k*13+6,50,1,4,'#b29283')}
  rect(0,54,320,2,'#a94d49');
  rect(0,56,320,67,'#545a70');rect(0,123,320,1,'#3a4050');rect(0,124,320,4,'#c3ab97');
  for(let j=0;j<2;j++)for(let i=-1;i<=14;i++)rect(i*28-(q.t*46)%28,78+j*23,13,1,'#e7e8dd');
  for(let i=0;i<12;i++){rect(i*29-(q.t*32)%29,62+i%3*22,2,1,'#60677a')}
  // Keep the center of the shop door aligned with the practice throw target at x=105.
  if(!artBottom('house-3',107,45,78,41)){rect(71,5,68,40,'#ad9a85');rect(98,25,14,20,'#876b58')}
  const served=q.deliveredUntil>q.t;
  rect(95,2,20,10,served?'#416e4b':'#453a32');
  if(served){text('OK!',105,10,'#e2ffb7',8);artCenter('fx-delivery',105,31,18,16)}
  else{rect(96,3,18,8,'#fff0c6');pizza(105,7,.62,-.12)}
  rect(98,43,14,1,served?'#b1eaa4':'#ffef8e');
  // Highlight the destination lane without altering the lane logic of the game.
  rect(190,goal-2,38,4,'#d5d29c');poly([[229,goal-5],[235,goal],[229,goal+5]],'#d5d29c');
  ctx.save();ctx.scale(.68,.68);
  drawHero(105/.68,q.y/.68,q.t<q.jumpEnd?'jump':q.t<q.throwUntil?'throw':'ride',q);
  ctx.restore();
  if(q.flight){const f=q.flight,v=clamp((q.t-f.t)/.35,0,1);artPizza(f.x+(105-f.x)*v,f.y+(30-f.y)*v-11*Math.sin(Math.PI*v),.77,v*TAU)}
 }finally{ctx=original}
}
let last=performance.now();function loop(now){const dt=clamp((now-last)/1000,0,.10);last=now;let rem=dt;while(rem>0&&state.mode==='playing'){const step=Math.min(rem,1/60);update(step);rem-=step}hud();draw();if(state.mode==='help')drawPractice(dt);musicTick();requestAnimationFrame(loop)}
buildStage(1);hideToast();mode('menu');hud();draw();requestAnimationFrame(loop);
