import * as T from '../vendor/three/three.module.min.js';
import {TAU,ease,mix,random,v} from './strength-sculpt.js';
import {discipline,pearl} from './strength-dragon-head.js';

const lanes=6;
const lastBreath=v(-.17,8.26,2.98);
export const concentration=t=>ease(t,16.56,19.36);
export const heat=t=>ease(t,12.06,13.07)*(1-ease(t,21.69,23.18));

function current(i,u,t,mouth,out){
  const calm=discipline(t),inward=concentration(t);
  const scatter=.26+.58*(1-calm);
  const phase=i*.65+(t-12.5)*(.92-calm*.52);
  const a=u*(5.2+i*.33)+phase;
  const pulse=Math.sin(a*3+u*5-t*5.2);
  const reach=4.18+i*.66+u*.88+scatter*pulse*.92;
  const funnel=1-inward*ease(u,-.26,.84)*.92;
  const ordered=ease(t,18.48,19.74);
  const orbit=2.27+i*.34+u*.45;
  const radius=mix(reach*funnel,orbit,ordered*(1-ease(u,.54,1)*.92));
  const surge=ease(t,12.04,13.48)*(1-ease(t,15.2,17.09));
  out.set(
    pearl.x+Math.cos(a)*radius,
    pearl.y+Math.sin(a+.16*i)*radius*.72+scatter*Math.sin(u*19-t*3+i)*1.13,
    pearl.z+Math.sin(a-.69)*radius*.62+.55*Math.cos(i*1.72)+scatter*Math.cos(a*2.7+t*.85)-ordered*1.28-calm*(1.-ordered)*2.65
  );
  const tether=surge*(1-ease(u,.06,.37));
  const spin=i*TAU/lanes+t*4.3+u*11;
  out.x=mix(out.x,mouth.x+u*(8.1+i*.36),tether);
  out.y=mix(out.y,mouth.y-u*2.62+u*Math.cos(spin)*1.9,tether);
  out.z=mix(out.z,mouth.z+u*5.18+u*Math.sin(spin)*1.58,tether);
  const lift=ease(t,20.78,22.58);
  out.x+=lift*(3.92*Math.cos(a*.81)+.52*(i-2));
  out.y+=lift*(2.45*Math.sin(a)-.45);
  out.z+=lift*(1.60+u*3.48+Math.sin(a+i));
  return out;
}

const filamentVertex=[
  'varying vec3 world,n; varying vec2 tex;',
  'void main(){tex=uv;world=position;n=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}'
].join('\n');

const filamentFragment=String.raw`
  uniform float t,alpha,calm,pearlGlow;
  uniform vec3 mouth;
  varying vec2 tex;
  varying vec3 world,n;
  void main(){
    vec3 v=normalize(cameraPosition-world),normal=normalize(n);
    float edge=pow(1.-abs(dot(v,normal)),2.);
    float x=tex.x*30.-t*8.;
    float wave=.5+.5*sin(x+4.*sin(18.8*tex.y+x*.26)+world.y*1.7);
    float hair=pow(.5+.5*sin(x*1.25+tex.y*64.+world.z*2.2),3.);
    float leaf=wave*(.51+hair*.49);
    vec3 red=mix(vec3(.58,.061,.013),vec3(1.,.43,.081),leaf);
    vec3 gold=mix(vec3(.81,.37,.09),vec3(1.,.89,.44),leaf*.88+edge*.12);
    vec3 color=mix(red,gold,calm*.96)+vec3(.69,.37,.04)*pow(leaf,3.)+edge*.075;
    float tail=pow(sin(3.141593*tex.x),.24);
    float foreground=smoothstep(3.30,7.88,world.z);
    float dense=mix(.84,.24,calm*.68+foreground*.25);
    float nearHead=1.-smoothstep(1.0,3.8,length(vec2((world.x-mouth.x)*1.13,world.y-mouth.y)));
    float jet=smoothstep(.15,.55,tex.x);
    float clearFace=1.-.77*nearHead*jet;
    gl_FragColor=vec4(color,alpha*tail*(.22+wave*.36+edge*.14)*dense*(1.-pearlGlow*.37)*clearFace);
  }
`;

