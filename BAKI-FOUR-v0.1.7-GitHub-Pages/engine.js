(function(global){
const W=8,H=16,MAX_POWER=10, BATTERY_POWER=2, TYPES=['J','L','O','I','Z','T'];
// Compressed mechanical parts have different masses and silhouettes.
const SHAPES={J:[[1,0],[1,0],[1,1]],L:[[0,1],[0,1],[1,1]],O:[[1,1],[1,1],[1,1]],I:[[1,1,1]],Z:[[1,0],[1,1]],T:[[1,0,1],[1,1,1]]};
const SIZE=Object.fromEntries(TYPES.map(t=>[t,SHAPES[t].flat().filter(Boolean).length]));
const BAG=['J','J','L','L','O','O','T','T','I','Z'];
const NAMES={J:'左臂',L:'右臂',O:'機身',I:'棍棒',Z:'電池',T:'雙腿'};
const COLORS={J:'#51a8ca',L:'#f69250',O:'#d8bd69',I:'#b0b8c7',Z:'#a9d94c',T:'#b594d3'};
const grid=()=>Array.from({length:H},()=>Array(W).fill(null));
const rotate=m=>m[0].map((_,x)=>m.map(r=>r[x]).reverse());
const clone=m=>m.map(r=>r.slice());
const numbered=m=>{let i=0;return m.map(r=>r.map(v=>v?++i:0))};
const shuffle=a=>{for(let i=a.length-1;i>0;i--){let j=(Math.random()*(i+1))|0;[a[i],a[j]]=[a[j],a[i]]}return a};
class Fighter{
 constructor(name){this.name=name;this.board=grid();this.parts={J:0,L:0,O:0,T:0};this.weapon=0;this.power=MAX_POWER;this.lines=0;this.carry=0;this.score=0;this.bag=[];this.remaining={};this.seq=0;this.next=this.draw();this.dead=false;this.active=null;this.spawn()}
 draw(){if(!this.bag.length)this.bag=shuffle(BAG.slice());return this.bag.pop()}
 get atk(){return 2+(this.parts.J>0?1:0)+(this.parts.L>0?1:0)+(this.weapon?1+Math.floor(this.weapon/3):0)}
 get def(){return (this.parts.O>0?2:0)+(this.parts.T>0?2:0)}
 spawn(){if(this.dead)return null;const type=this.next;this.next=this.draw();let matrix=clone(SHAPES[type]);this.active={type,matrix,tex:numbered(matrix),rot:0,x:Math.floor((W-matrix[0].length)/2),y:0,id:++this.seq};if(this.collides(this.active)){let blast=this.overload();if(this.dead)this.active=null;return blast}return null}
 overload(){const cells=[];this.board.forEach((r,y)=>r.forEach((v,x)=>{if(v)cells.push({x,y,type:v.type})}));this.board=grid();this.remaining={};this.power=Math.max(0,this.power-1);if(!this.power){this.dead=true;this.active=null}return {cells,power:this.power}}
 collides(p){return p.matrix.some((r,y)=>r.some((v,x)=>{let xx=x+p.x,yy=y+p.y;return v&&(xx<0||xx>=W||yy>=H||(yy>=0&&this.board[yy][xx]))}))}
 move(dx,dy){if(!this.active||this.dead)return false;let p={...this.active,x:this.active.x+dx,y:this.active.y+dy};if(this.collides(p))return false;this.active=p;return true}
 turn(){if(!this.active||this.dead)return false;let matrix=rotate(this.active.matrix);for(const [dx,dy] of [[0,0],[-1,0],[1,0],[-2,0],[2,0],[0,-1],[-1,-1],[1,-1],[0,-2]]){let p={...this.active,matrix,tex:rotate(this.active.tex||numbered(this.active.matrix)),rot:((this.active.rot||0)+1)%4,x:this.active.x+dx,y:this.active.y+dy};if(!this.collides(p)){this.active=p;return true}}return false}
 ghost(){if(!this.active)return null;let p={...this.active};while(!this.collides({...p,y:p.y+1}))p.y++;return p}
 drop(){if(!this.active)return null;this.active=this.ghost();return this.lock()}
 grant(type){if(type==='Z'){this.power=Math.min(MAX_POWER,this.power+BATTERY_POWER)}else if(type==='I'){this.weapon++}else this.parts[type]=2;return type}
 clear(){let powerBefore=this.power;let full=this.board.map((r,i)=>r.every(Boolean)?i:-1).filter(i=>i>=0);let gains=[];if(full.length){for(let y of full){for(let cell of this.board[y]){if(!cell)continue;let n=(this.remaining[cell.id]??SIZE[cell.type])-1;this.remaining[cell.id]=n;if(n===0){gains.push(this.grant(cell.type));delete this.remaining[cell.id]}}}this.board=this.board.filter((_,i)=>!full.includes(i));while(this.board.length<H)this.board.unshift(Array(W).fill(null));this.lines+=full.length;this.score+=full.length*100+gains.length*25}
 const total=this.carry+full.length, attacks=Math.floor(total/2);this.carry=total%2;return {lines:full.length,gains,attacks,rows:full,recovered:this.power-powerBefore}}
 lock(){if(!this.active||this.dead)return null;let p=this.active;
 if(p.matrix.some((r,y)=>p.y+y<0&&r.some(Boolean))){this.active=null;return {lines:0,gains:[],attacks:0,rows:[],overflow:this.overload()}}
 this.remaining[p.id]=p.matrix.flat().filter(Boolean).length;
 for(let y=0;y<p.matrix.length;y++)for(let x=0;x<p.matrix[y].length;x++)if(p.matrix[y][x])this.board[y+p.y][x+p.x]={type:p.type,id:p.id,tile:p.tex?.[y]?.[x]||1,rot:p.rot||0};
 this.score+=10;let result=this.clear();this.active=null;
 if(this.board[0].some(Boolean))result.overflow=this.overload();return result}
 hit(attack){let def=this.def,dmg=Math.max(0,attack-def),broken=[];this.power=Math.max(0,this.power-dmg);for(let part of Object.keys(this.parts))if(this.parts[part]>0&&--this.parts[part]===0)broken.push(part);if(this.power<=0)this.dead=true;return {dmg,broken,def}}
}
function chooseAI(fighter){const p=fighter.active;if(!p)return null;let best=null,m=clone(p.matrix);for(let rot=0;rot<4;rot++){for(let x=0;x<=W-m[0].length;x++){let test={...p,matrix:m,x,y:0};if(fighter.collides(test))continue;while(!fighter.collides({...test,y:test.y+1}))test.y++;let b=fighter.board.map(r=>r.slice());for(let y=0;y<m.length;y++)for(let x2=0;x2<m[y].length;x2++)if(m[y][x2])b[test.y+y][x+x2]=1;let lines=b.filter(r=>r.every(Boolean)).length;b=b.filter(r=>!r.every(Boolean));while(b.length<H)b.unshift(Array(W).fill(null));let heights=[],holes=0;for(let col=0;col<W;col++){let first=b.findIndex(r=>r[col]);heights.push(first<0?0:H-first);if(first>=0)for(let y=first;y<H;y++)if(!b[y][col])holes++}let bump=heights.slice(1).reduce((s,v,i)=>s+Math.abs(v-heights[i]),0);let score=lines*15-holes*9-heights.reduce((a,b)=>a+b,0)*.55-bump*.75-Math.max(...heights)*.6+Math.random()*.4;if(!best||score>best.score)best={x,rot,matrix:clone(m),score}}m=rotate(m)}return best}
global.BakiEngine={W,H,MAX_POWER,BATTERY_POWER,TYPES,SHAPES,SIZE,NAMES,COLORS,Fighter,chooseAI,rotate,numbered};
})(typeof window!=='undefined'?window:globalThis);
