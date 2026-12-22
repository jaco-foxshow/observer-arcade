// Test actual online-signal.js against the local RTDB emulator via a REST SDK adapter.
// onDisconnect and realtime subscriptions are simulated here; no production access.
const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),path=require('path');
const base='http://127.0.0.1:19090',NS='baki-signal-v019',ROOT='guildBakiRoomsV02',alphabet='23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const jwt=uid=>{const b=o=>Buffer.from(JSON.stringify(o)).toString('base64url');return b({alg:'none',typ:'JWT'})+'.'+b({sub:uid,user_id:uid,iat:Math.floor(Date.now()/1000)-1,exp:Math.floor(Date.now()/1000)+3600,aud:NS,iss:'https://securetoken.google.com/'+NS,firebase:{sign_in_provider:'anonymous'}})+'.'};
let ops=[];
async function req(method,p,body,uid){let headers={'Content-Type':'application/json'};if(!uid)headers.Authorization='Bearer owner';else ops.push([uid,method,p]);const r=await fetch(base+'/'+p+'.json?ns='+NS+(uid?'&auth='+jwt(uid):''),{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})});if(!r.ok){let e=Error(await r.text());e.code=r.status===401||r.status===403?'PERMISSION_DENIED':'OTHER';throw e}return r.json()}
const snap=v=>({val:()=>v,exists:()=>v!==null});
function client(uid,codes=[]){const d={ref:(_db,p)=>p,child:(p,c)=>p+'/'+c,get:async p=>snap(await req('GET',p,undefined,uid)),update:(p,v)=>req('PATCH',p,v,uid),set:(p,v)=>req('PUT',p,v,uid),remove:p=>req('DELETE',p,undefined,uid),serverTimestamp:()=>({'.sv':'timestamp'}),onDisconnect:()=>({remove:async()=>{},cancel:async()=>{}}),onValue:(p,fn,err)=>{let stop=false,last='';const run=async()=>{try{const v=await req('GET',p,undefined,uid),j=JSON.stringify(v);if(!stop&&last!==j){last=j;fn(snap(v))}}catch(e){if(!stop)err(e)}};let t=setInterval(run,100);run();return()=>{stop=true;clearInterval(t)}}};const code=fs.readFileSync(path.join(__dirname,'../BAKI-FOUR-v0.1.7-GitHub-Pages/online-signal.js'),'utf8').replace(/^import .*;$/m,'').replace(/export (const|function|async function)/g,'$1')+'\nthis.api={roomCode,validCode,normalizeCode,roomService};';
 const ctx=vm.createContext({onlineSession:async()=>({db:null,dbApi:d,uid}),crypto:{getRandomValues(a){let s=codes.shift()||'ABCD';for(let i=0;i<a.length;i++)a[i]=alphabet.indexOf(s[i]);return a}},Uint8Array});vm.runInContext(code,ctx);return ctx.api}
(async()=>{await req('PUT','.settings/rules',JSON.parse(fs.readFileSync(process.env.BAKI_RULES_PATH,'utf8')));
 const a=client('anonymous-host',['K7QM','Y6ET']),b=client('anonymous-guest'),c=client('third-host',['K7QM']);
 assert(a.validCode('K7QM'));assert(!a.validCode('O0I1'));assert(!a.validCode('K7Q'));assert.equal(a.normalizeCode('k7qm'),'K7QM');
 const occupied=await (await c.roomService()).create('occupied');assert.equal(occupied.code,'K7QM');
 const host=await (await a.roomService()).create('host offer');assert.equal(host.code,'Y6ET');assert.equal((await req('GET',ROOT+'/rooms/K7QM')).offer,'occupied');
 const answerPromise=new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('answer timeout')),3000);let stop=host.watch(value=>{if(value){clearTimeout(t);stop();resolve(value)}})});
 const guest=await (await b.roomService()).join(b.normalizeCode('y6et'));assert.equal(guest.offer,'host offer');await guest.answer('guest answer');let reply=await answerPromise;assert.equal(reply.guest,'anonymous-guest');assert.equal(reply.sdp,'guest answer');await guest.close();await host.close();assert.equal(await req('GET',ROOT+'/rooms/Y6ET'),null);
 // A stale short-code lease must not delete someone else's re-used room.
 await req('PUT',ROOT+'/leases/anonymous-host',{code:'Y6ET',at:Date.now()-61000});
 const reused=await(await client('reuser',['Y6ET']).roomService()).create('new owner');
 const second=await(await client('anonymous-host',['M2QW']).roomService()).create('second room');
 assert.equal(second.code,'M2QW');assert.equal((await req('GET',ROOT+'/rooms/Y6ET')).host,'reuser');
 await second.close();await reused.close();await occupied.close();
 assert.equal(await req('GET',ROOT+'/rooms'),null);
 console.log('PASS actual four-character signal module: collision retry, anonymous claim and answer, cleanup, stale-lease reuse; emulator-only operations',ops.length);
})().catch(e=>{console.error(e);process.exitCode=1});
