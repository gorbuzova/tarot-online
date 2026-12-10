import * as T from '../vendor/three/three.module.min.js';
import {ease,mix,seed,tiltStart} from './temperance-garden.js';

function ribbon(keep,segments,across){
  const n=(segments+1)*(across+1);
  const geo=keep(new T.BufferGeometry());
  const pos=new T.BufferAttribute(new Float32Array(n*3),3).setUsage(T.DynamicDrawUsage);
  const uv=[],index=[];
  for(let i=0;i<=segments;i++){
    for(let j=0;j<=across;j++){
      const k=i*(across+1)+j;
      uv.push(j/across,i/segments);
      if(i<segments&&j<across) index.push(k,k+across+1,k+1,k+1,k+across+1,k+across+2);
    }
  }
  geo.setAttribute('position',pos);
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(index);
  return {geo,pos,segments,across};
}

function waterMaterial(keep,stream){
  return keep(new T.ShaderMaterial({
    side:T.DoubleSide,transparent:stream,depthWrite:!stream,
    uniforms:{time:{value:0},front:{value:0},opacity:{value:1},fall:{value:stream?1:0}},
    vertexShader:`varying vec2 tex;void main(){tex=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 tex;uniform float time,front,opacity,fall;
      void main(){
        float edge=abs(tex.x-.5)*2.;
        float tip=front+.021-.036*edge*edge+.006*sin(tex.x*23.+time*7.);
        if(fall<.5&&front<1.0&&tex.y>tip)discard;
        float along=tex.y*mix(107.,34.,fall)-time*mix(12.,22.,fall);
        float braid=sin(tex.x*29.+sin(along*.37)*1.12)*.44;
        float riffle=sin(along+sin(tex.x*16.+time*3.)*.47)*.5+.5;
        float foam=pow(riffle,8.)*.75+pow(max(0.,sin(along*.58+tex.x*13.)),13.)*.31;
        float rim=smoothstep(.76,.96,edge);
        float crest=(1.-smoothstep(.0,.040,abs(tex.y-tip)))*(1.-fall);
        vec3 low=mix(vec3(.062,.42,.52),vec3(.07,.31,.47),edge*.72);
        vec3 lit=mix(low,vec3(.83,1.,.91),clamp(foam*.70+rim*.19+braid*.21+crest*.46,0.,1.));
        float alpha=mix(1.,(.65+foam*.27)*(1.-smoothstep(.84,1.,edge)*.8),fall);
        gl_FragColor=vec4(lit,opacity*alpha);
      }`
  }));
}

