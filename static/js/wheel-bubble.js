// Hand-authored rounded Cyrillic skeletons. The references are NOT used as textures.
// A broad round brush turns these curves into soft, inflated letter masks.
const glyphs={
 'с':['M78 26 C24 -3 2 44 22 81 C35 106 64 105 81 86'],
 'е':['M18 57 C91 62 91 19 54 18 C8 17 10 101 58 100 Q75 100 85 89'],
 'г':['M24 99 L24 27 Q24 18 37 18 L82 18'],
 'о':['M51 18 C6 18 7 101 52 101 C98 101 96 18 51 18 Z'],
 'д':['M17 98 Q34 60 35 25 Q36 17 49 17 L71 17 Q79 17 79 31 L79 99 M12 115 L12 98 L91 98 L91 115'],
 'н':['M20 20 L20 100 M82 20 L82 100 M20 58 L82 58'],
 'я':['M80 99 L80 20 L49 20 C6 20 8 65 48 65 L80 65 M48 65 L18 100'],
 'в':['M22 100 L22 18 L52 18 C99 18 94 58 54 58 L23 58 M54 58 C103 58 99 100 54 100 L22 100'],
 'а':['M76 37 C61 22 17 25 17 64 C17 103 59 111 76 89 M79 18 L79 91 Q79 110 91 110'],
 'м':['M15 100 L15 25 Q15 10 27 26 L51 65 Q54 72 60 60 L83 24 Q95 8 95 27 L95 100'],
 'ы':['M18 20 L18 99 L45 99 C95 99 91 57 45 57 L18 57 M104 20 L104 99'],
 'п':['M20 99 L20 31 Q20 18 34 18 L67 18 Q82 18 82 32 L82 99'],
 'л':['M12 101 Q39 94 42 23 Q42 16 53 18 L70 18 Q79 18 79 30 L90 100'],
 'к':['M22 18 L22 100 M82 18 L28 61 Q47 59 57 71 L86 100'],
 'р':['M21 123 L21 21 M21 42 C38 4 88 12 88 57 C88 104 35 108 21 75'],
 'т':['M12 20 Q48 15 90 20 M51 19 L51 100'],
 'у':['M15 19 Q24 68 51 72 M83 18 L62 85 Q49 121 18 120'],
 'ч':['M19 18 L19 48 Q18 75 78 57 M78 18 L78 101'],
 'ю':['M16 20 L16 100 M16 59 L52 59 M81 18 C40 18 40 101 81 101 C122 101 122 18 81 18 Z'],
 'б':['M82 15 Q64 27 39 27 Q17 28 20 62 L20 80 M21 61 C42 26 90 40 87 76 C85 112 27 113 20 80'],
 'и':['M19 20 L19 91 Q19 109 31 94 L80 23 Q84 16 84 26 L84 100'],
 'х':['M19 20 Q52 50 83 100 M83 20 Q53 58 19 100'],
 'ь':['M22 20 L22 100 L48 100 C102 100 99 57 49 57 L22 57'],
 'з':['M19 30 C51 2 97 24 78 47 Q68 57 47 57 Q87 54 87 78 C87 106 40 112 17 89'],
 'й':['M19 32 L19 93 Q20 106 32 91 L79 34 Q85 28 85 40 L85 100 M33 3 Q52 20 70 3'],
};
function width(ch,opening){
 if(ch===' ')return 55;
 if(ch==='.')return 36;
 if(opening)return ch==='ы'||ch==='ю'?125:ch==='м'?113:104;
 const advance={'ы':137,'ю':139,'м':126,'л':121,'а':117};
 return advance[ch]||114;
}
export function bubbleCanvas(lines,hex){
 lines=lines.map(line=>line.replaceAll('\u2026','...'));
 const c=document.createElement('canvas');c.width=1400;c.height=lines.length>2?900:740;
 const red=hex===0xff415d;
 const advance=ch=>width(ch,red);
 const openingA='M80 99 L80 33 C71 7 14 8 17 61 C18 110 67 114 80 82';
 const ctx=c.getContext('2d');const measure=s=>[...s].reduce((n,ch)=>n+advance(ch.toLowerCase()),0);
 const scale=Math.min(1.35,1200/Math.max(...lines.map(measure)));
 const grad=ctx.createLinearGradient(0,100,0,c.height);
 grad.addColorStop(0,red?'#ff8b67':'#ffd34d');grad.addColorStop(.5,red?'#ff343e':'#ffb820');grad.addColorStop(1,red?'#ef1c35':'#ff7c13');
 ctx.lineCap=ctx.lineJoin='round';ctx.strokeStyle=grad;ctx.fillStyle=grad;ctx.lineWidth=red?32:31;
 ctx.shadowColor=red?'#ff3a22':'#ffb11b';ctx.shadowBlur=red?12:5;
 lines.forEach((text,row)=>{
   const start=(1400-measure(text)*scale)/2;
   const top=lines.length>2?200+row*205:205+row*225;
   ctx.save();ctx.translate(start,top);ctx.scale(scale,scale);
   for(const letter of text){const ch=letter.toLowerCase();if(glyphs[ch])ctx.stroke(new Path2D(red&&ch==='а'?openingA:glyphs[ch][0]));else if(ch==='.') {ctx.beginPath();ctx.arc(13,96,12,0,Math.PI*2);ctx.fill();}ctx.translate(advance(ch),0);}
   ctx.restore();
 });
 // Delicate arcs and four-point stars are included in the SAME mask/tile system.
 ctx.shadowColor='#ffc53d';ctx.shadowBlur=red?8:5;ctx.strokeStyle='#ffcb53';ctx.fillStyle='#ffdc75';ctx.lineWidth=red?5:6;
 const mid=c.height/2, ry=c.height/2-65;
 for(const a of [[Math.PI*1.17,Math.PI*1.83],[Math.PI*.17,Math.PI*.83]]){ctx.beginPath();ctx.ellipse(700,mid,470,ry,0,...a);ctx.stroke();}
 function star(x,y,r){ctx.beginPath();ctx.moveTo(x,y-r);ctx.quadraticCurveTo(x+2,y-2,x+r,y);ctx.quadraticCurveTo(x+2,y+2,x,y+r);ctx.quadraticCurveTo(x-2,y+2,x-r,y);ctx.quadraticCurveTo(x-2,y-2,x,y-r);ctx.fill();}
 [[700,65,21],[700,c.height-65,21],[265,140,12],[1135,140,12],[260,c.height-140,10],[1140,c.height-140,10]].forEach(args=>star(...args));
 return c;
}
