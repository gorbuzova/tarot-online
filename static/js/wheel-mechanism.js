import * as T from '../vendor/three/three.module.min.js';

const tau=Math.PI*2;
const ground=-2.69;
const radius=2.69;
const chance=i=>T.MathUtils.euclideanModulo(Math.sin(i*127.1+4.7)*43758.54,1);
export const wheelEvents={
  impact:10.72, launch:13.33, collide:14.42, socket:15.72, cabinet:19.1,
  spin:19.68, stops:[21.42,22.03,22.59], burst:23.42,
  wheelForms:26.05, wheelHolds:28.12, dissolve:28.83, title:32.13,
};
export const cabinetPosition=new T.Vector3(15.3,.15,-30.5);
const ease=(t,a,b)=>T.MathUtils.smoothstep(t,a,b);
const mix=T.MathUtils.lerp;
const clamp=(x,a,b)=>T.MathUtils.clamp(x,a,b);
const atLaunch=wheelEvents.launch;
const atSocket=wheelEvents.socket;

function toothedGeometry(teeth,outer,bore,thickness){
  const shape=new T.Shape();
  for(let i=0;i<teeth;i++){
    for(let j=0;j<4;j++){
      const angle=(i+[0,.23,.69,.92][j])*tau/teeth;
      const r=j===1||j===2?outer:outer*.897;
      const x=Math.cos(angle)*r,y=Math.sin(angle)*r;
      if(i+j===0)shape.moveTo(x,y);
      else shape.lineTo(x,y);
    }
  }
  shape.closePath();
  const hole=new T.Path();
  hole.absarc(0,0,bore,0,tau,true);
  shape.holes.push(hole);
  const g=new T.ExtrudeGeometry(shape,{depth:thickness,bevelEnabled:true,
    bevelSegments:1,bevelThickness:outer*.025,bevelSize:outer*.021,curveSegments:26,steps:1});
  return g.translate(0,0,-thickness*.5);
}

function workshopMesh(part,keep,g,m,x=0,y=0,z=0){
  const mesh=new T.Mesh(keep(g),m);
  mesh.position.set(x,y,z);
  part.add(mesh);
  return mesh;
}

const dots={
  1:[[0,0]],2:[[-1,-1],[1,1]],3:[[-1,-1],[0,0],[1,1]],
  4:[[-1,-1],[-1,1],[1,-1],[1,1]],
  5:[[-1,-1],[-1,1],[0,0],[1,-1],[1,1]],
  6:[[-1,-1],[-1,0],[-1,1],[1,-1],[1,0],[1,1]],
};

function diceFace(keep,value,body,pip){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=192;
  const ctx=canvas.getContext('2d');
  const sheen=ctx.createLinearGradient(0,0,180,190);
  sheen.addColorStop(0,body[0]); sheen.addColorStop(1,body[1]);
  ctx.fillStyle=sheen; ctx.fillRect(0,0,192,192);
  for(const [x,y] of dots[value]){
    const cx=96+x*48,cy=96+y*48;
    const dimple=ctx.createLinearGradient(cx-9,cy-12,cx+3,cy+13);
    dimple.addColorStop(0,'#24172e');dimple.addColorStop(.33,pip);dimple.addColorStop(1,'#fff0c1');
    ctx.fillStyle=dimple;ctx.beginPath();ctx.arc(cx,cy,14,0,tau);ctx.fill();
    ctx.strokeStyle='#eee2ff84';ctx.lineWidth=2;ctx.stroke();
  }
  const texture=keep(new T.CanvasTexture(canvas));
  texture.colorSpace=T.SRGBColorSpace;
  return texture;
}

// Subdivided box keeps six independently textured faces and gives the cube rounded edges.
function bevelCube(){
  const g=new T.BoxGeometry(1.48,1.48,1.48,12,12,12);
  const vertex=g.attributes.position;
  const p=new T.Vector3(),inside=new T.Vector3();
  for(let i=0;i<vertex.count;i++){
    p.fromBufferAttribute(vertex,i);
    inside.set(clamp(p.x,-.62,.62),clamp(p.y,-.62,.62),clamp(p.z,-.62,.62));
    p.sub(inside).normalize().multiplyScalar(.12).add(inside);
    vertex.setXYZ(i,p.x,p.y,p.z);
  }
  g.computeVertexNormals();
  return g;
}

