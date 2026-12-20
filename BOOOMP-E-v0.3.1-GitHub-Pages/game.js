"use strict";
const $=id=>document.getElementById(id);
const canvas=$('game'),ctx=canvas.getContext('2d',{alpha:false});
const images={}, buffers={}, audioNames=['rhythm-loop','chomp','pearl','punch-swing','punch','crash','dodge','move','hurt','miss','combo','start','end','kick','snare','hat','ride'];
const audioURL=n=>'assets/audio/'+n+'.wav?v=023';
const FORMS=['base','white','blue','yellow'], FORM_NAMES={base:'原始',white:'SPEED RIDER',blue:'末日騎士',yellow:'SUPER BOOM'};
const ENEMY_ART=['turtle','octopus','jelly','shrimp','crab','squid','shark','seahorse'].map(n=>'thug-'+n);
const FURNITURE_ART=['chair','table','crate','barrel','bench','stool','cupboard','stacked-crates'];
const heroArt=(form,pose)=>'boom-'+(form==='base'?'':form+'-')+pose;
const imgNames=[...FORMS.flatMap(form=>['idle','bite','punch','jump'].map(pose=>heroArt(form,pose))),'pearl','thug',...ENEMY_ART,...FURNITURE_ART,'street-facades','street-road'];
function formForCombo(combo){return combo>=61?'yellow':combo>=31?'blue':combo>=11?'white':'base'}
function randomArt(list,previous){const choices=list.filter(n=>n!==previous);return choices[Math.floor(Math.random()*choices.length)]}
let audio=null,muted=false,audioLoading=null,master=null,backing=null;
const rhythmBytes=typeof fetch==='function'?fetch(audioURL('rhythm-loop')).then(r=>r.ok?r.arrayBuffer():null).catch(()=>null):null;
function audioReady(){
  if(muted)return;
  try{if(!audio){audio=new (window.AudioContext||window.webkitAudioContext)();master=audio.createGain();master.gain.value=.73;master.connect(audio.destination);audioLoading=Promise.all(audioNames.map(async n=>{try{let bytes=n==='rhythm-loop'&&rhythmBytes?await rhythmBytes:null;if(!bytes){const r=await fetch(audioURL(n));if(!r.ok)throw Error('audio');bytes=await r.arrayBuffer();}buffers[n]=await audio.decodeAudioData(bytes);}catch(e){}}));} if(audio.state==='suspended')audio.resume().catch(()=>{});}catch(e){}
}
function play(n,vol=1,rate=1){
 if(muted)return;
 if(audio&&buffers[n]&&master&&audio.state==='running'){let s=audio.createBufferSource(),g=audio.createGain();s.buffer=buffers[n];s.playbackRate.value=rate;g.gain.value=Math.min(vol,1.1);s.connect(g);g.connect(master);s.onended=()=>{s.disconnect();g.disconnect()};s.start();return;}
 // works for local files and while buffers are loading
 if(!['kick','snare','hat','ride'].includes(n))try{let a=new Audio(audioURL(n));a.volume=Math.min(1,vol*.6);a.playbackRate=rate;a.play().catch(()=>{});}catch(e){}
}
// Each bar is a deliberately authored four-beat phrase. P = pearl, F = fishman, J = furniture.
const PHRASES=[
 [[0,'F'],[1,'P'],[2,'F']],                         // 搭 東 搭 —
 [[0,'F'],[2,'J']],                                 // 搭 — 跳 —
 [[0,'P'],[1,'F'],[2,'F'],[3,'F']],                 // 東 搭 搭 康
 [[0,'F'],[1,'P'],[2,'F'],[3,'F']],                 // 搭 東 搭 搭
 [[0,'F'],[1,'F'],[2,'P'],[3,'F']],                 // 搭 搭 東 搭
 [[0,'P'],[2,'J']],                                 // 東 — 跳 —
 [[0,'F'],[1,'F'],[2,'P']],
 [[0,'F'],[1,'F'],[2,'P'],[3,'F']]
];
const STAGE_BARS=PHRASES.length, LEAD_BEATS=2, TRAVEL_BEATS=4;
const MAX_HP=3, BITE_EARLY=.34*2/3, BITE_LATE=.30*2/3, PUNCH_EARLY=BITE_EARLY, PUNCH_LATE=BITE_LATE, PUNCH_BUFFER=.12, JUMP_GRACE=.13, PEARLS_PER_HP=5;
let beat=60/tempo(1),travel=beat*TRAVEL_BEATS;
const state={mode:'menu',time:0,stageStart:0,score:0,combo:0,maxcombo:0,hp:MAX_HP,pearls:0,stage:1,lanes:1,lane:0,beatStep:0,nextSpawn:0,chart:[],items:[],fx:[],playerY:0,anim:'idle',animTill:0,hurtTill:0,nextMove:0,shake:0,jumpStart:-100,jumpEnd:-100,nextPunch:0,pendingPunch:null};
// Preserve opening stages, then increase by 8 BPM after every completed street with no speed cap.
function tempo(stage){return stage<=8?Math.min(124,90+Math.max(0,stage-3)*8):124+(stage-8)*8}
function stageChart(stage){
 const lanes=Math.min(3,stage),chart=[];let previousEnemy='',previousFurniture='';
 // Lane changes happen on bar boundaries, using repeating, predictable phrases.
 const route=lanes===1?[0]:lanes===2?[0,0,1,1,0,0,1,0]:[0,0,1,1,2,2,0,1];
 for(let bar=0;bar<STAGE_BARS;bar++){
  let phrase=PHRASES[bar];let lane=route[bar%route.length];
  // As tempo rises, introduce a small syncopated fill, never near furniture.
  if(stage>=5&&bar===6)phrase=[[0,'F'],[.5,'F'],[1,'P'],[2,'F']];
  if(stage>=6&&bar===7)phrase=[[0,'F'],[1,'P'],[2,'F'],[2.5,'F']];
  for(const [b,k] of phrase){
   const pulse=LEAD_BEATS+bar*4+b;
   const art=k==='P'?'pearl':k==='F'?(previousEnemy=randomArt(ENEMY_ART,previousEnemy)):(previousFurniture=randomArt(FURNITURE_ART,previousFurniture));
   chart.push({id:stage*1000+chart.length,pulse,at:state.stageStart+pulse*beat,spawnAt:state.stageStart+(pulse-TRAVEL_BEATS)*beat,lane,kind:k==='P'?'pearl':k==='F'?'thug':bar%2?'chair':'crate',art,done:false,spin:chart.length*.73});
  }
 }
 return chart;
}
function stopBacking(){
 if(!backing)return;
 const old=backing;backing=null;
 try{const now=audio.currentTime;old.gain.gain.cancelScheduledValues(now);old.gain.gain.setValueAtTime(old.gain.gain.value,now);old.gain.gain.linearRampToValueAtTime(0,now+.025);old.source.stop(now+.03);}catch(e){}
}
function syncBacking(){
 if(state.mode!=='running'||muted||!audio||audio.state!=='running'||!buffers['rhythm-loop']||!master){stopBacking();return;}
 const elapsed=Math.max(0,state.time-state.stageStart),now=audio.currentTime;
 // The audio loop and the scrolling chart share the same stage-relative beat phase.
 if(backing&&backing.stage===state.stage&&Math.abs((now-backing.clockStart)-elapsed)<.11)return;
 stopBacking();
 try{
  const source=audio.createBufferSource(),gain=audio.createGain(),rate=tempo(state.stage)/80;
  source.buffer=buffers['rhythm-loop'];source.loop=true;source.playbackRate.value=rate;
  gain.gain.setValueAtTime(0,now);gain.gain.linearRampToValueAtTime(.76,now+.008);
  source.connect(gain);gain.connect(master);source.onended=()=>{source.disconnect();gain.disconnect()};
  source.start(now,(elapsed*rate+(4-LEAD_BEATS)*.75)%source.buffer.duration);
  backing={source,gain,stage:state.stage,clockStart:now-elapsed};
 }catch(e){}
}
function music(step){
 // Temporary beat fallback while the loop loads or Web Audio is unavailable.
 if(backing||(!muted&&audio&&audio.state==='running'&&buffers['rhythm-loop']))return;
 const b=Math.floor(step/2),sub=step%2,beatInBar=((b-LEAD_BEATS)%4+4)%4;
 if(!sub){play(beatInBar===1||beatInBar===3?'snare':'kick',.29);play('ride',.15);}
 play('hat',sub?.07:.11);

}
function resetStage(n){
 stopBacking();state.stage=n;state.lanes=Math.min(3,n);state.lane=Math.min(state.lane,state.lanes-1);
 beat=60/tempo(n);travel=TRAVEL_BEATS*beat;
 state.stageStart=state.time;state.beatStep=0;state.nextSpawn=0;state.items=[];state.chart=stageChart(n);
 while(state.nextSpawn<state.chart.length&&state.chart[state.nextSpawn].spawnAt<=state.time+1e-6)spawn();
 state.playerY=laneY(state.lane);state.jumpStart=-100;state.jumpEnd=-100;state.nextPunch=state.time+beat;state.pendingPunch=null;
 dirtyHud=true;beatText='';lastPip=-1;beatFill.style.transform='scaleX(0)';beatLabel.textContent='♪ '+tempo(n)+' BPM · 準備';
}
const ptr=new Map(), keys=new Set(), held=new Map();
const controlButtons=Array.from(document.querySelectorAll('[data-control]'));
const beatPips=Array.from(document.querySelectorAll('.beat-pip')),beatFill=$('beatfill'),beatLabel=$('beatlabel');
const nativeTouch='ontouchstart' in window||(navigator.maxTouchPoints>0&&typeof window.TouchEvent==='function');
const streetCache=document.createElement('canvas'),streetCtx=streetCache.getContext('2d',{alpha:false});
let streetKey='',needsDraw=true,beatText='',lastPip=-1;
let serial=0;let w=480,h=250,last=performance.now(),dirtyHud=true,record={score:0,name:''},saved=false;
let roundId=0,roundPlayer=null,rankModule=null,rankStop=null,rankBusy=false,rankReady=false;
try{muted=localStorage.getItem('boom-pie-muted')==='1';}catch(e){}
function saveMute(){try{localStorage.setItem('boom-pie-muted',muted?'1':'0')}catch(e){}}
function ranking(){if(!rankModule)rankModule=import('./cloud-ranking.js?v=alias0141').catch(e=>{rankModule=null;throw e});return rankModule}
function updateRecord(){ $('best').textContent=rankReady?String(record.score||0).padStart(6,'0'):'—';$('recordname').textContent=rankReady?(record.name?'雲端王者：'+record.name:'尚無紀錄'):'排行榜未連線';}
function rankFailed(){$('cloudRankSummary').textContent='🏆 雲端排行榜（前10名）';rankStop?.();rankStop=null;rankReady=false;updateRecord();const list=$('cloudRows');list.replaceChildren();const item=document.createElement('li');item.textContent='排行榜未連線，請稍後重試';list.append(item)}
function showRank(rows){rows=rows.slice(0,10);$('cloudRankSummary').textContent='🏆 雲端排行榜（'+rows.length+'/10）';rankReady=true;record=rows[0]||{score:0,name:''};updateRecord();const list=$('cloudRows');list.replaceChildren();if(!rows.length){const item=document.createElement('li');item.textContent='尚無紀錄';list.append(item);return}for(const row of rows){const item=document.createElement('li'),score=document.createElement('span');item.textContent=row.name;score.textContent=row.score.toLocaleString('zh-TW');item.append(score);list.append(item)}}
async function refreshRank(){if(rankStop||rankBusy)return;rankBusy=true;try{const api=await ranking();rankStop=await api.watchScores(showRank,rankFailed)}catch(e){rankFailed()}finally{rankBusy=false}}

