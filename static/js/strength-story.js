import * as T from '../vendor/three/three.module.min.js';
import {asciiPass} from './wheel-ascii.js';
import {loadTitleFont} from './wheel-bubble.js';
import {FINAL_TITLE_DISTANCE,FINAL_TITLE_Y,makeFinalTitle,makeOpening,openingCamera} from './wheel-common.js';
import {ease,random,TAU} from './strength-sculpt.js';
import {makeLion} from './strength-lion.js';
import {makeValley} from './strength-valley.js';
import {flameAt,harmonyAt,makeStorm} from './strength-wind.js';

const titleStart=21.48,titleEnd=24.04;
const shots=[
  [8.40,[7.8,2.4,22.0],[.4,2.8,-1.2]],
  [9.44,[7.2,1.98,16.9],[.1,2.95,-.2]],
  [10.47,[7.6,3.8,9.23],[-.47,3.13,-.30]],
  [11.40,[5.6,4.41,7.3],[-.42,3.97,1.1]],
  [12.42,[2.93,4.88,7.5],[-.42,4.48,1.91]],
  [13.20,[2.22,5.02,6.99],[-.44,4.46,2.00]],
  [13.86,[2.52,3.41,7.29],[-.6,2.92,3.25]],
  [14.51,[1.22,1.76,6.25],[-.72,1.47,4.48]],
  [15.21,[2.81,2.06,6.48],[-.69,2.15,3.93]],
  [16.19,[4.62,3.16,7.16],[-.60,2.77,3.04]],
  [17.33,[6.85,4.00,6.6],[-.62,2.98,2.22]],
  [18.34,[4.71,4.51,8.52],[-.59,3.73,2.10]],
  [19.25,[-1.88,4.93,8.15],[-.45,4.39,2.64]],
  [20.39,[-1.47,4.69,6.23],[-.44,4.35,2.86]],
  [21.21,[-.21,4.72,6.09],[-.42,4.38,2.95]],
  [22.23,[1.2,5.6,7.29],[-.72,4.11,1.67]],
  [24.44,[1.92,5.98,10.12],[-.39,4.48,1.50]],
];
const curves=[1,2].map(col=>new T.CatmullRomCurve3(shots.map(row=>new T.Vector3(...row[col]))));
const aim=new T.Vector3();

function voyage(camera,t){
  const time=T.MathUtils.clamp(t,shots[0][0],shots.at(-1)[0]);
  const index=shots.findIndex((_,i)=>i<shots.length-1&&time<=shots[i+1][0]);
  const u=(index+(time-shots[index][0])/(shots[index+1][0]-shots[index][0]))/(shots.length-1);
  curves[0].getPoint(u,camera.position);curves[1].getPoint(u,aim);
  const narrow=1-ease(camera.aspect,.42,.90);
  const close=ease(t,11.38,12.25)*(1-ease(t,13.32,14.01));
  const ending=1-ease(t,22.20,23.41);
  camera.position.z+=narrow*(2.88-1.42*ease(t,18.64,20.18))*ending;
  camera.fov=42+(4+narrow*23)*ending;
  camera.updateProjectionMatrix();
  camera.lookAt(aim);
  camera.rotateZ(Math.sin(t*2.7)*.035*close);
}

export async function makeStory(host,imageUrl,options={}){
  await Promise.all([document.fonts.ready,loadTitleFont()]);
  const illustration=new Image();illustration.src=imageUrl;await illustration.decode();
  const compact=host.clientWidth<650,resources=[];
  const keep=resource=>(resources.push(resource),resource);
  const renderer=new T.WebGLRenderer({antialias:false,powerPreference:'high-performance'});
  renderer.setClearColor(0x02030a);renderer.outputColorSpace=T.SRGBColorSpace;
  host.replaceChildren(renderer.domElement);
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,1,.08,190);
  const sourceCamera=camera.clone(),cardTurn=new T.Quaternion();scene.add(camera);
  const pass=asciiPass(renderer);
  const opening=makeOpening(scene,keep,illustration,compact);
  const valley=makeValley(scene,keep,compact);
  const lion=makeLion(valley.land,keep,compact);
  const storm=makeStorm(valley.land,keep,compact);
  const title=makeFinalTitle(camera,options.finalPhrase||'Сила не в грубости.',titleEnd,false,false,0xffcb87);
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
    const anchors=Array.from({length:storm.count},(_,i)=>{
      const time=storm.release(i);voyage(sourceCamera,time);sourceCamera.updateMatrixWorld();
      storm.sample(i,time,projection);
      const visible=viewPoint.copy(projection).applyMatrix4(sourceCamera.matrixWorldInverse).z<-.5;
      projection.project(sourceCamera);
      const x=visible?T.MathUtils.clamp(projection.x,-.92,.92):Math.sin(i*2.399)*.87;
      const y=visible?T.MathUtils.clamp(projection.y,-.92,.92):Math.cos(i*2.399)*.75;
      return new T.Vector4(x*halfHeight*camera.aspect,y*halfHeight-FINAL_TITLE_Y,0,time);
    });
    title.setSources(i=>{
      const a=anchors[i%anchors.length],angle=random(i+53)*TAU,radius=.32*Math.sqrt(random(i+97));
      return new T.Vector4(a.x+Math.cos(angle)*radius,a.y+Math.sin(angle)*radius,0,a.w);
    });
  }
  resize();addEventListener('resize',resize);

  function render(t,raw=false){
    const narrow=camera.aspect<.8;
    if(camera.fov!==42){camera.fov=42;camera.updateProjectionMatrix();}
    const view=openingCamera(camera,t);
    opening.render(Math.min(t,8.39),narrow,view);
    const reveal=ease(t,8.34,9.33),push=ease(t,8.10,9.21);
    opening.card.visible=opening.card.visible&&reveal<1;
    opening.card.position.z+=push*2.85;
    opening.card.position.y+=push*.21;
    opening.card.scale.multiplyScalar(1+push*.55);
    opening.faceMat.transparent=push>0;
    opening.faceMat.depthWrite=push===0;
    opening.faceMat.opacity=1-reveal;
    opening.card.children[0].renderOrder=push>0?9:0;
    if(t>8.38){
      // Keep the card in the view it was flying through while the background
      // changes to the valley's camera, so it continues growing into the frame.
      const card=opening.card;
      if(card.visible){
        camera.updateMatrixWorld();
        card.position.applyMatrix4(camera.matrixWorldInverse);
        card.quaternion.premultiply(cardTurn.copy(camera.quaternion).invert());
      }
      voyage(camera,t);
      if(card.visible){
        camera.updateMatrixWorld();
        card.position.applyMatrix4(camera.matrixWorld);
        card.quaternion.premultiply(camera.quaternion);
        card.scale.multiplyScalar(Math.tan(T.MathUtils.degToRad(camera.fov/2))/Math.tan(T.MathUtils.degToRad(21)));
      }
    }
    const alpha=reveal*(1-ease(t,21.88,23.18));
    const harmony=harmonyAt(t);
    valley.update(t,alpha,harmony,flameAt(t));
    if(valley.land.visible){
      lion.update(t,alpha,harmony,coarse);
      storm.update(t,alpha,harmony,coarse,camera);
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
