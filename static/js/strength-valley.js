import * as T from '../vendor/three/three.module.min.js';
import {TAU,ease,random} from './strength-sculpt.js';
import {pearl} from './strength-dragon-head.js';

const noiseCode=String.raw`
  float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float cloud(vec2 p){
    vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
    return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),u.x),u.y);
  }
  float fbm(vec2 p){
    return cloud(p)*.51+cloud(p*2.08+19.)*.26+cloud(p*4.29-6.)*.14+cloud(p*8.81+4.)*.09;
  }
`;

function floorHeight(x,z){
  return -.20+Math.sin(x*.58+z*.44)*.17+Math.sin(x*.22-z*.13)*.32+
    .19*Math.cos(z*1.1+x*.53)+.6*ease(Math.abs(x),6,20);
}

function stone(seed,steps=1){
  const geometry=new T.IcosahedronGeometry(1,steps),p=geometry.attributes.position;
  const color=[],warm=new T.Color(0x9b6954),cold=new T.Color(0x626e92),tint=new T.Color();
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const broken=1+.14*Math.sin(x*11+y*13+z*9+seed)+.12*Math.cos(y*17+z*11+x*9+seed);
    p.setXYZ(i,x*broken+.15*y, y*broken,z*(1+.11*Math.cos(y*19-z*12)));
    const layer=.5+.5*Math.sin(y*13+z*2+x*1.2);
    tint.copy(cold).lerp(warm,layer*.73).multiplyScalar(.69+.26*Math.sin(x*7+z*8+seed)+layer*.44);
    color.push(tint.r,tint.g,tint.b);
  }
  geometry.setAttribute('color',new T.Float32BufferAttribute(color,3));
  geometry.computeVertexNormals();return geometry;
}

