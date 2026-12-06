import * as T from '../vendor/three/three.module.min.js';
import {TAU,ease,lampPosition,random,route,v} from './hermit-route.js';

function lightStreams(group,keep,uniforms,compact){
  const count=compact?3:4,steps=compact?48:68,buffer=new Float32Array(count*(steps+1)*6);
  const position=new T.BufferAttribute(buffer,3).setUsage(T.DynamicDrawUsage);
  const uv=[],idx=[],origins=[];
  for(let i=0;i<count;i++){
    const source=route.getPoint(.47+i*.165);source.y+=.39;origins.push(source);
    for(let j=0;j<=steps;j++){
      const u=j/steps;uv.push(u,0,u,1);
      const k=(i*(steps+1)+j)*2;
      if(j<steps)idx.push(k,k+1,k+2,k+1,k+3,k+2);
    }
  }
  const geo=keep(new T.BufferGeometry());
  geo.setAttribute('position',position);geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(idx);
  const mat=keep(new T.ShaderMaterial({
    uniforms,transparent:true,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`varying vec2 p;void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;uniform float alpha,t;void main(){
      float root=pow(max(0.,sin(p.x*3.141593)*sin(p.y*3.141593)),1.28);
      float ripples=.5+.5*sin(p.x*39.-t*8.+p.y*5.);
      float light=smoothstep(20.64,21.64,t)*(1.-smoothstep(22.19,23.01,t));
      gl_FragColor=vec4(mix(vec3(.58,.8,.86),vec3(1.,.72,.34),ripples),
        alpha*light*root*(.19+.45*ripples));
    }`
  }));
  const ribbons=new T.Mesh(geo,mat);ribbons.renderOrder=7;ribbons.frustumCulled=false;group.add(ribbons);
  const center=v();
  return time=>{
    ribbons.visible=time>20.63&&time<23.03;
    if(!ribbons.visible)return;
    const drift=ease(time,20.68,22.72);
    const anchor=uniforms.lamp.value;
    for(let i=0;i<count;i++)for(let j=0;j<=steps;j++){
      const u=j/steps,a=i*TAU/count+u*(4.42+drift*2.9)+time*.58;
      const r=1.05+u*(3.28+drift*6.41);
      center.set(anchor.x+Math.cos(a)*r,anchor.y+u*(2.5+drift*6.1),anchor.z+Math.sin(a)*r+u*7.5);
      center.lerp(origins[i],(1-ease(u,0,.49))*(1-drift*.79));
      const w=(.14+.43*Math.sin(u*Math.PI))*Math.sin(u*Math.PI);
      const k=(i*(steps+1)+j)*2;
      position.setXYZ(k,center.x-w*Math.cos(a),center.y-w*.46,center.z-w*Math.sin(a));
      position.setXYZ(k+1,center.x+w*Math.cos(a),center.y+w*.46,center.z+w*Math.sin(a));
    }
    position.needsUpdate=true;
  };
}

export function makeLight(group,keep,compact,uniforms){
  const streams=lightStreams(group,keep,uniforms,compact);
  const count=compact?1090:1970;
  const geometry=keep(new T.BufferGeometry());
  const positions=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage);
  const sizes=new Float32Array(count),seed=new Float32Array(count*3),origins=[];
  for(let i=0;i<count;i++){
    const a=seed[i*3]=random(i+17),b=seed[i*3+1]=random(i+63),c=seed[i*3+2]=random(i+87);
    sizes[i]=.53+random(i+71)**2.4*3.09;
    const source=route.getPoint(.22+a*.78);
    source.x+=(b-.5)*2.1;source.y+=.36;source.z+=(c-.5)*1.44;
    origins.push(source);
  }
  geometry.setAttribute('position',positions);geometry.setAttribute('size',new T.BufferAttribute(sizes,1));
  const points=new T.Points(geometry,keep(new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`attribute float size;varying float warmth;void main(){
      vec4 view=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*view;
      gl_PointSize=clamp(size*42./max(1.,-view.z),.74,9.);warmth=clamp(size*.44,.2,.9);
    }`,
    fragmentShader:`uniform float t,alpha;varying float warmth;void main(){
      float r=max(0.,1.-length(gl_PointCoord-.5)*2.);
      float bloom=smoothstep(20.35,21.38,t)*(1.-smoothstep(22.32,23.16,t));
      gl_FragColor=vec4(mix(vec3(.39,.73,.77),vec3(1.,.72,.34),warmth),r*bloom*alpha);
    }`
  })));
  points.frustumCulled=false;points.renderOrder=10;group.add(points);
  const point=v(),lamp=v(),end=v();

  function sample(i,t,out,anchor=lampPosition(t,lamp)){
    const a=seed[i*3],b=seed[i*3+1],c=seed[i*3+2];
    const f=ease(t,20.56+a*.54,22.64+b*.13);
    const turn=a*TAU+f*(3.46+b*3.21)+t*.11;
    const radius=(1.34+b*8.46)*Math.sin(f*Math.PI*.72);
    end.set(anchor.x+Math.cos(turn)*radius,anchor.y+1.6+f*(2.5+c*8.98),
      anchor.z+Math.sin(turn)*radius+f*(1.9+b*10.2));
    return out.copy(i%5===0?anchor:origins[i]).lerp(end,f);
  }

  return {count,release:i=>21.56+seed[i*3+2]*1.18,sample,update(t,coarse){
    streams(t);
    points.visible=t>20.35&&t<23.2;
    if(!points.visible)return;
    const anchor=uniforms.lamp.value,active=coarse?Math.floor(count*.56):count;
    geometry.setDrawRange(0,active);
    for(let i=0;i<active;i++){sample(i,t,point,anchor);positions.setXYZ(i,...point);}
    positions.needsUpdate=true;
  }};
}
