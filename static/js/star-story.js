import * as T from '../vendor/three/three.module.min.js';
import {asciiPass} from './wheel-ascii.js';
import {loadTitleFont} from './wheel-bubble.js';
import {FINAL_TITLE_DISTANCE,FINAL_TITLE_Y,makeFinalTitle,makeOpening,openingCamera} from './wheel-common.js';
import {ease,random,tau} from './star-world.js';
import {makeLake} from './star-lake.js';
import {makeImpact} from './star-impact.js';
import {makeCanopyFlight,makeForest} from './star-forest.js';

const titleStart=21.5,titleEnd=24.04;
const shots=[
  [8.40,[1.15,4.7,11.5],[-5,7,-24]],
  [9.58,[.2,4.1,9.3],[-7.1,9.7,-28]],
  [10.80,[-1.65,4.0,5.6],[-6.85,9.4,-26]],
  [11.77,[-3.13,3.48,.5],[-4.8,5.5,-21]],
  [12.69,[-1.95,2.55,-3.3],[.08,2.14,-12.1]],
  [13.52,[.32,3.38,-1.60],[.08,2.45,-11.8]],
  [14.37,[1.18,2.82,-5.65],[-.56,2.61,-8.70]],
  [15.15,[.93,2.86,-5.96],[-.56,2.70,-8.82]],
  [16.29,[1.97,3.22,-7.3],[1.5,4.5,-13.3]],
  [17.36,[4.9,4.08,-7.05],[12.5,4.33,-11.1]],
  [18.40,[9.7,3.48,-6.72],[16.4,3.65,-9.8]],
  [19.25,[13.75,3.0,-7.97],[21,4.0,-11.9]],
  [20.07,[16.32,3.49,-9.46],[19.1,4.1,-15.5]],
  [20.83,[18.3,8.0,-10.51],[12.2,4.7,-18.5]],
  [21.72,[13.9,14.4,-5.7],[.5,8.75,-21.8]],
  [22.57,[11.3,17.1,-4.2],[-1.4,10.24,-24]],
  [24.36,[9.8,18.5,-4.0],[-1.8,10.85,-26.5]],
];
const curves=[1,2].map(col=>new T.CatmullRomCurve3(shots.map(row=>new T.Vector3(...row[col]))));
const aim=new T.Vector3(),pull=new T.Vector3();

function voyage(camera,t){
  const time=T.MathUtils.clamp(t,shots[0][0],shots.at(-1)[0]);
  const index=shots.findIndex((_,i)=>i<shots.length-1&&time<=shots[i+1][0]);
  const u=(index+(time-shots[index][0])/(shots[index+1][0]-shots[index][0]))/(shots.length-1);
  curves[0].getPoint(u,camera.position);curves[1].getPoint(u,aim);
  const mobile=1-ease(camera.aspect,.44,.77);
  const close=ease(t,13.73,14.32)*(1-ease(t,15.41,16.05));
  camera.position.addScaledVector(pull.copy(camera.position).sub(aim).normalize(),mobile*close*.74);
  camera.lookAt(aim);
  const drift=ease(t,11,12.76)*(1-ease(t,13.25,14.5))+ease(t,17.1,18.55)*(1-ease(t,20.18,22.17));
  camera.rotateZ(Math.sin(t*1.7)*.043*drift);
}

