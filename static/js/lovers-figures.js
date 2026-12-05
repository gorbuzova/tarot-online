import * as T from '../vendor/three/three.module.min.js';

const ease=T.MathUtils.smoothstep;
export const meetingTime=18.47;
const palm=new T.Vector3(1.978,1.049,.276);
// Each horizontal section describes back, front and half-width, in that order.
const profiles=[
  {
    trunk:[
      [-.85,-.37,.11,.17],[-.63,-.50,.24,.43],[-.39,-.55,.29,.49],
      [-.10,-.39,.27,.39],[.23,-.33,.25,.325],[.53,-.40,.42,.375],
      [.76,-.44,.50,.414],[.97,-.44,.39,.45],[1.16,-.37,.27,.474],
      [1.32,-.27,.20,.353],[1.43,-.22,.16,.18],
    ],
    head:[
      [1.61,-.145,.20,.155],[1.78,-.19,.25,.165],[1.88,-.25,.408,.178],
      [1.95,-.30,.42,.208],[2.015,-.34,.392,.237],[2.065,-.36,.391,.241],
      [2.12,-.38,.428,.253],[2.18,-.38,.401,.257],[2.225,-.375,.389,.27],
      [2.31,-.36,.365,.276],[2.43,-.33,.347,.26],[2.56,-.27,.295,.212],
      [2.665,-.17,.23,.131],[2.715,-.05,.14,.045],
    ],
    hair:[
      [.64,-.67,-.50,.11],[.82,-.755,-.465,.22],[1.03,-.74,-.365,.29],
      [1.3,-.675,-.295,.31],[1.6,-.58,-.275,.305],[1.9,-.50,-.19,.308],
      [2.22,-.47,-.15,.317],[2.5,-.36,.10,.291],[2.67,-.22,.245,.17],
      [2.735,-.085,.121,.043],
    ],
    hip:.245, thigh:.253, calf:.165, shoulder:.444, upper:.191, foot:.23,
  },
  {
    trunk:[
      [-.85,-.35,.17,.17],[-.61,-.48,.232,.37],[-.35,-.49,.27,.42],
      [-.05,-.38,.33,.396],[.29,-.39,.38,.43],[.62,-.43,.46,.49],
      [.86,-.47,.54,.532],[1.06,-.465,.48,.54],[1.24,-.39,.33,.552],
      [1.39,-.30,.22,.38],[1.5,-.25,.21,.23],
    ],
    head:[
      [1.61,-.19,.23,.192],[1.78,-.23,.29,.20],[1.84,-.26,.396,.207],
      [1.91,-.30,.423,.244],[1.995,-.34,.405,.261],[2.055,-.36,.405,.267],
      [2.12,-.38,.435,.275],[2.166,-.38,.414,.277],[2.214,-.385,.416,.278],
      [2.31,-.382,.41,.285],[2.46,-.35,.384,.273],[2.57,-.29,.34,.213],
      [2.65,-.18,.25,.146],[2.687,-.07,.15,.043],
    ],
    hair:[
      [2.14,-.393,-.24,.21],[2.32,-.405,-.115,.29],[2.49,-.375,.34,.293],
      [2.61,-.293,.361,.244],[2.69,-.19,.271,.155],[2.72,-.09,.16,.073],
    ],
    hip:.215, thigh:.285, calf:.185, shoulder:.519, upper:.227, foot:.275,
  },
];
const fingers=[
  [[1.822,1.079,.362,.049],[1.852,1.265,.365,.039],[1.863,1.389,.366,.032]],
  [[1.838,1.109,.295,.052],[1.868,1.30,.297,.040],[1.883,1.443,.305,.032]],
  [[1.832,1.081,.225,.046],[1.872,1.25,.214,.038],[1.888,1.384,.214,.028]],
  [[1.820,1.041,.167,.041],[1.849,1.204,.155,.034],[1.869,1.308,.155,.024]],
  [[1.746,.959,.204,.063],[1.788,.894,.147,.046],[1.868,.924,.123,.036]],
];
function sectionField(sections,zOffset=0){
  const first=sections[0],last=sections.at(-1);
  // Cubic interpolation creates continuous slopes along the profile, including the face.
  const intervals=sections.slice(1).map((next,i)=>{
    const prev=sections[i],left=sections[Math.max(0,i-1)],right=sections[Math.min(i+2,sections.length-1)];
    const height=next[0]-prev[0];
    return {start:prev[0],end:next[0],height,curves:prev.slice(1).map((v,j)=>{
      const k=j+1,delta=next[k]-v;
      const a=(next[k]-left[k])*height/(next[0]-left[0]);
      const b=(right[k]-v)*height/(right[0]-prev[0]);
      return [v,a,3*delta-2*a-b,a+b-2*delta];
    })};
  });
  return (x,y,z)=>{
    const cap=Math.max(first[0]-y,y-last[0],0);
    if(cap>.16)return cap;
    const row=intervals.find(item=>y<=item.end)??intervals.at(-1);
    const t=T.MathUtils.clamp((y-row.start)/row.height,0,1);
    const [back,front,width]=row.curves.map(([a,b,c,d])=>a+t*(b+t*(c+t*d)));
    const half=(front-back)*.5;
    const rx=(x-(front+back)*.5)/half,rz=(z-zOffset)/width;
    return Math.max(cap-.025,(Math.hypot(rx,rz)-1)*Math.min(half,width)+cap);
  };
}
function anatomyField(side){
  const {trunk,head,hair,hip,thigh,calf,shoulder,upper,foot}=profiles[side];
  const fields=[sectionField(trunk),sectionField(head),sectionField(hair)];
  const contours=[
    // Narrow facial volumes leave the profile readable without ridges across the cheeks.
    [side===0?.391:.415,2.218,0,.068,.103,.071],
    [side===0?.451:.473,2.169,0,.058,.048,.074],
    [side===0?.402:.421,2.057,0,.043,.033,.105],
    [.158,-2.945,.29,foot,.111,.134],[-.10,-2.745,-.36,foot,.113,.126],
    [1.829,1.039,.271,.145,.213,.130],[-.46,-.665,-.64,.10,.196,.107],
  ];
  const paths=[
    [[-.04,1.29,0,.224],[-.035,1.56,0,.166],[.023,1.82,0,.181]],
    [[-.09,-.48,hip,thigh],[-.043,-.93,.273,thigh*.86],[.062,-1.52,.305,.154],
      [.016,-1.96,.307,calf],[-.038,-2.40,.29,.126],[-.042,-2.86,.289,.083]],
    [[-.15,-.48,-hip,thigh*.96],[-.24,-.97,-.28,thigh*.81],[-.21,-1.48,-.329,.151],
      [-.34,-1.88,-.35,calf*.92],[-.38,-2.30,-.366,.122],[-.278,-2.66,-.36,.079]],
    [[-.115,1.18,shoulder,upper],[.115,1.029,.56,upper*.90],[.473,.689,.602,.143],
      [.70,.615,.57,.118],[1.064,.698,.46,.112],[1.43,.834,.351,.087],[1.72,.954,.282,.076]],
    [[-.12,1.17,-shoulder,upper],[-.35,.822,-.596,upper*.83],[-.44,.37,-.66,.127],
      [-.48,.045,-.679,.112],[-.51,-.47,-.66,.073],[-.48,-.60,-.65,.066]],
    ...fingers,
  ];
  const bones=paths.flatMap(path=>path.slice(1).map((end,i)=>{
    const [x,y,z,r]=path[i],ax=end[0]-x,ay=end[1]-y,az=end[2]-z;
    return {x,y,z,r,ax,ay,az,dr:end[3]-r,scale:1/(ax*ax+ay*ay+az*az)};
  }));
  return (x,y,z)=>surface(x,y,z,fields,contours,bones);
}
function softMinimum(a,b,k){
  const h=Math.max(0,k-Math.abs(a-b))/k;
  return Math.min(a,b)-h*h*k*.25;
}
function surface(x,y,z,fields,contours,bones){
  let distance=fields[0](x,y,z);
  distance=softMinimum(distance,fields[1](x,y,z),.045);
  distance=softMinimum(distance,fields[2](x,y,z),.052);
  for(const [a,b,c,rx,ry,rz] of contours){
    const px=x-a,py=y-b,pz=z-c;
    const d=(Math.sqrt((px/rx)**2+(py/ry)**2+(pz/rz)**2)-1)*Math.min(rx,ry,rz);
    distance=softMinimum(distance,d,y>1.8?.033:rx<.2?.045:.073);
  }
  for(const bone of bones){
    const dx=x-bone.x,dy=y-bone.y,dz=z-bone.z;
    const u=T.MathUtils.clamp((dx*bone.ax+dy*bone.ay+dz*bone.az)*bone.scale,0,1);
    const d=Math.sqrt((dx-u*bone.ax)**2+(dy-u*bone.ay)**2+(dz-u*bone.az)**2)-bone.r-u*bone.dr;
    distance=softMinimum(distance,d,bone.r<.065?.020:.076);
  }
  return distance;
}

