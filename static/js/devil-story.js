import * as T from '../vendor/three/three.module.min.js';
import {asciiPass} from './wheel-ascii.js';
import {loadTitleFont} from './wheel-bubble.js';
import {FINAL_TITLE_DISTANCE,FINAL_TITLE_Y,makeFinalTitle,makeOpening,openingCamera} from './wheel-common.js';
import {makePuppet} from './devil-puppet.js';
import {makeTheater} from './devil-theater.js';
import {makeLooseGlyphs,makeStrings} from './devil-strings.js';

const ease=T.MathUtils.smoothstep;
const titleStart=21.36;
const titleEnd=24.04;
const shots=[
  [8.40,[2.0,4.0,24.5],[0,6.6,-1.0]],
  [9.47,[1.45,3.8,19.1],[0,5.25,-.35]],
  [10.47,[-1.60,4.25,13.50],[0,4.95,0]],
  [11.36,[-3.70,5.42,11.50],[-.65,5.94,0]],
  [12.13,[-4.75,8.35,7.10],[-2.25,12.39,.12]],
  [12.94,[-5.28,13.86,8.35],[-2.8,16.40,-.28]],
  [13.62,[-3.1,17.33,9.88],[.24,16.28,-.48]],
  [14.44,[2.30,18.42,8.92],[0,13.47,-.20]],
  [15.32,[6.2,15.45,12.55],[0,8.91,.15]],
  [16.30,[3.64,8.53,14.18],[-.44,7.90,.48]],
  [16.83,[1.2,7.68,13.82],[-.7,8.57,.23]],
  [17.48,[-2.65,6.62,13.38],[.22,6.73,.34]],
  [18.12,[-5.45,5.67,12.66],[0,5.92,.56]],
  [18.99,[-4.82,5.24,10.48],[0,4.93,.36]],
  [19.67,[-2.88,5.21,10.60],[.22,4.92,1.04]],
  [20.44,[.28,5.20,14.12],[0,4.62,1.11]],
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
  const rig=ease(t,12.85,13.54)*(1-ease(t,14.0,14.91));
  const gesture=ease(t,18.55,19.65)*(1-finale);
  travel.subVectors(camera.position,target).normalize();
  camera.position.addScaledVector(travel,narrow*(2.35+rig*.72+gesture*.64));
  camera.fov=42+(6+narrow*17+rig*9)*(1-finale);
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
  const theater=makeTheater(world,keep,compact);
  const puppet=makePuppet(world,keep,compact);
  const strings=makeStrings(world,keep,compact,puppet.anchors);
  const loose=makeLooseGlyphs(world,keep,compact,strings);
  puppet.update(19.25);
  strings.update(19.25);
  loose.seed(19.25);
  const title=makeFinalTitle(camera,options.finalPhrase||'Не стань своим пленником.',titleEnd,false,false,0xffddb5);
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
      // Move the existing paper in camera space while the theater camera takes over.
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
      theater.update(t);
      puppet.update(t);
      strings.update(t);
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
      opening.dispose();title.dispose();pass.dispose();
      resources.forEach(resource=>resource.dispose());
      renderer.dispose();host.replaceChildren();
    }};
}
