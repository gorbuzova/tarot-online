import * as T from '../vendor/three/three.module.min.js';
import {ease,impact,noiseGLSL,random,starGeometry,strike,tau} from './star-world.js';

export const frostTime=14.32;
const tonality=[0xffdfa1,0x68dffc,0xa7a4ff,0xff9fca,0x87f6d2,0xf0f0d7];

export function fallingPosition(time,out){
  const u=T.MathUtils.clamp((time-10.0)/(strike-10.0),0,1);
  const fall=u*u*(.69+.31*u);
  return out.set(-8.1*(1-fall)+1.4*Math.sin(u*Math.PI),.18+13.4*(1-fall),
    impact.z-18*(1-fall)-2.4*Math.sin(u*Math.PI));
}

function makeComet(group,keep,shape){
  const time={value:0},opacity={value:0};
  const star=new T.Mesh(shape,keep(new T.ShaderMaterial({
    side:T.DoubleSide,transparent:true,uniforms:{time,opacity},
    vertexShader:`
      varying vec3 local,n,eye;void main(){local=position;n=normalMatrix*normal;
      vec4 view=modelViewMatrix*vec4(position,1.);eye=-view.xyz;gl_Position=projectionMatrix*view;}
    `,
    fragmentShader:`
      uniform float time,opacity;varying vec3 local,n,eye;
      ${noiseGLSL}
      void main(){
        float rim=1.-abs(dot(normalize(n),normalize(eye)));
        float veins=fbm(local.xy*13.+local.z*7.+vec2(time*.31,-time*.23));
        float facet=abs(dot(normalize(n),normalize(vec3(-.69,.55,.49))));
        vec3 c=mix(vec3(.12,.48,.89),vec3(1.,.73,.27),smoothstep(.19,.85,veins+.19*facet));
        c+=vec3(.29,.34,.29)*(rim*.67+facet*.44);
        gl_FragColor=vec4(c,opacity);
      }`
  })));
  group.add(star);
  const aura=new T.Mesh(keep(new T.PlaneGeometry(7.5,7.5)),keep(new T.ShaderMaterial({
    uniforms:{time,opacity},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`varying vec2 coord;void main(){coord=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 coord;uniform float time,opacity;
      void main(){
        float r=length(coord),a=atan(coord.y,coord.x);
        float jet=pow(.5+.5*cos(a*8.+time*.43),7.)*exp(-r*4.4);
        float c=exp(-r*r*13.)*.48+jet*.64;
        gl_FragColor=vec4(mix(vec3(.20,.42,.76),vec3(1.,.77,.35),exp(-r*3.)),c*opacity);
      }`,
  })));
  group.add(aura);
  const count=178,vertices=keep(new T.BufferGeometry());
  const coords=new T.Float32BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage);
  const ages=new T.Float32BufferAttribute(new Float32Array(count),1);
  vertices.setAttribute('position',coords);vertices.setAttribute('age',ages);
  const trail=new T.Points(vertices,keep(new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,uniforms:{time,opacity},
    vertexShader:`attribute float age;varying float wake;uniform float time;
      void main(){wake=age;vec4 p=modelViewMatrix*vec4(position,1.);
      gl_PointSize=clamp(115./-p.z*(.5+age*.95),1.6,19.);gl_Position=projectionMatrix*p;}`,
    fragmentShader:`varying float wake;uniform float opacity;
      void main(){float r=length(gl_PointCoord-.5)*2.;
      vec3 c=mix(vec3(.27,.53,.98),vec3(1.,.84,.48),wake);
      gl_FragColor=vec4(c,pow(max(0.,1.-r),1.2)*wake*opacity);}
    `,
  })));
  trail.frustumCulled=false;group.add(trail);
  const stream=keep(new T.BufferGeometry()),steps=66,indices=[];
  const streamPoints=new T.Float32BufferAttribute(new Float32Array((steps+1)*6),3);
  const texture=[];
  for(let i=0;i<=steps;i++){
    const u=i/steps,k=i*2;
    texture.push(u,0,u,1);
    if(i)indices.push(k-2,k-1,k,k,k-1,k+1);
  }
  stream.setIndex(indices);stream.setAttribute('position',streamPoints);
  stream.setAttribute('uv',new T.Float32BufferAttribute(texture,2));
  const wake=new T.Mesh(stream,keep(new T.ShaderMaterial({
    uniforms:{time,opacity},transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
    vertexShader:`varying vec2 coord;void main(){coord=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 coord;uniform float time,opacity;
      void main(){float band=pow(max(0.,1.-abs(coord.y*2.-1.)),2.);
      float flicker=.71+.29*sin(coord.x*45.+time*8.);
      vec3 c=mix(vec3(.40,.63,1.),vec3(1.,.91,.56),1.-coord.x);
      gl_FragColor=vec4(c,opacity*band*(1.-coord.x)*flicker*.67);}
    `,
  })));
  wake.frustumCulled=false;group.add(wake);
  const past=new T.Vector3(),before=new T.Vector3(),normal=new T.Vector3(),view=new T.Vector3();
  const point=new T.Vector3(),position=new T.Vector3();
  return {update(t,camera){
    const timeOn=ease(t,8.52,10.48)*(1-ease(t,strike-.09,strike+.12));
    star.visible=aura.visible=trail.visible=timeOn>.003;wake.visible=star.visible&&t>10.39;
    if(!star.visible)return;
    opacity.value=timeOn;time.value=t;
    fallingPosition(t,position);
    star.position.copy(position);aura.position.copy(position);aura.quaternion.copy(camera.quaternion);
    const fall=ease(t,10.3,strike);
    star.scale.setScalar(3.28+fall*.23);
    star.rotation.set(.16+fall*.7*Math.sin(t*3),.15+.9*fall,.15+t*.53+fall*.86);
    aura.scale.setScalar(1.19+.45*fall);
    const span=ease(t,10.1,12.05);
    for(let i=0;i<count;i++){
      const drift=random(i+2),angle=random(i+53)*tau,radius=(.19+drift*.51)*(1-span*.50);
      fallingPosition(Math.max(8.5,t-drift*1.52*span),point);
      const swirl=angle+t*(1.9+drift*.80);
      coords.setXYZ(i,point.x+Math.sin(swirl)*radius*(1+drift),point.y+Math.cos(swirl)*radius,
        point.z+(.5-random(i+83))*radius*2.7);
      ages.setX(i,(1-drift*.85)*(.4+.6*span));
    }
    coords.needsUpdate=ages.needsUpdate=true;
    if(wake.visible){
      for(let i=0;i<=steps;i++){
        const u=i/steps,at=Math.max(10.02,t-u*1.69*span);
        fallingPosition(at,past);fallingPosition(at-.037,before);
        view.copy(camera.position).sub(past);
        normal.crossVectors(before.sub(past),view).normalize().multiplyScalar(.14+u*.45);
        streamPoints.setXYZ(i*2,past.x-normal.x,past.y-normal.y,past.z-normal.z);
        streamPoints.setXYZ(i*2+1,past.x+normal.x,past.y+normal.y,past.z+normal.z);
      }
      streamPoints.needsUpdate=true;
    }
  }};
}

