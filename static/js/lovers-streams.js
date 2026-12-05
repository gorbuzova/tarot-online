import * as T from '../vendor/three/three.module.min.js';
import {meetingHeight,meetingTime} from './lovers-figures.js';

const ease=T.MathUtils.smoothstep;
const tau=Math.PI*2;

// The same curves guide the nebula ribbons, approaching galaxy stars and emerging butterflies.
export function streamPoint(u,v,w,family,point){
  const spread=v*2-1;
  const depth=w*2-1;
  const bell=Math.sin(u*Math.PI);
  if(family===0){
    return point.set(-.27-u*(3.46+.92*spread)-bell*.34,
      1.05+u*(2.49+spread*1.73)-1.0*bell+bell*spread*.93,
      -.24+u*(-1.51+depth*2.35)+bell*(.66*spread+.47*depth));
  }
  if(family===1){
    return point.set(-.26-u*(3.97+.99*spread)-bell*.13,
      .45-u*(1.9+1.32*spread)+bell*(.96*spread+.16),
      -.19-u*(.85+1.60*depth)+bell*(.66*spread-.40*depth));
  }
  return point.set(-.23-u*(2.63+spread*1.81)+.62*bell,
    -.65-u*(2.70+spread*.81)+.31*bell,
    -.05+u*(1.54*depth-.24)+bell*.55*spread);
}

export function moveStream(point,time,side){
  const curl=T.MathUtils.clamp((-point.x+.12)*.28,0,1.4);
  const phase=time*2.15+point.x*1.47+point.y*.89+side*2;
  const {y,z}=point;
  point.y+=curl*(.26*Math.sin(phase)+.12*Math.sin(2*phase+z));
  point.z+=curl*(.49*Math.sin(phase*.75+z)+.21*Math.cos(y*2+time*1.3));
  point.x+=curl*.24*Math.sin(time*1.6+y*1.82+z);
  return point;
}

export const streamMotionGLSL=`
  vec3 streamMotion(vec3 p,float time,float side){
    float curl=clamp((-p.x+.12)*.28,0.,1.4);
    float phase=time*2.15+p.x*1.47+p.y*.89+side*2.;
    vec2 rest=p.yz;
    p.y+=curl*(.26*sin(phase)+.12*sin(2.*phase+p.z));
    p.z+=curl*(.49*sin(phase*.75+p.z)+.21*cos(rest.x*2.+time*1.3));
    p.x+=curl*.24*sin(time*1.6+rest.x*1.82+rest.y);
    return p;
  }
`;

function ribbonGeometry(compact){
  const positions=[],uv=[],fibers=[],indices=[],point=new T.Vector3();
  const steps=compact?33:53,count=compact?21:34;
  for(let family=0;family<3;family++){
    for(let i=0;i<count;i++){
      const v=(i+.48)/count,w=.5+.46*Math.sin(i*2.399+family*1.51);
      const width=(i%5===0?.077:.018)+(i%3)*.008;
      const start=positions.length/3,phase=(i*2.399+family*.54)%tau;
      for(let j=0;j<=steps;j++){
        const u=j/steps;
        streamPoint(u,v+.019*Math.sin(u*11+phase)*Math.sin(u*Math.PI),w,family,point);
        const scale=width*(.12+Math.sin(Math.PI*u)**.65);
        for(const cross of [-1,1]){
          positions.push(point.x,point.y+cross*scale,point.z+cross*scale*.43);
          uv.push(u,(cross+1)/2);
          fibers.push(phase,i%5===0?1:0);
        }
        if(j>0){
          const k=start+j*2;
          indices.push(k-2,k-1,k,k,k-1,k+1);
        }
      }
    }
  }
  const geom=new T.BufferGeometry();
  geom.setIndex(indices);
  geom.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geom.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geom.setAttribute('fiber',new T.Float32BufferAttribute(fibers,2));
  return geom;
}

