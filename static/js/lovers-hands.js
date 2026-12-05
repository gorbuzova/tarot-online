import * as T from '../vendor/three/three.module.min.js';

const ease=(t,a,b)=>T.MathUtils.smoothstep(t,a,b);
export const contactTime=18.28;
const tip=new T.Vector3(0,.63,.055);
const profiles=[
  [[-4.9,-.35,-.04,.59],[-3.72,-.29,-.09,.49],[-2.59,-.19,-.01,.36],[-2.18,-.16,.028,.42]],
  [[-1.54,.41,.035,.194],[-.96,.505,.084,.162],[-.49,.562,.093,.132],[-.104,.63,.055,.103]],
  [[-1.56,.087,.036,.204],[-.95,.162,-.006,.168],[-.51,.155,-.15,.137],[-.247,.101,-.211,.114]],
  [[-1.62,-.209,.013,.190],[-1.077,-.195,-.036,.155],[-.706,-.248,-.153,.127],[-.505,-.310,-.215,.107]],
  [[-1.75,-.463,.044,.155],[-1.331,-.467,-.018,.132],[-1.051,-.547,-.133,.108],[-.849,-.581,-.177,.087]],
  [[-2.11,-.36,.163,.260],[-1.72,-.704,.224,.198],[-1.33,-.873,.253,.153],[-.998,-.826,.305,.123]],
];
const bones=profiles.flatMap(path=>path.slice(1).map((end,i)=>{
  const [x,y,z,r]=path[i],ax=end[0]-x,ay=end[1]-y,az=end[2]-z;
  return {x,y,z,r,ax,ay,az,dr:end[3]-r,scale:1/(ax*ax+ay*ay+az*az)};
}));

function smin(a,b,k){
  const h=Math.max(0,k-Math.abs(a-b))/k;
  return Math.min(a,b)-h*h*k*.25;
}

function field(x,y,z){
  const dx=(x+1.80)/1.01,dy=(y+.073+(x+1.8)*.10)/.653,dz=(z-.022)/.316;
  let distance=(Math.sqrt(dx*dx+dy*dy+dz*dz)-1)*.34;
  for(const bone of bones){
    const px=x-bone.x,py=y-bone.y,pz=z-bone.z;
    const along=T.MathUtils.clamp((px*bone.ax+py*bone.ay+pz*bone.az)*bone.scale,0,1);
    const d=Math.hypot(px-along*bone.ax,py-along*bone.ay,pz-along*bone.az)-(bone.r+along*bone.dr);
    distance=smin(distance,d,.071);
  }
  return distance;
}

