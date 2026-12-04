import * as T from '../vendor/three/three.module.min.js';
import {asciiPass,textTiles} from './wheel-ascii.js';
import {makeOpening,openingCamera} from './wheel-common.js';
import {makeGlass} from './tower-glass.js';
import {makeTowerWorld,ease,noise,floorY,glassImpact,sproutRoot} from './tower-world.js';
import {makeGarden} from './tower-garden.js';

export async function makeStory(host,imageUrl,options={}) {
  await document.fonts.ready;
  const image=await new Promise((resolve,reject)=>{
    const artwork=new Image();
    artwork.onload=()=>resolve(artwork);
    artwork.onerror=reject;
    artwork.src=imageUrl;
  });
  const small=innerWidth<650;
  const resources=[];
  const keep=resource=>(resources.push(resource),resource);
  const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(1);
  renderer.setClearColor(0x010208);
  renderer.outputColorSpace=T.SRGBColorSpace;
  host.replaceChildren(renderer.domElement);
  const pass=asciiPass(renderer);
  const glass=makeGlass(renderer,keep,noise);
  const scene=new T.Scene();
  const camera=new T.PerspectiveCamera(42,1,.1,100);
  scene.add(camera);
  scene.fog=new T.FogExp2(0x010208,0);
  const sky=new T.HemisphereLight(0xbcd8ff,0x353048,2.1);
  const side=new T.DirectionalLight(0x9dc6ff,4.1);
  side.position.set(-5,7,5);
  const dawn=new T.DirectionalLight(0xffcb70,0);
  dawn.position.set(1,4,-3);
  scene.add(sky,side,dawn);

  const opening=makeOpening(scene,keep,image,small);
  for(const sideOfPaper of opening.card.children)sideOfPaper.material.fog=false;
  const tower=makeTowerWorld(scene,keep,small);
  const garden=makeGarden(scene,keep,small,tower.rock);
  const clouds=new T.Group();
  scene.add(clouds);
  const cloudGeo=keep(new T.IcosahedronGeometry(1,2));
  const cloudMat=keep(new T.MeshStandardMaterial({color:0xffffff,roughness:1}));
  const cloudBank=new T.InstancedMesh(cloudGeo,cloudMat,small?47:76);
  clouds.add(cloudBank);
  const dummy=new T.Object3D();
  const cloudTint=new T.Color();
  for(let i=0;i<cloudBank.count;i++){
    const x=(noise(i+2)-.5)*39;
    const y=1.5+noise(i+13)*12;
    dummy.position.set(x,y,-9-noise(i+15)*13);
    dummy.rotation.z=(noise(i+31)-.5)*.51;
    const size=.85+noise(i+50)*2.1;
    dummy.scale.set(size*2.6,size*.42,size);
    dummy.updateMatrix();
    cloudBank.setMatrixAt(i,dummy.matrix);
    cloudBank.setColorAt(i,cloudTint.setHSL(.60+noise(i+77)*.11,.17,.11+noise(i+41)*.20));
  }
  const moon=keep(new T.MeshBasicMaterial({color:0xe9c690}));
  const distantLight=new T.Mesh(keep(new T.SphereGeometry(1.05,24,16)),moon);
  distantLight.position.set(-5.4,6.1,-13);
  clouds.add(distantLight);

  const phrase=options.finalPhrase||'Не бойся начать заново.';
  const ending=textTiles(phrase.split(/ (?=начать)/),0xffdf8d,24.45);
  ending.mesh.position.set(0,.60,-10);
  ending.mesh.material.depthTest=false;
  camera.add(ending.mesh);
  const gardenCamera=new T.PerspectiveCamera(42,1,.1,100);
  const sample=new T.Vector3(),screen=new T.Vector3();
  const look=new T.Vector3();
  let w=1,h=1,coarse=false,mode=null;

  function composeCamera(target,t){
    const narrow=target.aspect<.8;
    const width=openingCamera(target,t);
    if(t<=8.4)return width;
    const enter=ease(t,8.4,9.42);
    const rise=ease(t,9.25,11.38);
    const collapse=ease(t,11.55,15.10);
    const settle=ease(t,15.48,17.4);
    const approach=ease(t,17.04,20.18);
    const orbit=-.12+rise*.80-collapse*.46;
    const lightningFrame=ease(t,10.64,11.12)*(1-ease(t,11.42,12));
    const distance=(narrow?14:10.15)+rise*.85+collapse*.65+lightningFrame*.95;
    const stoneX=Math.sin(orbit)*distance;
    const stoneY=-2.9+rise*6.15-collapse*1.35;
    const stoneZ=Math.cos(orbit)*distance;
    target.position.lerp(sample.set(stoneX,stoneY,stoneZ),enter);
    look.set(lightningFrame*.38,(-.85+rise*2.95-collapse*1.37+lightningFrame*.63)*enter,0);
    const gardenDistance=narrow?9.96:9.15;
    target.position.lerp(sample.set(.42-approach*.55,floorY+2.42-approach*.46,gardenDistance-approach*1.55),settle);
    look.lerp(sample.set(.06,floorY+.72+approach*.66,sproutRoot.z),settle);
    const shake=Math.max(0,t-11.15);
    if(shake<.51&&t>=11.15){
      target.position.x+=Math.sin(shake*56)*.19*Math.exp(-shake*8);
      target.position.y+=Math.sin(shake*38)*.13*Math.exp(-shake*8);
    }
    target.lookAt(look);
    return width;
  }

  function resize(){
    w=Math.max(1,host.clientWidth);h=Math.max(1,host.clientHeight);
    const ratio=Math.min(1,1600/w,1000/h);
    renderer.setSize(Math.round(w*ratio),Math.round(h*ratio),false);
    camera.aspect=gardenCamera.aspect=w/h;
    camera.updateProjectionMatrix();gardenCamera.updateProjectionMatrix();
    glass.resize(w,h);
    pass.resize(w,h,coarse);
    mode=null;
    composeCamera(gardenCamera,20.38);
    gardenCamera.updateMatrixWorld();
    // Sample the illuminated pollen and scattered stones already present in the last shot.
    ending.setSources(i=>{
      if(i%5===0&&tower.crumbPositions.length){
        sample.copy(tower.crumbPositions[i%tower.crumbPositions.length]);
      }else{
        garden.pollenAt(i%84,20.38,sample);
      }
      screen.copy(sample).project(gardenCamera);
      const vertical=Math.tan(T.MathUtils.degToRad(21))*10;
      return new T.Vector4(
        T.MathUtils.clamp(screen.x,-.94,.94)*vertical*camera.aspect+(noise(i+90)-.5)*.24,
        T.MathUtils.clamp(screen.y,-.89,.89)*vertical-.60+(noise(i+58)-.5)*.24,
        (noise(i+29)-.5)*.58,20.22+noise(i+39)*.58,
      );
    });
  }
  resize();
  addEventListener('resize',resize);

  function render(t,raw=false){
    const narrow=camera.aspect<.8;
    const viewWidth=composeCamera(camera,t);
    opening.render(Math.min(t,8.39),narrow,viewWidth);
    // Fly along the lit masonry of the illustration while the same silhouette gains depth.
    const dive=ease(t,8.08,9.37);
    const blend=ease(t,8.33,9.34);
    opening.card.visible=opening.card.visible&&blend<1;
    if(t>8.08){
      opening.card.position.z+=dive*4.8;
      opening.card.position.y-=dive*.66;
      opening.card.scale.multiplyScalar(1+dive*.84);
      opening.faceMat.transparent=true;
      opening.faceMat.depthWrite=false;
      opening.faceMat.opacity=1-blend;
      opening.card.renderOrder=5;
    }else{
      opening.faceMat.opacity=1;
      opening.faceMat.transparent=false;
      opening.faceMat.depthWrite=true;
    }
    const worldVisible=t>=8.33&&t<24.15;
    tower.world.visible=clouds.visible=worldVisible;
    if(worldVisible){
      const night=ease(t,8.30,9.22);
      const morning=ease(t,16.0,19.5);
      sky.intensity=2.1*night;
      side.intensity=(4.1-1.6*morning)*night;
      dawn.intensity=morning*4.7;
      clouds.position.x=(t-9)*.13;
      clouds.position.y=morning*.72;
      scene.fog.density=.019+.19*ease(t,20.38,23.72);
      tower.render(t,camera);
    }
    garden.render(t);
    ending.mesh.visible=t>=20.22;
    const titleWidth=2*Math.tan(T.MathUtils.degToRad(21))*10*camera.aspect;
    ending.mesh.scale.setScalar(Math.min(1.14,titleWidth/(narrow?11.8:12.3)));
    ending.assemble(t,ending.mesh.scale.x);

    const renderMode=t<3?1:t>=20.75?2:0;
    if(renderMode!==mode){
      if(renderMode)pass.textQuality(w,h,renderMode);
      else pass.resize(w,h,coarse);
      mode=renderMode;
    }
    const shatter=t>=glassImpact&&t<glassImpact+1.85;
    pass.render(scene,camera,raw,shatter?glass.target:null);
    if(shatter)glass.render(t-glassImpact);
  }
  renderer.domElement.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    host.dispatchEvent(new CustomEvent('scene-error'));
  });
  return {
    render,
    reduceQuality(){coarse=true;pass.resize(w,h,true);mode=null;},
    dispose(){
      removeEventListener('resize',resize);
      opening.dispose();ending.dispose();pass.dispose();
      resources.forEach(resource=>resource.dispose());
      renderer.dispose();
      host.replaceChildren();
    },
  };
}
