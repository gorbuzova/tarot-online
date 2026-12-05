import * as T from '../vendor/three/three.module.min.js';
import {ease,makeKit} from './fool-world.js';

const tau=Math.PI*2;
const random=i=>T.MathUtils.euclideanModulo(Math.sin(i*139.31+5.73)*43758.54,1);
export const finalPortal=new T.Vector3(-.84,7.2,-165);

function makeBeyond(parent,keep,compact){
  const bloom=new T.Group();
  parent.add(bloom);
  const mesh=makeKit(keep).mesh;
  const colors=[0xf08cac,0xffd18c,0x83dbc8,0xa0b9f4,0xc0a1ec];
  const materials=colors.map(color=>keep(new T.MeshBasicMaterial({
    color,transparent:true,depthWrite:false,side:T.DoubleSide,fog:false,
  })));
  const sunMaterial=keep(new T.ShaderMaterial({
    uniforms:{fade:{value:0}},transparent:true,depthWrite:false,
    vertexShader:`varying vec2 tile;void main(){tile=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`
      varying vec2 tile; uniform float fade;
      void main(){
        vec2 p=tile*2.-1.;float r=length(p);
        float horizon=sin(p.y*33.+sin(p.x*7.)*1.4)*.078;
        float circle=1.-smoothstep(.53,.56,r);
        float gold=exp(-r*r*5.)*(1.-smoothstep(.82,1.,r));
        gl_FragColor=vec4(mix(vec3(.86,.29,.47),vec3(1.,.84,.53),.53+p.y*.41+horizon),
          (circle*.88+gold*.38)*fade);
      }`,
  }));
  mesh(bloom,new T.PlaneGeometry(34,34),sunMaterial,1.7,12.95,-213.50).renderOrder=-2;
  const threads=[];
  for(let i=0;i<11;i++){
    const vertices=[], uv=[], indices=[];
    const segments=compact?33:59;
    for(let n=0;n<=segments;n++){
      const p=n/segments;
      const z=-169-p*41;
      const x=Math.sin(p*8+i*1.58)*(.65+6*p)+(i%2?1:-1)*(2.2+i*.52)*(1+p*.61);
      const y=7+Math.sin(p*10+i*.91)*(1.12+2.25*p)+(i-5)*.49;
      const width=(.07+.38*Math.sin(Math.PI*p))*(1+i*.09);
      for(const side of [-1,1]){
        vertices.push(x+width*side,y+width*side*Math.cos(p*9+i)*.76,z);
        uv.push(p,.5+side*.5);
      }
      if(n){
        const k=n*2;
        indices.push(k-2,k-1,k,k,k-1,k+1);
      }
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geometry.setIndex(indices);
    const thread=mesh(bloom,geometry,materials[i%materials.length]);
    thread.frustumCulled=false;threads.push(thread);
  }
  const crystals=new T.InstancedMesh(keep(new T.IcosahedronGeometry(1,1)),materials[2],compact?46:96);
  crystals.frustumCulled=false;
  const dummy=new T.Object3D(), tint=new T.Color();
  for(let i=0;i<crystals.count;i++){
    const theta=i*2.399,r=3.0+random(i+61)*15.8;
    const w=.08+random(i+27)**2*.56;
    dummy.position.set(finalPortal.x+Math.cos(theta)*r,finalPortal.y+Math.sin(theta)*r*.49,-169.8-random(i+32)*42);
    dummy.scale.set(w,w*(.45+random(i+82)*3),w);
    dummy.rotation.set(i,.48*i,-i*.71);dummy.updateMatrix();
    crystals.setMatrixAt(i,dummy.matrix);
    tint.setHex(colors[i%colors.length]);crystals.setColorAt(i,tint);
  }
  bloom.add(crystals);
  return t=>{
    const brightness=ease(t,28.10,29.03)*(1-ease(t,29.67,31.29));
    bloom.visible=brightness>0;
    if(!bloom.visible)return;
    sunMaterial.uniforms.fade.value=brightness;
    for(const [i,material] of materials.entries())material.opacity=brightness*(.61+i*.035);
    threads.forEach((thread,i)=>{
      thread.position.y=Math.sin(t*1.42+i)*.27;
      thread.position.x=.38*Math.cos(t*1.22+i*1.97);
    });
  };
}

function framePath(target,w,h,peak){
  if(peak===0){
    target.moveTo(-w,0);target.lineTo(w,0);target.lineTo(w,h);target.lineTo(-w,h);target.closePath();
    return target;
  }
  target.moveTo(-w,0);target.lineTo(w,0);target.lineTo(w,h-peak);
  target.bezierCurveTo(w,h-peak*.23,w*.51,h,0,h);
  target.bezierCurveTo(-w*.51,h,-w,h-peak*.23,-w,h-peak);
  target.closePath();
  return target;
}

function worldTexture(keep,index,compact){
  const c=document.createElement('canvas');
  c.width=compact?240:360;c.height=compact?360:540;
  const x=c.getContext('2d'), w=c.width,h=c.height;
  const colors=[
    ['#597cce','#f6c799','#768c7d','#4d9d65','#194960'],
    ['#110f42','#9252bc','#35235e','#674aa4','#221342'],
    ['#8868af','#ffd192','#b26988','#e39a8b','#573975'],
    ['#115a95','#fbbe9d','#4d92ae','#3c8da6','#105080'],
    ['#776bd0','#f4acb5','#997bba','#716fc1','#474579'],
    ['#6599d4','#ffeaba','#c6aed1','#dfb8d3','#858acd'],
  ][index];
  const sky=x.createLinearGradient(0,0,0,h*.84);
  sky.addColorStop(0,colors[0]);sky.addColorStop(.63,colors[1]);sky.addColorStop(1,colors[2]);
  x.fillStyle=sky;x.fillRect(0,0,w,h);
  const circle=(cx,cy,r,color)=>{
    x.fillStyle=color;x.beginPath();x.arc(cx,cy,r,0,tau);x.fill();
  };
  const sunX=w*(index%2?.38:.66),sunY=h*.29,sunRadius=w*(index===1?.26:.18);
  const halo=x.createRadialGradient(sunX,sunY,sunRadius*.24,sunX,sunY,sunRadius*1.72);
  halo.addColorStop(0,'#fff5b987');halo.addColorStop(1,'#fff5b900');
  x.fillStyle=halo;x.fillRect(0,0,w,h);
  circle(sunX,sunY,sunRadius,index===1?'#e899c2':'#fff1c8');
  if(index===1){
    for(let i=0;i<123;i++){
      const rx=random(i+31)*w,ry=random(i+63)*h;
      if(Math.hypot(rx-sunX,ry-sunY)<sunRadius)continue;
      circle(rx,ry,.5+random(i+93)*1.75,i%3?'#ffeece':'#a6d8ff');
    }
    x.rotate(-.27);
    x.strokeStyle='#f8c5c6';x.lineWidth=4;
    x.beginPath();x.ellipse(sunX*.68,sunY*1.22,w*.39,w*.09,.03,0,tau);x.stroke();
  }else if(index===3){
    x.fillStyle=colors[3];x.fillRect(0,h*.54,w,h*.46);
    for(let i=0;i<85;i++){
      const z=random(i+4),width=10+z*85*random(i+18);
      x.fillStyle=i%4?'#9bcee2c1':'#fff0cddd';
      x.fillRect(random(i+62)*w-width*.5,h*(.55+z*.44),width,1+z*3);
    }
  }else{
    for(let layer=0;layer<3;layer++){
      x.beginPath();x.moveTo(0,h);x.lineTo(0,h*(.53+layer*.10));
      for(let j=0;j<=32;j++){
        const u=j/32;
        const slope=index===4?(j%3===0?-.11:0):0;
        const y=.55+layer*.10+Math.sin(j*.52+layer*3)*.035+random(j+layer*51)*.034+slope;
        x.lineTo(u*w,y*h);
      }
      x.lineTo(w,h);x.closePath();x.fillStyle=colors[layer+2];x.fill();
    }
    if(index===2){
      for(let i=0;i<21;i++){
        const width=w*(.04+random(i+4)*.07),left=random(i+44)*w;
        const height=h*(.035+random(i+23)*.17),y=h*(.67+random(i+34)*.19);
        x.fillStyle=i%2?'#724e88':'#a55d79';x.fillRect(left,y-height,width,height);
        x.fillStyle='#ffcf99';x.beginPath();x.moveTo(left-3,y-height);x.lineTo(left+width*.50,y-height-width*.68);
        x.lineTo(left+width+3,y-height);x.fill();
        for(let l=y-height+7;l<y-5;l+=12)x.fillRect(left+width*.33,l,width*.16,4);
      }
    }
    if(index===0){
      for(let i=0;i<180;i++){
        const ry=.69+random(i+43)*.31,rx=random(i+65)*w,r=w*(ry-.58)*.026;
        circle(rx,ry*h,r, ['#ffe58f','#ec89a8','#a7dfb0','#f8bdcc'][i%4]);
      }
    }
    if(index===5){
      for(let i=0;i<32;i++){
        const rx=random(i+27)*w,ry=(.40+random(i+54)*.58)*h;
        x.beginPath();x.fillStyle=i%2?'#fff5e0d0':'#efe2ffbb';
        x.ellipse(rx,ry,w*(.07+random(i+2)*.14),h*.026,random(i+35)*.065,0,tau);x.fill();
      }
    }
  }
  const texture=keep(new T.CanvasTexture(c));
  texture.colorSpace=T.SRGBColorSpace;
  return texture;
}

export function makeDoors(scene,keep,compact){
  const {mesh,box,material}=makeKit(keep);
  const group=new T.Group();scene.add(group);
  const paints=[0x43b0aa,0x8061bd,0xffa581,0x337fba,0xce628f,0xe39c4f];
  const textures=paints.map((_,i)=>worldTexture(keep,i,compact));
  const frames=paints.map(color=>material(color,{emissive:color,emissiveIntensity:.24,metalness:.23,roughness:.43}));
  const ivory=material(0xffdba7,{metalness:.38,roughness:.33,emissive:0x493450});
  const bevel={depth:.14,bevelEnabled:true,bevelThickness:.044,bevelSize:.034,bevelSegments:1,curveSegments:12};
  const panels=[0,.61,.92].map(arch=>{
    const outline=framePath(new T.Shape(),1.14,3.05,arch);
    const cutout=framePath(new T.Path(),.94,2.87,Math.max(0,arch-.05)).getPoints(12);
    outline.holes.push(new T.Path(cutout.map(p=>new T.Vector2(p.x,p.y+.15))));
    const rim=keep(new T.ExtrudeGeometry(outline,bevel));
    const opening=keep(new T.ShapeGeometry(framePath(new T.Shape(),.955,2.875,Math.max(0,arch-.05)),17));
    const uv=opening.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)/1.91+.5,uv.getY(i)/2.875);
    const leaf=keep(new T.ExtrudeGeometry(framePath(new T.Shape(),.93,2.83,Math.max(0,arch-.065)),
      {...bevel,depth:.065,bevelSize:.014,bevelThickness:.021}));
    return {rim,opening,leaf};
  });
  const placements=[
    [-3.35,6.2,-136,1.08], [3.15,5.25,-139,1.12], [3.7,8.35,-145,1.46],[-3.4,8,-148,1.18],
    [6.9,5.2,-150,.95],[-4.82,5.35,-157,1.10],[4.36,9.3,-156,1.24],
    [-1.52,10.48,-152,.83],[6.68,9.2,-163,.75],[-6.82,9.6,-162,1.03],
    [-4.18,7.3,-172,1.02],[4.3,5.45,-171,.79],[1.83,10.3,-170,.99],
    [-7.2,3.7,-142,.72],[7.2,12.6,-150,.78],[-7.75,11.4,-156,.94],
    [5.1,2.6,-163,.68],[-2.8,2.9,-169,.77],[-7.88,7.8,-175,.64],[6.92,12.40,-174,.67],
    [-5.1,11.96,-168,.64],[8.6,6.6,-178,.85],[-7.18,4.84,-177,.57],[2.5,2.3,-178,.60],
  ];
  const doors=[];
  function add(x,y,z,scale,i,hero=false){
    const style=hero?0:i%paints.length, panel=panels[hero?2:i%panels.length];
    const root=new T.Group(); group.add(root);
    const rim=new T.Mesh(panel.rim,frames[style]);root.add(rim);
    const room=new T.Mesh(panel.opening,keep(new T.MeshBasicMaterial({
      map:textures[style],transparent:hero,depthWrite:!hero,toneMapped:false,
    })));
    room.position.set(0,.15,-.033);room.visible=false;root.add(room);
    const leafPivot=new T.Group();leafPivot.position.set(-.94,.165,.088);root.add(leafPivot);
    const leaf=new T.Mesh(panel.leaf,frames[(style+1)%frames.length]);leaf.position.x=.94;leafPivot.add(leaf);
    const detail=new T.Group();leaf.add(detail);
    for(const yy of [.66,1.72]){
      box(detail,ivory,0,yy,.12,1.44,.076,.032);
      for(const xx of [-.67,.67])box(detail,ivory,xx,yy+.31,.12,.050,.62,.042);
    }
    mesh(detail,new T.SphereGeometry(.082,8,7),ivory,.62,1.24,.15);
    if(i%3===0){
      for(const xx of [-1.18,1.18]){
        box(root,ivory,xx,.21,.076,.25,.26,.23);
        box(root,ivory,xx,1.48,.126,.069,2.53,.08);
      }
      mesh(root,new T.DodecahedronGeometry(.15,0),ivory,0,3.12,.08);
    }
    const reveal=hero?26.03:22.3+(i%7)*.27,openAt=hero?26.74:23.91+(i%9)*.26;
    doors.push({root,leafPivot,room,hero,x,y,z,scale,i,reveal,openAt});
  }
  for(let i=0;i<placements.length;i++){
    if(compact&&i>15&&i%2===0)continue;
    add(...placements[i],i);
  }
  add(finalPortal.x,finalPortal.y-2.85,finalPortal.z,2.18,24,true);

  const glimmer=new T.Group();scene.add(glimmer);
  const animateBeyond=makeBeyond(glimmer,keep,compact);
  const count=compact?95:220;
  const starMat=keep(new T.MeshBasicMaterial({color:0xffffff,transparent:true,depthWrite:false,fog:false}));
  const fragments=new T.InstancedMesh(keep(new T.OctahedronGeometry(.075,0)),starMat,count);
  fragments.frustumCulled=false;glimmer.add(fragments);
  const color=new T.Color(),body=new T.Object3D();
  for(let i=0;i<count;i++){
    color.setHSL([.055,.128,.42,.49,.59,.79,.91][i%7],.78,.57+random(i+52)*.20);
    fragments.setColorAt(i,color);
  }
  function sample(i,t,target){
    const age=t-27.18-random(i+81)*1.16;
    const p=Math.max(0,age);
    const angle=i*2.399+p*(.65+random(i+35)*.45);
    const radius=(.08+random(i+98)*.75)+(random(i+57)*3.1+.63)*p;
    const outward=i%3===0?1:-1;
    return target.set(finalPortal.x+Math.cos(angle)*radius,
      finalPortal.y+Math.sin(angle)*radius*.64+.32*p,
      finalPortal.z-1.6+p*outward*(7.1+random(i+5)*13.0));
  }
  const pathMat=keep(new T.MeshBasicMaterial({color:0xffe6ae,fog:false,transparent:true,depthWrite:false}));
  const loops=[];
  for(let i=0;i<9;i++){
    const radius=2.2+i*.68;
    const loop=mesh(glimmer,new T.TorusGeometry(radius,.048+i*.017,7,48,Math.PI*(.72+(i%3)*.18)),
      pathMat,finalPortal.x,finalPortal.y,finalPortal.z-1-i*2.27);
    loop.rotation.y=.27*Math.sin(i);loops.push(loop);
  }
  return {count,sample,update(t,narrow){
    group.visible=t>=22.3&&t<29.96;
    if(group.visible)for(const {root,leafPivot,room,hero,x,y,z,scale,i,reveal,openAt} of doors){
      const enter=ease(t,reveal,reveal+.53);
      root.visible=enter>0;
      if(!root.visible)continue;
      const wave=hero?0:Math.sin(t*.62+i)*.23;
      root.position.set(x*(narrow&&!hero?.68:1)+wave,y+(hero?0:.36*Math.cos(t*.62+i))-(1-enter)*2.1,z);
      root.scale.setScalar(scale*enter);
      root.rotation.set(hero?0:.14*Math.sin(i+t*.42),hero?0:.46*Math.sin(i*1.46+t*.52),
        hero?0:.29*Math.cos(i*.83+t*.48));
      const angle=ease(t,openAt,openAt+(hero?1.09:.78))*(hero?1:([1,4,5].includes(i%7)?0:1));
      leafPivot.rotation.y=-angle*(hero?1.74:1.55);
      room.visible=angle>.09;
      if(hero)room.material.opacity=1-ease(t,28.08,28.56);
    }
    glimmer.visible=t>27.11&&t<31.75;
    if(!glimmer.visible)return;
    animateBeyond(t);
    const fade=1-ease(t,29.24,31.72);
    starMat.opacity=fade;
    pathMat.opacity=ease(t,27.1,28.16)*(1-ease(t,29.41,31.12))*.79;
    loops.forEach((loop,i)=>{loop.rotation.z=t*(.70+i*.12)+i*.76;});
    for(let i=0;i<count;i++){
      sample(i,t,body.position);
      const age=t-27.18-random(i+81)*1.16;
      const size=(.32+random(i+24)*2.1)*ease(age,0,.26)*fade;
      body.scale.set(size,size*.7,size*(1.1+random(i+49)*2.1));body.rotation.set(t*1.4+i,t*.72,i+t*.42);
      body.updateMatrix();fragments.setMatrixAt(i,body.matrix);
    }
    fragments.instanceMatrix.needsUpdate=true;
  }};
}
