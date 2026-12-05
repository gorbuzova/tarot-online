import * as T from '../vendor/three/three.module.min.js';

const tau=Math.PI*2;
const mix=T.MathUtils.lerp;
const random=i=>T.MathUtils.euclideanModulo(Math.sin(i*128.43+21.77)*43758.55,1);
const clockVertex=`
  uniform float motion; varying vec2 vUv; varying vec3 vNormal,vView,vLocal;
  void main(){
    vUv=uv;
    vec3 p=position;
    float lower=max(0.,-p.y);
    p.xz*=1.+sin(motion*2.7)*.10;
    p.y+=sin(motion*2.7+length(p.xz))*max(0.,p.y+.25)*.21;
    p.x+=sin(motion*3.+lower*3.1)*lower*.17;
    p.z+=cos(motion*2.2+lower*3.8)*lower*.12;
    vLocal=p;
    vec4 view=modelViewMatrix*vec4(p,1.);
    vView=-view.xyz; vNormal=normalMatrix*normal;
    gl_Position=projectionMatrix*view;
  }`;

function mergeTubes(parts){
  const vertexCount=parts.reduce((sum,part)=>sum+part.attributes.position.count,0);
  const merged=new T.BufferGeometry();
  for(const name of ['position','normal','uv']){
    const stride=parts[0].attributes[name].itemSize;
    const data=new Float32Array(vertexCount*stride);
    let offset=0;
    for(const part of parts){
      const source=part.attributes[name].array;
      data.set(source,offset);
      offset+=source.length;
    }
    merged.setAttribute(name,new T.BufferAttribute(data,stride));
  }
  const indexCount=parts.reduce((sum,part)=>sum+part.index.count,0);
  const indices=new Uint16Array(indexCount);
  let indexOffset=0,vertexOffset=0;
  for(const part of parts){
    for(const index of part.index.array)indices[indexOffset++]=index+vertexOffset;
    vertexOffset+=part.attributes.position.count;
    part.dispose();
  }
  merged.setIndex(new T.BufferAttribute(indices,1));
  return merged;
}