function guestCodeValue(){const code=$('guestCode').value;return /^([A-Za-z0-9]{4}|[㐀-䶿一-鿿]{2}|[㐀-䶿一-鿿][A-Za-z0-9]{2}|[A-Za-z0-9][㐀-䶿一-鿿][A-Za-z0-9]|[A-Za-z0-9]{2}[㐀-䶿一-鿿])$/.test(code)?code:''}
function showGuestName(player){const field=$('guestNameField'),input=$('guestCode');field.hidden=player?.kind!=='guest';input.disabled=field.hidden;input.value='';input.setCustomValidity('');if(!field.hidden){try{const code=localStorage.getItem('observer-arcade-guest-code')||'';if(/^([A-Za-z0-9]{4}|[㐀-䶿一-鿿]{2}|[㐀-䶿一-鿿][A-Za-z0-9]{2}|[A-Za-z0-9][㐀-䶿一-鿿][A-Za-z0-9]|[A-Za-z0-9]{2}[㐀-䶿一-鿿])$/.test(code))input.value=code}catch(e){}}}
function rememberGuestName(player,code){if(player.kind!=='guest')return;try{if(code)localStorage.setItem('observer-arcade-guest-code',code);else localStorage.removeItem('observer-arcade-guest-code')}catch(e){}}
$('guestCode').addEventListener('input',()=>{$('guestCode').setCustomValidity('')});
function lockRoundPlayer(){const id=++roundId;roundPlayer=ranking().then(api=>api.getPlayer()).then(player=>({player}),error=>({error}));$('playerName').textContent='確認角色中…';showGuestName(null);$('save').disabled=true;roundPlayer.then(result=>{if(id!==roundId)return;$('playerName').textContent=result.player?result.player.name:'無法確認角色';showGuestName(result.player);if(state.mode==='over')$('save').disabled=!result.player;if(result.error)$('save').textContent='角色驗證失敗，請重新挑戰'})}
window.addEventListener('focus',refreshRank);window.addEventListener('pageshow',refreshRank);document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshRank()});document.querySelector('.cloud-rank').addEventListener('toggle',refreshRank);
function updateSound(){$('sound').textContent=muted?'♪ 靜音':'♫ 音效';$('sound').setAttribute('aria-pressed',String(!muted));}
updateSound();refreshRank();
function resize(){
 const r=canvas.getBoundingClientRect();if(!r.width||!r.height)return;
 // Stable logical width at small viewports. The whole time chart remains visible,
 // while the CSS playfield prevents excessively tall portrait stretching.
 const compact=window.matchMedia('(max-width:750px), (pointer:coarse) and (max-height:600px)').matches;
 const nextW=r.width>r.height*1.45?480:compact?Math.max(280,Math.round(360+Math.min(0,r.width-r.height)*.22)):Math.max(245,Math.round(320+Math.min(0,r.width-r.height)*.22));
 const nextH=Math.max(150,Math.round(nextW*r.height/r.width));
 if(canvas.width===nextW&&canvas.height===nextH)return;
 w=nextW;h=nextH;canvas.width=w;canvas.height=h;ctx.imageSmoothingEnabled=false;state.playerY=laneY(state.lane);
 streetKey='';needsDraw=true;
}
new ResizeObserver(resize).observe(canvas);resize();
function roadHeight(){return Math.min(h-53,state.lanes*Math.max(70,Math.min(108,h*.34)))}
function roadTop(){return Math.max(30,Math.round((h-17-roadHeight())/2))}
function bottom(){return roadTop()+roadHeight()}
function laneY(l){return roadTop()+(bottom()-roadTop())*(l+.5)/state.lanes}
function size(){return Math.max(26,Math.min(57,(bottom()-roadTop())/state.lanes*.85,w*.13))}
function hitX(){return Math.round(w*.22)}
function itemSpeed(){return (w-hitX()+30)/travel;}
function itemX(o){return hitX()+(o.at-state.time)*itemSpeed();}
function playerX(){return Math.max(8+size()*.57,hitX()-size()*.72);}
function noteInHitWindow(o){
 return !o.done&&!o.pastPlayer&&o.lane===state.lane&&(o.kind==='thug'||o.kind==='pearl')&&o.at-state.time<=BITE_EARLY+1e-6&&state.time-o.at<=BITE_LATE+1e-6;
}
function rearX(){return 7;}
function setMode(m){state.mode=m;needsDraw=true;document.body.classList.toggle('playing',m==='running');for(let [id,show] of [['menu',m==='menu'],['paused',m==='paused'],['over',m==='over']])$(id).classList.toggle('hidden',!show);$('pause').disabled=m!=='running'&&m!=='paused';$('pause').textContent=m==='paused'?'▶ 繼續':'Ⅱ 暫停';if(m!=='running'){clearInputs();stopBacking();}}
function start(){audioReady();Object.assign(state,{time:0,score:0,combo:0,maxcombo:0,hp:MAX_HP,pearls:0,stage:1,lanes:1,lane:0,fx:[],anim:'idle',animTill:0,hurtTill:0,nextMove:0,shake:0});resetStage(1);saved=false;$('save').title='';$('save').textContent='儲存雲端紀錄';lockRoundPlayer();setMode('running');dirtyHud=true;play('start',.55);canvas.focus({preventScroll:true});last=performance.now();}
function pause(){if(state.mode==='running')setMode('paused');else if(state.mode==='paused'){audioReady();setMode('running');last=performance.now();canvas.focus({preventScroll:true});}}
function home(){roundId++;setMode('menu');Object.assign(state,{score:0,combo:0,hp:MAX_HP,pearls:0,stage:1,lanes:1,lane:0,time:0,items:[],fx:[],anim:'idle',animTill:0,jumpStart:-100,jumpEnd:-100});resetStage(1);dirtyHud=true;}
function end(){ if(state.mode!=='running')return;setMode('over');play('end',.9);$('finalscore').textContent=String(state.score).padStart(6,'0');$('endinfo').textContent='最大連擊 '+state.maxcombo+' ・ 第 '+state.stage+' 街區'+(rankReady&&state.score>record.score?' ・ 新紀錄！':'');const id=roundId;roundPlayer?.then(result=>{if(id===roundId&&state.mode==='over')$('save').disabled=!result.player;});}
function hud(){
 $('score').textContent=String(state.score).padStart(6,'0');$('combo').innerHTML=state.combo+'<span>×</span><small class="multiplier">錢 ×'+multiplier().toFixed(2)+'</small>';$('stage').textContent=String(state.stage).padStart(2,'0');$('lanes').textContent=state.lanes+' 軌';$('hearts').innerHTML=Array.from({length:MAX_HP},(_,i)=>'<i class="heart'+(i>=state.hp?' lost':'')+'"></i>').join('');$('hearts').setAttribute('aria-label','生命 '+state.hp+' / '+MAX_HP);$('pearlcount').textContent=state.pearls+'/'+PEARLS_PER_HP;$('pearlcount').setAttribute('aria-label','回血珍珠 '+state.pearls+' / '+PEARLS_PER_HP);dirtyHud=false;
}
function effect(x,y,text,color,burst=8){state.fx.push({x,y,text,color,t:state.time,d:.53,burst,particles:Array.from({length:burst},(_,i)=>({a:i/burst*6.283+(Math.random()-.5)*.35,v:15+Math.random()*33}))});}
function furnitureShatter(x,y,good){
 // Wood splinters scatter and fall, rather than the obstacle simply disappearing.
 const wood=['#d8ad75','#b47c49','#805337','#edd1a0'];
 state.fx.push({x,y,text:good?'BREAK!':'-1 HP',color:good?'#e5efb5':'#ff8e72',t:state.time,d:.65,wood:true,
  particles:Array.from({length:16},(_,i)=>({vx:(Math.random()-.5)*115,vy:-22-Math.random()*70,w:2+Math.floor(Math.random()*5),h:2+Math.floor(Math.random()*3),color:wood[i%wood.length],rot:Math.random()*6.28,spin:(Math.random()-.5)*15}))});
}
function transformEffect(form){
 const colors={base:['#c16be2','#a856eb','#f7d4ff'],white:['#f7f4ef','#eeab69','#c2d5dd'],blue:['#53def7','#fd9b4e','#e3f8ff'],yellow:['#ffd94d','#fff5c3','#fd7e63']}[form];
 state.fx.push({x:playerX(),y:laneY(state.lane),text:form==='base'?'':FORM_NAMES[form],color:colors[0],t:state.time,d:.58,smoke:true,
 particles:Array.from({length:24},(_,i)=>({a:(i/24)*Math.PI*2+Math.random()*.3,v:15+Math.random()*28,r:3+Math.random()*5,color:colors[i%colors.length]}))});
 if(form!=='base')play('combo',.78,1.15);
}
function breakCombo(){const previous=formForCombo(state.combo);state.combo=0;state.pearls=0;if(previous!=='base')transformEffect('base');dirtyHud=true;}
// Every distinct mistake costs one life. The hurt flash is visual only, not immunity.
function loseLife(){
 if(state.mode!=='running')return false;
 breakCombo();state.hp=Math.max(0,state.hp-1);state.hurtTill=Math.max(state.hurtTill,state.time+.34);state.shake=6;dirtyHud=true;
 return true;
}
function obstacleDamage(kind,x,y){
 if(!loseLife())return;
 if(kind==='thug'){effect(x,y,'-1 HP','#ff8e72',12);play('hurt',.85);}
 else {furnitureShatter(x,y,false);play('hurt',.90);}
 if(state.hp<=0)end();
}
function multiplier(){return 1+Math.min(8,Math.floor(state.combo/4))*.25}
function success(kind,y,perfect=false){
 const beforeForm=formForCombo(state.combo);state.combo++;state.maxcombo=Math.max(state.maxcombo,state.combo);
 if(kind==='pearl'){state.pearls++;let healed=false;if(state.pearls>=PEARLS_PER_HP){state.pearls=0;healed=state.hp<MAX_HP;state.hp=Math.min(MAX_HP,state.hp+1);}effect(hitX()+size()*.55,y,healed?'HP +1':state.pearls?'PEARL '+state.pearls+'/'+PEARLS_PER_HP:'CHOMP!','#aef6d9',9);play('pearl',.88,1+Math.min(.18,(state.combo%8)*.022));}
 else if(kind==='thug'){const money=Math.round((perfect?150:100)*multiplier());state.score+=money;effect(hitX()+size()*.55,y,(perfect?'PERFECT! ':'POW! ')+'$'+money,'#ffd17e',12);play('punch',.88,1+Math.min(.18,(state.combo%8)*.022));state.shake=2;}
 else {furnitureShatter(hitX(),y,true);play('crash',.61,1.25);}
 dirtyHud=true;const newForm=formForCombo(state.combo);if(newForm!==beforeForm)transformEffect(newForm);else if(state.combo%4===0){play('combo',.53,1+Math.min(state.combo/100,.2));effect(hitX()+33,roadTop()+5,state.combo+' COMBO!','#ffd77a',10);}
}
function miss(text,y,sound='miss'){if(!loseLife())return;effect(hitX()+10,y,text+' -1 HP','#ff8e72',10);play(sound,.65);if(state.hp<=0)end();}
function laneMove(dir){if(state.mode!=='running'||state.lanes===1)return;const n=(state.lane+dir+state.lanes)%state.lanes;if(n!==state.lane){const wraps=(dir>0&&state.lane===state.lanes-1)||(dir<0&&state.lane===0);const old=state.lane;state.lane=n;if(wraps){state.playerY=laneY(n);effect(hitX()-size()*.4,laneY(old),'↻','#f5d591',4);effect(hitX()-size()*.4,state.playerY,'↻','#f5d591',5);}play('move',.26,dir<0?1.1:.9);}}
function wrongAction(y=laneY(state.lane),sound='miss'){
 miss('MISS',y,sound);
}
function jump(){
 if(state.mode!=='running')return;
 if(state.time<state.jumpEnd-.001){wrongAction();return;}
 state.jumpStart=state.time;state.jumpEnd=state.time+Math.min(.90,beat*1.22);play('dodge',.48,1.3);
 const valid=state.items.some(o=>!o.done&&!o.pastPlayer&&o.lane===state.lane&&(o.kind==='chair'||o.kind==='crate')&&jumpedAt(o.at));
 if(valid)effect(hitX()-5,laneY(state.lane)+4,'HOP!','#ade4c7',4);else wrongAction();
}
function jumpHeight(){if(state.time<state.jumpStart||state.time>=state.jumpEnd)return 0;const p=(state.time-state.jumpStart)/(state.jumpEnd-state.jumpStart);return Math.sin(Math.PI*p)*size()*.84;}
function jumpedAt(t){return t+JUMP_GRACE>=state.jumpStart+.055&&t-JUMP_GRACE<=state.jumpEnd-.055&&state.jumpEnd>state.jumpStart;}
function target(kind,early=kind==='bite'?BITE_EARLY:PUNCH_EARLY,late=kind==='bite'?BITE_LATE:PUNCH_LATE){
 const matches=state.items.filter(o=>!o.done&&!o.pastPlayer&&o.lane===state.lane&&o.kind===(kind==='bite'?'pearl':'thug')&&o.at-state.time<=early+1e-6&&state.time-o.at<=late+1e-6);
 return matches.sort((a,b)=>Math.abs(a.at-state.time)-Math.abs(b.at-state.time))[0];
}
function landPunch(o,pressedAt){
 o.done=true;success('thug',laneY(o.lane),Math.abs(o.at-pressedAt)<=.085);
}
function resolvePunch(){
 const p=state.pendingPunch;if(!p)return;
 const o=state.items.find(o=>o.id===p.id&&!o.done&&!o.pastPlayer&&o.kind==='thug');
 // A swing may start just before the hit window. Resolve throughout the active frames,
 // not only on pointer/key down, and never hit a second enemy with the same swing.
 if(o&&o.lane===state.lane&&o.at-state.time<=PUNCH_EARLY+1e-6&&state.time-o.at<=PUNCH_LATE+1e-6){
  state.pendingPunch=null;landPunch(o,p.pressedAt);return;
 }
 if(!o||state.time>=p.until||o.lane!==state.lane){state.pendingPunch=null;if(p.penalize)wrongAction();}
}
function action(kind,explicit=true){
 if(state.mode!=='running')return false;
 if(kind==='punch'&&state.pendingPunch){resolvePunch();if(state.mode!=='running')return false;if(state.pendingPunch){if(explicit)wrongAction();return false;}}
 state.anim=kind;state.animTill=state.time+(kind==='bite'?.22:.18);
 const o=target(kind);
 if(o){if(kind==='punch')landPunch(o,state.time);else{o.done=true;success(o.kind,laneY(o.lane),Math.abs(o.at-state.time)<=.085);}return true;}
 if(kind==='punch'){
  const upcoming=target('punch',PUNCH_EARLY+PUNCH_BUFFER,0);
  if(upcoming){state.pendingPunch={id:upcoming.id,pressedAt:state.time,until:state.time+PUNCH_BUFFER+.025,penalize:explicit};play('punch-swing',.36);return true;}
 }
 if(explicit){
  wrongAction(laneY(state.lane),kind==='bite'?'chomp':'punch-swing');
 }
 return false;
}
const keyMap={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'bite',ArrowRight:'punch',' ':'jump',w:'up',s:'down',a:'bite',d:'punch',W:'up',S:'down',A:'bite',D:'punch'};
function press(kind,token){if(state.mode!=='running')return;held.set(token,{kind,serial:++serial});if(kind==='up'||kind==='down'){laneMove(kind==='up'?-1:1);state.nextMove=state.time+.30;}else if(kind==='jump'){jump();}else{action(kind,true);if(kind==='punch')state.nextPunch=state.time+beat;}buttons();}
function release(token){held.delete(token);buttons()}
function buttons(){for(const b of controlButtons){let active=false;for(const v of held.values())if(v.kind===b.dataset.control){active=true;break}b.classList.toggle('active',active)}}
function clearInputs(){held.clear();keys.clear();ptr.clear();buttons()}
window.addEventListener('keydown',e=>{if(e.target instanceof HTMLInputElement)return;if(e.key==='Escape'){e.preventDefault();pause();return;}let k=keyMap[e.key];if(!k)return;e.preventDefault();if(!keys.has(e.code)){keys.add(e.code);press(k,'key:'+e.code)}});
window.addEventListener('keyup',e=>{if(keyMap[e.key]){e.preventDefault();keys.delete(e.code);release('key:'+e.code)}});
// Use native touch identifiers on touch devices, keeping left and right thumbs independent.
// Pointer events stay available for desktop, pen and older touch browsers.
for(const b of controlButtons){
 b.addEventListener('pointerdown',e=>{if(nativeTouch&&e.pointerType==='touch')return;e.preventDefault();if(state.mode!=='running'||e.button!==0)return;const t='ptr:'+e.pointerId;if(ptr.has(t))return;ptr.set(t,b);try{b.setPointerCapture(e.pointerId)}catch(_){}press(b.dataset.control,t)});
 const stop=e=>{if(nativeTouch&&e.pointerType==='touch')return;const t='ptr:'+e.pointerId;if(ptr.delete(t))release(t)};
 for(const ev of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(ev,stop);
 b.addEventListener('contextmenu',e=>e.preventDefault());
}
if(nativeTouch){
 document.addEventListener('touchstart',e=>{if(state.mode!=='running')return;let handled=false;for(const t of e.changedTouches){const b=t.target.closest?.('[data-control]');if(!b)continue;handled=true;const id='touch:'+t.identifier;if(ptr.has(id))continue;ptr.set(id,b);press(b.dataset.control,id)}if(handled&&e.cancelable)e.preventDefault()},{passive:false,capture:true});
 document.addEventListener('touchmove',e=>{if([...e.changedTouches].some(t=>ptr.has('touch:'+t.identifier))&&e.cancelable)e.preventDefault()},{passive:false,capture:true});
 for(const ev of ['touchend','touchcancel'])document.addEventListener(ev,e=>{let handled=false;for(const t of e.changedTouches){const id='touch:'+t.identifier;if(ptr.delete(id)){release(id);handled=true}}if(handled&&e.cancelable)e.preventDefault()},{passive:false,capture:true});
}
window.addEventListener('pointerup',e=>{const t='ptr:'+e.pointerId;if(ptr.delete(t))release(t)});
window.addEventListener('pointercancel',e=>{const t='ptr:'+e.pointerId;if(ptr.delete(t))release(t)});
window.addEventListener('orientationchange',()=>{if(state.mode==='running')pause();else clearInputs()});
for(const ev of ['selectstart','contextmenu','dragstart'])document.addEventListener(ev,e=>{if(state.mode==='running'&&e.cancelable)e.preventDefault()},{capture:true});
window.addEventListener('blur',()=>{if(state.mode==='running')pause();else clearInputs()});document.addEventListener('visibilitychange',()=>{if(document.hidden&&state.mode==='running')pause()});
$('start').addEventListener('click',start);$('retry').addEventListener('click',start);$('pause').addEventListener('click',pause);$('resume').addEventListener('click',pause);$('quit').addEventListener('click',home);$('home').addEventListener('click',home);
$('sound').addEventListener('click',()=>{muted=!muted;saveMute();updateSound();if(master)master.gain.value=muted?0:.73;if(!muted){audioReady();play('pearl',.75);}});
document.querySelectorAll('[data-preview]').forEach(b=>b.addEventListener('click',()=>{if(muted){muted=false;saveMute();updateSound();if(master)master.gain.value=.73}audioReady();play(b.dataset.preview,.9)}));
$('save').addEventListener('click',async()=>{if(saved||state.mode!=='over'||$('save').disabled)return;if(!$('guestNameField').hidden&&!$('guestCode').reportValidity())return;const id=roundId,score=state.score,code=guestCodeValue();saved=true;$('guestCode').disabled=true;$('save').disabled=true;$('save').textContent='儲存中…';try{const {player,error}=await roundPlayer;if(!player)throw error||Error('無法確認遊玩角色');const result=await (await ranking()).submitScore(player,score,code);if(id!==roundId||state.mode!=='over')return;rememberGuestName(player,code);$('save').textContent=result.improved?'已儲存雲端紀錄':'本局未超越個人最高紀錄';refreshRank()}catch(e){if(id!==roundId||state.mode!=='over')return;saved=false;$('save').disabled=false;$('guestCode').disabled=$('guestNameField').hidden;$('save').textContent=code&&['PERMISSION_DENIED','permission-denied'].includes(e?.code)?'暱稱尚未啟用，清空後重試':'儲存失敗，按此重試';$('save').title=String(e?.message||e)}});
function spawn(){
 const o=state.chart[state.nextSpawn++];
 if(o)state.items.push({...o});
}
function update(dt){
 if(state.mode!=='running')return;
 state.time+=dt;
 const stageElapsed=state.time-state.stageStart;

 while(state.nextSpawn<state.chart.length&&state.chart[state.nextSpawn].spawnAt<=state.time+1e-6)spawn();
 while(state.beatStep*beat/2<=stageElapsed+1e-6){music(state.beatStep);state.beatStep++;}
 resolvePunch();
 if(state.mode!=='running')return;
 const actions=[...held.values()].sort((a,b)=>b.serial-a.serial);
 const move=actions.find(a=>a.kind==='up'||a.kind==='down');if(move&&state.time>=state.nextMove){laneMove(move.kind==='up'?-1:1);state.nextMove=state.time+.27;}
 // Holding BITE is generous; holding PUNCH repeats on the player's own beat, never auto-targets a fish.
 const bite=actions.find(a=>a.kind==='bite'),punch=actions.find(a=>a.kind==='punch');
 if(bite&&(!punch||bite.serial>punch.serial)){state.anim='bite';state.animTill=state.time+.07;const o=target('bite');if(o&&o.at-state.time<=.025)action('bite',false);}
 if(punch&&(!bite||punch.serial>bite.serial)&&state.time>=state.nextPunch){
  action('punch',true);state.nextPunch+=beat;
  if(state.nextPunch<state.time)state.nextPunch=state.time+beat;
 }
 if(state.mode!=='running')return;
 for(const o of state.items){if(o.done)continue;
  const furniture=o.kind==='chair'||o.kind==='crate',same=o.lane===state.lane,y=laneY(o.lane);
  if(furniture||o.kind==='thug'){
   const late=furniture?JUMP_GRACE:PUNCH_LATE;
   // A correct jump breaks the object on its beat; keep the late grace only for undecided hits.
   if(furniture&&same&&!o.pastPlayer&&state.time>=o.at&&jumpedAt(o.at)){o.done=true;success('dodge',y);continue;}
   if(!o.pastPlayer&&state.time>=o.at+late){
    // Jump must clear the furniture in its own lane; fishmen must be punched.
    if(same){o.done=true;if(furniture&&jumpedAt(o.at))success('dodge',y);else obstacleDamage(o.kind,hitX(),y);}
    else o.pastPlayer=true;
   }
   // Unhandled furniture and fishmen continue moving and hit the rear wall.
   if(!o.done&&o.pastPlayer&&itemX(o)<=rearX()){o.done=true;obstacleDamage(o.kind,rearX(),y);}
  }else{
   if(state.time<o.at+BITE_LATE)continue;
   o.done=true;miss('PEARL MISS',y); // Every missed object costs exactly one HP.
  }
  if(state.mode!=='running')break;
 }
 state.items=state.items.filter(o=>!o.done);
 if(state.mode==='running'&&stageElapsed>=beat*(LEAD_BEATS+STAGE_BARS*4)&&state.nextSpawn===state.chart.length&&!state.items.length){resetStage(state.stage+1);effect(w*.47,roadTop()+7,'STAGE '+state.stage+' · '+state.lanes+' LANES','#ffd18b',15);play('combo',.65);return;}
 state.fx=state.fx.filter(f=>state.time-f.t<f.d);
 state.playerY+=(laneY(state.lane)-state.playerY)*Math.min(1,dt*30);
 state.shake=Math.max(0,state.shake-dt*20);
 }
function renderBeat(){
 const stageElapsed=Math.max(0,state.time-state.stageStart),beatIndex=Math.floor(stageElapsed/beat),phase=(stageElapsed%beat)/beat,barBeat=((beatIndex-LEAD_BEATS)%4+4)%4;
 beatFill.style.transform='scaleX('+((barBeat+phase)/4)+')';
 const bar=Math.min(STAGE_BARS-1,Math.max(0,Math.floor((beatIndex-LEAD_BEATS)/4)));
 const label='♪ '+tempo(state.stage)+' BPM · '+(beatIndex<LEAD_BEATS?'準備 '+(LEAD_BEATS-beatIndex):'第 '+(bar+1)+' 段 · '+(barBeat+1)+'/4');
 if(beatText!==label){beatLabel.textContent=label;beatText=label}
 if(lastPip!==barBeat){beatPips.forEach((x,i)=>x.classList.toggle('current',i===barBeat));lastPip=barBeat}
}
function rect(x,y,a,b,c){ctx.fillStyle=c;ctx.fillRect(Math.round(x),Math.round(y),Math.round(a),Math.round(b))}
function text(t,x,y,color,font='bold 8px monospace',align='left'){ctx.font=font;ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillStyle=color;ctx.fillText(t,Math.round(x),Math.round(y))}
function drawStreetBase(g){
 const rect=(x,y,a,b,c)=>{g.fillStyle=c;g.fillRect(Math.round(x),Math.round(y),Math.round(a),Math.round(b))};
 const text=(t,x,y,color,font='bold 8px monospace',align='left')=>{g.font=font;g.textAlign=align;g.textBaseline='middle';g.fillStyle=color;g.fillText(t,Math.round(x),Math.round(y))};
 rect(0,0,w,h,'#122a33');let T=roadTop(),B=bottom(),road=B-T;
 // The approved underwater western street. Decorative scenery never changes lane geometry.
 const facade=images['street-facades'],roadImg=images['street-road'];
 if(facade){
  const sw=Math.min(facade.width,facade.height*w/Math.max(T,1)*1.32);
  g.drawImage(facade,(facade.width-sw)/2,0,sw,facade.height,0,0,w,T);
  rect(0,0,w,T,'#11283218');
 }
 rect(0,T-2,w,2,'#d5a274');
 for(let l=0;l<state.lanes;l++){
  let y=T+l*road/state.lanes,ln=road/state.lanes;
  rect(0,y,w,ln,'#9c6143');
  if(roadImg)g.drawImage(roadImg,0,Math.round(y),w,Math.ceil(ln));
  rect(0,y,w,ln,l===state.lane?'#40282654':'#172c3b77');
  rect(0,y,w,1,'#e3bc8e');rect(0,y+ln-2,w,1,'#372b2a');
  rect(0,y+2,hitX(),ln-4,l===state.lane?'#35484b63':'#142d3b70');
  if(l===state.lane){rect(0,y+2,3,ln-4,'#dac686');rect(6,y+ln/2-1,8,3,'#d2bb7d')}
 }
 rect(0,B,w,h-B,'#724b3a');
 if(roadImg&&h>B)g.drawImage(roadImg,0,B,w,h-B);
 rect(0,B,w,h-B,'#1b283a75');rect(0,B,w,2,'#a37c51');
 // Rear bumper: furniture that passes the character can still collide here.
 rect(0,T,6,B-T,'#80533c');for(let yy=T+2;yy<B-2;yy+=9){rect(0,yy,6,4,'#be945d');}
 // Two matching portals signal instantaneous circular movement (when multiple lanes exist).
 if(state.lanes>1){
  for(let [l,mark] of [[0,'UP'],[state.lanes-1,'DN']]){
   const X=Math.max(8,Math.round(hitX()-size()*.85)),Y=Math.round(laneY(l)-size()*.47),doorH=Math.round(size()*.94),doorW=Math.round(size()*.49);
   rect(X,Y,doorW,doorH,'#142327');rect(X,Y,doorW,2,'#d7ab65');rect(X,Y,2,doorH,'#a87b4f');rect(X+doorW-2,Y,2,doorH,'#a87b4f');rect(X+4,Y+6,Math.max(4,doorW-8),doorH-10,'#365b5d');text(mark,X+doorW/2,Y-5,'#e9c486','bold 7px monospace','center');
  }
 }
}
function drawBackground(){
 const T=roadTop(),B=bottom(),road=B-T,key=[w,h,state.lanes,state.lane].join(':');
 if(streetKey!==key){if(streetCache.width!==w||streetCache.height!==h){streetCache.width=w;streetCache.height=h}streetCtx.imageSmoothingEnabled=false;drawStreetBase(streetCtx);streetKey=key}
 ctx.drawImage(streetCache,0,0);
 // Match the visible target band to the ACTUAL bite/punch window, independently of device width or tempo.
 const speed=itemSpeed(),left=Math.max(rearX(),hitX()-speed*BITE_LATE),right=hitX()+speed*BITE_EARLY;
 const laneH=road/state.lanes,top=T+state.lane*laneH+2,zoneH=laneH-4;
 const pulse=state.mode==='running'?Math.max(0,1-((state.time-state.stageStart)%beat)/.18):0;
 const ready=state.mode==='running'&&state.items.some(noteInHitWindow);
 rect(left,top,right-left,zoneH,ready?'#e5c96a32':'#e5c96a19');
 for(let yy=top;yy<top+zoneH;yy+=7){rect(left,yy,1,3,'#d7b97b');rect(right,yy,1,3,'#d7b97b');}
 // Draw the perfect-timing line continuously, with matching foot-level targets.
 rect(hitX()-1,T,2,B-T,ready||pulse>.1?'#fff0ae':'#e4c58a');
 for(let l=0;l<state.lanes;l++){
  const y=laneY(l)+size()*.46,active=l===state.lane;
  rect(hitX()-5,y-1,11,3,active?'#ffeda4':'#b9aa7b');
  rect(hitX()-2,y-4,5,9,active?'#ffeda4':'#b9aa7b');
 }
 rect(hitX()-16,T-17,32,14,'#1b202be0');rect(w-91,T-17,89,14,'#1b202bbd');
 text('HIT',hitX(),T-10,ready?'#fff4bc':'#f8d893','bold 9px monospace','center');
 text('PEARL STREET',w-7,T-10,'#d7b887','bold 9px monospace','right');
 if(state.mode==='running'&&state.time-state.stageStart<beat*LEAD_BEATS){
  const n=Math.max(1,LEAD_BEATS-Math.floor((state.time-state.stageStart)/beat));
  text('READY '+n+'  ·  '+state.lanes+' LANE'+(state.lanes>1?'S':''),w/2,T+12,'#f6d38a','bold 11px monospace','center');
 }
}
function sprite(name,x,y,s,flip=false){const im=images[name];if(!im)return;
 const X=Math.round(x)-Math.round(s/2),Y=Math.round(y)-Math.round(s/2),S=Math.round(s);
 if(!flip){ctx.drawImage(im,X,Y,S,S);return}
 ctx.save();ctx.translate(X+S,Y);ctx.scale(-1,1);ctx.drawImage(im,0,0,S,S);ctx.restore();
}
function draw(){
 ctx.save();if(state.shake>0)ctx.translate(Math.round((Math.random()-.5)*state.shake),0);drawBackground();
 let S=size(),x=playerX(); // stand fully behind the timing line, not on top of it
 if(state.mode==='menu'){let demo=[['pearl',.48,0],['thug',.65,0],['chair',.88,0]];for(let [k,px,l] of demo)sprite(k,w*px,laneY(l),S*.86,k==='thug');}
 else for(let o of state.items){if(o.done)continue;let X=itemX(o),Y=laneY(o.lane);if(X>w+S||X<-S)continue;
 let col=o.kind==='pearl'?'#aadfc3':o.kind==='thug'?'#db8a73':'#d0a05f';rect(X-S*.36,Y+S*.38,S*.72,2,'#16272b');
 if(o.kind==='pearl'){let yy=Y+Math.round(Math.sin(state.time*9+o.spin)*2);sprite(o.kind,X,yy,S*.74);if((Math.floor(state.time*6+o.spin)%4)===0)rect(X+S*.23,yy-S*.24,2,2,'#fff2c2');}
 else {sprite(o.art||o.kind,X,Y,S*.92,o.kind==='thug');if((o.kind==='chair'||o.kind==='crate')&&!o.pastPlayer){rect(X-15,Y-S*.57,30,10,'#81533a');text('JUMP',X,Y-S*.57+5,'#ffe2a2','bold 7px monospace','center');}}
 const ready=noteInHitWindow(o),markerY=Y+S*.46;
 // The marker represents the item's center. Align it with HIT, not the edge of its sprite.
 rect(X-3,markerY-2,7,5,'#172a2d');
 rect(X-2,markerY-3,5,7,ready?'#fff8ce':col);
 rect(X-3,markerY-1,7,3,ready?'#fff8ce':col);
 }
 let ground=state.playerY||laneY(state.lane),py=ground-jumpHeight(),a=state.animTill>state.time?state.anim:jumpHeight()>0?'jump':'idle';
 if(state.time>=state.hurtTill||Math.floor(state.time*25)%2===0){rect(x-S*.34,ground+S*.43,S*.7,3,'#12282d');sprite(heroArt(formForCombo(state.combo),a),x,py,S*1.14);if(a==='punch'){rect(x+S*.55,py-5,10,1,'#ffd38d');rect(x+S*.55,py+3,7,1,'#fff0b7');}else if(a==='bite'){rect(x+S*.5,py-6,4,2,'#c9fae2');}}
 for(let f of state.fx){let p=(state.time-f.t)/f.d;ctx.globalAlpha=1-p;
  if(f.wood){const elapsed=state.time-f.t;for(let q of f.particles){ctx.save();ctx.translate(Math.round(f.x+q.vx*elapsed),Math.round(f.y+q.vy*elapsed+105*elapsed*elapsed));ctx.rotate(q.rot+q.spin*elapsed);rect(-q.w/2,-q.h/2,q.w,q.h,q.color);ctx.restore();}}
  else if(f.smoke){for(let q of f.particles){let r=q.v*p,side=Math.max(1,q.r*(1-p));rect(f.x+Math.cos(q.a)*r,f.y+Math.sin(q.a)*r-p*12,side,side,q.color);}}
  else for(let q of f.particles){let r=q.v*p;rect(f.x+Math.cos(q.a)*r,f.y+Math.sin(q.a)*r,2,2,f.color)}
  const labelX=Math.max(30,Math.min(w-35,f.x));ctx.globalAlpha=1-p*.6;ctx.strokeStyle='#14212a';ctx.lineWidth=3;ctx.font='bold 10px monospace';ctx.textAlign='center';ctx.textBaseline='middle';ctx.strokeText(f.text,Math.round(labelX),Math.round(f.y-12-p*26));text(f.text,labelX,f.y-12-p*26,f.color,'bold 10px monospace','center');ctx.globalAlpha=1;}
 ctx.restore();
}
function loop(now){let dt=Math.max(0,Math.min(.25,(now-last)/1000));last=now;while(dt>0&&state.mode==='running'){const sub=Math.min(dt,.025);update(sub);dt-=sub;}syncBacking();if(dirtyHud)hud();if(state.mode==='running'){renderBeat();draw();needsDraw=false}else if(needsDraw){draw();needsDraw=false}requestAnimationFrame(loop)}
Promise.all(imgNames.map(n=>new Promise((resolve,reject)=>{let i=new Image();i.onload=()=>{images[n]=i;resolve()};i.onerror=reject;i.src='assets/images/'+n+'.png?v=030'}))).then(()=>{$('start').disabled=false;$('start').textContent='開始挑戰';streetKey='';needsDraw=true;requestAnimationFrame(loop)}).catch(()=>{$('start').textContent='素材載入失敗，請重新整理';});
