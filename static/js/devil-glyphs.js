import * as T from '../vendor/three/three.module.min.js';
import {IMPACTS} from './devil-key.js';

const random=i=>{
  const seed=Math.sin(i*53.176+6.283)*21731.476;
  return seed-Math.floor(seed);
};

export function makeContactSparks(world,keep,compact,chamber,key) {
  const count=compact?33:72;
  const geometry=keep(new T.BufferGeometry());
  const positions=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('position',positions);
  const material=keep(new T.PointsMaterial({color:0xffc880,size:.105,transparent:true,
    depthWrite:false,blending:T.AdditiveBlending}));
  const cloud=new T.Points(geometry,material);
  cloud.frustumCulled=false;
  world.add(cloud);
  const start=new T.Vector3(),contact=new T.Vector3();
  return t=>{
    const i=IMPACTS.findIndex(hit=>t>=hit&&t<hit+.54);
    cloud.visible=i!==-1;
    if(!cloud.visible) return;
    const age=t-IMPACTS[i],weight=1-age/.54;
    material.opacity=weight*weight;
    if(i===2) key.contact(IMPACTS[i],start);
    for(let j=0;j<count;j++){
      if(i!==2){
        const angle=j%3===0?.34:j%3===1?.16:.68;
        chamber.sample(i,IMPACTS[i],angle,start);
      }
      const a=random(j+93)*Math.PI*2;
      const speed=(.3+random(j*3)*.7)*age*(i===2?3.9:5.2);
      contact.copy(start);
      contact.x+=Math.cos(a)*speed;
      contact.z+=Math.sin(a)*speed;
      contact.y+=random(j*7+1)*speed-age*age*2.1;
      positions.setXYZ(j,contact.x,contact.y,contact.z);
    }
    positions.needsUpdate=true;
  };
}

export function makeLooseGlyphs(world,keep,compact,chamber) {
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
    const gate=i%2;
    lifetimes[i]=(gate===0?17.30:18.75)+random(i*11+59)*.66;
    chamber.sample(gate,lifetimes[i],.045+random(i*3+47)*.41,origins[i]);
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
        float life=smoothstep(0.,.20,age)*(1.-smoothstep(2.75,4.30,age));
        gl_FragColor=vec4(mix(vec3(.75,.45,.23),vec3(1.,.81,.45),code/3.),a*life*.82);}`
  }));
  const glyphGroup=new T.Points(geometry,material);
  glyphGroup.frustumCulled=false;
  world.add(glyphGroup);
  function sample(i,t,result){
    const age=Math.max(0,t-lifetimes[i]),offset=offsets[i];
    const origin=origins[i];
    return result.set(origin.x+offset.x*age*1.25+Math.sin(age*3+i*.14)*age*.55,
      origin.y+(.22+offset.y*1.05)*age+.07*age**2,
      origin.z+offset.z*age*.85+age*1.12);
  }
  const temp=new T.Vector3();
  return {count,sample,release:i=>21.22+random(i*7+12)*.69,
    resize(height){material.uniforms.pixels.value=height;},
    update(t){
      glyphGroup.visible=t>=17.30;
      if(!glyphGroup.visible) return;
      material.uniforms.time.value=t;
      origins.forEach((_,i)=>{sample(i,t,temp);positions.setXYZ(i,temp.x,temp.y,temp.z);});
      positions.needsUpdate=true;
    }};
}
