import * as T from '../vendor/three/three.module.min.js';
import {cabinetPosition,wheelEvents as events} from './wheel-mechanism.js';

const tau=Math.PI*2;
const ease=(t,a,b)=>T.MathUtils.smoothstep(t,a,b);
const noise=i=>T.MathUtils.euclideanModulo(Math.sin(i*127.1+4.7)*43758.5453,1);
const ground=-2.69;
const spinCenter=new T.Vector3(cabinetPosition.x,.34,cabinetPosition.z+2.86);

function coinFlights(count){
  const stride=count*3, timestep=1/48, frames=174;
  const now=new Float32Array(stride), velocity=new Float32Array(stride);
  const history=new Float32Array(stride*frames);
  const launch=Array.from({length:count},(_,i)=>(i/count)*1.48);
  for(let i=0;i<count;i++){
    const n=i*3;
    now[n]=cabinetPosition.x+(noise(i+31)-.5)*2.40;
    now[n+1]=cabinetPosition.y-1.89+noise(i+15)*.26;
    now[n+2]=cabinetPosition.z+1.94+(noise(i+12)-.5)*.51;
    velocity[n]=(noise(i+1)-.5)*11.8;
    velocity[n+1]=6.5+noise(i+9)*5.5;
    velocity[n+2]=2.5+noise(i+18)*3.11;
  }
  for(let frame=0;frame<frames;frame++){
    const t=frame*timestep;
    for(let i=0;i<count;i++){
      if(t<launch[i])continue;
      const a=i*3;
      velocity[a+1]-=10.8*timestep;
      for(let axis=0;axis<3;axis++)now[a+axis]+=velocity[a+axis]*timestep;
      if(now[a+1]<ground+.16){
        now[a+1]=ground+.16;
        velocity[a+1]=Math.abs(velocity[a+1])*.60;
        velocity[a]*=.71;
        velocity[a+2]*=.74;
      }
      for(let j=0;j<i;j++){
        if(t<launch[j])continue;
        const b=j*3,dx=now[a]-now[b],dy=now[a+1]-now[b+1],dz=now[a+2]-now[b+2];
        const ds=dx*dx+dy*dy+dz*dz;
        if(ds>.33*.33||ds<1e-6)continue;
        const dist=Math.sqrt(ds),x=dx/dist,y=dy/dist,z=dz/dist;
        const approach=(velocity[a]-velocity[b])*x+(velocity[a+1]-velocity[b+1])*y+(velocity[a+2]-velocity[b+2])*z;
        if(approach>=0)continue;
        const push=-approach*.73, gap=(.33-dist)*.49;
        velocity[a]+=x*push;velocity[b]-=x*push;
        velocity[a+1]+=y*push;velocity[b+1]-=y*push;
        velocity[a+2]+=z*push;velocity[b+2]-=z*push;
        now[a]+=x*gap;now[b]-=x*gap;
        now[a+1]+=y*gap;now[b+1]-=y*gap;
        now[a+2]+=z*gap;now[b+2]-=z*gap;
      }
    }
    history.set(now,frame*stride);
  }
  return {
    launch,
    sample(i,time,out){
      const step=T.MathUtils.clamp((time-events.burst)/timestep,0,frames-1);
      const frame=Math.floor(step),a=frame*stride+i*3,b=Math.min(frames-1,frame+1)*stride+i*3;
      const u=step-frame;
      return out.set(T.MathUtils.lerp(history[a],history[b],u),T.MathUtils.lerp(history[a+1],history[b+1],u),
        T.MathUtils.lerp(history[a+2],history[b+2],u));
    },
  };
}

