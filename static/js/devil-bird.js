import * as T from '../vendor/three/three.module.min.js';

const ease=T.MathUtils.smoothstep;
const mix=T.MathUtils.lerp;
export const releaseAt=18.22;
export const rockTop=2.35;

function loft(sections,segments){
  const points=[],colors=[];
  const ivory=new T.Color(0xffe1a0),gold=new T.Color(0xe7a63c),shadow=new T.Color(0xb96427);
  function point(i,j){
    const [x,y,width,height]=sections[i],a=j/segments*Math.PI*2;
    return [x,y+Math.sin(a)*height,Math.cos(a)*width];
  }
  function tri(a,b,c,i,j,offset){
    const along=Math.sin(j/segments*Math.PI*2);
    const shade=gold.clone().lerp(along>.1?ivory:shadow,Math.abs(along)*.5);
    shade.multiplyScalar(.84+.17*(.5+.5*Math.sin(i*71+j*13+offset*5)));
    points.push(...a,...b,...c);
    for(let k=0;k<3;k++) colors.push(shade.r,shade.g,shade.b);
  }
  for(let i=0;i<sections.length-1;i++){
    for(let j=0;j<segments;j++){
      const a=point(i,j),b=point(i,j+1),c=point(i+1,j),d=point(i+1,j+1);
      tri(a,c,b,i,j,0);tri(b,c,d,i,j,1);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  return geo;
}

export function makeBird(world,keep,compact){
  const root=new T.Group();
  world.add(root);
  const foil=keep(new T.MeshStandardMaterial({vertexColors:true,color:0xffffff,metalness:.36,
    roughness:.32,emissive:0xa75a16,emissiveIntensity:.24,side:T.DoubleSide}));
  const edge=keep(new T.MeshStandardMaterial({color:0xf5c881,metalness:.39,roughness:.30,
    emissive:0xb67021,emissiveIntensity:.34}));
  const footMat=keep(new T.MeshStandardMaterial({color:0xc3945c,metalness:.29,roughness:.48,
    emissive:0x7a4321,emissiveIntensity:.22}));
  const eye=keep(new T.MeshStandardMaterial({color:0x231d2b,roughness:.19}));
  const glint=keep(new T.MeshBasicMaterial({color:0xffeabc}));
  function add(parent,geo,mat,x=0,y=0,z=0){
    const mesh=new T.Mesh(geo,mat);
    mesh.position.set(x,y,z);
    parent.add(mesh);
    return mesh;
  }
  function joint(parent,x,y,z){
    const node=new T.Group();
    node.position.set(x,y,z);
    parent.add(node);
    return node;
  }
  const sections=compact?9:12;
  add(root,keep(loft([[-1.02,.01,0,0],[-.80,-.01,.25,.21],[-.39,-.015,.53,.43],
    [.02,-.015,.58,.54],[.36,.04,.46,.53],[.60,.14,.29,.36],[.76,.25,.04,.10]],sections)),foil);
  const head=joint(root,.40,.31,0);
  add(head,keep(loft([[-.27,.02,.08,.16],[-.09,.15,.22,.27],[.15,.22,.30,.31],
    [.42,.23,.28,.255],[.58,.16,.14,.15],[.61,.15,0,0]],sections)),foil);
  add(head,keep(loft([[.45,.18,.16,.106],[.65,.13,.127,.096],[.88,.066,.041,.044],[.98,.049,0,0]],8)),foil);
  const eyeGeo=keep(new T.SphereGeometry(.081,12,8));
  const eyeRim=keep(new T.SphereGeometry(.11,12,8));
  const pupil=keep(new T.SphereGeometry(.027,8,6));
  for(const side of [-1,1]){
    add(head,eyeRim,edge,.40,.277,side*.252).scale.set(1.12,.92,.40);
    add(head,eyeGeo,eye,.409,.286,side*.277).scale.z=.59;
    add(head,pupil,glint,.444,.316,side*.316).scale.z=.42;
  }

  // Each vane has a raised central fold and a darker back, like scored foil.
  function feather(parent,base,tip,width,tint){
    const start=new T.Vector3(...base),end=new T.Vector3(...tip);
    const dir=end.clone().sub(start);
    const across=new T.Vector3(dir.z,0,-dir.x).normalize();
    const crown=new T.Vector3(0,width*.23,0);
    const shoulder=start.clone().lerp(end,.34);
    const taper=start.clone().lerp(end,.78);
    const pts=[start,shoulder.clone().addScaledVector(across,width*.50),
      taper.clone().addScaledVector(across,width*.27),end,
      taper.clone().addScaledVector(across,-width*.33),shoulder.clone().addScaledVector(across,-width*.48),
      shoulder.clone().add(crown),taper.clone().addScaledVector(crown,.52)];
    const order=[[0,1,6],[0,6,5],[1,2,7],[1,7,6],[5,6,7],[5,7,4],[2,3,7],[4,7,3]];
    const pos=[],rgb=[];
    const bright=new T.Color(tint);
    order.forEach((face,i)=>{
      const shade=bright.clone().multiplyScalar([.98,.65,.94,1.14,.75,.67,1.06,.77][i]);
      for(const index of face){
        pos.push(...pts[index].toArray());rgb.push(shade.r,shade.g,shade.b);
      }
    });
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    geo.computeVertexNormals();
    add(parent,keep(geo),foil);
  }

  const wings=[-1,1].map(side=>{
    const upper=joint(root,.14,.13,side*.37);
    const wrist=joint(upper,-.20,.02,side*1.04);
    const primaryCount=compact?7:9;
    for(let i=0;i<primaryCount;i++){
      const u=i/(primaryCount-1);
      feather(wrist,[.09-u*.49,.015,side*(.04+u*.42)],
        [-1.18+u*.83,-.19+u*.18,side*(.43+1.32*Math.sin((.13+u*.61)*Math.PI/2))],
        .43-u*.12,i%3===0?0xffd184:0xda9d45);
    }
    for(let i=0;i<7;i++){
      const u=i/6;
      feather(upper,[.10-u*.21,.015,side*u*1.10],
        [-1.10+u*.02,-.14,side*(.13+u*1.20)],.56-u*.10,i%2?0xedbd68:0xdf9944);
      feather(upper,[.30-u*.17,.075,side*u*1.07],
        [-.48-u*.22,.02,side*(.21+u*1.12)],.43,0xf4c682);
    }
    return {side,upper,wrist};
  });
  const tail=joint(root,-.63,-.02,0);
  for(let i=-3;i<=3;i++){
    feather(tail,[.10,.018,0],[-1.23+Math.abs(i)*.12,-.19,i*.23],.38,
      i%2===0?0xd89640:0xf3bc62);
  }

  function claw(parent,nodes,width){
    const curve=new T.CatmullRomCurve3(nodes.map(p=>new T.Vector3(...p)));
    add(parent,keep(new T.TubeGeometry(curve,8,width,5,false)),footMat);
  }
  const legs=[-.23,.28].map(z=>{
    const leg=joint(root,.12,-.27,z);
    claw(leg,[[0,0,0],[-.13,-.32,0],[.015,-.60,0],[.08,-.78,0]],.074);
    for(const dz of [-.13,0,.13]){
      claw(leg,[[.08,-.77,0],[.22,-.80,dz*.62],[.36,-.80,dz],[.40,-.86,dz]],.038);
    }
    claw(leg,[[.08,-.77,0],[-.12,-.81,-.025],[-.24,-.84,-.04]],.035);
    return leg;
  });
  const cuffPoint=joint(legs[1],.035,-.605,.01);
  const wingTips=wings.map(({wrist,side})=>joint(wrist,-.39,.02,side*1.31));

  function pose(t){
    const launch=ease(t,10.21,11.12), land=ease(t,14.31,15.73);
    const go=ease(t,18.93,21.28);
    const glide=ease(t,19.86,20.45);
    const distance=ease(t,20.84,22.06);
    const tug=(at,width)=>Math.exp(-(((t-at)/width)**2));
    const pulls=.30*tug(11.99,.19)+.38*tug(13.20,.20)+.29*tug(14.09,.18);
    const airborne=launch*(1-land);
    const batting=ease(t,10.06,10.47)*(1-ease(t,14.95,15.72))+ease(t,18.50,19.08);
    const sidePull=airborne*(.24*tug(11.87,.28)-.40*tug(13.07,.27)+.35*tug(13.99,.23));
    const lift=ease(t,17.52,18.53)*(1-ease(t,18.58,19.00));
    root.position.set(mix(-.67,1.19,launch)-.69*land+pulls+8.8*go+15*distance,
      rockTop+1.085+airborne*(1.66+.21*Math.sin((t-10.1)*6)-pulls*1.86)+5.4*go+4.0*distance,
      -.06+.17*airborne+sidePull-5.1*go-2.2*distance);
    root.rotation.set(.08*Math.sin(t*5)*airborne+sidePull*.40-.16*glide,
      .08-.16*airborne+sidePull*.6+.38*go,
      airborne*(.11-.66*pulls)+.17*ease(t,18.89,19.35)-.19*go);
    head.rotation.z=-.30*ease(t,15.58,16.62)*(1-ease(t,18.5,19.13))+.13*airborne;
    head.rotation.y=-.18*ease(t,15.7,16.64)*(1-ease(t,18.6,19.1));
    tail.rotation.z=.03+.19*airborne*Math.cos(t*9)-.09*go;
    for(const {side,upper,wrist} of wings){
      const beat=Math.sin(t*13.6+side*.15)*(1-.91*glide);
      upper.rotation.set(side*(mix(.07,beat*.79-.12,batting)+.08*go),
        side*mix(-1.19,-.16,batting),side*.02);
      wrist.rotation.x=side*.38*batting*(1-.82*glide)*Math.sin(t*13.6-1.02);
      wrist.rotation.y=side*(-.49*(1-batting)+.13*batting*Math.cos(t*13.6));
    }
    legs[0].rotation.z=-.64*airborne-1.07*go;
    legs[1].rotation.z=-.22*airborne+.66*lift-.96*go;
    legs[1].rotation.x=.68*lift;
    legs[1].position.y=-.27+.13*lift;
    root.updateMatrixWorld(true);
  }
  return {pose,cuff:out=>cuffPoint.getWorldPosition(out),tip:(i,out)=>wingTips[i%2].getWorldPosition(out)};
}