// One continuous surface over the muscles and curved limbs, meshed from a signed distance field.
function meshAnatomy(compact,side){
  const surface=anatomyField(side);
  const min=[-.89,-3.13,-.88], size=[2.99,5.98,1.76];
  const [nx,ny,nz]=compact?[52,112,30]:[68,146,36];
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

// The mesh, arriving stars and departing butterflies all use the same pose.
export const bodyMotionGLSL=`
  vec2 turn(vec2 p,vec2 pivot,float angle){
    vec2 d=p-pivot;float c=cos(angle),s=sin(angle);
    return pivot+vec2(c*d.x-s*d.y,s*d.x+c*d.y);
  }
  vec3 bodyMotion(vec3 p,float reach,float t,float side){
    vec3 rest=p;
    float armHeight=smoothstep(.29,.50,rest.y)*(1.-smoothstep(1.43,1.62,rest.y));
    float forearm=smoothstep(.51,.89,rest.x)*armHeight;
    float arm=smoothstep(.04,.44,rest.x)*max(smoothstep(.24,.43,rest.z),smoothstep(.54,.84,rest.x))*armHeight;
    p.xy=turn(p.xy,vec2(.70,.615),-.53*(1.-reach)*forearm);
    p.xy=turn(p.xy,vec2(-.02,1.12),(-.83*(1.-reach)+.035*sin(t*2.1)*(1.-reach))*arm);
    p.z+=.13*sin(3.14159*reach)*arm;
    float head=smoothstep(1.40,1.92,rest.y);
    p.xy=turn(p.xy,vec2(.015,1.60),(.095*(1.-reach)-.092*reach+.027*sin(t*2.))*head);
    p.xz=turn(p.xz,vec2(.06,0.),(.08-.18*reach+.045*sin(t*1.6))*head);
    float hair=(1.-side)*(1.-smoothstep(-.40,-.22,rest.x))*(1.-smoothstep(1.22,2.25,rest.y));
    p.x+=hair*(.029+.063*sin(t*2.75+rest.y*3.1));
    p.z+=hair*.105*sin(t*2.35+rest.y*3.7);
    float leg=1.-smoothstep(-2.87,-.57,rest.y);
    float back=1.-2.*smoothstep(-.17,.19,rest.z);
    p.xy=turn(p.xy,vec2(-.13,-.52),leg*(.032+back*.105*sin(t*1.95))* (1.-.53*reach));
    p.xy=turn(p.xy,vec2(rest.z>0.?-.045:-.27,rest.z>0.?-2.85:-2.65),
      (1.-smoothstep(-2.94,-2.61,rest.y))*.115*sin(t*2.55+back));
    return p;
  }
`;

function turn(p,a,b,u,v,angle){
  const x=p[a]-u,y=p[b]-v,c=Math.cos(angle),s=Math.sin(angle);
  p[a]=u+c*x-s*y;p[b]=v+s*x+c*y;
}

function deform(p,reach,t,side){
  const {x,y,z}=p;
  const armHeight=ease(y,.29,.50)*(1-ease(y,1.43,1.62));
  const forearm=ease(x,.51,.89)*armHeight;
  const arm=ease(x,.04,.44)*Math.max(ease(z,.24,.43),ease(x,.54,.84))*armHeight;
  turn(p,'x','y',.70,.615,-.53*(1-reach)*forearm);
  turn(p,'x','y',-.02,1.12,(-.83+.035*Math.sin(t*2.1))*(1-reach)*arm);
  p.z+=.13*Math.sin(Math.PI*reach)*arm;
  const head=ease(y,1.40,1.92);
  turn(p,'x','y',.015,1.60,(.095*(1-reach)-.092*reach+.027*Math.sin(t*2))*head);
  turn(p,'x','z',.06,0,(.08-.18*reach+.045*Math.sin(t*1.6))*head);
  const hair=(1-side)*(1-ease(x,-.40,-.22))*(1-ease(y,1.22,2.25));
  p.x+=hair*(.029+.063*Math.sin(t*2.75+y*3.1));
  p.z+=hair*.105*Math.sin(t*2.35+y*3.7);
  const leg=1-ease(y,-2.87,-.57),back=1-2*ease(z,-.17,.19);
  turn(p,'x','y',-.13,-.52,leg*(.032+back*.105*Math.sin(t*1.95))*(1-.53*reach));
  turn(p,'x','y',z>0?-.045:-.27,z>0?-2.85:-2.65,(1-ease(y,-2.94,-2.61))*.115*Math.sin(t*2.55+back));
  return p;
}

export function makeFigures(scene,keep,compact){
  const forms=profiles.map((_,side)=>meshAnatomy(compact,side));
  forms.forEach(form=>keep(form.geometry));
  const matrices=[new T.Matrix4(),new T.Matrix4()], reaches=[{value:0},{value:0}];
  const time={value:0}, exposure={value:0}, wave={value:-1}, debug={value:0};
  const space=new T.Vector3(),point=new T.Vector3(),scale=new T.Vector3();
  const twist=new T.Quaternion(), euler=new T.Euler(0,0,0,'YXZ');
  function transform(side,t,result){
    const s=side===0?1:-1;
    const meeting=ease(t,16.48,meetingTime), part=ease(t,19.77,21.13);
    const drift=(1-meeting)*Math.sin(t*2.9+side*.8);
    euler.set(s*(.055+.045*drift),s*(-.255+.17*meeting)+side*.065,
      s*(.09-.155*meeting+.12*part+.025*drift));

    twist.setFromEuler(euler);
    scale.set(s*(side===0?1:1.06),side===0?1:1.103,side===0?.96:1.03);
    point.copy(palm).multiply(scale).applyQuaternion(twist);
    space.set(-s*(1.00*(1-meeting)+part*.18),.53+s*(1-meeting)*.24+drift*.066,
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
          local=position;
          float phase=time+side*2.;
          vec3 center=bodyMotion(position,reach,phase,side);
          vec3 axis=abs(normal.y)>.9?vec3(1.,0.,0.):vec3(0.,1.,0.);
          vec3 tangent=normalize(cross(axis,normal));
          vec3 bitangent=cross(normal,tangent);
          vec3 u=bodyMotion(position+.012*tangent,reach,phase,side)-center;
          vec3 v=bodyMotion(position+.012*bitangent,reach,phase,side)-center;
          vNormal=normalMatrix*normalize(cross(u,v));
          vec4 view=modelViewMatrix*vec4(center,1.);
          eye=-view.xyz;gl_Position=projectionMatrix*view;
        }
      `,
      fragmentShader:`
        varying vec3 local,vNormal,eye;
        uniform float time,exposure,wave,debug,side; uniform vec3 base,mist,light;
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
          if(grain>mix(density,1.,debug))discard;
          float key=max(0.,dot(n,normalize(vec3(-.25,.65,.72))));
          float beam=step(0.,wave)*exp(-pow((distanceToPalm-wave*5.7)*1.57,2.));
          vec3 color=mix(mist,base,.28+gas*.58)*(.57+.56*key)
            +edge*light*.49+beam*light*.77;
          color+=light*(pow(grain,16.)*.44+pow(gas,14.)*.15);
          float longHair=(1.-side)*(1.-smoothstep(-.49,-.33,local.x))*smoothstep(.69,1.10,local.y);
          color=mix(color,color*vec3(.93,.55,1.12),longHair*.45);
          vec3 anatomy=mix(vec3(.29,.27,.39),vec3(.90,.77,.71),key*.82+edge*.13);
          gl_FragColor=vec4(mix(color,anatomy*(1.-longHair*.18),debug),1.);
        }
      `,
    }));
    const mesh=new T.Mesh(forms[side].geometry,material);
    mesh.matrixAutoUpdate=false;mesh.frustumCulled=false;scene.add(mesh);
    return mesh;
  });
  const anchor=new T.Matrix4();
  const reachAt=(t,side)=>ease(t,16.83+side*.25,meetingTime);
  return {matrices,reaches,sample(side,u,v,w,out){return forms[side].sample(u,v,w,out); },
    sampleWorld(side,u,v,w,t,out){
      const reach=reachAt(t,side);
      return deform(forms[side].sample(u,v,w,out),reach,t+side*2,side).applyMatrix4(transform(side,t,anchor));
    },
    update(t,raw){
      time.value=t;
      debug.value=raw?1:0;
      exposure.value=ease(t,15.18,17.00);
      wave.value=t<meetingTime?-1:(t-meetingTime)*.44;
      for(const [i,model] of models.entries()){
        reaches[i].value=reachAt(t,i);
        transform(i,t,matrices[i]);
        model.visible=t>15.18&&t<21.52;
        model.matrix.copy(matrices[i]);model.matrixWorldNeedsUpdate=true;
      }
    },
  };
}
