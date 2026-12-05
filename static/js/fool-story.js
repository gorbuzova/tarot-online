import * as T from '../vendor/three/three.module.min.js';
import {asciiPass} from './wheel-ascii.js';
import {loadTitleFont} from './wheel-bubble.js';
import {FINAL_TITLE_DISTANCE,FINAL_TITLE_Y,makeFinalTitle,makeOpening,openingCamera} from './wheel-common.js';
import {ease,makeSkylands} from './fool-world.js';
import {makeTrack} from './fool-track.js';
import {finalPortal,makeDoors} from './fool-doors.js';

const finaleBegin=28.85, finaleEnd=32.22;
const range=T.MathUtils.clamp;
const noise=i=>T.MathUtils.euclideanModulo(Math.sin(i*153.7+9.34)*39453.51,1);
const keyframes=[
  // seconds, position, point of interest, roll
  [8.4, 0,.15,9.50, 0,0,0, 0],
  [9.24, -.13,.81,5.92, .16,-.71,-3.11, -.02],
  [10.20, .31,.57,1.26, -.08,-.77,-6.55, .03],
  [11.26, -.12,.46,-5.1, -.45,-2.14,-12.48, -.055],
  [12.13, .18,-2.46,-9.7, .41,-8.53,-18.14, .10],
  [13.07, .51,-7.74,-16.25, .09,-10.2,-24.12, .22],
  [14.18, -.08,-11.44,-25.35, -.33,-9.86,-33.18, -.20],
  [15.36, -.83,-10.84,-35.06, .38,-8.86,-48.04, -.105],
  [16.63, -.18,-9.35,-43.31, .53,-8.8,-47.13, 0],
  [16.95, 0,-9.33,-44, .55,-8.75,-47.75, 0],
  [24.05, -.81,5.44,-129.0, -.96,6.64,-137.13, 0],
  [24.77, -.66,6.27,-136.33, 1.5,7.13,-147.35, .09],
  [25.51, 1.09,7.61,-144.1, -.84,8.94,-154.9, -.095],
  [26.42, -.60,8.8,-151.11, -.85,7.55,-165.01, -.13],
  [27.42, -1.24,7.60,-158.27, finalPortal.x,finalPortal.y,-166.0, .047],
  [28.64, -.83,7.36,-166.4, -.82,8.35,-178.52, .015],
  [29.42, -.61,7.92,-173.90, -.79,8.25,-187.18, -.04],
  [30.31, -.85,8.23,-179.5, -.84,8.8,-191.98, .012],
  [32.65, -.84,8.40,-182.17, -.84,8.54,-196.02, 0],
];
const look=new T.Vector3();
function fly(camera,t){
  const index=keyframes.findIndex(key=>key[0]>t);
  const b=index<0?keyframes.length-1:Math.max(1,index);
  const before=keyframes[Math.max(0,b-2)],start=keyframes[b-1],end=keyframes[b];
  const next=keyframes[Math.min(keyframes.length-1,b+1)];
  const dt=end[0]-start[0], q=range((t-start[0])/dt,0,1),q2=q*q,q3=q2*q;
  const sample=i=>{
    const inVelocity=(end[i]-before[i])*dt/(end[0]-before[0]);
    const outVelocity=(next[i]-start[i])*dt/(next[0]-start[0]);
    return (2*q3-3*q2+1)*start[i]+(q3-2*q2+q)*inVelocity+(-2*q3+3*q2)*end[i]+(q3-q2)*outVelocity;
  };
  const narrow=1-ease(camera.aspect,.46,.84);
  camera.position.set(sample(1),sample(2),sample(3)+narrow*(2.7*(1-ease(t,8.42,9.29))));
  look.set(sample(4),sample(5),sample(6));
  camera.up.set(0,1,0);camera.lookAt(look);
  camera.rotateZ(sample(7)*(1-narrow*.32));
}