export function makeMechanism(scene,keep,small,artwork){
  const world=new T.Group();
  scene.add(world);
  const mat=(color,metalness=.5,roughness=.34)=>keep(new T.MeshStandardMaterial({color,metalness,roughness}));
  const brass=mat(0xe68934,.67,.29),gilt=mat(0xfacb64,.45,.28),copper=mat(0xa74976),chrome=mat(0x739ab7,.68,.28);
  const enamel=mat(0x163758,.36,.33),stone=mat(0x273b58,.56,.63),velvet=mat(0x422440,.31,.52);
  const mesh=(part,geo,m,x,y,z)=>workshopMesh(part,keep,geo,m,x,y,z);
  const box=(part,w,h,d,m,x,y,z)=>mesh(part,new T.BoxGeometry(w,h,d),m,x,y,z);
  const ring=(part,r,t,m,x,y,z)=>mesh(part,new T.TorusGeometry(r,t,9,small?38:64),m,x,y,z);

  const room=new T.Group();
  world.add(room);
  const floor=mesh(room,new T.PlaneGeometry(125,155),stone,10,ground-.025,-33);
  floor.rotation.x=-Math.PI*.5;
  const beams=new T.InstancedMesh(keep(new T.BoxGeometry(.054,.034,1)),chrome,56);
  const columns=new T.InstancedMesh(keep(new T.BoxGeometry(.61,10,.78)),velvet,32);
  const dummy=new T.Object3D();
  for(let i=0;i<56;i++){
    const cross=i>=27;
    dummy.position.set(cross?10:-12+i*1.65,ground,cross?12-(i-27)*2.65:-28);
    dummy.rotation.y=cross?Math.PI/2:0;
    dummy.scale.set(1,1,cross?58:85);
    dummy.updateMatrix();
    beams.setMatrixAt(i,dummy.matrix);
  }
  for(let i=0;i<32;i++){
    dummy.position.set(i%2?-8:25,2,7-Math.floor(i/2)*4.5);
    dummy.rotation.y=.27;
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    columns.setMatrixAt(i,dummy.matrix);
  }
  room.add(beams,columns);
  for(let i=0;i<6;i++)ring(room,11+i*.09,.046,i%2?velvet:chrome,10,1.3,-43-i*1.12);

  const wheel=new T.Group();
  world.add(wheel);
  const pedestal=new T.Group();
  world.add(pedestal);
  box(pedestal,1.66,.51,1.65,velvet,0,ground+.28,-1.62);
  box(pedestal,.56,2.50,.49,enamel,0,ground+1.39,-1.83);
  const hub=mesh(pedestal,new T.CylinderGeometry(.33,.51,1.6,18),chrome,0,0,-1.76);
  hub.rotation.x=Math.PI*.5;
  mesh(wheel,toothedGeometry(44,radius,1.87,.53),brass);
  mesh(wheel,toothedGeometry(32,2.06,1.62,.32),gilt,0,0,.19);
  ring(wheel,2.36,.083,chrome,0,0,.285);
  ring(wheel,1.82,.050,gilt,0,0,.42);
  ring(wheel,.72,.07,copper,0,0,.36);
  const nave=mesh(wheel,new T.CylinderGeometry(.61,.70,.79,30),brass);
  nave.rotation.x=Math.PI*.5;
  const artworkCanvas=document.createElement('canvas');artworkCanvas.width=artworkCanvas.height=512;
  const ctx=artworkCanvas.getContext('2d');
  ctx.drawImage(artwork,130,467,505,505,0,0,512,512);
  const art=keep(new T.CanvasTexture(artworkCanvas)); art.colorSpace=T.SRGBColorSpace;
  const illustration=mesh(wheel,new T.CircleGeometry(2.42,64),
    keep(new T.MeshBasicMaterial({map:art,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2})),0,0,.50);
  illustration.renderOrder=5;
  for(let i=0;i<8;i++){
    const spoke=new T.Group();
    spoke.rotation.z=i*tau/8;
    wheel.add(spoke);
    box(spoke,.25,1.60,.29,i%2?chrome:gilt,0,1.19,.08);
    mesh(spoke,new T.OctahedronGeometry(.26),copper,0,1.66,.26).scale.y=1.6;
  }
  const dial=document.createElement('canvas');
  dial.width=dial.height=550;
  const face=dial.getContext('2d');
  const markings=['T','⚶','A','✦','R','⚗','O','✧'];
  face.textAlign='center';face.textBaseline='middle';face.font='bold 49px Georgia';face.fillStyle='#ffdc96';
  for(let i=0;i<8;i++){
    face.save();face.translate(275,275);face.rotate(i*tau/8);face.fillText(markings[i],0,-235);face.restore();
  }
  const enamelDial=keep(new T.CanvasTexture(dial));enamelDial.colorSpace=T.SRGBColorSpace;
  mesh(wheel,new T.PlaneGeometry(5.36,5.36),keep(new T.MeshBasicMaterial({
    map:enamelDial,transparent:true,depthWrite:false,
  })),0,0,.36);
  const rivets=new T.InstancedMesh(keep(new T.SphereGeometry(.049,6,6)),gilt,48);
  for(let i=0;i<48;i++){
    const angle=i*tau/48;
    dummy.position.set(Math.cos(angle)*2.42,Math.sin(angle)*2.42,.335);
    dummy.rotation.set(0,0,0);dummy.scale.setScalar(1);dummy.updateMatrix();
    rivets.setMatrixAt(i,dummy.matrix);
  }
  wheel.add(rivets);

  // The positions, falling pivots and camera all use the same bend in the track.
  const path=new T.CatmullRomCurve3([
    [6.15,ground,-1.05],[8.65,ground,-1.05],[10.9,ground,-2.1],
    [11.35,ground+.11,-4.55],[10.95,ground+.31,-7.55],[12.35,ground+.60,-10.05],
    [15.30,ground+.60,-13.1],
  ].map(p=>new T.Vector3(...p)));
  const dominoes=small?29:36;
  const dominoGroup=new T.Group();world.add(dominoGroup);
  const bodyGeometry=new T.BoxGeometry(1.08,1.76,.295,8,12,3);
  const attribute=bodyGeometry.attributes.position;
  const v=new T.Vector3(),core=new T.Vector3();
  for(let i=0;i<attribute.count;i++){
    v.fromBufferAttribute(attribute,i);
    core.set(clamp(v.x,-.477,.477),clamp(v.y,-.817,.817),clamp(v.z,-.0845,.0845));
    v.sub(core).normalize().multiplyScalar(.063).add(core);
    attribute.setXYZ(i,v.x,v.y+.915,v.z);
  }
  bodyGeometry.computeVertexNormals();
  const dominoBody=new T.InstancedMesh(keep(bodyGeometry),keep(new T.MeshStandardMaterial({
    color:0xffffff,roughness:.36,metalness:.22,
  })),dominoes);
  const dominoGeometry=keep(new T.SphereGeometry(1,8,6));
  const pips=new T.InstancedMesh(dominoGeometry,enamel,dominoes*26);
  const bars=new T.InstancedMesh(keep(new T.BoxGeometry(.82,.045,.02)),copper,dominoes*2);
  for(const inst of [dominoBody,pips,bars]){inst.frustumCulled=false;dominoGroup.add(inst);}
  const tileTint=new T.Color();
  const pipDummy=new T.Object3D(), pipMatrix=new T.Matrix4();
  const pieces=Array.from({length:dominoes},(_,i)=>{
    const u=i/(dominoes-1), point=path.getPointAt(u), tangent=path.getTangentAt(u);
    const angle=Math.atan2(tangent.x,tangent.z);
    tileTint.setHex([0xffdc9b,0xffcb87,0x88ccdc,0xc0e7e5][Math.floor(i/5)%4]);
    dominoBody.setColorAt(i,tileTint);
    return {point,angle,when:mix(wheelEvents.impact,atLaunch-.14,u)};
  });
  const risers=new T.InstancedMesh(keep(new T.BoxGeometry(1,1,1)),enamel,dominoes);
  for(let i=0;i<dominoes;i++){
    const {point,angle}=pieces[i];
    const h=.14+point.y-ground;
    dummy.position.set(point.x,ground+h*.5-.14,point.z);
    dummy.rotation.set(0,angle,0);dummy.scale.set(1.77,h,.62);dummy.updateMatrix();
    risers.setMatrixAt(i,dummy.matrix);
  }
  dominoGroup.add(risers);
  function animateDominoes(t){
    let dot=0,bar=0;
    for(let i=0;i<dominoes;i++){
      const {point,angle,when}=pieces[i];
      const fall=clamp((t-when)/.28,0,1);
      dummy.position.copy(point);
      dummy.rotation.set(1.35*fall*fall,angle,0,'YXZ');
      dummy.scale.setScalar(1);dummy.updateMatrix();
      dominoBody.setMatrixAt(i,dummy.matrix);
      for(const side of [-1,1]){
        pipDummy.position.set(0,.92,side*.153);
        pipDummy.scale.setScalar(1);pipDummy.updateMatrix();
        bars.setMatrixAt(bar++,pipMatrix.multiplyMatrices(dummy.matrix,pipDummy.matrix));
        for(let face=0;face<2;face++){
          for(const [x,y] of dots[1+(i*(face+1)+face*2)%6]){
            pipDummy.position.set(x*.224,.48+face*.89+y*.22,side*.148);
            pipDummy.scale.set(.088,.088,.025);pipDummy.updateMatrix();
            pips.setMatrixAt(dot++,pipMatrix.multiplyMatrices(dummy.matrix,pipDummy.matrix));
          }
        }
      }
    }
    pips.count=dot;
    for(const inst of [dominoBody,pips,bars])inst.instanceMatrix.needsUpdate=true;
  }
  animateDominoes(0);

  const launcher=new T.Group();
  launcher.position.set(15.3,ground+.73,-14.2);
  world.add(launcher);
  const arm=new T.Group();launcher.add(arm);
  box(arm,2.72,.23,3.54,brass,0,.02,-.58);
  box(arm,2.56,.075,2.70,enamel,0,.167,-.80);
  box(arm,1.08,.96,.20,copper,0,.48,1.30);
  mesh(launcher,new T.CylinderGeometry(.29,.29,2.9,22),chrome).rotation.z=Math.PI*.5;
  box(launcher,3.19,.43,2.90,stone,0,-.52,-.65);
  const diceGeometry=keep(bevelCube());
  const cubes=[['#2a9fa9','#093c6b'],['#dc4b70','#63166a']].map((palette,d)=>{
    const materials=[2,5,1,6,3,4].map(number=>keep(new T.MeshStandardMaterial({
      map:diceFace(keep,number,palette,d===0?'#abfff2':'#ffb6d7'),
      emissive:d===0?0x104862:0x792146,emissiveIntensity:.47,metalness:.26,roughness:.29,
    })));
    const die=new T.Mesh(diceGeometry,materials);
    world.add(die);
    return die;
  });
  const dieGate=new T.Group();
  dieGate.position.set(15.3,-1.47,-23.25);
  world.add(dieGate);
  const socketMat=mat(0xf7814a,.37,.31);
  const lampMat=keep(new T.MeshBasicMaterial({color:0x623453}));
  const gate=mesh(dieGate,toothedGeometry(30,1.97,.91,.39),socketMat);
  ring(dieGate,1.05,.08,lampMat,0,0,.23);
  ring(dieGate,1.69,.062,chrome,0,0,.21);
  box(dieGate,4.7,.28,1.92,enamel,0,-1.20,.26);
  const catchRod=mesh(dieGate,new T.CylinderGeometry(.16,.16,2.8,12),brass,0,.35,-.3);
  catchRod.rotation.z=Math.PI*.5;

  // The gear pitch follows tooth count. Alternating meshed gears receive the same tooth travel.
  const gears=[];
  function gear(part,x,y,z,teeth,phase,delay,finish){
    const r=teeth*.092;
    const bodyMat=finish?copper:brass;
    const body=new T.Group();
    body.position.set(x,y,z);
    part.add(body);
    mesh(body,toothedGeometry(teeth,r,r*.65,r*.23),bodyMat);
    ring(body,r*.81,r*.041,gilt,0,0,r*.136);
    ring(body,r*.65,r*.038,chrome,0,0,-r*.10);
    const collar=mesh(body,new T.CylinderGeometry(r*.24,r*.26,r*.57,20),finish?enamel:gilt);
    collar.rotation.x=Math.PI*.5;
    for(let i=0;i<6;i++){
      const spoke=new T.Group();spoke.rotation.z=i*tau/6;body.add(spoke);
      box(spoke,r*.24,r*.71,r*.16,finish?chrome:gilt,0,r*.43,0);
      mesh(spoke,new T.OctahedronGeometry(r*.074),bodyMat,0,r*.76,r*.17);
    }
    gears.push({body,teeth,phase,delay});
    return body;
  }
  const engine=new T.Group();world.add(engine);
  gear(engine,15.3,-1.2,-25.55,27,0,0,false);
  gear(engine,18.75,.65,-25.55,17,Math.PI*.53,.22,true);
  gear(engine,19.7,4.25,-25.55,26,.42,.40,false);
  gear(engine,14.6,3.08,-25.55,20,Math.PI*.48,.18,true);
  gear(engine,11.02,1.75,-25.55,23,.34,.34,false);
  gear(engine,11.19,-2.1,-28.02,23,Math.PI,.48,true);
  gear(engine,14.7,.50,-28.02,29,.12,.58,false);
  gear(engine,18.51,1.56,-28.02,15,Math.PI*.6,.71,true);
  gear(engine,15.3,1.50,-31.1,34,0,.84,false);
  gear(engine,11.43,3.26,-31.2,15,.8,.93,true);
  for(let i=0;i<8;i++){
    const strut=box(engine,.27,7.8,.33,i%2?enamel:velvet,10.3+i*1.38,1.37,-30.4-i*.19);
    strut.rotation.z=(i%2?.27:-.27);
  }
  const driveAxis=mesh(engine,new T.CylinderGeometry(.15,.15,5.85,18),chrome,18.15,.85,-27.9);
  driveAxis.rotation.x=Math.PI*.5;
  const driveArm=new T.Group();
  driveArm.position.set(18.45,1.0,-29.4);
  engine.add(driveArm);
  box(driveArm,.13,1.62,.16,gilt,0,-.74,0);
  mesh(driveArm,new T.SphereGeometry(.22,12,10),copper,0,-1.51,0);

  const contacts=[
    [wheelEvents.impact,6.12,-.91,-1.06,0xffcb76],
    [atLaunch,15.25,-1.18,-13.6,0xffdf8f],
    [wheelEvents.collide,15.3,1.27,-17.55,0xd3c8ff],
    [atSocket,15.3,-1.45,-23.07,0xffa557],
  ].map(([time,x,y,z,color])=>{
    const debris=new T.InstancedMesh(keep(new T.OctahedronGeometry(.045)),
      keep(new T.MeshBasicMaterial({color,transparent:true,depthWrite:false})),small?13:24);
    debris.frustumCulled=false;
    debris.position.set(x,y,z);
    world.add(debris);
    return {time,debris};
  });

  const limb=(t,start,end,a,b)=>mix(a,b,ease(t,start,end));
  let latestDomino=-1;
  return {update(t){
    const reveal=ease(t,8.25,9);
    world.visible=t>8.22&&t<26.4;
    if(!world.visible)return;
    const axle=clamp((t-9.26)/(wheelEvents.impact-9.26),0,1)**1.85;
    const hit=ease(t,wheelEvents.impact,11.25),travel=3.71*axle+.18*hit;
    wheel.position.set(travel,.16*Math.sin(axle*Math.PI)+.24*hit,-1.07-.43*hit);
    wheel.rotation.set(.02+hit*.24,-.12+reveal*.15+hit*.65,-1.52*ease(t,8.49,9.36)-travel/radius-hit*.21);
    wheel.scale.setScalar(mix(.84,1,reveal));
    illustration.material.opacity=1-ease(t,8.49,9.09);
    illustration.visible=illustration.material.opacity>0;
    wheel.visible=t<13.05;
    pedestal.visible=t<13.4;
    pedestal.rotation.z=.10*hit;
    dominoGroup.visible=t>9.37&&t<16.08;
    if(dominoGroup.visible&&(t>=wheelEvents.impact||latestDomino>=wheelEvents.impact)&&t!==latestDomino){
      animateDominoes(t);latestDomino=t;
    }
    launcher.visible=t>=11.5&&t<17.45;
    const kick=ease(t,atLaunch-.14,atLaunch+.12);
    arm.rotation.x=-kick*.73+(kick>0?Math.sin((t-atLaunch)*19)*.13*Math.exp(-Math.max(0,t-atLaunch)*5)*kick:0);
    for(let d=0;d<cubes.length;d++){
      const die=cubes[d],sign=d===0?-1:1;
      const impact=wheelEvents.collide;
      const first=clamp((t-atLaunch)/(impact-atLaunch),0,1);
      const second=clamp((t-impact)/(atSocket-impact),0,1);
      const arc=Math.sin(first*Math.PI*.72)*3.25;
      const x0=15.3-sign*.87;
      const xImpact=15.3-sign*.76;
      const flyX=d===0?15.3:10.7, flyZ=d===0?-23.30:-19.1,flyY=d===0?-1.40:ground+.73;
      die.visible=t>=12.62&&(d===0?t<atSocket+.17:t<17.19);
      if(t<=impact){
        die.position.set(mix(x0,xImpact,first)-sign*.65*Math.sin(first*Math.PI),-1.24+arc,-14.75-2.85*first);
      }else{
        const q=d===0?second:1-(1-second)**2;
        const hop=(d===0?1.36:.52)*Math.sin(second*Math.PI);
        const bounce=d===1?.49*Math.max(0,Math.sin((t-atSocket)*10))*Math.exp(-Math.max(0,t-atSocket)*4):0;
        die.position.set(mix(xImpact,flyX,q),mix(-1.24+3.25*Math.sin(Math.PI*.72),flyY,q)+hop+bounce,mix(-17.60,flyZ,q));
      }
      const spin=first*(5.2+d)+second*(5.1-d*.8);
      die.rotation.set(spin*1.46,spin*sign*.85,spin*.93+d*.20);
      die.scale.setScalar(d===0?1-.87*ease(t,atSocket-.12,atSocket+.16):1);
    }
    for(const {time,debris} of contacts){
      const age=t-time;
      debris.visible=age>=0&&age<.56;
      if(!debris.visible)continue;
      debris.material.opacity=1-ease(age,.13,.56);
      for(let i=0;i<debris.count;i++){
        const angle=i*2.399, seed=chance(i+18),reach=(.66+seed*3.4)*age;
        dummy.position.set(Math.cos(angle)*reach,Math.sin(angle)*reach+.42*age-age*age,
          (chance(i+53)-.36)*3.9*age);
        dummy.rotation.set(0,0,angle);
        dummy.scale.set(1.4+seed*3.3,.51,.73);
        dummy.updateMatrix();
        debris.setMatrixAt(i,dummy.matrix);
      }
      debris.instanceMatrix.needsUpdate=true;
    }
    dieGate.visible=t>=13.46&&t<20.9;
    const impulse=ease(t,atSocket,atSocket+.24);
    gate.rotation.z=.72*impulse;
    lampMat.color.setRGB(.28+impulse*.69,.075+impulse*.52,.17+impulse*.12);
    catchRod.rotation.z=Math.PI*.5+.53*impulse;
    engine.visible=t>=14.9&&t<23.9;
    if(engine.visible){
      engine.position.z=-6.55*ease(t,18.93,20.31);
      gears.forEach(({body,teeth,phase,delay},i)=>{
        const age=Math.max(0,t-atSocket-delay);
        const travel=age*.92+age*age*.31;
        body.rotation.z=phase+(i%2===0?1:-1)*travel*24/teeth;
      });
      driveArm.rotation.z=limb(t,wheelEvents.spin-.23,wheelEvents.spin+.12,0,-.69)
        +Math.sin(t*8)*.35*ease(t,wheelEvents.spin,wheelEvents.spin+.51);
    }
  }};
}

