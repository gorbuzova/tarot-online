import * as T from '../vendor/three/three.module.min.js';
import {asciiPass} from './wheel-ascii.js';
import {loadTitleFont} from './wheel-bubble.js';
import {FINAL_TITLE_DISTANCE,FINAL_TITLE_Y,makeFinalTitle,makeOpening,openingCamera} from './wheel-common.js';
import {makeKey,IMPACTS} from './devil-key.js';
import {makeChamber} from './devil-chamber.js';
import {makeContactSparks,makeLooseGlyphs} from './devil-glyphs.js';
import {makeImpacts} from './devil-sound.js';

const ease=T.MathUtils.smoothstep;
const titleStart=21.36;
const titleEnd=24.04;
const shots=[
  [8.40,[2.0,4.0,24.5],[0,6.6,-1.0]],
  [9.18,[1.55,5.6,17.1],[0,4.70,0]],
  [10.33,[.70,5.0,10.2],[0,4.68,0]],
  [11.77,[.62,5.8,11.9],[0,5.25,0]],
  [12.49,[-.35,5.25,11.0],[0,4.87,0]],
  [13.72,[-.93,4.05,10.55],[0,4.25,0]],
  [14.43,[-.60,5.17,8.85],[-.47,5.16,0]],
  [15.18,[.12,6.22,7.40],[-.99,5.49,0]],
  [16.12,[.08,6.11,7.45],[-.88,5.35,0]],
  [17.36,[-.78,5.78,8.75],[0,5.26,0]],
  [18.52,[.45,5.1,7.88],[0,4.84,0]],
  [19.25,[.32,4.09,4.57],[0,4.73,0]],
  [19.65,[.22,3.54,3.04],[0,4.34,-.67]],
  [20.40,[.66,5.26,12.41],[0,4.93,0]],
  [21.35,[.93,6.75,16.10],[.15,6.20,.95]],
  [22.57,[1.06,7.28,16.77],[.19,7.20,.75]],
  [24.44,[1.09,7.43,16.91],[.20,7.47,.69]],
];
const curves=[1,2].map(col=>new T.CatmullRomCurve3(shots.map(row=>new T.Vector3(...row[col]))));
const target=new T.Vector3(),travel=new T.Vector3();

function voyage(camera,t) {
  const time=T.MathUtils.clamp(t,shots[0][0],shots.at(-1)[0]);
  const i=shots.findIndex((shot,j)=>j<shots.length-1&&time<=shots[j+1][0]);
  const u=(i+(time-shots[i][0])/(shots[i+1][0]-shots[i][0]))/(shots.length-1);
  curves[0].getPoint(u,camera.position);
  curves[1].getPoint(u,target);
  const narrow=1-ease(camera.aspect,.47,1.15);
  const finale=ease(t,20.96,21.35);
  const flyThrough=ease(t,19.05,19.56)*(1-ease(t,19.69,20.28));
  travel.subVectors(camera.position,target).normalize();
  camera.position.addScaledVector(travel,narrow*2.7*(1-flyThrough)*(1-finale));
  for (const at of IMPACTS) {
    const age=t-at;
    if (age>=0&&age<.45) camera.position.y+=Math.sin(age*49)*Math.exp(-age*12)*(at===IMPACTS[2]?.10:.16);
  }
  camera.fov=42+(6+narrow*23+flyThrough*15)*(1-finale);
  camera.far=165;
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
  const sunriseFog=new T.Color(0x96a8b7);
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
  const chamber=makeChamber(world,keep,compact);
  const key=makeKey(world,keep,compact);
  const sparks=makeContactSparks(world,keep,compact,chamber,key);
  const loose=makeLooseGlyphs(world,keep,compact,chamber);
  const title=makeFinalTitle(camera,options.finalPhrase||'Не стань своим пленником.',titleEnd,false,false,0xffddb5);
  const fadeMaterial=keep(new T.MeshBasicMaterial({color:0x03040c,depthTest:false,depthWrite:false,
    transparent:true,opacity:0,fog:false,toneMapped:false}));
  const fade=new T.Mesh(keep(new T.PlaneGeometry(10,10)),fadeMaterial);
  fade.position.z=-.42;
  fade.renderOrder=8;
  camera.add(fade);
  const sound=makeImpacts();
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
    sound.update(t);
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
      // Move the existing paper in camera space while the chamber camera takes over.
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
      chamber.update(t);
      key.update(t);
      sparks(t);
      loose.update(t);
      scene.fog.color.setHex(0x282242).lerp(sunriseFog,ease(t,18.05,20.9));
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
      sound.dispose();
      opening.dispose();title.dispose();pass.dispose();
      resources.forEach(resource=>resource.dispose());
      renderer.dispose();host.replaceChildren();
    }};
}
