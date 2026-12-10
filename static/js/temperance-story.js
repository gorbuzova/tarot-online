import * as T from '../vendor/three/three.module.min.js';
import {asciiPass} from './wheel-ascii.js';
import {loadTitleFont} from './wheel-bubble.js';
import {FINAL_TITLE_DISTANCE,FINAL_TITLE_Y,makeFinalTitle,makeOpening,openingCamera} from './wheel-common.js';
import {channels,makeGarden} from './temperance-garden.js';
import {makeWater} from './temperance-water.js';
import {makeGrowth} from './temperance-growth.js';
import {makeGardenGlyphs} from './temperance-glyphs.js';

const ease=T.MathUtils.smoothstep;
const titleStart=21.36;
const titleEnd=24.04;
const shots=[
  [8.40,[2.0,4.0,24.5],[0,6.6,-1.0]],
  [9.09,[.20,7.18,17.25],[0,3.52,2.15]],
  [9.65,[-5.66,9.33,8.42],[-5.11,3.25,2.42]],
  [10.80,[-5.39,9.49,8.24],[-5.17,3.16,2.39]],
  [11.11,[-.48,9.75,11.50],[0,3.23,2.34]],
  [11.48,[5.78,9.91,7.41],[4.92,3.40,2.46]],
  [12.49,[5.65,9.66,7.46],[4.90,3.44,2.46]],
  [13.18,[.86,6.43,13.13],[0,2.84,1.56]],
  [13.88,[.53,4.67,9.25],[0,1.9,.65]],
  [14.67,[.31,2.15,3.12],[-.16,.60,-3.04]],
  [15.49,[-.49,1.48,-.73],[-1.80,.44,-5.56]],
  [16.39,[-1.25,1.77,-4.88],[.69,.55,-9.6]],
  [17.28,[1.44,2.76,-8.70],[.37,.46,-15.15]],
  [18.22,[3.23,6.21,-11.27],[-.54,.48,-15.18]],
  [19.10,[4.44,12.42,-5.88],[.00,.31,-12.26]],
  [20.24,[2.73,18.16,-1.48],[.00,.13,-13.21]],
  [21.35,[.93,19.56,-.56],[.00,.30,-13.20]],
  [22.57,[.72,20.36,-.57],[.00,.34,-13.55]],
  [24.44,[.68,20.49,-.59],[.00,.36,-13.62]],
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
  const fly=ease(t,14.18,15.10)*(1-ease(t,17.49,18.48));
  travel.subVectors(camera.position,target).normalize();
  const compare=ease(t,12.58,13.21)*(1-ease(t,13.45,14.22));
  const panorama=ease(t,18.48,20.04);
  camera.position.addScaledVector(travel,narrow*((4.4-3.52*fly)*(1-finale)+7.5*compare+9.1*panorama));
  camera.fov=42+(6+narrow*23+fly*7)*(1-finale);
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
  const gardenFog=new T.Color(0x8c938b);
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
  const streams=channels();
  const garden=makeGarden(world,keep,compact);
  const water=makeWater(world,keep,compact,garden,streams);
  const growth=makeGrowth(world,keep,compact,streams);
  const loose=makeGardenGlyphs(world,keep,compact,streams);
  const title=makeFinalTitle(camera,options.finalPhrase||'Найди свою меру.',titleEnd,false,false,0xc0e5a4);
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
      // Move the existing paper in camera space while the garden camera takes over.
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
      garden.update(t);
      water(t);
      growth(t);
      loose.update(t);
      scene.fog.color.setHex(0x282242).lerp(gardenFog,ease(t,14.5,20.9));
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
