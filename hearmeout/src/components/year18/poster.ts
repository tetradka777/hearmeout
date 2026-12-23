import { normalizeYearPosterText, type YearDesign } from '@/lib/yearDesign';
import type { YearChapter } from './types';

type Poster = {
  design: YearDesign; year: number; chapter: string; pill: string; lead: string; emphasis: string;
  caption: string; tone: YearChapter['style'];
  numbers: { label: string; value: string }[];
  ranking: { label: string; values: string[] }[];
  months?: { label: string; value: number }[];
};

const colors = ['#100b26','#1c1956','#2034ac','#176be9','#11c4ce','#6de343','#f1ee42','#f9a52d','#e7372a','#791e31'];

function text(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, maxWidth: number, size: number, color: string, mono = false, weight = 700) {
  let clean = normalizeYearPosterText(value);
  let fontSize = size;
  const font = () => ctx.font = weight + ' ' + fontSize + 'px ' + (mono ? 'monospace' : 'Arial, sans-serif');
  font();
  while (fontSize > 25 && ctx.measureText(clean).width > maxWidth) { fontSize -= 2; font(); }
  if(ctx.measureText(clean).width > maxWidth) {
    const chars=Array.from(clean);
    while(chars.length>1&&ctx.measureText(chars.join('')+'…').width>maxWidth) chars.pop();
    clean=chars.join('')+'…';
  }
  ctx.fillStyle = color;
  ctx.fillText(clean, x, y);
}

function wrap(ctx: CanvasRenderingContext2D,value:string,x:number,y:number,width:number,size:number,color:string,mono:boolean,maxLines=2) {
  const clean=normalizeYearPosterText(value);
  ctx.font='650 '+size+'px '+(mono?'monospace':'Arial, sans-serif');
  const words=clean.split(' '), lines:string[]=[];
  let line='';
  for(const word of words){
    const next=line?line+' '+word:word;
    if(ctx.measureText(next).width>width&&line){lines.push(line);line=word}else line=next;
  }
  if(line)lines.push(line);
  const clipped=lines.length>maxLines;
  lines.slice(0,maxLines).forEach((value,i)=> {
    let v=value;
    if(i===maxLines-1&&clipped)v+='…';
    text(ctx,v,x,y+i*(size+7),width,size,color,mono,650);
  });
}
function ring(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(-0.2);
  // A record's physical rings mapped to discrete thermal bands, not smooth fog.
  for (let i=0;i<colors.length;i++) {
    const r=radius*(1-i*.085);
    ctx.beginPath();
    ctx.ellipse(0,0,r,r*.79,0,0,Math.PI*2);
    ctx.fillStyle=colors[i];
    ctx.fill();
    ctx.lineWidth=2;ctx.strokeStyle='#090c1638';ctx.stroke();
  }
  ctx.beginPath();ctx.ellipse(0,0,radius*.14,radius*.11,0,0,Math.PI*2);ctx.fillStyle='#0b1018';ctx.fill();
  ctx.strokeStyle='#f6ead26b';ctx.lineWidth=2;
  for(let i=0;i<6;i++) {ctx.beginPath();ctx.ellipse(0,0,radius*(.31+i*.107),radius*(.31+i*.107)*.79,0,0,Math.PI*2);ctx.stroke();}
  // Fine print texture confined to the disc.
  ctx.globalAlpha=.16;ctx.fillStyle='#0a0819';
  for(let r=1;r<radius;r+=8)for(let k=0;k<Math.floor(r*.26);k++){const a=k*2.399963+r*.23;ctx.fillRect(Math.cos(a)*r,Math.sin(a)*r*.79,2,2)}
  ctx.restore();
}

