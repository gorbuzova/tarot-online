import * as T from '../vendor/three/three.module.min.js';
import {ease,landHeight,random,shore,starGeometry,tau} from './star-world.js';

const leafShades=[0x57f4bf,0x52cade,0x8e9bff,0xd18ef0,0xf5bd77,0x82e0a4];
const flowers=[0xf1a9d8,0xe3bc6d,0x70e2ff,0x9a8aff];
const up=new T.Vector3(0,1,0);

function meshData(){return {positions:[],color:[],indices:[]};}
function vertex(data,p,color){
  data.positions.push(p.x,p.y,p.z);data.color.push(color.r,color.g,color.b);
}
function packed(data){
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(data.positions,3));
  geo.setAttribute('tint',new T.Float32BufferAttribute(data.color,3));
  geo.setIndex(data.indices);geo.computeVertexNormals();
  return geo;
}

function branch(data,points,start,end,color,sides){
  const curve=new T.CatmullRomCurve3(points),steps=Math.max(5,points.length*2);
  const frames=curve.computeFrenetFrames(steps,false),point=new T.Vector3(),v=new T.Vector3();
  const base=data.positions.length/3,shade=color.clone();
  for(let j=0;j<=steps;j++){
    const u=j/steps,radius=T.MathUtils.lerp(start,end,u**.75);
    curve.getPointAt(u,point);
    for(let i=0;i<sides;i++){
      const a=i/sides*tau,grain=.84+.16*Math.sin(i*3.6+u*5);
      v.copy(point).addScaledVector(frames.normals[j],Math.cos(a)*radius*grain)
        .addScaledVector(frames.binormals[j],Math.sin(a)*radius*grain);
      vertex(data,v,shade.copy(color).multiplyScalar(.76+.32*grain));
      if(j){
        const index=base+j*sides+i,other=base+j*sides+(i+1)%sides;
        data.indices.push(index,other,index-sides,other,other-sides,index-sides);
      }
    }
  }
}

function blade(data,root,direction,length,width,bend,color){
  const front=direction.clone().normalize(),across=new T.Vector3().crossVectors(front,up);
  if(across.lengthSq()<.001)across.set(1,0,0);
  across.normalize();
  const normal=new T.Vector3().crossVectors(across,front).normalize();
  const base=data.positions.length/3,point=new T.Vector3(),tint=color.clone();
  for(let j=0;j<=5;j++){
    const u=j/5,spread=Math.sin(Math.PI*u)**.71;
    for(let i=-1;i<=1;i++){
      point.copy(root).addScaledVector(front,length*u).addScaledVector(across,i*width*spread)
        .addScaledVector(normal,bend*u*u+width*spread*(i===0?.34:.03));
      vertex(data,point,tint.copy(color).multiplyScalar(.69+u*.36+(i===0?.24:0)));
      if(j&&i>-1){const k=base+j*3+i+1;data.indices.push(k,k-1,k-3,k-1,k-4,k-3);}
    }
  }
}

