/* BAKI × FOUR online beta. Host is the sole game simulator. All live traffic is RTCDataChannel. */
(function(){'use strict';
const P=1, BACKGROUND_MS=30000, ACTIONS=new Set(['left','right','rotate','down','drop']), wait=ms=>new Promise(r=>setTimeout(r,ms));
const orig={menu,start,act,resolve,blast,finishMatch,render};
let session=null,attempt=0,lastCreate=0,lastJoin=0,held=new Map(),remoteHeld=new Map();
const dogName=i=>dogs[i].split('・')[0];
const safeDog=i=>Number.isInteger(i)&&i>=0&&i<dogs.length;
const online=globalThis.BakiOnline={get guest(){return session?.role==='guest'},get remoteDog(){return session?.remoteDog||0},press,release,releaseAll,visibility,tap:action=>{const k='tap';press(k,action);release(k)}};
function modal(html){show(html,'online')}
function text(id,value){if($(id))$(id).textContent=value}
function status(s){text('onlineStatus',s)}
function usable(s){return s&&session===s&&!s.closed}
function safeSend(s,m){if(!usable(s)||s.dc?.readyState!=='open'||s.dc.bufferedAmount>(m.t==='state'?96000:256000))return false;try{s.dc.send(JSON.stringify({v:P,...m}));return true}catch{return false}}
function release(key){if(!held.has(key))return;held.delete(key);pressed.delete('local:'+key);if(session?.role==='guest')safeSend(session,{t:'up',k:key,round:session.round})}
function releaseAll(){for(const k of [...held.keys()])release(k);pressed.clear();remoteHeld.clear()}
function press(key,action){const s=session;if(!usable(s)||s.phase!=='play'||paused||!running||!ACTIONS.has(action)||held.has(key))return;key=String(key).slice(0,20);held.set(key,action);if(s.role==='guest'){if(!safeSend(s,{t:'down',k:key,a:action,round:s.round}))held.delete(key)}else{orig.act(0,action);if(running)pressed.set('local:'+key,{idx:0,action,at:performance.now(),delay:action==='down'?60:155,repeat:['left','right','down'].includes(action)})}}
function stopSignal(s){if(s.signalStopped)return;s.signalStopped=true;s.unwatch?.();s.unwatch=null;if(s.roomHandle)s.roomHandle.close().catch(()=>{});if(s.guestHandle)s.guestHandle.close().catch(()=>{})}
function cleanup(s){if(!s||s.closed)return;s.closed=true;clearInterval(s.timer);clearTimeout(s.timeout);clearTimeout(s.backgroundTimer);releaseAll();stopSignal(s);try{s.dc?.close();s.pc?.close()}catch{};if(session===s)session=null}
function leave(s,reason,notify=true,cause=''){if(!usable(s))return;if(notify)safeSend(s,{t:'bye',cause});cleanup(s);running=false;over=true;paused=false;endPending=false;resetEffects();mode='duel';$('pause').disabled=false;$('help').disabled=false;modal('<h1>線上對戰</h1><p class="center" id="onlineStatus"></p><button class="primary full" id="onlineBack">返回選單</button>');status(reason);$('onlineBack').onclick=menu}
// Visibility deadlines use elapsed wall time, not counted timer ticks. A foreground peer
// can enforce the other player's deadline even if mobile browsers suspend background JS.
function backgroundExpired(s){
 if(!usable(s))return true;const now=Date.now();
 if(s.localHiddenAt!=null&&now-s.localHiddenAt>=BACKGROUND_MS){leave(s,'已離開遊戲畫面 30 秒，房間已關閉。',true,'background');return true}
 if(s.remoteHiddenAt!=null&&now-s.remoteHiddenAt>=BACKGROUND_MS){leave(s,'對手已離開遊戲畫面 30 秒，房間已關閉。',true,'peer-background');return true}
 return false
}
function scheduleBackground(s){
 clearTimeout(s.backgroundTimer);if(backgroundExpired(s))return;
 const deadlines=[s.localHiddenAt,s.remoteHiddenAt].filter(x=>x!=null);
 if(deadlines.length)s.backgroundTimer=setTimeout(()=>scheduleBackground(s),Math.max(1,BACKGROUND_MS-(Date.now()-Math.min(...deadlines))))
}
function setVisible(s,who,visible){
 if(backgroundExpired(s))return false;
 const at=who+'HiddenAt';s[who+'Visible']=visible;
 if(visible)s[at]=null;else if(s[at]==null)s[at]=Date.now();
 scheduleBackground(s);return usable(s)
}
function back(){if(session){safeSend(session,{t:'bye'});cleanup(session)}attempt++;orig.menu()}
function decorateMenu(){const holder=$('solo')?.parentElement;if(holder&&!document.getElementById('onlineEntry')){const btn=document.createElement('button');btn.id='onlineEntry';btn.textContent='線上對戰';btn.className='online-entry';btn.onclick=entry;holder.append(btn)}}
menu=function(){if(session){safeSend(session,{t:'bye'});cleanup(session)}attempt++;orig.menu();$('pause').disabled=false;$('help').disabled=false;text('p2name','四號');text('enemyBody','四號機體');decorateMenu()};
start=function(m,level=1){if(m!=='online'){if(session)cleanup(session);$('pause').disabled=false;$('help').disabled=false;text('p2name','四號');text('enemyBody','四號機體')}return orig.start(m,level)};
function entry(){if(session)cleanup(session);attempt++;modal('<div class="kicker">ONLINE DUEL</div><h1>線上對戰</h1><p class="center">將隨機代碼傳給對手，無須加好友。</p><button class="primary full" id="createRoom">建立房間</button><label class="online-label" for="joinCode">對戰代碼</label><input id="joinCode" class="online-code-input" maxlength="4" placeholder="輸入 4 碼" autocapitalize="characters" autocomplete="off" spellcheck="false"><button class="full" id="joinRoom">加入房間</button><p class="fine center" id="onlineStatus">任何人可玩・不計排行榜。離開遊戲畫面 30 秒將退出房間。點對點可能讓對手得知你的網路位址，請只將代碼分享給可信任的人。</p><button class="full" id="onlineBack">返回</button>');$('createRoom').onclick=()=>connect('host');$('joinRoom').onclick=()=>connect('guest',$('joinCode').value);$('onlineBack').onclick=menu}
function waiting(s,desc){modal('<div class="kicker">ONLINE DUEL</div><h1>等待對手</h1><p class="center" id="onlineStatus"></p><div id="roomCodeView" class="online-code"></div><button class="full" id="copyRoom" hidden>複製代碼</button><button class="full" id="onlineBack">取消 / 返回</button>');status(desc);$('onlineBack').onclick=()=>{cleanup(s);entry()};if(s.code){text('roomCodeView',s.code);$('copyRoom').hidden=false;$('copyRoom').onclick=async()=>{try{await navigator.clipboard.writeText(s.code);status('已複製，可傳送給對手。')}catch{status('請手動選取並複製代碼。')}}}}
function gather(pc){if(pc.iceGatheringState==='complete')return Promise.resolve();return new Promise(resolve=>{const done=()=>{clearTimeout(timer);pc.removeEventListener('icegatheringstatechange',change);resolve()};const change=()=>{if(pc.iceGatheringState==='complete')done()};const timer=setTimeout(done,9000);pc.addEventListener('icegatheringstatechange',change)})}
async function connect(role,raw=''){
 if(session)return;if(!globalThis.RTCPeerConnection){status('此瀏覽器不支援線上對戰。');return}
 if(role==='guest'&&Date.now()-lastJoin<15000){status('請等 15 秒再試一次。');return}
 if(role==='host'&&Date.now()-lastCreate<60000){status('建立房間間隔至少 60 秒，請稍等。');return}
 const s=session={role,phase:'pair',closed:false,remoteDog:0,ready:false,remoteReady:false,localVisible:!document.hidden,remoteVisible:true,localHiddenAt:document.hidden?Date.now():null,remoteHiddenAt:null,lastSeen:Date.now(),round:0,seq:0,remoteSeq:0};const token=++attempt;scheduleBackground(s);
 $('createRoom').disabled=true;$('joinRoom').disabled=true;status('準備連線…');
 // A hard endpoint timeout, no automatic reconnect attempts or database polling.
 s.timeout=setTimeout(()=>leave(s,'連線逾時。請重新進入，或改用本機對戰。'),120000);
 try{const api=await import('./online-signal.js?v=019');if(backgroundExpired(s)||token!==attempt)return;const code=api.normalizeCode(raw);if(role==='guest'&&!api.validCode(code))throw Error('請輸入完整 4 碼英數代碼。');const rooms=await api.roomService();if(backgroundExpired(s))return;if(role==='host')lastCreate=Date.now();else lastJoin=Date.now();s.pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]});
 s.pc.onconnectionstatechange=()=>{if(backgroundExpired(s))return;if(s.pc.connectionState==='failed'||s.pc.connectionState==='closed')leave(s,'無法建立直接連線，可能是網路限制。');else if(s.pc.connectionState==='disconnected'){s.disconnectedAt=Date.now();refreshPause(s)}else if(s.pc.connectionState==='connected'){s.disconnectedAt=0;refreshPause(s)}};
 if(role==='host'){
  attach(s,s.pc.createDataChannel('baki-duel-v1',{ordered:true}));await s.pc.setLocalDescription(await s.pc.createOffer());await gather(s.pc);if(backgroundExpired(s))return;
  const offer=s.pc.localDescription.sdp;if(!offer.includes('a=candidate:'))throw Error('目前網路無法建立直接連線，未建立房間。請切換 Wi-Fi 或行動網路再試。');if(offer.length>16000)throw Error('連線資訊過長，請換網路再試。');const handle=await rooms.create(offer);if(backgroundExpired(s)){await handle.close();return;}s.code=handle.code;s.roomHandle=handle;waiting(s,'請將下方房間代碼傳給另一位玩家（2 分鐘有效），切到背景 30 秒將關閉房間。');let accepted=false;
  s.unwatch=handle.watch(async ans=>{if(!usable(s)||accepted)return;if(!ans){leave(s,'房間連線失敗。');return}accepted=true;try{await s.pc.setRemoteDescription({type:'answer',sdp:ans.sdp})}catch{leave(s,'對手連線資訊無效。')}});
 }else{waiting(s,'正在加入房間…');s.pc.ondatachannel=e=>attach(s,e.channel);const handle=await rooms.join(code);if(backgroundExpired(s)){await handle.close();return} s.guestHandle=handle;await s.pc.setRemoteDescription({type:'offer',sdp:handle.offer});await s.pc.setLocalDescription(await s.pc.createAnswer());await gather(s.pc);if(backgroundExpired(s))return;const answer=s.pc.localDescription.sdp;if(!answer.includes('a=candidate:'))throw Error('目前網路無法建立直接連線，請切換網路再試。');if(answer.length>16000)throw Error('連線資訊過長，請換網路再試。');await handle.answer(answer)}
 }catch(e){if(usable(s))leave(s,e?.message||'房間無法建立，請稍後再試。')}
}
function attach(s,dc){if(s.dc&&s.dc!==dc){dc.close();return}s.dc=dc;
 dc.onopen=()=>{if(!usable(s)||!setVisible(s,'local',!document.hidden))return;clearTimeout(s.timeout);stopSignal(s);s.lastSeen=Date.now();s.phase='lobby';lobby(s);safeSend(s,{t:'hello',dog:selected,visible:s.localVisible});s.timer=setInterval(()=>pulse(s),80)};
 dc.onclose=()=>{if(usable(s))leave(s,'對手已離線，請重新建立房間。',false)};dc.onerror=()=>{if(usable(s))leave(s,'對戰連線中斷，請重新建立房間。',false)};
 dc.onmessage=e=>{if(!usable(s)||backgroundExpired(s)||typeof e.data!=='string'||e.data.length>48000)return;try{const m=JSON.parse(e.data);if(m.v!==P||typeof m.t!=='string')return;s.lastSeen=Date.now();receive(s,m)}catch{leave(s,'收到無效對戰資料，已結束連線。',false)}};
}
function lobby(s,result=''){if(!usable(s))return;s.phase='lobby';s.ready=false;s.remoteReady=false;session.remoteHeld?.clear?.();releaseAll();modal('<div class="kicker">ONLINE DUEL</div><h1 id="onlineTitle"></h1><div class="online-pilots"><p id="ownDog"></p><p id="otherDog"></p></div><p id="onlineStatus" class="center">雙方確認準備後開始。切到背景 30 秒將關閉房間。</p><button class="primary full" id="readyRoom">準備就緒</button><button class="full" id="onlineBack">離開房間</button>');text('onlineTitle',result||'連線成功');text('ownDog','你：'+dogName(selected));text('otherDog','對手：'+dogName(s.remoteDog));$('readyRoom').onclick=()=>{if(!usable(s)||s.ready)return;s.ready=true;$('readyRoom').disabled=true;status('已準備，等待對手…');safeSend(s,{t:'ready',dog:selected,round:s.round});maybeStart(s)};$('onlineBack').onclick=menu}
function receive(s,m){switch(m.t){
 case 'hello':if(s.phase==='lobby'&&safeDog(m.dog)){s.remoteDog=m.dog;if(!setVisible(s,'remote',m.visible!==false))return;text('otherDog','對手：'+dogName(m.dog));maybeStart(s)}break;
 case 'ready':if(s.phase==='lobby'&&m.round===s.round&&safeDog(m.dog)){s.remoteReady=true;s.remoteDog=m.dog;text('otherDog','對手：'+dogName(m.dog)+'（已準備）');maybeStart(s)}break;
 case 'start':if(s.role==='guest'&&s.phase==='lobby'&&m.round===s.round+1&&s.ready&&safeDog(m.dog)){s.round=m.round;s.remoteDog=m.dog;begin(s)}break;
 case 'state':if(s.role==='guest'&&s.phase==='play'&&m.round===s.round&&Number.isInteger(m.seq)&&m.seq>s.remoteSeq){const left=restore(m.a),right=restore(m.b);if(!left||!right)throw Error('state');s.remoteSeq=m.seq;a=right;b=left;a.name=dogName(selected);b.name=dogName(s.remoteDog);running=!!m.running;paused=!!m.paused||document.hidden;over=!!m.over;dirty=true;if(m.over){s.resultPending=true;paused=false}}break;
 case 'result':if(s.role==='guest'&&s.phase==='play'&&m.round===s.round&&['win','lose','draw'].includes(m.outcome)){running=false;over=true;paused=false;resetEffects();lobby(s,m.outcome==='draw'?'平手！':m.outcome==='win'?'對戰勝利！':'對戰敗北')}break;
 case 'fx':if(s.role==='guest'&&s.phase==='play'&&m.round===s.round&&Array.isArray(m.events)){for(const e of m.events.slice(0,12)){if(e&&e.idx>=0&&e.idx<=1&&['attack','equip'].includes(e.kind)&&Array.isArray(e.broken||e.gains)&&typeof e.msg==='string'&&e.msg.length<160&&battleQueue.length<30)battleQueue.push({...e,idx:1-e.idx})}}break;
 case 'blast':if(s.role==='guest'&&s.phase==='play'&&m.round===s.round&&[0,1].includes(m.idx)&&Array.isArray(m.cells)&&m.cells.length<=128&&m.cells.every(c=>c&&Number.isInteger(c.x)&&c.x>=0&&c.x<W&&Number.isInteger(c.y)&&c.y>=0&&c.y<H&&TYPES.includes(c.type)))orig.blast(m.idx===0?b:a,1-m.idx,{cells:m.cells,power:m.power});break;
 case 'down':if(s.role==='host'&&m.round===s.round&&s.phase==='play'&&running&&!paused&&ACTIONS.has(m.a)&&typeof m.k==='string'&&m.k.length<=20&&remoteHeld.size<5&&!remoteHeld.has(m.k)){const now=performance.now();if(now-(s.lastInput||0)<18)return;s.lastInput=now;remoteHeld.set(m.k,m.a);orig.act(1,m.a);if(running)pressed.set('peer:'+m.k,{idx:1,action:m.a,at:now,delay:m.a==='down'?60:155,repeat:['left','right','down'].includes(m.a)})}break;
 case 'up':if(s.role==='host'&&m.round===s.round&&typeof m.k==='string'){remoteHeld.delete(m.k);pressed.delete('peer:'+m.k)}break;
 case 'visibility':if(setVisible(s,'remote',m.visible===true)){refreshPause(s);maybeStart(s)}break;
 case 'ping':break;
 case 'bye':leave(s,m.cause==='background'?'對手已離開遊戲畫面 30 秒，房間已關閉。':m.cause==='peer-background'?'已離開遊戲畫面 30 秒，房間已關閉。':'對手已離開房間。',false);break;
 }}
