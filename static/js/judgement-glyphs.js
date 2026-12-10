import * as T from '../vendor/three/three.module.min.js';

const random=i=>{
  const seed=Math.sin(i*53.176+6.283)*21731.476;
  return seed-Math.floor(seed);
};

export function makeCityGlyphs(world,keep,compact,windows) {
  const count=compact?220:420, canvas=document.createElement('canvas');
  canvas.width=256;canvas.height=64;
  const ctx=canvas.getContext('2d');
  ctx.font='bold 48px monospace';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff';
  [...'+*#%'].forEach((ch,i)=>ctx.fillText(ch,i*64+32,32));
  const atlas=keep(new T.CanvasTexture(canvas));
  const geometry=keep(new T.BufferGeometry());
  const positions=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage);
  const glyphs=new Float32Array(count), lifetimes=new Float32Array(count);
  const facing=windows.filter(({yaw,z,born})=>(yaw===0||yaw===Math.PI/2)&&z>-22&&born<19.1);
  const origins=Array.from({length:count},()=>new T.Vector3());
  const offsets=Array.from({length:count},(_,i)=>new T.Vector3(random(i*5)*2-1,random(i*7+11),random(i*13+2)*2-1));
  for(let i=0;i<count;i++){
    glyphs[i]=i%4;
    const index=Math.floor(random(i*11+59)*facing.length);
    const {x,y,z,yaw,born}=facing[index];
    lifetimes[i]=Math.max(18.46,born+.40)+random(i*7+1)*.86;
    origins[i].set(x+Math.sin(yaw)*.28,y+.10,z+Math.cos(yaw)*.28);

  }
  geometry.setAttribute('position',positions);
  geometry.setAttribute('glyph',new T.BufferAttribute(glyphs,1));
  geometry.setAttribute('born',new T.BufferAttribute(lifetimes,1));
  const material=keep(new T.ShaderMaterial({
    uniforms:{atlas:{value:atlas},time:{value:0},pixels:{value:720}},
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`attribute float glyph,born; uniform float time,pixels; varying float age,code;
      void main(){age=time-born;code=glyph;vec4 p=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*p;gl_PointSize=clamp(pixels*.52/max(1.,-p.z),5.,32.);}`,
    fragmentShader:`uniform sampler2D atlas;varying float age,code;
      void main(){float a=texture2D(atlas,vec2((code+gl_PointCoord.x)*.25,1.-gl_PointCoord.y)).a;
        float life=smoothstep(0.,.20,age)*(1.-smoothstep(2.75,4.30,age));
        gl_FragColor=vec4(mix(vec3(.82,.43,.20),vec3(1.,.90,.57),code/3.),a*life*.96);}`
  }));
  const glyphGroup=new T.Points(geometry,material);
  glyphGroup.frustumCulled=false;
  world.add(glyphGroup);
  function sample(i,t,result){
    const age=Math.max(0,t-lifetimes[i]),offset=offsets[i];
    const origin=origins[i];
    return result.set(origin.x+offset.x*age*.90+Math.sin(age*3+i*.14)*age*.55,
      origin.y+(2.82+offset.y*3.22)*age+.17*age**2,
      origin.z+offset.z*age*1.25+age*.88);
  }
  const temp=new T.Vector3();
  return {count,sample,release:i=>21.11+random(i*7+12)*.63,
    resize(height){material.uniforms.pixels.value=height;},
    update(t){
      glyphGroup.visible=t>=18.46;
      if(!glyphGroup.visible) return;
      material.uniforms.time.value=t;
      origins.forEach((_,i)=>{sample(i,t,temp);positions.setXYZ(i,temp.x,temp.y,temp.z);});
      positions.needsUpdate=true;
    }};
}
