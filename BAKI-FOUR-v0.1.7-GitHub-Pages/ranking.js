(function(global){
'use strict';
const LIMIT=10;
const formatTime=tenths=>{const t=Math.max(0,Math.floor(tenths)||0);return Math.floor(t/600)+':'+String(Math.floor(t/10)%60).padStart(2,'0')+'.'+t%10};
const compare=(a,b)=>b.stage-a.stage||a.tenths-b.tenths||a.timestamp-b.timestamp||a.runId.localeCompare(b.runId);
const cleanName=value=>Array.from(String(value||'').replace(/[\u0000-\u001f\u007f]/g,'').trim()).slice(0,12).join('')||'旅客';
function normalize(records){
 if(!Array.isArray(records))return [];
 const unique=new Map();
 for(const r of records){
  if(!r||typeof r.runId!=='string'||!r.runId||!Number.isSafeInteger(r.stage)||r.stage<1||!Number.isSafeInteger(r.tenths)||r.tenths<0)continue;
  const item={runId:r.runId,name:cleanName(r.name),dog:Number.isInteger(r.dog)&&r.dog>=0&&r.dog<10?r.dog:0,stage:r.stage,tenths:r.tenths,timestamp:Number.isFinite(r.timestamp)?r.timestamp:0};
  const old=unique.get(item.runId);if(!old||compare(item,old)<0)unique.set(item.runId,item);
 }
 return Array.from(unique.values()).sort(compare).slice(0,LIMIT);
}
function upsert(records,record){return normalize([...(Array.isArray(records)?records:[]),record])}
class RunClock{
 constructor(now=()=>performance.now()){this.now=now;this.reset()}
 reset(){this.elapsed=0;this.since=null;this.completed=0;this.clearTenths=null}
 resume(){if(this.since===null)this.since=this.now()}
 pause(){if(this.since!==null){this.elapsed+=Math.max(0,this.now()-this.since);this.since=null}}
 get tenths(){return Math.floor((this.elapsed+(this.since===null?0:Math.max(0,this.now()-this.since)))/100)}
 complete(stage){this.pause();if(stage>this.completed){this.completed=stage;this.clearTenths=this.tenths}}
}
global.BakiRanking={LIMIT,formatTime,compare,normalize,upsert,cleanName,RunClock};
})(typeof window!=='undefined'?window:globalThis);
