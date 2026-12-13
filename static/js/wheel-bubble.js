// Use a rounded Cyrillic font for the silhouette, then draw the same ASCII tiles as before.
const titleFont='1000 210px "Tarot Nunito", "Arial Black", sans-serif';
let fontLoading;
export function loadTitleFont(){
 if(!fontLoading){
   const url=new URL('../fonts/nunito.ttf',import.meta.url);
   const compressed=new URL('../fonts/nunito.woff2',import.meta.url);
   const face=new FontFace('Tarot Nunito',`url("${compressed.href}") format("woff2"), url("${url.href}") format("truetype")`,{weight:'200 1000'});
   fontLoading=face.load().then(loaded=>document.fonts.add(loaded)).catch(()=>{});
 }
 return fontLoading;
}

function measuredWidth(ctx,text){
 const bounds=ctx.measureText(text);
 return bounds.actualBoundingBoxLeft+bounds.actualBoundingBoxRight;
}

// Balance lines by their described glyph width and leave punctuation attached to its word.
export function titleLines(phrase, narrow=false){
 const words=phrase.trim().split(/\s+/);
 if(words.length<2)return words;
 const ctx=document.createElement('canvas').getContext('2d');
 ctx.font=titleFont;
 const width=text=>measuredWidth(ctx,text);
 const at=(start,end)=>words.slice(start,end).join(' ');
 const boundWord=/^(в|во|к|ко|с|со|у|о|об|за|по|на|от|до|из|и|а|но|не|что|чем)$/i;
 const canSplit=i=>!/^[—–,:;.!?]/.test(words[i])&&!boundWord.test(words[i-1]);
 let best=[at(0,1),at(1)], maximum=Infinity;
 for(let i=1;i<words.length;i++){
   if(narrow&&!canSplit(i))continue;
   const candidate=[at(0,i),at(i)];
   const widest=Math.max(...candidate.map(width));
   if(widest<maximum){best=candidate;maximum=widest;}
 }
 if(!narrow||maximum<=1400||words.length<4||!Number.isFinite(maximum))return best;
 let three=best, cost=maximum*.88;
 for(let i=1;i<words.length-1;i++){
   if(!canSplit(i))continue;
   for(let j=i+1;j<words.length;j++){
     if(!canSplit(j))continue;
     const candidate=[at(0,i),at(i,j),at(j)];
     const widest=Math.max(...candidate.map(width));
     if(widest<cost){three=candidate;cost=widest;}
   }
 }
 return three;
}

function titleColor(color,fraction){
 const shade=Math.max(0,Math.min(1,fraction));
  if(color===0xff415d)return [1,.12+.24*(1-shade),.105+.32*(1-shade)];
  if(color===0xffdf8d)return [1,.48+.41*(1-shade),.025+.055*(1-shade)];
  return [16,8,0].map((shift,i)=>((color>>shift)&255)/255*(1-shade*(.31-i*.15)));
}

export function bubbleCanvas(lines,hex,compact){
 const width=1400;
 const height=lines.length>2?880:680;
 const stepX=compact?13:8,stepY=compact?16:10;
 const canvas=document.createElement('canvas');
 canvas.width=width;canvas.height=height;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 const normalized=lines.map(line=>line.replaceAll('\u2026','...'));
 ctx.font=titleFont;
 ctx.textBaseline='alphabetic';
 ctx.fillStyle='#fff';
 const longest=Math.max(...normalized.map(line=>measuredWidth(ctx,line)));
 const scaleX=Math.min(1.24,1290/Math.max(1,longest));
 const firstTop=lines.length>2?166:188;
 const linePitch=lines.length>2?174:176;
 const baseline=firstTop+116;
 normalized.forEach((text,row)=>{
   const bounds=ctx.measureText(text);
   const origin=width/2+(bounds.actualBoundingBoxLeft-bounds.actualBoundingBoxRight)*scaleX/2;
   ctx.save();
   ctx.translate(origin,baseline+row*linePitch);
   ctx.scale(scaleX,1);
   ctx.fillText(text,0,0);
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
     const line=Math.max(0,Math.round((y-firstTop-58)/linePitch));
     const gradient=(y-firstTop-line*linePitch)/116;
     const glyph=rim&&seed%4===0 ? 9+seed%2 : seed%9;
     cells.push({x,y,glyph,rgb:titleColor(hex,gradient)});
   }
 }

 // Dotted arcs and four-point stars use the same individual glyphs as the titles.
 const ornamentColor=hex===0xff415d||hex===0xffdf8d?[1,.72,.04]:titleColor(hex,.15);
 const ornament=(x,y,glyph=10)=>cells.push({x,y,glyph,rgb:ornamentColor});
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
