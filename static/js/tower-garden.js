import * as T from '../vendor/three/three.module.min.js';
import {ease,floorY,noise,sproutRoot} from './tower-world.js';

export function makeGarden(scene,keep,small,rock) {
  const garden=new T.Group();
  garden.position.copy(sproutRoot);
  scene.add(garden);
  const stemColor=keep(new T.MeshStandardMaterial({color:0x50c948,roughness:.48}));
  const leafColor=keep(new T.MeshStandardMaterial({color:0x8dd952,roughness:.53,side:T.DoubleSide}));
  const veinColor=keep(new T.MeshStandardMaterial({color:0xe1ec8b,roughness:.63}));
  const stemCurve=new T.CatmullRomCurve3([
    new T.Vector3(),new T.Vector3(-.14,.55,0),new T.Vector3(.11,1.22,-.06),
    new T.Vector3(.08,1.94,.04),new T.Vector3(-.23,2.52,.04),
  ]);
  const stemGeo=keep(new T.TubeGeometry(stemCurve,55,.048,8,false));
  garden.add(new T.Mesh(stemGeo,stemColor));
  const leaves=[];
  function leaf(length,width){
    const points=[],indices=[];
    for(let i=0;i<=24;i++){
      const u=i/24;
      const halfWidth=width*Math.pow(Math.sin(Math.PI*u),.8);
      for(let j=0;j<=8;j++){
        const edge=j/4-1;
        points.push(length*u,length*.42*Math.sin(u*1.65)-edge*edge*halfWidth*.50,edge*halfWidth);
        const index=i*9+j;
        if(i<24&&j<8)indices.push(index,index+9,index+1,index+1,index+9,index+10);
      }
    }
    const geometry=keep(new T.BufferGeometry());
    geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
    geometry.setIndex(indices);geometry.computeVertexNormals();
    const group=new T.Group();
    group.add(new T.Mesh(geometry,leafColor));
    const vein=new T.CatmullRomCurve3([0,.27,.54,.79,1].map(u=>new T.Vector3(length*u,length*.42*Math.sin(u*1.65)+.016,0)));
    group.add(new T.Mesh(keep(new T.TubeGeometry(vein,15,.013,4,false)),veinColor));
    return group;
  }
  for(const [offset,length,yaw,roll] of [[.33,.79,.14,-.28],[.49,1.04,2.92,.17],[.63,1.32,-.37,.19],[.77,1.02,2.85,-.13],[.93,.62,-.13,.37]]){
    const leafGroup=leaf(length,length*.28);
    leafGroup.position.copy(stemCurve.getPointAt(offset));
    garden.add(leafGroup);
    leaves.push({leafGroup,offset,yaw,roll});
  }
  const soil=keep(new T.MeshStandardMaterial({color:0x78797e,roughness:.97}));
  const gardenMaterials=[stemColor,leafColor,veinColor,soil];
  for(const mat of gardenMaterials){mat.transparent=true;mat.depthWrite=false;}
  for(let i=0;i<18;i++){
    const piece=new T.Mesh(rock,soil);
    const angle=i*2.399;
    const radius=.28+noise(i+46)*1.6;
    piece.position.set(Math.cos(angle)*radius,.03,Math.sin(angle)*radius);
    const size=.13+noise(i+19)*.32;
    piece.scale.set(size*1.3,size*.61,size*.8);
    piece.rotation.set(i,.7*i,i*.2);
    garden.add(piece);
  }
  const count=small?350:760;
  const positions=new Float32Array(count*3);
  const colors=new Float32Array(count*3);
  const geometry=keep(new T.BufferGeometry());
  geometry.setAttribute('position',new T.BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.BufferAttribute(colors,3));
  const dustMat=keep(new T.PointsMaterial({color:0xffffff,vertexColors:true,size:.072,transparent:true,opacity:.8,depthWrite:false}));
  const dust=new T.Points(geometry,dustMat);
  dust.frustumCulled=false;
  scene.add(dust);
  const pollenMat=keep(new T.PointsMaterial({color:0xfae38d,size:.091,transparent:true,depthWrite:false}));
  const pollenPositions=new Float32Array(84*3);
  const pollenGeo=keep(new T.BufferGeometry());
  pollenGeo.setAttribute('position',new T.BufferAttribute(pollenPositions,3));
  const pollen=new T.Points(pollenGeo,pollenMat);
  pollen.frustumCulled=false;
  scene.add(pollen);
  const tint=new T.Color();
  const sproutLight=new T.PointLight(0xffe6a1,0,9);
  sproutLight.position.copy(sproutRoot).add(new T.Vector3(-1,2.9,1.75));
  scene.add(sproutLight);
  const position=new T.Vector3();
  function pollenAt(i,t,out){
    const angle=i*2.399+t*(.24+noise(i+18)*.30);
    const radius=.26+noise(i+41)*1.75;
    return out.set(sproutRoot.x+Math.cos(angle)*radius,
      floorY+.12+noise(i+55)*2.65+Math.sin(t*1.24+i)*.18,
      sproutRoot.z+Math.sin(angle)*radius*.76);
  }
  function render(t){
    garden.visible=t>15.9&&t<23.65;
    const plantFade=1-ease(t,20.55,23.65);
    for(const mat of gardenMaterials)mat.opacity=plantFade;
    const grow=ease(t,16.75,20.05);
    garden.rotation.y=Math.sin(t*1.2)*.10;
    stemGeo.setDrawRange(0,Math.floor(grow*55)*8*6);
    for(const {leafGroup,offset,yaw,roll} of leaves){
      const open=ease(grow,offset,offset+.13);
      leafGroup.visible=open>.002;
      leafGroup.scale.set(Math.max(.001,open),Math.max(.001,open),Math.max(.001,open*open));
      leafGroup.rotation.set((1-open)*1.28,yaw+Math.sin(t*1.6+offset)*.11,roll-(1-open)*1.2);
    }
    sproutLight.intensity=19*ease(t,16.1,19.65)*(1-ease(t,20.7,23.2));
    dust.visible=t>11.32&&t<20;
    dustMat.opacity=.82*(1-ease(t,15.2,19.7));
    if(dust.visible){
      for(let i=0;i<count;i++){
        const start=11.4+noise(i+8)*2.9;
        const age=Math.max(0,t-start);
        const angle=i*2.399;
        const speed=.4+noise(i+21)*2.3;
        const drift=age*speed/(1+age*.26);
        positions[i*3]=Math.cos(angle)*drift+Math.sin(t+i)*.18;
        positions[i*3+1]=Math.max(floorY+.17,3.8-noise(i+9)*5+age*(1.9+noise(i))-.88*age*age);
        positions[i*3+2]=Math.sin(angle)*drift+.8+noise(i+29);
        tint.set(noise(i+42)>.74?0xffb551:0xb596a8).multiplyScalar(ease(t,start,start+.24));
        tint.toArray(colors,i*3);
      }
      geometry.attributes.position.needsUpdate=true;
      geometry.attributes.color.needsUpdate=true;
    }
    pollen.visible=t>=17&&t<23.2;
    pollenMat.opacity=.84*ease(t,17.1,19.4)*(1-ease(t,20.35,22.6));
    if(pollen.visible){
      for(let i=0;i<84;i++)pollenAt(i,t,position).toArray(pollenPositions,i*3);
      pollenGeo.attributes.position.needsUpdate=true;
    }
  }
  return {render,pollenAt};
}