export function makeJellyField(parent,keep,compact){
  const field=new T.Group();
  parent.add(field);
  const profile=[
    [0,.83],[.24,.82],[.52,.68],[.79,.43],[.96,.14],[.99,-.10],
    [.95,-.22],[.88,-.25],[.82,-.12],[.72,-.06],[.49,.08],[.23,.22],[0,.25],
  ].map(p=>new T.Vector2(...p));
  const bell=keep(new T.LatheGeometry(profile,compact?36:56));
  const tubes=[];
  for(let i=0;i<20;i+=compact?2:1){
    const angle=i*tau/20,len=1.5+random(i)*1.5;
    const points=Array.from({length:11},(_,n)=>{
      const progress=n/10, r=.92+Math.sin(progress*7+i)*.15*progress;
      return new T.Vector3(Math.cos(angle)*r,-.15-progress*len,Math.sin(angle)*r);
    });
    tubes.push(new T.TubeGeometry(new T.CatmullRomCurve3(points),21,.014+random(i+31)*.009,4,false));
  }
  const frills=Array.from({length:4},(_,i)=>{
    const points=Array.from({length:19},(_,n)=>{
      const p=n/18, a=i*tau/4+p*12;
      return new T.Vector3(Math.cos(a)*(.16+p*.22),.23-p*2.05,Math.sin(a)*(.12+p*.27));
    });
    return new T.TubeGeometry(new T.CatmullRomCurve3(points),28,.052,6,false);
  });
  const tendrils=keep(mergeTubes([...tubes,...frills]));
  const colors=[0x6bbaff,0x52e6f4,0xa96cf6,0xe68cce,0x91cfff];
  const heroes=[
    [-1.52,-2.62,-2.3,.96], [1.65,-2.72,-5.0,1.37],[-2.8,-4.18,-8.6,1.42],
    [.23,-2.55,-11.2,1.10], [2.4,-3.22,-12.1,.86],[-.04,-4.48,-14.5,.85],
  ];
  const origins=heroes.concat(Array.from({length:compact?7:13},(_,i)=>[
    (random(i+11)-.5)*16,-2.65-random(i+32)*5.2,-4-random(i+53)*16,.35+random(i+71)*.73,
  ]));
  const creatures=origins.map((origin,i)=>{
    const jelly=new T.Group();
    field.add(jelly);
    const uniforms={motion:{value:0},veil:{value:0},tint:{value:new T.Color(colors[i%colors.length])}};
    const dome=keep(new T.ShaderMaterial({
      uniforms,vertexShader:clockVertex,transparent:true,side:T.DoubleSide,depthWrite:false,
      fragmentShader:`
        uniform float motion,veil; uniform vec3 tint;
        varying vec2 vUv; varying vec3 vNormal,vView,vLocal;
        void main(){
          float facing=abs(dot(normalize(vNormal),normalize(vView)));
          float rim=pow(1.-facing,2.);
          float ribs=pow(.5+.5*cos(vUv.x*94.2478+vLocal.y*3.),9.);
          float ruffle=pow(.5+.5*cos(vUv.x*157.08+vLocal.y*26.),5.)*(1.-smoothstep(-.26,.19,vLocal.y));
          float veins=ribs*(.22+.78*sin(vUv.y*3.1416));
          float heat=.27+.12*sin(motion*2.7);
          vec3 color=tint*(heat+rim*.88+veins*.85+ruffle*.55)+vec3(.11,.23,.26)*rim;
          gl_FragColor=vec4(color,(.31+rim*.48+veins*.19+ruffle*.17)*veil);
        }`,
    }));
    jelly.add(new T.Mesh(bell,dome));
    const filaments=keep(new T.ShaderMaterial({
      uniforms,vertexShader:clockVertex,transparent:true,depthWrite:false,
      fragmentShader:`
        uniform vec3 tint; uniform float motion,veil;
        varying vec2 vUv; varying vec3 vNormal,vView;
        void main(){
          float bands=.57+.43*pow(.5+.5*cos(vUv.x*31.-motion*3.),5.);
          float shine=.65+.35*abs(dot(normalize(vNormal),normalize(vView)));
          gl_FragColor=vec4(tint*(.58+bands*.79)*shine,(1.-vUv.x*.56)*veil);
        }`,
    }));
    jelly.add(new T.Mesh(tendrils,filaments));
    return {jelly,uniforms,origin};
  });
  const bubbleGeo=keep(new T.BufferGeometry());
  const bubblePositions=new Float32Array((compact?100:230)*3);
  const air=new T.BufferAttribute(bubblePositions,3);
  bubbleGeo.setAttribute('position',air);
  const bubbles=new T.Points(bubbleGeo,keep(new T.PointsMaterial({color:0x9fe5fa,size:.07,
    transparent:true,depthWrite:false,blending:T.AdditiveBlending})));
  bubbles.frustumCulled=false;
  field.add(bubbles);
  return {field,update(t,visibility,strange){
    field.visible=visibility>0;
    if(!field.visible)return;
    creatures.forEach(({jelly,uniforms,origin:[x,y,z,scale]},i)=>{
      const phase=t*(.72+random(i+4)*.36)+i*2.19;
      const lift=Math.sin(phase*.6)*.60;
      jelly.position.set(x+Math.sin(phase)*.45+strange*Math.sin(phase*1.3)*1.4,
        y+lift+strange*(.7+Math.sin(i)*1.5),z+Math.cos(phase*.7)*.9+strange*.55);
      jelly.scale.setScalar(scale*(1+.07*Math.sin(phase*2.7)));
      jelly.rotation.set(.19*Math.sin(phase),.15*Math.cos(phase*.67),.15*Math.cos(phase)+strange*Math.sin(i)*.91);
      uniforms.motion.value=phase;
      uniforms.veil.value=visibility;
    });
    for(let i=0;i<air.count;i++){
      const y=T.MathUtils.euclideanModulo(random(i+57)*7+(t-11)*(.42+strange*1.2),7);
      air.setXYZ(i,(random(i+41)-.5)*20+Math.sin(y+i)*.4,-8+y,-random(i+93)*25+4);
    }
    air.needsUpdate=true;
    bubbles.material.opacity=visibility*.53;
  }};
}

