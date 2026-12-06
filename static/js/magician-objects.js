import * as T from '../vendor/three/three.module.min.js';
import {center,crystal,ease,lathe,noise,palette,radialPlate,stations,tau} from './magician-shapes.js';

const up=new T.Vector3(0,1,0);
const v=(x,y,z)=>new T.Vector3(x,y,z);

export function makeObjects(room,keep){
  const materials=[];
  const metal=(color,emissive,roughness=.38)=>{
    const mat=keep(new T.MeshStandardMaterial({color,emissive,emissiveIntensity:.48,metalness:.48,roughness,transparent:true}));
    materials.push(mat);return mat;
  };
  const brass=metal(0xe8ae55,0xad591c),silver=metal(0xcadfeb,0x4e809e,.21);
  const garnet=metal(0xaa343f,0x842334),enamel=metal(0x298d85,0x095e64),iron=metal(0x35294a,0x2a163c);
  const wood=metal(0xa85025,0x51210d,.69);
  const gem=metal(0xec5394,0xb02b60,.21);
  function add(parent,geometry,material,x=0,y=0,z=0){
    const mesh=new T.Mesh(keep(geometry),material);
    mesh.position.set(x,y,z);parent.add(mesh);return mesh;
  }

  const wand=new T.Group();
  const rod=new T.CatmullRomCurve3([v(.08,-1.60,-.05),v(-.12,-1.07,.01),v(.10,-.43,.025),v(-.10,.68,.08),v(.062,1.65,0)]);
  add(wand,new T.TubeGeometry(rod,32,.154,12,false),wood);
  for(let i=0;i<9;i++){
    const p=rod.getPoint(.06+i*.109);
    const ring=add(wand,new T.TorusGeometry(.156+.03*(i%3),.039,6,20),i%3===0?brass:garnet,p.x,p.y,p.z);
    ring.rotation.x=Math.PI*.5;
  }
  add(wand,new T.IcosahedronGeometry(.27,0),gem,.056,1.68);
  for(let i=0;i<4;i++){
    const a=i*tau/4;
    const claw=new T.CatmullRomCurve3([v(.06,1.42,0),v(.06+Math.cos(a)*.26,1.61,Math.sin(a)*.26),
      v(.06+Math.cos(a)*.18,1.92,Math.sin(a)*.18)]);
    add(wand,new T.TubeGeometry(claw,9,.052,6),brass);
  }

  const cup=new T.Group();
  add(cup,lathe([[0,-1.14],[.52,-1.14],[.56,-1.07],[.43,-.94],[.18,-.86],[.13,-.49],
    [.29,-.41],[.50,-.26],[.68,.11],[.82,.58],[.85,.68],[.78,.72],[.72,.58],[.61,.28],[.44,.03],[.23,-.09],[0,-.17]],44),brass);
  for(const [y,r] of [[-1.03,.51],[-.68,.15],[-.29,.44],[.15,.71],[.59,.82],[.69,.815]]){
    const rim=add(cup,new T.TorusGeometry(r,.036,7,36),enamel,0,y);
    rim.rotation.x=Math.PI*.5;
  }
  for(const side of [-1,1]){
    const handle=new T.CatmullRomCurve3([v(side*.60,.39,0),v(side*1.02,.50,0),v(side*1.14,.23,0),
      v(side*.94,-.16,0),v(side*.65,-.27,0)]);
    add(cup,new T.TubeGeometry(handle,16,.078,8),brass);
  }
  for(let i=0;i<18;i++){
    const a=i*tau/18;
    const stone=add(cup,new T.OctahedronGeometry(.088),i%3===0?gem:enamel,Math.cos(a)*.736,.30,Math.sin(a)*.736);
    stone.scale.y=1.53;
  }
  add(cup,new T.CylinderGeometry(.61,.51,.06,40),metal(0x308da9,0x1d7fbe),0,.295);

  const sword=new T.Group();
  const blade=new T.Shape();
  blade.moveTo(-.222,-.77);blade.lineTo(-.248,1.29);blade.lineTo(-.164,1.69);
  blade.lineTo(0,2.25);blade.lineTo(.164,1.69);blade.lineTo(.248,1.29);blade.lineTo(.222,-.77);blade.closePath();
  const extrusion=new T.ExtrudeGeometry(blade,{depth:.098,bevelEnabled:true,bevelSize:.071,bevelThickness:.053,bevelSegments:2});
  extrusion.translate(0,0,-.049);
  add(sword,extrusion,silver);
  const fuller=new T.CatmullRomCurve3([v(0,-.65,.115),v(0,1.41,.115),v(0,2.08,.044)]);
  add(sword,new T.TubeGeometry(fuller,13,.035,5),enamel);
  const quillon=new T.CatmullRomCurve3([v(-.86,-.59,.035),v(-.59,-.80,0),v(0,-.82,0),v(.59,-.80,0),v(.86,-.59,.035)]);
  add(sword,new T.TubeGeometry(quillon,22,.122,8),brass);
  add(sword,new T.CylinderGeometry(.119,.139,.77,11),iron,0,-1.21);
  for(let i=0;i<8;i++){
    const wrap=add(sword,new T.TorusGeometry(.132,.026,5,16),garnet,0,-.90-i*.087);
    wrap.rotation.x=Math.PI*.5;
  }
  add(sword,new T.IcosahedronGeometry(.216,0),brass,0,-1.68);

  const disc=new T.Group();
  const base=add(disc,new T.CylinderGeometry(1.23,1.23,.24,54),brass);
  base.rotation.x=Math.PI*.5;
  const recessed=add(disc,new T.CylinderGeometry(1.05,1.05,.26,54),enamel);
  recessed.rotation.x=Math.PI*.5;
  for(const side of [-1,1]){
    add(disc,radialPlate(5,.337,.89,.075),brass,0,0,side*.161);
    for(const r of [1.02,1.18])add(disc,new T.TorusGeometry(r,.042,6,50),brass,0,0,side*.14);
    for(let i=0;i<20;i++){
      const a=i*tau/20;
      add(disc,new T.OctahedronGeometry(.047),i%2?silver:gem,Math.cos(a)*1.10,Math.sin(a)*1.10,side*.16);
    }
  }
  const objects=[wand,cup,sword,disc];
  for(const object of objects)room.add(object);
  return {update(t,alpha){
    const appear=alpha*(1-ease(t,15.34,17.31));
    for(const [i,object] of objects.entries()){
      const hover=t-9.0;
      object.visible=appear>.002;
      object.position.copy(stations[i]);object.position.y+=Math.sin(hover*1.43+i)*.19;
      object.rotation.set(.20*Math.sin(hover*.76+i),.28*Math.sin(hover*.93+i)+i*.083,
        (i===0?-.28:i===2?-.42:.04)+.15*Math.sin(hover*.84+i));
      object.scale.setScalar(.90+.105*ease(t,9.10,10.96));
    }
    for(const material of materials)material.opacity=appear;
  }};
}