function volumes(parent,keep,compact,uniforms){
  const steps=compact?62:87,sides=compact?7:10,stride=(steps+1)*(sides+1);
  const pos=new T.BufferAttribute(new Float32Array(stride*lanes*3),3).setUsage(T.DynamicDrawUsage);
  const nor=new T.BufferAttribute(new Float32Array(stride*lanes*3),3).setUsage(T.DynamicDrawUsage);
  const uv=[],idx=[];
  for(let i=0;i<lanes;i++)for(let row=0;row<=steps;row++)for(let col=0;col<=sides;col++){
    uv.push(row/steps,col/sides);
    if(row===steps||col===sides)continue;
    const k=stride*i+row*(sides+1)+col,next=k+sides+1;idx.push(k,k+1,next,k+1,next+1,next);
  }
  const geo=keep(new T.BufferGeometry());
  geo.setAttribute('position',pos);geo.setAttribute('normal',nor);
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(idx);
  const material=keep(new T.ShaderMaterial({
    uniforms,vertexShader:filamentVertex,fragmentShader:filamentFragment,
    transparent:true,depthWrite:false,side:T.DoubleSide
  }));
  const ribbons=new T.Mesh(geo,material);ribbons.frustumCulled=false;ribbons.renderOrder=5;parent.add(ribbons);
  const p=v(),tangent=v(),axis=v(),binormal=v(),normal=v(),up=v(0,1,0),fallback=v(0,0,1);
  return (t,mouth,coarse)=>{
    const strength=heat(t);
    ribbons.visible=strength>.008;
    if(!ribbons.visible)return;
    const active=coarse?lanes-1:lanes;
    geo.setDrawRange(0,active*steps*sides*6);
    const reach=ease(t,12,14.27),focus=discipline(t),pearlGlow=concentration(t);
    for(let i=0;i<active;i++)for(let row=0;row<=steps;row++){
      const u=row/steps,station=u*mix(reach,reach*reach,.50*i/(lanes-1));
      current(i,station,t,mouth,p);
      current(i,station+.009,t,mouth,tangent).sub(p).normalize();
      axis.crossVectors(tangent,Math.abs(tangent.y)>.94?fallback:up).normalize();
      binormal.crossVectors(tangent,axis).normalize();
      for(let j=0;j<=sides;j++){
        const a=j/sides*TAU;
        const jagged=.76+.28*Math.sin(a*3+u*19-t*8.13+i)+.10*Math.sin(a*5-u*44+t*4.9);
        const bulk=.09+Math.sin(Math.PI*u)**.52*(.72+i*.075);
        const radius=bulk*jagged*strength*(1-focus*.39)*(1-pearlGlow*.64)
          *(1-.79*ease(t,21.1,22.52));
        normal.copy(axis).multiplyScalar(Math.cos(a)).addScaledVector(binormal,Math.sin(a));
        const k=stride*i+row*(sides+1)+j;
        pos.setXYZ(k,p.x+normal.x*radius,p.y+normal.y*radius,p.z+normal.z*radius);
        nor.setXYZ(k,...normal);
      }
    }
    pos.needsUpdate=nor.needsUpdate=true;
  };
}

function makePearl(parent,keep,uniforms){
  const ball=new T.Mesh(keep(new T.SphereGeometry(1,48,32)),keep(new T.ShaderMaterial({
    uniforms,transparent:true,
    vertexShader:`varying vec3 p,n,eye;void main(){
      p=position;n=normalMatrix*normal;vec4 a=modelViewMatrix*vec4(position,1.);
      eye=-a.xyz;gl_Position=projectionMatrix*a;
    }`,
    fragmentShader:`uniform float t,alpha,pearlGlow; varying vec3 p,n,eye;
    void main(){
      float r=pow(1.-abs(dot(normalize(n),normalize(eye))),2.);
      float fold=cos(p.z*11.+p.y*6.-t*2.17);
      float vein=pow(.5+.5*sin(p.z*27.+p.x*19.+fold*2.5+t*4.1),5.);
      float cloud=.5+.5*sin(p.x*7.+cos(p.y*11.+t*2.5)*1.4+p.z*8.);
      vec3 c=mix(vec3(.77,.26,.061),vec3(1.,.96,.68),.44+cloud*.48);
      c+=vec3(.44,.36,.15)*(.45*vein+r*.47);
      gl_FragColor=vec4(c,alpha*pearlGlow*(.90+r*.10));
    }`
  })));
  ball.position.copy(pearl);ball.position.z+=.45;ball.renderOrder=7;parent.add(ball);
  const veil=new T.Mesh(keep(new T.PlaneGeometry(5.1,5.1)),keep(new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
    vertexShader:`varying vec2 p;void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float alpha,pearlGlow;varying vec2 p;void main(){
      float r=length(p-.5)*2.;
      float envelope=pow(max(0.,1.-r),2.6);
      gl_FragColor=vec4(.94,.52,.11,envelope*pearlGlow*alpha*.73);
    }`
  })));
  veil.position.copy(ball.position);veil.renderOrder=8;parent.add(veil);
  return (t,camera)=>{
    const form=ease(t,17.21,19.26)*(1-ease(t,21.34,22.78));
    ball.visible=veil.visible=form>.008;
    ball.scale.setScalar(.23+(1.01+.045*Math.sin(t*3.31))*form);
    ball.rotation.set(t*.48,t*1.1,t*.27);
    veil.quaternion.copy(camera.quaternion);veil.scale.setScalar(.53+form*.52);
  };
}