function makeCloverGeometry(keep){
  const heart=new T.Shape();
  heart.moveTo(0,0);
  heart.bezierCurveTo(-.56,.36,-.46,.92,0,.65);
  heart.bezierCurveTo(.46,.92,.56,.36,0,0);
  const parts=[];
  for(let n=0;n<4;n++){
    const leaf=new T.ExtrudeGeometry(heart,{depth:.065,bevelEnabled:true,bevelThickness:.025,
      bevelSize:.025,bevelSegments:1,steps:1,curveSegments:8});
    leaf.rotateZ(n*Math.PI/2);
    parts.push(leaf);
  }
  const tube=new T.TubeGeometry(new T.CatmullRomCurve3([
    new T.Vector3(),new T.Vector3(.08,-.6,0),new T.Vector3(.4,-1,0),
  ]),8,.035,5,false);
  parts.push(tube.toNonIndexed());
  tube.dispose();
  const geometry=keep(new T.BufferGeometry());
  for(const name of ['position','normal','uv']){
    const data=new Float32Array(parts.reduce((sum,g)=>sum+g.attributes[name].array.length,0));
    let offset=0;
    for(const g of parts){
      const attribute=g.attributes[name].array;
      data.set(attribute,offset);
      offset+=attribute.length;
    }
    geometry.setAttribute(name,new T.BufferAttribute(data,parts[0].attributes[name].itemSize));
  }
  for(const part of parts)part.dispose();
  return geometry;
}

