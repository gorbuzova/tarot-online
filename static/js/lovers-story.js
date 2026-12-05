import * as T from '../vendor/three/three.module.min.js';
import {asciiPass} from './wheel-ascii.js';
import {loadTitleFont} from './wheel-bubble.js';
import {FINAL_TITLE_DISTANCE,FINAL_TITLE_Y,makeFinalTitle,makeOpening,openingCamera} from './wheel-common.js';
import {makeHands} from './lovers-hands.js';
import {makeCosmos,seed} from './lovers-cosmos.js';
import {makeButterflies,titleStart} from './lovers-butterflies.js';

const ease=(t,a,b)=>T.MathUtils.smoothstep(t,a,b);
const clamp=T.MathUtils.clamp;

function voyage(camera,t){
  const narrow=1-ease(camera.aspect,.43,.85);
  const reveal=ease(t,8.4,10.38);
  const spiral=ease(t,10.43,12.76)*(1-ease(t,14.31,16.69));
  const touch=ease(t,15.78,18.55)*(1-ease(t,19.1,21.17));
  const bloom=ease(t,19.02,21.17)*(1-ease(t,22.17,24.21));
  const x=.14*(1-reveal)+Math.sin((t-10)*1.12)*2.37*spiral-.27*touch+.64*bloom;
  const y=.15+.69*reveal+(1.54+Math.sin(t*1.35)*.87)*spiral-.79*touch-.67*bloom;
  const z=T.MathUtils.lerp(9.504+2.7*narrow,13.78+10.25*narrow,reveal)-2.15*spiral-2.81*touch-2.22*bloom;
  camera.position.set(x,y,z);
  camera.lookAt(Math.sin(t*.85)*.61*spiral,.18*spiral+.16*bloom-.42*touch,0);
  camera.rotateZ(.09*Math.sin((t-11)*.85)*spiral-.023*touch);
}

export async function makeStory(host,imageUrl,options={}){
  await Promise.all([document.fonts.ready,loadTitleFont()]);
  const illustration=new Image();
  illustration.src=imageUrl;
  await illustration.decode();
  const compact=innerWidth<650, resources=[];
  const keep=resource=>(resources.push(resource),resource);
  const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
  renderer.setClearColor(0x010208);
  renderer.setPixelRatio(1);
  renderer.outputColorSpace=T.SRGBColorSpace;
  host.replaceChildren(renderer.domElement);
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,1,.1,100);
  scene.add(camera);
  const pass=asciiPass(renderer);
  const opening=makeOpening(scene,keep,illustration,compact);
  const hands=makeHands(scene,keep,compact);
  const space=makeCosmos(scene,keep,compact,hands);
  const butterflies=makeButterflies(scene,keep,compact,hands);
  const title=makeFinalTitle(camera,options.finalPhrase||'Выбирай сердцем.',24.48,false,false,0xff85b0);
  const sourceCamera=new T.PerspectiveCamera(42,1,.1,100);
  const point=new T.Vector3(),projected=new T.Vector3();
  let w=1,h=1,coarse=false;

  function resize(){
    w=Math.max(1,host.clientWidth);h=Math.max(1,host.clientHeight);
    const ratio=Math.min(coarse?.63:1,1600/w,1000/h);
    renderer.setSize(Math.round(w*ratio),Math.round(h*ratio),false);
    camera.aspect=sourceCamera.aspect=w/h;
    camera.updateProjectionMatrix();sourceCamera.updateProjectionMatrix();
    pass.resize(w,h,coarse,coarse?.63:1);
    const vertical=Math.tan(T.MathUtils.degToRad(21))*FINAL_TITLE_DISTANCE;
    const narrow=camera.aspect<.8;
    const sources=Array.from({length:butterflies.count},(_,i)=>{
      const release=butterflies.release(i);
      voyage(sourceCamera,release);sourceCamera.updateMatrixWorld();
      butterflies.sample(i,release,narrow,point);
      projected.copy(point).project(sourceCamera);
      return new T.Vector4(clamp(projected.x,-.94,.94)*vertical*camera.aspect,
        clamp(projected.y,-.92,.92)*vertical-FINAL_TITLE_Y,0,release);
    });
    title.setSources(i=>{
      const anchor=sources[i%sources.length],r=.13+seed(i+2)*.60,theta=seed(i+89)*Math.PI*2;
      return new T.Vector4(anchor.x+Math.cos(theta)*r,anchor.y+Math.sin(theta)*r,
        (seed(i+123)-.5)*.49,anchor.w);
    });
  }
  resize();
  addEventListener('resize',resize);

  function render(t,raw=false){
    const narrow=camera.aspect<.8;
    const view=openingCamera(camera,t);
    opening.render(Math.min(t,8.39),narrow,view);
    const through=ease(t,8.25,9.20),forward=ease(t,8.14,9.12);
    opening.card.visible=opening.card.visible&&through<1;
    opening.card.position.z+=forward*3.09;
    opening.card.scale.multiplyScalar(1+forward*.55);
    opening.faceMat.transparent=forward>0;
    opening.faceMat.depthWrite=forward===0;
    opening.faceMat.opacity=1-through;
    opening.card.children[0].renderOrder=forward>0?5:0;
    if(t>8.4)voyage(camera,t);
    hands.update(t);
    space.update(t,camera,through);
    butterflies.update(t,narrow);
    title.render(t,titleStart);
    pass.render(scene,camera,raw);
  }
  renderer.domElement.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    host.dispatchEvent(new CustomEvent('scene-error'));
  });
  return {
    render,
    reduceQuality(){coarse=true;resize();},
    dispose(){
      removeEventListener('resize',resize);
      opening.dispose();title.dispose();pass.dispose();
      resources.forEach(resource=>resource.dispose());
      renderer.dispose();
      host.replaceChildren();
    },
  };
}
