import * as T from '../vendor/three/three.module.min.js';
import {TAU,ease,mix,random,strand,v} from './strength-sculpt.js';
import {ember} from './strength-valley.js';

const ribbons=9;
const horizon=v(.03,3.8,1.58);
const flareOrigin=v(-.42,4.29,2.52);
const copper=new T.Color(0xe4a479),light=[0xffd488,0xffa567,0xaedfd0,0xe9aaf0].map(x=>new T.Color(x));
export function harmonyAt(t){return ease(t,16.22,19.96);}
export function flameAt(t){
  const spark=ease(t,11.46,13.13),shield=ease(t,15.64,17.41);
  return spark*(.14+.085*Math.sin(t*13)+.085*Math.sin(t*22)+shield*.81);
}

function windPoint(i,u,c,t,out){
  const settle=harmonyAt(t);
  const a=i*.89+u*(5.2+.49*Math.sin(i))+.48*t;
  const chatter=Math.sin(u*19.0+i*1.1-t*6.)*.53+Math.cos(u*32+t*8+i)*.14;
  const shelter=Math.exp(-((u-.56)**2)*13)*ease(t,14.25,17.1);
  const sweep=1+.64*Math.cos(i*2.7);
  const x=(u-.51)*(24+i*.52)+Math.sin(u*7.5+t*2.8+i)*sweep;
  const y=.55+i*.46+(chatter+c*.67)*(1.2-.6*settle)+shelter*(.55+((i%3)*.95));
  const z=(i%3-1)*3.49+Math.sin(i*1.1)*2.1+Math.cos(u*8.6-t*2.8+i)*1.75+c*.59;
  const pulse=ease(t,12.72,13.03)*(1-ease(t,13.25,14.36));
  const radius=Math.hypot(x*.69,y-4.1,z-2.6);
  const push=pulse*Math.exp(-((radius-(t-12.72)*8.)**2)*.49);
  out.set(x,y+push*1.7,z+push*2.3);
  const release=ease(t,20.72,22.72);
  const ring=(2.65+i*.62+u*1.18+release*(1.8+i*.35));
  const arch=ring*(.67+.12*Math.sin(a+i));
  const xCalm=horizon.x+Math.cos(a)*ring+c*.86;
  const yCalm=horizon.y-.9+Math.sin(a+i*.33)*arch*.79+.88*Math.sin(a*2.0)+c*(.88+i*.08);
  const zCalm=horizon.z+Math.sin(a)*ring*.86+.38*i+release*3.1*u;
  out.set(mix(out.x,xCalm,settle),mix(out.y,yCalm,settle),mix(out.z,zCalm,settle));
  const root=ease(t,19.65,20.54)*(1-ease(t,21.32,22.26))*(1-ease(u,0,.48));
  out.x=mix(out.x,-.42+Math.cos(i*.83)*(1.08+u*1.6)+c*.20,root);
  out.y=mix(out.y,4.24+Math.sin(i*.83)*(.92+u*1.5)+c*.23,root);
  out.z=mix(out.z,2.1-.22*Math.sin(i)+u*1.8+c*.2,root);
  return out;
}

const ribbonVertex=[
  'varying vec2 tex;varying vec3 world;',
  'void main(){tex=uv;world=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}'
].join('\n');

const ribbonFrag=String.raw`
  uniform float seconds,calm,visibility;
  varying vec2 tex;varying vec3 world;
  void main(){
    float row=tex.y*2.-1.;
    float folds=sin(tex.x*36.-seconds*5.+row*12.+world.z*.8);
    float threads=pow(.5+.5*sin(row*41.+folds*.66+tex.x*7.),4.);
    float broad=pow(.5+.5*sin(row*13.+folds*.71),2.);
    float fabric=pow(max(0.,1.-abs(row)),1.44)*pow(sin(tex.x*3.141592),.6);
    float sparks=pow(max(0.,sin(tex.x*148.-seconds*13.+row*23.)),8.)*threads;
    vec3 dust=mix(vec3(.44,.251,.18),vec3(.69,.46,.39),folds*.25+.28);
    vec3 peach=vec3(.99,.52,.24);
    vec3 silk=mix(peach,vec3(.34,.95,.85),.5+.5*sin(world.z*.41+tex.x*8.+world.y*.31));
    silk=mix(silk,vec3(.98,.75,.41),.45+broad*.34);
    vec3 color=mix(dust,silk,calm);
    float density=mix(.35,.91,calm);
    gl_FragColor=vec4(color,visibility*fabric*(.16+threads*.42+broad*.41+sparks*.37)*density);
  }
`;

