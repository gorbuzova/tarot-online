import * as T from '../vendor/three/three.module.min.js';

export const ease=T.MathUtils.smoothstep;
export const tau=Math.PI*2;
export const strike=12.90;
export const impact=new T.Vector3(0,0,-12);
export const random=i=>T.MathUtils.euclideanModulo(Math.sin(i*12.9898+78.233)*43758.5453,1);

export const noiseGLSL=`
  float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float grain(vec2 p){
    vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
  }
  float fbm(vec2 p){return .59*grain(p)+.27*grain(p*2.08+9.)+.10*grain(p*4.2)+.04*grain(p*8.6);}
`;

export function shore(z){
  return 10.1+1.24*Math.sin(z*.135)+1.08*Math.sin(z*.273+.8);
}

export function landHeight(x,z){
  const bank=Math.abs(x)-shore(z);
  const end=Math.abs(z+12)-37;
  const edge=Math.max(bank,end);
  return -1+ease(edge,-1,4.0)*(1.57+.30*Math.sin(x*.31+z*.17)+.25*Math.cos(z*.44))
    +ease(edge,4,36)*(1.21+1.20*Math.sin(z*.21+x*.29));
}

// A faceted body with a thick girdle and raised ridges on both faces.
export function starGeometry(){
  const points=[],p=(radius,angle,z)=>[radius*Math.cos(angle),radius*Math.sin(angle),z];
  for(let i=0;i<16;i++){
    const a=i/16*tau,b=(i+1)/16*tau;
    const radius=j=>j%2?.28:j%4?.72:1;
    const one=radius(i),two=radius(i+1);
    for(const side of [-1,1]){
      const ridge=side*.205,edge=side*.055;
      points.push(0,0,side*.35,...p(one,a,edge),...p(.27,b,ridge));
      points.push(...p(.27,b,ridge),...p(one,a,edge),...p(two,b,edge));
      points.push(...p(one,a,edge),...p(one,a,-edge),...p(two,b,-edge));
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geo.computeVertexNormals();
  return geo;
}
