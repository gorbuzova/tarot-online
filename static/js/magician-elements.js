import * as T from '../vendor/three/three.module.min.js';
import {center,ease,noise,palette,stations,tau,crystal} from './magician-shapes.js';

const origins=stations.map((station,i)=>station.clone().add(new T.Vector3(0,[1.55,.65,.52,0][i],.18)));
const colors=palette.map(color=>new T.Color(color));
const up=new T.Vector3(0,1,0),infinityPoint=new T.Vector3(),knitting=new T.Vector3();

function flowPoint(kind,u,t,out){
  const phase=kind*tau/4;
  const localAngle=u*tau*(.72+kind*.14)-t*(1.9+kind*.28)+phase;
  const swing=u*(.32+kind*.10);
  out.copy(origins[kind]);
  out.x+=Math.cos(localAngle)*swing;
  out.z+=Math.sin(localAngle)*swing;
  out.y+=u*(2.45-kind*.10);
  const orbit=phase+u*5.1+(t-13.2)*.78;
  const radius=4.75-2.25*u+.35*Math.sin(orbit*2.15);
  knitting.set(Math.cos(orbit)*radius,2.4+3.45*u+.53*Math.cos(orbit+phase),Math.sin(orbit)*radius);
  const join=ease(t,12.85+kind*.11,15.42+kind*.11);
  out.lerp(knitting,join);
  out.lerp(center,ease(t,16.75,19.5)*(.35+u*.36));
  const a=u*tau+kind*.11+(t-20)*.4;
  const weave=Math.cos(a*3+phase);
  infinityPoint.set(5.25*Math.sin(a),4.20+1.94*Math.sin(2*a)+.20*weave,
    .95*Math.cos(a)+.54*Math.sin(a*2+phase)+.27*weave);
  return out.lerp(infinityPoint,ease(t,19.67,21.14));
}

const flowVertex=[
  'varying vec3 world,n;',
  'varying vec2 tex;',
  'void main(){world=position;n=normal;tex=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}'
].join('\n');

const flowFragment=String.raw`
  uniform float t,kind,alpha;
  uniform vec3 tint;
  varying vec3 world,n;
  varying vec2 tex;

  // Sample an analytic version of the workshop at the end of a reflected or refracted ray.
  vec3 hall(vec3 ray){
    float b=dot(world.xz,ray.xz);
    float side=(sqrt(max(0.,b*b+dot(ray.xz,ray.xz)*(153.76-dot(world.xz,world.xz))))-b)
      /max(.001,dot(ray.xz,ray.xz));
    float floorDistance=(world.y+.09)/max(.001,-ray.y);
    if(ray.y<0. && floorDistance<side){
      vec2 p=world.xz+ray.xz*floorDistance;
      float joint=smoothstep(.42,.49,max(abs(fract(p.x*.67)-.5),abs(fract(p.y*.67)-.5)));
      float brass=pow(.5+.5*cos(length(p)*7.3),12.);
      return mix(vec3(.12,.13,.22)*(1.-joint*.6),vec3(.43,.23,.08),brass*.66);
    }
    vec3 wall=world+ray*side;
    float pane=abs(fract(atan(wall.x,wall.z)*2.54)-.5);
    float arch=smoothstep(.32,.45,pane)*(1.-smoothstep(6.7,8.8,wall.y))*smoothstep(3.6,4.5,wall.y);
    float diamond=.5+.5*sin(wall.y*5.5+floor(wall.x*2.6)+floor(wall.z*2.6));
    return mix(vec3(.07,.10,.18),mix(vec3(.40,.19,.58),vec3(.19,.69,.92),diamond),arch);
  }

  void main(){
    vec3 nrm=normalize(n), v=normalize(cameraPosition-world);
    float rim=pow(1.-abs(dot(v,nrm)),2.);
    float travel=tex.x*36.-t*6.;
    float filament=.5+.5*sin(travel+6.*sin(tex.y*19.+travel*.26)+world.y*2.);
    float shimmer=.5+.5*sin(travel*1.7+tex.y*38.+world.x*4.);
    float lit=.38+.62*abs(dot(nrm,normalize(vec3(.29,.83,.43))));
    vec3 c=tint*(.26+filament*.66)*lit;
    float density=.36+filament*.34+rim*.22;
    if(kind<.5){
      c=mix(vec3(.59,.045,.009),vec3(1.,.55,.12),filament)*(.72+shimmer*.25);
      c+=vec3(.75,.35,.08)*pow(shimmer*filament,3.);
      density=.31+filament*.64;
    }else if(kind<1.5){
      vec3 surface=dot(v,nrm)<0.?-nrm:nrm;
      vec3 glass=mix(hall(refract(-v,surface,.75)),hall(reflect(-v,surface)),.13+rim*.80);
      c=mix(vec3(.018,.19,.38),vec3(.19,.89,1.),rim*.61+shimmer*.23)*.81+glass*.31;
      c+=vec3(.47,.67,.71)*pow(filament*shimmer,4.);
      density=.32+rim*.48+shimmer*.16;
    }else if(kind<2.5){
      c=mix(vec3(.12,.28,.32),vec3(.60,.94,.79),filament*.7+rim*.3);
      density=.12+rim*.45+filament*.23;
    }else{
      c+=vec3(.28,.11,.44)*pow(filament,2.)+rim*.19;
      density=.19+filament*.56;
    }
    gl_FragColor=vec4(c,alpha*density);
    #include <colorspace_fragment>
  }
`;