function makeCrown(group,keep,compact,opacity){
  const time={value:0};
  const width=compact?75:124,height=compact?14:22,positions=[],indices=[];
  for(let layer=0;layer<3;layer++){
    const start=positions.length/3;
    for(let y=0;y<=height;y++)for(let x=0;x<=width;x++){
      positions.push(x/width,y/height,layer);
      if(y&&x){const j=start+y*(width+1)+x;indices.push(j,j-1,j-width-1,j-1,j-width-2,j-width-1);}
    }
  }
  const geo=keep(new T.BufferGeometry());
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));geo.setIndex(indices);
  const mesh=new T.Mesh(geo,keep(new T.ShaderMaterial({
    side:T.DoubleSide,transparent:true,depthWrite:false,uniforms:{time,opacity},
    vertexShader:`
      uniform float time;varying vec3 sheet,coord;
      vec3 crown(vec3 v){
        float age=time-${strike.toFixed(2)},phase=clamp(age,0.,1.62)/1.62;
        float a=v.x*6.283,vv=v.y,layer=v.z;
        float scallop=pow(.5+.5*sin(a*(7.+layer*2.)+layer*.9),2.6);
        float tongues=pow(.5+.5*cos(a*13.+.72),4.);
        float launch=smoothstep(0.,.77,age);
        float rim=(.58+1.6*scallop+.75*tongues)*pow(vv,2.1);
        float r=.36+phase*(2.+layer*.73)+vv*(.56+.61*scallop)+(1.-(1.-vv)*(1.-vv))*.83
          +.24*sin(vv*7.+a*4.+age*4.)+.24*layer;
        float y=launch*(vv*(3.25-layer*.88)+rim)*(1.-smoothstep(1.33,2.36,age)*.72);
        y+=sin(a*5.+vv*10.+age*3.)*.28*vv;
        return vec3(r*cos(a)+.21*vv*sin(a*3.+age),y,r*sin(a)-12.);
      }
      void main(){sheet=position;coord=crown(position);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(coord,1.);}
    `,
    fragmentShader:`
      uniform float time,opacity;varying vec3 sheet,coord;
      ${noiseGLSL}
      void main(){
        float age=time-${strike.toFixed(2)},edge=pow(sheet.y,4.);
        float rip=fbm(vec2(sheet.x*70.+time*.82,sheet.y*14.+sheet.z*6.));
        float seams=pow(.5+.5*sin(sheet.x*225.+sheet.y*14.+rip*6.),3.);
        vec3 c=mix(vec3(.072,.55,.76),vec3(.63,.91,.98),edge*.56+seams*.36);
        c=mix(c,vec3(.83,.56,.99),.46*smoothstep(.35,.68,rip)*sheet.y);
        float fade=smoothstep(0.,.19,age)*(1.-smoothstep(1.75,2.52,age));
        gl_FragColor=vec4(c,opacity*fade*(.15+edge*.43+seams*.24)*smoothstep(.14,.43,rip));
      }`,
  })));
  mesh.renderOrder=4;mesh.frustumCulled=false;group.add(mesh);
  return {update(t){time.value=t;mesh.visible=t>=strike&&t<15.43;}};
}