function treeShape(variant,compact){
  const wood=meshData(),leaves=meshData();
  const bark=new T.Color(0x826b70),tint=new T.Color();
  const stem=new T.CatmullRomCurve3([
    new T.Vector3(0,-.3,0),new T.Vector3(-.25,2.1,-.28),new T.Vector3(.40,4.0,.03),
    new T.Vector3(.08,6.1,.48),new T.Vector3(.66,8.35,.61),
  ]);
  branch(wood,stem.getPoints(8),.64,.073,bark,11);
  for(let i=0;i<6;i++){
    const a=i*tau/6+variant,s=new T.Vector3(Math.cos(a),0,Math.sin(a));
    branch(wood,[new T.Vector3(0,.66,0),s.clone().multiplyScalar(.79).setY(.19),
      s.clone().multiplyScalar(2.4).setY(-.04)],.29,.025,bark,6);
  }
  const arms=compact?8:11;
  for(let i=0;i<arms;i++){
    const k=variant*113+i,angle=i*2.399+variant*.2;
    const u=.33+i/arms*.64,start=stem.getPoint(u),span=(3.45-u*1.14)*(.71+.52*random(k+70));
    const axis=new T.Vector3(Math.cos(angle),0,Math.sin(angle));
    const bend=start.clone().addScaledVector(axis,span*.53);bend.y+=.21+random(k+33)*.57;
    const tip=start.clone().addScaledVector(axis,span);tip.y+=.49+random(k+67)*1.44;
    branch(wood,[start,bend,tip],.215*(1-u)+.043,.021,bark,7);
    for(let j=0;j<4;j++){
      const v=.38+j*.193, off=(j%2?1:-1)*(.51+random(k+j*12)*.62), heading=angle+off;
      const root=bend.clone().lerp(tip,v);
      const twig=root.clone().add(new T.Vector3(Math.cos(heading)*(1.12-v*.35),.66+random(k+j)*.58,Math.sin(heading)*(1.23-v*.40)));
      branch(wood,[root,root.clone().lerp(twig,.52).add(new T.Vector3(0,-.13,0)),twig],.072,.013,bark,5);
      for(let m=0;m<(compact?8:11);m++){
        const f=.24+m*.042,n=k*71+j*53+m;
        const leaf= root.clone().lerp(twig,Math.min(f,1));
        const direction=new T.Vector3(Math.cos(heading+m*2.399),.1+random(n+1)*.52,Math.sin(heading+m*2.399));
        const length=.28+.38*random(n+4);
        leaf.addScaledVector(direction,.12+.17*random(n+8));
        blade(leaves,leaf,direction,length,.19*length,.14,tint.setHex(leafShades[(i+j+variant)%6]));
      }
    }
  }
  return {wood:packed(wood),leaves:packed(leaves)};
}

function flowerShape(){
  const data=meshData(),stem=new T.Color(0x69daaf),root=new T.Vector3();
  const neck=new T.Vector3(.13,.74,.03);
  branch(data,[root,new T.Vector3(-.07,.35,-.065),neck],.028,.018,stem,5);
  blade(data,new T.Vector3(0,.21,0),new T.Vector3(1,.38,-.2),.53,.105,.05,stem);
  blade(data,new T.Vector3(.02,.33,0),new T.Vector3(-.7,.33,.8),.48,.10,.08,stem);
  for(let i=0;i<7;i++){
    const a=i/7*tau;
    blade(data,neck,new T.Vector3(Math.cos(a),.31,Math.sin(a)),.52,.118,.24,new T.Color(0xffcfeb));
  }
  branch(data,[neck,neck.clone().add(new T.Vector3(0,.18,0))],.098,.023,new T.Color(0xffcc79),8);
  return packed(data);
}