const shots=[
  [8.40, 0,.15,9.504, 0,0,-1],
  [9.18, 2.45,.62,6.52, .33,.21,-1.07],
  [9.81, -.93,-.11,5.34, 2.23,-.16,-1.15],
  [10.72, 4.33,.16,3.44, 5.59,-.84,-1.08],
  [11.27, 6.40,-1.07,1.60, 9.16,-1.18,-1.36],
  [11.99, 9.77,-.51,-.47, 11.10,-1.16,-4.33],
  [12.69, 12.97,-.98,-6.18, 11.77,-.89,-9.41],
  [13.32, 13.82,.11,-8.22, 14.54,-1.20,-13.63],
  [13.96, 12.42,1.21,-10.82, 15.18,1.13,-16.43],
  [14.42, 12.28,2.28,-13.63, 15.24,1.30,-17.60],
  [15.24, 14.48,.65,-17.15, 15.17,.03,-21.54],
  [15.85, 15.30,.46,-19.67, 15.37,-.46,-25.55],
  [16.61, 13.06,.29,-21.97, 15.31,.45,-26.23],
  [17.42, 16.38,1.87,-24.86, 17.9,1.37,-29.5],
  [18.40, 19.49,2.31,-25.50, 16.66,.81,-30.87],
  [19.25, 20.48,.76,-27.20, 17.10,.35,-30.62],
  [20.40, 17.83,.26,-21.17, 15.19,.37,-29.32],
  [21.54, 14.58,.65,-20.47, 15.0,.62,-29.02],
  [22.68, 15.40,.22,-20.18, 15.30,.40,-29.0],
  [23.38, 15.36,.25,-19.79, 15.28,.26,-28.92],
  [24.60, 13.38,.73,-20.85, 15.42,.17,-27.83],
  [25.60, 16.51,-.28,-20.40, 15.16,.22,-27.58],
  [26.70, 16.12,.84,-18.80, 15.29,.17,-27.53],
  [27.95, 15.34,.33,-16.37, 15.30,.28,-27.50],
  [29.29, 15.30,.33,-16.30, 15.30,.28,-27.50],
  [32.7, 15.30,.33,-16.30, 15.30,.28,-27.50],
];
const look=new T.Vector3();

