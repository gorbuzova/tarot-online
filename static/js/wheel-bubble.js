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
 'а':['M19 27 Q46 5 70 19 Q88 31 85 61 L85 101 M83 57 C57 43 16 48 16 79 C16 111 62 115 83 90'],
 'м':['M15 100 L15 25 Q15 10 27 26 L51 65 Q54 72 60 60 L83 24 Q95 8 95 27 L95 100'],
 'ы':['M18 20 L18 99 L45 99 C95 99 91 57 45 57 L18 57 M104 20 L104 99'],
 'п':['M20 99 L20 31 Q20 18 34 18 L67 18 Q82 18 82 32 L82 99'],
 'л':['M12 101 Q39 94 42 23 Q42 16 53 18 L70 18 Q79 18 79 30 L90 100'],
 'к':['M22 18 L22 100 M82 18 L28 61 Q47 59 57 71 L86 100'],
 'р':['M21 123 L21 21 M21 42 C38 4 88 12 88 57 C88 104 35 108 21 75'],
 'т':['M12 20 Q48 15 90 20 M51 19 L51 100'],
 'у':['M15 21 C18 53 24 72 56 70 Q72 66 81 53 M87 21 Q75 120 19 119'],
 'ч':['M19 18 L19 48 Q18 75 78 57 M78 18 L78 101'],
 'ю':['M16 20 L16 100 M16 59 L52 59 M81 18 C40 18 40 101 81 101 C122 101 122 18 81 18 Z'],
 'б':['M82 15 Q64 27 39 27 Q17 28 20 62 L20 80 M21 61 C42 26 90 40 87 76 C85 112 27 113 20 80'],
 'и':['M19 20 L19 91 Q19 109 31 94 L80 23 Q84 16 84 26 L84 100'],
 'х':['M19 20 Q52 50 83 100 M83 20 Q53 58 19 100'],
 'ь':['M22 20 L22 100 L48 100 C102 100 99 57 49 57 L22 57'],
 'з':['M19 30 C51 2 97 24 78 47 Q68 57 47 57 Q87 54 87 78 C87 106 40 112 17 89'],
 'й':['M19 32 L19 93 Q20 106 32 91 L79 34 Q85 28 85 40 L85 100 M33 3 Q52 20 70 3'],
};
const advances={'ы':137,'ю':139,'м':126,'л':121,'а':117};
const glyphWidth=ch=>ch===' '?56:ch==='.'?36:advances[ch.toLowerCase()]||114;
const measure=text=>[...text].reduce((width,ch)=>width+glyphWidth(ch),0);

// Split future phrases at a word boundary by balancing the two line lengths.
export function titleLines(phrase){
 const words=phrase.trim().split(/\s+/);
 if(words.length<2)return words;
 let best=Infinity, split=1;
 for(let i=1;i<words.length;i++){
   const cost=Math.max(measure(words.slice(0,i).join(' ')),measure(words.slice(i).join(' ')));
   if(cost<best){best=cost;split=i;}
 }
 return [words.slice(0,split).join(' '),words.slice(split).join(' ')];
}

function titleColor(red,fraction){
 const shade=Math.max(0,Math.min(1,fraction));
 return red ? [1,.19+.25*(1-shade),.11+.28*(1-shade)] : [1,.57+.36*(1-shade),.055+.06*(1-shade)];
}

export function bubbleCanvas(lines,hex,compact){
 const width=1400;
 const height=lines.length>2?880:680;
 const stepX=compact?13:10,stepY=compact?16:12;
 const canvas=document.createElement('canvas');
 canvas.width=width;canvas.height=height;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 const red=hex===0xff415d;
 const normalized=lines.map(line=>line.replaceAll('\u2026','...'));
 const scale=Math.min(1.43,1280/Math.max(...normalized.map(measure)));
 ctx.lineCap=ctx.lineJoin='round';
 ctx.strokeStyle=ctx.fillStyle='#fff';
 ctx.lineWidth=38;
 const firstTop=lines.length>2?166:188;
 const linePitch=lines.length>2?174:176;
 normalized.forEach((text,row)=>{
   const top=firstTop+row*linePitch;
   ctx.save();
   ctx.translate((width-measure(text)*scale)/2,top);
   ctx.scale(scale,scale);
   for(const letter of text){
     const ch=letter.toLowerCase();
     if(glyphs[ch]){
       ctx.save();
       if(letter!==ch){ctx.translate(0,-24);ctx.scale(1,1.22);}
       if(ch==='а')ctx.lineWidth=29;
       ctx.stroke(new Path2D(glyphs[ch][0]));
       ctx.restore();
     }else if(ch==='.'){
       ctx.beginPath();ctx.arc(15,96,15,0,Math.PI*2);ctx.fill();
     }else if(ch!==' '){
       ctx.font='900 115px Arial, sans-serif';
       ctx.fillText(letter,6,109,102);
     }
     ctx.translate(glyphWidth(ch),0);
   }
   ctx.restore();
 });
 const mask=ctx.getImageData(0,0,width,height).data;
 const occupied=(x,y)=>x>=0&&x<width&&y>=0&&y<height&&mask[(y*width+x)*4+3]>135;
 const cells=[];
 for(let y=stepY;y<height;y+=stepY){
   for(let x=stepX;x<width;x+=stepX){
     if(!occupied(x,y))continue;
     const rim=!occupied(x-stepX,y)||!occupied(x+stepX,y)||!occupied(x,y-stepY)||!occupied(x,y+stepY);
     const seed=(x*17+y*23+x*y)%97;
     const line=Math.max(0,Math.round((y-firstTop-scale*56)/linePitch));
     const gradient=(y-firstTop-line*linePitch)/(scale*115);
     const glyph=rim&&seed%4===0 ? 9+seed%2 : seed%9;
     cells.push({x,y,glyph,rgb:titleColor(red,gradient)});
   }
 }

 // Dotted arcs and four-point stars use the same individual glyphs as the titles.
 const gold=[1,.72,.19];
 const ornament=(x,y,glyph=10)=>cells.push({x,y,glyph,rgb:gold});
 const arcWidth=lines.length>2?445:453;
 const inset=lines.length>2?84:105;
 for(const direction of [-1,1]){
   const count=compact?39:55;
   for(let i=0;i<count;i++){
     const x=(i/(count-1)*2-1)*arcWidth;
     if(Math.abs(x)<44)continue;
     const curve=1-Math.sqrt(1-(x/(arcWidth*1.10))**2);
     ornament(700+x,height/2+direction*(height/2-inset-112*curve),i%5===0?9:10);
   }
   const y=direction<0?inset:height-inset;
   for(let i=-4;i<=4;i++)ornament(700+i*stepX,y,i===0?1:Math.abs(i)===1?0:10);
   for(let i=-2;i<=2;i++)if(i!==0)ornament(700,y+i*stepY,Math.abs(i)===1?0:10);
   for(const side of [-1,1]){
     const x=700+side*(direction<0?570:540);
     const smallY=y-direction*44;
     ornament(x,smallY,9);
     ornament(x-stepX,smallY);
     ornament(x+stepX,smallY);
     ornament(x,smallY-stepY);
     ornament(x,smallY+stepY);
   }
 }
 ornament(38,height*.44);
 ornament(width-38,height*.60);
 return {width,height,cells,stepX,stepY};
}
