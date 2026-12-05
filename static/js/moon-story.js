import * as T from '../vendor/three/three.module.min.js';
import {asciiPass} from './wheel-ascii.js';
import {loadTitleFont} from './wheel-bubble.js';
import {FINAL_TITLE_DISTANCE,FINAL_TITLE_Y,makeFinalTitle,makeOpening,openingCamera} from './wheel-common.js';
import {makeSea} from './moon-sea.js';
import {makeJellyField,makeMirrors} from './moon-depths.js';
import {makeEye,makeVortex} from './moon-eye.js';

const ease=(t,from,to)=>T.MathUtils.smoothstep(t,from,to);
const noise=i=>T.MathUtils.euclideanModulo(Math.sin(i*151.8+9)*30748.55,1);

// Position, pitch, yaw and roll are sampled together, so seeking exactly matches playback.
const journey=[
  [8.40, 0,.15,9.82, -.012,0,0],
  [9.44, -.28,-.43,8.1, .072,.015,-.028],
  [10.33, .50,-1.05,5.67, .065,-.028,.025],
  [11.26, -.28,-1.53,3.8, -.19,.04,-.045],
  [11.96, -.31,-3.12,2.51, -.3,.11,.14],
  [12.64, .19,-4.30,1.46, -.02,.09,.06],
  [13.66, -.83,-4.04,-1.4, .061,-.19,-.12],
  [14.68, .47,-4.61,-4.82, .14,.13,.16],
  [15.68, -.50,-4.45,-8.4, .07,-.04,-.18],
  [16.82, .96,-4.25,-11.8, .03,.19,.15],
  [17.90, -.89,-4.85,-15.58, .12,-.22,.28],
  [19.10, .50,-3.93,-19.05, -.042,.13,.75],
  [20.14, -.57,-4.01,-20.71, -.018,-.073,-.16],
  [21.37, .31,-4.26,-21.16, .014,.03,.044],
  [22.45, -.21,-4.11,-22.0, -.006,-.03,-.038],
  [23.49, .13,-4.19,-23.66, .006,.03,.036],
  [24.42, 0,-4.15,-28.62, .002,0,.09],
  [25.22, .17,-4.20,-35.25, .02,-.05,.82],
  [26.04, -.23,-3.94,-42.21, -.09,.085,1.43],
  [27.07, .27,-4.27,-49, .06,-.07,2.1],
  [28.0, .13,-4.13,-54.4, 0,.01,2.5],
  [29.65, 0,-4.15,-59.2, 0,0,2.9],
];

function followJourney(camera,t){
  const end=journey.findIndex(key=>key[0]>t);
  const b=end<0?journey.length-1:Math.max(1,end);
  const before=journey[Math.max(0,b-2)],start=journey[b-1],stop=journey[b],after=journey[Math.min(journey.length-1,b+1)];
  const dt=stop[0]-start[0], k=T.MathUtils.clamp((t-start[0])/dt,0,1);
  const k2=k*k,k3=k2*k;
  const sample=i=>{
    const v0=(stop[i]-before[i])*dt/(stop[0]-before[0]);
    const v1=(after[i]-start[i])*dt/(after[0]-start[0]);
    return (2*k3-3*k2+1)*start[i]+(k3-2*k2+k)*v0+(-2*k3+3*k2)*stop[i]+(k3-k2)*v1;
  };
  camera.position.set(sample(1),sample(2),sample(3));
  camera.rotation.set(sample(4),sample(5),sample(6),'YXZ');
}

