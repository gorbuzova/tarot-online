import * as T from '../vendor/three/three.module.min.js';
import {ease,mix,seed} from './temperance-garden.js';

function leafGeo(){
  // Central fold and rolled sides give the young leaves depth in the ASCII pass.
  const stations=[[0,0,.0],[.13,.14,.12],[.36,.18,.27],[.63,.151,.30],[.85,.075,.22],[1,0,.08]];
  const positions=[],colors=[],index=[];
  stations.forEach(([u,w,y],i)=>{
    for(let j=0;j<3;j++){
      positions.push(u,y-(j===1?0:w*.39),w*(j-1));
      const green=(j===1?1.12:.83)*(1-.24*u);
      colors.push(green,green,green);
    }
    if(i===stations.length-1) return;
    for(let j=0;j<2;j++){
      const a=i*3+j,b=a+3;
      index.push(a,b,a+1,b,b+1,a+1);
    }
  });
  const result=new T.BufferGeometry();
  result.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  result.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  result.setIndex(index);
  result.computeVertexNormals();
  return result;
}

export function makeGrowth(world,keep,compact,streams){
  const plants=[];
  const point=new T.Vector3(),tangent=new T.Vector3();
  streams.forEach(({path,width,start,end},s)=>{
    const groups=s===0?(compact?27:38):(compact?13:24);
    for(let j=0;j<groups;j++){
      const u=(j+.37+seed(j*11+s)*.39)/groups;
      path.getPointAt(u,point);
      path.getTangentAt(u,tangent);
      for(const bank of [-1,1]){
        for(let k=0;k<(compact?2:3);k++){
          const r=j*31+s*163+bank*7+k*151;
          const d=(width+.16+k*.51+seed(r*3)*.51)*bank;
          const x=point.x+tangent.z*d+(seed(r*9)-.5)*.49;
          const z=point.z-tangent.x*d+(seed(r*8)-.5)*.69;
          const born=mix(start,end,u)+.13+k*.12+seed(r*17)*.13;
          const flowers=k===0&&seed(r+43)>.35;
          plants.push({x,z,born,height:.40+seed(r+79)**1.39*.96,heading:seed(r+8)*Math.PI*2,flowers,r});
        }
      }
    }
  });
  const leafMaterial=keep(new T.MeshStandardMaterial({color:0xffffff,vertexColors:true,
    roughness:.63,side:T.DoubleSide,emissive:0x365427,emissiveIntensity:.42}));
  const stalkMaterial=keep(new T.MeshStandardMaterial({color:0x9b9f4d,roughness:.7,emissive:0x443924,
    emissiveIntensity:.24}));
  const petals=keep(new T.MeshStandardMaterial({color:0xffffff,side:T.DoubleSide,roughness:.41,
    emissive:0x9e5221,emissiveIntensity:.28}));
  const flowers=plants.filter(plant=>plant.flowers);
  const blade=keep(leafGeo());
  const cane=keep(new T.CylinderGeometry(.026,.043,1,6));
  cane.translate(0,.5,0);
  const pod=keep(new T.IcosahedronGeometry(.15,0));
  const leaves=new T.InstancedMesh(blade,leafMaterial,plants.length*3);
  const stalks=new T.InstancedMesh(cane,stalkMaterial,plants.length);
  const blooms=new T.InstancedMesh(blade,petals,flowers.length*5);
  const pollen=new T.InstancedMesh(pod,petals,flowers.length);
  for(const instance of [leaves,stalks,blooms,pollen]){
    instance.frustumCulled=false;
    instance.instanceMatrix.setUsage(T.DynamicDrawUsage);
    world.add(instance);
  }
  const greens=[0xbede65,0x53a952,0x3c9f71,0x8bc65d,0x508e54].map(c=>new T.Color(c));
  const colors=[0xffd26f,0xf59278,0xffe2ad,0xd78de0].map(c=>new T.Color(c));
  const gold=new T.Color(0xffcc76);
  const dry=new T.Color(0x9a6f42), green=new T.Color(0xc8e66c),color=new T.Color();
  const temp=new T.Object3D();
  for(let i=0;i<plants.length;i++){
    const idx=Math.floor(seed(plants[i].r)*greens.length);
    for(let j=0;j<3;j++) leaves.setColorAt(i*3+j,greens[(idx+j)%greens.length]);
  }
  for(let i=0;i<flowers.length;i++){
    for(let j=0;j<5;j++) blooms.setColorAt(i*5+j,colors[Math.floor(seed(flowers[i].r+2)*colors.length)]);
    pollen.setColorAt(i,gold);
  }
  return t=>{
    plants.forEach(({x,z,born,height,heading,r},i)=>{
      const bloom=ease(t,born,born+.79),h=height*mix(.19,1,bloom);
      const wind=.11*Math.sin(t*2.7+heading);
      temp.position.set(x,.012,z);
      temp.rotation.set(wind*bloom,heading,wind*.84*bloom);
      const stemWidth=mix(seed(r)<.19?.47:0,1,bloom);
      temp.scale.set(stemWidth,h,stemWidth);
      temp.updateMatrix();
      stalks.setMatrixAt(i,temp.matrix);
      stalks.setColorAt(i,color.copy(dry).lerp(green,bloom));
      for(let j=0;j<3;j++){
        const open=ease(t,born+.12+j*.05,born+.77+j*.07);
        const length=(.41+seed(r*3+j)*.58)*open*(j===2?.76:1);
        temp.position.y=h*(.42+.22*j);
        temp.rotation.set(wind*.54,heading+j*2.38+wind,
          mix(1.0,.31,open)+.10*Math.sin(t*2.45+j+heading));
        temp.scale.set(length,length,length*(.73+.24*seed(r+15+j)));
        temp.updateMatrix();
        leaves.setMatrixAt(i*3+j,temp.matrix);
      }
    });
    flowers.forEach(({x,z,born,height,heading,r},i)=>{
      const open=ease(t,born+.47,born+1.12),h=height*mix(.19,1,ease(t,born,born+.79));
      const swaying=.044*Math.sin(t*2.7+heading)*h;
      const length=(.28+seed(r+61)*.25)*open;
      temp.position.set(x-h*swaying,.059+h,z+h*swaying);
      for(let j=0;j<5;j++){
        const spin=j/5*Math.PI*2+heading;
        temp.rotation.set(.20*Math.cos(spin),spin,mix(1.10,.24,open));
        temp.scale.set(length,length,length*1.38);
        temp.updateMatrix();
        blooms.setMatrixAt(i*5+j,temp.matrix);
      }
      temp.rotation.set(0,heading,0);
      temp.scale.setScalar(length*.80);
      temp.updateMatrix();
      pollen.setMatrixAt(i,temp.matrix);
    });
    for(const instance of [stalks,leaves,blooms,pollen]) instance.instanceMatrix.needsUpdate=true;
    stalks.instanceColor.needsUpdate=true;
  };
}
