import * as T from '../vendor/three/three.module.min.js';
import {asciiPass} from './wheel-ascii.js';
import {loadTitleFont} from './wheel-bubble.js';
import {FINAL_TITLE_DISTANCE,FINAL_TITLE_Y,makeFinalTitle,makeOpening,openingCamera} from './wheel-common.js';
import {ease,makeField,makeSunWorld,noise} from './sun-world.js';
import {makeDew,makePetalFlight,makeSpectrum} from './sun-light.js';

const titleStart=21.52;
const titleEnd=24.04;
const timeline=[
  // Seconds, camera position, point of interest.
  [8.40,[0,3.8,13.3],[-2,5,-58]],
  [9.47,[-.42,3.95,9.7],[-2,4.7,-57]],
  [10.80,[.82,3.38,4.2],[-1,3.9,-51]],
  [12.13,[-.36,2.38,-1.7],[-.40,2.02,-15]],
  [13.35,[.69,1.93,-6.8],[.65,2.48,-17]],
  [14.55,[-.81,1.96,-12.1],[1.55,1.48,-21.6]],
  [15.57,[.90,1.66,-18.55],[1.7,1.36,-22]],
  [16.52,[1.52,1.44,-20.71],[1.7,1.36,-22]],
  [17.36,[1.71,1.40,-21.89],[1.74,1.34,-24.4]],
  [18.20,[1.87,1.79,-24.15],[1.65,2.18,-37]],
  [19.25,[-1.42,3.42,-27.5],[1.4,2.58,-42]],
  [20.43,[-2.63,5.75,-29.64],[-.50,3.4,-45]],
  [21.54,[.35,6.37,-31.26],[1.2,3.84,-49]],
  [22.52,[2.55,6.73,-34.13],[1.4,4.31,-50]],
  [24.12,[3.12,6.93,-37.4],[2.5,4.80,-54]],
];
const curves=[1,2].map(col=>new T.CatmullRomCurve3(timeline.map(row=>new T.Vector3(...row[col]))));
const aim=new T.Vector3();
function voyage(camera,t){
  const first=timeline[0][0],last=timeline.at(-1)[0];
  const time=T.MathUtils.clamp(t,first,last);
  const index=Math.max(0,timeline.findIndex((row,i)=>i<timeline.length-1&&time<=timeline[i+1][0]));
  const progress=(index+(time-timeline[index][0])/(timeline[index+1][0]-timeline[index][0]))/(timeline.length-1);
  curves[0].getPoint(progress,camera.position);curves[1].getPoint(progress,aim);
  const narrow=1-ease(camera.aspect,.44,.78);
  camera.position.z+=narrow*.80*ease(t,15.77,16.58)*(1-ease(t,16.75,17.42));
  aim.y-=narrow*.79*ease(t,18.16,19.71)*(1-ease(t,21.08,22.43));
  camera.lookAt(aim);
  const field=ease(t,11,12.4)*(1-ease(t,14.4,15.9)),air=ease(t,18.3,20)*(1-ease(t,21.5,23));
  camera.rotateZ(Math.sin(t*1.72)*(.057*field+.074*air));
}

export async function makeStory(host,imageUrl,options={}){
  await Promise.all([document.fonts.ready,loadTitleFont()]);
  const illustration=new Image();illustration.src=imageUrl;await illustration.decode();
  const compact=host.clientWidth<650,resources=[];
  const keep=resource=>(resources.push(resource),resource);
  const renderer=new T.WebGLRenderer({antialias:false,powerPreference:'high-performance'});
  renderer.setClearColor(0x02030a);renderer.outputColorSpace=T.SRGBColorSpace;
  host.replaceChildren(renderer.domElement);
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,1,.06,238);
  const sourceCamera=camera.clone();scene.add(camera);
  const pass=asciiPass(renderer);
  const opening=makeOpening(scene,keep,illustration,compact);
  const world=makeSunWorld(scene,keep,compact);
  const field=makeField(world.group,keep,compact);
  const spectrum=makeSpectrum(world.group,keep,compact);
  const petalFlight=makePetalFlight(world.group,keep,compact);
  const dew=makeDew(scene,renderer,keep,compact);
  const title=makeFinalTitle(camera,options.finalPhrase||'Позволь себе сиять.',titleEnd,false,false,0xffdf8d);
  let coarse=false;

  function resize(){
    const width=Math.max(1,host.clientWidth),height=Math.max(1,host.clientHeight);
    const scale=Math.min(coarse?.65:1,1600/width,1000/height);
    renderer.setSize(Math.round(width*scale),Math.round(height*scale),false);
    camera.aspect=sourceCamera.aspect=width/height;
    camera.updateProjectionMatrix();sourceCamera.updateProjectionMatrix();
    pass.resize(width,height,coarse,coarse?.65:1);
    const halfHeight=Math.tan(T.MathUtils.degToRad(camera.fov/2))*FINAL_TITLE_DISTANCE;
    const projected=new T.Vector3();
    const seeds=Array.from({length:petalFlight.count},(_,i)=>{
      const time=petalFlight.release(i);
      voyage(sourceCamera,time);sourceCamera.updateMatrixWorld();
      petalFlight.sample(i,time,projected);
      const facing=projected.clone().applyMatrix4(sourceCamera.matrixWorldInverse).z<-.5;
      projected.project(sourceCamera);
      const x=facing?T.MathUtils.clamp(projected.x,-.89,.89):Math.sin(i*2.399)*.89;
      const y=facing?T.MathUtils.clamp(projected.y,-.89,.89):Math.cos(i*2.399)*.77;
      return new T.Vector4(x*halfHeight*camera.aspect,y*halfHeight-FINAL_TITLE_Y,0,time);
    });
    title.setSources(i=>{
      const seed=seeds[i%seeds.length],distance=.42*Math.sqrt(noise(i+343)),angle=noise(i+419)*Math.PI*2;
      return new T.Vector4(seed.x+distance*Math.cos(angle),seed.y+distance*Math.sin(angle),0,seed.w);
    });
  }
  resize();
  addEventListener('resize',resize);

  function render(t,raw=false){
    const narrow=camera.aspect<.8;
    const view=openingCamera(camera,t);
    opening.render(Math.min(t,8.39),narrow,view);
    const ingress=ease(t,8.22,9.30),push=ease(t,8.11,9.23);
    opening.card.visible=opening.card.visible&&ingress<1;
    opening.card.position.z+=push*2.82;
    opening.card.position.y-=push*.93;
    opening.card.scale.multiplyScalar(1+push*.59);
    opening.faceMat.transparent=push>0;
    opening.faceMat.depthWrite=push===0;
    opening.faceMat.opacity=1-ingress;
    opening.card.children[0].renderOrder=push>0?7:0;
    if(t>8.38)voyage(camera,t);
    const evening=1-ease(t,21.7,23.49);
    world.update(t,ingress*evening);
    field.update(t,coarse,evening);
    spectrum.update(t);
    petalFlight.update(t,coarse);
    dew.update(t,coarse);
    title.render(t,titleStart);
    pass.render(scene,camera,raw);
  }

  renderer.domElement.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    host.dispatchEvent(new CustomEvent('scene-error'));
  });
  return {render,reduceQuality(){coarse=true;resize();},dispose(){
    removeEventListener('resize',resize);
    opening.dispose();title.dispose();pass.dispose();
    resources.forEach(resource=>resource.dispose());
    renderer.dispose();host.replaceChildren();
  }};
}