export function makeDragonFire(parent,keep,compact){
  const uniforms={t:{value:0},alpha:{value:0},calm:{value:0},pearlGlow:{value:0},mouth:{value:v()}};
  const updateVolumes=volumes(parent,keep,compact,uniforms);
  const updatePearl=makePearl(parent,keep,uniforms);
  const count=compact?1500:2500;
  const geometry=keep(new T.BufferGeometry());
  const positions=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage);
  const sizes=new Float32Array(count);
  const scatter=new Float32Array(count),phase=new Float32Array(count),speed=new Float32Array(count);
  for(let i=0;i<count;i++){
    sizes[i]=.37+random(i+41)**3*2.5;
    scatter[i]=.18+random(i+72)*.89;
    phase[i]=random(i+61);speed[i]=.12+.10*random(i+49);
  }
  geometry.setAttribute('position',positions);geometry.setAttribute('size',new T.BufferAttribute(sizes,1));
  const motes=new T.Points(geometry,keep(new T.ShaderMaterial({
    uniforms,transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    vertexShader:`attribute float size;varying float strength;void main(){
      vec4 view=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*view;
      gl_PointSize=clamp(size*47./max(1.,-view.z),.66,8.8);strength=min(1.,size);
    }`,
    fragmentShader:`uniform float alpha,calm;varying float strength;void main(){
      float r=max(0.,1.-length(gl_PointCoord-.5)*1.98);
      gl_FragColor=vec4(1.,.44+.40*calm,.10+.29*calm,alpha*r*(.55+.45*strength));
    }`
  })));
  motes.frustumCulled=false;motes.renderOrder=9;parent.add(motes);
  const point=v();
  function sample(i,t,out,mouth=lastBreath){
    const u=T.MathUtils.euclideanModulo(phase[i]+t*speed[i],1);
    current(i%lanes,u,t,mouth,out);
    const a=phase[i]*TAU+t*2.4+i;
    let width=scatter[i]*(1-.69*concentration(t));
    const loosen=ease(t,20.49,22.78);
    width+=loosen*1.16;
    out.x+=Math.cos(a)*width;out.y+=Math.sin(a)*width;
    out.z+=Math.cos(a+u*5)*width;
    if(i%5===0&&t>20.44){
      const shake=phase[i]*TAU+t*1.61;
      const carried=ease(t,20.44+phase[i]*.29,22.56);
      const seed=ease(t,20.44,20.83)*(1-carried*.89);
      out.x=mix(out.x,mouth.x+Math.cos(shake)*(1.36+scatter[i])*1.34,seed);
      out.y=mix(out.y,mouth.y+.38+Math.sin(shake)*(.83+scatter[i]),seed);
      out.z=mix(out.z,mouth.z-.89+Math.sin(shake*2)*.82,seed);
    }
    return out;
  }

  return {count,release:i=>21.56+phase[i]*1.17,sample,update(t,alpha,mouth,coarse,camera){
    const strength=heat(t);
    uniforms.t.value=t;
    uniforms.mouth.value.copy(mouth);
    uniforms.alpha.value=alpha*strength;
    uniforms.calm.value=discipline(t);
    uniforms.pearlGlow.value=concentration(t);
    updateVolumes(t,mouth,coarse);
    updatePearl(t,camera);
    motes.visible=strength>.009;
    if(!motes.visible)return;
    const active=coarse?Math.floor(count*.56):count;
    geometry.setDrawRange(0,active);
    for(let i=0;i<active;i++){
      sample(i,t,point,mouth);
      positions.setXYZ(i,...point);
    }
    positions.needsUpdate=true;
  }};
}
