import * as T from '../vendor/three/three.module.min.js';
import {textTiles} from './wheel-ascii.js';
import {titleLines} from './wheel-bubble.js';

export const FINAL_TITLE_DISTANCE=10;
export const FINAL_TITLE_Y=.60;

// Fit the actual glyphs including their ornaments, with a screen-space margin.
function widthScale(bounds,worldWidth,width){
  const inset=Math.min(24,Math.max(14,width*.045));
  return worldWidth*Math.max(1,width-2*inset)/width/(bounds.halfWidth*2);
}

export function makeFinalTitle(camera,phrase,assemblyEnd,compact,occlude=false,color=0xffdf8d){
  const stage=document.getElementById('stage');
  const lines=titleLines(phrase);
  const mobileLines=titleLines(phrase,true);
  let title,portrait,sources,frameWidth=0,frameHeight=0,projection=0;
  let scale=1;
  function select(narrow){
    if(title&&narrow===portrait)return;
    if(title){
      camera.remove(title.mesh);
      title.dispose();
    }
    portrait=narrow;
    title=textTiles(narrow?mobileLines:lines,color,assemblyEnd,compact);
    title.mesh.position.set(0,FINAL_TITLE_Y,-FINAL_TITLE_DISTANCE);
    title.mesh.material.uniforms.occlude.value=occlude;
    camera.add(title.mesh);
    if(sources)title.setSources(sources);
    frameWidth=0;
  }
  select(stage.clientWidth<stage.clientHeight*.8);
  return {
    setSources(sample){sources=sample;title.setSources(sample);},
    dispose(){title.dispose();},
    render(t,start){
      title.mesh.visible=t>=start;
      if(!title.mesh.visible)return;
      select(camera.aspect<.8);
      const width=Math.max(1,stage.clientWidth),height=Math.max(1,stage.clientHeight);
      const projectionY=camera.projectionMatrix.elements[5];
      if(width!==frameWidth||height!==frameHeight||projectionY!==projection){
        frameWidth=width;
        frameHeight=height;
        projection=projectionY;
        const worldHeight=2*FINAL_TITLE_DISTANCE/projectionY;
        const unitsPerPixel=worldHeight/height;
        const maxCaptionTop=Math.max(height*.54,height-(portrait?250:230));
        const {top,bottom}=title.bounds;
        const upperInset=18,captionGap=16;
        scale=Math.min(1.18, worldHeight*camera.aspect/12.2,
          widthScale(title.bounds,worldHeight*camera.aspect,width),
          Math.max(1,maxCaptionTop-upperInset-captionGap)*unitsPerPixel/(top+bottom));
        const desiredCenter=height*.5-FINAL_TITLE_Y/unitsPerPixel;
        const center=T.MathUtils.clamp(desiredCenter,upperInset+top*scale/unitsPerPixel,
          maxCaptionTop-bottom*scale/unitsPerPixel-captionGap);
        const captionTop=Math.max(height*.5,center+bottom*scale/unitsPerPixel+captionGap);
        title.mesh.position.y=(height*.5-center)*unitsPerPixel;
        title.mesh.scale.setScalar(scale);
        stage.parentElement.style.setProperty('--final-caption-top',`${Math.ceil(captionTop)}px`);
      }
      title.assemble(t,scale,title.mesh.position.y-FINAL_TITLE_Y);
    },
  };
}

// Reusable paper flight/bend for future arcana; the unique wheel story stays separate.
const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
const ramp=(t,a,b)=>smooth((t-a)/(b-a));
export function animatePaper(card,paperGeo,base,t,narrow){
      const p=ramp(t,2,4.9), flip=ramp(t,5,6.25),zoom=ramp(t,6.2,7.9);
      card.position.set(-9*(1-p)+Math.sin(p*Math.PI)*1.5,Math.sin(p*Math.PI)*2.1+Math.sin(p*Math.PI*2)*(1-p)*.4,Math.sin(p*Math.PI)*1.3+zoom*1.8);
      card.rotation.set(Math.sin((1-p)*3)*.65,Math.PI*(1-flip)+Math.sin(p*Math.PI)*.7,-.9*(1-p)+Math.sin(p*Math.PI*2)*.34);
      card.scale.setScalar((narrow?.95:1.04)*(1+zoom*.28));
      const amp=(1-p)*.70+.06+Math.sin(flip*Math.PI)*.3;
      const a=paperGeo.attributes.position.array;
      for(let i=0;i<a.length;i+=3){const x=base[i],y=base[i+1];a[i+2]=Math.sin(x*1.5+t*4)*amp+Math.sin(y*2+t*6)*amp*.25*(Math.abs(x)/1.77);}
      paperGeo.attributes.position.needsUpdate=true;paperGeo.computeVertexNormals();

}

