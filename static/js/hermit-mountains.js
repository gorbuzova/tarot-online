import * as T from '../vendor/three/three.module.min.js';
import {TAU,ease,mesh,mix,noiseGLSL,random,route,routes,v} from './hermit-route.js';

const keyPeaks=[
  [-12.82,5.25,10,9,13],[10.67,1.21,17,7.7,12],[-7.66,-3.66,11.3,4.87,8.35],
  [5.06,-5.58,15.5,4.4,6.1],[-13.73,-13.68,22.0,5.7,10.6],[3.54,-13.06,16.9,5.82,7.99],
  [14.03,-17.9,19.2,8.0,11.5],[-13.3,-24.6,29.3,8.1,13.3],[-1.42,-26.2,21.8,10.7,13.8],
  [8.8,-39,33.13,13.6,13.6],[-8.23,-44.12,26.7,11.7,15.6],[24.6,-40.5,34.8,15.2,16.3],
  [-31.3,-23.4,32.2,14.7,15.5],[21.5,2.4,26.8,13.2,14.2],[32.6,-22,35.9,13.8,17],
];
const distant=[
  [-38,-46,42,21,24],[-35,-69,49,22,22],[-13,-71,45,19,21],
  [10,-77,48,20,27],[35,-69,56,23,26],[52,-46,39,22,28],[-50,-17,38,21,24],
  [43,12,43,23,21],[70,-62,56,24,24],[-61,-68,53,24,24],[14,-116,45,37,30]
];

function crag(x,z,peaks){
  let h=0;
  for(const [a,b,height,sx,sz] of peaks){
    const dx=(x-a)/sx,dz=(z-b)/sz;
    const r=Math.hypot(dx,dz);
    const bearing=Math.atan2(dz,dx);
    const outline=1+.14*Math.sin(bearing*3+x*.13)+.14*Math.sin(bearing*5+z*.10);
    const peak=Math.max(0,1-r*outline)**.99*height;
    h=Math.max(h,peak);
  }
  return h;
}

function grit(x,z){
  return Math.sin(x*.49+Math.sin(z*.39)*1.47)*.83+Math.cos(z*.54+Math.sin(x*.33)*1.81)*.71+
    Math.sin(x*1.83-z*.96+Math.cos(z*1.28))*.38+Math.sin(z*3.90-x*2.71)*.195;
}

const nearSamples=[...route.getPoints(180),...routes.flatMap(branch=>branch.getPoints(60))];
function terrainWidth(x,z){
  let nearest,dist=Infinity;
  for(const p of nearSamples){
    const d=(p.x-x)**2+(p.z-z)**2;
    if(d<dist){dist=d;nearest=p;}
  }
  return [nearest,Math.sqrt(dist)];
}

function gorgeDepth(x,z){
  const first=(x+7.61)**2*.146+(z+14.91)**2*.22;
  const second=(x-4.39)**2*.175+(z+21.48)**2*.24;
  return 4.65*Math.exp(-first)+3.1*Math.exp(-second);
}

function mountainGrid(compact,far){
  const n=far?(compact?81:132):(compact?103:153);
  const W=far?199:116,D=far?161:97,ox=-W*.5,oz=far?-132:-67;
  const g=new T.PlaneGeometry(W,D,n,n);
  g.rotateX(-Math.PI*.5);g.translate(W*.5+ox,0,D*.5+oz);
  const pos=g.attributes.position;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i);
    const light=grit(x,z);
    if(far){
      const shape=crag(x,z,distant);
      pos.setY(i,-10.65+shape+light*ease(shape,0,9)*1.08);
      continue;
    }
    const [foot,d]=terrainWidth(x,z);
    const peak=crag(x,z,keyPeaks);
    const ridge=-4.5+peak+light*(.63+.055*peak);
    const terrace=foot.y-.56-Math.min(d*.34,1.6)+light*.16;
    const ravine=Math.floor((z+78)*.19)%4===0?-1.0:0;
    const height=mix(terrace+ravine*ease(d,1.50,3),ridge,ease(d,2.15,7.6));
    pos.setY(i,height-gorgeDepth(x,z));
  }
  g.computeVertexNormals();return g;
}

