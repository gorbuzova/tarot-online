import * as T from '../vendor/three/three.module.min.js';

const tau=Math.PI*2;
const random=i=>T.MathUtils.euclideanModulo(Math.sin(i*127.1+7.13)*43758.54,1);
export const ease=(t,a,b)=>T.MathUtils.smoothstep(t,a,b);
export function makeKit(keep){
  const material=(color,options={})=>keep(new T.MeshStandardMaterial({color,roughness:.72,...options}));
  const mesh=(group,geometry,finish,x=0,y=0,z=0)=>{
    const object=new T.Mesh(keep(geometry),finish);
    object.position.set(x,y,z);group.add(object);
    return object;
  };
  const box=(group,finish,x,y,z,w,h,d)=>mesh(group,new T.BoxGeometry(w,h,d),finish,x,y,z);
  return {material,mesh,box};
}

function islandGeometry(seed,detail){
  const slices=detail?86:39, positions=[],colors=[],indices=[];
  const profile=[[0,0],[.28,.10],[.56,.06],[.78,-.03],[1,-.36],[1.035,-.72],[.93,-1.23],
    [.82,-1.82],[.66,-2.46],[.54,-3.36],[.35,-4.18],[.16,-4.57],[0,-4.86]];
  const green=new T.Color(), palette=[0x88bf53,0x5da855,0x337350,0xc0c365];
  const rock=[0xa27b70,0x916b78,0x554966,0xb4848e,0x655572,0x6a587c];
  for(let row=0;row<profile.length;row++){
    const [scale,height]=profile[row];
    for(let i=0;i<slices;i++){
      const a=i/slices*tau;
      const rough=1+Math.sin(a*5+seed)*.10+Math.cos(a*9+seed)*.043+random(i+seed)*.095;
      const tooth=row<5?.07:.32;
      const radius=scale*rough*(1+tooth*(random(i+row*731+seed)-.55));
      const terrain=(Math.cos(a*3+seed)*.12+Math.sin(a*8+row)*.11+random(i*13+row*29)*.14)*scale;
      positions.push(Math.cos(a)*radius,height+terrain,Math.sin(a)*radius);
      const list=row<=4?palette:rock;
      green.setHex(list[Math.floor(random(i*7+row*23+seed)*list.length)]);
      green.multiplyScalar(.84+.21*random(i*4+row));
      colors.push(green.r,green.g,green.b);
      if(row){
        const n=row*slices+i, next=row*slices+(i+1)%slices;
        indices.push(n-slices,next-slices,n,n,next-slices,next);
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();
  return g;
}

export function makeSkylands(scene,keep,compact){
  const {mesh,box,material}=makeKit(keep);
  const world=new T.Group();scene.add(world);
  const opening={value:0}, air={value:0}, doorway={value:0}, dusk={value:0};
  const sky=new T.Mesh(keep(new T.SphereGeometry(195,28,16)),keep(new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms:{opening,air,doorway,dusk},
    vertexShader:`varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`
      varying vec3 ray; uniform float opening,air,doorway,dusk;
      float hash(vec2 p){return fract(sin(dot(p,vec2(172.9,71.67)))*43758.54);}
      float cloud(vec2 p){
        vec2 f=fract(p),i=floor(p);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      void main(){
        vec3 dir=normalize(ray);float horizon=exp(-abs(dir.y+.11)*4.5);
        vec3 dawn=mix(vec3(.063,.23,.49),vec3(.74,.37,.31),horizon);
        vec3 dream=mix(vec3(.055,.093,.37),vec3(.49,.25,.47),horizon);
        vec3 ocean=mix(vec3(.074,.21,.38),vec3(.36,.43,.48),horizon);
        vec3 sun=normalize(vec3(-.57,.14,-1.));
        float beam=max(0.,dot(dir,sun));
        float glow=pow(beam,26.), disk=smoothstep(.991,.994,beam);
        vec2 uv=vec2(atan(dir.x,-dir.z),dir.y)*vec2(8.,13.);
        float mist=pow(max(0.,cloud(uv)+cloud(uv*2.7)*.34-.50),2.);
        vec3 c=mix(mix(dawn,dream,air),ocean,doorway)+mist*vec3(.34,.21,.21)
          +glow*vec3(.42,.28,.09)+disk*vec3(.70,.58,.34);
        gl_FragColor=vec4(c*opening*(1.-dusk),1.);
      }`,
  })));
  sky.frustumCulled=false;
  sky.renderOrder=-12;
  world.add(sky);
  const islandMat=material(0xffffff,{vertexColors:true,side:T.DoubleSide});
  const ground=new T.Group();world.add(ground);
  const main=mesh(ground,islandGeometry(17,true),islandMat,0,-1.16,.22);
  main.scale.set(6.7,1.20,6.6);
  for(const [x,y,z,rx,ry,rz] of [
    [-10,-2.6,-14,4.0,1.24,3.8],[13,3,-23,5.1,1.55,3.8],[2,-16,-31,5.8,1.85,4.8],
    [-16,4,-43,6.2,1.5,4.6],[18,-9,-56,6,1.4,6],[-9,-12,-81,7,2,7],
    [24,5,-102,8.5,2.1,6],[-13,3,-116,6,2.3,4],[-14,-8,-135,12,2,7],
  ]){
    mesh(world,islandGeometry(Math.abs(z),false),islandMat,x,y,z).scale.set(rx,ry,rz);
  }

  const dummy=new T.Object3D(), tint=new T.Color();
  function instances(part,geo,finish,count,place){
    const inst=new T.InstancedMesh(keep(geo),finish,count);
    for(let i=0;i<count;i++){
      dummy.position.set(0,0,0);dummy.rotation.set(0,0,0);dummy.scale.setScalar(1);
      tint.setHex(0xffffff);
      place(i,dummy,tint);
      dummy.updateMatrix();
      inst.setMatrixAt(i,dummy.matrix);
      inst.setColorAt(i,tint);
    }
    part.add(inst);
    return inst;
  }
  const blossoms=[[0xffcf6c,0xec6a9a],[0xffa4a6,0xffdb8b],[0xe9bccf,0xf6e6ae],[0x9fe5ef,0xfcf1a4]];
  const patches=Array.from({length:compact?52:95},(_,i)=>{
    const a=i*2.4,r=Math.sqrt(random(i+7))*.95;
    return [Math.cos(a)*r*6.7,-1.08+Math.sin(i)*.15,Math.sin(a)*r*6.6+.22];
  });
  instances(ground,new T.ConeGeometry(.10,.51,5),material(0xffffff),patches.length*3,(i,o,c)=>{
    const [x,y,z]=patches[Math.floor(i/3)];
    o.position.set(x+(i%3-1)*.12,y+.23,z+random(i)*.17);
    o.rotation.z=(random(i+43)-.5)*.8;
    o.scale.set(.62, .5+random(i+2),.62);
    c.setHex(i%2?0xa9d264:0x5eaa4c);
  });
  instances(ground,new T.SphereGeometry(.11,7,5),material(0xffffff),patches.length*5,(i,o,c)=>{
    const flower=Math.floor(i/5),petal=i%5,angle=petal*tau/4,[x,y,z]=patches[flower];
    o.position.set(x+(petal===4?0:Math.cos(angle)*.10),y+.38+(petal===4?.055:0),z+(petal===4?0:Math.sin(angle)*.10));
    o.scale.set(1,.43,1);
    c.setHex(blossoms[flower%4][petal===4?0:1]);
  });
  const gravel=instances(ground,new T.DodecahedronGeometry(1,0),material(0xffffff),compact?17:36,(i,o,c)=>{
    o.position.set((random(i)-.5)*4.2,-1.45,-6.20+random(i+21)*.6);
    const s=.032+random(i+14)*.11;o.scale.set(s*1.35,s,s*.8);c.setHex(i%2?0xc68a79:0x9a85a0);
  });
  gravel.frustumCulled=false;

  // Volumetric cloud banks repeat along the trip instead of following the camera as flat cards.
  const clouds=new T.Group();world.add(clouds);
  const cloudMat=material(0xffffff,{emissive:0x30284b,emissiveIntensity:.39});
  instances(clouds,new T.IcosahedronGeometry(1,compact?1:2),cloudMat,compact?125:230,(i,o,c)=>{
    const cluster=Math.floor(i/7),radius=1.1+random(i+53)*2.1;
    const along=8-cluster*4.77;
    const cx=(cluster%2?-1:1)*(9+random(cluster+44)*25);
    o.position.set(cx+(i%7-3)*radius*1.03,-6.4+random(cluster+12)*11+(random(i+13)-.5)*2.2,along+(random(i+34)-.5)*3.1);
    o.scale.set(radius*1.65,radius*(.63+random(i+525)*.28),radius);
    c.setHex([0xffdbbe,0xe4c6de,0xffe6d9,0xc0d9fa][i%4]);
  });

  const buildings=new T.Group();world.add(buildings);
  const walls=[material(0xe4af91),material(0x9bb7dc),material(0xe0bacc),material(0x82bdc4)];
  const roofs=[material(0x884a80),material(0x376b8c),material(0xc15b7d),material(0x544d9b)];
  const plaster=material(0xffdf9e),glass=material(0x376181,{emissive:0x22334b,roughness:.47});
  const windowRecords=[];
  const windowGeometry=keep(new T.BoxGeometry(1,1,1));
  const cities=[
    [-5,-4,-15,2.91,1.15], [6,-8,-24,Math.PI,1.35],[-6,-10,-31,.15,1.06],
    [8,-7,-43,2.66,1.20],[-7,-1,-64,Math.PI*.89,1.12], [20,-3,-88,.12,1.60],
    [-9,-3,-104,3.10,1.23],[13,7,-115,.35,1.28],[-9,9,-126,2.9,1.21],
  ];
  const townGroups=cities.map(([x,y,z,roll,scale],i)=>{
    const city=new T.Group();city.position.set(x,y,z);city.rotation.z=roll;city.scale.setScalar(scale);buildings.add(city);
    const base=mesh(city,islandGeometry(i*16+8,false),islandMat,0,0,.4);
    base.scale.set(3.12,.62,2.75);
    for(let j=0;j<(compact?4:6);j++){
      const cx=(j%3-1)*1.58,cz=(Math.floor(j/3)-.45)*2.05;
      const w=.76+random(i*12+j)*.31, h=1.48+random(i*49+j+12)*2.15;
      box(city,walls[(i+j)%4],cx,h*.5,cz,w,h,w);
      box(city,plaster,cx,h*.63,cz,w*1.07,.11,w*1.08);
      const roof=mesh(city,new T.ConeGeometry(w*.83,1.0,4),roofs[(i+j)%4],cx,h+.49,cz);
      roof.rotation.y=Math.PI*.25;
      box(city,plaster,cx+.31,h+.67,cz-.2,.14,.56,.14);
      for(let row=.54;row<h-.18;row+=.63){
        for(const offset of [-.22,.22]){
          windowRecords.push({city,x:cx+offset*w,y:row,z:cz+w*.505,side:0});
          windowRecords.push({city,x:cx+w*.505,y:row,z:cz+offset*w,side:1});
        }
      }
    }
    if(i===1||i===4||i===6){
      for(const xArch of [-1.4,1.4])box(city,plaster,xArch,1.03,1.67,.43,2.06,.51);
      const arch=mesh(city,new T.TorusGeometry(1.43,.275,9,28,Math.PI),plaster,0,2.0,1.67);
      arch.scale.y=.74;
    }
    return {city,roll,y};
  });
  const windows=new T.InstancedMesh(windowGeometry,glass,windowRecords.length);
  windows.frustumCulled=false;
  world.add(windows);
  const matrix=new T.Matrix4();

  const planets=[];
  const planetMat=material(0xffffff,{vertexColors:true,emissive:0x382636,emissiveIntensity:.42});
  const ringMat=material(0xe59a81,{side:T.DoubleSide,roughness:.48,emissive:0x4c285d});
  for(const [x,y,z,r,colors] of [
    [7,-10,-18,3.4,[0xff9a75,0xdf79a6,0xffd185]],[8,-13,-39,3.7,[0x9489d9,0x5fa6c3,0xe8a9da]],
    [-7,4,-66,5.3,[0xffcb8d,0xf89f95,0xffe8b6]],[10,2,-75,4.4,[0x7ad5bc,0xc9d77c,0x59adaf]],
    [3,-4,-103,5.6,[0xef9ab5,0xf9cb99,0xae9bd6]],[-8,2,-126,4.8,[0x93d9cb,0x96a6de,0xe2bcdb]],
  ]){
    const geo=new T.SphereGeometry(r,compact?28:48,26), a=geo.attributes.position;
    const vertex=[];
    for(let i=0;i<a.count;i++){
      const s=.5+.5*Math.sin(a.getY(i)*3.3/r+Math.cos(a.getX(i))*1.8+Math.sin(a.getZ(i)*2)*.7);
      tint.setHex(colors[Math.floor(s*2.999)]);
      tint.multiplyScalar(.82+random(i)*.23);vertex.push(tint.r,tint.g,tint.b);
    }
    geo.setAttribute('color',new T.Float32BufferAttribute(vertex,3));
    const planet=mesh(world,geo,planetMat,x,y,z);
    if(x>0){
      const ring=mesh(world,new T.RingGeometry(r*1.27,r*1.62,48,3),ringMat,x,y,z);
      ring.rotation.set(1.15,.375,.63);
    }
    planets.push(planet);
  }

  const balloons=new T.Group();world.add(balloons);
  const wicker=material(0xb7614e),rope=material(0x89566c);
  const balloonColors=[0xf67b92,0xffc15e,0x64d9d1,0x9d91e9,0xf9e7ad];
  const envelope=new T.LatheGeometry([
    [0,-1.22],[.35,-1.17],[.57,-.94],[.88,-.62],[1.13,-.11],
    [1.18,.25],[1.06,.66],[.82,1.02],[.49,1.23],[0,1.31],
  ].map(p=>new T.Vector2(...p)),compact?30:48);
  const pos=envelope.attributes.position, bands=[];
  for(let i=0;i<pos.count;i++){
    const angle=Math.atan2(pos.getX(i),pos.getZ(i))+Math.PI;
    tint.setHex(balloonColors[Math.floor(angle/tau*12+.01)%balloonColors.length]);
    tint.multiplyScalar(.90+Math.sin(angle*12)*.10);bands.push(tint.r,tint.g,tint.b);
  }
  envelope.setAttribute('color',new T.Float32BufferAttribute(bands,3));
  const envelopeMat=material(0xffffff,{vertexColors:true,emissive:0x442941,emissiveIntensity:.29});
  const flyers=[
    [-1,1,-17,1.2],[-7,-9,-22,1.8],[4,-9,-30,1.55],
    [-3,-5,-38,1.43],[8,-2,-51,2.05],[-4,-3,-58,1.3],
    [14,-4,-71,1.75],[-4,3,-94,2.8],[13,7,-109,2.0],[-7,6,-131,1.37],
  ].map(([x,y,z,s],i)=>{
    const balloon=new T.Group();balloons.add(balloon);
    balloon.scale.setScalar(s);
    balloon.add(new T.Mesh(envelope,envelopeMat));
    box(balloon,wicker,0,-1.80,0,.55,.42,.53);
    for(const sx of [-.22,.22])for(const sz of [-.22,.22]){
      box(balloon,rope,sx,-1.43,sz,.037,.48,.037);
    }
    return {balloon,x,y,z,i};
  });
  keep(envelope);

  return {update(t,camera,alpha){
    world.visible=alpha>0&&t<30.6;
    if(!world.visible)return;
    sky.position.copy(camera.position);
    opening.value=alpha; air.value=ease(t,11,15.7)*(1-.57*ease(t,20.5,24.5));
    doorway.value=ease(t,23.1,27.8); dusk.value=ease(t,28.76,30.55);
    ground.visible=t<15.2;
    if(ground.visible){
      const fall=ease(t,10.43,12.77);
      for(let i=0;i<gravel.count;i++){
        const age=fall*(.20+random(i+31));
        const s=(.032+random(i+14)*.11)*(1-fall*.55);
        dummy.position.set((random(i)-.5)*4.2,-1.45-age*age*6,-6.20+random(i+21)*.6-age*2.3);
        dummy.rotation.set(age*9,i+age*7,age*4);dummy.scale.set(s*1.35,s,s*.8);
        dummy.updateMatrix();gravel.setMatrixAt(i,dummy.matrix);
      }
      gravel.instanceMatrix.needsUpdate=true;
    }
    const inverted=ease(t,11.72,15.54);
    for(const [i,{city,roll,y}] of townGroups.entries()){
      city.position.y=y+inverted*Math.sin(t*.51+i)*.76;
      city.rotation.z=roll+inverted*Math.sin((t-11)*.72+i)*.34;
    }
    buildings.updateMatrixWorld(true);
    for(const [i,{city,x,y,z,side}] of windowRecords.entries()){
      dummy.position.set(x,y,z);dummy.rotation.set(0,side*Math.PI/2,0);
      dummy.scale.set(.14,.28,.04);dummy.updateMatrix();
      windows.setMatrixAt(i,matrix.multiplyMatrices(city.matrixWorld,dummy.matrix));
    }
    windows.instanceMatrix.needsUpdate=true;
    for(const [i,planet] of planets.entries())planet.rotation.y=t*(.07+i*.016);
    for(const {balloon,x,y,z,i} of flyers){
      balloon.position.set(x+Math.sin(t*.73+i)*.74,y+Math.cos(t*.56+i)*.54,z+Math.sin(t*.31+i)*1.08);
      balloon.rotation.z=Math.sin(t*.70+i)*.17;
    }
    clouds.position.x=Math.sin(t*.25)*1.38;
    clouds.position.y=-.31*Math.sin(t*.3);
  }};
}