export function openingCamera(camera,t){
  const camZ=camera.aspect<.8?13.5:10.8;
  camera.position.set(t>8&&t<17?Math.sin((t-8)*.7)*.45:0,.15,t<7?camZ:camZ-ramp(t,7,8)*2+ramp(t,8,9)*2);
  camera.lookAt(0,0,0);
  return 2*Math.tan(T.MathUtils.degToRad(21))*camZ*camera.aspect;
}

// The red title, its timing and the paper flight are shared. Only the artwork can differ.
export function makeOpening(scene,keep,image,small,animateFace){
  const texture=canvas=>{
    const tex=keep(new T.CanvasTexture(canvas));
    tex.colorSpace=T.SRGBColorSpace;
    return tex;
  };
  // Segmented paper, both sides deformed identically; normals follow the bend.
  const card=new T.Group();scene.add(card);
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=904;const ctx=canvas.getContext('2d');
  const frontTexture=texture(canvas);
  const backCanvas=document.createElement('canvas');backCanvas.width=512;backCanvas.height=904;
  const bc=backCanvas.getContext('2d');bc.fillStyle='#153786';bc.fillRect(0,0,512,904);bc.strokeStyle='#ffce5b';bc.lineWidth=15;bc.strokeRect(22,22,468,860);bc.lineWidth=4;
  for(let y=70;y<870;y+=80)for(let x=45;x<500;x+=70){bc.beginPath();bc.moveTo(x,y-20);bc.lineTo(x+20,y);bc.lineTo(x,y+20);bc.lineTo(x-20,y);bc.closePath();bc.stroke();}
  const backTexture=texture(backCanvas);
  const paperGeo=keep(new T.PlaneGeometry(3.55,6.27,40,64));const base=paperGeo.attributes.position.array.slice();
  const faceMat=keep(new T.MeshBasicMaterial({map:frontTexture,side:T.FrontSide}));
  const backMat=keep(new T.MeshBasicMaterial({map:backTexture,side:T.BackSide}));
  card.add(new T.Mesh(paperGeo,faceMat),new T.Mesh(paperGeo,backMat));
  function paintCard(t){
    ctx.filter="saturate(1.25) contrast(1.08) brightness(1.12)";
    ctx.drawImage(image,0,0,512,904);
    animateFace?.(ctx,image,t);
    frontTexture.needsUpdate=true;
  }
  paintCard(0);
  const introLines=['Сегодня вам','выпала карта…'];
  const mobileIntroLines=['Сегодня вам','выпала','карта…'];
  const stage=document.getElementById('stage');
  let intro=null,portrait,lastPaint=-1;
  function selectIntro(narrow){
    if(intro&&narrow===portrait)return;
    if(intro){
      scene.remove(intro.mesh);
      intro.dispose();
    }
    portrait=narrow;
    intro=textTiles(narrow?mobileIntroLines:introLines,0xff415d,21.45,small);
    intro.mesh.position.z=-.6;
    scene.add(intro.mesh);
  }
  return {card,faceMat,render(t,narrow,viewWidth){
    if(t<6){
      selectIntro(narrow);
      intro.mesh.visible=true;
      const width=Math.max(1,stage.clientWidth),height=Math.max(1,stage.clientHeight);
      const viewHeight=viewWidth*height/width;
      intro.mesh.scale.setScalar(Math.min(1.25,viewWidth/(narrow?9.6:10.45),
        widthScale(intro.bounds,viewWidth,width),
        .86*viewHeight/(2*Math.max(intro.bounds.top,intro.bounds.bottom))));
      const blink=ramp(t,.33,.40)*(1-ramp(t,.54,.62))+ramp(t,1.02,1.09)*(1-ramp(t,1.23,1.31));
      intro.mesh.material.uniforms.tint.value.setRGB(1-.76*blink,1-.76*blink,1-.76*blink).multiplyScalar(1-ramp(t,1.45,2.1)*.24);
      intro.scatter(ramp(t,1.8,5.9));
    }else if(intro){
      intro.mesh.visible=false;
    }
    card.visible=t>=1.9&&t<8.4;
    if(card.visible){
      animatePaper(card,paperGeo,base,t,narrow);
      if(Math.abs(t-lastPaint)>.035){paintCard(t);lastPaint=t;}
    }
  },dispose(){intro?.dispose();}};
}
