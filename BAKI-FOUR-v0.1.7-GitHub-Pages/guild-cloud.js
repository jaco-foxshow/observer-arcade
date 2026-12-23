// Observer Guild integration, loaded only in the GitHub Pages build.
// Preserve the original game engine and local progress; bind each solo run to the starting identity.
(function(){
'use strict';
const STRIDE=100000000, MAX=999999999999, guestPattern=/^([A-Za-z0-9]{4}|[㐀-䶿一-鿿]{2}|[㐀-䶿一-鿿][A-Za-z0-9]{2}|[A-Za-z0-9][㐀-䶿一-鿿][A-Za-z0-9]|[A-Za-z0-9]{2}[㐀-䶿一-鿿])$/;
const encode=(stage,tenths)=>Number.isSafeInteger(stage)&&stage>=1&&stage<=9999&&Number.isSafeInteger(tenths)&&tenths>=0&&tenths<STRIDE?stage*STRIDE+STRIDE-1-tenths:null;
const decode=score=>Number.isSafeInteger(score)&&score>=STRIDE&&score<=MAX?{stage:Math.floor(score/STRIDE),tenths:STRIDE-1-score%STRIDE}:null;
globalThis.BakiCloudScore={encode,decode};
let apiPromise,identity=null,identityRun='',savedScore=0,stop=null,viewEpoch=0;
const api=()=>apiPromise??=import('./cloud-ranking.js?v=019').catch(err=>{apiPromise=null;throw err});
const identify=()=>api().then(x=>x.getPlayer());
const originalShow=show,originalMenu=menu,originalRanking=showRanking,originalStart=start,originalResult=showResult;
show=function(...args){viewEpoch++;stop?.();stop=null;return originalShow(...args)};
menu=function(){
 originalMenu();
 const field=$('playerName'),host=field?.closest('.pilot-name');
 if(host){host.replaceChildren();host.append('公會身分：');const name=document.createElement('strong');name.textContent='確認中…';host.append(name);identify().then(p=>{if(name.isConnected)name.textContent=p.name},()=>{if(name.isConnected)name.textContent='連線失敗（仍可本機遊玩）'})}
 if($('ranking')){$('ranking').textContent='雲端排行榜';$('ranking').onclick=()=>showRanking(menu)}
 const info=$('modal').querySelector('p.fine.center');if(info)info.textContent='單人破關可儲存雲端紀錄；本機雙人對戰不列入排行榜。線上對戰不列入排行榜。';
};
start=function(m,level=1){
 if(level===1)playerName='旅客';
 originalStart(m,level);
 if(m==='solo'&&level===1){
  const id=runId;identityRun=id;savedScore=0;
  identity=identify().then(player=>({player}),error=>({error}));
  identity.then(v=>{if(runId===id&&v.player)runName=v.player.name});
 }
};
showRanking=function(back){
 show('<h1 style="font-size:30px">雲端排行榜</h1><p class="center">通關數優先，同關數比較累計通關時間。</p><div class="ranking-list" id="cloudRows"></div><p class="fine center" id="cloudStatus">排行榜連線中…</p><button class="full" id="cloudLocal">查看本機紀錄</button><button class="primary full" id="cloudBack">返回</button>','ranking');
 const epoch=viewEpoch;
 $('cloudBack').onclick=back;$('cloudLocal').onclick=()=>originalRanking(()=>showRanking(back));
 const failed=()=>{if(epoch===viewEpoch)$('cloudStatus').textContent='雲端排行榜暫時無法讀取，仍可查看本機紀錄。'};
 api().then(x=>x.watchScores(rows=>{
  if(epoch!==viewEpoch)return;
  const list=$('cloudRows');list.replaceChildren();let index=0;
  for(const r of rows){const decoded=decode(r.score);if(!decoded)continue;const row=document.createElement('div');row.className='rank-row';const n=document.createElement('b');n.textContent=++index===1?'🏆':String(index).padStart(2,'0');const who=document.createElement('strong');who.textContent=r.name;const stat=document.createElement('strong');stat.textContent=rankLabel(decoded);row.append(n,who,stat);list.append(row)}
  $('cloudStatus').textContent=index?'':'尚無通關紀錄。';
 },failed)).then(unsub=>{if(epoch!==viewEpoch)unsub();else stop=unsub}).catch(failed);
};
showResult=function(win,newDog){
 originalResult(win,newDog);
 if(mode!=='solo')return;
 if($('resultRank'))$('resultRank').textContent='雲端排行榜';
 if(!clock.completed||!identity||identityRun!==runId)return;
 const id=runId,score=encode(clock.completed,clock.clearTenths),field=document.createElement('section');
 field.className='cloud-save';field.innerHTML='<p class="fine center" id="cloudPilot">確認公會身分中…</p><label id="guestCodeHost" class="pilot-name" hidden>旅客暱稱（選填）<input maxlength="4" placeholder="兩中文或四英數" autocomplete="off"></label><button id="cloudSave" class="full" disabled>儲存雲端紀錄</button><p id="cloudSaveStatus" class="fine center" role="status"></p>';
 // Phone layout: keep the non-destructive continue button between return and save.
 if(typeof matchMedia==='function'&&matchMedia('(pointer:coarse),(max-width:699px),(max-height:570px) and (orientation:landscape)').matches){
  const back=$('backMenu'),again=$('again');back.classList.add('result-mobile-back');
  again.before(back);again.after(field);field.classList.add('result-mobile-save');
 }else $('again').before(field);
 let saving=false;const btn=$('cloudSave'),status=$('cloudSaveStatus'),input=field.querySelector('input'),guestHost=$('guestCodeHost'),pilot=$('cloudPilot');
 identity.then(({player,error})=>{
  if(runId!==id||!field.isConnected)return;
  if(!player){pilot.textContent='公會身分確認失敗';status.textContent='本機紀錄仍已保存。';return}
  pilot.textContent='公會身分：'+player.name;
  guestHost.hidden=player.kind!=='guest';try{if(!guestHost.hidden)input.value=localStorage.getItem('observer-arcade-guest-code')||''}catch{}
  btn.disabled=score===null||savedScore>=score||saving;if(savedScore>=score)btn.textContent='已確認紀錄';
  btn.onclick=async()=>{
   if(saving||btn.disabled||id!==runId||!field.isConnected||score===null)return;
   const code=player.kind==='guest'?input.value.trim():'';
   input.setCustomValidity(code&&!guestPattern.test(code)?'請輸入兩中文字、四英數或等寬混合。':'');if(!input.reportValidity())return;
   saving=true;btn.disabled=true;btn.textContent='儲存中…';
   try{const result=await(await api()).submitScore(player,score,code);if(id!==runId)return;savedScore=Math.max(savedScore,score);if(player.kind==='guest')try{if(code)localStorage.setItem('observer-arcade-guest-code',code);else localStorage.removeItem('observer-arcade-guest-code')}catch{};if(field.isConnected){btn.textContent='已確認紀錄';status.textContent=result.improved?'雲端最高紀錄已更新！':'已保留原有較佳紀錄。'}}
   catch{if(id===runId&&field.isConnected){btn.disabled=false;btn.textContent='重新儲存';status.textContent='儲存失敗，請確認連線與公會登入。'}}
   finally{if(id===runId)saving=false}
  }
 });
};
if(modalType==='menu')menu();
})();
