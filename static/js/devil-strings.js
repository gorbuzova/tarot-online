import * as T from '../vendor/three/three.module.min.js';

const ease=T.MathUtils.smoothstep;
const mix=T.MathUtils.lerp;
const TAU=Math.PI*2;
const breaks=[16.62,17.05,17.44,17.81];
const cut=.145;
const basis=new T.Vector3(0,0,1);
const fract=x=>x-Math.floor(x);
const random=i=>fract(Math.sin(i*53.176+6.283)*21731.476);

function makeCord(keep,parent,material,steps) {
  const sides=6;
  const geometry=keep(new T.BufferGeometry());
  const array=new Float32Array((steps+1)*sides*3);
  const color=new Float32Array(array.length);
  const indices=[];
  for(let i=0;i<=steps;i++){
    for(let j=0;j<sides;j++){
      const shade=.67+.31*Math.cos(j*TAU/sides);
      color.set([shade*.72,shade*.88,shade],(i*sides+j)*3);
      const a=i*sides+j,b=i*sides+(j+1)%sides;
      if(i<steps) indices.push(a,b,a+sides,b,b+sides,a+sides);
    }
  }
  const positions=new T.BufferAttribute(array,3).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('position',positions);
  geometry.setAttribute('color',new T.BufferAttribute(color,3));
  geometry.setIndex(indices);
  const cord=new T.Mesh(geometry,material);
  cord.frustumCulled=false;
  parent.add(cord);
  const points=Array.from({length:steps+1},()=>new T.Vector3());
  const along=new T.Vector3(),normal=new T.Vector3(),cross=new T.Vector3();
  return (sample,radius)=>{
    cord.visible=radius>.004;
    if(!cord.visible) return;
    for(let i=0;i<=steps;i++) sample(i/steps,points[i]);
    for(let i=0;i<=steps;i++){
      const p=points[i];
      along.subVectors(points[Math.min(steps,i+1)],points[Math.max(0,i-1)]).normalize();
      normal.crossVectors(along,Math.abs(along.z)<.92?basis:T.Object3D.DEFAULT_UP).normalize();
      cross.crossVectors(along,normal);
      for(let j=0;j<sides;j++){
        const theta=j*TAU/sides,a=radius*Math.cos(theta),b=radius*Math.sin(theta);
        positions.setXYZ(i*sides+j,p.x+normal.x*a+cross.x*b,p.y+normal.y*a+cross.y*b,p.z+normal.z*a+cross.z*b);
      }
    }
    positions.needsUpdate=true;
  };
}

