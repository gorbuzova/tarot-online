import * as T from '../vendor/three/three.module.min.js';
import {asciiPass} from './wheel-ascii.js';
import {loadTitleFont} from './wheel-bubble.js';
import {FINAL_TITLE_DISTANCE,FINAL_TITLE_Y,makeFinalTitle,makeOpening,openingCamera} from './wheel-common.js';
import {ease,makeHighway,roadSample} from './chariot-highway.js';
import {cartPose,distanceAt,makeChariot} from './chariot-rig.js';
import {makeWind} from './chariot-wind.js';

const titleStart=21.20,titleEnd=24.04;
const shots=[
  [8.40,[-5.6,7.40,-18.2],[0,1.55,1.7]],
  [9.33,[-4.3,5.42,-13.9],[0,1.82,1.4]],
  [10.48,[-5.7,4.18,-7.55],[0,2.20,.55]],
  [11.64,[-7.25,4.06,-5.10],[0,2.08,.48]],
  [12.66,[-8.24,5.92,-6.72],[.40,2.00,2.25]],
  [13.72,[-9.60,6.38,-8.93],[.62,1.97,4.87]],
  [14.80,[-8.38,5.30,-7.20],[.42,2.28,4.04]],
  [15.81,[-6.40,4.25,-4.98],[.11,2.49,1.55]],
  [16.66,[-4.55,1.86,-3.63],[-.29,1.27,1.02]],
  [17.42,[-3.33,1.13,-2.93],[-.73,.77,.91]],
  [18.06,[-4.23,1.44,-3.96],[-.33,1.10,.88]],
  [18.95,[-6.09,3.07,-7.59],[0,1.84,2.13]],
  [20.15,[-7.29,5.57,-11.52],[0,2.38,3.16]],
  [21.35,[-7.49,6.73,-12.85],[0,3.06,3.22]],
  [24.44,[-7.62,6.93,-13.22],[0,3.23,3.32]],
];
const curves=[1,2].map(col=>new T.CatmullRomCurve3(shots.map(row=>new T.Vector3(...row[col]))));
const target=new T.Vector3(),center=new T.Vector3(),direction=new T.Vector3();
const up=new T.Vector3(0,1,0),offset=new T.Vector3(),rotation=new T.Quaternion();

function voyage(camera,t) {
  const time=T.MathUtils.clamp(t,shots[0][0],shots.at(-1)[0]);
  const i=shots.findIndex((shot,j)=>j<shots.length-1&&time<=shots[j+1][0]);
  const u=(i+(time-shots[i][0])/(shots[i+1][0]-shots[i][0]))/(shots.length-1);
  curves[0].getPoint(u,offset);
  curves[1].getPoint(u,target);
  const zoom=ease(t,16.24,17.15)*(1-ease(t,18.02,18.92));
  const narrow=1-ease(camera.aspect,.47,1.15);
  const finale=ease(t,20.96,21.35);
  roadSample(distanceAt(t),center,direction);
  rotation.setFromAxisAngle(up,Math.atan2(direction.x,direction.z));
  offset.multiplyScalar(1+narrow*.27*(1-zoom)*(1-finale));
  camera.position.copy(offset.applyQuaternion(rotation).add(center));
  cartPose(t,center);
  target.applyQuaternion(rotation).add(center);
  camera.fov=42+(8+narrow*25+zoom*12)*(1-finale);
  camera.far=215;
  camera.updateProjectionMatrix();
  camera.lookAt(target);
}