function retroWindow(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle='#1f4055'; ctx.fillRect(0,0,1080,1350);
  ctx.strokeStyle='#35627a';ctx.lineWidth=1;
  for(let x=0;x<1080;x+=36){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,1350);ctx.stroke()}
  for(let y=0;y<1350;y+=36){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(1080,y);ctx.stroke()}
  ctx.fillStyle='#e7e5d8';ctx.fillRect(35,44,1010,1262);
  ctx.fillStyle='#fffef5';ctx.fillRect(35,44,1010,7);ctx.fillRect(35,44,7,1262);
  ctx.fillStyle='#182a43';ctx.fillRect(1038,44,7,1262);ctx.fillRect(35,1299,1010,7);
  ctx.fillStyle='#213c6e';ctx.fillRect(51,60,978,80);
  for (const [i,glyph] of ['–','□','×'].entries()) {
    ctx.fillStyle='#e7e5d8';ctx.fillRect(850+i*52,78,40,44);
    text(ctx,glyph,859+i*52,109,24,28,'#17243c',true);
  }
  ctx.fillStyle='#d5d9cd';ctx.fillRect(51,147,978,62);
  ctx.strokeStyle='#8c968e';ctx.strokeRect(51,147,978,62);
}

export function drawYearPoster(canvas: HTMLCanvasElement, p: Poster): void {
  canvas.width=1080;canvas.height=1350;
  const ctx=canvas.getContext('2d'); if(!ctx)return;
  const retro=p.design==='retro', mono=retro, ink=retro?'#182a43':'#f4f0e2', muted=retro?'#354e66':'#bfc4cd', accent=retro?'#254b78':'#cced58';
  const hd=retro?'#fffef3':'#f4f0e2', x=retro?82:64, width=retro?916:952;
  if(retro)retroWindow(ctx);
  else {
    ctx.fillStyle='#0a0c15';ctx.fillRect(0,0,1080,1350);
    ctx.strokeStyle='#a5afc43d';ctx.lineWidth=2;ctx.strokeRect(30,30,1020,1290);
    ctx.fillStyle='#141b29';ctx.fillRect(31,31,1018,114);
    for(let i=0;i<colors.length;i++){ctx.fillStyle=colors[i];ctx.fillRect(64+i*24,126,24,8)}
  }
  text(ctx,retro?'HEARMEOUT / YEAR.EXE':'HEARMEOUT',x,retro?112:91,retro?720:width-140,29,hd,mono);
  text(ctx,retro?'FILE   •   VIEW   •   REPORT':String(p.year),retro?x:895,retro?187:91,retro?width:120,25,retro?ink:hd,mono);
  text(ctx,p.lead,x,retro?288:224,width,65,ink,mono,800);

  let cursor=retro?398:340;
  const single=p.chapter==='first'||p.chapter.startsWith('track-');
  const metric=p.chapter==='minutes'||p.chapter==='discoveries';
  if(single||metric) {
    // A standalone poster: the graphic occupies the field instead of a
    // small decoration beside repeated text. No external artwork is exported.
    if(!retro) {
      ring(ctx,540,650,325);
      ctx.strokeStyle='#7ed6d34d';ctx.lineWidth=2;ctx.strokeRect(117,333,846,590);
      ctx.fillStyle='#0a0c15';ctx.fillRect(136,346,275,51);
      text(ctx,'SIGNAL / '+String(p.year),150,383,250,22,muted,true,600);
    } else {
      ctx.fillStyle='#8caaa8';ctx.fillRect(154,339,772,545);
      ctx.fillStyle='#c2cec7';ctx.fillRect(168,351,744,518);
      ctx.fillStyle='#28424b';ctx.fillRect(208,385,664,448);
      ctx.strokeStyle='#667a79';ctx.lineWidth=5;ctx.strokeRect(208,385,664,448);
      for(let i=0;i<6;i++) {
        const radius=175-i*23;ctx.beginPath();ctx.ellipse(540,588,radius,radius*.81,0,0,Math.PI*2);
        ctx.strokeStyle=i===4?'#f1c96a':'#719f92';ctx.lineWidth=i===4?30:4;ctx.stroke();
      }
      ctx.fillStyle='#f0dfa6';ctx.fillRect(276,754,528,45);
      for(let i=0;i<28;i++) {
        ctx.fillStyle=i%4===0?'#253f51':'#7eaa94';ctx.fillRect(292+i*18,765,11,21);
      }
    }
    if(metric) {
      ctx.fillStyle=retro?'#243f48':'#0a0c15';ctx.fillRect(162,548,756,179);
      text(ctx,p.emphasis,197,675,686,p.emphasis.length>11?92:123,retro?'#deedaf':'#f6f1e4',mono,800);
      if(p.caption)text(ctx,p.caption,x,1057,width,42,ink,mono,650);
    } else {
      text(ctx,p.emphasis,x,1020,width,p.emphasis.length>24?55:76,ink,mono,800);
      if(p.numbers[0]?.value)text(ctx,p.numbers[0].value,x,1077,width,38,accent,mono,700);
      if(p.caption)text(ctx,p.caption,x,1137,width,31,muted,mono,650);
    }
  } else if(p.months?.length) {
    text(ctx,p.emphasis,x,cursor,width,105,accent,mono,800);cursor+=65;
    if(p.caption){text(ctx,p.caption,x,cursor,width,34,muted,mono);cursor+=55;}
    const base=1050,bTop=Math.max(445,cursor+50),h=base-bTop,gap=9,bar=(width-11*gap)/12,max=Math.max(1,...p.months.map(m=>m.value));
    ctx.strokeStyle=retro?'#aab0a6':'#8c94ad4d';ctx.lineWidth=2;
    for(let i=0;i<5;i++){const y=base-i*h/4;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+width,y);ctx.stroke()}
    p.months.forEach((m,i)=>{
      const height=h*Math.max(0,m.value)/max;
      ctx.fillStyle=retro?(m.value===max?'#db9952':'#377c84'):colors[Math.max(2,Math.min(8,Math.round(m.value/max*8)))];
      if(height>0)ctx.fillRect(x+i*(bar+gap),base-height,bar,height);
      text(ctx,m.label,x+i*(bar+gap),base+45,bar,26,ink,mono,600);
    });
  } else if(p.ranking.length) {
    cursor=retro?395:340;
    text(ctx,String(p.year),x,cursor,width,94,accent,mono,800);
    cursor+=85;
    p.ranking.forEach((column,i)=>{
      const xx=x+i*(width/2),ww=width/2-29;
      text(ctx,column.label.toUpperCase(),xx,cursor,ww,27,accent,mono);
      column.values.slice(0,5).forEach((value,k)=>{
        const yy=cursor+58+k*102;
        wrap(ctx,String(k+1).padStart(2,'0')+'  '+value,xx,yy,ww,29,ink,mono,3);
      });
    });
    cursor+=565;
    // The rankings already identify top artist/song; don't repeat them below.
    const facts=[p.numbers[0],p.numbers[3]].filter(Boolean);
    facts.forEach((row,i)=>{
      const xx=x+i*(width/2);
      text(ctx,row.label.toUpperCase(),xx,cursor,width/2-34,27,muted,mono);
      wrap(ctx,row.value,xx,cursor+54,width/2-34,43,ink,mono);
    });
  } else {
    if(p.emphasis){text(ctx,p.emphasis,x,cursor,width,76,accent,mono,800);cursor+=65}
    if(p.caption){text(ctx,p.caption,x,cursor,width,34,muted,mono);cursor+=55}
    cursor=Math.max(cursor+50,retro?470:390);
    p.numbers.slice(0,5).forEach((row,i)=>{
      const yy=cursor+i*132;
      ctx.strokeStyle=retro?'#8a958c':'#8992a34d';ctx.beginPath();ctx.moveTo(x,yy-43);ctx.lineTo(x+width,yy-43);ctx.stroke();
      const rank=String(i+1).padStart(2,'0');
      text(ctx,rank,x,yy,83,40,accent,mono);
      text(ctx,row.label,x+103,yy,width-103,43,ink,mono,800);
      text(ctx,row.value,x+103,yy+44,width-103,28,muted,mono,600);
    });
  }
  const h=retro?1200:1220;
  ctx.strokeStyle=retro?'#9ca8a0':'#b0b7c24d';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x,h);ctx.lineTo(x+width,h);ctx.stroke();
  text(ctx,'hearmeoutt.art',x,h+51,width-150,30,ink,mono);
  text(ctx,retro?'READY.':'YEAR IN MUSIC',x+width-225,h+51,225,25,accent,mono);
}
