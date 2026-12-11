import * as T from '../vendor/three/three.module.min.js';

export const ease=T.MathUtils.smoothstep;
export const settle=15.15;
export const road=new T.CatmullRomCurve3([
  [0,0,-38],[0,0,-23],[.08,.12,-7],[.32,.37,4],[1.55,.59,12],[5.50,.86,18],
  [13,1.08,22],[23,1.53,23.9],[36,2.38,24],[48,3.35,24],[71,5.25,24.5],[98,7.77,27.2],[132,9.3,32],
].map(v=>new T.Vector3(...v)));
export const roadLength=road.getLength();
export const seed=i=>{const x=Math.sin(i*53.176+6.283)*21731.476;return x-Math.floor(x);};
export function roadSample(distance,point,tangent){
  const u=T.MathUtils.clamp(distance/roadLength,0,1);
  road.getPointAt(u,point);
  road.getTangentAt(u,tangent);
}

export function makeHighway(world,keep,compact){
  const skyMat=keep(new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    vertexShader:'varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec3 ray;void main(){
      vec3 d=normalize(ray);float zenith=smoothstep(.02,.84,d.y);
      float haze=exp(-abs(d.y)*4.2);
      float sun=pow(max(0.,dot(d,normalize(vec3(.69,.24,.68)))),9.);
      vec3 color=mix(vec3(.31,.43,.58),vec3(.07,.16,.34),zenith);
      color+=haze*vec3(.12,.17,.19)+sun*vec3(.32,.23,.13);
      gl_FragColor=vec4(color,1.);}`
  }));
  const sky=new T.Mesh(keep(new T.SphereGeometry(139,36,22)),skyMat);
  sky.renderOrder=-100;
  world.add(sky);
  const surface=keep(new T.ShaderMaterial({
    vertexShader:'varying vec2 p;void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 p;void main(){
      float edge=abs(p.x-.5)*2.;
      vec2 tile=vec2(p.x*7.,p.y*.84);
      tile.x+=mod(floor(tile.y),2.)*.5;
      float grain=fract(sin(dot(floor(tile),vec2(12.9898,78.233)))*43758.5453);
      float seam=smoothstep(.43,.50,max(abs(fract(tile.x)-.5),abs(fract(tile.y)-.5)));
      float border=smoothstep(.82,.88,edge)*(1.-smoothstep(.93,.99,edge));
      vec3 color=mix(vec3(.27,.30,.40),vec3(.44,.48,.56),grain*.69);
      gl_FragColor=vec4(color*(1.-seam*.36)+border*vec3(.23,.18,.12),1.);}`
  }));
  const rock=keep(new T.MeshStandardMaterial({color:0x51637e,vertexColors:true,roughness:.88,
    emissive:0x243b59,emissiveIntensity:.39,side:T.DoubleSide}));
  const tint=new T.Color();
  const center=new T.Vector3(),forward=new T.Vector3();
  const steps=compact?165:225,positions=[],uv=[],tri=[],wall=[],rgb=[],wallIndex=[];
  for(let i=0;i<=steps;i++){
    const d=i/steps*roadLength;
    roadSample(d,center,forward);
    const half=3.12+.18*Math.sin(i*.27);
    for(const sign of [-1,1]){
      const x=center.x+sign*forward.z*half,z=center.z-sign*forward.x*half;
      positions.push(x,center.y,z);
      uv.push((sign+1)*.5,d);
      for(let j=0;j<3;j++){
        const spread=j===0?0:sign*(.44+seed(i*3+j)*1.62)*j;
        wall.push(x+forward.z*spread,center.y-[.035,2.11,9.12][j]-seed(i*11+j)*j,z-forward.x*spread);
        tint.setHex([0xafb9c9,0x65768f,0x344864][j]).multiplyScalar(.69+seed(i*5+j)*.31);
        rgb.push(tint.r,tint.g,tint.b);
      }
    }
    if(i===steps) continue;
    const a=i*2,b=i*6;
    tri.push(a,a+2,a+1,a+1,a+2,a+3);
    for(const k of [0,1,3,4]) wallIndex.push(b+k,b+k+1,b+k+6,b+k+1,b+k+7,b+k+6);
  }
  function geometry(p,indices){
    const g=keep(new T.BufferGeometry());
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));
    g.setIndex(indices);g.computeVertexNormals();
    return g;
  }
  const deck=geometry(positions,tri);
  deck.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  surface.side=T.DoubleSide;
  const sides=geometry(wall,wallIndex);
  sides.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  world.add(new T.Mesh(deck,surface),new T.Mesh(sides,rock));
  const boulder=keep(new T.DodecahedronGeometry(1,0));
  const cragMat=keep(new T.MeshStandardMaterial({color:0x657693,roughness:.81,emissive:0x253d60,emissiveIntensity:.45}));
  for(let i=0;i<(compact?29:48);i++){
    const ledge=i<16;
    const row=new T.Mesh(boulder,cragMat);
    const x=ledge?9.8+seed(i*13)*11:seed(i*9+3)*120-60;
    const z=ledge?-1+seed(i*5+23)*14:-67+seed(i*2+9)*106;
    row.position.set(x,ledge?-1.35:-10.9-seed(i)*4,z);
    row.scale.set((ledge?2.2:3.3)+seed(i*4)*4,(ledge?5.8:3.4)+seed(i*7+9)*(ledge?9.8:12),2.1+seed(i*11)*4.9);
    row.rotation.set(.28*(seed(i+4)-.5),seed(i*19)*6.1,.38*(seed(i+23)-.5));
    world.add(row);
  }
  const canvas=document.createElement('canvas');
  canvas.width=256;canvas.height=128;
  const ctx=canvas.getContext('2d');
  for(let i=0;i<32;i++){
    const x=57+seed(i*5)*145,y=37+seed(i*8+23)*52,r=13+seed(i*21+83)*39;
    const grad=ctx.createRadialGradient(x,y,0,x,y,r);
    grad.addColorStop(0,'rgba(239,248,255,.92)');
    grad.addColorStop(.46,'rgba(197,218,238,.64)');
    grad.addColorStop(1,'rgba(144,178,211,0)');
    ctx.fillStyle=grad;ctx.fillRect(x-r,y-r,r*2,r*2);
  }
  const tex=keep(new T.CanvasTexture(canvas));
  tex.colorSpace=T.SRGBColorSpace;
  const geo=keep(new T.PlaneGeometry(1,1));
  const cloudMat=keep(new T.MeshBasicMaterial({map:tex,color:0xdfecfc,transparent:true,opacity:.57,
    depthWrite:false,fog:false}));
  const clouds=Array.from({length:compact?35:57},(_,i)=>{
    const cloud=new T.Mesh(geo,cloudMat);
    const x=seed(i*13+1)*120-54,y=-6-seed(i*8+9)*13,z=seed(i*11+57)*123-62;
    cloud.position.set(x,y,z);
    const w=17+seed(i*17)*27;
    cloud.scale.set(w,.42*w,1);
    world.add(cloud);
    return {cloud,x};
  });
  const key=new T.DirectionalLight(0xffdfb0,2.68),rim=new T.DirectionalLight(0x9ad4ff,2.44);
  key.position.set(13,13,9);
  rim.position.set(-11,7,-9);
  world.add(key,rim,new T.HemisphereLight(0xc8ddff,0x6a728b,2.15));
  return (t,camera)=>{
    for(const {cloud,x} of clouds){
      cloud.position.x=x+t*.67;
      cloud.quaternion.copy(camera.quaternion);
    }
  };
}