export function makeValley(scene,keep,compact){
  const land=new T.Group();scene.add(land);
  const seconds={value:0},calm={value:0},opacity={value:0};
  const shared={seconds,calm,opacity};
  function object(geometry,material){
    const mesh=new T.Mesh(keep(geometry),keep(material));land.add(mesh);return mesh;
  }
  const sky=object(new T.SphereGeometry(156,40,20),new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.BackSide,uniforms:shared,
    vertexShader:`varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:noiseCode+String.raw`
      varying vec3 p;uniform float seconds,calm,opacity;
      void main(){
        vec3 d=normalize(p);float y=max(.025,d.y+.13);
        vec2 drift=d.xz/y*.54;
        vec2 motion=vec2(seconds*(.52-calm*.29),seconds*.065);
        float strata=fbm(drift*2.8+motion+fbm(drift*.81-motion*.28));
        float ridges=fbm(drift*5.1-motion*.36+vec2(34.,7.));
        float opening=pow(max(0.,dot(d,normalize(vec3(-.72,.38,-1.)))),5.);
        float cloudCover=smoothstep(.33,.66,strata+ridges*.12-calm*(.19+opening*.36));
        vec3 horizon=mix(vec3(.32,.23,.38),vec3(.75,.46,.36),calm);
        vec3 high=mix(vec3(.052,.09,.181),vec3(.095,.22,.33),calm);
        vec3 color=mix(horizon,high,smoothstep(-.06,.59,d.y));
        vec3 cloudLit=mix(vec3(.24,.23,.34),vec3(.46,.29,.34),calm);
        vec3 cloudDark=vec3(.061,.08,.134);
        color=mix(color,mix(cloudLit,cloudDark,smoothstep(.49,.81,strata)),cloudCover*.94);
        color+=vec3(.40,.23,.09)*opening*calm*(.22+.78*(1.-cloudCover));
        gl_FragColor=vec4(color,opacity);
      }`
  }));
  sky.renderOrder=-15;sky.frustumCulled=false;
  const ground=new T.PlaneGeometry(242,242,compact?67:96,compact?67:96);
  ground.rotateX(-Math.PI/2);
  const p=ground.attributes.position;
  for(let i=0;i<p.count;i++)p.setY(i,floorHeight(p.getX(i),p.getZ(i)));
  ground.computeVertexNormals();
  object(ground,new T.ShaderMaterial({
    transparent:true,uniforms:shared,
    vertexShader:`varying vec3 p,n;void main(){p=position;n=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:noiseCode+String.raw`
      varying vec3 p,n;uniform float seconds,calm,opacity;
      void main(){
        vec2 q=p.xz*1.7;
        float strata=fbm(q*.36),grain=cloud(q*16.);
        float channel=smoothstep(.44,.8,fbm(q*.70+strata*3.));
        float veins=pow(.5+.5*sin(p.z*4.9+p.x*.78+strata*16.),9.);
        float wind=pow(max(0.,sin(p.z*1.5+p.x*.45+seconds*4.+strata*3.)),5.)*.18;
        float wave=exp(-abs(length(p.xz-vec2(0.,1.27))-(seconds-17.)*6.)*.5)*calm;
        vec3 dark=mix(vec3(.094,.074,.11),vec3(.17,.123,.114),calm);
        vec3 sand=mix(vec3(.48,.27,.25),vec3(.64,.42,.25),calm);
        vec3 c=mix(dark,sand,clamp(strata*.72+channel*.14+veins*.19+grain*.19+wind,0.,1.));
        c*=.77+.28*dot(normalize(n),normalize(vec3(-.37,.86,-.35)));
        c+=wave*vec3(.27,.18,.07);
        float distant=smoothstep(15.,102.,distance(p,cameraPosition));
        gl_FragColor=vec4(mix(c,mix(vec3(.28,.22,.31),vec3(.64,.38,.29),calm),distant),opacity);
      }`
  }));
  const sandstone=keep(new T.MeshStandardMaterial({color:0xffffff,vertexColors:true,transparent:true,roughness:.96}));
  const grit=keep(stone(3,1)),spire=keep(stone(6,2)),count=compact?109:170;
  const rocks=new T.InstancedMesh(grit,sandstone,count);land.add(rocks);rocks.frustumCulled=false;
  const dummy=new T.Object3D();
  for(let i=0;i<count;i++){
    const a=random(i+17)*TAU,r=5.1+random(i+33)**1.85*45;
    const x=Math.cos(a)*r*1.6,z=Math.sin(a)*r;
    const size=.13+random(i+71)**2*1.17;
    dummy.position.set(x,floorHeight(x,z)+size*.15,z);
    dummy.rotation.set(random(i+7)*.5,a,.31*random(i+80));
    dummy.scale.set(size*(.6+random(i+31)),size*.67,size*(.9+random(i+1)));
    dummy.updateMatrix();rocks.setMatrixAt(i,dummy.matrix);
  }
  for(const [x,y,z,sx,sy,sz] of [
    [-16,2,-18,6,9,7],[-12,3,-23,4,10,6],[-22,4,-33,6,13,7],[-7,1,-29,4,7,10],
    [13,2,-19,5,8,6],[18,5,-26,4,13,7],[24,3,-40,8,11,14],
    [37,2,-31,10,16,11],[-37,0,-45,10,13,11],[4,2,-49,9,13,11],
    [-12,1.27,8,2.8,5.4,3.7],[12,.55,10,2.9,4.1,2.8],[-10,.7,-1.3,2.5,6.1,3.1],
    [10,.1,-.9,2.7,7.4,3.7],[-18,1,16,7,7,6],[21,2,18,6,10,6]
  ]){
    const column=new T.Mesh(spire,sandstone);land.add(column);
    column.position.set(x,y,z);column.scale.set(sx,sy,sz);column.rotation.y=z*.67;
    column.rotation.z=Math.sin(x)*.23;
  }
  const cloudGeo=keep(new T.PlaneGeometry(1,1));
  const banks=[];
  for(const [i,[x,y,z,wide,tall]] of [
    [-16,5.2,-4,30,7.5],[11,4.0,-13,36,9.5],[-8,2.4,8,26,6.6],
    [13,6.1,10.4,21,6.9],[-13,8.0,13,22,6.4],[-3,5.14,18.3,25,5.2]
  ].entries()){
    const material=keep(new T.ShaderMaterial({
      uniforms:{...shared,seed:{value:i*11.41},near:{value:i>=3?1:0}},
      vertexShader:`varying vec2 p;void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:noiseCode+String.raw`
        uniform float seconds,calm,opacity,seed,near;varying vec2 p;
        void main(){
          vec2 uv=p*vec2(4.0,2.3)+vec2(seed-seconds*.21,seconds*.11);
          float broad=fbm(uv+fbm(uv*.78+1.9)*.58);
          float tow=fbm(uv*2.08+fbm(uv*.78-seconds*.26));
          float edge=pow(max(0.,sin(p.x*3.141593)*sin(p.y*3.141593)),1.42);
          float mist=smoothstep(.39,.75,broad+tow*.10)*edge;
          vec3 tone=mix(vec3(.18,.26,.38),vec3(.69,.46,.39),calm*.83);
          tone+=vec3(.25,.189,.19)*smoothstep(.44,.77,broad);
          float clearance=smoothstep(9.4,10.48,seconds);
          gl_FragColor=vec4(tone,mist*opacity*(.44+near*.27*(1.-clearance))*(1.-calm*.41));
        }`,
      transparent:true,depthWrite:false,side:T.DoubleSide
    }));
    const bank=new T.Mesh(cloudGeo,material);land.add(bank);
    bank.position.set(x,y,z);bank.scale.set(wide,tall,1);bank.renderOrder=2;
    banks.push({bank,x,y,i});
  }

  const hemi=new T.HemisphereLight(0xffdfd0,0xa8adda,2.47);land.add(hemi);
  const sun=new T.DirectionalLight(0xffbd9d,3.8);sun.position.set(-5,9,3);land.add(sun);
  const back=new T.DirectionalLight(0xc5d7ff,3.8);back.position.set(4,5,-6);land.add(back);
  const fill=new T.DirectionalLight(0xffead9,1.22);fill.position.set(.9,10,14);land.add(fill);
  const lamp=new T.PointLight(0xffa249,0,24,1.14);lamp.position.copy(pearl);land.add(lamp);
  return {land,update(t,alpha,harmony,fire){
    land.visible=alpha>.002;
    seconds.value=t;calm.value=harmony;opacity.value=alpha;sandstone.opacity=alpha;
    sun.intensity=2.95+harmony*2.9;
    back.intensity=3.8-harmony*1.1;
    lamp.intensity=fire*27+harmony*16;
    for(const {bank,x,y,i} of banks){
      bank.position.x=x+Math.sin(t*.40+i*.58)*3.65+(t-9.5)*(i>=3?1.12:.45);
      bank.position.y=y+.42*Math.sin(t*.84+i);
    }
  }};
}