function sheets(parent,keep,compact,uniforms){
  const rings=compact?75:114,cols=6,verts=(rings+1)*(cols+1);
  const pos=new T.BufferAttribute(new Float32Array(verts*ribbons*3),3).setUsage(T.DynamicDrawUsage);
  const uv=[],idx=[],point=v();
  for(let i=0;i<ribbons;i++)for(let row=0;row<=rings;row++)for(let col=0;col<=cols;col++){
    uv.push(row/rings,col/cols);
    if(row===rings||col===cols)continue;
    const k=verts*i+row*(cols+1)+col,next=k+cols+1;
    idx.push(k,k+1,next,k+1,next+1,next);
  }
  const geo=keep(new T.BufferGeometry());
  geo.setAttribute('position',pos);geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(idx);
  const mat=keep(new T.ShaderMaterial({uniforms,vertexShader:ribbonVertex,fragmentShader:ribbonFrag,
    transparent:true,depthWrite:false,side:T.DoubleSide}));
  const mesh=new T.Mesh(geo,mat);mesh.frustumCulled=false;mesh.renderOrder=10;parent.add(mesh);
  return (t,coarse)=>{
    const count=coarse?ribbons-2:ribbons;
    geo.setDrawRange(0,count*rings*cols*6);
    for(let i=0;i<count;i++)for(let row=0;row<=rings;row++)for(let col=0;col<=cols;col++){
      windPoint(i,row/rings,col/cols*2-1,t,point);
      pos.setXYZ(verts*i+row*(cols+1)+col,point.x,point.y,point.z);
    }
    pos.needsUpdate=true;
  };
}

function roarWave(parent,keep,uniforms){
  const geo=keep(new T.SphereGeometry(1,48,21,-1.23,2.46,.34,2.49));
  const wave=new T.Mesh(geo,keep(new T.ShaderMaterial({
    uniforms,transparent:true,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`varying vec2 p;void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;uniform float seconds,visibility;void main(){
      float profile=pow(max(0.,sin(p.x*3.14159)*sin(p.y*3.14159)),1.5);
      float rings=pow(.5+.5*sin(p.y*27.+.23*sin(p.x*9.)),4.);
      float env=smoothstep(12.74,12.96,seconds)*(1.-smoothstep(13.46,14.06,seconds));
      gl_FragColor=vec4(.73,.59,.54,profile*env*visibility*(.09+rings*.39));
    }`
  })));
  wave.renderOrder=8;parent.add(wave);
  return t=>{
    const distance=Math.max(0,t-12.75)*8.5;
    wave.visible=t>12.75&&t<14.06;
    wave.position.copy(flareOrigin);wave.position.y+=.14;wave.position.z+=distance*.48;
    wave.rotation.y=Math.PI*.22;
    wave.scale.set(distance*.79,distance*.57,distance*.58);
  };
}

