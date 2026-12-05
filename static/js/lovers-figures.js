import * as T from '../vendor/three/three.module.min.js';

const ease=T.MathUtils.smoothstep;
export const meetingTime=18.47;
const palm=new T.Vector3(1.978,1.049,.276);
const contours=[
  // Spheres with different horizontal and vertical radii provide the rib cage, hips and profile.
  [-.17,-.44,-.01,.359,.51,.55],[-.13,.06,0,.329,.66,.444],
  [-.075,.66,.019,.423,.74,.535],[-.069,1.08,-.013,.435,.49,.625],
  [.25,2.22,.005,.402,.56,.353],[.39,1.99,.008,.307,.308,.304],
  [.638,2.217,.006,.094,.084,.085], [.45,1.81,.008,.211,.157,.239],
  [.068,-2.962,.355,.235,.13,.138],[-.554,-2.741,-.384,.258,.139,.128],
  [1.829,1.039,.271,.145,.213,.130],[-.645,-.708,-.461,.136,.207,.131],
];
const paths=[
  [[.00,1.31,0,.228],[.10,1.67,.008,.171],[.21,1.93,.009,.196]],
  [[-.13,-.42,.253,.307],[.075,-.971,.307,.243],[.204,-1.58,.348,.179],[.177,-1.93,.317,.153],[-.028,-2.75,.344,.098],[-.05,-2.91,.355,.097]],
  [[-.18,-.43,-.252,.293],[-.54,-1.01,-.344,.223],[-.655,-1.48,-.396,.159],[-.838,-2.02,-.40,.134],[-.803,-2.58,-.38,.096]],
  [[-.145,1.116,.485,.242],[.15,.975,.602,.192],[.578,.634,.618,.135],[.97,.691,.505,.127],[1.458,.858,.349,.089],[1.70,.943,.283,.075]],
  [[-.17,1.11,-.483,.236],[-.414,.767,-.565,.184],[-.628,.211,-.604,.133],[-.803,-.262,-.536,.113],[-.721,-.613,-.464,.071]],
  [[1.822,1.079,.362,.049],[1.852,1.265,.365,.039],[1.863,1.389,.366,.032]],
  [[1.838,1.109,.295,.052],[1.868,1.30,.297,.040],[1.883,1.443,.305,.032]],
  [[1.832,1.081,.225,.046],[1.872,1.25,.214,.038],[1.888,1.384,.214,.028]],
  [[1.820,1.041,.167,.041],[1.849,1.204,.155,.034],[1.869,1.308,.155,.024]],
  [[1.746,.959,.204,.063],[1.788,.894,.147,.046],[1.868,.924,.123,.036]],
  [[-.643,-.755,-.433,.061],[-.590,-.902,-.420,.048],[-.551,-.959,-.416,.038]],
];
const bones=paths.flatMap(path=>path.slice(1).map((end,i)=>{
  const [x,y,z,r]=path[i],ax=end[0]-x,ay=end[1]-y,az=end[2]-z;
  return {x,y,z,r,ax,ay,az,dr:end[3]-r,scale:1/(ax*ax+ay*ay+az*az)};
}));
function softMinimum(a,b,k){
  const h=Math.max(0,k-Math.abs(a-b))/k;
  return Math.min(a,b)-h*h*k*.25;
}
function surface(x,y,z){
  let distance=2;
  for(const [a,b,c,rx,ry,rz] of contours){
    const px=x-a,py=y-b,pz=z-c;
    const d=(Math.sqrt((px/rx)**2+(py/ry)**2+(pz/rz)**2)-1)*Math.min(rx,ry,rz);
    distance=softMinimum(distance,d,.112);
  }
  for(const bone of bones){
    const dx=x-bone.x,dy=y-bone.y,dz=z-bone.z;
    const u=T.MathUtils.clamp((dx*bone.ax+dy*bone.ay+dz*bone.az)*bone.scale,0,1);
    const d=Math.sqrt((dx-u*bone.ax)**2+(dy-u*bone.ay)**2+(dz-u*bone.az)**2)-bone.r-u*bone.dr;
    distance=softMinimum(distance,d,bone.r<.065?.024:.115);
  }
  return distance;
}

