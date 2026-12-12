import * as T from '../vendor/three/three.module.min.js';
import {asciiPass} from './wheel-ascii.js';
import {loadTitleFont} from './wheel-bubble.js';
import {FINAL_TITLE_DISTANCE,FINAL_TITLE_Y,makeFinalTitle,makeOpening,openingCamera} from './wheel-common.js';
import {makeReflectionTower,point,windowAngle} from './hanged-man-tower.js';

const ease=T.MathUtils.smoothstep;
const titleStart=25.14,titleEnd=28.04;
// Radius, height and angle for the eye and its target along the tower wall.
const shots=[
  [8.38,[4.9,2.25,-2.59],[9.1,2.25,-1.56]],
  [9.44,[8.45,3.04,-1.96],[9.65,4.52,-.96]],
  [10.47,[8.78,5.74,-1.08],[9.60,6.23,-.27]],
  [11.53,[8.62,8.29,-.32],[9.57,8.25,.25]],
  [12.26,[8.65,9.33,-.19],[9.35,9.25,.223]],
  [13.15,[8.63,9.27,-.18],[9.35,9.08,.223]],
  [14.30,[6.77,8.85,-.05],[7.74,.15,.52]],
  [15.52,[5.96,8.30,.09],[8.93,-7.70,.81]],
  [16.35,[5.86,8.18,.11],[9.02,-8.26,.88]],
  [17.42,[5.97,5.62,.22],[9.00,-8.60,.91]],
  [18.52,[6.46,2.18,.34],[9.02,-8.79,.94]],
  [19.52,[7.01,-1.65,.43],[9.06,-8.96,.96]],
  [20.57,[6.62,-6.11,.55],[9.19,-9.43,1.02]],
  [21.62,[7.12,-10.66,.73],[9.84,-11.33,1.19]],
  [22.54,[8.45,-11.60,.99],[11.53,-11.49,1.27]],
  [23.52,[9.04,-11.65,1.19],[13.2,-11.81,windowAngle]],
  [24.46,[9.93,-11.96,1.25],[15.4,-11.84,windowAngle]],
  [25.15,[10.74,-11.91,1.28],[17.32,-11.82,windowAngle]],
  [28.44,[13.1,-11.85,1.28],[18.80,-11.80,windowAngle]],
];
const curves=[1,2].map(col=>new T.CatmullRomCurve3(shots.map(row=>point(...row[col]))));
const target=new T.Vector3();

function voyage(camera,t) {
  const time=T.MathUtils.clamp(t,shots[0][0],shots.at(-1)[0]);
  const i=shots.findIndex((shot,j)=>j<shots.length-1&&time<=shots[j+1][0]);
  const u=(i+(time-shots[i][0])/(shots[i+1][0]-shots[i][0]))/(shots.length-1);
  curves[0].getPoint(u,camera.position);
  curves[1].getPoint(u,target);
  camera.lookAt(target);
  camera.rotateZ(Math.PI*ease(t,16.65,20.35));
  const narrow=1-ease(camera.aspect,.47,1.14);
  camera.fov=42+(10+narrow*23)*(1-ease(t,24.56,25.22));
  camera.updateProjectionMatrix();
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
  scene.fog=new T.FogExp2(0x142c42,.019);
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
  const loose=makeReflectionTower(world,keep,compact);
  const title=makeFinalTitle(camera,options.finalPhrase||'Взгляни иначе',titleEnd,false,false,0xb6efff);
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
    world.visible=t>8.38&&t<27.60;
    if(t>8.38){
      // Move the existing paper in camera space while the tower camera takes over.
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
      loose.update(t);
    }
    fadeMaterial.opacity=t<9.18?1-reveal:ease(t,25.40,27.60);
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
