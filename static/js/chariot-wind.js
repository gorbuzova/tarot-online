import * as T from '../vendor/three/three.module.min.js';
import {ease,seed,settle} from './chariot-highway.js';
import {cartPose,windColors} from './chariot-rig.js';

export function makeWind(world,keep,compact){
  const pivot=new T.Vector3(),point=new T.Vector3();
  function stream(t,side,u,lane,out){
    const align=ease(t,settle,16.16);
    const oldX=side*(5.9-9.0*u)+Math.sin(u*11+t*3.3+side)*.38;
    const x=T.MathUtils.lerp(oldX,side*(1.21+.91*u),align)+lane*.26;
    const y=(3.3+.64*Math.sin(u*Math.PI)+.44*Math.sin(u*9.1+t*2.1+side))*(1-.35*align)
      +align*(.62+.57*u)+lane*.19;
    const z=T.MathUtils.lerp(2.57-8.32*u+side*Math.sin(u*Math.PI)*1.4,5.28-14.5*u,align);
    return out.set(x,y,z);
  }
  const cart=new T.Group();
  world.add(cart);
  const bands=[];
  for(const [i,color] of windColors.entries()){
    const side=i===0?-1:1;
    const lanes=compact?3:5;
    for(let l=0;l<lanes;l++){
      const lane=l-(lanes-1)/2;
      const segments=compact?32:48,geo=keep(new T.BufferGeometry());
      const pos=new T.BufferAttribute(new Float32Array((segments+1)*6),3).setUsage(T.DynamicDrawUsage);
      const uv=[],idx=[];
      for(let j=0;j<=segments;j++){
        uv.push(0,j/segments,1,j/segments);
        if(j===segments) continue;
        const b=j*2;idx.push(b,b+1,b+2,b+1,b+3,b+2);
      }
      geo.setIndex(idx);
      geo.setAttribute('position',pos);
      geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      const mat=keep(new T.ShaderMaterial({
        transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
        uniforms:{time:{value:0},tint:{value:new T.Color(color)},strength:{value:0}},
        vertexShader:'varying vec2 p;void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader:`varying vec2 p;uniform float time,strength;uniform vec3 tint;
          void main(){float tail=smoothstep(.0,.13,p.y)*(1.-smoothstep(.68,1.,p.y));
          float fil=p.x<.5?p.x*2.:(1.-p.x)*2.;
          float wave=pow(.5+.5*cos(p.y*41.-time*17.),5.);
          gl_FragColor=vec4(tint+vec3(.20,.16,.12)*wave,tail*pow(fil,.65)*(.23+.59*wave)*strength);}`
      }));
      const mesh=new T.Mesh(geo,mat);mesh.frustumCulled=false;
      cart.add(mesh);
      bands.push({pos,segments,mat,side,lane});
    }
  }
  const count=compact?182:340;
  const geo=keep(new T.BufferGeometry());
  const positions=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage);
  const colors=new Float32Array(count*3);
  const tint=new T.Color();
  for(let i=0;i<count;i++){
    tint.setHex(windColors[i%2]).lerp(new T.Color(0xfff5dd),seed(i+7)*.41);
    colors.set([tint.r,tint.g,tint.b],i*3);
  }
  geo.setAttribute('position',positions);
  geo.setAttribute('color',new T.BufferAttribute(colors,3));
  const mat=keep(new T.PointsMaterial({size:.080,transparent:true,opacity:.74,
    vertexColors:true,depthWrite:false,blending:T.AdditiveBlending}));
  const particles=new T.Points(geo,mat);
  particles.frustumCulled=false;
  world.add(particles);
  const rotation=new T.Quaternion(),up=new T.Vector3(0,1,0);
  function sample(i,t,out){
    const side=i%2===0?-1:1;
    const phase=t*(.63+seed(i+3)*.39)+seed(i*11+23);
    const travel=ease(t,19.42,21.52);
    stream(t,side,phase-Math.floor(phase),(seed(i*7)-.5)*5.25,out);
    out.x+=side*travel*(.45+seed(i+2)*2.2);
    out.y+=travel*(1.0+seed(i*5+17)*2.9);
    const yaw=cartPose(t,pivot);
    rotation.setFromAxisAngle(up,yaw);
    return out.applyQuaternion(rotation).add(pivot);
  }
  return {
    count,sample,release:i=>21.10+seed(i*13+19)*.53,
    resize(height){mat.size=height<580?.106:.090;},
    update(t){
      const opacity=ease(t,9.22,10.27)*(1-ease(t,21.14,22.20));
      cart.visible=particles.visible=opacity>.003;
      if(!cart.visible) return;
      cart.rotation.y=cartPose(t,cart.position);
      for(const {pos,segments,mat:sheet,side,lane} of bands){
        sheet.uniforms.time.value=t;
        sheet.uniforms.strength.value=opacity;
        for(let j=0;j<=segments;j++){
          stream(t,side,j/segments,lane,point);
          const spread=.089+.051*Math.sin(t*5+j*.31+lane);
          pos.setXYZ(j*2,point.x,point.y-spread,point.z-.027);
          pos.setXYZ(j*2+1,point.x,point.y+spread,point.z+.027);
        }
        pos.needsUpdate=true;
      }
      mat.opacity=opacity*.84;
      for(let i=0;i<count;i++){
        sample(i,t,point);
        positions.setXYZ(i,point.x,point.y,point.z);
      }
      positions.needsUpdate=true;
    }
  };
}