const mirrorVertex=`
  varying vec2 vUv; varying vec3 ray;
  void main(){vUv=uv; vec4 world=modelMatrix*vec4(position,1.); ray=world.xyz-cameraPosition;
    gl_Position=projectionMatrix*viewMatrix*world;}
`;
const mirrorFragment=`
  uniform sampler2D lunar,water; uniform float time,opacity,kind,warp;
  varying vec2 vUv; varying vec3 ray;
  float random(vec2 p){return fract(sin(dot(p,vec2(293.51,65.19)))*45819.23);}
  void main(){
    vec2 uv=vUv, p=(uv-.5)*2.;
    vec2 view=normalize(ray).xy;
    p.x+=sin(p.y*10.+time*2.)*warp*.11;
    float edge=max(abs(p.x),abs(p.y));
    float brass=smoothstep(.932,.964,edge)*(1.-smoothstep(.987,1.,edge));
    float bevel=smoothstep(.897,.950,edge)*(1.-smoothstep(.965,.985,edge));
    vec3 color=vec3(.034,.061,.142);
    if(kind<.5){
      vec2 m=(p-vec2(-.18+view.x*.16,.10))*vec2(.88,1.);
      float r=length(m);
      float disk=1.-smoothstep(.63,.65,r);
      vec3 rock=texture2D(lunar,m*.53+vec2(.57,.53)).rgb;
      color+=disk*rock*vec3(.69,.82,1.)+exp(-max(0.,r-.65)*12.)*vec3(.03,.080,.2);
    }else if(kind<1.5){
      vec2 ref=vec2(1.-uv.x,uv.y)+view*.10+vec2(sin(p.y*7.+time)*.025,0.);
      color+=texture2D(water,clamp(ref,0.,1.)).rgb*vec3(.78,1.1,1.26);
    }else if(kind<2.5){
      vec2 st=(p+view*.38)*26.;
      float nebula=pow(max(0.,cos(p.x*3.1+p.y*5.+time*.22)),3.);
      float stars=step(.96,random(floor(st)))*max(0.,1.-length(fract(st)-.5)*2.);
      color+=nebula*vec3(.17,.043,.29)+stars*vec3(.79,.90,1.);
    }else{
      vec2 q=p;
      for(int i=0;i<7;i++){
        q=(q-vec2(view.x*.032,-.039))*1.36;
        float side=max(abs(q.x),abs(q.y));
        float line=exp(-abs(side-.94)*49.);
        color+=line*vec3(.11,.29,.45)/(1.+float(i)*.25);
        color+=step(.66,side)*(1.-step(.96,side))*vec3(.014,.012,.043);
      }
    }
    vec3 glare=vec3(.06,.12,.19)*exp(-abs(p.x+p.y*.66+.35+view.x)*8.);
    color+=glare+bevel*vec3(.10,.24,.31)+brass*vec3(.73,.68,.44);
    gl_FragColor=vec4(color,opacity);
  }`;

export function makeMirrors(parent,keep,compact,lunar,water){
  const group=new T.Group();
  parent.add(group);
  const glass=keep(new T.PlaneGeometry(1,1));
  const spirit=new T.Vector3();
  const tiles=[];
  const rows=compact?10:15;
  for(let row=0;row<rows;row++){
    const z=-10-row*2.65;
    for(let side=0;side<4;side++){
      const floor=side>=2;
      const w=floor?6.6:3.15,h=floor?2.54:4.7;
      const material=keep(new T.ShaderMaterial({
        side:T.DoubleSide,transparent:true,depthWrite:true,
        uniforms:{lunar,water,time:{value:0},opacity:{value:0},kind:{value:floor?3:(row+side)%4},warp:{value:0}},
        vertexShader:mirrorVertex,fragmentShader:mirrorFragment,
      }));
      const mesh=new T.Mesh(glass,material);
      group.add(mesh);
      let x=0,y=-4.5;
      if(floor)y=side===2?-6.65:-2.30;
      else x=(side===0?-1:1)*(3.22+Math.sin(row*.74)*.52);
      tiles.push({mesh,material,x,y,z,w,h,side,row});
    }
  }
  const eyeCenter=new T.Vector3(0,-4.15,-29);
  return {group,update(t,rise,bend,gather,visibility,eyeScale){
    group.visible=visibility>0;
    if(!group.visible)return;
    for(const {mesh,material,x,y,z,w,h,side,row} of tiles){
      const activation=T.MathUtils.smoothstep(rise*1.65-row/(rows+2)*.61,0,1);
      const drag=bend*Math.sin(row*.58-t*2+side*.8);
      const floor=side>=2;
      mesh.visible=activation>.01;
      const opacity=visibility*activation*(1-gather*.96);
      material.uniforms.time.value=t;
      material.uniforms.opacity.value=opacity;
      material.uniforms.warp.value=bend;
      mesh.position.set(x*activation+drag*.65,mix(-2.20,y,activation)+drag*.46,z);
      mesh.rotation.set(mix(-Math.PI/2,floor?-Math.PI/2:0,activation)+drag*.18,
        floor?0:mix(0,(side===0?1:-1)*1.22,activation)+drag*.26,
        bend*(side===3?-.20:.31)*Math.sin(t*1.6-row*.6));
      mesh.scale.set(w,h,1);
      if(gather>0){
        const theta=(row*4+side)/(rows*4)*tau;
        const xEye=Math.cos(theta)*5.1;
        const yEye=Math.sign(Math.sin(theta))*Math.abs(Math.sin(theta))**1.5*1.35;
        spirit.set(eyeCenter.x+xEye*eyeScale,eyeCenter.y+yEye*eyeScale,eyeCenter.z+.19);
        mesh.position.lerp(spirit,gather);
        mesh.rotation.x*=1-gather;
        mesh.rotation.y*=1-gather;
        mesh.rotation.z=mix(mesh.rotation.z,theta+Math.PI*.5,gather);
        mesh.scale.x=mix(w,.72,gather);
        mesh.scale.y=mix(h,.22,gather);
      }
    }
  }};
}