export function makeForest(group,keep,compact,opacity){
  const time={value:0};
  const vertexShader=`
    attribute vec3 tint; varying vec3 color,world,n,local;varying float wake;uniform float time;
    uniform float leaves,flower;
    void main(){
      vec4 origin=instanceMatrix*vec4(0.,0.,0.,1.);local=position;
      float start=17.55+max(0.,abs(origin.x)-10.)*.108+max(0.,-origin.z-16.)*.030;
      wake=smoothstep(start+max(0.,position.y)*.125,start+max(0.,position.y)*.125+.82,time);
      vec3 p=position;
      float sway=sin(time*1.9+origin.x*.51+origin.z*.42+position.y*.25);
      p.x+=sway*(leaves*.075+position.y*.014)*smoothstep(.0,4.,position.y);
      if(flower>.5){
        float open=smoothstep(.04,1.,wake);
        p.xz*=mix(.45,1.,open);
        p.y*=mix(.38,1.,open);
        p.x+=sway*p.y*.09;
      }
      world=(modelMatrix*instanceMatrix*vec4(p,1.)).xyz;
      color=tint*instanceColor;n=normalize(mat3(instanceMatrix)*normal);
      gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
    }`;
  function material(leaves,flower){
    return keep(new T.ShaderMaterial({
      uniforms:{time,opacity,leaves:{value:leaves},flower:{value:flower}},
      side:T.DoubleSide,transparent:true,vertexShader,fragmentShader:`
        uniform float time,opacity,leaves,flower;
        varying vec3 color,world,n,local;varying float wake;
        void main(){
          float fog=1.-exp(-distance(world,cameraPosition)*.029);
          float detail=abs(dot(normalize(n),normalize(vec3(-.41,.84,.3))));
          float fiber=pow(.5+.5*cos(local.x*35.+local.z*15.+local.y*2.1),5.);
          float rim=pow(1.-abs(dot(normalize(n),normalize(cameraPosition-world))),2.);
          float sparkle=pow(.5+.5*sin(world.x*3.+world.z*3.5+time*2.9),8.);
          vec3 shaded=color*(.10+.25*detail);
          vec3 lit=mix(vec3(.39,.75,.66),color,leaves*.72+flower*.22);
          vec3 illumination=wake*lit*(leaves*(.51+.43*rim+.30*sparkle)
            +(1.-leaves)*(.21*fiber+.055)+flower*.33);
          vec3 c=mix(shaded+illumination,vec3(.049,.10,.16),fog*.76);
          gl_FragColor=vec4(c,opacity);
        }
      `,
    }));
  }
  const pulseGeo=keep(new T.BufferGeometry()),pulseData=[],pulseColors=[];
  const streamCount=compact?520:960;
  const pulsePositions=new T.Float32BufferAttribute(new Float32Array(streamCount*3),3);
  pulseGeo.setAttribute('position',pulsePositions);
  const color=new T.Color();
  for(let i=0;i<streamCount;i++){
    const lane=i%5;
    pulseData.push({seed:random(i+23),lane,phase:i*2.399,delay:random(i+122)*1.31});
    color.setHex(leafShades[lane]);pulseColors.push(color.r,color.g,color.b);
  }
  pulseGeo.setAttribute('color',new T.Float32BufferAttribute(pulseColors,3));
  const streams=new T.Points(pulseGeo,keep(new T.ShaderMaterial({
    uniforms:{opacity},transparent:true,depthWrite:false,vertexColors:true,blending:T.AdditiveBlending,
    vertexShader:`varying vec3 tint;void main(){tint=color;
      vec4 p=modelViewMatrix*vec4(position,1.);gl_PointSize=clamp(69./-p.z,1.8,11.);
      gl_Position=projectionMatrix*p;}`,
    fragmentShader:`varying vec3 tint;uniform float opacity;void main(){
      float r=length(gl_PointCoord-.5)*2.;
      gl_FragColor=vec4(tint*1.26,opacity*pow(max(0.,1.-r),1.4));}`,
  })));
  streams.frustumCulled=false;group.add(streams);
  const pose=new T.Object3D();
  const locations=[];
  for(let side of [-1,1]){
    for(let j=0;j<(compact?15:21);j++){
      const z=13-j*3.08+(random(j+side*52)-.5)*2.1;
      for(let layer=0;layer<(compact?2:3);layer++){
        const i=j*7+layer*26+side*111;
        const x=side*(shore(z)+1.5+layer*4.44+random(i+33)*2.5);
        if(side===1&&z<-.5&&z>-11&&x>13.3&&x<17.3)continue;
        locations.push({x,z,scale:.54+random(i+77)*.51});
      }
    }
  }
  locations.push({x:12.48,z:-7.9,scale:1.04},{x:17.65,z:-5.65,scale:.99},
    {x:18.7,z:-12.85,scale:1.07},{x:11.55,z:-15.25,scale:.88});
  locations.sort((a,b)=>Math.abs(a.z+9)-Math.abs(b.z+9));
  const woody=material(0,0),leafy=material(1,0);
  const trees=[];
  for(let variant=0;variant<3;variant++){
    const shape=treeShape(variant,compact);
    const batch=locations.filter((_,i)=>i%3===variant);
    const wood=new T.InstancedMesh(keep(shape.wood),woody,batch.length);
    const leaf=new T.InstancedMesh(keep(shape.leaves),leafy,batch.length);
    for(const [i,{x,z,scale}] of batch.entries()){
      pose.position.set(x,landHeight(x,z)-.13,z);
      pose.rotation.set(0,random(i+variant+93)*tau,0);
      pose.scale.set(scale,scale*(.88+.23*random(i+42)),scale);
      pose.updateMatrix();
      wood.setMatrixAt(i,pose.matrix);leaf.setMatrixAt(i,pose.matrix);
      wood.setColorAt(i,color.setHex(0xc0adbc));leaf.setColorAt(i,color.setHex(0xffffff));
    }
    trees.push(wood,leaf);
    group.add(wood,leaf);
  }

  const blossomCount=compact?184:390;
  const buds=new T.InstancedMesh(keep(flowerShape()),material(.73,1),blossomCount);
  for(let i=0;i<blossomCount;i++){
    const z=11-random(i+45)*57,x=(i%5===0?-1:1)*(shore(z)+.88+random(i+26)**1.39*15.3);
    const length=.34+random(i+5)**1.43*1.12;
    pose.position.set(x,landHeight(x,z)-.023,z);
    pose.rotation.set(.16*Math.sin(i),random(i+68)*tau,0);
    pose.scale.setScalar(length);pose.updateMatrix();buds.setMatrixAt(i,pose.matrix);
    buds.setColorAt(i,color.setHex(flowers[i%flowers.length]));
  }
  group.add(buds);
  function update(t){
    time.value=t;
    streams.visible=t>16.42&&t<20.96;
    if(!streams.visible)return;
    for(let i=0;i<pulseData.length;i++){
      const {seed,lane,phase,delay}=pulseData[i];
      const travel=ease(t,16.28+delay,18.69+delay+lane*.17);
      const bow=Math.sin(travel*Math.PI);
      const x=travel*(12.2+lane*2.75)+Math.cos(phase+t*2.1)*(.09+.52*bow);
      const z=-12.1+travel*(5.8-lane*1.88)+Math.sin(phase+t*2.3)*(.10+.75*bow);
      const y=.26+bow*(1.13+lane*.48)+seed*.45+Math.max(0,landHeight(x,z));
      const active=travel>.01&&travel<.997;
      pulsePositions.setXYZ(i,x,active?y:-50,z);
    }
    pulsePositions.needsUpdate=true;
  }
  return {update,reduce(){
    for(const item of trees)item.count=Math.max(1,Math.floor(item.count*.80));
    buds.count=Math.floor(blossomCount*.65);
  }};
}