export function makeStrings(world,keep,compact,anchors) {
  const metal=keep(new T.MeshStandardMaterial({color:0x51677e,metalness:.53,roughness:.43,
    emissive:0x233d57,emissiveIntensity:.42}));
  const copper=keep(new T.MeshStandardMaterial({color:0xc99265,metalness:.60,roughness:.33,
    emissive:0x674225,emissiveIntensity:.36}));
  const inner=keep(new T.MeshStandardMaterial({color:0x6ab7bd,metalness:.33,roughness:.49,
    emissive:0x2a6671,emissiveIntensity:.35}));
  const rope=keep(new T.MeshBasicMaterial({color:0xb0d9eb,vertexColors:true,side:T.DoubleSide}));
  const bright=keep(new T.MeshBasicMaterial({color:0xf9dfaa}));
  const sparkMat=keep(new T.MeshBasicMaterial({color:0xffe6b1,transparent:true,opacity:.8,depthWrite:false,
    blending:T.AdditiveBlending}));
  const box=keep(new T.BoxGeometry(1,1,1)), orb=keep(new T.IcosahedronGeometry(1,1));
  const drum=keep(new T.CylinderGeometry(1,1,1,compact?20:32));
  const columns=[-3.45,3.45,-6.25,6.25];
  const loft=new T.Group();
  world.add(loft);
  function mesh(parent,g,m,x=0,y=0,z=0,sx=1,sy=1,sz=1){
    const object=new T.Mesh(g,m);
    object.position.set(x,y,z);
    object.scale.set(sx,sy,sz);
    parent.add(object);
    return object;
  }
  const rails=[-2.8,2.1];
  for(const z of rails){
    for(const y of [16.5,19,21.5]) mesh(loft,box,metal,0,y,z,17.3,.24,.31);
    for(const x of [-7.95,-4.7,0,4.7,7.95]) mesh(loft,box,metal,x,19,z,.27,5.25,.33);
  }
  for(const x of [-7.95,-4.7,0,4.7,7.95]){
    mesh(loft,box,copper,x,19.1,-.35,.20,.25,5.2);
    mesh(loft,box,metal,x,21.45,-.35,.25,.25,5.5);
  }

  const spacing=compact?28:40;
  const rig=anchors.map(([anchor,returnPoint],i)=>{
    const side=i%2===0?-1:1;
    const center=new T.Vector3(columns[i],i<2?17.32:15.10,i<2?.36:-.8);
    const radius=i<2?1.09:.86;
    const depth=i<2?.65:.54;
    const wheel=new T.Group();
    wheel.position.copy(center);
    loft.add(wheel);
    const barrel=mesh(wheel,drum,metal,0,0,0,radius*.92,depth,radius*.92);
    barrel.rotation.x=Math.PI/2;
    const flange=keep(new T.TorusGeometry(radius,.13,9,compact?30:48));
    for(const z of [-depth*.5,depth*.5]){
      mesh(wheel,flange,copper,0,0,z);
      const ring=keep(new T.TorusGeometry(radius*.71,.072,7,30));
      mesh(wheel,ring,inner,0,0,z+depth*.10);
      for(let j=0;j<7;j++){
        const theta=j*TAU/7;
        const spoke=mesh(wheel,box,metal,Math.sin(theta)*radius*.48,Math.cos(theta)*radius*.48,z,.13,radius*.91,.15);
        spoke.rotation.z=-theta;
        mesh(wheel,orb,copper,Math.sin(theta)*radius*.80,Math.cos(theta)*radius*.80,z+.075,.12,.12,.09);
      }
    }
    const axle=mesh(loft,drum,copper,...center,.24,2.2,.24);
    axle.rotation.x=Math.PI/2;
    mesh(loft,box,metal,center.x,center.y+1.95,center.z-1.10,.33,3.9,.45);
    mesh(loft,box,metal,center.x,center.y+1.95,center.z+1.10,.33,3.9,.45);
    const control=Array.from({length:12},()=>new T.Vector3());
    const path=new T.CatmullRomCurve3(control);
    const drawLower=makeCord(keep,world,rope,spacing);
    const drawUpper=makeCord(keep,world,rope,spacing*2);
    const pulse=Array.from({length:3},()=>mesh(world,orb,bright));
    const flash=Array.from({length:6},()=>mesh(world,orb,sparkMat));
    return {i,side,center,radius,anchor,returnPoint,wheel,control,path,drawLower,drawUpper,pulse,flash};
  });

  function trace(c,t,fraction,end,result) {
    const {path,i,side}=c;
    const progress=ease(t,breaks[i],breaks[i]+1.17);
    const dt=Math.max(0,t-breaks[i]);
    path.getPoint(fraction,result);
    if(progress===0) return result;
    if(end==='lower'){
      const weight=(fraction/cut)**1.37;
      const kick=Math.sin(Math.min(dt/.60,1)*Math.PI*.82);
      result.x+=side*weight*(progress*1.65+kick*.78)+Math.sin(fraction*62-t*8.6)*weight*progress*.68;
      result.y-=weight*(progress*5.45-kick*.45);
      result.z+=weight*(progress*1.67+Math.sin(fraction*43-t*7)*progress*.43);
      const released=ease(t,18.10+i*.10,19.76);
      result.x+=side*released*(.28+weight*.79);
      result.y+=released*(.61+weight*.62);
      result.z+=released*.7;
    }else{
      const weight=(1-ease(fraction,cut,.45))**1.15;
      const recoil=Math.sin(Math.min(dt/.52,1)*Math.PI*.76);
      result.x-=side*weight*(progress*.9+recoil*.53);
      result.y+=weight*(recoil*1.44-progress*.78);
      result.z-=weight*(recoil*.88+progress*.21);
      const unhook=ease(t,17.92+i*.12,19.50)*ease(fraction,.72,1);
      result.x+=side*unhook*(1.8+Math.sin(t*5+i)*.76);
      result.y+=unhook*2.7;
      result.z-=unhook*.88;
    }
    return result;
  }

  const tmp=new T.Vector3();
  function update(t) {
    const stopped=ease(t,14.55,16.18);
    const tense=ease(t,15.88,16.63);
    for(const c of rig){
      const {i,side,center,radius,control,path,anchor,returnPoint}=c;
      const angularTime=Math.min(t,14.55)+1.63*(stopped-.5*stopped*stopped);
      c.wheel.rotation.z=side*(angularTime*1.78+.22*Math.sin(angularTime*5));
      const slack=stopped*(1-.82*tense)+ease(t,breaks[i],breaks[i]+.7)*.30;
      anchor.getWorldPosition(control[0]);
      returnPoint.getWorldPosition(control[11]);
      const near=center.x+radius*side;
      const far=center.x-radius*side;
      control[1].lerpVectors(control[0],center,.34);
      control[1].x+=side*(.35+slack*.62);
      control[1].y-=slack*.94;
      control[1].z+=.44+slack*.32;
      control[2].set(near+side*.04,center.y-2.25,center.z+.32);
      for(let j=0;j<=6;j++){
        const angle=j*Math.PI/6;
        control[3+j].set(center.x+Math.cos(angle)*radius*side,center.y+Math.sin(angle)*radius,center.z+.32-j*.09);
      }
      control[9].set(far-side*.08,center.y-2.35,center.z-.22);
      control[10].lerpVectors(control[11],center,.42);
      control[10].x-=side*(.46+slack*.29);
      control[10].y-=slack*1.70;
      control[10].z-=.72+slack*.62;
      const stress=ease(t,breaks[i]-.51,breaks[i])*(1-ease(t,breaks[i],breaks[i]+.18));
      const radiusNow=(.036+.024*stress)*(1-ease(t,19.62+i*.14,21.38));
      // Separate meshes share the cut point right up to the moment the cord snaps.
      c.drawLower((u,target)=>trace(c,t,u*cut,'lower',target),radiusNow);
      c.drawUpper((u,target)=>trace(c,t,mix(cut,1,u),'upper',target),radiusNow*.92);
      const looping=ease(t,10.05,12.76)*(1-ease(t,14.57,16.26));
      const retreat=ease(t,breaks[i]-.46,breaks[i]);
      c.pulse.forEach((p,j)=>{
        p.visible=(looping>.045||stress>.045)&&t<breaks[i];
        if(!p.visible) return;
        const u=stress>.09?mix(.09,cut,retreat)-.011*j:fract((t-11)*.53+i*.17-j*.022);
        path.getPoint(Math.max(0,u),p.position);
        p.scale.setScalar((.12+.053*j)*(Math.max(looping,stress))*(1-.16*j));
      });
      path.getPoint(cut,tmp);
      const snap=t-breaks[i];
      c.flash.forEach((p,j)=>{
        p.visible=snap>=0&&snap<.47;
        if(!p.visible) return;
        const a=j*TAU/6+i;
        const distance=snap*3.9;
        p.position.set(tmp.x+Math.cos(a)*distance,tmp.y+Math.sin(a)*distance,tmp.z+Math.sin(a*2)*distance);
        p.scale.setScalar((.125+.055*random(i*6+j))*(1-ease(snap,0,.47)));
      });
    }
  }
  return {update, sample(i,t,u,target){return trace(rig[i%rig.length],t,u,'lower',target);}, cut};
}

