'use strict';
const battleCanvas=$('battleCanvas'), battleCtx=battleCanvas.getContext('2d');
const skins=[document.createElement('canvas'),document.createElement('canvas')];
skins.forEach(c=>{c.width=184;c.height=184});
const ease=t=>1-Math.pow(1-Math.max(0,Math.min(1,t)),3);
let idleClock=0;
function resetEffects(){battleQueue=[];battleAnim=null;blasts=[null,null];endPending=false;strikeSeq=0;for(let i=1;i<=2;i++){$('fx'+i).classList.remove('show','overload');const c=$('blast'+i);c.getContext('2d').clearRect(0,0,c.width,c.height)}}
function sparks(x,y,t,damage,broken){const ctx=battleCtx;
 if(t<0||t>1)return;const fade=1-t,rad=18+t*76;ctx.save();ctx.globalAlpha=fade;
 if(globalThis.BakiArt?.loaded){BakiArt.fx(ctx,damage?(damage>=3?'heavy':'punch'):'shield',x,y,84+72*t,84+72*t,Math.min(1,fade*2));if(broken?.length)BakiArt.fx(ctx,'debris',x,y+20+t*42,94+65*t,100,fade);ctx.restore();return}
 if(damage){ctx.strokeStyle='#ffdb91';ctx.lineWidth=4;ctx.beginPath();ctx.arc(x,y,rad*.75,0,Math.PI*2);ctx.stroke();ctx.fillStyle='#fff2c9';poly(ctx,[[x-27*fade,y-3],[x-9,y-9],[x-4,y-30*fade],[x+7,y-10],[x+29*fade,y-5],[x+10,y+5],[x+5,y+28*fade],[x-6,y+10]],'#fff4b2',null)}
 else{ctx.strokeStyle='#9ceada';ctx.lineWidth=4;ctx.beginPath();ctx.ellipse(x,y,15+t*18,36+t*13,0,0,Math.PI*2);ctx.stroke();ctx.strokeStyle='#f2f6d9';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(x,y,13+t*14,32+t*10,0,0,Math.PI*2);ctx.stroke()}
 for(let i=0;i<13;i++){let th=i*2.399,dx=Math.cos(th),dy=Math.sin(th),d=rad*(.4+(i%4)*.16);ctx.strokeStyle=i%3===0?'#fff4c8':damage?'#f8ac49':'#80dacc';ctx.lineWidth=2+(i%3);ctx.beginPath();ctx.moveTo(x+dx*d,y+dy*d);ctx.lineTo(x+dx*(d+12*fade),y+dy*(d+12*fade));ctx.stroke()}
 if(broken?.length){for(let i=0;i<broken.length*3;i++){let th=i*2.399,dx=Math.cos(th),dy=Math.sin(th);let xx=x+dx*(25+t*95),yy=y+dy*(25+t*65)+t*t*50;ctx.save();ctx.translate(xx,yy);ctx.rotate(i+t*5);ctx.fillStyle=COLORS[broken[i%broken.length]];ctx.fillRect(-5,-4,10,8);ctx.fillStyle='#f0d6a4';ctx.fillRect(-4,-3,6,2);ctx.restore()}}
 ctx.restore()}
