// Arcade-only Firebase ranking. Guild members use their existing authenticated session;
 // visitors get a separate anonymous Auth app, never the guild's default Auth session.
const CONFIG={apiKey:"AIzaSyB0FWVa-Hfkf0u6NZ6e-XHUql1ydUJEzD4",authDomain:"observer-guild.firebaseapp.com",databaseURL:"https://observer-guild-default-rtdb.asia-southeast1.firebasedatabase.app",projectId:"observer-guild",storageBucket:"observer-guild.firebasestorage.app",messagingSenderId:"608012953769",appId:"1:608012953769:web:85c24ae48bfd7b7157a1b8"};
const PATH='guildArcadeV01/bakifour/scores';
const GUEST='旅客',MAX_SCORE=999999999999;
const fixedNames={'jaco@observer-guild.example':'Jaco','sammy@observer-guild.example':'山姆雷米','4x@observer-guild.example':'4X'};
let boot,visitorBoot;
function connect(){
 if(!boot)boot=(async()=>{
  const base='https://www.gstatic.com/firebasejs/11.10.0/firebase-';
  const [appApi,authApi,dbApi]=await Promise.all([import(base+'app.js'),import(base+'auth.js'),import(base+'database.js')]);
  const app=appApi.getApps().find(x=>x.name==='[DEFAULT]')||appApi.initializeApp(CONFIG);
  // Match the guild's local persistence; do not migrate its session to IndexedDB.
  const auth=authApi.initializeAuth(app,{persistence:authApi.browserLocalPersistence});await auth.authStateReady();
  return {appApi,authApi,dbApi,auth,db:dbApi.getDatabase(app)};
 })().catch(e=>{boot=null;throw e});
 return boot;
}
function rowsFrom(snapshot){
 return Object.entries(snapshot.val()||{}).map(([key,value])=>({...value,key})).filter(x=>typeof x.name==='string'&&Number.isSafeInteger(x.score)&&x.score>=0&&Number.isFinite(x.at)).sort((a,b)=>b.score-a.score||a.at-b.at||(a.key<b.key?-1:a.key>b.key?1:0));
}
export async function watchScores(onRows,onError){
 const c=await connect();
 const q=c.dbApi.query(c.dbApi.ref(c.db,PATH),c.dbApi.orderByChild('score'),c.dbApi.limitToLast(10));
 return c.dbApi.onValue(q,snapshot=>onRows(rowsFrom(snapshot)),onError);
}
async function identify(c){
 const u=c.auth.currentUser;
 if(!u||u.isAnonymous)return {kind:'guest',name:GUEST};
 const fixed=fixedNames[String(u.email||'').toLowerCase()];
 const profileName=fixed||(await c.dbApi.get(c.dbApi.ref(c.db,'guildV09/profiles/'+u.uid))).val()?.name;
 if(typeof profileName!=='string'||!profileName.trim())return {kind:'guest',name:GUEST};
 const alias=(await c.dbApi.get(c.dbApi.ref(c.db,'guildV11/aliases/'+u.uid))).val();
 const name=typeof alias==='string'&&alias.trim()?alias:profileName;
 return {kind:'member',uid:u.uid,name};
}
export async function getPlayer(){return identify(await connect())}
async function visitor(c){
 if(!visitorBoot)visitorBoot=(async()=>{
  const name='arcade-visitor';
  const app=c.appApi.getApps().find(x=>x.name===name)||c.appApi.initializeApp(CONFIG,name);
  const auth=c.authApi.getAuth(app);await auth.authStateReady();
  let u=auth.currentUser;
  if(u&&!u.isAnonymous)throw Error('旅客驗證狀態異常，請重新整理');
  if(!u)u=(await c.authApi.signInAnonymously(auth)).user;
  return {uid:u.uid,db:c.dbApi.getDatabase(app)};
 })().catch(e=>{visitorBoot=null;throw e});
 return visitorBoot;
}
export function guestName(code=''){
 if(code==='')return GUEST;
 if(typeof code!=='string'||!(/^([A-Za-z0-9]{4}|[㐀-䶿一-鿿]{2}|[㐀-䶿一-鿿][A-Za-z0-9]{2}|[A-Za-z0-9][㐀-䶿一-鿿][A-Za-z0-9]|[A-Za-z0-9]{2}[㐀-䶿一-鿿])$/).test(code))throw Error('旅客暱稱需為兩個中文字、四個半形英數字或等寬混合');
 return GUEST+'('+code+')';
}
export async function submitScore(player,score,code=''){
 if(!player||!Number.isSafeInteger(score)||score<100000000||score>MAX_SCORE)throw Error('紀錄無效');
 const c=await connect();
 let uid,db,name;
 if(player.kind==='member'){
  const actual=await identify(c);
  if(actual.kind!=='member'||actual.uid!==player.uid)throw Error('登入角色已變更，請重新挑戰');
  ({uid,name}=actual);db=c.db;
 }else if(player.kind==='guest'){
  name=guestName(code);const a=await visitor(c);uid=a.uid;db=a.db;
 }else throw Error('無法確認遊玩角色');
 const ref=c.dbApi.ref(db,PATH+'/'+uid);
 const result=await c.dbApi.runTransaction(ref,old=>old&&Number(old.score)>=score?undefined:{name,score,at:c.dbApi.serverTimestamp()},{applyLocally:false});
 return {improved:result.committed};
}


// Reuse the same authenticated member connection; never create anonymous accounts for rooms.
export async function onlineSession(){const c=await connect(),u=c.auth.currentUser;if(!u||u.isAnonymous)throw Error('線上對戰測試僅開放公會會員，請先登入。');return {...c,uid:u.uid}}