export async function makeStory(host,imageUrl,options={}) {
  await Promise.all([document.fonts.ready,loadTitleFont()]);
  const illustration=new Image();
  illustration.src=imageUrl;
  await illustration.decode();
  const compact=host.clientWidth<650,resources=[];
  const keep=resource=>(resources.push(resource),resource);
  const renderer=new T.WebGLRenderer({antialias:false,powerPreference:'high-performance'});
  renderer.setClearColor(0x03030c);
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.04;
  host.replaceChildren(renderer.domElement);
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,1,.08,190);
  scene.fog=new T.FogExp2(0x282242,.023);
  const dawnFog=new T.Color(0x7388a6);
  scene.add(camera);
  const sourceCamera=camera.clone(),cardTurn=new T.Quaternion();
  const pass=asciiPass(renderer);
  const opening=makeOpening(scene,keep,illustration,compact);
  // Keep the shared card's artwork and colour response identical to the other introductions.
  opening.faceMat.toneMapped=false;
  opening.faceMat.fog=false;
  opening.card.children.forEach(part=>{part.material.toneMapped=false;part.material.fog=false;});
  const world=new T.Group();
  scene.add(world);
  const highway=makeHighway(world,keep,compact);
  const cart=makeChariot(world,keep,compact);
  const loose=makeWind(world,keep,compact);
  const title=makeFinalTitle(camera,options.finalPhrase||'Держи свой курс.',titleEnd,false,false,0xffdea1);
  const fadeMaterial=keep(new T.MeshBasicMaterial({color:0x03040c,depthTest:false,depthWrite:false,
    transparent:true,opacity:0,fog:false,toneMapped:false}));
  const fade=new T.Mesh(keep(new T.PlaneGeometry(10,10)),fadeMaterial);
  fade.position.z=-.42;
  fade.renderOrder=8;
  camera.add(fade);
  let coarse=false;

  function resize() {
    const width=Math.max(1,host.clientWidth),height=Math.max(1,host.clientHeight);
    const scale=Math.min(coarse?.63:1,1600/width,1000/height);
    renderer.setSize(Math.round(width*scale),Math.round(height*scale),false);
    camera.aspect=sourceCamera.aspect=width/height;
    camera.updateProjectionMatrix();
    pass.resize(width,height,coarse,coarse?.63:1);
    loose.resize(height*scale);
    const point=new T.Vector3(),view=new T.Vector3();
    const halfHeight=Math.tan(T.MathUtils.degToRad(21))*FINAL_TITLE_DISTANCE;
    const sources=Array.from({length:loose.count},(_,i)=>{
      const time=loose.release(i);
      voyage(sourceCamera,time);
      sourceCamera.updateMatrixWorld();
      loose.sample(i,time,point);
      const visible=view.copy(point).applyMatrix4(sourceCamera.matrixWorldInverse).z<-.5;
      point.project(sourceCamera);
      const x=visible?T.MathUtils.clamp(point.x,-.94,.94):Math.sin(i*2.399)*.86;
      const y=visible?T.MathUtils.clamp(point.y,-.92,.92):Math.cos(i*2.399)*.76;
      return new T.Vector4(x*halfHeight*camera.aspect,y*halfHeight-FINAL_TITLE_Y,0,time);
    });
    title.setSources(i=>sources[i%sources.length]);
  }
  resize();
  addEventListener('resize',resize);

  function render(t,raw=false) {
    const narrow=camera.aspect<.8;
    if(camera.fov!==42||camera.far!==190){
      camera.fov=42;camera.far=190;camera.updateProjectionMatrix();
    }
    const view=openingCamera(camera,t);
    opening.render(Math.min(t,8.39),narrow,view);
    const reveal=ease(t,8.36,9.18),push=ease(t,8.10,9.21);
    const card=opening.card;
    card.visible=card.visible&&reveal<1;
    card.position.z+=push*2.85;
    card.position.y+=push*.21;
    card.scale.multiplyScalar(1+push*.55);
    opening.faceMat.transparent=push>0;
    opening.faceMat.depthWrite=push===0;
    opening.faceMat.opacity=1-reveal;
    card.children[0].renderOrder=push>0?9:0;
    world.visible=t>8.38&&t<23.60;
    if(t>8.38){
      // Move the existing paper in camera space while the highway camera takes over.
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
    if(world.visible){
      highway(t,camera);
      cart(t);
      loose.update(t);
      scene.fog.color.setHex(0x282242).lerp(dawnFog,ease(t,14.48,20.9));
      scene.fog.density=.015-.004*ease(t,14.48,16.87);
    }
    fadeMaterial.opacity=t<9.18?1-reveal:ease(t,21.40,23.60);
    fade.visible=world.visible&&fadeMaterial.opacity>.002;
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