// Polygonize the anatomy once. A smooth union keeps the knuckles and palm continuous.
function sculpt(compact){
  const min=[-5.56,-1.12,-.69],size=[5.62,2.14,1.43];
  const nx=compact?75:105, ny=compact?33:47, nz=compact?21:30;
  const axes=[nx,ny,nz],step=size.map((s,i)=>s/axes[i]);
  const grid=new Float32Array((nx+1)*(ny+1)*(nz+1));
  const index=(x,y,z)=>(z*(ny+1)+y)*(nx+1)+x;
  for(let z=0;z<=nz;z++)for(let y=0;y<=ny;y++)for(let x=0;x<=nx;x++){
    grid[index(x,y,z)]=field(min[0]+x*step[0],min[1]+y*step[1],min[2]+z*step[2]);
  }
  const corners=[[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]];
  const tetrahedra=[[0,5,1,6],[0,1,2,6],[0,2,3,6],[0,3,7,6],[0,7,4,6],[0,4,5,6]];
  const data=[],normals=[],cdf=[];
  const p=new T.Vector3(),q=new T.Vector3(),n=new T.Vector3(),normalSum=new T.Vector3();
  const gradients=[new T.Vector3(),new T.Vector3(),new T.Vector3()];
  let area=0;
  function triangle(a,b,c){
    const points=[a,b,c];
    normalSum.set(0,0,0);
    for(let i=0;i<3;i++){
      const {x,y,z}=points[i],e=.0018;
      gradients[i].set(field(x+e,y,z)-field(x-e,y,z),field(x,y+e,z)-field(x,y-e,z),
        field(x,y,z+e)-field(x,y,z-e)).normalize();
      normalSum.add(gradients[i]);
    }
    n.crossVectors(p.copy(b).sub(a),q.copy(c).sub(a));
    const order=n.dot(normalSum)>0?[0,1,2]:[0,2,1];
    for(const i of order){
      data.push(points[i].x,points[i].y,points[i].z);
      normals.push(gradients[i].x,gradients[i].y,gradients[i].z);
    }
    area+=n.length()*.5;
    cdf.push(area);
  }
  for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
    const values=corners.map(([a,b,c])=>grid[index(x+a,y+b,z+c)]);
    if(values.every(v=>v>=0)||values.every(v=>v<0))continue;
    const point=(i,j)=>{
      const a=corners[i],b=corners[j],f=values[i]/(values[i]-values[j]);
      return new T.Vector3(min[0]+(x+T.MathUtils.lerp(a[0],b[0],f))*step[0],
        min[1]+(y+T.MathUtils.lerp(a[1],b[1],f))*step[1],min[2]+(z+T.MathUtils.lerp(a[2],b[2],f))*step[2]);
    };
    for(const tetra of tetrahedra){
      const inside=tetra.filter(i=>values[i]<0),outside=tetra.filter(i=>values[i]>=0);
      if(inside.length===1)triangle(...outside.map(j=>point(inside[0],j)));
      if(outside.length===1)triangle(...inside.map(j=>point(outside[0],j)));
      if(inside.length===2){
        const [a,b]=outside.map(j=>point(inside[0],j));
        const [c,d]=outside.map(j=>point(inside[1],j));
        triangle(a,b,c);triangle(b,d,c);
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(data,3));
  geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  return {geometry,sample(u,v,w,out){
    let low=0,high=cdf.length-1;
    while(low<high){
      const mid=(low+high)>>>1;
      if(u*area<cdf[mid])high=mid;
      else low=mid+1;
    }
    const base=low*9,s=Math.sqrt(v);
    return out.fromArray(data,base).multiplyScalar(1-s)
      .addScaledVector(p.fromArray(data,base+3),s*(1-w))
      .addScaledVector(q.fromArray(data,base+6),s*w);
  }};
}

export function makeHands(scene,keep,compact){
  const shape=sculpt(compact);
  keep(shape.geometry);
  const time={value:0}, exposure={value:0}, wave={value:-1};
  const matrix=[new T.Matrix4(),new T.Matrix4()];
  const timePose=new T.Vector3(), offset=new T.Vector3(), scale=new T.Vector3();
  const rotation=new T.Quaternion(),euler=new T.Euler(0,0,0,'YXZ');
  function pose(i,t,result){
    const sign=i===0?1:-1;
    const a=ease(t,16.0,contactTime);
    const release=ease(t,19.36,20.44);
    const gap=(1-a)*.84+release*.38;
    euler.set(T.MathUtils.lerp(i===0?-.29:.26,i===0?-.12:.12,a),
      (1-a)*(i===0?-.26:.28)+release*.32*sign,
      (i===0?.12:-.14)+(1-a)*.14*sign-release*.15*sign);
    rotation.setFromEuler(euler);
    scale.set(sign,i===0?1:.94,i===0?1:.93);
    offset.copy(tip).multiply(scale).applyQuaternion(rotation);
    timePose.set(-sign*gap,(i===0?-.30:.25)*(1-a)+release*.05*sign,(i===0?.22:-.25)*(1-a));
    return result.compose(timePose.sub(offset),rotation,scale);
  }
  const hands=[0xffa4c5,0xa0c7ff].map((color,i)=>{
    const material=keep(new T.ShaderMaterial({
      side:T.DoubleSide,
      uniforms:{time,exposure,wave,tone:{value:new T.Color(color)}},
      vertexShader:`
        varying vec3 local,vNormal,view;
        void main(){local=position;vNormal=normalMatrix*normal;
          vec4 p=modelViewMatrix*vec4(position,1.);view=-p.xyz;gl_Position=projectionMatrix*p;}
      `,
      fragmentShader:`
        varying vec3 local,vNormal,view;
        uniform float time,exposure,wave; uniform vec3 tone;
        float noise(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.54);}
        void main(){
          vec3 n=normalize(vNormal); if(!gl_FrontFacing)n=-n;
          vec3 eye=normalize(view);
          float facing=max(.0,dot(n,eye));
          float fresnel=pow(1.-facing,2.1);
          float dust=noise(floor(local*53.));
          float seam=smoothstep(-5.43,-3.69,local.x);
          float unwind=smoothstep(0.,1.,wave*1.14+local.x*.15-.36);
          float density=exposure*seam*(1.-unwind);
          if(dust>density||density<.025)discard;
          float soft=max(0.,dot(n,normalize(vec3(-.2,.72,.69))));
          float ridges=sin(local.x*6.8+local.y*15.+local.z*7.)*.5+.5;
          float silk=pow(sin(local.x*19.+local.y*43.+ridges*2.)*.5+.5,11.);
          float flash=step(0.,wave)*exp(-pow((-local.x-wave*3.4)*1.75,2.));
          vec3 pearl=tone*(.20+soft*.67+fresnel*.36+ridges*.075)+vec3(.155,.16,.22)*fresnel;
          pearl+=vec3(.57,.37,.45)*(silk*.10+dust*.09)+flash*vec3(.44,.26,.23);
          gl_FragColor=vec4(pearl,1.);
        }
      `,
    }));
    const mesh=new T.Mesh(shape.geometry,material);
    mesh.matrixAutoUpdate=false;mesh.frustumCulled=false;
    scene.add(mesh);
    return mesh;
  });
  const saved=new T.Matrix4();
  return {matrix,sample(u,v,w,out){return shape.sample(u,v,w,out);},
    sampleWorld(hand,u,v,w,t,out){return shape.sample(u,v,w,out).applyMatrix4(pose(hand,t,saved));},
    update(t){
      time.value=t;
      exposure.value=ease(t,15.88,17.74);
      wave.value=t<contactTime?-1:(t-contactTime)*.58;
      for(let i=0;i<hands.length;i++){
        pose(i,t,matrix[i]);
        hands[i].visible=t>15.88&&t<21.12;
        hands[i].matrix.copy(matrix[i]);
        hands[i].matrixWorldNeedsUpdate=true;
      }
    },
  };
}