export function makeLuck(scene,keep,compact,gold,green){
  const coinCount=compact?99:210,cloverCount=compact?43:91;
  const wheelSteps=2*Math.ceil(coinCount/40)-1;
  const flights=coinFlights(coinCount);
  const dummy=new T.Object3D(), point=new T.Vector3(), tint=new T.Color();
  const coinGeo=keep(new T.CylinderGeometry(.25,.25,.075,24));coinGeo.rotateX(Math.PI/2);
  const rimGeo=keep(new T.TorusGeometry(.20,.022,5,24));rimGeo.translate(0,0,.045);
  const stampGeo=keep(new T.CylinderGeometry(.09,.09,.014,6));stampGeo.rotateX(Math.PI/2);stampGeo.translate(0,0,.05);
  const coinFade=new T.InstancedBufferAttribute(new Float32Array(coinCount),1);
  const coinMaterial=keep(gold.clone());
  coinMaterial.fog=false;
  coinMaterial.emissive.set(0x99601e);
  coinMaterial.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float coinFade; varying float vCoinFade;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nvCoinFade=coinFade;');
    shader.fragmentShader='varying float vCoinFade;\n'+shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
      float grain=fract(sin(dot(floor(gl_FragCoord.xy*.45),vec2(12.9898,78.233)))*43758.5453);
      if(grain<vCoinFade)discard;`);
  };
  const coinMeshes=[coinGeo,rimGeo,stampGeo].map(geometry=>{
    geometry.setAttribute('coinFade',coinFade);
    const mesh=new T.InstancedMesh(geometry,coinMaterial,coinCount);
    mesh.frustumCulled=false;
    scene.add(mesh);
    return mesh;
  });
  const foliage=keep(green.clone());
  foliage.fog=false;
  foliage.emissive.set(0x114316);
  const leaves=new T.InstancedMesh(makeCloverGeometry(keep),foliage,cloverCount);
  leaves.frustumCulled=false;
  scene.add(leaves);
  for(let i=0;i<cloverCount;i++){
    tint.setHSL(.28+noise(i+15)*.15,.66,.42+noise(i+6)*.27);
    leaves.setColorAt(i,tint);
  }
  const sparkGeo=keep(new T.BufferGeometry());
  const glints=new T.BufferAttribute(new Float32Array((compact?155:382)*3),3);
  sparkGeo.setAttribute('position',glints);
  const sparks=new T.Points(sparkGeo,keep(new T.PointsMaterial({color:0xffdd94,size:.087,
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,fog:false})));
  sparks.frustumCulled=false;
  scene.add(sparks);

  function circle(i,t,r,narrow,out){
    const theta=i+(t-events.wheelHolds)*-.69;
    const radius=r*(narrow?.77:1);
    return out.set(spinCenter.x+Math.cos(theta)*radius,spinCenter.y+Math.sin(theta)*radius,
      spinCenter.z+Math.cos(theta*.7)*.10);
  }
  function wheelCoin(i,t,narrow,out){
    let angle,r;
    if(i%5<=2){
      angle=Math.floor(i/5)*tau/Math.ceil(coinCount/5)+.047*(i%3);
      r=i%5===0?3.57:i%5===1?3.27:2.65;
    }else{
      const step=Math.floor(i/5);
      angle=(step%8)*tau/8;
      const station=Math.floor(step/8)*2+i%5-3;
      r=.45+station*2.60/wheelSteps;
    }
    return circle(angle,t,r,narrow,out);
  }
  function releaseTime(i){
    // Let sections of the spinning rim crumble into writing in succession.
    return events.dissolve+.89*noise(Math.floor(i/4)+32)+.33*noise(i+63);
  }
  function locateCoin(i,t,narrow,out){
    flights.sample(i,t,out);
    const age=t-events.burst-flights.launch[i];
    const swirl=ease(t,24.83,26.42);
    out.x+=Math.sin(age*3.1+i)*swirl*.78;
    out.y+=Math.cos(age*2.9+i)*swirl*.61;
    const form=ease(t,events.wheelForms,events.wheelHolds);
    return out.lerp(wheelCoin(i,t,narrow,point),form);
  }
  return {
    coinCount,releaseTime,locateCoin,
    update(t,narrow){
      const live=t>=events.burst&&t<30.7;
      for(const coin of coinMeshes)coin.visible=live;
      leaves.visible=sparks.visible=live;
      if(!live)return;
      const form=ease(t,events.wheelForms,events.wheelHolds);
      for(let i=0;i<coinCount;i++){
        const age=t-events.burst-flights.launch[i];
        const release=releaseTime(i);
        const crumble=ease(t,release,release+.47);
        const poseTime=Math.min(t,release+.05);
        locateCoin(i,poseTime,narrow,dummy.position);
        dummy.rotation.set(age*(3+noise(i)*5)*(1-form),i*.5+age*4*(1-form),age+i);
        const size=(age>0?1:0)*(.62+noise(i+4)*.83)*(1-form*.24)*(.75+.25*(1-crumble));
        dummy.scale.setScalar(size);
        dummy.updateMatrix();
        coinFade.setX(i,crumble);
        for(const mesh of coinMeshes)mesh.setMatrixAt(i,dummy.matrix);
      }
      for(const mesh of coinMeshes)mesh.instanceMatrix.needsUpdate=true;
      coinFade.needsUpdate=true;
      for(let i=0;i<cloverCount;i++){
        const age=t-events.burst-.34-i/cloverCount*.92;
        const angle=i*2.399+t*(1+noise(i)*.78),r=1.5+noise(i+3)*(narrow?3.7:6.35);
        const q=ease(age,0,1.42),crumble=ease(t,events.dissolve+noise(i+22)*.9,30.34);
        dummy.position.set(spinCenter.x+Math.cos(angle)*r*q,spinCenter.y+Math.sin(angle)*r*.69*q,
          spinCenter.z+noise(i+8)*5.3-1+(t-25)*.37);
        const theta=i*tau/cloverCount;
        dummy.position.lerp(circle(theta,t,i%4===0?1.06:3.88,narrow,point),form);
        dummy.rotation.set(Math.sin(t+i)*.79*(1-form),angle*.61*(1-form),angle*.5);
        const size=q*(1-crumble)*(.35+noise(i+2)*.35)*(1-form*.32);
        dummy.scale.setScalar(size);dummy.updateMatrix();
        leaves.setMatrixAt(i,dummy.matrix);
      }
      leaves.instanceMatrix.needsUpdate=true;
      for(let i=0;i<glints.count;i++){
        const angle=i*2.399+t*1.77,r=noise(i+4)*8.2*ease(t,events.burst,25.13),z=noise(i)*6;
        dummy.position.set(spinCenter.x+Math.cos(angle)*r,spinCenter.y+Math.sin(angle)*r*.82,spinCenter.z+z-1.8);
        const spoke=(i%8)*tau/8;
        const rim=i%3===0;
        dummy.position.lerp(circle(rim?i*.231:spoke,t,rim?3.53:noise(i+45)*3.25,narrow,point),form);
        glints.setXYZ(i,dummy.position.x,dummy.position.y,dummy.position.z);
      }
      glints.needsUpdate=true;
      sparks.material.opacity=(1-ease(t,events.dissolve,30.45))*.92;
    },
  };
}
