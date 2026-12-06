import * as T from '../vendor/three/three.module.min.js';
import {TAU,bridgeLock,ease,firstImpact,hash,object,pivotY,scaleZ,secondImpact,v} from './justice-geometry.js';
import {bridgeZ,deckY} from './justice-palace.js';

const skyNoise=String.raw`
  float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float noise(vec2 p){
    vec2 v=floor(p),q=fract(p);q=q*q*(3.-2.*q);
    return mix(mix(hash(v),hash(v+vec2(1,0)),q.x),mix(hash(v+vec2(0,1)),hash(v+1.),q.x),q.y);
  }
  float clouds(vec2 p){
    return noise(p)*.55+noise(p*2.12+13.)*.28+noise(p*4.28-7.)*.13+noise(p*8.41)*.04;
  }
`;

export function makeAir(room,keep,m,compact){
  const t={value:0},alpha={value:0},glow={value:0};
  const uniforms={t,alpha,glow};
  const sky=object(room,keep(new T.SphereGeometry(155,36,22)),keep(new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,side:T.BackSide,
    vertexShader:`varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:skyNoise+String.raw`
      varying vec3 p;uniform float t,alpha,glow;
      void main(){
        vec3 d=normalize(p);float a=atan(d.z,d.x);
        float sun=pow(max(0.,dot(d,normalize(vec3(.08,.27,-1.)))),12.);
        float wash=smoothstep(-.31,.62,d.y);
        vec3 c=mix(vec3(.33,.38,.56),vec3(.105,.155,.29),wash);
        c=mix(c,vec3(.75,.57,.54),sun*.77);
        float high=clouds(vec2(a*5.8+.04*t,d.y*14.+2.7)+clouds(vec2(a*2.7,d.y*3.1)));
        float vein=smoothstep(.41,.72,high)*(.36+.61*exp(-abs(d.y)*1.8));
        c=mix(c,mix(vec3(.40,.48,.62),vec3(.93,.74,.55),sun*.67),vein);
        c+=glow*vec3(.12,.17,.24)*(.2+.5*sun);
        gl_FragColor=vec4(c,alpha);
      }`
  })));
  sky.renderOrder=-12;sky.frustumCulled=false;
  const gorge=object(room,keep(new T.PlaneGeometry(172,169)),keep(new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:`varying vec3 world;void main(){world=(modelMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}`,
    fragmentShader:skyNoise+String.raw`
      varying vec3 world;uniform float t,alpha,glow;
      void main(){
        vec2 uv=world.xz*.066;
        float layers=clouds(uv*2.6+vec2(-t*.068,t*.041)+clouds(uv*.9+t*.030));
        float fold=smoothstep(.31,.7,layers);
        vec3 c=mix(vec3(.12,.16,.29),vec3(.47,.55,.70),fold);
        c+=vec3(.18,.28,.42)*glow*fold*.46;
        gl_FragColor=vec4(c,alpha*(.56+fold*.29));
      }`
  })),0,-20.7,-29);
  gorge.rotation.x=-Math.PI*.5;gorge.renderOrder=-11;

  const hemi=new T.HemisphereLight(0xf5e6d3,0x677faa,2.03);
  const key=new T.DirectionalLight(0xffe2bc,3.02);key.position.set(-13,24,11);
  const back=new T.DirectionalLight(0x91afff,2.28);back.position.set(19,12,-15);
  const seam=new T.PointLight(0x84e8f6,0,34,1.85);seam.position.set(0,2.31,bridgeZ);
  room.add(hemi,key,back,seam);
  const beamGeo=keep(new T.ConeGeometry(1,1,18,1,true));
  const beamMat=keep(new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
    vertexShader:`varying vec2 p;void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;uniform float alpha,glow;void main(){
      float body=sin(p.y*3.14159)*(.34+.66*pow(.5+.5*cos(p.x*12.566),2.));
      gl_FragColor=vec4(.54,.56,.83,body*alpha*(.072+.11*glow));
    }`
  }));
  const shafts=[];
  for(const side of [-1,1])for(const [i,z] of [-27,-17,-6.8,1.8].entries()){
    const mesh=object(room,beamGeo,beamMat);mesh.renderOrder=3;
    shafts.push({mesh,side,z,i});
  }
  const top=v(),bottom=v(),direction=v(),up=v(0,1,0);

  const ringGeo=keep(new T.TorusGeometry(1,.048,8,64));
  const rippleMat=keep(new T.MeshBasicMaterial({color:0x9ef2ff,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
  const ripple=object(room,ringGeo,rippleMat,0,1.19,bridgeZ);ripple.rotation.x=Math.PI*.5;ripple.renderOrder=4;
  const sparkMat=keep(new T.MeshBasicMaterial({color:0xffd06e,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
  const hitSparks=new T.InstancedMesh(keep(new T.IcosahedronGeometry(1,0)),sparkMat,compact?19:33);
  room.add(hitSparks);hitSparks.frustumCulled=false;hitSparks.renderOrder=4;
  const dummy=new T.Object3D();

  const count=compact?890:1690;
  const sparkPos=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage);
  const scale=new Float32Array(count);
  for(let i=0;i<count;i++)scale[i]=.25+hash(i+147)**2*2.35;
  const pointGeo=keep(new T.BufferGeometry());
  pointGeo.setAttribute('position',sparkPos);pointGeo.setAttribute('width',new T.BufferAttribute(scale,1));
  const pointMat=keep(new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`attribute float width;varying float heat;void main(){vec4 p=modelViewMatrix*vec4(position,1.);
      gl_Position=projectionMatrix*p;gl_PointSize=clamp(width*62./max(-p.z,1.),.72,8.);heat=clamp(width,0.,1.);}`,
    fragmentShader:`varying float heat;uniform float alpha,t;void main(){
      float center=max(0.,1.-length(gl_PointCoord-.5)*2.);
      vec3 c=mix(vec3(.36,.76,.95),vec3(1.,.72,.31),heat);
      gl_FragColor=vec4(c,center*alpha*heat*smoothstep(19.18,20.66,t)*(1.-smoothstep(22.2,23.2,t)));
    }`
  }));
  const points=new T.Points(pointGeo,pointMat);points.renderOrder=8;points.frustumCulled=false;room.add(points);

  function sample(i,time,out){
    const s=i%2===0?1:-1,z=hash(i+11)*49-39;
    const x=s*(.6+hash(i+42)*25);
    const ledge=i%3===0?.16:hash(i+18)*10.8;
    const u=ease(time,bridgeLock+Math.abs(x)*.020,22.49+hash(i+381)*.72);
    const a=hash(i+73)*TAU+time*.92;
    return out.set(x*(1-u*.37)+Math.sin(a)*(1+u*3.53),deckY+ledge+u*(3.9+hash(i+93)*7.2),z*(1-u*.48)+u*(8.8+Math.cos(a)*5.6));
  }
  const point=v();
  return {count,release:i=>21.55+hash(i+295)*1.19,sample,update(time,balance,fade,coarse){
    t.value=time;alpha.value=fade;
    const wave=ease(time,bridgeLock,19.71)*(1-ease(time,20.96,21.94));
    glow.value=wave;
    m.light.emissiveIntensity=.62+wave*.90;
    seam.intensity=wave*102;
    for(const {mesh,side,z,i} of shafts){
      mesh.visible=!(coarse&&i===0);
      top.set(side*(15.5+i*.37),14.9+side*balance*2.65,z);
      bottom.set(side*(5.4+i*.77),-.9+side*balance*1.54,z-5.6);
      direction.subVectors(top,bottom);
      mesh.position.copy(bottom).addScaledVector(direction,.5);
      mesh.quaternion.setFromUnitVectors(up,direction.clone().normalize());
      mesh.scale.set(1.62,direction.length(),1.62);
    }
    const spread=(time-bridgeLock)*12;
    ripple.visible=spread>0&&spread<12.8;ripple.scale.setScalar(Math.max(.001,spread));
    rippleMat.opacity=fade*.55*(1-ease(spread,1,12.8));
    const left=time<secondImpact,right=left?firstImpact:secondImpact;
    const age=time-right;
    hitSparks.visible=age>=0&&age<.6;
    if(hitSparks.visible){
      sparkMat.opacity=fade*(1-ease(age,.05,.60));
      for(let i=0;i<hitSparks.count;i++){
        const a=hash(i+76)*TAU,r=age*(1.25+hash(i+71)*5.2);
        const s=(left?-1:1);
        dummy.position.set(s*10+Math.cos(a)*r,pivotY-5.38+s*2.67*balance+age*2.9-age*age*4.4,scaleZ+Math.sin(a)*r);
        dummy.scale.setScalar(.04+.09*hash(i+83));dummy.updateMatrix();hitSparks.setMatrixAt(i,dummy.matrix);
      }
      hitSparks.instanceMatrix.needsUpdate=true;
    }
    points.visible=time>19.11;
    if(!points.visible)return;
    const active=coarse?Math.floor(count*.57):count;
    pointGeo.setDrawRange(0,active);
    for(let i=0;i<active;i++){sample(i,time,point);sparkPos.setXYZ(i,...point);}
    sparkPos.needsUpdate=true;
  }};
}