function maybeStart(s){if(s.role!=='host'||s.phase!=='lobby'||!s.ready||!s.remoteReady||!s.localVisible||!s.remoteVisible||backgroundExpired(s))return;s.round++;if(!safeSend(s,{t:'start',round:s.round,dog:selected})){leave(s,'連線不穩定，請重新建立房間。');return}begin(s)}
function begin(s){s.phase='play';s.resultPending=false;s.remoteSeq=0;s.seq=0;s.lastState='';s.ready=false;s.remoteReady=false;releaseAll();orig.start('online',1);a.name=dogName(selected);b.name=dogName(s.remoteDog);text('p2name',b.name);text('enemyBody',b.name+' 機體');text('modeLabel','線上對戰');text('timeLabel','遠端對戰');text('stageLabel','ROUND '+s.round);text('arenaStage','ONLINE DUEL');text('p2role','REMOTE / PLAYER');$('pause').disabled=true;$('help').disabled=true;$('keys2').hidden=true;refreshPause(s);dirty=true;if(s.role==='host')sendState(s,true)}
function snapshot(f){return {board:f.board,active:f.active&&{type:f.active.type,x:f.active.x,y:f.active.y,rot:f.active.rot||0,id:f.active.id},next:f.next,parts:f.parts,power:f.power,weapon:f.weapon,lines:f.lines,carry:f.carry,dead:f.dead}}
const int=(x,min,max)=>Number.isInteger(x)&&x>=min&&x<=max;
function restore(v){if(!v||!TYPES.includes(v.next)||!int(v.power,0,MAX_POWER)||!int(v.weapon,0,10000)||!int(v.lines,0,100000)||!int(v.carry,0,1)||!v.parts||!['J','L','O','T'].every(t=>int(v.parts[t],0,2))||!Array.isArray(v.board)||v.board.length!==H||!v.board.every(r=>Array.isArray(r)&&r.length===W&&r.every(c=>c===null||(TYPES.includes(c.type)&&int(c.id,1,100000)&&int(c.tile,1,SIZE[c.type])&&int(c.rot,0,3)))))return null;const f=Object.assign(Object.create(Fighter.prototype),{board:v.board,parts:v.parts,power:v.power,weapon:v.weapon,lines:v.lines,carry:v.carry,next:v.next,dead:!!v.dead,active:null});if(v.active){const p=v.active;if(!TYPES.includes(p.type)||!int(p.x,-3,W-1)||!int(p.y,-3,H-1)||!int(p.rot,0,3)||!int(p.id,1,100000))return null;let matrix=SHAPES[p.type],tex=numbered(matrix);for(let i=0;i<p.rot;i++){matrix=BakiEngine.rotate(matrix);tex=BakiEngine.rotate(tex)}f.active={...p,matrix,tex};if(f.collides(f.active))return null}return f}
function sendState(s,force=false){const data={a:snapshot(a),b:snapshot(b),running,paused,over};const str=JSON.stringify(data);if(!force&&str===s.lastState)return;if(safeSend(s,{t:'state',round:s.round,seq:++s.seq,...data}))s.lastState=str}
function pulse(s){if(!usable(s)||backgroundExpired(s))return;const now=Date.now();if(s.localVisible&&s.remoteVisible&&(now-s.lastSeen>25000||s.disconnectedAt&&now-s.disconnectedAt>20000)){leave(s,'對戰連線逾時，請重新建立房間。');return}if(now-(s.ping||0)>3000){s.ping=now;safeSend(s,{t:'ping'})}if(s.role==='host'&&s.phase==='play')sendState(s)}
function visibility(){const s=session;if(!usable(s)||!setVisible(s,'local',!document.hidden))return;releaseAll();safeSend(s,{t:'visibility',visible:s.localVisible});refreshPause(s);maybeStart(s)}
function refreshPause(s){if(!usable(s)||s.phase!=='play'||over)return;paused=!(s.localVisible&&s.remoteVisible&&!s.disconnectedAt);if(paused){releaseAll();text('arenaNotice','等待雙方返回遊戲（背景逾 30 秒關閉房間）…')}else text('arenaNotice','線上對戰中');if(s.role==='host')sendState(s,true)}
resolve=function(f,result,idx){const before=battleQueue.length;orig.resolve(f,result,idx);const s=session;if(mode==='online'&&s?.role==='host'&&s.phase==='play'){const events=battleQueue.slice(before);if(events.length)safeSend(s,{t:'fx',round:s.round,events});sendState(s,true)}};
blast=function(f,idx,info){orig.blast(f,idx,info);const s=session;if(mode==='online'&&s?.role==='host'&&s.phase==='play'&&info)safeSend(s,{t:'blast',round:s.round,idx,cells:info.cells,power:info.power})};
finishMatch=function(){if(mode!=='online'||!session)return orig.finishMatch();const s=session;endPending=false;const result=a.dead&&b.dead?'平手！':a.dead?'對戰敗北':'對戰勝利！';if(s.role==='host'){sendState(s,true);if(!safeSend(s,{t:'result',round:s.round,outcome:a.dead&&b.dead?'draw':a.dead?'win':'lose'})){leave(s,'連線中斷，無法同步結果。');return}}lobby(s,result)};
// Closing/navigating away is immediate best-effort cleanup, including BFCache navigation.
addEventListener('pagehide',()=>{const s=session;if(usable(s))leave(s,'已離開遊戲頁面，房間已關閉。')});
// Never open the online room or signal database until the player chooses the online entry.
$('menu').onclick=()=>menu();
if(modalType==='menu')decorateMenu();
})();
