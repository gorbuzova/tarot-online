import * as T from '../vendor/three/three.module.min.js';
import {ease,makeKit} from './fool-world.js';

const mix=T.MathUtils.lerp;
const tau=Math.PI*2;
const vector=p=>new T.Vector3(...p);

function trajectory(){
  const points=[[0,-10,-44],[.7,-9.6,-47],[1.22,-7.2,-51],[1.92,-3.6,-56],
    [2.35,-4.5,-62],[2.43,-4.74,-67]].map(vector);
  for(let i=0;i<=12;i++){
    const a=i/12*tau;
    points.push(new T.Vector3(2.5+i*.38,1.52-6.15*Math.cos(a),-72-6.15*Math.sin(a)));
  }
  points.push(...[[7.25,-5.7,-80],[10.9,-8.6,-87],[11.68,-7.7,-94],
    [8.98,-3.1,-102],[3.6,1.05,-108],[.61,2.1,-115],[-.65,4.0,-123],[-.81,4.72,-129]].map(vector));
  const curve=new T.CatmullRomCurve3(points,false,'centripetal');
  curve.arcLengthDivisions=1200;
  curve.updateArcLengths();
  return curve;
}

function tube(points,segments,thickness,sides){
  return new T.TubeGeometry(new T.CatmullRomCurve3(points,false,'centripetal'),segments,thickness,sides,false);
}

