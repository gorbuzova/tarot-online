import * as T from '../vendor/three/three.module.min.js';
import {CENTER_Y,IMPACTS} from './devil-key.js';

const smooth=T.MathUtils.smoothstep;
const tau=Math.PI*2;
const radius=3.38;

export function makeChamber(world,keep,compact) {
  const stone=keep(new T.MeshStandardMaterial({color:0x56516f,roughness:.82}));
  const darkStone=keep(new T.MeshStandardMaterial({color:0x3c3552,roughness:.78}));
  const inlay=keep(new T.MeshStandardMaterial({color:0x95707c,roughness:.46,metalness:.18,
    emissive:0x764051,emissiveIntensity:.12}));
  const iron=keep(new T.MeshStandardMaterial({color:0x647299,roughness:.38,metalness:.36,
    emissive:0x262742,emissiveIntensity:.34}));
  const bronze=keep(new T.MeshStandardMaterial({color:0xaf684c,roughness:.35,metalness:.37,
    emissive:0x6a2a19,emissiveIntensity:.23}));
  const lamp=keep(new T.MeshBasicMaterial({color:0xdfa98f}));
  const hall=new T.Group();
  world.add(hall);
  function add(parent,geo,mat,x=0,y=0,z=0) {
    const obj=new T.Mesh(geo,mat);
    obj.position.set(x,y,z);
    parent.add(obj);
    return obj;
  }
  function box(parent,mat,w,h,d,x,y,z) {
    return add(parent,keep(new T.BoxGeometry(w,h,d)),mat,x,y,z);
  }
  function hoop(parent,r,t,y,mat,segments=compact?42:72){
    const mesh=add(parent,keep(new T.TorusGeometry(r,t,8,segments)),mat,0,y,0);
    mesh.rotation.x=Math.PI/2;
    return mesh;
  }

  // Stone nave, recessed panels and paired ribs keep the chamber legible during the orbit.
  box(hall,darkStone,67,.7,74,0,-.48,-11);
  box(hall,stone,36,23,1.8,0,10.6,-23);
  for (const x of [-15,15]) box(hall,darkStone,1.8,23,42,x,10.6,-6);
  for (const x of [-10.8,-7.2,-3.6,0,3.6,7.2,10.8]) {
    box(hall,darkStone,3.12,12,.28,x,6.35,-21.95);
    box(hall,inlay,.07,10,.08,x+1.54,6.17,-21.73);
  }
  const upright=keep(new T.CylinderGeometry(.56,.75,12.55,compact?10:16));
  const plinth=keep(new T.CylinderGeometry(.95,1.13,.53,12));
  const rib=keep(new T.TorusGeometry(9.7,.45,10,compact?28:44,Math.PI));
  const rim=keep(new T.TorusGeometry(9.23,.085,6,compact?28:44,Math.PI));
  for (const z of [-20,-13.6,-7.2,-.8,5.6,12.0]) {
    for (const side of [-1,1]) {
      add(hall,upright,stone,side*9.7,6.28,z);
      add(hall,plinth,inlay,side*9.7,.25,z);
      add(hall,plinth,stone,side*9.7,12.26,z);
      box(hall,lamp,.095,6.9,.13,side*9.19,7.25,z+.15);
    }
    add(hall,rib,stone,0,12.45,z);
    add(hall,rim,inlay,0,12.45,z+.26);
  }
  for(const x of [-11.6,-5.7,5.7,11.6]) box(hall,inlay,.063,.029,65,x,-.105,-8);
  const stage=keep(new T.LatheGeometry([[0,-.13],[4.9,-.13],[4.88,.18],[4.61,.26],[4.49,.53],
    [4.15,.66],[0,.66]].map(v=>new T.Vector2(...v)),compact?42:72));
  add(hall,stage,stone);
  hoop(hall,4.2,.056,.654,inlay);
  hoop(hall,3.44,.061,.659,bronze);
  const ceiling=new T.Group();
  ceiling.position.y=11.8;
  hall.add(ceiling);
  hoop(ceiling,3.58,.18,.0,iron);
  hoop(ceiling,3.60,.055,-.15,bronze);
  for(const x of [-2.46,2.46]) box(ceiling,iron,.25,6,.25,x,2.5,-2.46);

  const baseLight=new T.HemisphereLight(0xabafff,0x855047,2.2);
  const warm=new T.DirectionalLight(0xffd3a0,2.5);
  warm.position.set(3.0,7.0,5.0);
  const fill=new T.DirectionalLight(0xa6b7ff,1.78);
  fill.position.set(-5.4,6,-5);
  const spill=new T.PointLight(0xffad6a,11,25,1.6);
  spill.position.set(0,5,-4);
  world.add(baseLight,warm,fill,spill);

  const bar=keep(new T.LatheGeometry([[.104,0],[.155,.10],[.10,.21],[.081,.37],
    [.102,1.27],[.092,2.25],[.152,2.60],[.105,2.76]].map(v=>new T.Vector2(...v)),compact?7:10));
  const collar=keep(new T.CylinderGeometry(.19,.155,.20,10));
  const rivet=keep(new T.OctahedronGeometry(.15));
  const quiet=new T.Color(0x825470), active=new T.Color(0xffc46f);
  const gates=[1,-1].map((side,i)=>{
    const group=new T.Group();
    world.add(group);
    const signal=keep(new T.MeshBasicMaterial({color:0x694660}));
    const rail=radius+i*.32;
    hoop(group,rail,.125,0,iron);
    hoop(group,rail+.09,.052,side*.13,signal);
    hoop(group,rail,.123,side*2.76,iron);
    hoop(group,rail+.03,.043,side*2.83,bronze);
    for(let j=0;j<12;j++){
      const a=(j+(i===0?.12:.5))*tau/12;
      const x=rail*Math.cos(a), z=rail*Math.sin(a);
      const barMesh=add(group,bar,iron,x,0,z);
      barMesh.scale.y=side;
      add(group,collar,bronze,x,side*.24,z);
      add(group,rivet,signal,x,side*.12,z);
    }
    if(i===0){
      const lock=box(group,bronze,.93,.34,.44,-2.92,1.62,0);
      lock.rotation.z=-.42;
      add(group,rivet,signal,-2.52,1.69,.2).scale.setScalar(1.25);
    }
    return {group,signal,rail,side};
  });
  function gateY(i,t){
    const upper=i===0;
    const sign=upper?1:-1, hit=IMPACTS[i], begin=upper?11.27:13.12;
    const open=upper?17.14:18.58;
    const fall=smooth(t,begin,hit), retract=smooth(t,open,open+1.18);
    const rebound=Math.max(0,t-hit);
    const bounce=.18*Math.sin(rebound*29)*Math.exp(-rebound*8);
    const closed=CENTER_Y+(upper?.03:-.06);
    // The wider outer section descends around the inner one, then retracts into the dais.
    const parkedAbove=upper?6.6:5.86;
    return closed+parkedAbove*(1-fall)+sign*(upper?6.6:4.15)*retract+bounce;
  }
  function sample(i,t,u,out){
    const gate=gates[i%2], a=u*tau;
    return out.set((gate.rail+.09)*Math.cos(a),gateY(i%2,t)+gate.side*.13,(gate.rail+.09)*Math.sin(a));
  }
  function update(t){
    gates.forEach(({group,signal},i)=>{
      group.position.y=gateY(i,t);
      const hit=IMPACTS[i], open=i===0?17.14:18.58;
      const pulse=Math.exp(-((t-hit)**2)/.045)*.95+Math.exp(-((t-IMPACTS[2])**2)/.033)*.53
        +.83*smooth(t,open-.14,open+.28)*(1-smooth(t,20.68,21.64));
      signal.color.copy(quiet).lerp(active,Math.min(1,pulse));
    });
    spill.intensity=11+82*smooth(t,17.14,20.30);
    lamp.color.setHex(0xac809b).lerp(new T.Color(0xffcf9a),smooth(t,17.5,20.8));
  }
  return {update,sample};
}