export async function makeStory(host,imageUrl,options={}){
  await Promise.all([document.fonts.ready,loadTitleFont()]);
  const image=new Image();
  image.src=imageUrl;
  await image.decode();

  const compact=innerWidth<650, resources=[];
  const keep=resource=>(resources.push(resource),resource);
  const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
  renderer.setClearColor(0x010208);
  renderer.setPixelRatio(1);
  renderer.outputColorSpace=T.SRGBColorSpace;
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(42,1,.08,145);
  scene.add(camera);
  host.replaceChildren(renderer.domElement);
  const pass=asciiPass(renderer);
  const opening=makeOpening(scene,keep,image,compact);

  const sea=makeSea(scene,keep,compact);
  const jellies=makeJellyField(scene,keep,compact);
  const reflection=keep(new T.WebGLRenderTarget(compact?200:320,compact?152:216));
  const reflectionCamera=new T.PerspectiveCamera(53,reflection.width/reflection.height,.1,130);
  const mirrors=makeMirrors(scene,keep,compact,sea.lunar,{value:reflection.texture});
  const eye=makeEye(scene,keep,compact,sea.lunar);
  const vortex=makeVortex(scene,keep,compact,sea.lunar);
  const finalTitle=makeFinalTitle(camera,options.finalPhrase||'Не всё то, чем кажется.',29.38,false,false,0xc4e8ff);
  const sourceCamera=new T.PerspectiveCamera(42,1,.08,145);
  const sample=new T.Vector3(), inside=new T.Vector3();
  let w=1,h=1,coarse=false,lastReflection=-100,lastFrame=-1;

  function resize(){
    w=Math.max(1,host.clientWidth); h=Math.max(1,host.clientHeight);
    const ratio=Math.min(coarse?.60:1,1600/w,1000/h);
    renderer.setSize(Math.round(w*ratio),Math.round(h*ratio),false);
    camera.aspect=sourceCamera.aspect=w/h;
    camera.updateProjectionMatrix(); sourceCamera.updateProjectionMatrix();
    pass.resize(w,h,coarse,coarse?.60:.85);
    const plane=Math.tan(T.MathUtils.degToRad(21))*FINAL_TITLE_DISTANCE;
    finalTitle.setSources(i=>{
      const release=25.73+noise(i+55)*1.45;
      followJourney(sourceCamera,release);
      sourceCamera.updateMatrixWorld();
      // Use the position of a real shard visible through the pupil at its release time.
      for(let attempt=0;attempt<vortex.count;attempt++){
        vortex.sample((i+attempt*13)%vortex.count,release,sample);
        inside.copy(sample).project(sourceCamera);
        if(inside.z>0&&inside.z<1&&Math.abs(inside.x)<.94&&Math.abs(inside.y)<.91)break;
      }
      return new T.Vector4(
        T.MathUtils.clamp(inside.x,-.94,.94)*plane*camera.aspect+(noise(i+10)-.5)*.23,
        T.MathUtils.clamp(inside.y,-.91,.91)*plane-FINAL_TITLE_Y+(noise(i+22)-.5)*.23,
        (noise(i+73)-.5)*.65,release,
      );
    });
  }

  function reflectionView(t){
    // A single low-resolution portal view looks back into the water at a different angle.
    // No mirror is visible while capturing, so the target cannot sample itself.
    mirrors.group.visible=eye.group.visible=vortex.group.visible=false;
    jellies.update(t-2.7,.98,.30);
    reflectionCamera.position.set(-.65+Math.sin(t*.6),-4.23,1.73);
    reflectionCamera.lookAt(.35,-4.14,-8);
    renderer.setRenderTarget(reflection);
    renderer.render(scene,reflectionCamera);
    renderer.setRenderTarget(null);
    lastReflection=t;
  }

  resize();
  addEventListener('resize',resize);

  function render(t,raw=false){
    const narrow=camera.aspect<.8;
    const viewWidth=openingCamera(camera,t);
    opening.render(Math.min(t,8.39),narrow,viewWidth);
    const enter=ease(t,8.23,9.27), push=ease(t,8.11,9.18);
    opening.card.visible=opening.card.visible&&enter<1;
    opening.card.position.z+=push*4.06;
    // Keep the illustrated moon at the centre of the push-in as the paper grows.
    opening.card.position.y-=push*(narrow?3.29:3.58);
    opening.card.scale.multiplyScalar(1+push*.78);
    opening.faceMat.transparent=push>0;
    opening.faceMat.depthWrite=push===0;
    opening.faceMat.opacity=1-enter;
    opening.card.children[0].renderOrder=push>0?5:0;
    if(t>8.40)followJourney(camera,t);

    const dive=ease(t,11.25,12.41);
    const dream=ease(t,14.18,16.58);
    const hall=ease(t,15.08,17.35);
    const unwind=ease(t,17.60,20.44);
    const form=ease(t,19.16,21.08);
    const fill=ease(t,20.18,21.13);
    const open=ease(t,20.95,22.64)-.13*ease(t,22.79,22.97)+.13*ease(t,22.97,23.20);
    const dilation=ease(t,22.44,24.62);
    const light=enter*(1-ease(t,23.95,25.08))*(1-.66*fill);
    sea.update(t,light,dive,dream);
    if(t>=15.05&&t<21.23&&(Math.abs(t-lastReflection)>(coarse?.46:.24)||Math.abs(t-lastFrame)>.5)){
      reflectionView(t);
    }
    lastFrame=t;
    jellies.update(t,ease(t,11.38,12.39)*(1-ease(t,16.48,18.42)),dream);
    const eyeScale=T.MathUtils.clamp(camera.aspect/.99,.45,1);
    mirrors.update(t,hall,unwind,form,(1-ease(t,20.72,22.01))*ease(t,15.04,15.82),eyeScale);
    eye.group.scale.setScalar(eyeScale);
    eye.update(t,fill*(1-ease(t,24.20,24.78)),open,dilation);
    vortex.update(t,ease(t,23.47,24.66)*(1-ease(t,27.04,29.24)));
    finalTitle.render(t,25.73);
    pass.render(scene,camera,raw);
  }

  renderer.domElement.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    host.dispatchEvent(new CustomEvent('scene-error'));
  });
  return {
    render,
    reduceQuality(){
      coarse=true;
      reflection.setSize(160,108);
      resize();
    },
    dispose(){
      removeEventListener('resize',resize);
      opening.dispose(); finalTitle.dispose(); pass.dispose();
      resources.forEach(resource=>resource.dispose());
      renderer.dispose();
      host.replaceChildren();
    },
  };
}