export function makeCanopyFlight(group,keep,compact){
  const count=compact?132:225,leafData=meshData(),white=new T.Color(0xffffff);
  blade(leafData,new T.Vector3(),new T.Vector3(1,.12,.02),1,.31,.36,white);
  const leafShape=keep(packed(leafData)),stars=keep(starGeometry());
  const material=()=>keep(new T.MeshBasicMaterial({side:T.DoubleSide,transparent:true,
    depthWrite:false,blending:T.AdditiveBlending,opacity:.85}));
  const leaves=new T.InstancedMesh(leafShape,material(),count);
  const lights=new T.InstancedMesh(stars,material(),count);
  for(const item of [leaves,lights]){
    item.instanceMatrix.setUsage(T.DynamicDrawUsage);item.frustumCulled=false;group.add(item);
  }
  const pose=new T.Object3D(),color=new T.Color();
  const data=Array.from({length:count},(_,i)=>{
    const shape=i%3===0?leaves:lights;
    shape.setColorAt(i,color.setHex(leafShades[(i+2)%leafShades.length]));
    return {shape,start:18.0+1.33*random(i+334),send:21.35+1.20*random(i+512),
      phase:i*2.399,radius:.85+random(i+193)*7.4,
      x:8.1+random(i+54)*13.2,z:-1.6-random(i+32)*21.1,y:.3+random(i+105)*6.7,
      scale:.05+.41*random(i+41)**2};
  });
  function sample(i,t,target){
    const d=data[i],age=Math.max(0,t-d.start),rise=ease(age,0,2.2);
    const orbit=d.phase+age*(.65+random(i+53)*.86);
    return target.set(d.x+Math.sin(orbit)*d.radius*rise,
      d.y+age*(.62+random(i+19)*1.52)+Math.cos(orbit)*.8,
      d.z+Math.cos(orbit)*d.radius*rise+.9*age);
  }
  return {count,sample,release:i=>data[i].send,update(t,low){
    leaves.visible=lights.visible=t>17.9&&t<23.25;
    if(!leaves.visible)return;
    for(let i=0;i<count;i++){
      const d=data[i];
      sample(i,t,pose.position);pose.rotation.set(t*1.32+i,t*.91+i*1.3,Math.sin(t*2+i)*1.7);
      const scale=(low&&i%3===2?0:d.scale)*ease(t,d.start,d.start+.55)*(1-ease(t,d.send-.20,d.send+.36));
      const other=d.shape===leaves?lights:leaves;
      pose.scale.setScalar(0);pose.updateMatrix();other.setMatrixAt(i,pose.matrix);
      pose.scale.setScalar(scale);pose.updateMatrix();d.shape.setMatrixAt(i,pose.matrix);
    }
    leaves.instanceMatrix.needsUpdate=lights.instanceMatrix.needsUpdate=true;
  }};
}
