// One offer and one answer, non-trickle ICE. No game state is written here.
import {onlineSession} from './cloud-ranking.js?v=018';
const ROOT='guildBakiRoomsV01';
const ALPHABET='23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export function roomCode(){const bytes=crypto.getRandomValues(new Uint8Array(12));return Array.from(bytes,b=>ALPHABET[b&31]).join('')}
export const normalizeCode=s=>String(s||'').toUpperCase().replace(/[\s-]/g,'');
export const validCode=s=>/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{12}$/.test(s);
export async function roomService(){const c=await onlineSession();const {dbApi:d,db,uid}=c;
 const room=code=>{if(!validCode(code))throw Error('房間代碼格式不正確');return d.ref(db,ROOT+'/rooms/'+code)};
 return {uid,async create(code,sdp){const ref=room(code);const previous=(await d.get(d.ref(db,ROOT+'/leases/'+uid))).val();const changes={['rooms/'+code]:{host:uid,created:d.serverTimestamp(),offer:sdp},['leases/'+uid]:{code,at:d.serverTimestamp()}};if(validCode(previous?.code)&&previous.code!==code)changes['rooms/'+previous.code]=null;await d.update(d.ref(db,ROOT),changes);const disconnect=d.onDisconnect(ref);try{await disconnect.remove()}catch(e){await d.remove(ref).catch(()=>{});throw e}return {watch:fn=>d.onValue(d.child(ref,'answer'),s=>{if(s.exists())fn(s.val())},()=>fn(null)),async close(){await d.remove(ref).catch(()=>{});await disconnect.cancel().catch(()=>{})}}},
 async getOffer(code){const s=(await d.get(d.child(room(code),'offer'))).val();if(typeof s!=='string')throw Error('房間不存在、已逾時或已開始');return s},
 async answer(code,sdp){const ref=d.child(room(code),'answer');await d.set(ref,{guest:uid,sdp});},
 };
}