function flame(parent,keep,uniforms){
  const fire=new T.Group();fire.position.copy(ember);fire.renderOrder=11;parent.add(fire);
  const mat=keep(new T.ShaderMaterial({
    uniforms,side:T.DoubleSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`uniform float seconds,calm;varying vec2 p;void main(){
      p=uv;vec3 form=position;float u=uv.y*uv.y;
      form.x+=u*(.65-.54*calm+.20*sin(seconds*11.+uv.y*10.));
      form.z+=u*.20*sin(seconds*7.3+uv.y*9.);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(form,1.);
    }`,
    fragmentShader:`uniform float seconds,visibility;varying vec2 p;void main(){
      float lick=.50+.50*sin(p.x*12.+p.y*23.-seconds*14.);
      float taper=pow(max(0.,sin(p.y*3.14159)),.48);
      vec3 color=mix(vec3(1.,.15,.016),vec3(1.,.86,.27),max(0.,1.-p.y)*.65+lick*.34);
      gl_FragColor=vec4(color,(.40+.55*lick)*taper*visibility);
    }`
  }));
  for(let i=0;i<5;i++){
    const geo=keep(strand([v(0,0,0),v(-.05,.26,.03),v(.06,.68,-.08),v(.13,1.12,.02)],
      [.085,.19,.102,.008],11,19));
    const lick=new T.Mesh(geo,mat);
    lick.rotation.y=i*TAU/5;lick.position.x=Math.cos(i*TAU/5)*.11;lick.scale.y=.68+random(i+33)*.47;
    fire.add(lick);
  }
  const haloMat=keep(new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
    vertexShader:`varying vec2 p;void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float visibility;varying vec2 p;void main(){
      float d=max(0.,1.-length(p-.5)*2.);
      gl_FragColor=vec4(1.,.44,.095,d*d*d*.65*visibility);
    }`
  }));
  const halo=new T.Mesh(keep(new T.PlaneGeometry(1.34,1.34)),haloMat);halo.position.y=.35;fire.add(halo);
  return (t,camera)=>{
    const heat=flameAt(t);
    fire.visible=t>=12.45&&t<22.6;
    const height=(.06+heat)*(1-ease(t,21.5,22.6));
    fire.scale.set(.64+height*.56,height,.64+height*.56);
    halo.quaternion.copy(camera.quaternion);
  };
}

export function makeStorm(parent,keep,compact){
  const uniforms={seconds:{value:0},calm:{value:0},visibility:{value:0}};
  const updateSheets=sheets(parent,keep,compact,uniforms);
  const updateRoar=roarWave(parent,keep,uniforms);
  const updateFire=flame(parent,keep,uniforms);
  const count=compact?1500:2900;
  const geo=keep(new T.BufferGeometry());
  const positions=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage);
  const colors=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage);
  const sizes=new Float32Array(count);
  for(let i=0;i<count;i++)sizes[i]=.46+random(i+13)**1.9*2.8;
  geo.setAttribute('position',positions);geo.setAttribute('tint',colors);
  geo.setAttribute('size',new T.BufferAttribute(sizes,1));
  const mat=keep(new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`attribute float size;attribute vec3 tint;varying vec3 c;void main(){
      c=tint;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;
      gl_PointSize=clamp(size*39./max(-p.z,1.),.65,7.5);
    }`,
    fragmentShader:`varying vec3 c;uniform float visibility;void main(){
      float d=1.-length(gl_PointCoord-.5)*1.98;
      gl_FragColor=vec4(c,max(0.,d)*visibility*.89);
    }`,
  }));
  const dust=new T.Points(geo,mat);dust.frustumCulled=false;dust.renderOrder=12;parent.add(dust);
  const point=v(),tint=new T.Color();
  function sample(i,t,out){
    const u=T.MathUtils.euclideanModulo(random(i+21)+t*(.09+.04*random(i+14)),1);
    windPoint(i%ribbons,u,random(i+8)*2-1,t,out);
    out.y+=(random(i+127)-.5)*1.6;
    out.z+=(random(i+133)-.5)*2.1;
    return out;
  }
  return {count,release:i=>21.48+random(i+10)*1.07,sample,update(t,alpha,harmony,coarse,camera){
    uniforms.seconds.value=t;uniforms.calm.value=harmony;
    uniforms.visibility.value=alpha*(1-ease(t,22.05,23.04));
    updateFire(t,camera);updateRoar(t);updateSheets(t,coarse);
    const active=coarse?Math.floor(count*.49):count;
    geo.setDrawRange(0,active);
    for(let i=0;i<active;i++){
      sample(i,t,point);
      if(i%11===0&&t>13.33){
        const lift=T.MathUtils.euclideanModulo(random(i+15)+t*.34,1);
        const spark=(i%23)*.71+t;
        point.copy(ember).add(v(Math.sin(spark)*lift*.8+.69*lift*(1-harmony),flameAt(t)*lift*2.7,Math.cos(spark)*lift*.69));
        tint.setHex(0xffbf5c).multiplyScalar((1-lift)*ease(t,13.33,13.9));
      }else{
        const glow=.30+random(i+514)*.51;
        tint.copy(copper).lerp(light[i%4],harmony*.93).multiplyScalar(glow);
      }
      positions.setXYZ(i,point.x,point.y,point.z);colors.setXYZ(i,tint.r,tint.g,tint.b);
    }
    positions.needsUpdate=colors.needsUpdate=true;
  }};
}
