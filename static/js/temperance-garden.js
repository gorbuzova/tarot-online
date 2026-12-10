import * as T from '../vendor/three/three.module.min.js';

export const mix=T.MathUtils.lerp;
export const ease=T.MathUtils.smoothstep;
export const wetAt=13.72;
export const tiltStart=12.54;
export function seed(i){
  const n=Math.sin(i*72.137+3.47)*43923.33;
  return n-Math.floor(n);
}

export const channelSpecs=[
  {nodes:[[0,1.08],[0,-1.0],[-.65,-4.06],[.24,-7.06],[.0,-11.05],[1.00,-15.08],[.26,-22.51]],width:.72,start:wetAt,end:18.85},
  {nodes:[[-.13,-2.62],[-2.23,-4.16],[-4.82,-5.24],[-6.43,-8.22],[-7.36,-12.80]],width:.36,start:14.66,end:17.63},
  {nodes:[[-.29,-3.19],[1.90,-4.10],[4.12,-6.47],[6.62,-8.17],[8.49,-11.55]],width:.39,start:14.89,end:18.32},
  {nodes:[[-.16,-8.72],[-2.32,-10.07],[-5.21,-13.02],[-5.94,-16.37],[-8.75,-19.30]],width:.40,start:16.49,end:19.45},
  {nodes:[[.01,-10.63],[2.98,-12.62],[4.38,-15.81],[6.60,-17.29],[8.46,-20.47]],width:.39,start:17.03,end:19.70},
  {nodes:[[.95,-15.02],[-1.60,-17.18],[-3.16,-19.10],[-3.23,-23.95]],width:.31,start:17.81,end:20.10},
  {nodes:[[-4.82,-5.24],[-6.4,-5.07],[-8.1,-6.35],[-9.7,-9.25]],width:.23,start:16.24,end:18.43},
  {nodes:[[4.12,-6.47],[5.66,-5.58],[7.81,-5.73],[9.46,-7.99]],width:.24,start:16.49,end:18.66},
];

export function channels(){
  return channelSpecs.map(spec=>({...spec,path:new T.CatmullRomCurve3(
    spec.nodes.map(([x,z])=>new T.Vector3(x,.07,z)))}));
}

