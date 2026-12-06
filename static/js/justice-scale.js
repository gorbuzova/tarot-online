import * as T from '../vendor/three/three.module.min.js';
import {TAU,armLength,ease,extrude,firstImpact,lathe,object,pivotY,scaleZ,secondImpact,tube,v} from './justice-geometry.js';

const chainHeight=5.1;
const rimRadius=2.40;

export function makeScale(room,keep,m,compact){
  const plinth=new T.Group();room.add(plinth);plinth.position.z=scaleZ;
  const box=(group,mat,w,h,d,x=0,y=0,z=0)=>object(group,keep(new T.BoxGeometry(w,h,d)),mat,x,y,z);
  for(const [a,b,y,mat] of [[4.8,4.3,-1.98,m.slate],[4.3,3.83,-1.33,m.ivory],[3.83,3.83,-.92,m.brass],
    [3.74,2.77,-.48,m.dark],[2.43,2.4,-.01,m.gold],[2.17,1.53,.39,m.blue]]){
    object(plinth,keep(new T.CylinderGeometry(b,a,.51,12)),mat,0,y);
  }
  for(const radius of [2.07,2.51,3.47,4.02]){
    const rail=object(plinth,keep(new T.TorusGeometry(radius,.057,7,72)),m.gold,0,-.7);
    rail.rotation.x=Math.PI*.5;
  }
  const mast=new T.Group();plinth.add(mast);
  const blade=[[-1.28,1.1],[-1.03,7.88],[-.73,11.31],[-.51,14.95],[0,16.98],[.51,14.95],
    [.73,11.31],[1.03,7.88],[1.28,1.1],[.75,.48],[-.75,.48]];
  object(mast,keep(extrude(blade,.61,.12)),m.silver);
  object(mast,keep(extrude([[-.22,.72],[-.265,10.55],[0,16.42],[.265,10.55],[.22,.72]],.055,.046)),m.blue,0,0,.395);
  object(mast,keep(extrude([[-.22,.72],[-.265,10.55],[0,16.42],[.265,10.55],[.22,.72]],.055,.046)),m.blue,0,0,-.395);
  for(const side of [-1,1]){
    const trace=tube([[side*.68,.68,.44],[side*.64,6,.47],[side*.42,11.25,.44],[side*.31,14.77,.41],[0,16.48,.39]],.055,41);
    object(mast,keep(trace),m.gold);
    const flank=tube([[side*2.19,.25,0],[side*1.72,1.72,0],[side*1.43,3.57,0],[side*1.09,4.97,0]],.211,17);
    object(mast,keep(flank),m.brass);
  }

  const axle=new T.Group();mast.add(axle);axle.position.y=pivotY;
  const cog=new T.Group();axle.add(cog);
  const pin=keep(new T.CylinderGeometry(1.37,1.37,.68,54));pin.rotateX(Math.PI*.5);
  object(axle,pin,m.dark,0,0,.35);
  const bearings=keep(new T.TorusGeometry(1.18,.18,12,56));
  object(axle,bearings,m.gold,0,0,.76);object(axle,bearings,m.brass,0,0,-.72);
  const spoke=keep(new T.BoxGeometry(.185,.52,.33)),count=28;
  for(let i=0;i<count;i++){
    const a=TAU*i/count;
    const tooth=object(cog,spoke,m.brass,Math.sin(a)*1.48,Math.cos(a)*1.48,.41);
    tooth.rotation.z=-a;
  }
  const hub=keep(new T.CylinderGeometry(.67,.87,.51,12));hub.rotateX(Math.PI*.5);
  object(axle,hub,m.blue,0,0,.99);
  object(axle,keep(new T.IcosahedronGeometry(.30,1)),m.light,0,0,1.31);

  const beam=new T.Group();axle.add(beam);
  const railLine=[[0,.22,0],[2.1,1.09,0],[4.7,.84,0],[7.28,-.35,0],[9.92,0,0]];
  const armOutline=[[0,.62],[1.53,1.21],[3.38,1.16],[5.29,.68],[7.25,-.19],[8.69,-.21],[10.23,.20],
    [10.26,-.34],[8.95,-.81],[7.48,-.89],[5.26,-.12],[3.23,.47],[1.73,.46],[0,-.17]];
  const medallion=keep(new T.TorusGeometry(.24,.062,8,19));
  const armPlate=keep(extrude(armOutline,.60,.09)),engraving=keep(tube(railLine.map(([x,y])=>[x,y,.39]),.088,45));
  const armTrim=keep(tube(railLine.map(([x,y])=>[x,y-.43,.39]),.065,45));
  const attachment=keep(new T.SphereGeometry(.38,20,13));
  const pans=[],weights=[];
  for(const side of [-1,1]){
    const arm=new T.Group();arm.scale.x=side;beam.add(arm);
    object(arm,armPlate,m.brass);object(arm,engraving,m.silver);object(arm,armTrim,m.gold);
    for(const [x,y] of [[2.34,.80],[3.38,.73],[4.52,.46],[5.60,.07],[6.68,-.46],[7.76,-.55],[8.83,-.48]]){
      object(arm,medallion,m.gold,x,y,.41);
    }
    for(const z of [-.31,.31]){
      const tension=keep(tube([[1.32,-.53,z],[3.75,-1.28,z],[6.75,-1.42,z],[8.96,-.73,z],[9.96,-.02,z]],.113,34));
      object(arm,tension,m.silver);
    }
    object(arm,attachment,m.gold,armLength,0);
    const pan=new T.Group();room.add(pan);pans.push(pan);
    const bowl=keep(lathe([[0,-.39],[.77,-.37],[1.46,-.24],[2.04,.02],[2.31,.33],[2.46,.60],
      [2.47,.72],[2.34,.74],[2.19,.45],[1.93,.16],[1.4,-.08],[.64,-.21],[0,-.22]],compact?50:78));
    object(pan,bowl,m.brass);
    const inlay=keep(lathe([[.17,-.206],[.77,-.179],[1.42,-.082],[1.74,.043],[1.72,.016],[.96,-.174],[.17,-.237]],54));
    object(pan,inlay,m.blue);
    for(const [r,y,t,mat] of [[2.39,.68,.113,m.gold],[2.31,.36,.069,m.silver],[1.96,.07,.067,m.gold],
      [1.50,-.23,.061,m.dark],[.89,-.35,.055,m.blue]]){
      const edge=object(pan,keep(new T.TorusGeometry(r,t,8,73)),mat,0,y);
      edge.rotation.x=Math.PI*.5;
    }
    const studs=new T.InstancedMesh(keep(new T.IcosahedronGeometry(.115,0)),m.silver,compact?23:37);
    const pose=new T.Object3D();
    for(let i=0;i<studs.count;i++){
      const a=i/ studs.count*TAU;
      pose.position.set(Math.cos(a)*2.34,.37,Math.sin(a)*2.34);pose.updateMatrix();studs.setMatrixAt(i,pose.matrix);
    }
    pan.add(studs);
    const linkGeo=keep(new T.TorusGeometry(.135,.043,7,12)),n=compact?14:19;
    const links=new T.InstancedMesh(linkGeo,m.gold,3*n);
    const vertical=v(0,1,0),point=v(),towards=v();
    for(let k=0;k<3;k++){
      const a=TAU*(k+.19)/3,lower=v(Math.cos(a)*rimRadius,.68,Math.sin(a)*rimRadius);
      const top=v(0,chainHeight+.29,0);
      towards.copy(top).sub(lower);
      object(pan,attachment,m.gold,...lower).scale.setScalar(.54);
      for(let j=0;j<n;j++){
        point.copy(lower).addScaledVector(towards,(j+.44)/n);
        pose.position.copy(point);
        pose.quaternion.setFromUnitVectors(vertical,towards.clone().normalize());
        pose.rotateY(a+Math.PI*.5*(j%2));
        pose.scale.set(1,1.2*19/n,1);pose.updateMatrix();links.setMatrixAt(k*n+j,pose.matrix);
      }
    }
    pan.add(links);

    const weight=new T.Group();room.add(weight);weights.push(weight);
    const core=keep(lathe([[0,0],[.51,0],[.64,.11],[.60,.42],[.41,.63],[.24,.67],[0,.67]],8));
    object(weight,core,m.silver);
    const foot=object(weight,keep(new T.TorusGeometry(.57,.064,8,16)),m.gold,0,.107);
    foot.rotation.x=Math.PI*.5;
    object(weight,keep(new T.TorusGeometry(.24,.070,8,18)),m.gold,0,.82);
    object(weight,keep(new T.CylinderGeometry(.35,.47,.091,8)),m.blue,0,.47);
    for(let i=0;i<8;i++){
      const a=i/8*TAU;
      const chip=box(weight,m.dark,.085,.19,.021,Math.cos(a)*.59,.265,Math.sin(a)*.59);
      chip.rotation.y=Math.PI*.5-a;
    }
  }

  const anchor=v(),hanger=v(),weightSeat=v();
  return {update(t,balance){
    mast.rotation.z=balance*.029;
    beam.rotation.z=balance*.237;
    cog.rotation.z=-balance*.93;
    for(let i=0;i<2;i++){
      const side=i===0?-1:1,hit=i===0?firstImpact:secondImpact;
      const pan=pans[i],weight=weights[i];
      beam.localToWorld(anchor.set(side*armLength,0,0));
      const age=t-hit;
      const swing=age<0?0:Math.exp(-age*3.24)*Math.sin(age*8.4)*.077;
      pan.rotation.set(swing*.48,balance*side*.043,-side*swing);
      hanger.set(0,chainHeight+.28,0).applyQuaternion(pan.quaternion);
      pan.position.copy(anchor).sub(hanger);
      const airTime=Math.max(0,1+age/.47);
      const drop=age<0?4.67*(1-airTime*airTime):.33*Math.abs(Math.sin(age*12.7))*Math.exp(-age*7.9);
      const entry=ease(t,hit-1.10,hit-.31);
      weight.visible=t>hit-1.10;
      weightSeat.set(0,-.205,0).applyQuaternion(pan.quaternion);
      weight.position.copy(pan.position).add(weightSeat);
      weight.position.y+=drop;
      weight.rotation.set(age<0?.43*(1-ease(t,hit-.71,hit)):0,t*.84*(1-ease(t,hit-.31,hit)),age<0?.15*(1-entry):0);
    }
  }};
}
