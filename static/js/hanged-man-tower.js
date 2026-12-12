import * as T from '../vendor/three/three.module.min.js';

export const point = (r, y, angle) => new T.Vector3(r * Math.cos(angle), y, r * Math.sin(angle));
export const windowAngle = 1.28;
const ease = T.MathUtils.smoothstep;
const settle = t => ease(t, 13.20, 15.55);
const seed = i => {
  const x = Math.sin(i * 89.17 + .17) * 31798.12;
  return x - Math.floor(x);
};

export function makeReflectionTower(world, keep, compact) {
  const box = keep(new T.BoxGeometry(1, 1, 1));
  const stone = (color, roughness = .82) => keep(new T.MeshStandardMaterial({ color, roughness }));
  const pale = stone(0x688d9b), slate = stone(0x426174), dark = stone(0x304353);
  const brass = stone(0xb68b53, .42);
  brass.metalness = .46;
  const gold = keep(new T.MeshBasicMaterial({ color: 0xffc882 }));
  const blue = keep(new T.MeshBasicMaterial({ color: 0x86deec }));
  const exterior = keep(new T.ShaderMaterial({
    uniforms: { light: { value: new T.Color(0xffddb5) } },
    vertexShader: `varying vec2 p;
      void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 p;uniform vec3 light;
      void main(){float bands=sin(p.y*50.+sin(p.x*11.)*1.7);
      float halo=exp(-length((p-vec2(.55,.45))*vec2(1.7,1.))*3.);
      vec3 sky=mix(vec3(.29,.50,.61),light,smoothstep(.12,.67,p.y));
      float hill=.43+sin(p.x*19.)*.036+sin(p.x*33.+1.)*.016;
      float farHill=.49+sin(p.x*12.+.8)*.047+sin(p.x*26.)*.026;
      sky=mix(sky,vec3(.39,.47,.56),1.-smoothstep(farHill-.035,farHill+.017,p.y));
      sky=mix(sky,vec3(.24,.34,.45),1.-smoothstep(hill-.008,hill+.009,p.y));
      sky+=light*(1.-smoothstep(.046,.058,length(p-vec2(.55,.55))))*.45;
      gl_FragColor=vec4(sky+(halo*.19+bands*.025),1.);}`,
    side: T.DoubleSide,
  }));
  function part(parent, geometry, material, position) {
    const piece = new T.Mesh(geometry, material);
    piece.position.copy(position);
    parent.add(piece);
    return piece;
  }
  function block(parent, material, r, y, angle, width, height, depth) {
    const b = part(parent, box, material, point(r, y, angle));
    b.scale.set(depth, height, width);
    b.rotation.y = -angle;
    return b;
  }

  function lintel(parent, angle, base, halfWidth, height, accent) {
    for (const sign of [-1, 1]) {
      block(parent, pale, 11.53, base + height * .37, angle + sign * halfWidth, .48, height * .74, .79);
      block(parent, accent, 11.08, base + height * .37, angle + sign * halfWidth, .065, height * .74, .09);
    }
    for (let j = 0; j <= 12; j++) {
      const curve = j / 12 * Math.PI;
      const a = angle + Math.cos(curve) * halfWidth;
      const key = block(parent, pale, 11.55, base + height * .74 + Math.sin(curve) * height * .26, a, .51, .49, .85);
      key.rotateX(Math.PI / 2 - curve);
      block(parent, accent, 11.05, key.position.y, a, .34, .077, .08);
    }
    block(parent, pale, 11.6, base - .17, angle, halfWidth * 25, .35, 1.05);
  }

  function masonry(parent, reflected) {
    const bricks = [], columns = compact ? 44 : 60, courses = 20;
    for (let row = 0; row < courses; row++) {
      const y = .37 + row * .68;
      for (let col = 0; col < columns; col++) {
        const a = (col + (row % 2) * .5) / columns * Math.PI * 2 - Math.PI;
        const window = reflected && Math.abs(a - windowAngle) < .24 && y > 9.2 && y < 13.55;
        const slit = Math.abs(Math.sin((a+.5)*3)) < .105 && y > 5.2 && y < 9.7;
        if (!window && !slit) bricks.push([a,y]);
      }
    }
    const wall = new T.InstancedMesh(box, pale, bricks.length);
    const dummy = new T.Object3D(), tint = new T.Color();
    for (const [i, [a,y]] of bricks.entries()) {
      dummy.position.copy(point(11.9 + (seed(i+8)-.5)*.11, y, a));
      dummy.rotation.set(0, -a, 0);
      dummy.scale.set(.86 + seed(i+9)*.25, .645, 72 / columns);
      dummy.updateMatrix();
      wall.setMatrixAt(i, dummy.matrix);
      tint.setHSL(.52 + seed(i+11)*.035, .20 + seed(i+19)*.13, .45 + seed(i+2)*.33);
      wall.setColorAt(i,tint);
    }
    parent.add(wall);
    const rim = keep(new T.TorusGeometry(11.45, .16, 8, 80));
    for (const y of [.23, 3.64, 8.82, 13.70]) {
      part(parent, rim, slate, point(0,y,0)).rotation.x = Math.PI / 2;
    }
    for (let i=0;i<6;i++) {
      const a=i/6*Math.PI*2+.024;
      if(reflected && Math.abs(a-windowAngle)<.33) continue;
      block(parent, slate, 11.24, 6.15, a, .51, 12.3, .64);
      for(const y of [2.4,6.53,9.87,12.41]) block(parent,pale,11.02,y,a,.83,.26,.88);
    }
  }

  const trail = [];
  function staircase(parent, from, to, start, end, count, accent, reveal = false) {
    const stepAngle=(to-from)/count;
    const profile=new T.Shape();
    const corners=[[7.35,-stepAngle*.60],[11.25,-stepAngle*.60],[11.25,stepAngle*.60],[7.35,stepAngle*.60]];
    corners.forEach(([r,a],i)=>{
      const x=r*Math.cos(a), z=r*Math.sin(a);
      if(i===0) profile.moveTo(x,z);
      else profile.lineTo(x,z);
    });
    profile.closePath();
    const riser=(end-start)/count+.12;
    const geo=keep(new T.ExtrudeGeometry(profile,{depth:riser,bevelEnabled:true,
      bevelSize:.045,bevelThickness:.045,bevelSegments:1,curveSegments:1}));
    geo.rotateX(Math.PI/2);
    for(let i=0;i<count;i++){
      const a=from+(i+.5)*stepAngle,y=T.MathUtils.lerp(start,end,(i+1)/count);
      part(parent,geo,i%4===0?pale:slate,point(0,y,0)).rotation.y=-a;
      const support=block(parent, dark, 10.15, y-riser-.48, a, .53, 1.02, 2.45);
      support.rotateX(.27);
      block(parent, accent, 7.52,y+.055,a,.43,.061,.14);
      block(parent, pale, 7.4,y+.28,a,.24,.56,.27);
      if (reveal) {
        const glow = keep(new T.MeshBasicMaterial({color:0xffdf9c,
          transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:0}));
        const edge = block(parent,glow,9.30,y-riser*.43,a-stepAngle*.72,.094,.116,3.68);
        const guide = block(parent,glow,7.27,y-.13,a,.36,.15,.13);
        guide.renderOrder=2;
        edge.renderOrder=2;
        trail.push(glow);
      }
    }
    const railPath = new T.CatmullRomCurve3(Array.from({length:17},(_,i)=>
      point(7.46,T.MathUtils.lerp(start,end,i/16)+.56,T.MathUtils.lerp(from,to,i/16))));
    part(parent,keep(new T.TubeGeometry(railPath,compact?36:64,.065,6)),brass,point(0,0,0));
  }
  const real = new T.Group(), mirror = new T.Group();
  mirror.scale.y=-1;
  world.add(real,mirror);
  masonry(real,false);
  masonry(mirror,true);
  staircase(real,-2.36,.19,.24,7.77,29,blue);
  staircase(mirror,-2.36,.19,.24,7.77,29,blue);
  staircase(mirror,.17,windowAngle,7.77,10.38,15,gold,true);
  for(let i=0;i<6;i++){
    const a=windowAngle, y=10.16+i*.045;
    block(mirror, i%2?pale:slate, 9.9+i*.51,y,a,2.52,.38,.63);
  }
  lintel(mirror,windowAngle,10.05,.216,3.54,gold);
  const sky = part(mirror,keep(new T.PlaneGeometry(24,18)),exterior,point(20,11.0,windowAngle));
  sky.rotation.y=Math.PI/2-windowAngle;
  for(let i=0;i<7;i++){
    block(real,i===0||i===6?pale:dark,9.36,7.36+i*.51,.223,.61,.477,3.96);
  }
  for(const r of [7.6,11.01]) block(real,pale,r,8.85,.181,.69,3.28,.32);
  block(real,brass,9.34,9.20,.174,.21,.066,3.15);
  for(const y of [7.77,8.28,8.79]) block(real,slate,9.32,y,.192,.032,.076,3.2);

  const ambient=new T.HemisphereLight(0xb7e6ff,0x283860,2.7);
  world.add(ambient);
  const key=new T.DirectionalLight(0x89e2ff,2.6);
  key.position.set(1,8,2);
  world.add(key);
  const landingLight = new T.PointLight(0xb4e9ff,42,12,1.6);
  landingLight.position.copy(point(7.5,9.7,-.43));
  world.add(landingLight);
  const pool = new T.PointLight(0x83dff9,80,22,1.7);
  pool.position.set(2,2,-3);
  world.add(pool);
  const sunrise = new T.PointLight(0xffad5e,205,20,1.7);
  sunrise.position.copy(point(10,-10.9,windowAngle));
  world.add(sunrise);

  const waterMat=keep(new T.ShaderMaterial({
    side:T.DoubleSide,transparent:true,depthWrite:false,
    uniforms:{time:{value:0},calm:{value:0},strength:{value:1}},
    vertexShader:`varying vec3 p;void main(){p=(modelMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader:`varying vec3 p;uniform float time,calm,strength;
      void main(){
        float r=length(p.xz-vec2(2.,-1.6));
        float a=atan(p.z,p.x);
        float waves=sin(r*5.7-time*3.1+sin(a*6.)*.78);
        float crossing=sin(p.x*4.+p.z*2.+time*2.7)*sin(p.z*3.8-time*3.4);
        float crest=pow(.5+.5*waves,8.)*(.44+.56*(.5+.5*crossing));
        float sheen=pow(1.-abs(normalize(cameraPosition-p).y),2.);
        vec3 color=mix(vec3(.025,.16,.24),vec3(.32,.79,.97),crest*(.83-.62*calm));
        color+=sheen*vec3(.067,.17,.19);
        float ring=pow(.5+.5*sin(r*2.-time*2.7),19.)*(1.-calm);
        float radius=length(p.xz-vec2(6.7,3.1));
        float waveAge=max(0.,time-14.15);
        float answer=exp(-pow((radius-2.65*waveAge)*3.2,2.))
          *smoothstep(14.15,14.38,time)*(1.-smoothstep(15.5,16.4,time));
        color+=answer*vec3(.16,.45,.54);
        crest+=answer*.62;
        color+=ring*vec3(.12,.37,.45);
        gl_FragColor=vec4(color,strength*(.64-.48*calm+crest*.21*(1.-calm)+sheen*.11+ring*.13));
      }`,
  }));
  const water=part(world,keep(new T.CircleGeometry(11.66,84)),waterMat,point(0,0,0));
  water.rotation.x=-Math.PI/2;
  water.renderOrder=3;

  const count=compact?172:340;
  const surface=keep(new T.BufferGeometry());
  const coords=new T.Float32BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage);
  surface.setAttribute('position',coords);
  const rippleMat=keep(new T.PointsMaterial({color:0xb1eeff, size:.077, transparent:true,
    depthWrite:false,blending:T.AdditiveBlending}));
  const spray=new T.Points(surface,rippleMat);
  spray.frustumCulled=false;
  spray.renderOrder=4;
  world.add(spray);
  function sample(i,t,out){
    const a=seed(i*13+2)*Math.PI*2 + .16*t;
    const lift=ease(t,23.15,25.64);
    const radius=1.35+(i%5)*1.47+.50*Math.sin(a*4+t*2)+seed(i+15)*.59;
    const targetAngle=windowAngle+Math.cos(a)*.15;
    const targetRadius=12.1+seed(i*19)*2.7;
    flight.set(targetRadius*Math.cos(targetAngle),-11.86+Math.sin(a)*1.28,targetRadius*Math.sin(targetAngle));
    return out.set(radius*Math.cos(a),-.035,radius*Math.sin(a)).lerp(flight,lift);
  }
  const position=new T.Vector3(),flight=new T.Vector3();
  return {
    count,sample,release:i=>25.03+seed(i*17+2)*.59,
    resize(height){rippleMat.size=height<580?.11:.087;},
    update(t){
      for (const [i, glow] of trail.entries()) {
        const elapsed=t-(15.35+i*.12);
        const illuminated=ease(elapsed,0,.24);
        const shimmer=(1-ease(elapsed,.21,.82))*illuminated;
        glow.opacity=.46*illuminated+.49*shimmer;
      }
      waterMat.uniforms.time.value=t;
      waterMat.uniforms.calm.value=settle(t);
      waterMat.uniforms.strength.value=1-ease(t,18.3,20.1)*.86;
      rippleMat.opacity=(.28+.58*ease(t,23,25))*(1-ease(t,25.1,26.0));
      for(let i=0;i<count;i++){
        sample(i,t,position);
        coords.setXYZ(i,position.x,position.y,position.z);
      }
      coords.needsUpdate=true;
    },
  };
}
