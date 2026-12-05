// Hand-authored rounded Cyrillic skeletons. The references are NOT used as textures.
// A broad round brush turns these curves into soft, inflated letter masks.
const glyphs={
 'с':['M78 26 C24 -3 2 44 22 81 C35 106 64 105 81 86'],
 'г':['M24 99 L24 27 Q24 18 37 18 L82 18'],
 'д':['M17 98 Q34 60 35 25 Q36 17 49 17 L71 17 Q79 17 79 31 L79 99 M12 115 L12 98 L91 98 L91 115'],
 'н':['M20 20 L20 100 M82 20 L82 100 M20 58 L82 58'],
 'я':['M80 99 L80 20 L49 20 C6 20 8 65 48 65 L80 65 M48 65 L18 100'],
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
 'и':['M19 20 L19 91 Q19 109 31 94 L80 23 Q84 16 84 26 L84 100'],
 'х':['M19 20 Q52 50 83 100 M83 20 Q53 58 19 100'],
 'ь':['M22 20 L22 100 L48 100 C102 100 99 57 49 57 L22 57'],
 'з':['M19 30 C51 2 97 24 78 47 Q68 57 47 57 Q87 54 87 78 C87 106 40 112 17 89'],
 'й':['M19 32 L19 93 Q20 106 32 91 L79 34 Q85 28 85 40 L85 100 M33 3 Q52 20 70 3'],
};
// Closed contours include explicit counters, sampled as holes before shading.
const outlines={
 'а':'M10 27 C10 6 39 1 57 1 C85 1 104 16 104 44 L104 102 C104 121 77 122 73 108 C63 117 50 119 35 117 C-3 113 0 74 16 59 C32 44 58 45 76 48 L76 40 C75 24 54 21 41 25 C28 29 10 46 10 27 Z M33 81 C33 69 44 65 56 65 C68 65 75 69 75 80 C75 92 64 96 53 96 C41 96 33 91 33 81 Z',
 'б':'M6 69 C6 28 20 1 51 -11 C67 -17 77 -20 86 -27 C99 -36 114 -17 103 -5 C93 6 79 10 64 15 C50 20 40 27 37 40 C48 33 57 31 68 33 C95 35 109 52 109 74 C109 101 89 119 58 119 C25 119 6 100 6 69 Z M37 75 C37 63 44 57 57 57 C70 57 79 64 79 76 C79 88 71 96 58 96 C45 96 37 88 37 75 Z',
 'е':'M7 59 C7 23 29 4 58 4 C86 4 105 24 105 50 C105 62 100 69 86 69 L36 69 C39 84 48 93 64 93 C75 93 82 90 89 86 C104 77 116 96 101 107 C92 114 78 119 60 119 C30 119 7 97 7 59 Z M38 46 L77 46 C75 34 68 28 58 28 C48 28 40 35 38 46 Z',
 'в':'M6 21 C6 10 13 5 24 5 L58 5 C87 5 102 17 102 36 C102 48 96 55 87 59 C102 64 108 74 108 86 C108 106 92 116 63 116 L24 116 C13 116 6 111 6 100 Z M32 26 L58 26 C69 26 75 30 75 37 C75 44 69 48 59 48 L32 48 Z M32 69 L61 69 C73 69 79 74 79 82 C79 90 72 94 61 94 L32 94 Z',
 'о':'M5 60 C5 26 25 4 56 4 C88 4 108 26 108 60 C108 95 88 119 56 119 C25 119 5 95 5 60 Z M35 60 C35 79 43 90 56 90 C70 90 78 79 78 60 C78 42 70 32 56 32 C43 32 35 43 35 60 Z',
};
const advances={'ы':143,'ю':145,'м':131,'л':125,'а':124,'б':125,'е':130,'в':124,'о':122};
function glyphWidth(ch){
 if(ch===' ')return 58;
 if(ch==='.')return 39;
 const lower=ch.toLowerCase();
 const width=advances[lower]||119;
 return ch!==lower?width*1.17:width;
}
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
 return red ? [1,.12+.24*(1-shade),.105+.32*(1-shade)] : [1,.48+.41*(1-shade),.025+.055*(1-shade)];
}

export function bubbleCanvas(lines,hex,compact){
 const width=1400;
 const height=lines.length>2?880:680;
 const stepX=compact?13:9,stepY=compact?16:11;
 const canvas=document.createElement('canvas');
 canvas.width=width;canvas.height=height;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 const red=hex===0xff415d;
 const normalized=lines.map(line=>line.replaceAll('\u2026','...'));
 const scale=Math.min(1.48,1300/Math.max(...normalized.map(measure)));
 ctx.lineCap=ctx.lineJoin='round';
 ctx.strokeStyle=ctx.fillStyle='#fff';
 ctx.lineWidth=36;
 const firstTop=lines.length>2?166:188;
 const linePitch=lines.length>2?174:176;
 normalized.forEach((text,row)=>{
   const top=firstTop+row*linePitch;
   ctx.save();
   ctx.translate((width-measure(text)*scale)/2,top);
   ctx.scale(scale,scale);
   for(const letter of text){
     const ch=letter.toLowerCase();
     if(outlines[ch]||glyphs[ch]){
       ctx.save();
       if(letter!==ch){ctx.translate(0,-36);ctx.scale(1.17,1.32);}
       if(outlines[ch])ctx.fill(new Path2D(outlines[ch]),'evenodd');
       else ctx.stroke(new Path2D(glyphs[ch][0]));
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
 const gold=[1,.72,.04];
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
