/* The approved sprite sheets are extracted to independent, reusable assets.
   Each piece carries its original sub-cell identity through rotation and line clear. */
(function(global){
'use strict';
const {SHAPES,numbered}=BakiEngine, imgs={};
const names=[...Array.from({length:10},(_,i)=>'head-'+i),...Array.from({length:10},(_,i)=>'body-'+i),'head-four','body-four','armor','weapon',...Object.keys(SHAPES).map(t=>'piece-'+t),...['punch','heavy','slash','shield','equip','gold','battery','repair','broken','debris','overload','shutdown'].map(t=>'fx-'+t)];
const art={loaded:false};
art.ready=Promise.all(names.map(name=>new Promise(resolve=>{const img=new Image();imgs[name]=img;img.onload=resolve;img.onerror=resolve;img.src='art/'+name+'.webp'+(name==='head-0'?'?v=016':'')}))).then(()=>{art.loaded=names.every(n=>imgs[n].naturalWidth>0)});
const image=name=>imgs[name];
function fit(ctx,img,x,y,w,h){if(!img?.naturalWidth)return;const r=Math.min(w/img.width,h/img.height),ww=img.width*r,hh=img.height*r;ctx.drawImage(img,x+(w-ww)/2,y+(h-hh)/2,ww,hh)}
art.head=(ctx,index,x,y,w,h)=>fit(ctx,image('head-'+index),x,y,w,h);
const origins=Object.fromEntries(Object.entries(SHAPES).map(([t,m])=>[t,numbered(m).flatMap((r,y)=>r.map((id,x)=>id?{id,x,y}:null).filter(Boolean))]));
art.tile=(ctx,type,tile,rot,x,y,s)=>{
 const img=image('piece-'+type), p=origins[type]?.find(c=>c.id===tile)||origins[type]?.[0];if(!p||!img?.naturalWidth)return;
 const sizeX=img.width/SHAPES[type][0].length,sizeY=img.height/SHAPES[type].length;
 ctx.save();ctx.imageSmoothingEnabled=false;
 // Different-colored indicator strips provide instant recognition, without painting over the approved metal.
 ctx.fillStyle='#080c18';ctx.fillRect(x,y,s,s);ctx.strokeStyle='#24384c';ctx.lineWidth=.7;ctx.strokeRect(x+.5,y+.5,s-1,s-1);
 ctx.translate(x+s/2,y+s/2);ctx.rotate((rot||0)*Math.PI/2);
 ctx.drawImage(img,p.x*sizeX,p.y*sizeY,sizeX,sizeY,-s/2,-s/2,s,s);ctx.restore();
};
art.fx=(ctx,name,x,y,w,h,alpha=1,flip=false)=>{if(!art.loaded)return;ctx.save();ctx.globalAlpha*=Math.max(0,Math.min(1,alpha));ctx.imageSmoothingEnabled=false;ctx.translate(x,y);if(flip)ctx.scale(-1,1);fit(ctx,image('fx-'+name),-w/2,-h/2,w,h);ctx.restore()};
art.part=(ctx,t,x,y,w,h)=>fit(ctx,image('piece-'+t),x,y,w,h);
function worn(ctx,pts,x,y){
 ctx.save();ctx.beginPath();pts.forEach(([a,b],i)=>i?ctx.lineTo(a,b):ctx.moveTo(a,b));ctx.closePath();ctx.clip();ctx.strokeStyle='#1d1822';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(x-7,y-8);ctx.lineTo(x+2,y-2);ctx.lineTo(x-3,y+4);ctx.lineTo(x+6,y+12);ctx.stroke();ctx.strokeStyle='#ffbe64';ctx.lineWidth=.7;ctx.beginPath();ctx.moveTo(x+2,y-2);ctx.lineTo(x+6,y-5);ctx.stroke();ctx.restore();
}
const masks={
 J:[[0,67],[42,67],[45,95],[42,133],[0,133]],
 L:[[104,67],[144,67],[144,133],[102,133],[99,95]],
 O:[[35,67],[109,67],[109,133],[35,133]],
 T:[[0,132],[144,132],[144,162],[0,162]]
};
function drawSlot(ctx,img,part,pose,box,durability){
 const p=masks[part],side=part==='J'?-1:part==='L'?1:0;
 ctx.save();if(side&&pose.armSide===side){let sx=side===-1?39:105;ctx.translate(sx,86);ctx.rotate(pose.armAngle||0);ctx.translate(-sx,-86)}
 ctx.beginPath();p.forEach(([a,b],i)=>i?ctx.lineTo(a,b):ctx.moveTo(a,b));ctx.closePath();ctx.clip();ctx.imageSmoothingEnabled=false;
 ctx.drawImage(img,...box);
 if(durability===1)worn(ctx,p,part==='J'?29:part==='L'?115:72,part==='T'?143:105);
 ctx.restore();
}
art.fighter=(canvas,f,isDog,index,hero,pose)=>{
 const ctx=canvas.getContext('2d');ctx.clearRect(0,0,canvas.width,canvas.height);ctx.save();ctx.imageSmoothingEnabled=false;
 if(canvas.width>144)ctx.translate((canvas.width-144)/2,8);
 const p=hero?{J:2,L:2,O:2,T:2}:f.parts,base=image('body-'+(isDog?index:'four')),armor=image('armor');
 // Same mounting location for all heads; head remains independent of equipment.
 const box=[13,69,118,86];
 // Naked bodies use their organic sprite; the enemy uses the exposed damaged mechanism.
 // If there is no arm motion, preserving the intact base sprite avoids visible seams.
 const all=Object.values(p).every(v=>v>0),none=Object.values(p).every(v=>!v);
 if(!pose.armSide&&(all||none)){ctx.drawImage(all?armor:base,...box);for(const t of ['J','L','O','T'])if(p[t]===1)worn(ctx,masks[t],t==='J'?29:t==='L'?115:72,t==='T'?143:105)}
 else{
   for(const t of ['T','J','L','O'])drawSlot(ctx,p[t]?armor:base,t,pose,box,p[t]);
 }
 if(!hero&&f.weapon){
  const sd=pose.armSide||(isDog?-1:1),sx=sd===-1?30:114;ctx.save();
  if(pose.swing){ctx.translate(sx,86);ctx.rotate(pose.armAngle||0);ctx.translate(-sx,-86)}
  ctx.translate(sx,109);ctx.rotate(sd*Math.PI/2);fit(ctx,image('weapon'),-40,-10,80,20);ctx.restore();
 }
 art.head(ctx,isDog?index:'four',27,3,90,74);
 if(!hero&&f.dead){ctx.globalCompositeOperation='source-atop';ctx.fillStyle='#09122288';ctx.fillRect(0,0,144,164)}
 ctx.restore();
};
global.BakiArt=art;
})(globalThis);