// Space station observation window; static backdrop cached once.
let backdrop;
function arenaBackground(ctx){
 if(!backdrop){
 backdrop=document.createElement('canvas');backdrop.width=440;backdrop.height=235;
 const g=backdrop.getContext('2d');
 let sky=g.createLinearGradient(0,0,440,180);sky.addColorStop(0,'#080d25');sky.addColorStop(.52,'#172a53');sky.addColorStop(1,'#090d26');g.fillStyle=sky;g.fillRect(0,0,440,235);
 // Deterministic star field, orbital planet and segmented station aperture.
 for(let i=0;i<100;i++){const x=(i*137.31+17)%440,y=(i*i*8.71+19)%166;g.globalAlpha=.25+(i%5)*.15;g.fillStyle=i%4===0?'#a9caff':'#e5f7ff';g.fillRect(Math.round(x),Math.round(y),i%9===0?2:1,i%9===0?2:1)}
 g.globalAlpha=1;g.save();g.beginPath();g.rect(0,0,440,174);g.clip();
 let planet=g.createRadialGradient(304,27,5,344,50,80);planet.addColorStop(0,'#9bd3ef');planet.addColorStop(.45,'#5376b8');planet.addColorStop(.88,'#26345f');planet.addColorStop(1,'#101936');
 g.fillStyle=planet;g.beginPath();g.arc(344,50,73,0,Math.PI*2);g.fill();g.strokeStyle='#80ccf166';g.lineWidth=2;g.stroke();
 g.save();g.translate(344,50);g.rotate(-.36);g.strokeStyle='#93c9ef7a';g.lineWidth=6;g.beginPath();g.ellipse(0,0,103,16,0,.1,Math.PI+0.05);g.stroke();g.restore();g.restore();
 // Holographic metal bay framing and illuminated deck.
 g.fillStyle='#14243d';g.fillRect(0,0,440,13);g.fillRect(0,169,440,66);g.strokeStyle='#3f7299';g.lineWidth=2;g.beginPath();g.moveTo(0,170);g.lineTo(440,170);g.stroke();
 g.strokeStyle='#233e68';g.lineWidth=1;for(let x=-240;x<700;x+=43){g.beginPath();g.moveTo(220+(x-220)*.37,170);g.lineTo(x,235);g.stroke()}
 for(const y of [181,196,219,234]){g.beginPath();g.moveTo(0,y);g.lineTo(440,y);g.stroke()}
 for(let x=0;x<440;x+=55){g.fillStyle='#3ac7ee';g.fillRect(x+4,173,33,2);g.fillStyle='#5680af';g.fillRect(x+39,173,9,2)}
 for(let x of [0,215,430]){g.fillStyle='#14233c';g.fillRect(x,0,10,170);g.fillStyle='#23466b';g.fillRect(x+2,12,2,153)}
 g.fillStyle='#6cecff';g.fillRect(8,6,48,2);g.fillStyle='#c679ff';g.fillRect(384,6,48,2);
 }
 ctx.drawImage(backdrop,0,0);
}
function drawArena(dt){idleClock+=dt;const ctx=battleCtx;arenaBackground(ctx);
 let e=battleAnim,t=e?e.time/e.duration:0;let poses=[{},{}], xs=[333,107], ys=[28,28], rotations=[0,0], brightness=[1,1];
 if(e&&e.kind==='attack'){let i=e.idx,j=1-i,dir=i===0?-1:1;
 let wind=t<.22?ease(t/.22):0,reach=t<.22?0:t<.47?ease((t-.22)/.25):t<.65?1:1-ease((t-.65)/.35);
 let hitT=(t-.43)/.57, recoil=t<.43?0:(1-ease(hitT))*1.0;
 xs[i]+=dir*(reach*(e.weapon?67:79)-wind*10);ys[i]-=reach*8;rotations[i]=dir*(wind*-.1+reach*.14);
 poses[i]={armSide:dir,armAngle:-dir*(reach*(e.weapon?1.95:1.45)-wind*.55),swing:e.weapon};
 xs[j]+=dir*recoil*(e.damage?27:10)+Math.sin(hitT*52)*recoil*4;rotations[j]=dir*recoil*.20;brightness[j]=e.damage&&t>.43&&t<.58?1.7:1;
 if(!e.damage&&t>.25&&t<.75)poses[j]={armSide:-dir,armAngle:dir*.83};
 }
 if(e&&e.kind==='equip'){let i=e.idx;brightness[i]=1+Math.sin(t*Math.PI)*.65;ys[i]-=Math.sin(t*Math.PI)*4}
 if(!e&&running&&!paused){ys[0]+=Math.round(Math.sin(idleClock/210)*1.4);ys[1]+=Math.round(Math.sin(idleClock/220+1)*1.4)}
 // Platform footprints and fighters in the original toy proportions.
 for(let i of [1,0]){ellipse(ctx,xs[i],193,61,10,'#0a171b',null);ellipse(ctx,xs[i],191,47,5,i===0?'#49def3':'#d06b85',null)}
 for(let i of [1,0]){let f=i===0?a:b;robot(skins[i],f,i===0||mode==='online',i===0?selected:mode==='online'?(globalThis.BakiOnline?.remoteDog||0):0,false,poses[i]);ctx.save();ctx.translate(xs[i],ys[i]+80);ctx.rotate(rotations[i]);ctx.scale(1.15,1.15);ctx.filter=brightness[i]>1?'brightness('+brightness[i]+')':'none';ctx.drawImage(skins[i],-92,-91);ctx.restore()}
 if(e&&e.kind==='attack'){let dir=e.idx===0?-1:1,i=e.idx,j=1-i,x=(xs[i]+xs[j])/2,y=ys[j]+91;if(t>.23&&t<.53&&e.weapon&&globalThis.BakiArt?.loaded){BakiArt.fx(ctx,'slash',xs[i]+dir*45,ys[i]+85,140,128,Math.sin((t-.23)/.30*Math.PI),dir<0)}else if(t>.33&&t<.48&&e.weapon){ctx.save();ctx.strokeStyle='#e9e9c6';ctx.lineWidth=6;ctx.globalAlpha=.68;ctx.beginPath();ctx.arc(xs[i]+dir*36,ys[i]+83,49,dir===1?-1.1:2.2,dir===1?1.0:4.4);ctx.stroke();ctx.restore()}if(t>=.43)sparks(x,y,(t-.43)/.57,e.damage,e.broken);
 if(t>.43){let h=(t-.43)/.57;ctx.save();ctx.globalAlpha=Math.min(1,(1-h)*4);ctx.textAlign='center';ctx.font='bold 24px monospace';ctx.lineWidth=5;ctx.strokeStyle='#18272a';ctx.fillStyle=e.damage?'#ffb96e':'#b3f2dc';let words=e.damage?'−'+e.damage:'防禦';ctx.strokeText(words,xs[j],54-h*22);ctx.fillText(words,xs[j],54-h*22);if(e.broken.length){ctx.font='bold 11px monospace';ctx.fillStyle='#f9c57e';ctx.fillText(e.broken.map(t=>NAMES[t]).join('・')+' 損壞',xs[j],67-h*18)}ctx.restore()}}
 if(e&&e.kind==='equip'){let x=xs[e.idx],dir=e.idx===0?1:-1;for(let k=0;k<e.gains.length;k++){let type=e.gains[k],p=Math.min(1,Math.max(0,t*1.4-k*.07)),xx=x+dir*(100*(1-ease(p))),yy=118+Math.sin(p*Math.PI)*-40;ctx.save();ctx.globalAlpha=1-Math.max(0,t-.83)*5;if(globalThis.BakiArt?.loaded){BakiArt.part(ctx,type,xx-22,yy-22,44,44);BakiArt.fx(ctx,type==='Z'?'battery':'equip',x,ys[e.idx]+90,110,110,Math.sin(t*Math.PI))}else{ctx.fillStyle=COLORS[type];ctx.fillRect(xx-8,yy-8,16,16);ctx.strokeStyle='#fff1ba';ctx.lineWidth=2;ctx.strokeRect(xx-8,yy-8,16,16)}ctx.restore()}ctx.save();ctx.textAlign='center';ctx.font='bold 14px monospace';ctx.fillStyle='#d3f293';ctx.fillText([...e.gains.filter(t=>t!=='Z').map(t=>NAMES[t]+' ✓'),...(e.gains.includes('Z')?[e.recovered?'電力 +'+e.recovered:'電力已滿']:[])].join('・'),x,30);ctx.restore()}
 ctx.fillStyle='#75959a';ctx.font='bold 10px monospace';ctx.textAlign='center';ctx.fillText(mode==='online'?b.name:'四號',107,214);ctx.fillStyle='#c0d7ce';ctx.fillText(dogs[selected].split('・')[0],333,214);
 if(!e){ctx.fillStyle='#8ceaff';ctx.font='bold 13px monospace';ctx.fillText('VS',220,106)}
}
function updateEffects(dt){
 if(paused)return;
 if(!battleAnim&&battleQueue.length){battleAnim=battleQueue.shift();battleAnim.time=0;battleAnim.duration=battleAnim.kind==='attack'?660:420;battleAnim.impact=false;log(battleAnim.msg);if(battleAnim.kind==='attack')sound(250,.09,'triangle',.045);else sound(700,.12,'triangle',.025)}
 if(battleAnim){let e=battleAnim;e.time+=dt;if(e.kind==='attack'&&e.time>=e.duration*.43&&!e.impact){e.impact=true;if(e.damage){sound(65,.19,'sawtooth',.08);sound(e.weapon?240:130,.1,'square',.055);sound(880,.05,'triangle',.035)}else{sound(415,.12,'square',.06);sound(830,.06,'triangle',.04)}if(e.broken.length)sound(94,.13,'square',.06)}
 if(e.time>=e.duration)battleAnim=null}
 for(let idx=0;idx<2;idx++){let c=$('blast'+(idx+1)),ctx=c.getContext('2d'),bl=blasts[idx];if(!bl)continue;bl.time+=dt;let t=bl.time/900;ctx.clearRect(0,0,c.width,c.height);if(t>=1){blasts[idx]=null;dirty=true;continue}
 ctx.fillStyle='rgba(255,153,61,'+(Math.max(0,1-t*4)*.65)+')';ctx.fillRect(0,0,c.width,c.height);for(const p of bl.particles){let sec=t*.95,x=(p.x+.5)*30+p.vx*sec,y=(p.y+.5)*30+p.vy*sec+320*sec*sec;ctx.save();ctx.translate(x,y);ctx.rotate(p.spin*sec);ctx.globalAlpha=1-t;ctx.fillStyle=COLORS[p.type];ctx.fillRect(-p.size/2,-p.size/2,p.size,p.size);ctx.fillStyle='#ffe3a4';ctx.fillRect(-p.size/2,-p.size/2,p.size,3);ctx.restore()}ctx.save();ctx.globalAlpha=Math.max(0,1-t*1.3);ctx.strokeStyle='#ffe4ac';ctx.lineWidth=4;ctx.beginPath();ctx.ellipse(120,240,8+t*190,9+t*280,0,0,Math.PI*2);ctx.stroke();ctx.restore();if(globalThis.BakiArt?.loaded)BakiArt.fx(ctx,'overload',120,240,210+80*t,210+80*t,Math.max(0,1-t))}
 drawArena(dt)
}
drawArena(0);
