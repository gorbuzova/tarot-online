import * as T from '../vendor/three/three.module.min.js';
import {ease,roadSample,settle} from './chariot-highway.js';

export const windColors=[0xfcb963,0x74c9ff];
const track=new T.Vector3(),forward=new T.Vector3();
export function distanceAt(t){
  const age=Math.max(0,Math.min(t,21.8)-8.4);
  return 8+2.25*age+.343*age*age;
}
export function cartPose(t,position){
  const balance=ease(t,settle,16.05);
  const twist=Math.sin((t-9.2)*4.41)+.29*Math.sin(t*7.07);
  const struggle=ease(t,9.33,10.96)*(1-balance);
  roadSample(distanceAt(t),track,forward);
  const slip=.89*twist*struggle;
  position.set(track.x+forward.z*slip,track.y+.038*Math.cos(t*22),track.z-forward.x*slip);
  return Math.atan2(forward.x,forward.z)+twist*.18*struggle;
}

export function makeChariot(world,keep,compact){
  const root=new T.Group();
  world.add(root);
  const bronze=keep(new T.MeshStandardMaterial({color:0xb97844,roughness:.36,metalness:.43,
    emissive:0x824517,emissiveIntensity:.31}));
  const bright=keep(new T.MeshStandardMaterial({color:0xf2d295,roughness:.31,metalness:.32,
    emissive:0x926633,emissiveIntensity:.30}));
  const hull=keep(new T.MeshStandardMaterial({color:0x426486,roughness:.55,metalness:.25,
    emissive:0x244565,emissiveIntensity:.37}));
  const tyre=keep(new T.MeshStandardMaterial({color:0x40516a,roughness:.66,
    emissive:0x2d3e61,emissiveIntensity:.39}));
  function add(parent,geo,mat,x=0,y=0,z=0){
    const object=new T.Mesh(keep(geo),mat);
    object.position.set(x,y,z);
    parent.add(object);
    return object;
  }
  function box(p,w,h,d,m,x,y,z){return add(p,new T.BoxGeometry(w,h,d),m,x,y,z);}
  function tube(p,points,r,m){
    const curve=new T.CatmullRomCurve3(points.map(v=>new T.Vector3(...v)));
    return add(p,new T.TubeGeometry(curve,22,r,6,false),m);
  }
  const shape=new T.Shape();
  shape.moveTo(-1.06,-1.23);shape.lineTo(-1.22,.62);
  shape.quadraticCurveTo(-.78,1.53,0,1.78);shape.quadraticCurveTo(.78,1.53,1.22,.62);
  shape.lineTo(1.06,-1.23);shape.quadraticCurveTo(0,-1.49,-1.06,-1.23);
  const floor=add(root,new T.ExtrudeGeometry(shape,{depth:.25,bevelEnabled:true,bevelSegments:2,
    bevelSize:.09,bevelThickness:.06,curveSegments:12}),hull,0,.84,0);
  floor.rotation.x=Math.PI/2;
  for(const s of [-1,1]){
    tube(root,[[s*1.03,1.03,-1.31],[s*1.29,1.31,-.42],[s*1.20,1.43,.68],
      [s*.76,1.36,1.42],[0,1.31,1.83]],.086,bright);
    tube(root,[[s*1.04,.89,-1.30],[s*1.24,1.01,-.30],[s*1.14,1.04,.70],[s*.65,.98,1.45]],.055,bronze);
    for(let i=0;i<5;i++){
      const z=-1.12+i*.49;
      box(root,.14,.40,.119,bronze,s*(1.12+.07*Math.sin(i*.7)),1.18,z);
    }
  }
  add(root,new T.SphereGeometry(.21,13,9),bright,0,1.40,1.76);
  const wheels=[];
  for(const [z,r] of [[-.76,.90],[1.04,.59]]){
    add(root,new T.CylinderGeometry(.104,.104,3.22,10),bronze,0,r,z).rotation.z=Math.PI/2;
    for(const s of [-1,1]){
      const group=new T.Group();
      group.position.set(s*1.42,r,z);
      group.rotation.y=Math.PI/2;
      root.add(group);
      const wheel=new T.Group();
      group.add(wheel);
      add(wheel,new T.TorusGeometry(r*.88,r*.115,9,compact?24:40),tyre);
      for(const sign of [-1,1]) add(wheel,new T.TorusGeometry(r*.86,.047,6,36),bright,0,0,sign*.096);
      add(wheel,new T.CylinderGeometry(r*.17,r*.21,.34,12),bronze).rotation.x=Math.PI/2;
      const spoke=keep(new T.BoxGeometry(.091,r*.73,.107));
      for(let j=0;j<10;j++){
        const a=j*Math.PI/5;
        const beam=new T.Mesh(spoke,j%2===0?bright:bronze);
        beam.position.set(-Math.sin(a)*r*.48,Math.cos(a)*r*.48,0);
        beam.rotation.z=a;
        wheel.add(beam);
      }
      wheels.push({wheel,r});
    }
  }

  const sails=windColors.map((color,i)=>{
    const side=i===0?-1:1;
    const rig=new T.Group();
    rig.position.set(side*.64,1.01,.12-i*.18);
    root.add(rig);
    const fabric=keep(new T.MeshStandardMaterial({color,roughness:.48,metalness:.09,side:T.DoubleSide,
      vertexColors:true,emissive:color,emissiveIntensity:.29}));
    const mast=add(rig,new T.CylinderGeometry(.044,.088,3.72,10),bronze,0,1.80,0);
    mast.rotation.z=side*-.082;
    add(rig,new T.SphereGeometry(.115,11,8),bright,side*.14,3.64,0);
    const segments=compact?15:24,across=12;
    const positions=new T.BufferAttribute(new Float32Array((segments+1)*(across+1)*3),3).setUsage(T.DynamicDrawUsage);
    const rgb=[],idx=[],tint=new T.Color();
    for(let j=0;j<=segments;j++){
      for(let k=0;k<=across;k++){
        tint.setScalar(.81+.19*Math.sin(Math.PI*k/across)+.13*Math.cos(j*.85+k*.55));
        rgb.push(tint.r,tint.g,tint.b);
        const a=j*(across+1)+k;
        if(j<segments&&k<across) idx.push(a,a+1,a+across+1,a+1,a+across+2,a+across+1);
      }
    }
    const geo=keep(new T.BufferGeometry());
    geo.setIndex(idx);
    geo.setAttribute('position',positions);
    geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    const cloth=new T.Mesh(geo,fabric);
    cloth.frustumCulled=false;
    rig.add(cloth);
    tube(rig,[[side*.04,.57,.02],[side*.66,.82,.16],[side*1.29,.99,.02]],.038,bright);
    return {rig,positions,geo,segments,across,side};
  });
  return t=>{
    const balance=ease(t,settle,16.05);
    const heading=cartPose(t,root.position);
    const gust=Math.sin((t-9.2)*4.41)*ease(t,9.33,10.96)*(1-balance);
    root.rotation.set(-.043+.018*Math.sin(t*14),heading,-.112*gust-.073*ease(t,16.0,16.9)*(1-ease(t,17.55,18.42)));
    wheels.forEach(({wheel,r})=>{wheel.rotation.z=distanceAt(t)/r;});
    for(const {rig,positions,geo,segments,across,side} of sails){
      rig.rotation.y=(side*.74+.15*Math.sin(t*6+side))*(1-balance)-.27*balance;
      rig.rotation.z=-side*.123;
      for(let j=0;j<=segments;j++){
        const h=j/segments;
        for(let k=0;k<=across;k++){
          const s=k/across,span=(1-h)*1.32+.045;
          const fold=Math.sin(s*Math.PI);
          const belly=(.26+.14*(1-balance)*Math.sin(t*7+side+h*5))*fold;
          const x=side*(.14*h+s*span);
          const y=.58+3.00*h+s*.32*(1-h);
          const z=belly+.09*Math.sin(t*12-h*9+s*4)*s*(1-.64*balance);
          positions.setXYZ(j*(across+1)+k,x,y,z);
        }
      }
      positions.needsUpdate=true;
      geo.computeVertexNormals();
    }
  };
}