export function makeImpact(group,keep,compact,opacity){
  const shape=keep(starGeometry());
  const comet=makeComet(group,keep,shape);
  const crown=makeCrown(group,keep,compact,opacity);
  const count=compact?1024:2250,largeCount=compact?24:48;
  const time={value:0},reflection={value:null};
  const glass=(geometry,size)=>new T.InstancedMesh(geometry,keep(new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{time,opacity,reflection},
    vertexShader:`varying vec3 n,eye,local;void main(){
      local=position;n=normalMatrix*mat3(instanceMatrix)*normal;
      vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);eye=-p.xyz;gl_Position=projectionMatrix*p;
    }`,
    fragmentShader:`varying vec3 n,eye,local;uniform float time,opacity;uniform sampler2D reflection;
      void main(){
        vec3 N=normalize(n),E=normalize(eye);
        float rim=pow(1.-abs(dot(N,E)),1.9);
        float spec=pow(max(0.,dot(N,normalize(vec3(-.42,.51,.75)))),18.);
        float current=pow(.5+.5*sin(local.y*16.+local.x*12.+local.z*5.+time*3.1),4.);
        vec2 uv=vec2(.5)-N.xy*vec2(.48,.39);
        vec3 landscape=texture2D(reflection,uv+vec2(.016*sin(time*2.+local.z*7.),0.)).rgb;
        vec3 tint=mix(vec3(.12,.58,.77),vec3(.72,.76,1.),rim*.7+current*.2);
        gl_FragColor=vec4(tint+spec*.6+landscape*.59,(rim*.62+spec*.48+current*.105+.045)*opacity);
      }`,
  })),size);
  const drops=glass(keep(new T.IcosahedronGeometry(1,0)),count);
  const large=glass(keep(new T.SphereGeometry(1,25,17)),largeCount);
  large.renderOrder=7;drops.renderOrder=6;
  const stars=new T.InstancedMesh(shape,keep(new T.MeshBasicMaterial({side:T.DoubleSide,
    transparent:true,opacity:.91,blending:T.AdditiveBlending,depthWrite:false})),count);
  for(const item of [drops,large,stars]){
    item.instanceMatrix.setUsage(T.DynamicDrawUsage);item.frustumCulled=false;group.add(item);
  }
  const data=[],tint=new T.Color(),dummy=new T.Object3D();
  for(let i=0;i<count;i++){
    const angle=i*2.399963,reach=.65+random(i+44)**.63*8.15, height=.42+random(i+65)**1.05*5.2;
    const size=i<largeCount?.095+random(i+201)**2*.38:.018+random(i+31)**2*.103;
    const stop=[Math.cos(angle)*reach,height,impact.z+Math.sin(angle)*reach*.83];
    if(i===0)stop.splice(0,3,-.56,2.61,-8.70);
    const light=14.66+Math.min(.83,reach*.085)+random(i+97)*.60;
    data.push({angle,stop,size:i===0?.73:size,light:i===0?14.51:light,spin:.57+random(i+121)*2.1});
    tint.setHex(tonality[i%tonality.length]).multiplyScalar(.79+.60*random(i+12));
    stars.setColorAt(i,tint);
  }
  function positionAt(t,d,point){
    const phase=T.MathUtils.clamp((t-strike)/(frostTime-strike),0,1);
    const reach=1-(1-phase)**2.4;
    const up=Math.sin(phase*Math.PI*.5);
    const launch=Math.max(0,t-d.light);
    const rise=ease(t,d.light,d.light+.63)*launch;
    const traverse=ease(t,16.37,19.04);
    point.set(d.stop[0]*reach+traverse*(7.3+3.46*Math.cos(d.angle))+rise*.28*Math.sin(d.angle+t),
      d.stop[1]*up+rise*(.42+.86*Math.cos(d.angle)**2)+.052*Math.sin(d.angle+t*2.2)*reach,
      impact.z+(d.stop[2]-impact.z)*reach+traverse*(-2.3+1.18*Math.sin(d.angle)));
  }
  return {setReflection(texture){reflection.value=texture;}, update(t,camera,low){
    comet.update(t,camera);crown.update(t);time.value=t;
    const active=t>=strike&&t<22.6;
    for(const m of [drops,large,stars])m.visible=active;
    if(!active)return;
    const limit=low?Math.round(count*.58):count;
    drops.count=stars.count=limit;
    const fade=1-ease(t,20.78,22.26);
    for(let i=0;i<limit;i++){
      const d=data[i];positionAt(t,d,dummy.position);
      const ignite=ease(t,d.light,d.light+.50);
      const shell=i===0?1-ease(t,15.05,15.73):1-ignite;
      const size=d.size*ease(t,strike,strike+.19)*shell*fade;
      dummy.rotation.set(t*.82+d.angle,t*.71+d.angle,.19*Math.sin(t*2+d.angle));
      dummy.scale.set(size*.80,size*(1.19+.45*(1-ease(t,strike,frostTime))),size*.84);
      dummy.updateMatrix();
      if(i<largeCount){large.setMatrixAt(i,dummy.matrix);dummy.scale.setScalar(0);dummy.updateMatrix();}
      drops.setMatrixAt(i,dummy.matrix);
      const flare=d.size*(i===0?.49+.56*ease(t,15.38,16.3):.74+.58*ease(t,d.light,d.light+1.23))
        *ease(t,d.light,d.light+(i===0?.61:.24))*fade;
      dummy.rotation.set(t*d.spin*.56+d.angle,t*d.spin*.58,d.angle+t*d.spin);
      dummy.scale.setScalar(flare);dummy.updateMatrix();stars.setMatrixAt(i,dummy.matrix);
    }
    for(const item of [drops,large,stars])item.instanceMatrix.needsUpdate=true;
    stars.material.opacity=.92*opacity.value;
  }};
}