function vesselProfile(points,detail){
  return new T.LatheGeometry(points.map(v=>new T.Vector2(...v)),detail);
}
export function makeGarden(world,keep,compact){
  function mesh(parent,g,m,x=0,y=0,z=0){
    const object=new T.Mesh(g,m);
    object.position.set(x,y,z);
    parent.add(object);
    return object;
  }
  const clay=keep(new T.MeshStandardMaterial({color:0xb97555,roughness:.71,
    emissive:0x824430,emissiveIntensity:.21}));
  const inside=keep(new T.MeshStandardMaterial({color:0xd9a278,roughness:.64,
    emissive:0x8a5a43,emissiveIntensity:.18}));
  const bronze=keep(new T.MeshStandardMaterial({color:0xd39b59,metalness:.37,roughness:.43,
    emissive:0x82511d,emissiveIntensity:.22}));
  const dark=keep(new T.MeshStandardMaterial({color:0x78505a,roughness:.83}));
  const lightStone=keep(new T.MeshStandardMaterial({color:0xc29781,roughness:.84}));
  const floor=keep(new T.ShaderMaterial({
    uniforms:{moisture:{value:0}},
    vertexShader:`varying vec3 wp;void main(){wp=(modelMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`,
    fragmentShader:`uniform float moisture; varying vec3 wp;
      float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      void main(){
        vec2 q=wp.xz*1.04,c=floor(q); vec2 f=fract(q);
        float near=9.,second=9.;
        for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
          vec2 off=vec2(float(i),float(j)), id=c+off;
          vec2 pt=off+vec2(hash(id),hash(id+17.1))*.79+.07-f;
          float d=dot(pt,pt);second=min(max(near,d),second);near=min(near,d);
        }
        float crack=1.-smoothstep(.007,.031,second-near);
        float mottled=(.5+.5*sin(wp.x*.37+sin(wp.z*.51)*1.8))*.27+hash(c)*.16;
        float distanceFromCreek=abs(wp.x-.43*sin(wp.z*.65));
        float wet=(1.-smoothstep(.3,8.8,distanceFromCreek))*moisture
          *(1.-smoothstep(1.0,4.0,wp.z))*smoothstep(-26.,-17.,wp.z);
        vec3 dry=mix(vec3(.39,.247,.24),vec3(.69,.49,.35),mottled);
        vec3 moss=mix(vec3(.20,.34,.23),vec3(.33,.46,.24),mottled);
        float farFog=smoothstep(22.,71.,distance(cameraPosition,wp));
        gl_FragColor=vec4(mix(mix(dry,moss,wet*.88)*(1.-crack*(.47-wet*.25)),vec3(.41,.34,.43),farFog),1.);
      }`
  }));
  const bed=mesh(world,keep(new T.PlaneGeometry(165,165)),floor,0,-.045,-19);
  bed.rotation.x=-Math.PI/2;
  const skyMat=keep(new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms:{warmth:{value:0}},
    vertexShader:`varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 ray;uniform float warmth;
      void main(){vec3 d=normalize(ray);float h=abs(d.y);
      float band=sin(d.y*39.+sin(d.x*7.)*1.90+d.z*.4)*.5+.5;
      float glow=pow(max(0.,dot(d,normalize(vec3(-.44,.22,-.95)))),5.);
      vec3 color=mix(vec3(.36,.29,.39),vec3(.11,.19,.32),smoothstep(.0,.68,h));
      color+=glow*(vec3(.23,.12,.08)+warmth*vec3(.23,.18,.07));
      color+=vec3(.065,.039,.037)*pow(band,5.)*exp(-h*4.);
      gl_FragColor=vec4(color,1.);}`
  }));
  const sky=mesh(world,keep(new T.SphereGeometry(110,36,22)),skyMat);
  sky.renderOrder=-100;

  const bowlGeo=keep(vesselProfile([[0,-.65],[.63,-.65],[.74,-.59],[.83,-.44],[1.06,-.34],
    [1.29,-.21],[1.58,-.02],[1.88,.21],[2.11,.48],[2.29,.70],[2.31,.82],
    [2.26,.91],[2.15,.88],[2.15,.72],[2.02,.52],[1.79,.21],[1.44,.00],[1.05,-.21],[0,-.32]],compact?50:84));
  const pedestal=keep(vesselProfile([[0,0],[1.55,0],[1.56,.18],[1.43,.30],[1.31,.35],
    [1.23,.56],[1.0,.62],[1.01,1.22],[.79,1.4],[.59,2.4],[.74,2.69],
    [.99,2.81],[.97,3.0],[.73,3.11],[0,3.11]],compact?34:52));
  const bandGeo=keep(new T.TorusGeometry(2.26,.074,7,compact?52:80));
  const footBand=keep(new T.TorusGeometry(.90,.041,6,40));
  const jewel=keep(new T.OctahedronGeometry(.15));
  const surface=keep(new T.CircleGeometry(1,compact?36:60));
  const surfaceMat=keep(new T.ShaderMaterial({
    uniforms:{time:{value:0}},
    side:T.DoubleSide,
    vertexShader:'varying vec2 p;void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 p;uniform float time;
      void main(){
        float r=length(p);
        float waves=sin(r*31.-time*6.+sin(p.x*11.+time*2.)*.43)*.5+.5;
        float ripples=pow(waves,9.)*.45;
        float reflection=1.-smoothstep(.0,.39,abs(p.x+.24+sin(p.y*11.+time*3.)*.075));
        float rim=smoothstep(.86,.99,r)*.27;
        vec3 hue=mix(vec3(.076,.48,.58),vec3(.17,.64,.67),1.-r);
        gl_FragColor=vec4(hue+vec3(.41,.44,.37)*(ripples+reflection*.57+rim),1.);
      }`
  }));
  const bowls=[-1,1].map((side,i)=>{
    const x=side*4.43,z=2.69;
    mesh(world,pedestal,clay,x,0,z);
    mesh(world,footBand,bronze,x,2.84,z).rotation.x=Math.PI/2;
    const bowl=new T.Group();
    bowl.position.set(x,3.72-i*.19,z);
    world.add(bowl);
    mesh(bowl,bowlGeo,inside);
    mesh(bowl,bandGeo,bronze,0,.83,0).rotation.x=Math.PI/2;
    mesh(bowl,keep(new T.TorusGeometry(1.94,.044,6,64)),bronze,0,.26,0).rotation.x=Math.PI/2;
    for(let k=0;k<16;k++){
      const a=k/16*Math.PI*2;
      const stone=mesh(bowl,jewel,k%2===0?dark:bronze,2.04*Math.cos(a),.40,2.04*Math.sin(a));
      stone.scale.set(.79,1.12,.62);
      stone.rotation.y=-a;
    }
    const pool=mesh(bowl,surface,surfaceMat);
    pool.rotation.x=-Math.PI/2;
    return {bowl,pool};
  });

  // Ruined irrigation terraces anchor the scene and leave the branching channels open.
  const rock=keep(new T.DodecahedronGeometry(1,0));
  const dummy=new T.Object3D();
  const stones=new T.InstancedMesh(rock,lightStone,compact?64:109);
  for(let i=0;i<stones.count;i++){
    const side=i%2===0?-1:1, x=side*(10.8+seed(i*13)*11),z=5-seed(i*7+1)*45;
    dummy.position.set(x,-.11,z);
    dummy.rotation.set(seed(i*9),seed(i)*6,seed(i*23));
    dummy.scale.set(.33+seed(i*7)*2.8,.24+seed(i*3+12)*1.65,.43+seed(i)*2.0);
    dummy.updateMatrix();
    stones.setMatrixAt(i,dummy.matrix);
    stones.setColorAt(i,new T.Color(0xffffff).lerp(new T.Color(0x775769),seed(i+77)*.63));
  }
  world.add(stones);
  for(const side of [-1,1]){
    for(let i=0;i<7;i++){
      const x=side*(11.2+seed(i*17)*.72),z=2.68-i*4.7;
      const height=.98+seed(i*5+19)*2.6;
      mesh(world,keep(new T.CylinderGeometry(.42,.55,height,9)),clay,x,height/2,z);
      mesh(world,keep(new T.CylinderGeometry(.64,.60,.21,9)),bronze,x,height-.03,z);
    }
  }

  const sun=new T.DirectionalLight(0xffcd9a,2.75);
  const fill=new T.HemisphereLight(0xbbd8fa,0xb87c6c,2.30);
  const edge=new T.DirectionalLight(0xffe6bc,1.82);
  sun.position.set(-9,12,8);
  edge.position.set(1,9,-14);
  world.add(sun,fill,edge);
  const lip=new T.Vector3();
  return {
    update(t){
      const balance=ease(t,tiltStart,14.18);
      surfaceMat.uniforms.time.value=t;
      bowls[0].bowl.rotation.set(-.05-.07*balance,0,mix(.27,-.23,balance));
      bowls[1].bowl.rotation.set(-.12-.06*balance,0,mix(-.11,.24,balance));
      bowls.forEach(({bowl,pool},i)=>{
        const level=i===0?mix(.755,.55,balance):mix(-.242,.55,balance);
        const radius=i===0?mix(2.16,1.91,balance):mix(.79,1.91,balance);
        pool.position.y=level;
        pool.scale.set(radius,radius,1);
        bowl.updateMatrix();
      });
      const life=ease(t,14.5,20.36);
      floor.uniforms.moisture.value=life;
      skyMat.uniforms.warmth.value=life;
      edge.intensity=1.82+life*1.08;
    },
    lip(i,a,out){
      lip.set(2.21*Math.cos(a),.78,2.21*Math.sin(a));
      return out.copy(lip).applyMatrix4(bowls[i].bowl.matrix);
    }
  };
}
