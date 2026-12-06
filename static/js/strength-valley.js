import * as T from '../vendor/three/three.module.min.js';
import {TAU,ease,random,v} from './strength-sculpt.js';

export const ember=v(-.73,1.20,4.47);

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

function ledge(){
  const n=80,pos=[],colors=[],indices=[],color=new T.Color();
  const rings=[
    [1.01,1.02],[.97,1.04],[1.02,.91],[1.03,.73],[.92,.55],[1.07,.42],[.94,.13],[.93,-.42]
  ];
  for(const [j,[radius,height]] of rings.entries())for(let i=0;i<n;i++){
    const a=TAU*i/n,x=Math.cos(a),z=Math.sin(a);
    const r=radius*(1+.13*Math.cos(a*3+.4)+.065*Math.sin(a*7)+.035*Math.cos(a*13+j*.33));
    const surface=height+(.035+j*.006)*Math.sin(a*11+j)+.046*Math.sin(a*4-.48);
    pos.push(x*r*3.13,surface,z*r*5.95+.13);
    const strata=.52+.36*Math.cos(j*2.11+a*.5)+.12*Math.cos(a*17);
    color.setRGB(.085+strata*.23,.061+strata*.15,.073+strata*.12);colors.push(color.r,color.g,color.b);
    if(j<rings.length-1){
      const k=j*n+i,next=j*n+(i+1)%n;indices.push(k,next,k+n,next,next+n,k+n);
    }
  }
  pos.push(0,1.01,.14);colors.push(.23,.163,.132);
  for(let i=0;i<n;i++)indices.push(n*rings.length,(i+1)%n,i);
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();
  return g;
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
        float wave=exp(-abs(length(p.xz-vec2(-.73,4.47))-(seconds-16.6)*6.)*.8)*calm;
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
  const shelf=new T.Mesh(keep(ledge()),sandstone);land.add(shelf);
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
    [-7,1.27,8,1.8,2.4,1.7],[8,.55,10,2.4,2.1,1.8],[-7,.7,1.3,1.5,2.1,2.1],
    [8,.1,-.9,1.6,2.4,1.7],[-18,1,16,7,7,6],[21,2,18,6,10,6]
  ]){
    const column=new T.Mesh(spire,sandstone);land.add(column);
    column.position.set(x,y,z);column.scale.set(sx,sy,sz);column.rotation.y=z*.67;
    column.rotation.z=Math.sin(x)*.23;
  }
  for(let i=0;i<7;i++){
    const a=i/7*TAU,r=.48+random(i+11)*.19;
    const chip=new T.Mesh(grit,sandstone);land.add(chip);
    chip.position.set(ember.x+Math.cos(a)*r,1.08+random(i+1)*.025,ember.z+Math.sin(a)*r);
    chip.scale.set(.12+random(i+2)*.24,.12+random(i+4)*.13,.14+random(i+3)*.14);
    chip.rotation.y=a;
  }

  const hemi=new T.HemisphereLight(0xffdfd0,0xa8adda,2.47);land.add(hemi);
  const sun=new T.DirectionalLight(0xffbd9d,3.8);sun.position.set(-5,9,3);land.add(sun);
  const back=new T.DirectionalLight(0xc5d7ff,3.8);back.position.set(4,5,-6);land.add(back);
  const lamp=new T.PointLight(0xffa249,0,10,1.12);lamp.position.copy(ember).add(v(0,.35,0));land.add(lamp);
  return {land,update(t,alpha,harmony,fire){
    land.visible=alpha>.002;
    seconds.value=t;calm.value=harmony;opacity.value=alpha;sandstone.opacity=alpha;
    sun.intensity=2.95+harmony*2.9;
    back.intensity=3.8-harmony*1.1;
    lamp.intensity=fire*(3+16*harmony);
  }};
}
