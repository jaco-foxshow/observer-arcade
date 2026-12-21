// Same-origin Observer Guild leaderboard. A run binds to its opening identity;
// no network call blocks the local game. Only the settled wage is submitted.
'use strict';
let pizzaRankApi,pizzaRankStop,pizzaRankLoading=false,pizzaRankEpoch=0;
let pizzaRoundId=0,pizzaRoundPlayer=null,pizzaRoundScore=null,pizzaRankSaved=false,pizzaRankSaving=false,pizzaRankReturn='menu';
const pizzaGuestCodePattern=/^([A-Za-z0-9]{4}|[㐀-䶿一-鿿]{2}|[㐀-䶿一-鿿][A-Za-z0-9]{2}|[A-Za-z0-9][㐀-䶿一-鿿][A-Za-z0-9]|[A-Za-z0-9]{2}[㐀-䶿一-鿿])$/;
function pizzaRanking(){if(!pizzaRankApi)pizzaRankApi=import('./cloud-ranking.js?v=0113').catch(e=>{pizzaRankApi=null;throw e});return pizzaRankApi}
function pizzaGuestField(player){
 const input=$('rankGuestCode'),visible=player?.kind==='guest';$('rankGuest').hidden=!visible;input.disabled=!visible;input.value='';input.setCustomValidity('');
 if(visible)try{const code=localStorage.getItem('observer-arcade-guest-code')||'';if(pizzaGuestCodePattern.test(code))input.value=code}catch(e){}
}
function lockPizzaRound(){
 const id=++pizzaRoundId;
 pizzaRoundScore=null;pizzaRankSaved=false;pizzaRankSaving=false;
 $('rankPlayer').textContent='確認角色中…';$('rankSaveStatus').textContent='';$('rankSave').textContent='儲存雲端紀錄';$('rankSave').disabled=true;pizzaGuestField(null);
 pizzaRoundPlayer=pizzaRanking().then(api=>api.getPlayer()).then(player=>({player}),error=>({error}));
 pizzaRoundPlayer.then(result=>{
  if(id!==pizzaRoundId)return;
  $('rankPlayer').textContent=result.player?.name||'無法確認角色';
  pizzaGuestField(result.player);
  if(result.error)$('rankSaveStatus').textContent='雲端角色確認失敗，本機仍可正常遊玩。請重新開始一班後再儲存。';
  if(pizzaRoundScore!==null)$('rankSave').disabled=!result.player;
 });
}
function finishPizzaRound(score){
 pizzaRoundScore=score;
 const id=pizzaRoundId;
 if(pizzaRoundPlayer)pizzaRoundPlayer.then(result=>{if(id===pizzaRoundId)$('rankSave').disabled=!result.player||pizzaRankSaved||pizzaRankSaving});
}
async function savePizzaScore(){
 if(state.mode!=='over'||pizzaRankSaved||pizzaRankSaving||pizzaRoundScore===null||$('rankSave').disabled)return;
 const input=$('rankGuestCode'),code=$('rankGuest').hidden?'':input.value.trim();
 input.setCustomValidity(code&&!pizzaGuestCodePattern.test(code)?'請使用兩個中文字、四個半形英數字或等寬混合，或留空。':'');
 if(!input.reportValidity())return;
 const id=pizzaRoundId,score=pizzaRoundScore,playerPromise=pizzaRoundPlayer;
 pizzaRankSaving=true;$('rankSave').disabled=true;input.disabled=true;$('rankSave').textContent='儲存中…';$('rankSaveStatus').textContent='';
 try{
  const result=await playerPromise;
  if(!result.player)throw result.error||Error('無法確認角色');
  const saved=await (await pizzaRanking()).submitScore(result.player,score,code);
  if(id!==pizzaRoundId)return;
  if(result.player.kind==='guest')try{if(code)localStorage.setItem('observer-arcade-guest-code',code);else localStorage.removeItem('observer-arcade-guest-code')}catch(e){}
  pizzaRankSaved=true;$('rankSave').textContent='已確認紀錄';$('rankSaveStatus').textContent=saved.improved?'雲端最高工資已更新！':'已保留你原本較高的雲端紀錄。';
 }catch(e){
  if(id!==pizzaRoundId)return;
  $('rankSave').disabled=false;input.disabled=$('rankGuest').hidden;$('rankSave').textContent='重新儲存';$('rankSaveStatus').textContent='儲存失敗，請確認公會登入與連線後重試。';
 }finally{if(id===pizzaRoundId)pizzaRankSaving=false}
}
function pizzaRankRows(rows){
 const list=$('rankRows');list.replaceChildren();
 for(const [i,r] of rows.slice(0,10).entries()){
  const item=document.createElement('li'),rank=document.createElement('span'),name=document.createElement('span'),score=document.createElement('strong');
  rank.textContent=i===0?'🏆':String(i+1);name.textContent=r.name;name.title=r.name;score.textContent=money(r.score);item.append(rank,name,score);list.append(item);
 }
 $('rankStatus').textContent=rows.length?'':'目前尚無紀錄，成為第一位上榜外送員吧！';
}
function stopPizzaRank(){
 pizzaRankEpoch++;pizzaRankStop?.();pizzaRankStop=null;pizzaRankLoading=false;
}
async function watchPizzaRank(){
 if(state.mode!=='rank'||pizzaRankLoading||pizzaRankStop)return;
 const epoch=++pizzaRankEpoch;pizzaRankLoading=true;$('rankStatus').textContent='排行榜連線中…';$('rankRows').replaceChildren();
 const failed=()=>{if(epoch!==pizzaRankEpoch)return;stopPizzaRank();$('rankRows').replaceChildren();$('rankStatus').textContent='排行榜暫時無法讀取，請重新整理。'};
 try{
  const api=await pizzaRanking();
  const stop=await api.watchScores(rows=>{if(epoch===pizzaRankEpoch)pizzaRankRows(rows)},failed);
  if(epoch!==pizzaRankEpoch)stop();else pizzaRankStop=stop;
 }catch(e){failed()}finally{if(epoch===pizzaRankEpoch)pizzaRankLoading=false}
}
function openPizzaRank(from){
 pizzaRankReturn=from;mode('rank');$('rankTitle').focus({preventScroll:true});watchPizzaRank();
}
function closePizzaRank(){
 stopPizzaRank();mode(pizzaRankReturn);$(pizzaRankReturn==='over'?'rankResult':'rankMenu').focus({preventScroll:true});
}
function setupPizzaRanking(){
 $('rankMenu').onclick=()=>openPizzaRank('menu');$('rankResult').onclick=()=>openPizzaRank('over');$('rankBack').onclick=closePizzaRank;
 $('rankRefresh').onclick=()=>{stopPizzaRank();watchPizzaRank()};$('rankSave').onclick=savePizzaScore;
 $('rankGuestCode').addEventListener('input',()=> $('rankGuestCode').setCustomValidity(''));
 window.addEventListener('keydown',e=>{if(state.mode==='rank'&&e.code==='Escape'){e.preventDefault();closePizzaRank()}});
 window.addEventListener('focus',watchPizzaRank);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)watchPizzaRank()});
}
