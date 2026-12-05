import * as T from '../vendor/three/three.module.min.js';
import {asciiPass} from './wheel-ascii.js';
import {loadTitleFont} from './wheel-bubble.js';
import {FINAL_TITLE_DISTANCE,FINAL_TITLE_Y,makeFinalTitle,makeOpening,openingCamera} from './wheel-common.js';
import {makeFigures} from './lovers-figures.js';
import {makeStreams} from './lovers-streams.js';
import {makeCosmos,seed} from './lovers-cosmos.js';
import {makeButterflies,titleStart} from './lovers-butterflies.js';

const ease=(t,a,b)=>T.MathUtils.smoothstep(t,a,b);
const clamp=T.MathUtils.clamp;

function voyage(camera,t,raw=false,inspection=0){
  const narrow=1-ease(camera.aspect,.43,.85);
  const dive=ease(t,8.4,9.95)*(1-ease(t,10.17,11.5));
  const reveal=ease(t,10.0,12.12);
  const spiral=ease(t,10.71,12.46)*(1-ease(t,14.1,16.80));
  const touch=ease(t,15.12,18.10)*(1-ease(t,19.66,21.38));
  const bloom=ease(t,19.68,21.21)*(1-ease(t,22.31,24.32));
  const anatomy=raw&&!inspection?Math.sin((t-16.7)*1.65)*4.0*ease(t,16.01,17.04)*(1-ease(t,19.28,20.05)):0;
  const x=.126*(1-reveal)+dive*(-1.33+1.85*ease(t,8.80,10.06))
    +Math.sin((t-10.14)*1.17)*3.38*spiral+.65*touch+.73*bloom+anatomy;
  const y=.15+1.0*dive*Math.sin((t-8.42)*2.25)+.49*reveal
    +(1.70+Math.sin(t*1.46)*1.06)*spiral+.37*touch-.64*bloom;
  const z=T.MathUtils.lerp(9.504+2.7*narrow,15.27+7.82*narrow,reveal)
    -4.45*dive-2.73*spiral-4.03*touch-2.94*bloom;
  const angle=raw?inspection*touch:0;
  camera.position.set(x*Math.cos(angle)+z*Math.sin(angle),y,z*Math.cos(angle)-x*Math.sin(angle));
  camera.lookAt(dive*(.26+.84*ease(t,8.72,10.05))+Math.sin(t*.85)*.79*spiral,
    .14*spiral+.16*bloom-.36*touch+dive*.51*Math.cos((t-8.5)*2.09),dive*1.25);
  camera.rotateZ(.16*Math.sin((t-8.6)*2.19)*dive+.073*Math.sin((t-11)*.9)*spiral-.026*touch);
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
  const figures=makeFigures(scene,keep,compact);
  const space=makeCosmos(scene,keep,compact,figures);
  const streams=makeStreams(scene,keep,compact,figures);
  const butterflies=makeButterflies(scene,keep,compact,figures,space);
  const title=makeFinalTitle(camera,options.finalPhrase||'Выбирай сердцем.',24.04,false,false,0xff9ec6);
  const sourceCamera=new T.PerspectiveCamera(42,1,.1,100);
  const point=new T.Vector3(),projected=new T.Vector3();
  const viewAngle=new URLSearchParams(location.search).get('figure-view');
  const inspection=viewAngle==='front'?1.08:viewAngle==='opposite'?-1.08:0;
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
    if(t>8.4)voyage(camera,t,raw,inspection);
    figures.update(t,raw);
    streams.update(t,raw);
    space.update(t,camera,through,raw);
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