export function makeTrack(scene,keep,compact){
  const {mesh,material}=makeKit(keep);
  const group=new T.Group();scene.add(group);
  const curve=trajectory();
  const segments=compact?210:326;
  const frames=curve.computeFrenetFrames(segments,false);
  const vertical=new T.Vector3(0,1,0);
  const useNormals=Math.abs(frames.normals[0].dot(vertical))>Math.abs(frames.binormals[0].dot(vertical));
  const ups=useNormals?frames.normals:frames.binormals;
  const sign=ups[0].dot(vertical)>0?1:-1;
  const localUp=new T.Vector3(), tangent=new T.Vector3(), cross=new T.Vector3(), target=new T.Vector3();
  function axes(at,up,right){
    const p=T.MathUtils.clamp(at,0,1)*segments, i=Math.floor(p);
    up.copy(ups[i]).lerp(ups[Math.min(i+1,segments)],p-i).multiplyScalar(sign).normalize();
    curve.getTangentAt(at,tangent);
    right.crossVectors(tangent,up).normalize();
    return up.crossVectors(right,tangent).normalize();
  }
  const metal=material(0xdd675c,{metalness:.39,roughness:.27,emissive:0x331523,emissiveIntensity:.42});
  const highlight=material(0xffbd70,{metalness:.32,roughness:.28,emissive:0x683b27,emissiveIntensity:.55});
  const teal=material(0x418fa3,{metalness:.35,roughness:.40,emissive:0x143942});
  const cream=material(0xffdaae,{metalness:.11,roughness:.60});
  const rails=[];
  for(const [offset,height,thickness,finish] of [
    [-.69,0,.108,metal],[.69,0,.108,metal],[-.69,.035,.057,highlight],[.69,.035,.057,highlight],
    [0,-.35,.107,teal],
  ]){
    const points=Array.from({length:segments+1},(_,i)=>{
      const u=i/segments;
      axes(u,localUp,cross);
      return curve.getPointAt(u).addScaledVector(cross,offset).addScaledVector(localUp,height);
    });
    const rail=mesh(group,tube(points,segments,thickness,8),finish);
    rails.push(rail);
  }

  const count=compact?130:189;
  const ties=new T.InstancedMesh(keep(new T.BoxGeometry(1,1,1)),keep(new T.MeshStandardMaterial({
    color:0xffffff,roughness:.43,metalness:.16,
  })),count);
  ties.frustumCulled=false;
  group.add(ties);
  const dummy=new T.Object3D(), tint=new T.Color(), frame=new T.Matrix4(), rot=new T.Quaternion();
  const reversed=new T.Vector3();
  const stations=Array.from({length:count},(_,i)=>{
    const u=i/(count-1), point=curve.getPointAt(u);
    axes(u,localUp,cross);
    frame.makeBasis(cross,localUp,reversed.copy(tangent).negate());
    const quaternion=new T.Quaternion().setFromRotationMatrix(frame);
    // The tiles nearest the rider begin as an actual run of stair treads in the same world.
    const origin=point.clone();
    if(u<.23){
      origin.x+=Math.sin(u*19)*.65;
      origin.y=Math.round(origin.y/.39)*.39;
      origin.z=Math.round(origin.z/.65)*.65;
    }else{
      origin.x+=Math.sin(i*1.6)*(1+u*5);
      origin.y+=Math.cos(i*.51)*2.1;
      origin.z+=Math.sin(i*.89)*2.0;
    }
    tint.setHex([0xffcc98,0xffd49d,0x68b6bd,0xef948d][Math.floor(i/4)%4]);
    ties.setColorAt(i,tint);
    return {u,point,origin,quaternion};
  });
  const supports=new T.Group();group.add(supports);
  for(let i=12;i<count-5;i+=compact?9:7){
    const {u,point}=stations[i];
    if(u>.22&&u<.55&&i%2===0)continue;
    const h=2+2.6*Math.abs(Math.sin(i*.63));
    const foot=point.clone().add(new T.Vector3(Math.sin(i)*1.6,-h,Math.cos(i)*.45));
    const middle=point.clone().lerp(foot,.5);
    const support=mesh(supports,new T.CylinderGeometry(.11,.18,point.distanceTo(foot),7),teal,middle.x,middle.y,middle.z);
    support.quaternion.setFromUnitVectors(vertical,target.copy(point).sub(foot).normalize());
    support.userData.station=u;
    const counter=mesh(supports,new T.DodecahedronGeometry(.39,0),cream,foot.x,foot.y,foot.z);
    counter.scale.y=1.36;counter.userData.station=u;
  }
  const arches=new T.Group();group.add(arches);
  for(const [u,accent] of [[.28,0xca749a],[.61,0xcc79a5],[.86,0x71bec5]]){
    const point=curve.getPointAt(u);
    axes(u,localUp,cross);
    const ring=mesh(arches,new T.TorusGeometry(2.65,.21,10,compact?42:66),material(accent,{
      metalness:.26,emissive:accent,emissiveIntensity:.18,
    }),point.x,point.y,point.z);
    ring.quaternion.setFromUnitVectors(reversed.set(0,0,1),tangent.clone());
    const halo=mesh(arches,new T.TorusGeometry(2.92,.053,7,48),highlight,point.x,point.y,point.z);
    halo.quaternion.copy(ring.quaternion);
    ring.userData.station=halo.userData.station=u;
  }
  const rideStart=16.95,rideEnd=24.05;
  const bank=new T.Quaternion();
  const end=curve.getPointAt(1);
  const endDirection=curve.getTangentAt(1);
  return {curve,end,endDirection,rideStart,rideEnd,update(t){
    group.visible=t>14.1&&t<28;
    if(!group.visible)return;
    const morph=ease(t,15.1,18.42);
    const reach=.043+.99*ease(t,15.53,20.44);
    for(const rail of rails){
      rail.visible=t>15.55;
      rail.geometry.setDrawRange(0,Math.floor(Math.min(1,reach)*segments)*8*6);
    }
    for(let i=0;i<count;i++){
      const {u,point,origin,quaternion}=stations[i];
      const reveal=u<.20?ease(t,14.01,14.62):ease(reach,u-.055,u+.035);
      const shape=ease(morph,u*.38,.59+u*.36);
      dummy.position.copy(origin).lerp(point,shape);
      dummy.rotation.set(0,Math.sin(i*.27)*.11*(1-shape),Math.sin(i*.21)*.22*(1-shape));
      dummy.quaternion.slerp(quaternion,shape);
      dummy.scale.set((1.96-shape*.14)*reveal,(.19-shape*.07)*reveal,
        (.61-shape*.38)*reveal);
      dummy.updateMatrix();
      ties.setMatrixAt(i,dummy.matrix);
    }
    ties.instanceMatrix.needsUpdate=true;
    for(const support of supports.children)support.visible=reach>support.userData.station+.024;
    for(const arch of arches.children)arch.visible=reach>arch.userData.station+.06;
  },pose(camera,t,compactView){
    const p=T.MathUtils.clamp((t-rideStart)/(rideEnd-rideStart),0,1);
    // Accelerate out of the steps, let the loop breathe, then build speed towards the end.
    const u=p-.075*Math.sin(tau*p)+.028*Math.sin(2*tau*p);
    axes(u,localUp,cross);
    curve.getPointAt(u,camera.position);
    camera.position.addScaledVector(localUp,compactView?.81:.73);
    const ahead=Math.min(1,u+.019);
    curve.getPointAt(ahead,target).addScaledVector(localUp,.39);
    if(u>.966)target.addScaledVector(endDirection,(u-.966)*90);
    camera.up.copy(localUp);
    camera.lookAt(target);
    bank.setFromAxisAngle(reversed.set(0,0,1),Math.sin(tau*u*2.7)*(compactView?.055:.12));
    camera.quaternion.multiply(bank);
  }};
}
