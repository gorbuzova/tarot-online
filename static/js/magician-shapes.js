import * as T from '../vendor/three/three.module.min.js';

export const tau=Math.PI*2;
export const ease=T.MathUtils.smoothstep;
export const noise=i=>T.MathUtils.euclideanModulo(Math.sin(i*12.9898+78.233)*43758.5453,1);
export const center=new T.Vector3(0,4.0,0);
export const palette=[0xff6729,0x24bbfa,0xbde9dd,0xaf77ff];
export const stations=[
  new T.Vector3(-4.3,4.22,-.28),new T.Vector3(-1.75,2.77,2.05),
  new T.Vector3(1.43,5.08,-1.6),new T.Vector3(4.06,3.55,.76),
];

export function lathe(profile,segments=40){
  return new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),segments);
}

export function radialPlate(count,inner,outer,depth){
  const shape=new T.Shape();
  for(let i=0;i<count*2;i++){
    const a=Math.PI*.5+i*Math.PI/count,r=i%2?inner:outer;
    if(i===0)shape.moveTo(Math.cos(a)*r,Math.sin(a)*r);
    else shape.lineTo(Math.cos(a)*r,Math.sin(a)*r);
  }
  shape.closePath();
  const geo=new T.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelSize:.034,bevelThickness:.033,bevelSegments:2});
  geo.translate(0,0,-depth*.5);return geo;
}

export function crystal(sides,radius,length){
  const positions=[],indices=[];
  const profile=[[.57,0],[1,.22],[.83,.77],[.36,.95],[.022,1]];
  for(let j=0;j<profile.length;j++){
    const [width,height]=profile[j];
    for(let i=0;i<sides;i++){
      const angle=i/sides*tau;
      positions.push(Math.cos(angle)*radius*width,height*length,Math.sin(angle)*radius*width);
      if(j){const k=j*sides+i,next=j*sides+(i+1)%sides;indices.push(k,k-sides,next,k-sides,next-sides,next);}
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setIndex(indices);const solid=geo.toNonIndexed();geo.dispose();solid.computeVertexNormals();return solid;
}
