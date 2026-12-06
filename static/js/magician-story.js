import * as T from '../vendor/three/three.module.min.js';
import {asciiPass} from './wheel-ascii.js';
import {loadTitleFont} from './wheel-bubble.js';
import {FINAL_TITLE_DISTANCE,FINAL_TITLE_Y,makeFinalTitle,makeOpening,openingCamera} from './wheel-common.js';
import {ease,noise,tau} from './magician-shapes.js';
import {makeWorkshop} from './magician-workshop.js';
import {makeObjects,makeEngine} from './magician-objects.js';
import {makeElements} from './magician-elements.js';

const titleStart=21.65,titleEnd=24.04;
const shots=[
  [8.40,[0,4.9,11.3],[0,4.05,0]],
  [9.58,[.15,4.8,11.1],[0,3.8,0]],
  [10.80,[-.5,4.65,10.6],[-.1,3.91,.1]],
  [11.92,[1.15,4.8,10.7],[.22,4.20,0]],
  [13.20,[-2.35,4.9,9.8],[-1.1,4.55,.18]],
  [14.24,[-5.7,5.25,7.35],[-1.52,4.68,.78]],
  [15.42,[-4.0,5.22,4.02],[-.45,4.9,-.85]],
  [16.52,[-2.7,5.6,6.1],[0,4.1,-.38]],
  [17.66,[-1.0,5.45,8.2],[0,4.1,0]],
  [18.72,[2.08,5.87,8.52],[0,4.05,0]],
  [19.67,[3.32,5.63,9.00],[0,3.95,.1]],
  [20.62,[1.00,5.22,10.74],[0,4.03,0]],
  [21.37,[0,4.60,12.95],[0,4.12,0]],
  [22.05,[-2.22,4.54,7.12],[-3.4,4.21,-.19]],
  [22.84,[-3.61,4.24,-.80],[-3.54,4.19,-5.7]],
  [24.44,[-3.60,4.41,-4.2],[-3.5,4.18,-10.9]],
];
const curves=[1,2].map(col=>new T.CatmullRomCurve3(shots.map(row=>new T.Vector3(...row[col]))));
const aim=new T.Vector3();

function voyage(camera,t){
  const time=T.MathUtils.clamp(t,shots[0][0],shots.at(-1)[0]);
  const index=shots.findIndex((_,i)=>i<shots.length-1&&time<=shots[i+1][0]);
  const u=(index+(time-shots[index][0])/(shots[index+1][0]-shots[index][0]))/(shots.length-1);
  curves[0].getPoint(u,camera.position);curves[1].getPoint(u,aim);
  const narrow=1-ease(camera.aspect,.44,1.05);
  const close=ease(t,13.50,14.95)*(1-ease(t,15.92,16.79));
  const ending=1-ease(t,22.17,23.41);
  camera.position.z+=narrow*(2.5+close*1.65)*ending;
  camera.fov=42+(6+narrow*37)*ending;
  camera.updateProjectionMatrix();
  camera.lookAt(aim);
  camera.rotateZ(Math.sin(t*1.7)*.043*close);
}

export async function makeStory(host,imageUrl,options={}){
  await Promise.all([document.fonts.ready,loadTitleFont()]);
  const illustration=new Image();illustration.src=imageUrl;await illustration.decode();
  const compact=host.clientWidth<650,resources=[];
  const keep=resource=>(resources.push(resource),resource);
  const renderer=new T.WebGLRenderer({antialias:false,powerPreference:'high-performance'});
  renderer.setClearColor(0x02030a);renderer.outputColorSpace=T.SRGBColorSpace;
  host.replaceChildren(renderer.domElement);
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,1,.08,92);
  const sourceCamera=camera.clone();scene.add(camera);
  const pass=asciiPass(renderer);
  const opening=makeOpening(scene,keep,illustration,compact);
  const workshop=makeWorkshop(scene,keep,compact);
  const objects=makeObjects(workshop.room,keep);
  const elements=makeElements(workshop.room,keep,compact);
  const engine=makeEngine(workshop.room,keep,compact);
  const title=makeFinalTitle(camera,options.finalPhrase||'Всё в твоих руках.',titleEnd,false,false,0xb8f0df);
  let coarse=false;

  function resize(){
    const width=Math.max(1,host.clientWidth),height=Math.max(1,host.clientHeight);
    const scale=Math.min(coarse?.63:1,1600/width,1000/height);
    renderer.setSize(Math.round(width*scale),Math.round(height*scale),false);
    camera.aspect=sourceCamera.aspect=width/height;
    camera.updateProjectionMatrix();sourceCamera.updateProjectionMatrix();
    pass.resize(width,height,coarse,coarse?.63:1);
    const projection=new T.Vector3(),viewPoint=new T.Vector3();
    const halfHeight=Math.tan(T.MathUtils.degToRad(21))*FINAL_TITLE_DISTANCE;
    const anchors=Array.from({length:elements.count},(_,i)=>{
      const time=elements.release(i);voyage(sourceCamera,time);sourceCamera.updateMatrixWorld();
      elements.sample(i,time,projection);
      const visible=viewPoint.copy(projection).applyMatrix4(sourceCamera.matrixWorldInverse).z<-.5;
      projection.project(sourceCamera);
      const x=visible?T.MathUtils.clamp(projection.x,-.92,.92):Math.sin(i*2.399)*.87;
      const y=visible?T.MathUtils.clamp(projection.y,-.92,.92):Math.cos(i*2.399)*.75;
      return new T.Vector4(x*halfHeight*camera.aspect,y*halfHeight-FINAL_TITLE_Y,0,time);
    });
    title.setSources(i=>{
      const a=anchors[i%anchors.length],angle=noise(i+53)*tau,radius=.32*Math.sqrt(noise(i+97));
      return new T.Vector4(a.x+Math.cos(angle)*radius,a.y+Math.sin(angle)*radius,0,a.w);
    });
  }
  resize();addEventListener('resize',resize);

  function render(t,raw=false){
    const narrow=camera.aspect<.8;
    if(t<=8.39&&camera.fov!==42){camera.fov=42;camera.updateProjectionMatrix();}
    const view=openingCamera(camera,t);
    opening.render(Math.min(t,8.39),narrow,view);
    const reveal=ease(t,8.34,9.33),push=ease(t,8.10,9.21);
    opening.card.visible=opening.card.visible&&reveal<1;
    opening.card.position.z+=push*2.85;
    opening.card.position.y+=push*.43;
    opening.card.scale.multiplyScalar(1+push*.55);
    opening.faceMat.transparent=push>0;
    opening.faceMat.depthWrite=push===0;
    opening.faceMat.opacity=1-reveal;
    opening.card.children[0].renderOrder=push>0?9:0;
    if(t>8.38)voyage(camera,t);
    const opacity=reveal*(1-ease(t,22.08,23.23));
    workshop.update(t,opacity);
    if(workshop.room.visible){
      objects.update(t,opacity);
      elements.update(t,opacity,coarse);
      engine.update(t,opacity);
    }
    title.render(t,titleStart);
    pass.render(scene,camera,raw);
  }
  renderer.domElement.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    host.dispatchEvent(new CustomEvent('scene-error'));
  });
  return {render,reduceQuality(){coarse=true;resize();},
    dispose(){
      removeEventListener('resize',resize);
      opening.dispose();title.dispose();pass.dispose();
      resources.forEach(resource=>resource.dispose());
      renderer.dispose();host.replaceChildren();
    }};
}
