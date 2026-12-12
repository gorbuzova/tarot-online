import * as T from '../vendor/three/three.module.min.js';

export const ease=T.MathUtils.smoothstep;
const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const seed=i=>{
  const n=Math.sin(i*53.313+6.11)*41758.55;
  return n-Math.floor(n);
};
const pageY=(x,z)=>1.78+.22*(1-Math.exp(-Math.abs(x)*2.65))+.12*(Math.abs(x)/1.70)**9+.045*z*z;
const moonArrival=t=>ease(t,13.07,15.10);
const beamSweep=t=>T.MathUtils.lerp(-1.75,1.58,ease(t,13.62,17.92));

export function makeMoonBook(world,keep,compact) {
  function mesh(parent,g,m,x=0,y=0,z=0){
    const object=new T.Mesh(g,m);
    object.position.set(x,y,z);
    parent.add(object);
    return object;
  }
  const material=(color,roughness=.76)=>keep(new T.MeshStandardMaterial({color,roughness}));
  const box=keep(new T.BoxGeometry(1,1,1)), orb=keep(new T.SphereGeometry(1,16,12));
  function block(parent,m,x,y,z,w,h,d){
    const object=mesh(parent,box,m,x,y,z);
    object.scale.set(w,h,d);
    return object;
  }
  function oval(parent,m,x,y,z,w,h,d){
    const object=mesh(parent,orb,m,x,y,z);
    object.scale.set(w,h,d);
    return object;
  }
  function lathe(profile,segments=32){
    return keep(new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),segments));
  }
  function tube(parent,m,points,r,segments=20){
    return mesh(parent,keep(new T.TubeGeometry(new T.CatmullRomCurve3(points),segments,r,7)),m);
  }
  const brass=material(0xa08259,.40), silver=material(0x899aa7,.53);
  brass.metalness=.54;
  const darkStone=material(0x1d2639), paleStone=material(0x9ca6a6), tile=material(0x344055);
  const relief=material(0x445263), wood=material(0x362739,.71);
  const leather=material(0x68434c,.63), pageEdges=material(0x967668,.78);
  const wall=material(0x273242), hem=material(0x555365);
  const emissive=keep(new T.MeshBasicMaterial({color:0xb1cff1}));

  const pillar=lathe([[.78,0],[.78,.23],[.68,.29],[.65,.43],[.50,.49],[.50,.58],
    [.43,.71],[.40,5.71],[.50,5.86],[.53,6.03],[.72,6.10],[.72,6.34]]);
  const flute=keep(new T.CylinderGeometry(.040,.058,4.91,8));
  for(const s of [-1,1]){
    const x=s*2.83,z=3.72;
    const body=s<0?darkStone:paleStone;
    mesh(world,pillar,body,x,0,z);
    block(world,body,x,.13,z,1.52,.24,1.60);
    block(world,body,x,6.12,z,1.50,.24,1.55);
    for(let i=0;i<16;i++){
      const a=i/16*Math.PI*2;
      mesh(world,flute,s<0?relief:tile,x+.405*Math.cos(a),3.14,z+.405*Math.sin(a));
    }
    for(const y of [.37,.65,5.79,6.05]){
      const ring=mesh(world,keep(new T.TorusGeometry(y===.37?.65:.48,.022,6,36)),brass,x,y,z);
      ring.rotation.x=Math.PI/2;
    }
  }

  block(world,tile,0,-.13,-1,29,.26,28);
  const slabs=new T.InstancedMesh(box,relief,192);
  const dummy=new T.Object3D(), tint=new T.Color();
  for(let i=0;i<slabs.count;i++){
    const row=Math.floor(i/12),col=i%12;
    dummy.position.set((col-5.5)*1.12+(row%2)*.32,.007,7.5-row*.91);
    dummy.scale.set(1.09,.025,.875);
    dummy.updateMatrix();
    slabs.setMatrixAt(i,dummy.matrix);
    tint.setHSL(.56+seed(i)*.07,.23,.49+seed(i+2)*.33);
    slabs.setColorAt(i,tint);
  }
  world.add(slabs);
  for(const s of [-1,1]){
    block(world,wall,s*5.45,3.8,-4.76,8.35,7.66,.47);
    block(world,wall,s*7.5,3.8,1,.50,7.62,11.06);
    for(let i=0;i<6;i++) block(world,relief,s*(1.60+i*1.10),.69,-4.48,.67,1.34,.32);
    block(world,relief,s*1.37,2.52,-4.54,.35,5.03,.44);
    block(world,brass,s*1.19,2.84,-4.46,.050,4.89,.11);
  }
  block(world,wall,0,.79,-4.76,3.1,1.59,.48);
  for(let j=0;j<=16;j++){
    const a=j/16*Math.PI;
    const voussoir=block(world,j%2?relief:silver,1.37*Math.cos(a),5.0+1.374*Math.sin(a),-4.60,.39,.39,.54);
    voussoir.rotation.z=a;
  }
  for(const x of [-.70,0,.70]) block(world,wall,x,3.88,-4.88,.11,4.48,.19);
  block(world,wall,0,3.47,-4.88,2.52,.14,.22);
  const night=keep(new T.MeshBasicMaterial({color:0x182744}));
  block(world,night,0,4.48,-6.8,8.4,8.8,.10);
  const moon=mesh(world,keep(new T.CircleGeometry(.82,60)),emissive,0,5.30,-6.68);
  moon.scale.x=.93;
  const curtainGeo=keep(new T.PlaneGeometry(5.2,5.8,38,25));
  const curtainVertices=curtainGeo.getAttribute('position');
  for(let i=0;i<curtainVertices.count;i++){
    const x=curtainVertices.getX(i), y=curtainVertices.getY(i);
    curtainVertices.setXYZ(i,x,y-.22*Math.sin(x*1.1),Math.sin(x*8.6)*(.11+.12*(2.9-y)/5.8));
  }
  curtainGeo.computeVertexNormals();
  hem.side=T.DoubleSide;
  for(const s of [-1,1]) mesh(world,curtainGeo,hem,s*4.25,4.28,-4.30);

  block(world,wood,0,1.58,-.06,5.12,.25,2.68);
  block(world,leather,0,1.451,-.05,4.94,.104,2.58);
  for(const s of [-1,1]){
    for(const z of [-1.03,1.04]){
      block(world,wood,s*2.11,.70,z,.36,1.42,.39);
      block(world,brass,s*2.11,1.29,z,.37,.069,.40);
    }
    block(world,brass,s*2.50,1.65,-.06,.044,.035,2.56);
  }
  block(world,leather,0,1.743,0,3.51,.100,2.22);
  block(world,brass,0,1.751,1.095,3.45,.044,.032);

  const pageMat=keep(new T.ShaderMaterial({
    side:T.DoubleSide,
    uniforms:{warm:{value:1},moon:{value:0},beam:{value:-1.75}},
    vertexShader:`varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 p;uniform float warm,moon,beam;
    float disk(vec2 d,float r){return 1.-smoothstep(r-.008,r+.006,length(d));}
    void main(){
      vec2 q=p.xz-vec2(.79,.01);
      float fleck=fract(sin(dot(floor(p.xz*210.),vec2(12.9898,78.233)))*43758.55);
      float gutter=1.-exp(-abs(p.x)*12.);
      float stripe=exp(-pow((p.x-beam+.27*p.z)*2.53,2.));
      float sideLight=exp(-length((p.xz-vec2(-1.2,-.44))*.79));
      vec3 paper=mix(vec3(.104,.145,.217),vec3(.25,.36,.53),moon*.66+stripe*moon*.32);
      paper+=warm*sideLight*vec3(.65,.39,.21)+stripe*moon*vec3(.29,.34,.39);
      paper*=.79+gutter*.21;
      paper+=vec3(.056*(fleck-.5));
      float orbit=(1.-smoothstep(.006,.013,abs(length(q)-.52)))*.48;
      orbit+=(1.-smoothstep(.004,.012,abs(length(q)-.65)))*.35;
      float phases=0.;
      for(int i=0;i<8;i++){
        float f=float(i);
        float a=f*.785398-.785398;
        vec2 d=q-vec2(cos(a),sin(a))*.52;
        float glyph=disk(d,.093);
        float shadow=1.-disk(d+vec2(.108*cos(f*.785398),0.),.095);
        float outline=(1.-smoothstep(.003,.010,abs(length(d)-.093)))*.45;
        phases=max(phases,max(outline,glyph*mix(shadow,1.,1.-smoothstep(0.,2.,abs(f-4.)))));
      }
      paper=mix(paper,vec3(.095,.087,.15),max(orbit,phases)*(.68+.24*warm));
      float border=(1.-smoothstep(.003,.012,abs(abs(p.z)-.985)))*.25;
      paper=mix(paper,vec3(.11,.12,.19),border);
      gl_FragColor=vec4(paper,1.);
    }`
  }));
  function pages(side,under){
    const rows=21,cols=30,positions=[],indices=[];
    for(let row=0;row<=rows;row++){
      const z=2.06*(row/rows-.5);
      for(let col=0;col<=cols;col++){
        const x=side*1.72*col/cols;
        positions.push(x,pageY(x,z)-(under?.093:0),z);
        if(row<rows&&col<cols){
          const j=row*(cols+1)+col;
          indices.push(j,j+1,j+cols+1,j+1,j+cols+2,j+cols+1);
        }
      }
    }
    const geo=keep(new T.BufferGeometry());
    geo.setIndex(indices);
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geo.computeVertexNormals();
    mesh(world,geo,under?pageEdges:pageMat);
  }
  pageEdges.side=T.DoubleSide;
  for(const s of [-1,1]){
    pages(s,true);
    pages(s,false);
    for(let layer=1;layer<=6;layer++){
      const paper=layer%2?silver:pageEdges;
      const coords=Array.from({length:14},(_,i)=>{
        const x=s*1.72*i/13,z=1.032+.006*Math.sin(i+layer);
        return v(x,pageY(x,z)-layer*.016,z);
      });
      tube(world,paper,coords,.008,24);
    }
  }

  const herbs=[material(0x79784e,.92),material(0x9c884d,.90),material(0x867593,.88)];
  for(let i=0;i<9;i++){
    const x=1.90+i*.062,z=.26+(seed(i+4)-.5)*.51;
    const end=v(x+.31+seed(i)*.21,1.78,z+.47+seed(i+7)*.23);
    const start=v(x-.11,1.75,z-.20);
    tube(world,herbs[1],[start,start.clone().lerp(end,.58).add(v(0,.02,0)),end],.012,10);
    for(let j=1;j<=6;j++){
      const origin=start.clone().lerp(end,.25+j*.115);
      const blade=oval(world,herbs[i%3],origin.x+(j%2?.052:-.052),origin.y,origin.z,.068,.018,.024);
      blade.rotation.y=-.51+j*.13;
    }
  }
  const wax=material(0xdac29a,.83);
  const cx=-2.08,cz=-.38;
  mesh(world,lathe([[.27,0],[.28,.045],[.20,.09],[.20,.16],[.09,.19]]),brass,cx,1.705,cz);
  mesh(world,lathe([[.122,0],[.151,.04],[.145,.53],[.13,.61],[.123,.615],[.095,.57],[0,.57]]),wax,cx,1.83,cz);
  oval(world,wax,cx+.132,2.16,cz+.041,.042,.20,.030);
  oval(world,wax,cx-.103,2.29,cz+.103,.032,.11,.031);
  mesh(world,keep(new T.CylinderGeometry(.014,.019,.106,9)),wood,cx,2.44,cz);
  const flameGeo=lathe([[0,0],[.056,.038],[.105,.12],[.095,.23],[.057,.37],[.017,.50],[0,.55]],20);
  const amber=keep(new T.MeshBasicMaterial({color:0xff9b32}));
  const flameCore=keep(new T.MeshBasicMaterial({color:0xffedb5}));
  const flame=mesh(world,flameGeo,amber,cx,2.46,cz);
  const core=mesh(flame,flameGeo,flameCore,0,.02,.016);
  core.scale.set(.55,.69,.56);

  const ambient=new T.HemisphereLight(0x9ab8e5,0x353351,1.64);
  const sideLight=new T.DirectionalLight(0x82a8dc,1.31);
  sideLight.position.set(1,5,4);
  const candle=new T.PointLight(0xff9b54,17,7,1.48);
  candle.position.set(cx,2.78,cz);
  const moonLight=new T.PointLight(0xa3c9ff,0,12,1.43);
  moonLight.position.set(-1.58,3.42,-.19);
  const forecourt=new T.DirectionalLight(0xa6bddd,1.06);
  forecourt.position.set(2,4,9);
  world.add(ambient,sideLight,forecourt,candle,moonLight);
  const beamGeo=keep(new T.CylinderGeometry(.10,.74,1,35,1,true));
  const beamMat=keep(new T.ShaderMaterial({
    uniforms:{strength:{value:0}},transparent:true,depthWrite:false,
    side:T.DoubleSide,blending:T.AdditiveBlending,
    vertexShader:`varying vec2 p;void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;uniform float strength;
    void main(){float v=sin(p.y*3.14159);
      float dust=.52+.48*sin(p.x*57.+p.y*17.);
      gl_FragColor=vec4(.45,.65,.95,strength*v*(.05+.037*dust));}`,
  }));
  const lunarBeam=mesh(world,beamGeo,beamMat);
  const source=v(0,5.78,-4.55),fall=v(),direction=v(),axis=v(0,1,0);

  // The paths trace a key: a circular bow on the moon chart, a long stem and two teeth.
  const keyPaths=[
    Array.from({length:17},(_,i)=>[.79+.65*Math.cos(i/16*Math.PI*2),.010+.65*Math.sin(i/16*Math.PI*2)]),
    [[.14,.010],[-.16,.010],[-.53,.010],[-.88,.010],[-1.40,.010]],
    [[-1.40,.010],[-1.40,.49],[-1.22,.49],[-1.22,.27],[-1.02,.27],[-1.02,.48],[-.88,.48],[-.88,.010]],
    [[-.80,-.08],[-.58,-.08],[-.46,-.08],[-.24,-.08]],
    [[.79,-.205],[.95,.010],[.79,.215],[.63,.010],[.79,-.205]],
  ];
  const lines=keyPaths.map((path,index)=>{
    const mat=keep(new T.MeshBasicMaterial({color:index===0?0xc4e4ff:0x9fcfff,
      transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending}));
    const curve=new T.CatmullRomCurve3(path.map(([x,z])=>v(x,pageY(x,z)+.014,z)),false,'centripetal',.5);
    // Straight teeth keep the silhouette recognizable on a small screen.
    const shaped=index===0?curve:new T.CurvePath();
    if(index!==0){
      for(let i=1;i<path.length;i++){
        const [x0,z0]=path[i-1],[x1,z1]=path[i];
        const steps=Math.max(2,Math.ceil(Math.hypot(x1-x0,z1-z0)*15));
        let previous=v(x0,pageY(x0,z0)+.022,z0);
        for(let j=1;j<=steps;j++){
          const x=T.MathUtils.lerp(x0,x1,j/steps), z=T.MathUtils.lerp(z0,z1,j/steps);
          const next=v(x,pageY(x,z)+.022,z);
          shaped.add(new T.LineCurve3(previous,next));
          previous=next;
        }
      }
    }
    const geometry=keep(new T.TubeGeometry(shaped,index===0?80:60,.015,6));
    const piece=mesh(world,geometry,mat);
    piece.renderOrder=3;
    return {piece,mat,shaped,index};
  });

  const count=compact?186:320,position=new T.Vector3();
  const sparkGeometry=keep(new T.BufferGeometry());
  const coords=new T.Float32BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage);
  sparkGeometry.setAttribute('position',coords);
  const sparkMat=keep(new T.PointsMaterial({color:0xc2e9ff,size:.042,transparent:true,
    depthWrite:false,blending:T.AdditiveBlending}));
  const sparks=new T.Points(sparkGeometry,sparkMat);
  sparks.frustumCulled=false;
  sparks.renderOrder=4;
  world.add(sparks);

  const smokeCount=27;
  const smokeGeometry=keep(new T.BufferGeometry());
  const smokeCoords=new T.Float32BufferAttribute(new Float32Array(smokeCount*3),3).setUsage(T.DynamicDrawUsage);
  smokeGeometry.setAttribute('position',smokeCoords);
  const smokeMat=keep(new T.PointsMaterial({color:0xa6adc8,size:.074,transparent:true,
    depthWrite:false,blending:T.AdditiveBlending}));
  const smoke=new T.Points(smokeGeometry,smokeMat);
  smoke.frustumCulled=false;
  world.add(smoke);

  function sample(i,t,out){
    const path=lines[i%lines.length].shaped;
    const course=seed(i*13+2);
    path.getPoint(course,out);
    const float=ease(t,19.18,21.37);
    out.x+=float*(out.x*.18+Math.sin(i+t*2)*.31);
    out.y+=float*(.14+seed(i+12)*1.68);
    out.z+=float*(out.z*.13+Math.cos(i*.55+t)*.36);
    return out;
  }

  return {
    count,sample,release:i=>21.03+seed(i*19+2)*.58,
    resize(height){sparkMat.size=height<580?.064:.046;},
    update(t){
      const on=1-ease(t,12.27,12.67);
      const flicker=.90+.064*Math.sin(t*23)+.036*Math.sin(t*48);
      flame.visible=on>.003;
      flame.scale.set(.91*on,flicker*on,1.03*on);
      flame.rotation.z=Math.sin(t*13)*.11+.42*ease(t,12.12,12.46);
      candle.intensity=17*on*flicker;
      forecourt.intensity=1.06*(1-.75*ease(t,10.25,12.67));
      const moonlit=moonArrival(t);
      const scan=beamSweep(t);
      pageMat.uniforms.warm.value=on;
      pageMat.uniforms.moon.value=moonlit;
      pageMat.uniforms.beam.value=scan;
      moonLight.intensity=27*moonlit;
      moonLight.position.x=scan;
      beamMat.uniforms.strength.value=moonlit;
      fall.set(scan,1.96,.14);
      direction.subVectors(source,fall);
      lunarBeam.position.copy(fall).addScaledVector(direction,.5);
      lunarBeam.scale.y=direction.length();
      lunarBeam.quaternion.setFromUnitVectors(axis,direction.normalize());
      const darkness=1-ease(t,12.68,13.14);
      smokeMat.opacity=.37*ease(t,12.36,12.63)*darkness;
      for(let i=0;i<smokeCount;i++){
        const progress=i/(smokeCount-1),age=Math.max(0,t-12.40);
        smokeCoords.setXYZ(i,cx+.10*Math.sin(age*3+progress*5.8)*progress+.13*progress,
          2.45+progress*(.46+.34*age),cz+.07*Math.sin(age*4+progress*6)*progress);
      }
      smokeCoords.needsUpdate=true;
      const rise=ease(t,19.32,21.25);
      for(const line of lines){
        // The beam reveals the teeth, then the shaft and the rim around the phases.
        const illuminated=ease(t,[15.06,14.18,13.71,14.40,15.94][line.index],
          [17.12,16.33,15.30,16.14,17.29][line.index]);
        line.mat.opacity=illuminated*(.79-.63*rise);
        line.piece.position.y=rise*(line.index*.065+.48);
        line.piece.rotation.z=rise*(line.index-2)*.042;
      }
      sparkMat.opacity=.78*ease(t,18.90,21.13)*(1-ease(t,21.42,22.3));
      for(let i=0;i<count;i++){
        sample(i,t,position);
        coords.setXYZ(i,position.x,position.y,position.z);
      }
      coords.needsUpdate=true;
    },
  };
}
