import * as T from '../vendor/three/three.module.min.js';
import {TAU,ease,mesh,noiseGLSL,random,route,routes,v} from './hermit-route.js';

const top=v(),forward=v(),side=v();
function frame(curve,u){
  curve.getPoint(u,top);curve.getTangent(u,forward);
  forward.y=0;forward.normalize();side.set(-forward.z,0,forward.x);
}

function ledge(curve,samples,w,depth){
  const pos=[],uv=[],indices=[];
  for(let i=0;i<=samples;i++){
    const u=i/samples;frame(curve,u);
    const width=w*(.94+.10*Math.sin(i*.21)+.058*Math.cos(i*.38));
    for(const [x,y,a] of [[-width,.11,0],[width,.11,1],[width*1.08,-depth,1],[-width*1.07,-depth,0]]){
      const cross=top.clone().addScaledVector(side,x);
      pos.push(cross.x,cross.y+y,cross.z);uv.push(u,a);
    }
    if(i===samples)continue;
    for(let j=0;j<4;j++){
      const n=i*4+j,k=i*4+(j+1)%4;indices.push(n,k,n+4,k,k+4,n+4);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(indices);geo.computeVertexNormals();
  return geo;
}

function trailInlay(samples){
  const pos=[],uv=[],indices=[];
  for(const sign of [-1,1]){
    const first=pos.length/3;
    for(let i=0;i<=samples;i++){
      const u=i/samples;frame(route,u);
      const width=(.151+.041*Math.sin(i*.22));
      for(const a of [-1,1]){
        const edge=top.clone().addScaledVector(side,sign*(1.025+Math.sin(i*.415)*.047)+a*width);
        pos.push(edge.x,edge.y+.43,edge.z);uv.push(u,(a+1)*.5);
      }
      if(i===samples)continue;
      const j=first+i*2;indices.push(j,j+1,j+2,j+1,j+3,j+2);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(indices);
  return geo;
}

function vault(){
  const shape=new T.Shape();
  for(let i=0;i<=28;i++){
    const a=1/28*i*Math.PI;
    const x=Math.cos(a)*2.46,y=2.3+Math.sin(a)*2.42;
    if(i===0)shape.moveTo(x,0).lineTo(x,y);else shape.lineTo(x,y);
  }
  shape.lineTo(-2.46,0).lineTo(-1.73,0);
  for(let i=28;i>=0;i--){
    const a=i/28*Math.PI,x=Math.cos(a)*1.73,y=2.3+Math.sin(a)*1.74;
    shape.lineTo(x,y);
  }
  shape.lineTo(1.73,0).closePath();
  const g=new T.ExtrudeGeometry(shape,{depth:.91,bevelEnabled:true,bevelSize:.12,bevelThickness:.095,bevelSegments:2,steps:1});
  g.translate(0,0,-.455);return g;
}

export function makeTrail(group,keep,compact,uniforms,stone){
  const pathMat=keep(new T.ShaderMaterial({
    uniforms,transparent:true,side:T.DoubleSide,
    vertexShader:`varying vec3 world,n;varying vec2 tex;void main(){
      tex=uv;world=(modelMatrix*vec4(position,1.)).xyz;n=mat3(modelMatrix)*normal;
      gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}`,
    fragmentShader:noiseGLSL+String.raw`
      uniform vec3 lamp;uniform float alpha,dawn,flame,reveal,walked;
      varying vec3 world,n;varying vec2 tex;
      void main(){
        float d=distance(world,lamp);
        float near=exp(-d*.21)*flame;
        float trace=reveal*(1.-smoothstep(walked+.038,walked+.115,tex.x))*exp(-d*.095);
        float end=dawn*dawn*reveal*smoothstep(.15,.26,tex.x);
        float edge=pow(abs(tex.y-.5)*2.,9.);
        float lines=smoothstep(.81,.985,fract(tex.x*110.+.30*grain(world.xz*1.3)));
        float wear=fbm(world.xz*.78+world.y*.31);
        float side=.49+.51*abs(normalize(n).y);
        vec3 c=mix(vec3(.084,.108,.174),vec3(.30,.29,.34),wear);
        c+=vec3(.50,.29,.13)*near*(.25+.75*wear);
        c*=side*(.95-lines*.34);
        c+=vec3(.91,.57,.23)*(trace*.96+end*.68)*(.19+.76*edge);
        c+=lines*edge*(trace+end)*vec3(.32,.43,.42);
        gl_FragColor=vec4(c,alpha);
      }`
  }));
  const road=mesh(group,keep(ledge(route,compact?147:218,1.14,.59)),pathMat);
  road.renderOrder=1;

  const inlay=mesh(group,keep(trailInlay(compact?154:253)),keep(new T.ShaderMaterial({
    uniforms,transparent:true,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`varying vec3 world;varying vec2 p;void main(){
      p=uv;world=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
    }`,
    fragmentShader:`varying vec3 world;varying vec2 p;
      uniform vec3 lamp;uniform float alpha,dawn,reveal,walked,t;
      void main(){
        float local=exp(-distance(world,lamp)*.128)*(1.-smoothstep(walked+.038,walked+.115,p.x));
        float panorama=smoothstep(.70,1.0,dawn)*smoothstep(.15,.239,p.x);
        float band=.22+.78*pow(sin(p.y*3.141593),.72);
        float ripple=.71+.29*pow(.5+.5*cos(p.x*53.-t*3.),2.);
        vec3 color=mix(vec3(.81,.43,.115),vec3(1.,.79,.43),ripple);
        gl_FragColor=vec4(color,alpha*band*reveal*clamp(local*.90+panorama*.96,0.,1.));
      }`
  })));
  inlay.renderOrder=5;

  const stairGeo=keep(new T.BoxGeometry(1,1,1));
  const treadCount=compact?99:128;
  const treads=new T.InstancedMesh(stairGeo,stone,treadCount),dummy=new T.Object3D();
  const a=v(),b=v(),point=v();group.add(treads);
  for(let i=0;i<treadCount;i++){
    const u=(i+.28)/treadCount;
    frame(route,u);
    const p0=Math.max(0,u-.45/treadCount),p1=Math.min(1,u+.48/treadCount);
    route.getPoint(p0,a);route.getPoint(p1,b);
    dummy.position.copy(top);dummy.position.y+=.135;
    dummy.rotation.set(0,Math.atan2(forward.x,forward.z),0);
    dummy.scale.set(1.89+random(i+18)*.22,.28+Math.max(0,b.y-a.y)*.13,Math.hypot(a.x-b.x,a.z-b.z)*.76);
    dummy.updateMatrix();treads.setMatrixAt(i,dummy.matrix);
  }
  treads.computeBoundingSphere();

  const arch=keep(vault());
  const obelisk=keep(new T.CylinderGeometry(.28,.65,2.1,7));
  const masonry=keep(new T.CylinderGeometry(.58,.73,1,6));
  const rubble=keep(new T.DodecahedronGeometry(1,0));
  const beacons=[];
  const falseColor=[0x86c5d5,0xa5adf3,0x9fe0c6];
  for(const [i,branch] of routes.entries()){
    mesh(group,keep(ledge(branch,44,.95,.77)),stone);
    frame(branch,.425);
    const gate=mesh(group,arch,stone,...top);
    gate.rotation.y=Math.atan2(forward.x,forward.z);
    const size=i===0?.81:i===1?.72:.69;
    gate.scale.setScalar(size);
    for(let k=0;k<11;k++){
      frame(branch,k/11);
      point.copy(top).addScaledVector(side,k%2===0?1.21:-1.21);
      const block=mesh(group,masonry,stone,...point);
      block.scale.set(.49,.34+.21*random(i*20+k),.45);block.rotation.y=random(k+41)*TAU;
    }
    frame(branch,i===2?.74:.77);
    const marker=mesh(group,obelisk,stone,...top);
    marker.position.y+=.98;marker.rotation.y=random(i+14)*TAU;
    const material=keep(new T.MeshBasicMaterial({color:falseColor[i],transparent:true}));
    const beam=mesh(group,keep(new T.IcosahedronGeometry(.47,1)),material,top.x,top.y+2.18,top.z);
    const light=new T.PointLight(falseColor[i],4.6,6.7,1.22);light.position.copy(beam.position);group.add(light);
    beacons.push({beam,light,material,i});
    if(i===2)continue;
    frame(branch,.99);
    for(let k=0;k<(i===0?8:3);k++){
      const p=top.clone().addScaledVector(side,(random(k+70)-.5)*3.2);
      p.y+=random(k+23)*(i===0?2.54:-1.45);
      const b=mesh(group,rubble,stone,...p);
      b.scale.set(.57+random(k+90)*1.14,.61+random(k+44)*1.78,.53+random(k+26));
      b.rotation.set(k*.28,k*.60,k*.36);
    }
  }
  // Carved pier legs below two exposed traverses give the route real depth.
  for(const u of [.41,.445,.58,.61,.725,.75]){
    frame(route,u);
    const column=mesh(group,masonry,stone,top.x,top.y-2.85,top.z);
    column.scale.set(.87,5.72,.87);column.rotation.y=Math.atan2(forward.x,forward.z);
    const head=mesh(group,rubble,stone,top.x,top.y-.85,top.z);
    head.scale.set(1.51,.71,1.37);
  }
  for(const u of [.359,.487,.655,.816]){
    frame(route,u);
    const gate=mesh(group,arch,stone,...top);
    gate.rotation.y=Math.atan2(forward.x,forward.z);
    gate.scale.set(.86,.78,.85);
  }
  return (time,alpha)=>{
    const fades=1-.86*ease(time,13.63,15.10);
    for(const {beam,light,material,i} of beacons){
      const view=ease(time,10.38+i*.32,11.65+i*.23);
      material.opacity=alpha*fades*view;
      beam.rotation.set(time*.35+i,time*.75+i*.3,time*.43);
      beam.scale.setScalar(.78+.18*Math.sin(time*2.7+i)+.27*view);
      light.intensity=8.5*alpha*fades*view;
    }
  };
}
