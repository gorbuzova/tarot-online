import * as T from '../vendor/three/three.module.min.js';
import {asciiPass} from './wheel-ascii.js';
import {loadTitleFont} from './wheel-bubble.js';
import {FINAL_TITLE_DISTANCE,FINAL_TITLE_Y,makeFinalTitle,makeOpening,openingCamera} from './wheel-common.js';
import {makeBird} from './devil-bird.js';
import {makeChain} from './devil-chain.js';
import {makeLedge} from './devil-ledge.js';
import {makeLooseGlyphs} from './devil-glyphs.js';

const ease=T.MathUtils.smoothstep;
const titleStart=21.36;
const titleEnd=24.04;
const shots=[
  [8.40,[2.0,4.0,24.5],[0,6.6,-1.0]],
  [9.18,[3.0,4.55,13.50],[-.48,3.55,0]],
  [10.26,[2.15,4.25,8.7],[-.64,3.12,.08]],
  [11.36,[1.55,4.85,10.32],[-.46,4.13,0]],
  [12.26,[.68,5.25,10.64],[-.50,3.86,.05]],
  [13.32,[.87,4.79,9.95],[-.52,3.70,.20]],
  [14.30,[1.60,5.25,9.30],[-.42,3.81,.12]],
  [15.63,[2.86,5.49,7.40],[-.04,3.32,.19]],
  [16.68,[2.76,4.72,5.23],[.43,2.99,.23]],
  [17.71,[1.98,3.97,3.35],[.69,2.69,.29]],
  [18.38,[1.76,3.79,3.15],[.81,2.62,.31]],
  [19.10,[2.50,4.80,6.95],[1.16,3.92,.17]],
  [20.10,[4.10,6.56,10.13],[4.30,6.43,-2.36]],
  [21.35,[5.87,8.53,12.95],[7.18,7.94,-4.55]],
  [22.57,[6.06,8.79,13.47],[7.37,8.28,-4.85]],
  [24.44,[6.11,8.83,13.57],[7.48,8.39,-4.91]],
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
  const detail=ease(t,16.3,17.55)*(1-ease(t,18.62,19.28));
  travel.subVectors(camera.position,target).normalize();
  camera.position.addScaledVector(travel,narrow*(2.5-detail*1.77)*(1-finale));
  camera.fov=42+(6+narrow*(19-detail*10))*(1-finale);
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
  const sunriseFog=new T.Color(0x97777d);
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
  const ledge=makeLedge(world,keep,compact);
  const bird=makeBird(world,keep,compact);
  const chain=makeChain(world,keep,compact,bird);
  const loose=makeLooseGlyphs(world,keep,compact,bird);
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
      // Move the existing paper in camera space while the cliff camera takes over.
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
      ledge(t);
      bird.pose(t);
      chain.update(t);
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
