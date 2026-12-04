import * as T from '../vendor/three/three.module.min.js';

export const floorY=-4.25;
export const strikeTime=11.15;
export const glassImpact=15.45;
export const sproutRoot=new T.Vector3(.05,floorY,3.55);
const clamp=n=>Math.min(1,Math.max(0,n));
export const ease=(t,a,b)=>{const u=clamp((t-a)/(b-a));return u*u*(3-2*u);};
export const noise=n=>{const x=Math.sin(n*127.1+4.7)*43758.5453;return x-Math.floor(x);};

export function makeTowerWorld(scene,keep,small){
  const world=new T.Group();
  scene.add(world);
  const material=(color,roughness=.8)=>keep(new T.MeshStandardMaterial({color,roughness}));
  const lit=color=>keep(new T.MeshBasicMaterial({color}));
  const stone=material(0xffffff);
  const ore=material(0x687ea0);
  const crownMat=material(0xefb745,.35);
  const amber=lit(0xff8837);
  const rock=keep(new T.IcosahedronGeometry(1,0));
  const blockShape=new T.Shape();
  blockShape.moveTo(-.45,-.39);blockShape.lineTo(.38,-.46);blockShape.lineTo(.48,-.27);
  blockShape.lineTo(.43,.39);blockShape.lineTo(-.31,.46);blockShape.lineTo(-.48,.23);blockShape.closePath();
  const masonry=keep(new T.ExtrudeGeometry(blockShape,{depth:.65,bevelEnabled:true,bevelSegments:1,bevelSize:.06,bevelThickness:.06}));
  masonry.translate(0,0,-.325);
  function mesh(geometry,mat,parent=world){
    const object=new T.Mesh(geometry,mat);
    parent.add(object);
    return object;
  }
  const ground=mesh(keep(new T.CylinderGeometry(11,14,2.2,12)),material(0x272c3e));
  ground.position.set(0,floorY-1.08,-1);
  const cliff=mesh(keep(new T.CylinderGeometry(2.2,4.4,1.4,7)),ore);
  cliff.position.set(0,floorY+.38,0);
  const terrain=new T.InstancedMesh(rock,ore,small?62:110);
  world.add(terrain);
  const dummy=new T.Object3D();
  const crumbPositions=[];
  for(let i=0;i<terrain.count;i++){
    const angle=i*2.399;
    const radius=1.75+noise(i+31)*8;
    const scale=.17+noise(i+12)*.81;
    dummy.position.set(Math.cos(angle)*radius,floorY+.08+scale*.23,Math.sin(angle)*radius);
    if(dummy.position.distanceTo(sproutRoot)<1.02)dummy.position.x+=dummy.position.x<0?-.9:.9;
    dummy.rotation.set(i*.8,i*.21,i*.36);
    dummy.scale.set(scale*1.6,scale*.65,scale);
    dummy.updateMatrix();
    terrain.setMatrixAt(i,dummy.matrix);
    terrain.setColorAt(i,new T.Color().setHSL(.60+noise(i)*.08,.14,.37+noise(i+17)*.32));
    if(dummy.position.z>2&&dummy.position.z<6&&Math.abs(dummy.position.x)<3)crumbPositions.push(dummy.position.clone());
  }
  // Four independent masonry walls, with actual openings, arches, corner piers and cornices.
  const blocks=[];
  const windowLevels=[-.24,2.05];
  const addBlock=(side,x,y,depth,width,height,thickness,color,delay=0)=>{
    const yaw=side*Math.PI/2;
    const pos=new T.Vector3(x,y,depth).applyAxisAngle(T.Object3D.DEFAULT_UP,yaw);
    const seed=blocks.length;
    const fuse=strikeTime+.45+(3.9-y)*.34+noise(seed+39)*.66+delay;
    blocks.push({pos,yaw,scale:new T.Vector3(width,height,thickness),color,seed,fuse});
  };
  for(let face=0;face<4;face++){
    for(let row=0;row<20;row++){
      const y=-3.18+row*.36;
      const opening=windowLevels.find(level=>y>level-.54&&y<level+.56);
      for(let column=0;column<6;column++){
        const x=(column-2.5)*.49+(row%2-.5)*.11;
        if(opening!==undefined&&Math.abs(x)<.44)continue;
        const shade=.34+noise(face*200+row*6+column)*.22;
        addBlock(face,x,y,1.34,.49,.35,.59,new T.Color().setHSL(.62,.13,shade));
      }
    }
    for(const level of windowLevels){
      for(let i=0;i<9;i++){
        const angle=i/8*Math.PI;
        addBlock(face,Math.cos(angle)*.49,level+.34+Math.sin(angle)*.35,1.6,.24,.22,.46,new T.Color(0xa6a0ad));
      }
      addBlock(face,0,level-.60,1.61,1.08,.16,.60,new T.Color(0x878397));
      const recess=mesh(keep(new T.PlaneGeometry(.66,.93)),lit(0x100f27));
      recess.position.set(0,level,1.02).applyAxisAngle(T.Object3D.DEFAULT_UP,face*Math.PI/2);
      recess.rotation.y=face*Math.PI/2;
    }
    for(const y of [-3.34,-2.97,1.04,3.46,3.69]){
      for(let i=0;i<6;i++)addBlock(face,(i-2.5)*.55,y,1.49,.62,.18,.65,new T.Color(0x8984a2));
    }
    for(let i=0;i<4;i++)addBlock(face,(i-1.5)*.81,3.98,1.46,.60,.59,.65,new T.Color(0xb7a3a4));
  }
  const wall=new T.InstancedMesh(masonry,stone,blocks.length);
  wall.frustumCulled=false;
  world.add(wall);
  blocks.forEach(({color},i)=>wall.setColorAt(i,color));
  // The siege crown echoes the illustrated card and is knocked off by the bolt.
  const crown=new T.Group();
  world.add(crown);
  mesh(keep(new T.TorusGeometry(1.27,.14,8,36)),crownMat,crown).rotation.x=Math.PI/2;
  for(let i=0;i<8;i++){
    const gem=mesh(keep(new T.ConeGeometry(.27,.65,4)),crownMat,crown);
    gem.position.set(Math.cos(i*Math.PI/4)*1.25,.37,Math.sin(i*Math.PI/4)*1.25);
  }
  const cracks=new T.Group();
  world.add(cracks);
  const fissures=[];
  function lightningPath(points,width,mat,parent){
    const curve=new T.CurvePath();
    for(let i=1;i<points.length;i++)curve.add(new T.LineCurve3(points[i-1],points[i]));
    return mesh(keep(new T.TubeGeometry(curve,(points.length-1)*4,width,5,false)),mat,parent);
  }
  for(const side of [0,1,3]){
    const yaw=side*Math.PI/2;
    for(let branch=0;branch<5;branch++){
      const pts=[];
      const start=3.88-branch*.49;
      for(let i=0;i<=7;i++){
        const x=Math.sin(i*1.9+branch*1.1)*i*.12+(branch-2)*.24;
        pts.push(new T.Vector3(x,start-i*(.22+noise(branch+side)*.21),1.69).applyAxisAngle(T.Object3D.DEFAULT_UP,yaw));
      }
      for(let i=1;i<pts.length;i++){
        const slit=lightningPath([pts[i-1],pts[i]],.022+branch*.003,amber,cracks);
        fissures.push({slit,start:strikeTime+.08+branch*.24+i*.105});
      }
    }
  }
  const bolt=new T.Group();
  world.add(bolt);
  const plasma=lit(0xffb73c);
  const white=lit(0xfff8d3);
  const main=[new T.Vector3(7,9.4,-.8),new T.Vector3(4.2,6.45,.5),new T.Vector3(3.2,7.23,.7),
    new T.Vector3(2.45,5.25,1.1),new T.Vector3(1.58,5.88,1.4),new T.Vector3(.24,4.05,1.32)];
  lightningPath(main,.12,plasma,bolt);
  lightningPath(main,.062,white,bolt);
  for(let i=1;i<main.length-1;i++){
    for(const dir of [-1,1]){
      const p=main[i];
      lightningPath([p,p.clone().add(new T.Vector3(dir*.86,-.33,0)),
        p.clone().add(new T.Vector3(dir*1.5,.27,.25)),p.clone().add(new T.Vector3(dir*2.65,-.72,.45))],.034,white,bolt);
    }
  }
  const flash=new T.PointLight(0xffc957,0,40);
  flash.position.set(1,4,3);
  world.add(flash);
  const impactRock=mesh(masonry,material(0xb5a497));
  const impactStart=new T.Vector3(.48,2.35,1.44);
  const impactTarget=new T.Vector3();
  let heroIndex=0;
  let nearest=Infinity;
  blocks.forEach(({pos},i)=>{
    const distance=pos.distanceToSquared(impactStart);
    if(distance<nearest){nearest=distance;heroIndex=i;}
  });
  impactStart.copy(blocks[heroIndex].pos);
  const flying=new T.Vector3();
  function render(t,camera){
    for(let i=0;i<blocks.length;i++){
      const part=blocks[i];
      const age=Math.max(0,t-part.fuse);
      const seed=part.seed;
      const speed=.85+noise(seed+8)*2.8;
      const direction=Math.atan2(part.pos.z,part.pos.x)+(noise(seed+1)-.5)*1.8;
      const verticalSpeed=noise(seed+2)*2.4+.5;
      const landingY=floorY+.22;
      const contact=(verticalSpeed+Math.sqrt(verticalSpeed**2+10.6*(part.pos.y-landingY)))/5.3;
      const afterContact=Math.max(0,age-contact);
      const rebound=Math.max(0,afterContact*(1.55-afterContact*4.8));
      const drop=age<contact?part.pos.y+verticalSpeed*age-2.65*age*age:landingY+rebound;
      const distance=speed*(Math.min(age,contact)+.38*(1-Math.exp(-afterContact/.38)));
      dummy.position.set(part.pos.x+Math.cos(direction)*distance,drop,
        part.pos.z+Math.sin(direction)*distance);
      const spin=Math.min(age,contact)+.24*(1-Math.exp(-afterContact/.24));
      dummy.rotation.set(spin*(noise(seed+4)-.5)*5,part.yaw+spin*(noise(seed+5)-.5)*5,spin*(noise(seed+6)-.5)*5);
      dummy.scale.copy(part.scale);
      if(i===heroIndex&&t>=part.fuse)dummy.scale.setScalar(0);
      dummy.updateMatrix();
      wall.setMatrixAt(i,dummy.matrix);
    }
    wall.instanceMatrix.needsUpdate=true;
    const cap=Math.max(0,t-strikeTime);
    crown.visible=t<15.2;
    crown.position.set(-cap*1.5,4.1+cap*2.1-cap*cap*1.55,cap*.9);
    crown.rotation.set(cap*.7,cap,cap*1.7);
    bolt.visible=t>=strikeTime&&t<strikeTime+.29;
    flash.intensity=t>=strikeTime?155*Math.exp(-(t-strikeTime)*10):0;
    for(const {slit,start} of fissures)slit.visible=t>=start&&t<start+.85;
    const launch=blocks[heroIndex].fuse;
    impactRock.visible=t>=launch&&t<glassImpact+.08;
    if(impactRock.visible){
      camera.updateMatrixWorld();
      impactTarget.set(.09,.06,.65).unproject(camera);
      const u=ease(t,launch,glassImpact);
      flying.copy(impactStart).lerp(impactTarget,u*u);
      flying.y+=Math.sin(u*Math.PI)*.65;
      impactRock.position.copy(flying);
      impactRock.rotation.set(u*4,u*6,u*3);
      impactRock.scale.setScalar(.52+u*.36);
    }
  }
  return {world,render,crumbPositions,rock};
}
