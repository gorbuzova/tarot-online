import * as T from '../vendor/three/three.module.min.js';
import {releaseAt,rockTop} from './devil-bird.js';

const smooth=T.MathUtils.smoothstep;
const tau=2*Math.PI;
const anchor=new T.Vector3(-3.68,.63,.10);
const localY=new T.Vector3(0,1,0);

export function makeChain(world,keep,compact,bird){
  const metal=keep(new T.MeshStandardMaterial({color:0x929fb4,metalness:.44,roughness:.33,
    emissive:0x67718f,emissiveIntensity:.34}));
  const edge=keep(new T.MeshStandardMaterial({color:0xd4c6bc,metalness:.34,roughness:.34,
    emissive:0x84726d,emissiveIntensity:.25}));
  const gold=keep(new T.MeshStandardMaterial({color:0xe1b46c,metalness:.37,roughness:.31,
    emissive:0x885e23,emissiveIntensity:.43}));
  const radius=.321, start=-.39, span=4.88;
  const cuff=new T.Group();
  world.add(cuff);
  function add(parent,g,m,x=0,y=0,z=0){
    const mesh=new T.Mesh(keep(g),m);
    mesh.position.set(x,y,z);
    parent.add(mesh);
    return mesh;
  }
  for(const h of [-.068,.068]){
    add(cuff,new T.TorusGeometry(radius,.035,8,32,span),gold,0,h,0).rotation.set(Math.PI/2,0,start);
  }
  add(cuff,new T.TorusGeometry(radius,.09,10,34,span),metal).rotation.set(Math.PI/2,0,start);
  for(const a of [start,start+span]){
    add(cuff,new T.SphereGeometry(.104,10,8),edge,radius*Math.cos(a),0,radius*Math.sin(a));
  }
  const base=new T.Group();
  base.position.copy(anchor);
  world.add(base);
  add(base,new T.CylinderGeometry(.23,.30,.21,10),metal,0,-.06,0);
  add(base,new T.TorusGeometry(.18,.05,8,18),edge,0,.13,0);
  const count=35;
  const linkGeo=keep(new T.TorusGeometry(.147,.038,compact?6:8,compact?13:19));
  linkGeo.scale(.77,1.32,1);
  const links=new T.InstancedMesh(linkGeo,metal,count);
  links.frustumCulled=false;
  links.instanceMatrix.setUsage(T.DynamicDrawUsage);
  world.add(links);
  const dummy=new T.Object3D(), tangent=new T.Vector3(), previous=new T.Vector3();
  const next=new T.Vector3(), foot=new T.Vector3(), end=new T.Vector3();
  const settled=new T.Vector3();
  bird.pose(17.61);
  bird.cuff(settled);

  function cuffCenter(t,out){
    bird.cuff(foot);
    const slip=smooth(t,17.61,releaseAt);
    out.copy(foot).lerp(settled,slip);
    if(t>=releaseAt){
      const age=t-releaseAt;
      out.x+=.26*smooth(t,releaseAt,18.74);
      out.z+=.14*smooth(t,releaseAt,18.74);
      out.y=Math.max(rockTop+.09,settled.y-age*age*3.8);
    }
    return out;
  }

  function update(t){
    cuffCenter(t,cuff.position);
    cuff.rotation.set(-.14+.25*smooth(t,17.0,17.85),-.27-.35*smooth(t,17.61,18.75),-.12);
    cuff.updateMatrix();
    end.set(-.31,-.075,.04).applyMatrix4(cuff.matrix);
    const pulls=smooth(t,11.92,12.49)+smooth(t,13.12,13.73)+smooth(t,14.00,14.62);
    const tension=smooth(t,10.46,11.02)*(1-smooth(t,14.5,15.81));
    const wrap=pulls*.71*(1-smooth(t,15.67,17.13));
    const trail=[anchor.clone()];
    for(let i=1;i<=12;i++){
      const u=i/12;
      const p=new T.Vector3().lerpVectors(anchor,end,u);
      const wave=Math.sin(Math.PI*u);
      p.y-=wave*(2.45*(1-tension)+.32*tension);
      p.y=Math.max(.13,p.y);
      p.z+=wave*(1.44*(1-tension)+.24*tension);
      p.z+=wave*(1-tension)*Math.sin(u*tau*1.45+.8)*.52;
      // The chain runs along the front edge of the ledge before it reaches the foot.
      const lip=smooth(u,.48,.71)*(1-smooth(u,.84,1))*(1-tension);
      p.z+=lip*.90;
      p.y=Math.max(p.y,(rockTop+.085)*smooth(u,.79,1)*(1-tension));
      if(i<12) trail.push(p);
    }
    if(wrap>.02){
      const n=24, sweep=wrap*tau;
      const run=trail.at(-1);
      const first=new T.Vector3(end.x-.34*Math.cos(sweep),end.y-.25-wrap*.14,end.z+.34*Math.sin(sweep));
      run.lerp(first,.48);
      for(let j=0;j<n;j++){
        const v=j/n,a=(1-v)*sweep,r=.34+(.05*Math.sin(v*Math.PI));
        trail.push(new T.Vector3(end.x-r*Math.cos(a),end.y-(1-v)*(.25+wrap*.14),
          end.z+r*Math.sin(a)));
      }
    }
    trail.push(end.clone());
    const line=new T.CatmullRomCurve3(trail);
    const positions=line.getSpacedPoints(count-1);
    const scale=T.MathUtils.clamp(line.getLength()/8.05,.67,1.21);
    for(let i=0;i<count;i++){
      dummy.position.copy(positions[i]);
      previous.copy(positions[Math.max(0,i-1)]);
      next.copy(positions[Math.min(count-1,i+1)]);
      tangent.subVectors(next,previous).normalize();
      dummy.quaternion.setFromUnitVectors(localY,tangent);
      dummy.rotateY(i%2===0?.17:1.73);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      links.setMatrixAt(i,dummy.matrix);
    }
    links.instanceMatrix.needsUpdate=true;
  }
  return {update};
}
