import * as T from '../vendor/three/three.module.min.js';

export const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
export const ease=T.MathUtils.smoothstep;
export const mix=T.MathUtils.lerp;
export const TAU=Math.PI*2;
export const random=i=>T.MathUtils.euclideanModulo(Math.sin(i*12.9898+78.233)*43758.5453,1);

export const points=[
  [0,-.7,13],[-.65,-.42,8.5],[1.24,.0,4.0],[.6,.59,-.60],[-1.8,1.76,-5.60],
  [-5.47,3.54,-8.40],[-8.75,5.08,-11.57],[-7.24,7.15,-15.60],[-2.65,8.88,-17.90],
  [2.28,11.06,-19.77],[5.97,13.07,-23.32],[4.58,15.87,-26.91],[-.23,18.42,-27.91],
  [-3.02,20.23,-30.41],[-.24,22.37,-33.16],[4.27,24.26,-34.06],[6.38,24.91,-37.32]
];
export const route=new T.CatmullRomCurve3(points.map(p=>v(...p)));
export const summit=v(...points.at(-1));
export const junction=4/(points.length-1);

export const routes=[
  new T.CatmullRomCurve3([[-1.8,1.76,-5.6],[2.5,2.1,-7.0],[7.2,3.62,-9.6],
    [11.11,4.17,-12.5],[13.2,4.18,-15.31]].map(p=>v(...p))),
  new T.CatmullRomCurve3([[-1.8,1.76,-5.6],[-5.03,1.49,-4.24],[-8.07,.72,-3.02],
    [-11.9,-1.23,-6.14],[-15.1,-4.20,-8.23]].map(p=>v(...p))),
  new T.CatmullRomCurve3([[.6,.59,-.60],[4.1,.71,-2.36],[7.81,.1,-1.63],
    [9.47,-1.13,1.43],[8.65,-1.32,4.7]].map(p=>v(...p))),
];

const travel=[
  [8.40,.071],[9.65,.098],[10.61,.113],[11.3,.154],[12.68,.224],
  [13.52,junction],[14.41,junction],[14.99,.293],[16.02,.405],[17.31,.547],
  [18.44,.703],[19.65,.895],[20.56,1],[24.44,1]
];
export function journey(t){
  const upper=travel.findIndex(p=>p[0]>=t);
  if(upper<1)return upper===0?travel[0][1]:1;
  const [a,u]=travel[upper-1],[b,w]=travel[upper];
  const p=(t-a)/(b-a);
  // A soft halt at the junction and summit. On the climb the pace continues.
  const halt=(a>=12.68&&b<=14.99)||b===20.56;
  return mix(u,w,halt?ease(p,0,1):p);
}
export function lampPosition(t,out){
  const u=journey(t);
  route.getPoint(u,out);
  const there=ease(t,19.84,21.42);
  out.x+=Math.sin(t*1.1)*.19+there*.84;
  out.z+=Math.cos(t*1.44)*.17+there*1.12;
  out.y+=2.23+Math.sin(t*2.7)*.15+there*1.92;
  return out;
}

export function lathe(profile,sides=48){
  return new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),sides);
}
export function tube(points,radius,steps=24,sides=8){
  return new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>v(...p))),steps,radius,sides,false);
}
export function mesh(group,geometry,material,x=0,y=0,z=0){
  const object=new T.Mesh(geometry,material);object.position.set(x,y,z);group.add(object);return object;
}

export const noiseGLSL=String.raw`
  float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float grain(vec2 p){
    vec2 i=floor(p),u=fract(p);u=u*u*(3.0-2.0*u);
    return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);
  }
  float fbm(vec2 p){
    return grain(p)*.52+grain(p*2.07+11.)*.26+grain(p*4.29-8.)*.15+grain(p*8.76+3.)*.07;
  }
`;