function tube(kind,steps,sides,keep){
  const geometry=keep(new T.BufferGeometry());
  const size=(steps+1)*(sides+1);
  const positions=new T.BufferAttribute(new Float32Array(size*3),3).setUsage(T.DynamicDrawUsage);
  const normals=new T.BufferAttribute(new Float32Array(size*3),3).setUsage(T.DynamicDrawUsage);
  const uv=[],idx=[];
  for(let i=0;i<=steps;i++)for(let j=0;j<=sides;j++){
    uv.push(i/steps,j/sides);
    if(i===steps||j===sides)continue;
    const k=i*(sides+1)+j,next=k+sides+1;
    idx.push(k,k+1,next,k+1,next+1,next);
  }
  geometry.setAttribute('position',positions);geometry.setAttribute('normal',normals);
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geometry.setIndex(idx);
  const material=keep(new T.ShaderMaterial({
    vertexShader:flowVertex,fragmentShader:flowFragment,
    uniforms:{t:{value:0},kind:{value:kind},alpha:{value:0},tint:{value:colors[kind]}},
    transparent:true,depthWrite:false,side:T.DoubleSide
  }));
  const mesh=new T.Mesh(geometry,material);mesh.frustumCulled=false;mesh.renderOrder=2;
  const point=new T.Vector3(),after=new T.Vector3(),tangent=new T.Vector3();
  const axis=new T.Vector3(),second=new T.Vector3(),normal=new T.Vector3();

  function update(t,opacity){
    mesh.visible=opacity>.012;
    if(!mesh.visible)return;
    material.uniforms.t.value=t;material.uniforms.alpha.value=opacity;
    const growth=ease(t,10.64+kind*.2,13.07+kind*.17);
    const loop=ease(t,19.67,21.14);
    for(let i=0;i<=steps;i++){
      const u=i/steps*growth,base=Math.sin(Math.PI*i/steps)**.61;
      flowPoint(kind,u,t,point);flowPoint(kind,u+.012,t,after);
      tangent.copy(after).sub(point).normalize();
      axis.crossVectors(tangent,up);
      if(axis.lengthSq()<.001)axis.set(0,0,1).cross(tangent);
      axis.normalize();second.crossVectors(tangent,axis).normalize();
      for(let j=0;j<=sides;j++){
        const a=j/sides*tau;
        const bulk=[.55,.49,.79,.38][kind];
        const ripple=Math.sin(a*3+u*23-t*(kind===0?10:4))*.24+Math.cos(a*2-u*14+t*3)*.13;
        const taper=T.MathUtils.lerp(.09+base*bulk,.21+bulk*.48,loop);
        const billow=kind===0?Math.pow(.5+.5*Math.sin(a*2.0-u*25+t*7.2),3)*.65:
          kind===2?Math.sin(a*2-u*29+t*5)*.24:0;
        const radius=Math.max(.035,taper*(1+ripple+billow)*(1-.69*ease(t,21.91,22.64)));
        normal.copy(axis).multiplyScalar(Math.cos(a)).addScaledVector(second,Math.sin(a));
        const k=i*(sides+1)+j;
        positions.setXYZ(k,point.x+normal.x*radius,point.y+normal.y*radius,point.z+normal.z*radius);
        normals.setXYZ(k,normal.x,normal.y,normal.z);
      }
    }
    positions.needsUpdate=normals.needsUpdate=true;
  }
  return {mesh,update};
}