export function makeLooseGlyphs(world,keep,compact,strings) {
  const count=compact?220:420, canvas=document.createElement('canvas');
  canvas.width=256;canvas.height=64;
  const ctx=canvas.getContext('2d');
  ctx.font='bold 48px monospace';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff';
  [...'+*#%'].forEach((ch,i)=>ctx.fillText(ch,i*64+32,32));
  const atlas=keep(new T.CanvasTexture(canvas));
  const geometry=keep(new T.BufferGeometry());
  const positions=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage);
  const glyphs=new Float32Array(count), lifetimes=new Float32Array(count);
  const origins=Array.from({length:count},()=>new T.Vector3());
  const offsets=Array.from({length:count},(_,i)=>new T.Vector3(random(i*5)*2-1,random(i*7+11),random(i*13+2)*2-1));
  for(let i=0;i<count;i++){
    glyphs[i]=i%4;
    lifetimes[i]=19.25+random(i*11+59)*1.84;
  }
  geometry.setAttribute('position',positions);
  geometry.setAttribute('glyph',new T.BufferAttribute(glyphs,1));
  geometry.setAttribute('born',new T.BufferAttribute(lifetimes,1));
  const material=keep(new T.ShaderMaterial({
    uniforms:{atlas:{value:atlas},time:{value:0},pixels:{value:720}},
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`attribute float glyph,born; uniform float time,pixels; varying float age,code;
      void main(){age=time-born;code=glyph;vec4 p=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*p;gl_PointSize=clamp(pixels*.28/max(1.,-p.z),5.,32.);}`,
    fragmentShader:`uniform sampler2D atlas;varying float age,code;
      void main(){float a=texture2D(atlas,vec2((code+gl_PointCoord.x)*.25,1.-gl_PointCoord.y)).a;
        float life=smoothstep(0.,.20,age)*(1.-smoothstep(2.15,3.1,age));
        gl_FragColor=vec4(mix(vec3(.47,.80,1.),vec3(1.,.82,.47),code/3.),a*life*.82);}`
  }));
  const glyphGroup=new T.Points(geometry,material);
  glyphGroup.frustumCulled=false;
  world.add(glyphGroup);
  function sample(i,t,result){
    const age=Math.max(0,t-lifetimes[i]),offset=offsets[i];
    const origin=origins[i];
    return result.set(origin.x+offset.x*age*2.7+Math.sin(age*3+i*.14)*age*.55,
      origin.y+(.85+offset.y*2.38)*age+.16*age**2,
      origin.z+offset.z*age*3.3+age*1.85);
  }
  const temp=new T.Vector3();
  return {count,sample,release:i=>21.22+random(i*7+12)*.69,
    seed(t){origins.forEach((origin,i)=>strings.sample(i,t,strings.cut*mix(.18,.98,random(i*3+47)),origin));},
    resize(height){material.uniforms.pixels.value=height;},
    update(t){
      glyphGroup.visible=t>=19.25;
      if(!glyphGroup.visible) return;
      material.uniforms.time.value=t;
      origins.forEach((_,i)=>{sample(i,t,temp);positions.setXYZ(i,temp.x,temp.y,temp.z);});
      positions.needsUpdate=true;
    }};
}
