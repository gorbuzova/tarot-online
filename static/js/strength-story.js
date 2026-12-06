import * as T from '../vendor/three/three.module.min.js';
import {asciiPass} from './wheel-ascii.js';
import {loadTitleFont} from './wheel-bubble.js';
import {FINAL_TITLE_DISTANCE,FINAL_TITLE_Y,makeFinalTitle,makeOpening,openingCamera} from './wheel-common.js';
import {ease,random,TAU,v} from './strength-sculpt.js';
import {makeDragon} from './strength-dragon.js';
import {discipline} from './strength-dragon-head.js';
import {makeValley} from './strength-valley.js';
import {heat,makeDragonFire} from './strength-dragon-fire.js';

const titleStart=21.48,titleEnd=24.04;
const shots=[
  [8.40,[12.2,5.17,32.6],[-.81,5.18,-.90]],
  [9.47,[10.4,4.84,25.9],[-1.42,5.8,-1.2]],
  [10.26,[7.85,6.52,20.56],[-1.70,6.57,-.12]],
  [11.18,[4.74,7.49,18.3],[-1.01,6.58,-.16]],
  [12.10,[2.26,8.65,11.06],[.20,8.80,2.0]],
  [12.78,[-2.25,9.61,12.71],[1.36,8.91,2.22]],
  [13.71,[-5.47,9.57,17.01],[1.24,7.43,1.54]],
  [14.55,[1.76,8.33,20.65],[-.60,6.58,.44]],
  [15.52,[-6.74,7.68,16.9],[-.65,6.41,.71]],
  [16.73,[-7.04,8.15,14.7],[-.04,6.49,1.21]],
  [17.90,[-3.72,8.46,18.2],[-.24,6.74,.61]],
  [19.54,[1.79,8.55,20.77],[-.44,6.96,.79]],
  [20.66,[3.19,7.93,19.65],[-.25,7.03,.69]],
  [21.54,[3.66,8.02,17.4],[-.21,6.82,1.29]],
  [22.41,[3.23,8.18,13.63],[0,6.97,1.35]],
  [24.44,[2.82,8.37,12.29],[0,7.08,1.65]],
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
  camera.position.z+=narrow*(2.7+1.5*ease(t,13.34,14.31))*ending;
  camera.fov=42+(5+narrow*29)*ending;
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
  const dragon=makeDragon(valley.land,keep,compact);
  const fire=makeDragonFire(valley.land,keep,compact),mouth=v();
  const title=makeFinalTitle(camera,options.finalPhrase||'Истинная сила — в самообладании.',titleEnd,false,false,0xffcb87);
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
    const anchors=Array.from({length:fire.count},(_,i)=>{
      const time=fire.release(i);voyage(sourceCamera,time);sourceCamera.updateMatrixWorld();
      fire.sample(i,time,projection);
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
    valley.update(t,alpha,discipline(t),heat(t));
    if(valley.land.visible){
      dragon.update(t,alpha,coarse);
      fire.update(t,alpha,dragon.mouth(mouth),coarse,camera);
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