// One continuous surface over the muscles and curved limbs, meshed from a signed distance field.
function meshAnatomy(compact){
  const min=[-1.11,-3.15,-.94], size=[3.17,6.17,1.84];
  const [nx,ny,nz]=compact?[59,107,30]:[77,137,38];
  const spacing=[size[0]/nx,size[1]/ny,size[2]/nz];
  const values=new Float32Array((nx+1)*(ny+1)*(nz+1));
  const index=(x,y,z)=>(z*(ny+1)+y)*(nx+1)+x;
  for(let z=0;z<=nz;z++)for(let y=0;y<=ny;y++)for(let x=0;x<=nx;x++){
    values[index(x,y,z)]=surface(min[0]+x*spacing[0],min[1]+y*spacing[1],min[2]+z*spacing[2]);
  }
  const corners=[[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]];
  const tetrahedra=[[0,5,1,6],[0,1,2,6],[0,2,3,6],[0,3,7,6],[0,7,4,6],[0,4,5,6]];
  const positions=[],normals=[],cdf=[];
  const gradients=[new T.Vector3(),new T.Vector3(),new T.Vector3()];
  const p=new T.Vector3(),q=new T.Vector3(),normal=new T.Vector3(),sum=new T.Vector3();
  let total=0;
  function write(a,b,c){
    const point=[a,b,c];sum.set(0,0,0);
    for(let i=0;i<3;i++){
      const {x,y,z}=point[i],d=.002;
      gradients[i].set(surface(x+d,y,z)-surface(x-d,y,z),surface(x,y+d,z)-surface(x,y-d,z),
        surface(x,y,z+d)-surface(x,y,z-d)).normalize();
      sum.add(gradients[i]);
    }
    normal.crossVectors(p.copy(b).sub(a),q.copy(c).sub(a));
    for(const i of normal.dot(sum)>0?[0,1,2]:[0,2,1]){
      positions.push(point[i].x,point[i].y,point[i].z);
      normals.push(gradients[i].x,gradients[i].y,gradients[i].z);
    }
    total+=normal.length()*.5;cdf.push(total);
  }
  for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
    const distances=corners.map(([a,b,c])=>values[index(x+a,y+b,z+c)]);
    if(distances.every(d=>d>=0)||distances.every(d=>d<0))continue;
    const crossing=(i,j)=>{
      const a=corners[i],b=corners[j],f=distances[i]/(distances[i]-distances[j]);
      return new T.Vector3(min[0]+(x+T.MathUtils.lerp(a[0],b[0],f))*spacing[0],
        min[1]+(y+T.MathUtils.lerp(a[1],b[1],f))*spacing[1],
        min[2]+(z+T.MathUtils.lerp(a[2],b[2],f))*spacing[2]);
    };
    for(const tetra of tetrahedra){
      const inside=tetra.filter(i=>distances[i]<0),outside=tetra.filter(i=>distances[i]>=0);
      if(inside.length===1)write(...outside.map(j=>crossing(inside[0],j)));
      if(outside.length===1)write(...inside.map(j=>crossing(outside[0],j)));
      if(inside.length===2){
        const [a,b]=outside.map(j=>crossing(inside[0],j)),[c,d]=outside.map(j=>crossing(inside[1],j));
        write(a,b,c);write(b,d,c);
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  return {geometry,sample(u,v,w,out){
    let a=0,b=cdf.length-1;
    while(a<b){
      const middle=(a+b)>>>1;
      if(u*total<cdf[middle])b=middle;
      else a=middle+1;
    }
    const k=a*9,f=Math.sqrt(v);
    return out.fromArray(positions,k).multiplyScalar(1-f).addScaledVector(p.fromArray(positions,k+3),f*(1-w))
      .addScaledVector(q.fromArray(positions,k+6),f*w);
  }};
}

export const bodyMotionGLSL=`
  vec3 bodyMotion(vec3 p,float reach,float floatTime){
    float arm=smoothstep(.33,1.55,p.x)*smoothstep(.15,.80,p.y);
    float feet=pow(1.-smoothstep(-3.1,-.73,p.y),1.3);
    p.y-=.53*(1.-reach)*arm;
    p.x-=.15*(1.-reach)*arm;
    p.z+=.14*(1.-reach)*arm;
    p.x+=sin(floatTime+p.z*4.)*.15*feet;
    p.z+=sin(floatTime*.77+p.y*.9)*.13*feet;
    return p;
  }
`;

function deform(p,reach,t){
  const arm=ease(p.x,.33,1.55)*ease(p.y,.15,.80);
  const feet=(1-ease(p.y,-3.1,-.73))**1.3;
  p.y-=.53*(1-reach)*arm;p.x-=.15*(1-reach)*arm;p.z+=.14*(1-reach)*arm;
  p.x+=Math.sin(t+p.z*4)*.15*feet;
  p.z+=Math.sin(t*.77+p.y*.9)*.13*feet;
  return p;
}

export function makeFigures(scene,keep,compact){
  const form=meshAnatomy(compact);
  keep(form.geometry);
  const matrices=[new T.Matrix4(),new T.Matrix4()], reaches=[{value:0},{value:0}];
  const time={value:0}, exposure={value:0}, wave={value:-1}, debug={value:0};
  const space=new T.Vector3(),point=new T.Vector3(),scale=new T.Vector3();
  const twist=new T.Quaternion(), euler=new T.Euler(0,0,0,'YXZ');
  function transform(side,t,reach,result){
    const s=side===0?1:-1;
    const meeting=ease(t,16.54,meetingTime), part=ease(t,19.77,21.13);
    euler.set(s*(side===0?.080:.115),s*(-.34+.20*meeting)+side*.13,s*(.16-.22*meeting+.16*part));
    twist.setFromEuler(euler);
    scale.set(s*(side===0?1:1.04),side===0?1:1.06,side===0?.90:1.06);
    deform(point.copy(palm),reach,t+side*2).multiply(scale).applyQuaternion(twist);
    space.set(-s*(1.08*(1-meeting)+part*.18),.53+s*(1-meeting)*.35,
      (side===0?.44:-.46)*(1-meeting));
    return result.compose(space.sub(point),twist,scale);
  }
  const models=[[0xffab7e,0xd53588,0xffd9a1],[0x8fe6fb,0x4058df,0xe8a7ff]].map(([main,mist,light],side)=>{
    const material=keep(new T.ShaderMaterial({
      side:T.DoubleSide,
      uniforms:{time,exposure,wave,debug,reach:reaches[side],side:{value:side},
        base:{value:new T.Color(main)},mist:{value:new T.Color(mist)},light:{value:new T.Color(light)}},
      vertexShader:`
        ${bodyMotionGLSL}
        varying vec3 local,vNormal,eye; uniform float time,reach,side;
        void main(){
          local=position;vNormal=normalMatrix*normal;
          vec4 view=modelViewMatrix*vec4(bodyMotion(position,reach,time+side*2.),1.);
          eye=-view.xyz;gl_Position=projectionMatrix*view;
        }
      `,
      fragmentShader:`
        varying vec3 local,vNormal,eye;
        uniform float time,exposure,wave,debug; uniform vec3 base,mist,light;
        float noise(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.54);}
        void main(){
          vec3 n=normalize(vNormal);if(!gl_FrontFacing)n=-n;
          float facing=max(0.,dot(n,normalize(eye)));
          float edge=pow(1.-facing,2.1);
          float grain=noise(floor(local*58.));
          float gas=sin(local.x*8.+local.y*6.8+local.z*11.+time*.85
            +sin(local.y*3.1-local.z*7.)*1.95)*.5+.5;
          float distanceToPalm=length((local-vec3(1.98,1.05,.27))*vec3(.80,.96,1.2));
          float falloff=smoothstep(.06,1.0,wave*1.65-distanceToPalm*.26);
          float density=exposure*(1.-falloff)*(.92+edge*.08);
          if(grain>density)discard;
          float key=max(0.,dot(n,normalize(vec3(-.25,.65,.72))));
          float beam=step(0.,wave)*exp(-pow((distanceToPalm-wave*5.7)*1.57,2.));
          vec3 color=mix(mist,base,.28+gas*.58)*(.50+ .61*key)
            +edge*light*.49+beam*light*.77;
          color+=light*(pow(grain,16.)*.44+pow(gas,14.)*.15);
          vec3 anatomy=mix(vec3(.29,.27,.39),vec3(.90,.77,.71),key*.82+edge*.13);
          gl_FragColor=vec4(mix(color,anatomy,debug),1.);
        }
      `,
    }));
    const mesh=new T.Mesh(form.geometry,material);
    mesh.matrixAutoUpdate=false;mesh.frustumCulled=false;scene.add(mesh);
    return mesh;
  });
  const anchor=new T.Matrix4();
  const reachAt=t=>ease(t,16.33,meetingTime);
  return {matrices,reaches,sample:form.sample,
    sampleWorld(side,u,v,w,t,out){
      const reach=reachAt(t);
      return deform(form.sample(u,v,w,out),reach,t+side*2).applyMatrix4(transform(side,t,reach,anchor));
    },
    update(t,raw){
      time.value=t;
      debug.value=raw?1:0;
      exposure.value=ease(t,15.18,17.00);
      wave.value=t<meetingTime?-1:(t-meetingTime)*.44;
      for(const [i,model] of models.entries()){
        reaches[i].value=reachAt(t);
        transform(i,t,reaches[i].value,matrices[i]);
        model.visible=t>15.18&&t<21.52;
        model.matrix.copy(matrices[i]);model.matrixWorldNeedsUpdate=true;
      }
    },
  };
}