export function mechanismCamera(camera,t){
  const end=shots.findIndex(key=>key[0]>t);
  const b=end<0?shots.length-1:Math.max(1,end);
  const before=shots[Math.max(0,b-2)],start=shots[b-1],stop=shots[b],after=shots[Math.min(shots.length-1,b+1)];
  const dt=stop[0]-start[0], k=clamp((t-start[0])/dt,0,1),k2=k*k,k3=k2*k;
  const sample=i=>{
    const v0=(stop[i]-before[i])*dt/(stop[0]-before[0]);
    const v1=(after[i]-start[i])*dt/(after[0]-start[0]);
    return (2*k3-3*k2+1)*start[i]+(k3-2*k2+k)*v0+(-2*k3+3*k2)*stop[i]+(k3-k2)*v1;
  };
  camera.position.set(sample(1),sample(2),sample(3));
  look.set(sample(4),sample(5),sample(6));
  const narrow=1-T.MathUtils.smoothstep(camera.aspect,.42,.77);
  camera.position.x+=(camera.position.x-look.x)*narrow*.28*ease(t,8.4,9.05);
  camera.position.z+=(camera.position.z-look.z)*narrow*(.255+.145*ease(t,8.4,9.05))*
    (1-.36*ease(t,9.02,9.85));
  camera.position.z+=narrow*(.72*ease(t,13.50,14.05)*(1-ease(t,14.65,15.20))
    +.82*ease(t,19.86,21.02)*(1-ease(t,23.40,24.22)));
  camera.lookAt(look);
  camera.rotateZ(.086*Math.sin((t-8.4)*2.21)*ease(t,8.4,9.7)*(1-ease(t,26.1,28.22)));
}
