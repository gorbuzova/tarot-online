// Story geometry and deterministic timeline. No randomness or tarot state is stored.
import * as T from '../vendor/three/three.module.min.js';
import {asciiPass,textTiles} from './wheel-ascii.js';
import {animatePaper} from './wheel-common.js';
const clamp=x=>Math.min(1,Math.max(0,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
const ramp=(t,a,b)=>smooth((t-a)/(b-a));
const noise=n=>{const x=Math.sin(n*127.1+4.7)*43758.5453;return x-Math.floor(x);};
export async function makeStory(host,imageUrl,options={}) {
  await document.fonts.ready;
  const image=await new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=reject;i.src=imageUrl;});
  const small=innerWidth<650, resources=[];
  const keep=r=>(resources.push(r),r);
  const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(1);renderer.setClearColor(0x010208);renderer.outputColorSpace=T.SRGBColorSpace;
  host.replaceChildren(renderer.domElement);
  const pass=asciiPass(renderer),scene=new T.Scene(),camera=new T.PerspectiveCamera(42,1,.1,100);
  const ambient=new T.HemisphereLight(0xdce9ff,0x302039,2.4);scene.add(ambient);
  const key=new T.DirectionalLight(0xffe3b2,4.2);key.position.set(-4,6,8);scene.add(key);
  const fill=new T.DirectionalLight(0x8bcaff,2.8);fill.position.set(5,2,4);scene.add(fill);
  const glow=new T.PointLight(0xffac20,35,22);glow.position.set(0,-1,5);scene.add(glow);
  function mat(color,metal=.2,rough=.35){return keep(new T.MeshStandardMaterial({color,metalness:metal,roughness:rough,transparent:true}));}
  const gold=mat(0xffc33e,.72,.23),red=mat(0xb51d53,.4,.3),blue=mat(0x21449b,.4,.28),dark=mat(0x070b1a,.3,.3),cream=mat(0xfff0cc,.15,.3),green=mat(0x39df64,.3,.28);
  function mesh(geo,material,parent){const m=new T.Mesh(keep(geo),material);parent.add(m);return m;}
  function box(parent,w,h,d,x,y,z,material){const m=mesh(new T.BoxGeometry(w,h,d),material,parent);m.position.set(x,y,z);return m;}
  function rounded(w,h,r){const s=new T.Shape();s.moveTo(-w/2+r,-h/2);s.lineTo(w/2-r,-h/2);s.quadraticCurveTo(w/2,-h/2,w/2,-h/2+r);s.lineTo(w/2,h/2-r);s.quadraticCurveTo(w/2,h/2,w/2-r,h/2);s.lineTo(-w/2+r,h/2);s.quadraticCurveTo(-w/2,h/2,-w/2,h/2-r);s.lineTo(-w/2,-h/2+r);s.quadraticCurveTo(-w/2,-h/2,-w/2+r,-h/2);return s;}
  function solid(parent,w,h,d,r,material){const m=mesh(new T.ExtrudeGeometry(rounded(w,h,r),{depth:d,bevelEnabled:true,bevelSize:.08,bevelThickness:.08,bevelSegments:3,steps:1}),material,parent);return m;}
  const texture=canvas=>{const tex=keep(new T.CanvasTexture(canvas));tex.colorSpace=T.SRGBColorSpace;return tex;};

  // Segmented paper, both sides deformed identically; normals follow the bend.
  const card=new T.Group();scene.add(card);
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=904;const ctx=canvas.getContext('2d');
  const frontTexture=texture(canvas);
  const backCanvas=document.createElement('canvas');backCanvas.width=512;backCanvas.height=904;
  const bc=backCanvas.getContext('2d');bc.fillStyle='#153786';bc.fillRect(0,0,512,904);bc.strokeStyle='#ffce5b';bc.lineWidth=15;bc.strokeRect(22,22,468,860);bc.lineWidth=4;
  for(let y=70;y<870;y+=80)for(let x=45;x<500;x+=70){bc.beginPath();bc.moveTo(x,y-20);bc.lineTo(x+20,y);bc.lineTo(x,y+20);bc.lineTo(x-20,y);bc.closePath();bc.stroke();}
  const backTexture=texture(backCanvas);
  const paperGeo=keep(new T.PlaneGeometry(3.55,6.27,40,64));const base=paperGeo.attributes.position.array.slice();
  const faceMat=keep(new T.MeshBasicMaterial({map:frontTexture,side:T.FrontSide}));
  const backMat=keep(new T.MeshBasicMaterial({map:backTexture,side:T.BackSide}));
  card.add(new T.Mesh(paperGeo,faceMat),new T.Mesh(paperGeo,backMat));
  function paintCard(t){
    ctx.filter="saturate(1.25) contrast(1.08) brightness(1.12)";
    ctx.drawImage(image,0,0,512,904);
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
    frontTexture.needsUpdate=true;
  }
  paintCard(0);
  // Wheel portal carries the expanding illustration into the machine shot.
  const portal=new T.Group();scene.add(portal);
  const diskCanvas=document.createElement('canvas');diskCanvas.width=diskCanvas.height=512;
  const dc=diskCanvas.getContext('2d');dc.beginPath();dc.arc(256,256,252,0,Math.PI*2);dc.clip();dc.drawImage(image,130,467,505,505,0,0,512,512);
  const disk=mesh(new T.CircleGeometry(2.5,96),keep(new T.MeshBasicMaterial({map:texture(diskCanvas),transparent:true})),portal);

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

  // Three instanced surfaces per coin: solid edge, front relief ring and reverse ring.
  const coinCount=small?85:150, dummy=new T.Object3D();
  const coinGeo=keep(new T.CylinderGeometry(.25,.25,.075,24));coinGeo.rotateX(Math.PI/2);
  const rimGeo=keep(new T.TorusGeometry(.20,.022,5,24));rimGeo.translate(0,0,.045);
  const stampGeo=keep(new T.CylinderGeometry(.09,.09,.014,6));stampGeo.rotateX(Math.PI/2);stampGeo.translate(0,0,.05);
  const coinFade=new T.InstancedBufferAttribute(new Float32Array(coinCount),1);
  const coinMaterial=keep(gold.clone());
  coinMaterial.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float coinFade; varying float vCoinFade;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nvCoinFade=coinFade;');
    shader.fragmentShader='varying float vCoinFade;\n'+shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
      float grain=fract(sin(dot(floor(gl_FragCoord.xy*.45),vec2(12.9898,78.233)))*43758.5453);
      if(grain<vCoinFade)discard;`);
  };
  const coinMeshes=[coinGeo,rimGeo,stampGeo].map(geo=>{
    geo.setAttribute('coinFade',coinFade);
    const mesh=new T.InstancedMesh(geo,coinMaterial,coinCount);
    mesh.frustumCulled=false;
    scene.add(mesh);
    return mesh;
  });

  // Four heart-shaped leaflets and a curved stem, merged into one instanced geometry.
  const heart=new T.Shape();heart.moveTo(0,0);heart.bezierCurveTo(-.56,.36,-.46,.92,0,.65);heart.bezierCurveTo(.46,.92,.56,.36,0,0);
  const parts=[];
  for(let n=0;n<4;n++){let geo=new T.ExtrudeGeometry(heart,{depth:.065,bevelEnabled:true,bevelThickness:.025,bevelSize:.025,bevelSegments:1,steps:1,curveSegments:8});if(geo.index)geo=geo.toNonIndexed();geo.rotateZ(n*Math.PI/2);parts.push(geo);}
  let stem=new T.TubeGeometry(new T.CatmullRomCurve3([new T.Vector3(0,0,0),new T.Vector3(.08,-.6,0),new T.Vector3(.4,-1,0)]),8,.035,5,false);if(stem.index)stem=stem.toNonIndexed();parts.push(stem);
  const merged=keep(new T.BufferGeometry());
  for(const name of ['position','normal','uv']){const length=parts.reduce((sum,g)=>sum+g.attributes[name].array.length,0);const data=new Float32Array(length);let off=0;for(const g of parts){data.set(g.attributes[name].array,off);off+=g.attributes[name].array.length;}merged.setAttribute(name,new T.BufferAttribute(data,parts[0].attributes[name].itemSize));}
  parts.forEach(g=>g.dispose());
  const cloverCount=small?38:70,clovers=new T.InstancedMesh(merged,green,cloverCount);clovers.frustumCulled=false;scene.add(clovers);
  const sparkCount=small?120:260, sparkGeo=keep(new T.BufferGeometry()),sparkPos=new Float32Array(sparkCount*3);
  sparkGeo.setAttribute('position',new T.BufferAttribute(sparkPos,3));
  const sparks=new T.Points(sparkGeo,keep(new T.PointsMaterial({color:0xffd574,size:.055,transparent:true})));scene.add(sparks);

  const intro=textTiles(small?['Сегодня вам','выпала','карта…']:['Сегодня вам','выпала карта…'],0xff415d),ending=textTiles((options.finalPhrase||'Удача любит смелых.').split(/ (?=смелых)/),0xffdf8d);scene.add(intro.mesh,ending.mesh);
  const finalePosition=new T.Vector3(0,.65,1);
  const coinPosition=new T.Vector3();
  const releaseCamera=new T.PerspectiveCamera(42,1,.1,100);
  const projectedCoin=new T.Vector3();
  let releases=[];
  function locateCoin(index,time,narrow,out){
    const age=time-11.65-index/coinCount*1.9;
    const vx=(noise(index+1)-.5)*(narrow?5.5:11);
    const vy=5+noise(index+9)*5;
    const vz=1+noise(index+18)*1.8;
    const swirl=ramp(time,13,16)*age;
    return out.set(vx*age+Math.sin(swirl+index)*swirl*.5,
      -1.7+vy*age-3.1*age*age,1+vz*age);
  }
  function prepareCoinReleases(){
    // Catch coins at different points on their original trajectories, before they exit the frame.
    const narrow=camera.aspect<.8;
    releaseCamera.aspect=camera.aspect;
    releaseCamera.updateProjectionMatrix();
    releases=Array.from({length:coinCount},(_,index)=>{
      const latest=14.9+noise(index+177)*1.4;
      const born=11.65+index/coinCount*1.9;
      for(let time=latest;time>=Math.max(13.5,born+.3);time-=.1){
        locateCoin(index,time,narrow,coinPosition);
        releaseCamera.position.set(Math.sin((time-8)*.7)*.45,.15,narrow?13.5:10.8);
        releaseCamera.lookAt(0,0,0);
        releaseCamera.updateMatrixWorld();
        projectedCoin.copy(coinPosition).project(releaseCamera);
        if(Math.abs(projectedCoin.x)<.77&&Math.abs(projectedCoin.y)<.73&&projectedCoin.z<1){
          return {time,point:coinPosition.clone()};
        }
      }
      return null;
    });
    // Each patch of light is released by a different coin, then follows its own path to a letter.
    const visible=releases.filter(Boolean);
    ending.setSources(i=>{
      const release=visible[i%visible.length];
      const angle=noise(i+73)*Math.PI*2;
      const radius=.20+.40*noise(i+201);
      const point=release ? release.point : locateCoin(i%coinCount,14,narrow,coinPosition);
      return new T.Vector4(point.x-finalePosition.x+Math.cos(angle)*radius,
        point.y-finalePosition.y+Math.sin(angle)*radius,point.z-finalePosition.z,release?.time??14);
    });
  }
  let w=1,h=1,lastPaint=-1,coarse=false,textMode=null;
  function resize(){
    w=host.clientWidth;h=host.clientHeight;
    const ratio=Math.min(1,1600/w,1000/h);
    renderer.setSize(Math.round(w*ratio),Math.round(h*ratio),false);
    camera.aspect=w/h;camera.updateProjectionMatrix();
    pass.resize(w,h,coarse);textMode=null;
    prepareCoinReleases();
  }
  resize();addEventListener('resize',resize);
  function render(t,raw=false){
    const narrow=camera.aspect<.8;
    // Authored camera path: card portrait, push through its wheel, then cabinet three-quarter.
    const camZ=narrow?13.5:10.8;
    camera.position.set(t>8&&t<17?Math.sin((t-8)*.7)*.45:0,.15,t<7?camZ:camZ-ramp(t,7,8)*2+ramp(t,8,9)*2);
    camera.lookAt(0,0,0);
    const viewWidth=2*Math.tan(T.MathUtils.degToRad(21))*camZ*camera.aspect;
    intro.mesh.visible=t<6;ending.mesh.visible=t>=13.5;
    intro.mesh.scale.setScalar(Math.min(1.25,viewWidth/(narrow?8.8:12)));ending.mesh.scale.setScalar(Math.min(1.1,viewWidth/(narrow?12:13.6)));
    const blink=ramp(t,.33,.40)*(1-ramp(t,.54,.62))+ramp(t,1.02,1.09)*(1-ramp(t,1.23,1.31));
    intro.mesh.material.uniforms.tint.value.setRGB(1-.76*blink,1-.76*blink,1-.76*blink).multiplyScalar(1-ramp(t,1.45,2.1)*.24);
    intro.scatter(ramp(t,1.8,5.9));
    ending.assemble(t,ending.mesh.scale.x);
    intro.mesh.position.z=-.6;ending.mesh.position.copy(finalePosition);

    card.visible=t>=1.9&&t<8.4;
    if(card.visible){
      animatePaper(card,paperGeo,base,t,narrow);
      if(Math.abs(t-lastPaint)>.035){paintCard(t);lastPaint=t;}
    }
    portal.visible=t>7.1&&t<9;
    portal.scale.setScalar(.2+ramp(t,7.1,8.4)*3.2);portal.position.z=1;disk.rotation.z=(t-7)*1.4;disk.material.opacity=1-ramp(t,8,8.8);
    machine.visible=t>=7.8&&t<17.5;
    const reveal=ramp(t,7.8,8.8),wind=ramp(t,13,17);
    machine.scale.setScalar(Math.max(.001,(narrow?.68:.91)*reveal*(1-wind*.72)));
    machine.position.set(Math.sin(wind*5)*wind*2,-.12+wind*1.5,-wind*4);
    machine.rotation.set(wind*.4,.26*(1-ramp(t,9,11))+wind*2.7,-wind*.55);
    for(let j=0;j<3;j++){
      const stop=10.1+j*.50, p=clamp((t-8)/(stop-8));
      reels[j].tex.offset.y=.875+Math.pow(1-p,3)*18;
      reels[j].body.rotation.x=(1-p)*40;
      const accent=t>stop&&t<stop+.45?Math.sin((t-stop)/.45*Math.PI):0;
      reels[j].trim.emissive.set(0xffb33e);reels[j].trim.emissiveIntensity=accent*.8;
      reels[j].group.position.y=.35+(t>stop&&t<stop+.4?Math.sin((t-stop)*20)*.055:0);
    }
    const triumph=ramp(t,11.1,11.65);glow.intensity=25+triumph*35;
    const closing=ramp(t,16.3,18);
    for(let n=0;n<coinCount;n++){
      const tau=t-11.65-n/(coinCount)*1.9;
      const live=tau>0&&t<18;
      const release=releases[n];
      const travelTime=release&&t>release.time
        ?release.time+.09*(1-Math.exp(-(t-release.time)/.09))
        :t;
      locateCoin(n,travelTime,narrow,dummy.position);
      dummy.rotation.set(tau*(3+noise(n)*5),n+tau*4,tau+n);
      const dissolve=release?ramp(t,release.time,release.time+.85):closing;
      coinFade.setX(n,dissolve);
      dummy.scale.setScalar(live?(1-.20*dissolve)*(.6+noise(n+4)*.9):0);
      dummy.updateMatrix();
      coinMeshes.forEach(m=>m.setMatrixAt(n,dummy.matrix));
    }
    coinFade.needsUpdate=true;
    coinMeshes.forEach(m=>{m.visible=t>11.65&&t<18;m.instanceMatrix.needsUpdate=true;});
    clovers.visible=t>=12&&t<18;
    for(let n=0;n<cloverCount;n++){
      const q=clamp((t-12-n/cloverCount*.85)/2),angle=n*2.399+t*(1+noise(n)*.8),r=1+noise(n+3)*(narrow?3:6);
      dummy.position.set(Math.cos(angle)*r*q,Math.sin(angle)*r*.75*q+Math.sin(t+n),noise(n+8)*6-1+(t-13)*.32);
      dummy.rotation.set(Math.sin(t+n)*.7,angle*.6,angle+.5);
      dummy.scale.setScalar(q*(1-closing)*(.35+noise(n+2)*.45));dummy.updateMatrix();clovers.setMatrixAt(n,dummy.matrix);
    }
    clovers.instanceMatrix.needsUpdate=true;
    sparks.visible=t>11&&t<18;
    for(let n=0;n<sparkCount;n++){const a=n*2.4+t*1.2,r=noise(n+4)*8*ramp(t,11,14);sparkPos[n*3]=Math.sin(a)*r;sparkPos[n*3+1]=Math.cos(a)*r*.7;sparkPos[n*3+2]=noise(n)*6;}
    sparkGeo.attributes.position.needsUpdate=true;sparks.material.opacity=(1-closing)*.8;
    const renderMode=t<3?1:t>=17?2:0;
    if(renderMode!==textMode){
      if(renderMode)pass.textQuality(w,h,renderMode);
      else pass.resize(w,h,coarse);
      textMode=renderMode;
    }
    pass.render(scene,camera,raw);
  }
  renderer.domElement.addEventListener('webglcontextlost',event=>{event.preventDefault();host.dispatchEvent(new CustomEvent('scene-error'));});
  return {render,resize,reduceQuality(){coarse=true;pass.resize(w,h,true);textMode=null;},dispose(){removeEventListener('resize',resize);resources.forEach(r=>r.dispose());intro.dispose();ending.dispose();pass.dispose();renderer.dispose();host.replaceChildren();}};
}
