import * as T from '../vendor/three/three.module.min.js';

const mix = T.MathUtils.lerp;
const ease = T.MathUtils.smoothstep;

function grainTexture(keep) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(canvas.width, canvas.height);
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      const knot = Math.exp(-((x - 102) ** 2 / 830 + (y - 314) ** 2 / 4300));
      const grain = x + 5 * Math.sin(y * .012 + x * .027) + 18 * knot;
      const rings = Math.sin(grain * .29) + .43 * Math.sin(grain * .78);
      const pores = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      const value = 167 + 22 * rings + 18 * (pores - Math.floor(pores));
      const i = (y * canvas.width + x) * 4;
      image.data.set([value + 32, value + 5, value - 24, 255], i);
    }
  }
  ctx.putImageData(image, 0, 0);
  const texture = keep(new T.CanvasTexture(canvas));
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function makePuppet(world, keep, compact) {
  const grain = grainTexture(keep);
  const lacquer = keep(new T.MeshStandardMaterial({color:0xc78350,map:grain,roughness:.46,
    emissive:0x94492c,emissiveMap:grain,emissiveIntensity:.42}));
  const pale = keep(new T.MeshStandardMaterial({color:0xffca9a,map:grain,roughness:.48,
    emissive:0xc67c4e,emissiveMap:grain,emissiveIntensity:.34}));
  const walnut = keep(new T.MeshStandardMaterial({color:0x8c5452,map:grain,roughness:.51,
    emissive:0x774545,emissiveMap:grain,emissiveIntensity:.43}));
  const brass = keep(new T.MeshStandardMaterial({color:0xf0af6b,metalness:.62,roughness:.34}));
  const dark = keep(new T.MeshStandardMaterial({color:0x281e32,roughness:.74}));
  const enamel = keep(new T.MeshStandardMaterial({color:0x79c4bc,emissive:0x17524c,emissiveIntensity:.35}));
  const detail = compact ? 20 : 32;
  const ball = keep(new T.SphereGeometry(1,detail,14));
  const cylinder = keep(new T.CylinderGeometry(1,1,1,detail));
  const box = keep(new T.BoxGeometry(1,1,1));
  const root = new T.Group();
  const torso = new T.Group();
  world.add(root);
  root.add(torso);

  function mesh(parent, geometry, material, position, scale) {
    const part = new T.Mesh(geometry,material);
    part.position.set(...position);
    part.scale.set(...scale);
    parent.add(part);
    return part;
  }

  function pivot(parent, x, y, z = 0) {
    const group = new T.Group();
    group.position.set(x,y,z);
    parent.add(group);
    return group;
  }

  function lathe(parent, outline, depth, material) {
    const profile = outline.map(([y,r])=>new T.Vector2(r,y));
    const part = mesh(parent,keep(new T.LatheGeometry(profile,detail)),material,[0,0,0],[1,1,depth]);
    return part;
  }

  function seam(parent, points, radius, material) {
    const curve = new T.CatmullRomCurve3(points.map(point=>new T.Vector3(...point)));
    mesh(parent,keep(new T.TubeGeometry(curve,18,radius,6)),material,[0,0,0],[1,1,1]);
  }

  function hinge(parent,r) {
    mesh(parent,ball,walnut,[0,0,0],[r,r,r*.79]);
    const pin = mesh(parent,cylinder,brass,[0,0,r*.58],[r*.55,r*.43,r*.55]);
    pin.rotation.x = Math.PI / 2;
    mesh(parent,box,dark,[0,0,r*.805],[r*.49,r*.08,r*.05]);
  }

  function limb(parent,length,width,material,depth) {
    const shape = [[-length,.22],[-length*.91,.72],[-length*.66,.85],
      [-length*.36,1],[-length*.19,.98],[-length*.09,.75],[0,.28]];
    return lathe(parent,shape.map(([y,r])=>[y,r*width]),depth,material);
  }

  lathe(root,[[-.63,.19],[-.50,.65],[-.27,.91],[.07,.95],[.34,.69],[.45,.21]],.66,walnut);
  lathe(torso,[[.13,.37],[.35,.67],[.72,.69],[1.04,.85],[1.63,1.10],[2.12,1.18],
    [2.44,1],[2.64,.65],[2.72,.34]],.65,lacquer);
  const chestPlate = mesh(torso,ball,pale,[0,1.62,.59],[.74,1.02,.25]);
  chestPlate.rotation.x = .055;
  for (const side of [-1,1]) {
    seam(torso,[[side*.27,.55,.44],[side*.54,1.26,.68],[side*.73,1.87,.67],[side*.55,2.38,.50]],.031,brass);
    seam(torso,[[side*.09,.73,.60],[side*.21,1.41,.78],[side*.23,2.13,.72]],.018,walnut);
  }
  mesh(torso,ball,enamel,[0,1.66,.824],[.12,.24,.055]);
  mesh(torso,cylinder,brass,[0,2.81,0],[.31,.38,.31]);
  const head = pivot(torso,0,3.55,.09);
  lathe(head,[[-.80,.18],[-.70,.47],[-.46,.65],[-.16,.80],[.31,.83],
    [.62,.73],[.83,.48],[.94,.04]],.86,walnut);
  mesh(head,ball,pale,[0,.03,.35],[.70,.80,.48]);
  mesh(head,ball,lacquer,[0,-.17,.77],[.13,.27,.11]);
  seam(head,[[-.31,-.42,.746],[0,-.48,.773],[.31,-.42,.746]],.024,walnut);
  for (const side of [-1,1]) {
    seam(head,[[side*.09,.23,.79],[side*.30,.32,.78],[side*.56,.23,.66]],.053,walnut);
    const eye = mesh(head,ball,dark,[side*.29,.16,.778],[.19,.075,.046]);
    eye.rotation.z = side*.15;
    mesh(head,ball,enamel,[side*.28,.165,.818],[.043,.051,.026]);
    seam(head,[[side*.50,.49,.59],[side*.60,.23,.65],[side*.59,-.13,.632],[side*.46,-.50,.58]],.025,brass);
    const ear = pivot(head,side*.77,.04,0);
    ear.rotation.y = side*Math.PI/2;
    hinge(ear,.23);
  }
  seam(head,[[0,.44,.72],[0,.60,.67],[0,.75,.50],[0,.84,.27]],.025,brass);

  const arms = [-1,1].map(side=>{
    const shoulder = pivot(torso,side*1.14,2.08);
    const elbow = pivot(shoulder,0,-1.47);
    const wrist = pivot(elbow,0,-1.30);
    for (const [part,r] of [[shoulder,.36],[elbow,.24],[wrist,.16]]) hinge(part,r);
    limb(shoulder,1.47,.34,lacquer,.94);
    limb(elbow,1.30,.26,pale,.82);
    const palm = mesh(wrist,ball,walnut,[0,-.25,0],[.24,.34,.15]);
    palm.rotation.z = side*.12;
    for(let i=0;i<4;i++){
      const x=(i-1.5)*.11;
      seam(wrist,[[x,-.36,.018],[x*1.13,-.58,.034],[x*1.22,-.68+Math.abs(i-1)*.065,.10]],.058,pale);
    }
    seam(wrist,[[-side*.15,-.15,.06],[-side*.28,-.29,.09],[-side*.24,-.43,.13]],.074,pale);
    return {shoulder,elbow,wrist,anchor:pivot(wrist,0,-.04,.16),returnPoint:pivot(elbow,0,0,-.22)};
  });

  const legs = [-1,1].map(side=>{
    const hip = pivot(root,side*.53,-.42);
    const knee = pivot(hip,0,-1.68);
    const ankle = pivot(knee,0,-1.58);
    hinge(hip,.34);hinge(knee,.28);hinge(ankle,.18);
    limb(hip,1.68,.46,walnut,.90);
    limb(knee,1.58,.31,lacquer,.88);
    mesh(ankle,ball,walnut,[0,-.15,.23],[.34,.25,.58]);
    mesh(ankle,ball,pale,[0,-.15,.52],[.29,.15,.29]);
    return {hip,knee,ankle,anchor:pivot(knee,0,0,.25),returnPoint:pivot(root,side*.60,-.14,-.38)};
  });

  function update(t) {
    const stop = ease(t,14.4,15.85);
    const freedom = ease(t,18.05,19.5);
    const strain = ease(t,11.02,11.47)*(1-ease(t,11.47,11.86));
    const cycle = .5+.5*Math.sin((Math.min(t,15.8)-8.85)*4.7);
    const pull = ease(cycle,.24,.76)*(1-stop);
    const breaking = ease(t,15.82,16.67)*(1-ease(t,16.86,17.4));
    const breath = Math.sin((t-19)*2.1)*freedom;
    const step = ease(t,19.48,20.45);
    const stride = Math.sin(Math.PI*step);
    root.position.set(.03*Math.sin(t*5)*(1-stop),4.09+.18*pull+.06*breath+.07*stride,step*1.18);
    root.rotation.y = -.08+.13*pull-.11*strain+.23*freedom;
    torso.rotation.z = .15*pull-.13*strain-.11*breaking+.035*breath;
    torso.rotation.x = mix(.13+.12*pull,-.09,freedom)+.07*breaking;
    head.rotation.set(mix(.27-.19*pull,-.19,freedom)-.28*strain,-.21+.39*pull-.19*breaking+.18*freedom,-.12*pull+.07*breath);
    arms.forEach(({shoulder,elbow,wrist},i)=>{
      const side = i===0 ? -1 : 1;
      const reach = i===0 ? strain*.95+breaking*.83 : breaking*.34;
      const raise = i===0 ? pull*1.00 : (1-pull)*.55*(1-stop);
      const unfold=ease(t,i===0?18.13:18.46,i===0?19.74:20.07);
      shoulder.rotation.set(-.10-.46*raise-.44*reach-.21*unfold,side*(.10+.15*unfold),
        side*(.23+raise+reach+1.05*unfold+.055*breath));
      elbow.rotation.set(-.25-.77*raise-.26*reach+.12*freedom,side*.09,side*(.17+.14*raise-.10*freedom));
      wrist.rotation.set(.16-.24*raise+.10*breath,side*.12,side*(.32*raise-.13*freedom));
    });
    legs.forEach(({hip,knee,ankle},i)=>{
      const swing = i===0 ? stride : 0;
      hip.rotation.set(-.08+(i===0?-.49:.30)*stride-.15*(i===0?step:0)+.13*pull,0,(i===0?-1:1)*.085);
      knee.rotation.x = .12+.62*swing+.15*pull;
      ankle.rotation.x = -.10-.29*swing;
    });
    root.updateMatrixWorld(true);
  }

  return {update,anchors:[...arms,...legs].map(({anchor,returnPoint})=>[anchor,returnPoint])};
}
