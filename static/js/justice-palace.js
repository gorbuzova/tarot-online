import * as T from '../vendor/three/three.module.min.js';
import {TAU,bridgeLock,ease,extrude,lathe,object,scaleZ,tube,v} from './justice-geometry.js';

export const bridgeZ=3.0,deckY=1.02,bankX=14.32;

function archBlock(inner,outer,from,to,depth){
  const vertices=[];
  const subdivisions=Math.max(7,Math.ceil((to-from)*15));
  for(let i=0;i<=subdivisions;i++){const a=from+(to-from)*i/subdivisions;vertices.push([Math.cos(a)*outer,Math.sin(a)*outer]);}
  for(let i=subdivisions;i>=0;i--){const a=from+(to-from)*i/subdivisions;vertices.push([Math.cos(a)*inner,Math.sin(a)*inner]);}
  return extrude(vertices,depth,.028);
}

function flutes(){
  const radial=72,y=[0,.18,.36,2.4,4.2,6.8,7.38,7.7],radius=[.74,.72,.59,.56,.52,.45,.51,.53];
  const pos=[],idx=[];
  for(let j=0;j<y.length;j++)for(let i=0;i<radial;i++){
    const a=TAU*i/radial,r=radius[j]*(.91+.09*Math.sin(a*12)**2);
    pos.push(r*Math.cos(a),y[j],r*Math.sin(a));
    if(j<y.length-1){
      const k=j*radial+i,n=(j+1)*radial+i,next=j*radial+(i+1)%radial;
      idx.push(k,n,next,next,n,(j+1)*radial+(i+1)%radial);
    }
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setIndex(idx);geo.computeVertexNormals();return geo;
}

function batchStone(root,articulated){
  root.updateWorldMatrix(true,true);
  const inverse=root.matrixWorld.clone().invert();
  const batches=new Map();
  function collect(node){
    if(node===articulated)return;
    if(node.isMesh&&!node.isInstancedMesh){
      const key=node.geometry.id+'/'+node.material.id;
      if(!batches.has(key))batches.set(key,[]);
      batches.get(key).push(node);
    }
    node.children.forEach(collect);
  }
  collect(root);
  const pose=new T.Matrix4();
  for(const meshes of batches.values()){
    if(meshes.length<3)continue;
    const batch=new T.InstancedMesh(meshes[0].geometry,meshes[0].material,meshes.length);
    for(const [i,mesh] of meshes.entries()){
      batch.setMatrixAt(i,pose.multiplyMatrices(inverse,mesh.matrixWorld));
      mesh.removeFromParent();
    }
    batch.computeBoundingSphere();root.add(batch);
  }
}

export function makePalace(room,keep,m,compact){
  const boxes=new Map();
  function box(group,mat,w,h,d,x=0,y=0,z=0){
    const key=[w,h,d].join('/');
    if(!boxes.has(key))boxes.set(key,keep(new T.BoxGeometry(w,h,d)));
    return object(group,boxes.get(key),mat,x,y,z);
  }
  const shaft=keep(flutes());
  const base=keep(lathe([[0,0],[1.04,0],[1.04,.18],[.91,.26],[.96,.36],[.81,.49],[.67,.66]],40));
  const crown=keep(lathe([[.51,0],[.62,.16],[.73,.27],[.78,.40],[.95,.49],[.93,.61],[0,.61]],40));
  const collar=keep(new T.TorusGeometry(.61,.054,8,36));collar.rotateX(Math.PI*.5);
  const rosette=keep(new T.TorusGeometry(.31,.057,8,22));
  function column(group,x,y,z,scale=1){
    const stand=new T.Group();stand.position.set(x,y,z);stand.scale.setScalar(scale);group.add(stand);
    box(stand,m.slate,1.96,.28,1.96,0,.12);
    object(stand,base,m.ivory,0,.26);
    object(stand,shaft,m.ivory,0,.83);
    for(const dy of [.92,7.96,8.35])object(stand,collar,m.gold,0,dy);
    object(stand,crown,m.ivory,0,8.10);
    box(stand,m.ivory,1.89,.32,1.87,0,8.83);
    box(stand,m.brass,1.72,.12,1.71,0,8.57);
    for(const side of [-1,1])object(stand,rosette,m.gold,side*.56,8.45,.54);
    return stand;
  }

  const segments=compact?11:15;
  const masonry=Array.from({length:segments},(_,i)=>archBlock(2.94,3.8,i/segments*Math.PI+.009,(i+1)/segments*Math.PI-.009,.94)).map(keep);
  const archTrims=[archBlock(2.85,2.93,0,Math.PI,1.01),archBlock(3.82,3.93,0,Math.PI,.97)].map(keep);
  function arcade(group,x,y,z,heading,scale=1){
    const gate=new T.Group();gate.position.set(x,y,z);gate.rotation.y=heading;gate.scale.setScalar(scale);group.add(gate);
    column(gate,-3.37,0,0);column(gate,3.37,0,0);
    masonry.forEach((g,i)=>object(gate,g,i%4===0?m.slate:m.ivory,0,8.94));
    for(const [i,g] of archTrims.entries())object(gate,g,i===0?m.gold:m.silver,0,8.94);
    const keystone=box(gate,m.brass,.54,.88,1.13,0,12.46,0);
    keystone.rotation.z=Math.PI*.25;
    return gate;
  }

  // Mouldings and panel joints are modeled in the bridge cross section, with a
  // separate patterned walkway so the joint stays legible at grazing angles.
  const spandrel=keep(extrude([[0,0],[14.29,0],[14.29,-3.24],[12.68,-3.29],[11.27,-2.62],
    [9.13,-1.66],[7.5,-1.28],[5.3,-1.35],[3.1,-2.11],[.0,-2.65]],.4,.11));
  // Mirror the same bevelled profile on both faces without negative scaling the hall.
  const floorGeo=keep(new T.PlaneGeometry(bankX,5.75));floorGeo.rotateX(-Math.PI*.5);
  const visible={value:0},radius={value:-20};
  const floorMat=keep(new T.ShaderMaterial({
    transparent:true,uniforms:{visible,radius},
    vertexShader:`varying vec3 world;varying vec2 tile;void main(){tile=position.xz;world=(modelMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}`,
    fragmentShader:`varying vec3 world;varying vec2 tile;uniform float visible,radius;void main(){
      vec2 p=tile;
      vec2 a=abs(fract(p*vec2(1.05,.81))-.5);
      float joint=smoothstep(.45,.49,max(a.x,a.y));
      float tessera=.5+.5*cos(floor(p.x*1.05)*2.1+floor(p.y*.81)*1.2);
      float margin=1.-smoothstep(.043,.079,min(abs(p.y-2.44),abs(p.y+2.44)));
      float border=margin+.48*(1.-smoothstep(.05,.085,abs(p.y)));
      float enamel=pow(.5+.5*cos(p.x*4.86+sin(p.y*10.)*.7),10.)*(1.-smoothstep(.14,.37,abs(p.y)));
      vec3 c=mix(vec3(.23,.29,.43),vec3(.39,.46,.61),tessera)*(1.-joint*.55);
      c=mix(c,vec3(.63,.39,.17),clamp(border+enamel,0.,1.));
      float band=exp(-abs(abs(world.x)-radius)*1.67);
      c+=band*vec3(.51,.91,1.);
      gl_FragColor=vec4(c,visible);
    }`
  }));
  const trellis=keep(new T.TorusGeometry(.52,.086,8,23));
  const brace=keep(extrude([[-.58,0],[.58,0],[.17,-.32],[.15,-1.17],[0,-1.37],[-.15,-1.17],[-.17,-.32]],.19,.049));
  const hip=keep(lathe([[0,0],[2.3,0],[2.23,.19],[1.86,.31],[1.71,.57],[.55,.88],[0,1.00]],40));
  const bridge=[],banks=[],staircases=[];
  for(const side of [-1,1]){
    const bank=new T.Group();room.add(bank);banks.push(bank);
    bank.position.set(side*bankX,deckY,bridgeZ);
    const bridgeHalf=new T.Group();room.add(bridgeHalf);bridge.push(bridgeHalf);
    bridgeHalf.position.copy(bank.position);
    box(bridgeHalf,m.slate,bankX,.53,5.95,-side*bankX*.5,-.27);
    object(bridgeHalf,floorGeo,floorMat,-side*bankX*.5,.011);
    for(const sign of [-1,1]){
      const flank=object(bridgeHalf,spandrel,m.ivory,0,-.52,sign*2.87);
      flank.scale.x=-side;
      box(bridgeHalf,m.brass,14.26,.17,.22,-side*7.13,-.30,sign*2.89);
      box(bridgeHalf,m.silver,14.18,.094,.12,-side*7.09,-.58,sign*3.13);
      box(bridgeHalf,m.dark,14.18,.12,.19,-side*7.09,.34,sign*2.83);
      box(bridgeHalf,m.gold,14.18,.12,.18,-side*7.09,.42,sign*2.83);
      for(let j=1;j<=6;j++){
        const x=-side*(j*2.02-.27);
        const ring=object(bridgeHalf,trellis,m.brass,x,-1.23,sign*3.13);
        ring.scale.setScalar(.91+.14*Math.cos(j));
        object(bridgeHalf,brace,m.slate,x,-.52,sign*3.10);
        object(bridgeHalf,rosette,m.gold,x,-.90,sign*3.24).scale.setScalar(.48);
        box(bridgeHalf,m.blue,.21,.56,.25,x,.15,sign*2.83);
        box(bridgeHalf,m.gold,.27,.12,.29,x,.51,sign*2.83);
      }
    }
    const latch=keep(extrude([[-.72,-.13],[-.40,-.42],[.46,-.42],[.78,-.16],[.6,.02],[-.59,.02]],5.06,.049));
    const joint=object(bridgeHalf,latch,m.gold,-side*14.01,-.032,0);
    joint.scale.x=.27;
    for(const z of [-2.25,-1.15,0,1.15,2.25])box(bridgeHalf,m.silver,.29,.12,.21,-side*14.11,.032,z);

    // Terraces taper down into the gorge. Their depth leaves the bridge's
    // underside and lifting rods visible on the low pass.
    for(const [x,y,z,w,h,d,mat] of [
      [5,-.51,-3.1,10.48,.93,19,m.ivory],[5,-1.16,-3.1,10.31,.27,18.75,m.gold],
      [5,-2.15,-3.1,9.95,1.46,18.45,m.slate],[5,-3.17,-3.1,9.68,.22,18.28,m.brass],
      [5,-4.41,-3.1,9.32,2.20,17.92,m.slate],[5,-6.06,-3.1,8.69,.99,16.9,m.dark],
      [6,-.52,-16.0,12.8,1.05,10,m.ivory],[5,-.51,-26.4,11.9,1.1,10.75,m.slate],
      [5,-.54,-40.5,12.15,1.05,13.3,m.ivory]
    ])box(bank,mat,w,h,d,side*x,y,z);
    for(const z of [-10.2,-4.2,3.72]){
      for(const x of [1.32,8.95]){
        const support=column(bank,side*x,-14.8,z,.85);support.scale.y=1.11;
      }
    }

    for(const [x,z,height] of [[5,-15.60,12.78],[5,-23.95,14.80],[5,-34.5,15.95]]){
      object(bank,hip,m.slate,side*x,height+.30,z);
      const crown=object(bank,trellis,m.brass,side*x,height+.67,z);
      crown.rotation.x=Math.PI*.5;crown.scale.setScalar(3.45);
      box(bank,m.ivory,4.23,.28,4.22,side*x,height+.18,z);
    }

    for(const [x,z,s] of [[5,-8.25,1.05],[5,-15.60,1.00],[5,-23.95,1.16],[5,-34.5,1.25],[5,-42.2,1.17]]){
      arcade(bank,side*x,0,z,0,s);
      box(bank,m.ivory,8.55,.28,1.58,side*x,10.66*s,z-.68);
      box(bank,m.brass,8.55,.087,1.66,side*x,10.84*s,z-.68);
    }
    for(const z of [.53,4.82,-4.4]){
      column(bank,side*1.60,0,z,.84);
      column(bank,side*8.46,0,z,.84);
    }
    const pediment=keep(extrude([[-4.53,0],[-4.1,.37],[0,2.31],[4.14,.37],[4.53,0]],1.03,.10));
    for(const z of [1.15,-28.0]){
      const pitch=object(bank,pediment,m.ivory,side*5,7.91,z);
      pitch.scale.x=1.06;
      box(bank,m.slate,9.54,.35,1.18,side*5,7.71,z);
      box(bank,m.gold,9.65,.12,1.26,side*5,7.97,z);
      object(bank,rosette,m.gold,side*5,8.72,z+.62).scale.setScalar(1.9);
    }

    const steps=new T.Group();bank.add(steps);steps.position.set(side*8.13,.14,bridgeZ*.74);staircases.push(steps);
    for(let i=0;i<13;i++){
      const depth=.35,stepX=-side*i*.37;
      box(steps,m.ivory,depth,.33,4.0,stepX,i*.235,0);
      box(steps,m.brass,.09,.075,4.08,stepX-side*.151,i*.235+.137,0);
      box(steps,m.slate,.40,1.3,4.38,stepX,i*.235-.72,0);
    }
    for(const z of [-2.08,2.08]){
      const guide=keep(tube([[0,.39,z],[-side*1.44,1.27,z],[-side*3.13,2.37,z],[-side*4.56,3.21,z]],.105,21));
      object(steps,guide,m.gold);
    }
  }

  for(const [i,bank] of banks.entries()){
    batchStone(bank,staircases[i]);
    batchStone(staircases[i]);
    batchStone(bridge[i]);
  }

  // The cantilever rods bridge the moving banks and the floor of the central
  // mechanism. Their lengths and joints are rebuilt from both endpoints.
  const leverGeo=keep(new T.CylinderGeometry(.13,.21,1,16));
  const collarGeo=keep(new T.CylinderGeometry(.33,.33,.15,20));
  const rods=[];
  for(const side of [-1,1])for(const offset of [-1.6,1.6]){
    const rod=object(room,leverGeo,m.brass);
    const bellow=object(room,leverGeo,m.silver);
    const sleeves=Array.from({length:5},()=>object(room,collarGeo,m.dark));
    rods.push({rod,bellow,sleeves,side,offset});
  }
  const pinA=v(),pinB=v(),delta=v(),up=v(0,1,0);
  return {update(t,balance,alpha){
    visible.value=alpha;
    radius.value=t>=bridgeLock?(t-bridgeLock)*16:-19;
    for(let i=0;i<2;i++){
      const side=i===0?-1:1,bank=banks[i],span=bridge[i];
      bank.position.set(side*(bankX+Math.abs(balance)*1.17),deckY+side*balance*2.28,bridgeZ);
      bank.rotation.z=balance*.053;
      span.position.copy(bank.position);
      span.rotation.z=balance*.098;
      staircases[i].rotation.z=-balance*.138;
      staircases[i].position.y=.14+side*balance*.48;
    }
    for(const {rod,bellow,sleeves,side,offset} of rods){
      const bank=banks[side===-1?0:1];
      bank.localToWorld(pinA.set(-side*.28,-1.42,offset));
      pinB.set(side*1.94,-1.04+side*balance*.84,scaleZ+offset*.39);
      delta.copy(pinB).sub(pinA);
      rod.position.copy(pinA).addScaledVector(delta,.36);
      bellow.position.copy(pinA).addScaledVector(delta,.78);
      rod.quaternion.setFromUnitVectors(up,delta.clone().normalize());
      bellow.quaternion.copy(rod.quaternion);
      rod.scale.y=delta.length()*.75;bellow.scale.y=delta.length()*.46;bellow.scale.x=bellow.scale.z=1.42;
      for(const [i,sleeve] of sleeves.entries()){
        sleeve.position.copy(pinA).addScaledVector(delta,.42+i*.065);
        sleeve.quaternion.copy(rod.quaternion);
      }
    }
  }};
}