export function makeElements(room,keep,compact){
  const streams=Array.from({length:4},(_,kind)=>tube(kind,compact?72:105,compact?8:11,keep));
  streams.forEach(({mesh})=>room.add(mesh));
  const amount=compact?[52,46,38,53]:[97,81,61,88];
  const geometries=[
    keep(new T.IcosahedronGeometry(1,0)),
    keep(new T.IcosahedronGeometry(1,1)),
    keep(new T.IcosahedronGeometry(1,1)),
    keep(crystal(6,.52,1.8))
  ];
  const materials=[
    new T.MeshBasicMaterial({color:0xffb76b}),
    new T.MeshPhongMaterial({color:0x68dafa,specular:0xf5ffff,shininess:85,emissive:0x063e77}),
    new T.MeshBasicMaterial({color:0xaed8c8,depthWrite:false,transparent:true,opacity:.46}),
    new T.MeshPhongMaterial({color:0xb480ff,specular:0xfbdeff,shininess:42,emissive:0x421676,flatShading:true})
  ];
  const motes=materials.map((mat,i)=>{
    const mesh=new T.InstancedMesh(geometries[i],keep(mat),amount[i]);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.frustumCulled=false;room.add(mesh);
    return mesh;
  });
  const steamMat=keep(new T.ShaderMaterial({
    uniforms:{t:{value:0},alpha:{value:0}},
    vertexShader:[
      'varying float flicker; uniform float t;',
      'void main(){vec4 p=modelViewMatrix*vec4(position,1.);',
      'flicker=.62+.38*sin(position.x*1.8+t*2.+position.z);',
      'gl_Position=projectionMatrix*p;gl_PointSize=clamp(128./-p.z*flicker,5.,43.);}'
    ].join('\n'),
    fragmentShader:[
      'uniform float alpha;varying float flicker;',
      'void main(){float r=length(gl_PointCoord-.5)*2.;',
      'gl_FragColor=vec4(.71,.91,.98,alpha*flicker*pow(max(0.,1.-r),2.8));}'
    ].join('\n'),
    transparent:true,depthWrite:false,blending:T.AdditiveBlending
  }));
  const steamSize=compact?43:79;
  const steamPos=new T.BufferAttribute(new Float32Array(steamSize*3),3).setUsage(T.DynamicDrawUsage);
  const steamGeo=keep(new T.BufferGeometry());steamGeo.setAttribute('position',steamPos);
  const steam=new T.Points(steamGeo,steamMat);steam.frustumCulled=false;steam.renderOrder=3;room.add(steam);
  const dummy=new T.Object3D(),p=new T.Vector3();
  const count=amount.reduce((a,b)=>a+b,0);
  const release=i=>21.65+noise(i+2)*1.12;

  function sample(i,t,out){
    const kind=i%4,seed=i+62;
    const u=T.MathUtils.euclideanModulo(noise(seed+13)+t*(.10+kind*.012),1);
    const phase=noise(seed+47)*tau+t*(2.3+kind*.26);
    const drift=noise(seed+87)*(.48+kind*.085);
    flowPoint(kind,u*ease(t,10.55+kind*.2,13.01+kind*.17),t,out);
    out.x+=Math.sin(phase)*drift;
    out.y+=Math.cos(phase)*drift*.64;
    out.z+=Math.sin(phase+u*9)*drift;
    return out;
  }

  return {count,release,sample,update(t,alpha,coarse){
    const residue=1-ease(t,21.63,22.96);
    for(let kind=0;kind<4;kind++){
      const awaken=ease(t,10.42+kind*.22,11.83+kind*.18);
      const assembly=ease(t,16.78,18.55)*(1-ease(t,19.77,21.01));
      const erosion=1-assembly*[.83,.32,.72,.69][kind];
      streams[kind].update(t,alpha*awaken*residue*erosion);
      const mesh=motes[kind];
      mesh.visible=alpha*awaken*residue>.012;
      if(!mesh.visible)continue;
      mesh.count=coarse?Math.ceil(amount[kind]*.55):amount[kind];
      for(let j=0;j<mesh.count;j++){
        const i=j*4+kind;
        sample(i,t,dummy.position);
        const growth=kind===3?ease(t,10.75+noise(i+202)*2.5,13.75+noise(i+202)):awaken;
        const size=(.022+noise(i+205)**2*[.15,.22,.115,.38][kind])*Math.max(.001,residue*growth);
        dummy.scale.set(size,size*(kind===1?1.38:1),size);
        dummy.rotation.set(t*1.6+i,t*1.05+i*.13,t*.72+i);
        dummy.updateMatrix();mesh.setMatrixAt(j,dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate=true;
    }
    const vapor=ease(t,13.83,15.28)*(1-ease(t,17.92,20.36))*alpha;
    steam.visible=vapor>.02;steamMat.uniforms.alpha.value=vapor*.40;steamMat.uniforms.t.value=t;
    if(steam.visible){
      steamGeo.setDrawRange(0,coarse?Math.ceil(steamSize*.58):steamSize);
      for(let i=0;i<steamSize;i++){
        const u=T.MathUtils.euclideanModulo(noise(i+66)+t*.19,1);
        flowPoint(i%2,u,t,p);
        steamPos.setXYZ(i,p.x*.78+(noise(i+88)-.5)*1.5,p.y+u*.72,p.z*.78+(noise(i+186)-.5)*1.5);
      }
      steamPos.needsUpdate=true;
    }
  }};
}