export const rockFragment=noiseGLSL+String.raw`
  uniform vec3 lamp;
  uniform float t,alpha,dawn,flame;
  varying vec3 world,normalWorld;
  void main(){
    vec3 n=normalize(normalWorld);
    vec3 delta=lamp-world;
    float d=length(delta);
    float diffuse=max(0.,dot(n,normalize(delta)));
    float lantern=exp(-d*.218)*flame*(.37+.63*diffuse);
    vec2 p=world.xz*.19;
    float layers=fbm(p+vec2(world.y*.07,-world.y*.08));
    float bed=world.y*3.20+world.x*.64+world.z*.41+4.1*layers;
    float faults=pow(.5+.5*cos(bed),11.);
    float stone=fbm(p*2.7+world.y*.37)+.15*grain(p*24.+world.y*.19);
    float upness=smoothstep(.35,.91,n.y);
    float cliff=smoothstep(.37,.99,stone);
    float ridge=clamp(.19+.60*dot(n,normalize(vec3(-.69,.67,-.31))),0.,1.);
    vec3 shadow=mix(vec3(.081,.109,.189),vec3(.096,.195,.248),dawn);
    vec3 basalt=mix(vec3(.263,.267,.393),vec3(.446,.485,.52),dawn);
    vec3 col=mix(shadow,basalt,ridge*.56+layers*.26+cliff*.22);
    col*=.79+.31*stone-.21*faults;
    col+=upness*cliff*vec3(.064,.102,.136);
    float slope=max(0.,dot(n,normalize(vec3(-.72,.44,.34))));
    float windward=pow(slope,1.9)*smoothstep(1.0,20.0,world.y);
    col+=windward*vec3(.224,.105,.068)*dawn;
    col+=lantern*vec3(.65,.339,.114)*(1.+.39*faults);
    float snow=smoothstep(15.,26.,world.y)*upness*smoothstep(.49,.74,layers);
    col=mix(col,vec3(.62,.67,.72)*(ridge*.34+.58),snow*(.24+.52*dawn));
    float fog=smoothstep(17.,112.,distance(cameraPosition,world))*.84;
    vec3 air=mix(vec3(.24,.254,.391),vec3(.456,.50,.61),dawn);
    gl_FragColor=vec4(mix(col,air,fog),alpha);
  }
`;

export function makeRockMaterial(keep,uniforms){
  return keep(new T.ShaderMaterial({
    uniforms,transparent:true,
    vertexShader:`varying vec3 world,normalWorld;void main(){
      vec4 p=vec4(position,1.);vec3 localNormal=normal;
      #ifdef USE_INSTANCING
        p=instanceMatrix*p;localNormal=mat3(instanceMatrix)*localNormal;
      #endif
      world=(modelMatrix*p).xyz;normalWorld=mat3(modelMatrix)*localNormal;
      gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
    }`,
    fragmentShader:rockFragment
  }));
}

export function makeMountains(group,keep,compact,uniforms){
  const material=makeRockMaterial(keep,uniforms);
  mesh(group,keep(mountainGrid(compact,true)),material);
  mesh(group,keep(mountainGrid(compact,false)),material);

  // Loose shale is sampled from the same dressed tops, beyond the passage.
  const rock=keep(new T.IcosahedronGeometry(1,1));
  const attr=rock.attributes.position;
  for(let i=0;i<attr.count;i++){
    const x=attr.getX(i),y=attr.getY(i),z=attr.getZ(i);
    const wobble=.79+.23*Math.sin(x*17+y*21-z*12)+.15*Math.sin(z*29);
    attr.setXYZ(i,x*wobble+y*.34,y*wobble,z*wobble);
  }
  rock.computeVertexNormals();
  const total=compact?113:178,rocks=new T.InstancedMesh(rock,material,total);
  const pose=new T.Object3D(),point=v();group.add(rocks);
  for(let i=0;i<total;i++){
    route.getPoint(random(i+32),point);
    const length=.32+random(i+18)**1.39*1.84;
    const offset=(i%2===0?-1:1)*(1.98+random(i+88)*2.23);
    const x=point.x+offset,z=point.z+(random(i+58)-.5)*2;
    const [p,d]=terrainWidth(x,z);
    const h=mix(p.y-.38-Math.min(d*.34,1.6)+grit(x,z)*.21,-4.5+crag(x,z,keyPeaks)+grit(x,z)*.67,ease(d,2.15,7.6));
    pose.position.set(x,h-gorgeDepth(x,z)+length*.22,z);pose.rotation.set(random(i+60)*.4,random(i+75)*TAU,random(i)*.45);
    pose.scale.set(length*.73,length*(.8+random(i+80)),length*.66);
    pose.updateMatrix();rocks.setMatrixAt(i,pose.matrix);
  }
  rocks.computeBoundingSphere();
  return material;
}