export function makeStreams(scene,keep,compact,figures){
  const geometry=keep(ribbonGeometry(compact));
  const now={value:0},visible={value:0};
  const wings=[0xffb95e,0x68d8ff].map((tint,side)=>{
    const material=keep(new T.ShaderMaterial({
      uniforms:{now,visible,tint:{value:new T.Color(tint)},side:{value:side}},
      side:T.DoubleSide,transparent:true,blending:T.AdditiveBlending,depthWrite:false,
      vertexShader:`
        ${streamMotionGLSL}
        uniform float now,side;
        attribute vec2 fiber;
        varying vec2 coord,strand;
        void main(){
          coord=uv;strand=fiber;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(streamMotion(position,now,side),1.);
        }
      `,
      fragmentShader:`
        uniform float now,visible,side;uniform vec3 tint;
        varying vec2 coord,strand;
        void main(){
          float lengthFade=smoothstep(.03,.24,coord.x)*(1.-smoothstep(.59,.99,coord.x));
          float ray=pow(max(0.,1.-abs(coord.y*2.-1.)),1.6);
          float drift=.35+.65*pow(.5+.5*sin(coord.x*(24.+strand.x*1.7)-now*4.+strand.x),2.);
          float vanish=smoothstep(.03,.87,(now-19.31)*.92-(1.-coord.x)*.50);
          vec3 tone=mix(tint,mix(vec3(.92,.26,.56),vec3(.39,.46,1.),side),.25+.25*sin(strand.x+coord.x*4.));
          tone=mix(tone,vec3(1.,.94,.84),.18+.34*drift);
          gl_FragColor=vec4(tone,visible*ray*lengthFade*drift*(.63+strand.y*.21)*(1.-vanish));
        }
      `,
    }));
    const wing=new T.Mesh(geometry,material);
    wing.frustumCulled=false;wing.matrixAutoUpdate=false;
    scene.add(wing);
    return wing;
  });

  // Layered sheets carry light through a small volume, with a bright braid between the profiles.
  const gateGeometry=keep(new T.PlaneGeometry(3.9,6.6));
  const gate=[];
  for(let i=0;i<5;i++){
    const layer=i-2;
    const material=keep(new T.ShaderMaterial({
      uniforms:{now,layer:{value:layer},intensity:{value:0}},
      transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,
      vertexShader:`varying vec2 coord;void main(){coord=uv*2.-1.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`
        uniform float now,layer,intensity;varying vec2 coord;
        void main(){
          float y=coord.y,x=coord.x;
          float shift=.11*sin(y*8.-now*3.+layer*.51)*(1.-abs(y));
          float pillar=exp(-pow((x-shift)*5.8,2.))*pow(max(0.,1.-abs(y)),1.8);
          float filaments=0.;
          for(int i=0;i<3;i++){
            float phase=float(i)*2.09;
            float line=.23*sin(y*14.+phase-now*4.2+layer*.35)*sin((y+.4)*2.0);
            filaments+=exp(-pow((x-line)*45.,2.))*(.48+.52*sin(y*23.+phase+now*2.));
          }
          float bridge=exp(-pow((y-.02-.07*sin(x*12.+now*4.+layer))*17.,2.))
            *exp(-pow(x*2.8,4.));
          vec3 color=mix(vec3(1.,.66,.25),vec3(.34,.83,1.),smoothstep(-.25,.25,x+.12*sin(y*5.+layer)));
          float alpha=(pillar*.49+filaments*.22*pow(1.-abs(y),2.)+bridge*.38)*intensity;
          gl_FragColor=vec4(mix(color,vec3(1.,.96,.79),pillar*.65),alpha);
        }
      `,
    }));
    const mesh=new T.Mesh(gateGeometry,material);
    mesh.position.set(layer*.036,meetingHeight-.14,layer*.41-.67);
    scene.add(mesh);gate.push(mesh);
  }
  return {update(t,raw){
    now.value=t;
    visible.value=ease(t,14.55,17.04)*(1-ease(t,20.07,21.04));
    for(const [side,wing] of wings.entries()){
      wing.visible=visible.value>.002&&!raw;
      wing.matrix.copy(figures.matrices[side]);wing.matrixWorldNeedsUpdate=true;
    }
    const intensity=ease(t,16.43,meetingTime)*(1-ease(t,19.18,20.24));
    for(const [i,mesh] of gate.entries()){
      mesh.visible=intensity>.002&&!raw;
      mesh.material.uniforms.intensity.value=intensity*(i===2?.70:.24);
    }
  }};
}