export function makeEngine(room,keep,compact){
  const rig=new T.Group();rig.position.copy(center);room.add(rig);
  const time={value:0},power={value:0},fade={value:0};
  const metallic=keep(new T.MeshStandardMaterial({color:0xd58f43,emissive:0xa8612c,emissiveIntensity:.52,
    metalness:.58,roughness:.31,transparent:true}));
  const silver=keep(new T.MeshStandardMaterial({color:0x83b8c0,emissive:0x41697d,emissiveIntensity:.57,
    metalness:.62,roughness:.28,transparent:true}));
  function jewel(hue,core=false){
    return keep(new T.ShaderMaterial({
      side:T.DoubleSide,transparent:true,depthWrite:core,uniforms:{time,power,fade,tint:{value:new T.Color(hue)},core:{value:core?1:0}},
      vertexShader:`varying vec3 n,eye,local;void main(){
        local=position;n=normalMatrix*normal;vec4 p=modelViewMatrix*vec4(position,1.);
        eye=-p.xyz;gl_Position=projectionMatrix*p;
      }`,
      fragmentShader:`uniform float time,power,fade,core;uniform vec3 tint;varying vec3 n,eye,local;
        void main(){
          vec3 N=normalize(n),V=normalize(eye);
          float rim=pow(1.-abs(dot(N,V)),2.);
          float mirror=pow(abs(dot(reflect(-V,N),normalize(vec3(-.49,.73,.34)))),4.);
          float veins=pow(.5+.5*sin(local.y*15.-time*4.+2.7*sin(local.x*13.+local.z*18.)),6.);
          float bands=.5+.5*sin(local.y*3.+sin(local.z*5.-time*2.)+local.x*3.);
          vec3 color=tint*(.43+.22*bands+rim*.22)+vec3(.48,.77,.76)*mirror*.68;
          color=mix(color,vec3(1.,.68,.32),core*(.51+bands*.32))+veins*vec3(.58,.73,.68)*(.19+.47*power);
          color+=power*core*.42;
          gl_FragColor=vec4(color,fade*(.60+.29*rim+core*.29));
        }`,
    }));
  }
  const core=new T.Mesh(keep(new T.IcosahedronGeometry(1.08,1)),jewel(0xffb443,true));rig.add(core);
  const burst=new T.Group();rig.add(burst);
  const energy=keep(new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
    uniforms:{time,fade,power},
    vertexShader:`varying vec2 arc;void main(){arc=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float time,fade,power;varying vec2 arc;void main(){
      float spine=pow(.5+.5*cos(arc.x*6.283),6.);
      float trail=pow(sin(arc.y*3.14159),1.25);
      float pulse=exp(-abs(arc.y-(20.65-time)*.78)*7.);
      vec3 color=mix(vec3(.18,.73,.81),vec3(1.,.75,.31),spine*.68+pulse*.22);
      gl_FragColor=vec4(color,fade*power*trail*(.07+.46*pulse+.11*spine));
    }`
  }));
  const ray=keep(new T.ConeGeometry(1,1,16,1,true));
  for(let i=0;i<8;i++){
    const angle=i*tau/8,beam=new T.Mesh(ray,energy);
    const heading=v(Math.cos(angle),.10+Math.sin(angle*2)*.34,Math.sin(angle)).normalize();
    beam.position.copy(heading).multiplyScalar(5.3);
    beam.quaternion.setFromUnitVectors(up,heading.clone().negate());
    beam.scale.set(.84,10.6,.84);beam.renderOrder=4;burst.add(beam);
  }
  const jaws=[],teeth=[],layers=[];
  const petalCount=compact?9:13,piece=keep(crystal(6,.58,2.85));
  const small=keep(crystal(5,.41,1.38));
  const tints=[jewel(0x60dfff),jewel(0x9572ec),jewel(0xffd77e),jewel(0x63e4c5)];
  const ribCurve=new T.CatmullRomCurve3([v(0,0,0),v(.27,.62,-.12),v(.63,1.32,-.20),v(.38,2.27,.03),v(.07,2.67,.10)]);
  const rib=keep(new T.TubeGeometry(ribCurve,25,.066,7,false));
  for(let i=0;i<petalCount;i++){
    const jaw=new T.Group();rig.add(jaw);jaws.push(jaw);
    jaw.add(new T.Mesh(piece,tints[i%4]),new T.Mesh(rib,i%2?metallic:silver));
    const tooth=new T.Mesh(small,tints[(i+2)%4]);teeth.push(tooth);rig.add(tooth);
  }
  for(const [radius,r] of [[1.49,.057],[1.96,.074],[2.48,.066],[3.07,.089]]){
    const band=new T.Group();layers.push(band);rig.add(band);
    for(const offset of [-.12,.12]){
      const rail=new T.Mesh(keep(new T.TorusGeometry(radius+offset,r,7,75)),offset<0?silver:metallic);band.add(rail);
    }
    const cuts=compact?15:24,node=new T.InstancedMesh(keep(new T.BoxGeometry(.22,.16,.20)),metallic,cuts);
    const pose=new T.Object3D();
    for(let i=0;i<cuts;i++){
      const a=i/cuts*tau;pose.position.set(Math.cos(a)*radius,Math.sin(a)*radius,0);
      pose.rotation.z=a;pose.updateMatrix();node.setMatrixAt(i,pose.matrix);
    }
    band.add(node);
  }
  const direction=new T.Vector3();
  return {update(t,alpha){
    time.value=t;
    power.value=ease(t,18.03,19.8);
    fade.value=ease(t,15.83,17.59)*(1-ease(t,20.71,22.03))*alpha;
    metallic.opacity=silver.opacity=fade.value;rig.visible=fade.value>.002;
    if(!rig.visible)return;
    rig.rotation.y=(t-16.9)*.33;rig.rotation.z=.17*Math.sin(t*.72);
    core.scale.setScalar((.28+.73*ease(t,16.07,18.50))*(1+.20*power.value+.08*Math.sin(t*5)));
    core.rotation.set(t*.42,t*.64,t*.37);
    burst.visible=t>19.12&&t<20.66;
    burst.scale.setScalar(.28+.88*ease(t,19.12,20.45));
    burst.rotation.y=(t-19.12)*.48;
    for(const [i,jaw] of jaws.entries()){
      const a=i/jaws.length*tau,wake=ease(t,16.18+i*.047,18.22+i*.032);
      const open=ease(t,18.28+i*.025,19.83+i*.021);
      const radius=1.04+4.1*(1-wake)+open*.33;
      const twist=a+(1-wake)*1.35;
      jaw.position.set(Math.cos(twist)*radius,-.66+(1-wake)*1.06+Math.sin(a*2)*.13,Math.sin(twist)*radius);
      direction.set(Math.cos(a)*(.24+open*.92),1.01-open*.59,Math.sin(a)*(.24+open*.92)).normalize();
      jaw.quaternion.setFromUnitVectors(up,direction);
      jaw.scale.setScalar(wake*(.64+open*.27));
      const tooth=teeth[i];tooth.position.set(Math.cos(a+.15)*(1.33+open*.85),-.91,Math.sin(a+.15)*(1.33+open*.85));
      direction.set(Math.cos(a)*.81,-.96,Math.sin(a)*.81).normalize();tooth.quaternion.setFromUnitVectors(up,direction);
      tooth.scale.setScalar(ease(t,17.16+i*.044,19.48)*(.64+.25*open));
    }
    for(const [i,band] of layers.entries()){
      band.rotation.set(t*(i%2?.66:-.47)+i*.77,t*.36+i*.80,.25*i);
      band.scale.setScalar(ease(t,16.43+i*.30,18.64+i*.18)*(.76+.32*power.value));
    }
  }};
}
