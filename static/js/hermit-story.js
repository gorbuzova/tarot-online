import * as T from '../vendor/three/three.module.min.js';
import {asciiPass} from './wheel-ascii.js';
import {loadTitleFont} from './wheel-bubble.js';
import {FINAL_TITLE_DISTANCE,FINAL_TITLE_Y,makeFinalTitle,makeOpening,openingCamera} from './wheel-common.js';
import {ease,journey,lampPosition,random,TAU,v} from './hermit-route.js';
import {makeMist,makeMountains} from './hermit-mountains.js';
import {makeLantern} from './hermit-lantern.js';
import {makeLight} from './hermit-light.js';
import {makeTrail} from './hermit-trail.js';

const titleStart=21.56,titleEnd=24.04;
const shots=[
  [8.40,[3.18,6.19,24.08],[.05,2.11,5.64]],
  [9.38,[2.38,4.92,16.34],[.07,2.07,6.19]],
  [10.52,[2.54,3.74,11.03],[.82,2.99,4.71]],
  [11.42,[2.96,3.84,6.42],[1.08,2.66,1.22]],
  [12.60,[2.48,7.40,4.52],[2.12,2.68,-7.10]],
  [13.23,[1.20,7.65,4.07],[3.3,2.58,-9.06]],
  [13.80,[2.64,7.62,3.82],[.70,2.84,-7.29]],
  [14.54,[.62,7.26,2.15],[-3.13,3.12,-7.24]],
  [15.49,[-2.74,9.18,-3.23],[-7.82,5.69,-11.36]],
  [16.33,[-9.77,13.71,-9.61],[-5.34,8.88,-17.29]],
  [17.27,[-4.74,17.00,-12.94],[2.25,11.92,-20.34]],
  [18.23,[7.24,21.52,-20.6],[3.85,16.98,-27.99]],
  [19.15,[6.22,30.09,-25.13],[-.90,21.92,-31.57]],
  [19.97,[10.64,36.73,-25.96],[4.00,24.93,-35.24]],
  [20.52,[18.4,44.0,-22.3],[2.25,18.3,-29.7]],
  [21.33,[11.78,62.12,8.32],[-1.32,12.41,-18.51]],
  [21.95,[11.02,64.99,10.38],[-1.23,12.55,-18.58]],
  [24.44,[10.66,66.58,11.37],[-1.11,12.91,-18.60]],
];
const curves=[1,2].map(col=>new T.CatmullRomCurve3(shots.map(row=>new T.Vector3(...row[col]))));
const aim=new T.Vector3();

function voyage(camera,t){
  const time=T.MathUtils.clamp(t,shots[0][0],shots.at(-1)[0]);
  const index=shots.findIndex((_,i)=>i<shots.length-1&&time<=shots[i+1][0]);
  const u=(index+(time-shots[index][0])/(shots[index+1][0]-shots[index][0]))/(shots.length-1);
  curves[0].getPoint(u,camera.position);curves[1].getPoint(u,aim);
  const narrow=1-ease(camera.aspect,.44,1.04);
  const final=ease(t,20.02,21.29);
  const ending=1-ease(t,22.14,23.45);
  camera.position.y+=narrow*final*3.8;
  camera.position.z+=narrow*(1-final)*1.12;
  camera.far=254;
  camera.fov=42+(4+narrow*17+final*(7+narrow*15))*ending;
  camera.updateProjectionMatrix();
  camera.lookAt(aim);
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
  const world=new T.Group();scene.add(world);
  const uniforms={
    t:{value:0},alpha:{value:0},lamp:{value:v()},flame:{value:0},
    dawn:{value:0},reveal:{value:0},walked:{value:0}
  };
  const stone=makeMountains(world,keep,compact,uniforms);
  const mist=makeMist(world,keep,compact,uniforms);
  const trail=makeTrail(world,keep,compact,uniforms,stone);
  const lantern=makeLantern(world,keep,uniforms);
  const light=makeLight(world,keep,compact,uniforms);
  const title=makeFinalTitle(camera,options.finalPhrase||'Услышь себя.',titleEnd,false,false,0xffd79f);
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
    const anchors=Array.from({length:light.count},(_,i)=>{
      const time=light.release(i);voyage(sourceCamera,time);sourceCamera.updateMatrixWorld();
      light.sample(i,time,projection);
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
      // changes to the mountain camera, so it continues growing into the frame.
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
    world.visible=alpha>.002;
    if(world.visible){
      uniforms.t.value=t;uniforms.alpha.value=alpha;
      uniforms.dawn.value=ease(t,18.75,21.08);
      uniforms.reveal.value=ease(t,13.68,14.70);
      uniforms.walked.value=journey(t);
      uniforms.flame.value=ease(t,8.97,10.05)*(.60+.65*ease(t,13.38,14.73))*(1-.27*uniforms.dawn.value);
      lampPosition(t,uniforms.lamp.value);
      mist(t,coarse);
      trail(t,alpha);
      lantern(t,alpha,camera);
      light.update(t,coarse);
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