export function makeMist(group,keep,compact,uniforms){
  const sphere=keep(new T.SphereGeometry(195,38,22));
  const background=mesh(group,sphere,keep(new T.ShaderMaterial({
    uniforms,side:T.BackSide,transparent:true,depthWrite:false,
    vertexShader:`varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:noiseGLSL+String.raw`
      varying vec3 p;uniform float t,alpha,dawn;
      void main(){
        vec3 d=normalize(p);float bearing=atan(d.x,-d.z);
        vec2 uv=vec2(bearing*4.12,d.y*12.2);
        float hold=fbm(uv+vec2(t*.06,-t*.032)+fbm(uv*.74)*.74);
        float haze=pow(max(0.,dot(d,normalize(vec3(-.35,.20,-1.)))),12.);
        vec3 horizon=mix(vec3(.31,.245,.37),vec3(.74,.53,.48),dawn);
        vec3 high=mix(vec3(.065,.102,.214),vec3(.145,.26,.38),dawn);
        vec3 c=mix(horizon,high,smoothstep(-.13,.77,d.y));
        c+=haze*vec3(.20,.17,.13)*dawn;
        c=mix(c,mix(vec3(.259,.30,.445),vec3(.53,.57,.65),dawn),smoothstep(.41,.70,hold)*.71);
        gl_FragColor=vec4(c,alpha);
      }`
  })));
  background.renderOrder=-15;background.frustumCulled=false;

  const plane=keep(new T.PlaneGeometry(1,1));
  const banks=[
    [-11,-3.1,-15,94,83,-Math.PI*.5,0],[6,1.1,-31,78,79,-Math.PI*.5,0],
    [0,6.0,-32,81,69,-Math.PI*.5,0],[-1,11.55,-32,81,66,-Math.PI*.5,0],
    [17,15.7,-46,82,69,-Math.PI*.5,0],[-22,19.3,-66,78,59,-Math.PI*.5,0],
    [0,2.5,2.55,23,6,.10,1],[-2,4.1,-4.7,31,9,.14,1],
    [-6.0,9.45,-16.60,33,8,-.25,1],[1.89,18.3,-27.1,36,8,.27,1],
    [4.1,23.0,-34.2,37,9,-.11,1]
  ];
  const fog=[];
  for(const [i,[x,y,z,sx,sy,rot,close]] of banks.entries()){
    if(compact&&(i===1||i===5))continue;
    const material=keep(new T.ShaderMaterial({
      uniforms:{...uniforms,seed:{value:i*5.31},close:{value:close}},transparent:true,
      depthWrite:false,side:T.DoubleSide,
      vertexShader:`varying vec3 world;varying vec2 p;void main(){
        p=uv;world=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}`,
      fragmentShader:noiseGLSL+String.raw`
        varying vec3 world;varying vec2 p;uniform vec3 lamp;uniform float t,alpha,flame,dawn,seed,close;
        void main(){
          vec2 uv=p*mix(vec2(7.5,6.),vec2(4.,2.55),close)+vec2(seed-t*.083,seed*.21+t*.059);
          float billow=fbm(uv+fbm(uv*.82-2.)*.70);
          float edge=pow(max(0.,sin(p.x*3.141593)*sin(p.y*3.141593)),1.18);
          float density=smoothstep(.35,.76,billow)*edge;
          float d=length(world-lamp);
          float warm=exp(-d*.20)*flame;
          vec3 tone=mix(vec3(.19,.21,.33),vec3(.58,.65,.76),dawn*.81)+.145*billow;
          tone+=vec3(.75,.35,.08)*warm;
          float soft=close*(.08+.39*(1.-dawn))+(1.-close)*(.34+dawn*.13);
          float near=smoothstep(.54,2.0,length(cameraPosition-world));
          gl_FragColor=vec4(tone,density*soft*alpha*near);
        }`
    }));
    const bank=mesh(group,plane,material,x,y,z);
    bank.scale.set(sx,sy,1);bank.rotation.x=rot;bank.renderOrder=3;
    fog.push({bank,x,y,i,close});
  }

  return (time,coarse)=>{
    for(const {bank,x,y,i,close} of fog){
      bank.visible=!(coarse&&i%3===0);
      bank.position.x=x+Math.sin(time*.49+i*.9)*(close?2.45:3.98);
      bank.position.y=y+.49*Math.sin(time*.57+i);
    }
  };
}