export async function makeStory(host,imageUrl,options={}){
  await Promise.all([document.fonts.ready,loadTitleFont()]);
  const illustration=new Image();illustration.src=imageUrl;await illustration.decode();
  const compact=host.clientWidth<650,resources=[];
  const keep=resource=>(resources.push(resource),resource);
  const renderer=new T.WebGLRenderer({antialias:false,powerPreference:'high-performance'});
  renderer.setClearColor(0x02030a);renderer.outputColorSpace=T.SRGBColorSpace;
  host.replaceChildren(renderer.domElement);
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,1,.08,182);
  const sourceCamera=camera.clone();scene.add(camera);
  const pass=asciiPass(renderer);
  const opening=makeOpening(scene,keep,illustration,compact);
  const lake=makeLake(scene,renderer,keep,compact);
  const forest=makeForest(lake.group,keep,compact,lake.opacity);
  const effects=makeImpact(lake.group,keep,compact,lake.opacity);
  const canopy=makeCanopyFlight(lake.group,keep,compact);
  const title=makeFinalTitle(camera,options.finalPhrase||'Даже в темноте есть свет.',titleEnd,false,false,0xb7e6ff);
  let coarse=false;

  function resize(){
    const width=Math.max(1,host.clientWidth),height=Math.max(1,host.clientHeight);
    const scale=Math.min(coarse?.63:1,1600/width,1000/height);
    renderer.setSize(Math.round(width*scale),Math.round(height*scale),false);
    camera.aspect=sourceCamera.aspect=width/height;
    camera.updateProjectionMatrix();sourceCamera.updateProjectionMatrix();
    pass.resize(width,height,coarse,coarse?.63:1);
    lake.resize(width,height,coarse);
    const projection=new T.Vector3(),viewPoint=new T.Vector3();
    const halfHeight=Math.tan(T.MathUtils.degToRad(camera.fov/2))*FINAL_TITLE_DISTANCE;
    const anchors=Array.from({length:canopy.count},(_,i)=>{
      const time=canopy.release(i);voyage(sourceCamera,time);sourceCamera.updateMatrixWorld();
      canopy.sample(i,time,projection);
      const visible=viewPoint.copy(projection).applyMatrix4(sourceCamera.matrixWorldInverse).z<-.5;
      projection.project(sourceCamera);
      const x=visible?T.MathUtils.clamp(projection.x,-.92,.92):Math.sin(i*2.399)*.87;
      const y=visible?T.MathUtils.clamp(projection.y,-.92,.92):Math.cos(i*2.399)*.75;
      return new T.Vector4(x*halfHeight*camera.aspect,y*halfHeight-FINAL_TITLE_Y,0,time);
    });
    title.setSources(i=>{
      const a=anchors[i%anchors.length],angle=random(i+53)*tau,radius=.32*Math.sqrt(random(i+97));
      return new T.Vector4(a.x+Math.cos(angle)*radius,a.y+Math.sin(angle)*radius,0,a.w);
    });
  }
  resize();addEventListener('resize',resize);

  function render(t,raw=false){
    const narrow=camera.aspect<.8;
    const view=openingCamera(camera,t);
    opening.render(Math.min(t,8.39),narrow,view);
    const reveal=ease(t,8.34,9.33),push=ease(t,8.10,9.21);
    opening.card.visible=opening.card.visible&&reveal<1;
    opening.card.position.z+=push*2.85;
    opening.card.position.y-=push*1.16;
    opening.card.scale.multiplyScalar(1+push*.55);
    opening.faceMat.transparent=push>0;
    opening.faceMat.depthWrite=push===0;
    opening.faceMat.opacity=1-reveal;
    opening.card.children[0].renderOrder=push>0?9:0;
    if(t>8.38)voyage(camera,t);
    lake.update(t,reveal*(1-ease(t,21.88,23.33)));
    if(lake.group.visible){
      forest.update(t);effects.update(t,camera,coarse);canopy.update(t,coarse);
      effects.setReflection(null);
      lake.reflect(camera);
      effects.setReflection(lake.reflection);
    }
    title.render(t,titleStart);
    pass.render(scene,camera,raw);
  }
  renderer.domElement.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    host.dispatchEvent(new CustomEvent('scene-error'));
  });
  return {render,reduceQuality(){coarse=true;forest.reduce();resize();},
    dispose(){
      removeEventListener('resize',resize);
      opening.dispose();title.dispose();pass.dispose();
      resources.forEach(resource=>resource.dispose());
      renderer.dispose();host.replaceChildren();
    }};
}
