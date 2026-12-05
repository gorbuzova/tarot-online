// Story geometry and deterministic timeline. No randomness or tarot state is stored.
import * as T from '../vendor/three/three.module.min.js';
import {asciiPass} from './wheel-ascii.js';
import {loadTitleFont} from './wheel-bubble.js';
import {FINAL_TITLE_DISTANCE,FINAL_TITLE_Y,makeFinalTitle,makeOpening,openingCamera} from './wheel-common.js';
import {cabinetPosition,makeMechanism,mechanismCamera,wheelEvents as events} from './wheel-mechanism.js';
import {makeLuck} from './wheel-luck.js';
const clamp=x=>Math.min(1,Math.max(0,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
const ramp=(t,a,b)=>smooth((t-a)/(b-a));
const noise=n=>{const x=Math.sin(n*127.1+4.7)*43758.5453;return x-Math.floor(x);};
export async function makeStory(host,imageUrl,options={}) {
  await Promise.all([document.fonts.ready,loadTitleFont()]);
  const image=await new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=reject;i.src=imageUrl;});
  const small=innerWidth<650, resources=[];
  const keep=r=>(resources.push(r),r);
  const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(1);renderer.setClearColor(0x010208);renderer.outputColorSpace=T.SRGBColorSpace;
  host.replaceChildren(renderer.domElement);
  const pass=asciiPass(renderer),scene=new T.Scene(),camera=new T.PerspectiveCamera(42,1,.1,160);
  scene.add(camera);
  const ambient=new T.HemisphereLight(0xdce9ff,0x302039,2.4);scene.add(ambient);
  const key=new T.DirectionalLight(0xffe3b2,4.2);key.position.set(-4,6,8);scene.add(key);
  const fill=new T.DirectionalLight(0x8bcaff,2.8);fill.position.set(5,2,4);scene.add(fill);
  const glow=new T.PointLight(0xffac20,42,18);scene.add(glow);
  const strikeLight=new T.PointLight(0x84e7ee,0,13);scene.add(strikeLight);
  function mat(color,metal=.2,rough=.35){return keep(new T.MeshStandardMaterial({color,metalness:metal,roughness:rough,transparent:true}));}
  const gold=mat(0xffc33e,.72,.23),red=mat(0xb51d53,.4,.3),blue=mat(0x21449b,.4,.28),dark=mat(0x070b1a,.3,.3),cream=mat(0xfff0cc,.15,.3),green=mat(0x39df64,.3,.28);
  function mesh(geo,material,parent){const m=new T.Mesh(keep(geo),material);parent.add(m);return m;}
  function box(parent,w,h,d,x,y,z,material){const m=mesh(new T.BoxGeometry(w,h,d),material,parent);m.position.set(x,y,z);return m;}
  function rounded(w,h,r){const s=new T.Shape();s.moveTo(-w/2+r,-h/2);s.lineTo(w/2-r,-h/2);s.quadraticCurveTo(w/2,-h/2,w/2,-h/2+r);s.lineTo(w/2,h/2-r);s.quadraticCurveTo(w/2,h/2,w/2-r,h/2);s.lineTo(-w/2+r,h/2);s.quadraticCurveTo(-w/2,h/2,-w/2,h/2-r);s.lineTo(-w/2,-h/2+r);s.quadraticCurveTo(-w/2,-h/2,-w/2+r,-h/2);return s;}
  function solid(parent,w,h,d,r,material){const m=mesh(new T.ExtrudeGeometry(rounded(w,h,r),{depth:d,bevelEnabled:true,bevelSize:.08,bevelThickness:.08,bevelSegments:3,steps:1}),material,parent);return m;}
  const texture=canvas=>{const tex=keep(new T.CanvasTexture(canvas));tex.colorSpace=T.SRGBColorSpace;return tex;};

  const opening=makeOpening(scene,keep,image,small,(ctx,image,t)=>{
    // Rotate only the central wheel disk; retain the figures and the card frame.
    const angle=ramp(t,5.9,7.8)*(t-5.9)*.8;
    if(angle>0){
      // Small independent cloud/figure layers breathe while the central disk turns.
      for(const [x,y,width,height,phase] of [[45,65,255,325,0],[470,65,290,300,2]]){
        ctx.save();ctx.beginPath();ctx.rect(x/814*512,y/1437*904,width/814*512,height/1437*904);ctx.clip();
        ctx.translate(Math.sin(t*1.6+phase)*1.5,Math.cos(t*1.7+phase)*2.5);ctx.drawImage(image,0,0,512,904);ctx.restore();
      }
      const cx=383/814*512,cy=720/1437*904,r=225/814*512;
      ctx.save();ctx.translate(cx,cy);ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.clip();ctx.rotate(angle);ctx.drawImage(image,-cx,-cy,512,904);ctx.restore();}
  });
  const mechanism=makeMechanism(scene,keep,small,image);
  // Large filled retro cabinet, curved gold shell, recessed reels and payout tray.
  const machine=new T.Group();scene.add(machine);
  solid(machine,5.3,5.8,1.3,.55,gold).position.set(0,-.1,-.8);
  solid(machine,4.9,5.4,.15,.45,red).position.set(0,-.1,.55);
  solid(machine,4.4,2.7,.1,.25,gold).position.set(0,.35,.83);
  solid(machine,4.03,2.3,.12,.17,dark).position.set(0,.35,1.01);
  const reels=[];
  for(let j=0;j<3;j++){
    const group=new T.Group();machine.add(group);group.position.set((j-1)*1.3,.35,1.05);
    const body=mesh(new T.CylinderGeometry(.91,.91,1.12,40),cream,group);body.rotation.z=Math.PI/2;
    const rc=document.createElement('canvas');rc.width=256;rc.height=2048;const rctx=rc.getContext('2d');
    const digits=['7','2','5','3','7','9','1','4'];
    for(let k=0;k<8;k++){rctx.fillStyle=k%2?'#eadfc5':'#fff4d8';rctx.fillRect(0,k*256,256,256);rctx.fillStyle='#d92343';rctx.font='900 235px Arial, sans-serif';rctx.textAlign='center';rctx.textBaseline='middle';rctx.fillText(digits[k],128,k*256+135);}
    const tex=texture(rc);tex.wrapT=T.RepeatWrapping;tex.repeat.y=1/8;tex.offset.y=.875;
    const number=mesh(new T.PlaneGeometry(1.1,1.76),keep(new T.MeshBasicMaterial({map:tex})),group);number.position.z=.94;
    const trim=mat(0xffc33e,.55,.25);
    for(const y of [-.96,.96])box(group,1.20,.04,.06,0,y,1,trim);
    for(const x of [-.60,.60])box(group,.04,1.96,.06,x,0,1,trim);
    reels.push({group,tex,body,trim});
  }
  // The three windows stay unobstructed so the stopping 777 reads clearly.
  box(machine,3.8,.7,.25,0,-1.7,.95,blue);box(machine,3.2,.24,.8,0,-2.16,1.22,gold);
  box(machine,2.8,.1,.7,0,-2.04,1.3,dark);
  for(let n=0;n<11;n++){const bulb=mesh(new T.SphereGeometry(.09,10,8),keep(new T.MeshBasicMaterial({color:0xffe89b})),machine);bulb.position.set(-2.05+n*.41,2.15,1.02);}
  const badge=mesh(new T.TorusGeometry(.35,.07,8,40),gold,machine);badge.position.set(0,2.15,1.1);
  const shaft=mesh(new T.CylinderGeometry(.065,.065,1.7,12),gold,machine);shaft.position.set(2.96,.1,.2);shaft.rotation.z=-.24;
  const handle=mesh(new T.SphereGeometry(.27,24,16),red,machine);handle.position.set(3.15,.96,.2);
  for(const x of [-1.65,1.65])box(machine,.5,.5,1.3,x,-3.15,-.1,dark);

  const reverseCrank=mesh(new T.TorusGeometry(.61,.10,8,32),gold,machine);
  reverseCrank.position.set(2.48,.46,-.20);
  reverseCrank.rotation.y=Math.PI/2;
  for(let n=0;n<16;n++){
    const theta=n/16*Math.PI*2;
    box(reverseCrank,.13,.20,.19,blue,Math.cos(theta)*.62,Math.sin(theta)*.62,0).rotation.z=theta;
  }
  const luck=makeLuck(scene,keep,small,gold,green);
  const ending=makeFinalTitle(camera,options.finalPhrase||'Удача любит смелых.',events.title,small,true);
  const releaseCamera=new T.PerspectiveCamera(42,1,.1,160);
  const coinPosition=new T.Vector3(),projected=new T.Vector3();
  const coincidence=new T.Vector3(),lightOffset=new T.Vector3(2.3,1.2,2.4);
  let w=1,h=1,coarse=false;

  function resize(){
    w=Math.max(1,host.clientWidth);h=Math.max(1,host.clientHeight);
    const ratio=Math.min(coarse?.65:1,1600/w,1000/h);
    renderer.setSize(Math.round(w*ratio),Math.round(h*ratio),false);
    camera.aspect=releaseCamera.aspect=w/h;
    camera.updateProjectionMatrix();releaseCamera.updateProjectionMatrix();
    pass.resize(w,h,coarse,coarse?.62:.87);
    const halfHeight=Math.tan(T.MathUtils.degToRad(21))*FINAL_TITLE_DISTANCE;
    const sources=Array.from({length:luck.coinCount},(_,i)=>{
      const time=luck.releaseTime(i);
      mechanismCamera(releaseCamera,time);
      releaseCamera.updateMatrixWorld();
      luck.locateCoin(i,time,camera.aspect<.8,coinPosition);
      projected.copy(coinPosition).project(releaseCamera);
      return {x:T.MathUtils.clamp(projected.x,-.94,.94)*halfHeight*camera.aspect,
        y:T.MathUtils.clamp(projected.y,-.89,.89)*halfHeight-FINAL_TITLE_Y,time};
    });
    // Every glyph starts at the projection of an actual coin in that section of the wheel.
    ending.setSources(i=>{
      const source=sources[i%sources.length],r=.16+noise(i+9)*.26,angle=noise(i+64)*Math.PI*2;
      return new T.Vector4(source.x+Math.cos(angle)*r,source.y+Math.sin(angle)*r,
        (noise(i+94)-.5)*.51,source.time);
    });
  }

  function cabinet(t){
    machine.visible=t>=events.cabinet&&t<27.35;
    if(!machine.visible)return;
    const wind=ramp(t,24.71,27.35);
    const pull=ramp(t,events.cabinet,20.26);
    const handlePull=ramp(t,events.spin-.16,events.spin+.28)*(1-ramp(t,events.spin+.38,events.spin+.91));
    machine.position.copy(cabinetPosition).add(coincidence.set(Math.sin(wind*5)*wind*1.72,wind*.64,-(1-pull)*2.22-2.7*wind));
    machine.scale.setScalar(1-wind*.76);
    machine.rotation.set(wind*.40,.12*(1-ramp(t,20.4,22.09))+wind*2.7,-wind*.58);
    shaft.rotation.z=-.24-handlePull*.40;
    handle.position.set(3.15+handlePull*.39,.96-handlePull*.24,.20);
    reverseCrank.rotation.x=t*3.1*ramp(t,18.86,events.spin);
    for(let i=0;i<reels.length;i++){
      const stop=events.stops[i],age=t-stop,progress=clamp((t-events.spin)/(stop-events.spin));
      const reel=reels[i];
      reel.tex.offset.y=.875+(1-progress)**3*21;
      reel.body.rotation.x=(1-progress)*38;
      const accent=age>0&&age<.52?Math.sin(age/.52*Math.PI):0;
      reel.trim.emissive.set(0xffb33e);
      reel.trim.emissiveIntensity=accent*.96;
      reel.group.position.y=.35+(age>0&&age<.42?Math.sin(age*20)*.058:0);
    }
  }

  resize();
  addEventListener('resize',resize);
  function render(t,raw=false){
    const narrow=camera.aspect<.8;
    const viewWidth=openingCamera(camera,t);
    opening.render(Math.min(t,8.39),narrow,viewWidth);
    // Raise the paper to enter the centre of its printed wheel before the metal face takes over.
    const push=ramp(t,8.18,8.94),cross=ramp(t,8.26,9.12);
    opening.card.visible=opening.card.visible&&cross<1;
    opening.card.position.z+=push*3.33;
    opening.card.position.y+=push*.26;
    opening.card.scale.multiplyScalar(1+push*.43);
    opening.faceMat.transparent=push>0;
    opening.faceMat.depthWrite=push===0;
    opening.faceMat.opacity=1-cross;
    opening.card.children[0].renderOrder=push>0?5:0;
    if(t>8.40)mechanismCamera(camera,t);

    mechanism.update(t);
    cabinet(t);
    luck.update(t,narrow);
    ending.render(t,events.dissolve);
    scene.fog??=new T.FogExp2(0x04030e,0);
    scene.fog.density=ramp(t,8.22,8.95)*(.018+.26*ramp(t,24.6,26.8));
    key.position.copy(camera.position).add(lightOffset);
    fill.position.set(key.position.x-8,4,key.position.z-4);
    glow.position.copy(cabinetPosition).add(coincidence.set(0,0,4.0));
    glow.intensity=26+48*ramp(t,22.5,23.75);
    const diceHit=Math.max(0,1-Math.abs(t-events.collide)*7);
    const socketHit=Math.max(0,1-Math.abs(t-events.socket)*4);
    const tileHit=Math.max(0,1-Math.abs(t-events.impact)*6);
    strikeLight.position.set(tileHit>0?6.2:15.3,tileHit>0?-1.35:1.04,
      tileHit>0?-.75:diceHit>0?-16.59:-22.85);
    strikeLight.intensity=25*tileHit+42*diceHit+38*socketHit;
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
      opening.dispose();ending.dispose();pass.dispose();
      resources.forEach(resource=>resource.dispose());
      renderer.dispose();
      host.replaceChildren();
    },
  };
}