export async function makeStory(host,imageUrl,options={}){
  await Promise.all([document.fonts.ready,loadTitleFont()]);
  const illustration=new Image();illustration.src=imageUrl;await illustration.decode();
  const compact=innerWidth<650, resources=[];
  const keep=resource=>(resources.push(resource),resource);
  const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(1);
  renderer.setClearColor(0x010208);
  renderer.outputColorSpace=T.SRGBColorSpace;
  host.replaceChildren(renderer.domElement);
  const pass=asciiPass(renderer),scene=new T.Scene(),camera=new T.PerspectiveCamera(42,1,.1,255);
  scene.add(camera);
  scene.fog=new T.FogExp2(0xb97899,.017);
  const skyLight=new T.HemisphereLight(0xffe8c8,0x8966ae,2.45);
  const sun=new T.DirectionalLight(0xffdfaa,3.0);sun.position.set(-12,24,9);
  const rim=new T.DirectionalLight(0x88d6ff,2.15);rim.position.set(6,4,-12);
  scene.add(skyLight,sun,rim);
  const opening=makeOpening(scene,keep,illustration,compact);
  for(const child of opening.card.children)child.material.fog=false;
  const landscape=makeSkylands(scene,keep,compact);
  const track=makeTrack(scene,keep,compact);
  const doors=makeDoors(scene,keep,compact);
  const title=makeFinalTitle(camera,options.finalPhrase||'Всё только начинается.',finaleEnd,false,false,0xff92bf);
  const sourceCamera=new T.PerspectiveCamera(42,1,.1,255);
  const blendCamera=new T.PerspectiveCamera(42,1,.1,255);
  const particle=new T.Vector3(), screen=new T.Vector3();
  let coarse=false,w=1,h=1;

  function compose(view,t){
    if(t<16.07||t>25.11){fly(view,t);return;}
    if(t<track.rideStart){
      fly(view,t);
      track.pose(blendCamera,track.rideStart,view.aspect<.8);
      const mount=ease(t,16.07,track.rideStart);
      view.position.lerp(blendCamera.position,mount);
      view.quaternion.slerp(blendCamera.quaternion,mount);
      return;
    }
    track.pose(view,t,view.aspect<.8);
    if(t<=track.rideEnd)return;
    const glide=ease(t,track.rideEnd,25.11);
    // Continue in the direction of the last rail until the camera banks towards the doors.
    view.position.addScaledVector(track.endDirection,(t-track.rideEnd)*10.1);
    fly(blendCamera,t);
    view.position.lerp(blendCamera.position,glide);
    view.quaternion.slerp(blendCamera.quaternion,glide);
  }

  function resize(){
    w=Math.max(1,host.clientWidth);h=Math.max(1,host.clientHeight);
    const ratio=Math.min(coarse?.63:1,1600/w,1000/h);
    renderer.setSize(Math.round(w*ratio),Math.round(h*ratio),false);
    camera.aspect=sourceCamera.aspect=w/h;
    camera.updateProjectionMatrix();sourceCamera.updateProjectionMatrix();
    pass.resize(w,h,coarse,coarse?.62:1);
    const viewHeight=Math.tan(T.MathUtils.degToRad(21))*FINAL_TITLE_DISTANCE;
    title.setSources(i=>{
      const time=finaleBegin+noise(i+98)*1.23;
      fly(sourceCamera,time);sourceCamera.updateMatrixWorld();
      for(let n=0;n<doors.count;n++){
        doors.sample((i+n*17)%doors.count,time,particle);
        screen.copy(particle).project(sourceCamera);
        if(screen.z>0&&screen.z<1&&Math.abs(screen.x)<.95&&Math.abs(screen.y)<.90)break;
      }
      return new T.Vector4(range(screen.x,-.94,.94)*viewHeight*camera.aspect+(noise(i+22)-.5)*.31,
        range(screen.y,-.9,.9)*viewHeight-FINAL_TITLE_Y+(noise(i+41)-.5)*.37,
        (noise(i+53)-.5)*.50,time);
    });
  }
  resize();
  addEventListener('resize',resize);
  function render(t,raw=false){
    const narrow=camera.aspect<.8;
    const coaster=ease(t,15.92,16.98)*(1-ease(t,23.96,25.39));
    const fov=42+(narrow?13*coaster:0);
    if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix();}
    camera.up.set(0,1,0);
    const width=openingCamera(camera,t);
    opening.render(Math.min(t,8.39),narrow,width);
    const entry=ease(t,8.22,9.28),push=ease(t,8.11,9.10);
    if(t>8.4)compose(camera,t);
    opening.card.visible=opening.card.visible&&entry<1;
    opening.card.position.y+=push*1.65;
    opening.card.position.z+=push*3.15;
    opening.card.scale.multiplyScalar(1+push*.48);
    opening.faceMat.transparent=push>0;
    opening.faceMat.opacity=1-entry;
    opening.faceMat.depthWrite=push===0;
    opening.card.children[0].renderOrder=push>0?5:0;

    scene.fog.color.setRGB(.51-.21*ease(t,11,15),.31+.04*ease(t,20,25),.46+.15*ease(t,11,23));
    scene.fog.density=.012+.014*ease(t,12.3,16.5)+.16*ease(t,28.8,30.45);
    landscape.update(t,camera,entry);
    track.update(t);
    doors.update(t,narrow);
    title.render(t,finaleBegin);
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