export function makeWater(world,keep,compact,garden,streams){
  const p=new T.Vector3(),next=new T.Vector3(),side=new T.Vector3();
  const viewingPlane=new T.Vector3(-.51,.2,1);
  const from=new T.Vector3(),to=new T.Vector3(),scratch=new T.Vector3();
  const dropsGeo=keep(new T.IcosahedronGeometry(1,0));
  const dropMat=keep(new T.MeshStandardMaterial({color:0x91e7e1,metalness:.27,roughness:.25,
    emissive:0x447885,emissiveIntensity:.54}));
  const dummy=new T.Object3D();
  function drop(mesh,i,x,y,z,r,stretch=1){
    dummy.position.set(x,y,z);
    dummy.scale.set(r,r*stretch,r*.92);
    dummy.updateMatrix();
    mesh.setMatrixAt(i,dummy.matrix);
  }
  const channels=streams.map(({path,width,start,end})=>{
    const surface=ribbon(keep,compact?52:92,compact?4:6);
    for(let i=0;i<=surface.segments;i++){
      const u=i/surface.segments;
      path.getPointAt(u,p);
      path.getTangentAt(u,side);
      side.set(side.z,0,-side.x);
      const spread=width*(.91+.115*Math.sin(i*.55)+.09*Math.sin(i*.21))*(.67+.33*Math.sin(u*Math.PI*.82+.5));
      for(let j=0;j<=surface.across;j++){
        const x=j/surface.across*2-1;
        const k=i*(surface.across+1)+j;
        surface.pos.setXYZ(k,p.x+side.x*x*spread,p.y+.009*Math.sin(i*.42+j)-.018*x*x,p.z+side.z*x*spread);
      }
    }
    surface.pos.needsUpdate=true;
    surface.geo.computeBoundingSphere();
    const material=waterMaterial(keep,false),water=new T.Mesh(surface.geo,material);
    water.position.y=start===streams[0].start?.018:0;
    world.add(water);
    return {water,material,start,end};
  });

  // The first overflow runs into several short fractures and loses brightness as it sinks.
  const fissureMat=keep(new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,
    uniforms:{time:{value:0},strength:{value:0}},
    vertexShader:'varying vec2 tex;void main(){tex=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 tex;uniform float strength,time;
      void main(){
        float thin=1.-smoothstep(.21,.50,abs(tex.x-.5));
        float runoff=pow(.5+.5*sin(tex.y*32.-time*8.),5.);
        vec3 rock=vec3(.17,.105,.12),wet=vec3(.16,.57,.61);
        float seep=strength*(1.-smoothstep(.45,1.,tex.y))*(.29+.72*runoff);
        gl_FragColor=vec4(mix(rock,wet,seep),thin*.88);
      }`
  }));
  const cracks=[
    [[-7.82,1.89],[-8.49,1.49],[-8.78,.26],[-9.73,-.16]],
    [[-7.82,1.89],[-7.42,1.03],[-7.63,.07],[-6.88,-.87]],
    [[-7.82,1.89],[-8.09,2.72],[-8.81,3.07],[-9.22,4.15]],
    [[-8.78,.26],[-8.49,-.30],[-8.79,-1.06]],
    [[-7.42,1.03],[-6.88,.80],[-6.52,.23]],
  ];
  for(const [n,nodes] of cracks.entries()){
    const ground=ribbon(keep,18,3);
    const path=new T.CatmullRomCurve3(nodes.map(([x,z])=>new T.Vector3(x,.022,z)));
    for(let i=0;i<=ground.segments;i++){
      const u=i/ground.segments;
      path.getPointAt(u,p);
      path.getTangentAt(u,side);
      for(let j=0;j<=ground.across;j++){
        const offset=(j/ground.across-.5)*(n<3?.29:.16)*(1-.88*u)*(.75+.25*Math.sin(i*1.85));
        ground.pos.setXYZ(i*(ground.across+1)+j,p.x+side.z*offset,p.y,p.z-side.x*offset);
      }
    }
    ground.geo.computeBoundingSphere();
    world.add(new T.Mesh(ground.geo,fissureMat));
  }

  const pours=[0,1].map(i=>{
    const surface=ribbon(keep,compact?28:48,compact?5:8);
    const material=waterMaterial(keep,true);
    const water=new T.Mesh(surface.geo,material);
    water.frustumCulled=false;
    water.renderOrder=2;
    world.add(water);
    const count=compact?23:42;
    const flecks=new T.InstancedMesh(dropsGeo,dropMat,count);
    flecks.frustumCulled=false;
    flecks.instanceMatrix.setUsage(T.DynamicDrawUsage);
    world.add(flecks);
    const well=new T.Mesh(keep(new T.CircleGeometry(1,32)),waterMaterial(keep,false));
    well.rotation.x=-Math.PI/2;
    well.position.y=.069;
    well.material.uniforms.front.value=1;
    well.material.transparent=true;
    well.material.depthWrite=false;
    world.add(well);
    return {i,surface,water,material,count,flecks,well};
  });

  function source(u,t,i,out){
    const bend=ease(t,tiltStart,14.03);
    const phase=i===0?mix(3.05,.02,bend):mix(.26,3.19,bend);
    garden.lip(i,phase,from);
    to.set(i===0?mix(-7.82,-.25,bend):mix(6.85,.26,bend),.14,mix(1.89,1.06,bend));
    const sign=i===0?-1:1;
    out.lerpVectors(from,to,u);
    out.y=from.y+(to.y-from.y)*u**1.84+.14*Math.sin(u*Math.PI);
    out.x+=sign*(1-bend)*.53*Math.sin(u*Math.PI);
    out.z+=.17*Math.sin(t*5+u*3)*Math.sin(Math.PI*u);
    return out;
  }

  return t=>{
    const calm=ease(t,tiltStart,14.00);
    fissureMat.uniforms.time.value=t;
    fissureMat.uniforms.strength.value=1-calm;
    channels.forEach(({water,material,start,end})=>{
      water.visible=t>=start;
      material.uniforms.time.value=t;
      material.uniforms.front.value=T.MathUtils.clamp((t-start)/(end-start),0,1.04);
    });
    for(const {i,surface,water,material,count,flecks,well} of pours){
      const rate=i===0?mix(1.22,.51,calm):mix(.045,.54,calm);
      water.visible=rate>.14;
      material.uniforms.time.value=t;
      material.uniforms.front.value=1;
      material.uniforms.opacity.value=rate>.085?Math.min(1,rate*1.8):0;
      if(water.visible){
        for(let row=0;row<=surface.segments;row++){
          const u=row/surface.segments;
          source(u,t,i,p);
          source(Math.min(1,u+.012),t,i,next);
          side.subVectors(next,p);
          if(side.lengthSq()<.00001) side.set(0,1,.3);
          side.cross(viewingPlane).normalize();
          for(let j=0;j<=surface.across;j++){
            const v=j/surface.across, phase=t*8-row*.8+j*.94;
            const width=(v-.5)*rate*(.52+.41*Math.sin(u*3.14)+.25*u);
            const pulse=Math.sin(phase)*Math.sin(Math.PI*v)*.075*rate;
            surface.pos.setXYZ(row*(surface.across+1)+j,p.x+side.x*width,p.y+side.y*width+pulse,p.z+side.z*width+pulse*.68);
          }
        }
        surface.pos.needsUpdate=true;
      }
      source(1,t,i,scratch);
      for(let j=0;j<count;j++){
        const k=t*(i===1?1.35:2.11)+seed(i*99+j*9),v=k-Math.floor(k);
        if(i===1&&calm<.32&&j>13){
          drop(flecks,j,0,0,0,0);continue;
        }
        if(j%3===0||rate<.12){
          source(v,t+seed(j+2)*.085,i,p);
          const spread=rate*.51*seed(j+52);
          drop(flecks,j,p.x+(seed(j*3)-.55)*spread,p.y,p.z+(seed(j+1)-.5)*spread,
            rate<.12?.035+seed(j+7)*.028:.024+seed(j+7)*.052*Math.min(1,rate*1.6),1.43+v);
        }else{
          const angle=seed(j*13)*Math.PI*2, radius=.08+v*(.19+rate*.86)*seed(j+28);
          const y=.16+Math.sin(v*Math.PI)*rate*(.12+seed(j*5)*.59);
          drop(flecks,j,scratch.x+radius*Math.cos(angle),y,scratch.z+radius*Math.sin(angle),
            (.035+seed(j+8)*.07)*(1-v)*Math.min(1,rate*1.6),1.13);
        }
      }
      flecks.instanceMatrix.needsUpdate=true;
      well.position.x=scratch.x;well.position.z=scratch.z;
      well.scale.set(.17+rate*.46,.12+rate*.30,1);
      well.material.uniforms.time.value=t;
      well.material.uniforms.opacity.value=(i===0?.61:.025)+calm*.31;
    }
  };
}
