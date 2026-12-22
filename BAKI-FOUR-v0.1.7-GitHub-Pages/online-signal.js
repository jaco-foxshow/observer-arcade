// One private four-character room; no room list and no game data in Firebase.
import {onlineSession} from './cloud-ranking.js?v=019';
const ROOT='guildBakiRoomsV02';
const ALPHABET='23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export function roomCode(){const bytes=crypto.getRandomValues(new Uint8Array(4));return Array.from(bytes,b=>ALPHABET[b&31]).join('')}
export const normalizeCode=s=>String(s||'').toUpperCase().replace(/[\s-]/g,'');
export const validCode=s=>/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/.test(s);
const denied=e=>/permission[_ -]?denied/i.test(String(e?.code||'')+' '+String(e?.message||''));
export async function roomService(){
 const {dbApi:d,db,uid}=await onlineSession(),root=d.ref(db,ROOT);
 const room=code=>{if(!validCode(code))throw Error('房間代碼格式不正確');return d.child(root,'rooms/'+code)};
 return {uid,
  async create(sdp){
   const previous=(await d.get(d.child(root,'leases/'+uid))).val();
   // A four-character code may have been reused by another host. Only delete a
   // previous room when the server confirms that it still belongs to this UID.
   let old=null;
   if(validCode(previous?.code)){try{if((await d.get(d.child(room(previous.code),'host'))).val()===uid)old=previous.code}catch(e){if(!denied(e))throw e}}
   let code,ref;
   // One bounded retry on an occupied code. No listing, scanning, or polling.
   for(let i=0;i<2;i++){
    do{code=roomCode()}while(code===previous?.code);ref=room(code);
    const changes={['rooms/'+code]:{host:uid,created:d.serverTimestamp(),offer:sdp},['leases/'+uid]:{code,at:d.serverTimestamp()}};
    if(old)changes['rooms/'+old]=null;
    try{await d.update(root,changes);break}catch(e){if(!denied(e))throw e;if(i===1)throw Error('目前無法開房：可能是代碼碰撞、開房間隔未滿或服務暫停。請稍後再試。')}
   }
   const disconnect=d.onDisconnect(ref);
   try{await disconnect.remove()}catch(e){await d.remove(ref).catch(()=>{});throw e}
   let closed=false;
   return {code,watch:fn=>d.onValue(d.child(ref,'answer'),s=>{if(s.exists())fn(s.val())},()=>fn(null)),async close(){if(closed)return;closed=true;await d.remove(ref).catch(()=>{});await disconnect.cancel().catch(()=>{})}}
  },
  async join(code){
   const ref=room(code),claim=d.child(ref,'claim');
   // The rate-limited lease is recorded even before testing whether a room exists.
   // Only its holder may claim and read that exact room's offer.
   try{await d.set(d.child(root,'joinLeases/'+uid),{code,at:d.serverTimestamp()});await d.set(claim,uid)}catch(e){if(denied(e))throw Error('房間無法加入（不存在、已滿、逾時或嘗試太頻繁）。請等 15 秒再試。');throw e}
   const disconnect=d.onDisconnect(claim);let answered=false,closed=false;
   const close=async()=>{if(closed)return;closed=true;if(!answered)await d.remove(claim).catch(()=>{});await disconnect.cancel().catch(()=>{})};
   try{
    await disconnect.remove();const offer=(await d.get(d.child(ref,'offer'))).val();
    if(typeof offer!=='string')throw Error('房間不存在、已逾時或已開始。');
    return {offer,async answer(sdp){if(closed)throw Error('房間已關閉。');answered=true;try{await d.set(d.child(ref,'answer'),{guest:uid,sdp})}catch(e){answered=false;await close();throw e}},close};
   }catch(e){await close();throw e}
  }
 };
}
