import * as T from '../vendor/three/three.module.min.js';

const smooth = T.MathUtils.smoothstep;
export const CENTER_Y = 4.65;
const LOCK_ANGLE = 2.71;
export const IMPACTS = [11.78, 13.72, 15.18];

export function keyAngle(t) {
  const turn = smooth(t, 10.77, 11.48) * 1.10 + smooth(t, 12.63, 13.37) * 1.02;
  const struggle = smooth(t, 14.54, 15.18) * (1 - smooth(t, 15.19, 15.44));
  const shudder = smooth(t, 15.19, 15.29) * (1 - smooth(t, 15.32, 15.77));
  return .10 + turn + ((LOCK_ANGLE-2.22) * struggle - .09 * shudder)
    - 1.00 * smooth(t, 16.23, 17.50) - 1.12 * smooth(t, 17.74, 19.12);
}

export function makeKey(world, keep, compact) {
  const key = new T.Group();
  world.add(key);
  const gold = keep(new T.MeshStandardMaterial({color:0xf8b947, metalness:.36, roughness:.30, emissive:0xa6530d, emissiveIntensity:.23}));
  const bright = keep(new T.MeshStandardMaterial({color:0xffd787, metalness:.38, roughness:.29,
    emissive:0x9d3e09, emissiveIntensity:.23}));
  const patina = keep(new T.MeshStandardMaterial({color:0x874329, metalness:.39, roughness:.42}));
  const enamel = keep(new T.MeshStandardMaterial({color:0x40274f, metalness:.28, roughness:.3}));
  const gem = keep(new T.MeshStandardMaterial({color:0xfed48d, metalness:.27, roughness:.21,
    emissive:0xffa43e, emissiveIntensity:.40}));

  function add(geometry, material, x=0, y=0, z=0) {
    const mesh = new T.Mesh(keep(geometry), material);
    mesh.position.set(x,y,z);
    key.add(mesh);
    return mesh;
  }

  // The pierced bow has a forged, scalloped outline and a real hole through both faces.
  function contour(shape, radius, scallop) {
    const n = compact ? 48 : 72;
    for (let i=0; i<=n; i++) {
      const a=i/n*Math.PI*2;
      const r=radius+scallop*Math.cos(a*4);
      const x=Math.cos(a)*r, y=Math.sin(a)*r;
      if (i===0) shape.moveTo(x,y);
      else shape.lineTo(x,y);
    }
    shape.closePath();
  }
  const bow=new T.Shape(), hole=new T.Path();
  contour(bow,1.08,.12);
  contour(hole,.66,.075);
  bow.holes.push(hole);
  const bevel={steps:1,depth:.29,bevelEnabled:true,bevelThickness:.085,bevelSize:.082,bevelSegments:3};
  add(new T.ExtrudeGeometry(bow,bevel),gold,-1.73,0,-.145).scale.y=1.10;
  for (const z of [-.247,.247]) {
    const inlay=add(new T.TorusGeometry(.92,.032,6,compact?36:64),patina,-1.73,0,z);
    inlay.scale.y=1.10;
    for (let i=0;i<8;i++) {
      const a=i*Math.PI/4;
      add(new T.OctahedronGeometry(i%2===0?.12:.082), i%2===0?gem:enamel,
        -1.73+.96*Math.cos(a),1.05*Math.sin(a),z);
    }
  }

  const shaft=add(new T.LatheGeometry([
    [0,-1.01],[.21,-.94],[.30,-.85],[.30,-.65],[.23,-.52],[.20,-.26],
    [.20,1.79],[.30,1.95],[.30,2.14],[.24,2.23],[.25,2.84],[.16,3.04],[0,3.10],
  ].map(([x,y])=>new T.Vector2(x,y)),24),gold);
  shaft.rotation.z=-Math.PI/2;
  for (const x of [-.84,-.64,-.33,1.82,2.14,2.83]) {
    add(new T.TorusGeometry(.245,.063,8,24),bright,x).rotation.y=Math.PI/2;
  }
  const tooth=new T.Shape();
  [[1.94,.04],[2.98,.04],[2.98,-.84],[2.66,-.84],[2.66,-.56],[2.44,-.56],
    [2.44,-.99],[2.13,-.99],[2.13,-.69],[1.94,-.69]].forEach(([x,y],i)=>{
    if(i===0) tooth.moveTo(x,y); else tooth.lineTo(x,y);
  });
  tooth.closePath();
  add(new T.ExtrudeGeometry(tooth,{...bevel,depth:.23,bevelSize:.045,bevelThickness:.05}),gold,0,0,-.115);
  for (const z of [-.169,.169]) {
    const stripe=add(new T.BoxGeometry(.83,.065,.028),bright,2.46,-.31,z);
    stripe.rotation.z=.02;
  }
  const tip=new T.PointLight(0xffa64b,12,8,2);
  tip.position.set(1.0,1.15,1.65);
  key.add(tip);

  const edge=new T.Vector3(2.98,-.54,.02);
  function pose(t) {
    const escape=smooth(t,19.29,20.75);
    key.position.set(.13*escape,CENTER_Y+.075*Math.sin((t-8.4)*2.1)+.46*escape,escape*1.35);
    key.rotation.set(.08*Math.sin(t*1.4),.15+.12*Math.sin(t*1.65)+.39*escape,keyAngle(t));
    key.updateMatrix();
  }
  return {
    contact(t,out){pose(t); return out.copy(edge).applyMatrix4(key.matrix);},
    update(t){
      pose(t);
      gem.emissiveIntensity=.36+IMPACTS.reduce((sum,at)=>sum+.9*Math.exp(-((t-at)**2)/.025),0);
      tip.intensity=10+16*smooth(t,16.9,19.5);
    }
  };
}
