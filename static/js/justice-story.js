import * as T from '../vendor/three/three.module.min.js';
import {asciiPass} from './wheel-ascii.js';
import {loadTitleFont} from './wheel-bubble.js';
import {FINAL_TITLE_DISTANCE,FINAL_TITLE_Y,makeFinalTitle,makeOpening,openingCamera} from './wheel-common.js';
import {ease,hash,loadBalance,makeMaterials,TAU} from './justice-geometry.js';
import {makeScale} from './justice-scale.js';
import {makePalace} from './justice-palace.js';
import {makeAir} from './justice-air.js';

const titleStart=21.55,titleEnd=24.04;
const shots=[
  [8.40,[-17.9,4.8,16.9],[-1.3,7,-5]],
  [9.47,[-10.3,4.12,15.8],[-1.1,6.7,-5.7]],
  [10.33,[-4.0,6.86,23.5],[.0,6.42,-5.1]],
  [11.02,[-1.98,7.46,22.0],[.0,7.39,-5.95]],
  [11.88,[-9.14,10.7,10.9],[-9.32,9.30,-6.12]],
  [12.49,[-13.06,10.6,2.93],[-9.91,8.36,-6.2]],
  [13.03,[-12.6,7.64,4.49],[-9.77,6.48,-6.31]],
  [13.70,[-8.26,4.32,11.9],[-3.29,3.03,-1.42]],
  [14.44,[-3.91,4.08,19.5],[.91,3.06,-1.12]],
  [15.32,[1.27,8.59,29.3],[.09,6.69,-5.8]],
  [16.26,[8.21,11.82,13.60],[9.83,11.93,-6.11]],
  [17.02,[12.47,12.41,4.14],[9.92,11.42,-6.03]],
  [17.55,[11.20,8.72,6.66],[7.74,7.23,-4.64]],
  [18.26,[3.15,3.80,9.30],[.10,1.10,3.02]],
  [18.94,[-2.20,3.40,6.60],[.80,1.05,3.0]],
  [19.34,[-2.4,2.52,4.90],[3.20,1.05,3.01]],
  [19.87,[6.80,2.67,3.43],[12.71,2.33,2.98]],
  [20.40,[11.02,6.77,6.59],[2.12,5.61,-4.46]],
  [21.37,[.07,10.05,32.01],[.0,6.65,-5.9]],
  [22.10,[.04,12.42,35.88],[.0,7.24,-7.16]],
  [24.44,[.00,13.01,37.28],[.0,7.31,-8.86]],
];
const curves=[1,2].map(col=>new T.CatmullRomCurve3(shots.map(row=>new T.Vector3(...row[col]))));
const aim=new T.Vector3();

function voyage(camera,t){
  const time=T.MathUtils.clamp(t,shots[0][0],shots.at(-1)[0]);
  const index=shots.findIndex((_,i)=>i<shots.length-1&&time<=shots[i+1][0]);
  const u=(index+(time-shots[index][0])/(shots[index+1][0]-shots[index][0]))/(shots.length-1);
  curves[0].getPoint(u,camera.position);curves[1].getPoint(u,aim);
  const narrow=1-ease(camera.aspect,.44,1.03);
  const close=ease(t,11.51,12.34)*(1-ease(t,13.17,14.01));
  const ending=1-ease(t,22.31,23.48);
  const walk=ease(t,18.47,19.11)*(1-ease(t,19.90,20.44));
  const divide=ease(t,13.51,14.42)*(1-ease(t,15.15,15.64));
  camera.position.z+=narrow*(2.6+4.9*divide+1.75*ease(t,20.08,21.03))*(1-walk)*ending;
  camera.position.x*=1-narrow*divide*.55;
  camera.far=236;
  camera.fov=42+(6+narrow*30)*ending;
  camera.updateProjectionMatrix();
  camera.lookAt(aim);
  camera.rotateZ(Math.sin(t*2.7)*.026*close);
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
  const city=new T.Group();scene.add(city);
  const materials=makeMaterials(scene,keep);
  const scale=makeScale(city,keep,materials,compact);
  const palace=makePalace(city,keep,materials,compact);
  const air=makeAir(city,keep,materials,compact);
  const title=makeFinalTitle(camera,options.finalPhrase||'У всего есть последствия.',titleEnd,false,false,0xc3ebff);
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
    const anchors=Array.from({length:air.count},(_,i)=>{
      const time=air.release(i);voyage(sourceCamera,time);sourceCamera.updateMatrixWorld();
      air.sample(i,time,projection);
      const visible=viewPoint.copy(projection).applyMatrix4(sourceCamera.matrixWorldInverse).z<-.5;
      projection.project(sourceCamera);
      const x=visible?T.MathUtils.clamp(projection.x,-.92,.92):Math.sin(i*2.399)*.87;
      const y=visible?T.MathUtils.clamp(projection.y,-.92,.92):Math.cos(i*2.399)*.75;
      return new T.Vector4(x*halfHeight*camera.aspect,y*halfHeight-FINAL_TITLE_Y,0,time);
    });
    title.setSources(i=>{
      const a=anchors[i%anchors.length],angle=hash(i+53)*TAU,radius=.32*Math.sqrt(hash(i+97));
      return new T.Vector4(a.x+Math.cos(angle)*radius,a.y+Math.sin(angle)*radius,0,a.w);
    });
  }
  resize();addEventListener('resize',resize);

  function render(t,raw=false){
    const narrow=camera.aspect<.8;
    if(camera.fov!==42||camera.far!==190){
      camera.fov=42;camera.far=190;camera.updateProjectionMatrix();
    }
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
      // changes to the city's camera, so it continues growing into the frame.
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
    city.visible=alpha>.002;
    if(city.visible){
      const balance=loadBalance(t);
      materials.alpha(alpha);
      materials.illumination(t);
      scale.update(t,balance);
      palace.update(t,balance,alpha);
      air.update(t,balance,alpha,coarse);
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
