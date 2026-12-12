import * as T from '../vendor/three/three.module.min.js';

export const ease = T.MathUtils.smoothstep;
export const seed = i => {
  const x = Math.sin(i*81.719 + 1.91)*28453.2;
  return x-Math.floor(x);
};
const v = (x=0,y=0,z=0)=>new T.Vector3(x,y,z);

export function makeNest(world, keep, compact) {
  function mesh(parent, geometry, material, position=v()) {
    const object=new T.Mesh(geometry,material);
    object.position.copy(position);
    parent.add(object);
    return object;
  }
  const stand=(color,roughness=.69)=>keep(new T.MeshStandardMaterial({color,roughness}));
  const bark=stand(0x513943,.9), ridges=stand(0x8c645a,.96);
  const golds=[0xb96c31,0xc5873e,0xe6a854,0xffcf78].map(color=>{
    const material=stand(color,.35);
    material.emissive.setHex(0xc36824);
    material.emissiveIntensity=.19;
    material.metalness=.47;
    return material;
  });
  const dawn=keep(new T.ShaderMaterial({
    depthWrite:false,side:T.BackSide,uniforms:{warmth:{value:0}},
    vertexShader:`varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 p;uniform float warmth;
    void main(){
      vec3 d=normalize(p);float y=smoothstep(-.32,.68,d.y);
      vec3 rain=mix(vec3(.10,.18,.235),vec3(.014,.073,.12),y);
      vec3 morning=mix(vec3(.58,.36,.25),vec3(.19,.35,.47),y);
      float a=max(0.,dot(d,normalize(vec3(-.48,.14,-.86))));
      float clouds=sin(d.y*39.+sin(d.x*14.+d.z*12.)*.75)+sin(d.y*76.+d.x*13.);
      vec3 color=mix(rain,morning,warmth)+smoothstep(.2,1.9,clouds)*vec3(.04,.052,.059);
      color+=warmth*(pow(a,24.)*.40+smoothstep(.996,.9995,a)*.75)*vec3(1.,.75,.43);
      gl_FragColor=vec4(color,1.);
    }`
  }));
  mesh(world,keep(new T.SphereGeometry(76,36,22)),dawn);
  const haze=keep(new T.MeshBasicMaterial({color:0x213741}));
  const farTree=keep(new T.ConeGeometry(1,1,7));
  const trees=new T.InstancedMesh(farTree,haze,compact?72:120);
  const dummy=new T.Object3D(),shade=new T.Color();
  for(let i=0;i<trees.count;i++){
    const angle=i*2.39996, distance=9+seed(i*13)*37, height=2.2+seed(i*9)*7;
    dummy.position.set(distance*Math.cos(angle),-6.4+seed(i+4)*3.3,distance*Math.sin(angle));
    dummy.rotation.y=angle;
    dummy.scale.set(.55+height*.19,height,.55+height*.19);
    dummy.updateMatrix();
    trees.setMatrixAt(i,dummy.matrix);
    shade.setHSL(.49+seed(i*3)*.06,.20,.27+seed(i+11)*.38);
    trees.setColorAt(i,shade);
  }
  world.add(trees);

  const branch=new T.CatmullRomCurve3([v(-9,-2.1,-.38),v(-4,-1.30,-.20),v(-1.3,-.67,0),
    v(1.0,-.61,-.09),v(3.2,-.77,-.30),v(5.4,-.54,-1.36),v(8,-.81,-2.8)]);
  function timber(curve, width, end, material){
    const geometry=keep(new T.TubeGeometry(curve,48,width,11));
    const vertices=geometry.getAttribute('position');
    const center=v(), position=v();
    for(let i=0;i<vertices.count;i++){
      const u=Math.floor(i/12)/48;
      curve.getPointAt(u,center);
      position.fromBufferAttribute(vertices,i).sub(center).multiplyScalar(T.MathUtils.lerp(1,end,u)*(1+.11*seed(i%11)));
      position.add(center);
      vertices.setXYZ(i,position.x,position.y,position.z);
    }
    geometry.computeVertexNormals();
    mesh(world,geometry,material);
  }
  timber(branch,.73,.11,bark);
  for(let i=0;i<28;i++){
    const a=seed(i)*6.28, u=.12+seed(i+2)*.78;
    const points=Array.from({length:7},(_,j)=>{
      const f=Math.min(1,u+j*(.009+.021*seed(i+31)));
      const r=.73*(1-.89*f)*(.95+seed(i+8)*.16);
      return branch.getPointAt(f).add(v(0,r*Math.cos(a+j*.026),r*Math.sin(a+j*.026)));
    });
    timber(new T.CatmullRomCurve3(points),.025,.4,ridges);
  }
  for(const [a,b,c] of [
    [v(-2.2,-.88,0),v(-2.91,-.06,-.57),v(-4,1.01,-1.05)],
    [v(2.2,-.68,-.2),v(3.20,.12,-.50),v(3.62,.75,-.88)],
    [v(4.1,-.72,-.83),v(4.7,-.14,-1.42),v(5.9,.23,-1.73)],
    [v(-4.3,-1.19,-.25),v(-5.3,-.41,.03),v(-5.9,-.08,.46)],
  ]) timber(new T.CatmullRomCurve3([a,b,c]),.20,.10,bark);

  const threads=[];
  function strand(points,width,start,finish,n){
    const segments=compact?43:67, sides=6;
    const geometry=keep(new T.TubeGeometry(new T.CatmullRomCurve3(points),segments,width,sides));
    const piece=mesh(world,geometry,golds[n%golds.length]);
    threads.push({geometry,piece,start,finish,segments,indices:6*sides});
  }
  const wraps=compact?21:34;
  for(let n=0;n<wraps;n++){
    const height=seed(n+57);
    const points=Array.from({length:21},(_,j)=>{
      const a=j/20*6.2+n*2.399;
      const r=.60+height*.87+Math.sin(a*4+n)*.065;
      return v(r*Math.cos(a),-.28+height*.48+.081*Math.sin(a*3+n),r*.81*Math.sin(a));
    });
    const start=10.82+height*2.01+seed(n)*.72;
    strand(points,.021+seed(n)*.031,start,start+.83,n);
  }
  // An open-front hood lets the viewer watch the hatch while the upper weave catches rain.
  const ribs=compact?13:19;
  for(let n=0;n<ribs;n++){
    const z=-1.24+n/(ribs-1)*1.44;
    const points=Array.from({length:17},(_,j)=>{
      const a=j/16*Math.PI, span=1.27+.13*Math.cos(z*2.1);
      const bend=Math.sin(a);
      return v(Math.cos(a)*span,.09+bend*(1.59-.31*z*z),z-.31*bend);
    });
    if(n%2) points.reverse();
    const start=12.65+n/(ribs-1)*2.65;
    strand(points,.032+seed(n+62)*.013,start,start+.88,n+1);
  }
  for(let n=0;n<13;n++){
    const a=.15+n*.239;
    const points=Array.from({length:12},(_,j)=>{
      const z=-1.25+j/11*1.53;
      const bend=Math.sin(a);
      return v(Math.cos(a)*(1.27+.13*Math.cos(z*2.1)),
        .09+bend*(1.59-.31*z*z)+.045*Math.sin(j*1.6+n),z-.31*bend);
    });
    const start=13.45+seed(n+10)*1.65;
    strand(points,.023,start,start+.78,n+5);
  }

  const shell=stand(0xece0b6,.59);
  const shellInside=stand(0xffedc4,.85);
  shell.side=T.DoubleSide;
  shellInside.side=T.DoubleSide;
  const egg=new T.Group();
  egg.position.set(-.04,-.05,.27);
  world.add(egg);
  function eggHalf(top){
    const cols=64, rows=18, positions=[],indices=[];
    for(let row=0;row<=rows;row++){
      for(let col=0;col<=cols;col++){
        const a=col/cols*Math.PI*2;
        const seam=1.09+.085*Math.sin(a*13)+.043*Math.cos(a*27);
        const theta=top?T.MathUtils.lerp(.001,seam,row/rows):T.MathUtils.lerp(seam,Math.PI-.001,row/rows);
        const r=.435*Math.sin(theta)*(1-.19*Math.cos(theta));
        positions.push(r*Math.cos(a),.45+.53*Math.cos(theta),r*Math.sin(a));
        if(row<rows&&col<cols){
          const j=row*(cols+1)+col;
          indices.push(j,j+1,j+cols+1,j+1,j+cols+2,j+cols+1);
        }
      }
    }
    const geometry=keep(new T.BufferGeometry());
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
  }
  mesh(egg,eggHalf(false),shell);
  const lid=new T.Group();
  egg.add(lid);
  mesh(lid,eggHalf(true),shellInside);
  const chick=new T.Group();
  egg.add(chick);
  const feather=stand(0xce9b56), down=stand(0xf5c777), cheek=stand(0xdca252);
  const eye=stand(0x120e13,.23), blush=stand(0xee9b52,.55);
  const eyeGlint=keep(new T.MeshBasicMaterial({color:0xfff0cc}));
  const oval=keep(new T.SphereGeometry(1,20,14));
  function ovalMesh(parent,material,x,y,z,rx,ry,rz){
    const object=mesh(parent,oval,material,v(x,y,z));
    object.scale.set(rx,ry,rz);
    return object;
  }
  ovalMesh(chick,feather,0,.40,0,.30,.39,.27);
  ovalMesh(chick,down,0,.64,.054,.308,.32,.295);
  ovalMesh(chick,cheek,0,.50,.214,.245,.15,.13);
  function bill(width,height,length,y){
    const geometry=keep(new T.ConeGeometry(width,length,4));
    geometry.rotateX(Math.PI/2);
    const tip=mesh(chick,geometry,blush,v(0,y,.341));
    tip.scale.y=height;
  }
  bill(.137,.52,.205,.583);
  bill(.102,.32,.152,.516);
  for(const side of [-1,1]){
    ovalMesh(chick,eye,side*.174,.664,.275,.067,.067,.038);
    ovalMesh(chick,eyeGlint,side*.177-.013,.68,.31,.016,.018,.009);
  }
  const wings=[-1,1].map(side=>{
    const wing=new T.Group();
    wing.position.set(side*.205,.40,.015);
    chick.add(wing);
    for(let i=0;i<5;i++){
      const plume=ovalMesh(wing,i%2?feather:cheek,side*(.061+i*.043),-.12-i*.011,-i*.037,.075,.19-i*.014,.075);
      plume.rotation.z=side*(.21+i*.09);
    }
    return wing;
  });
  for(let i=0;i<5;i++){
    const crown=ovalMesh(chick,i%2?down:feather,(i-2)*.052,.904,.008-i*.024,.051,.13-i*.009,.046);
    crown.rotation.z=-(i-2)*.19;
  }

  const lamp=new T.DirectionalLight(0xffbd73,0);
  lamp.position.set(-3,6,2);
  world.add(lamp,new T.HemisphereLight(0xbde6ff,0x354050,2.1));
  const cool=new T.DirectionalLight(0x91ceff,2.19);
  cool.position.set(1,4,4);
  world.add(cool);
  const nestGlow=new T.PointLight(0xffaf52,0,6,1.7);
  nestGlow.position.set(-.5,1.28,1.22);
  world.add(nestGlow);

  return t=>{
    const morning=ease(t,15.9,20.05);
    dawn.uniforms.warmth.value=morning;
    lamp.intensity=2.7*morning;
    nestGlow.intensity=4*ease(t,12.1,16.3)+6.5*morning;
    for(const thread of threads){
      const built=ease(t,thread.start,thread.finish);
      thread.piece.visible=built>0;
      thread.geometry.setDrawRange(0,Math.floor(thread.segments*built)*thread.indices);
    }
    const hatch=ease(t,17.92,19.1);
    const tap=ease(t,17.08,17.22)*(1-ease(t,17.65,17.96));
    lid.position.set(-.50*hatch,.15*hatch,-.12*hatch);
    lid.rotation.set(-.34*hatch,-.27*hatch,1.89*hatch+.062*tap*Math.sin(t*37));
    egg.rotation.z=.049*tap*Math.sin(t*29);
    chick.visible=t>18.36;
    chick.position.y=T.MathUtils.lerp(-.17,.30,ease(t,18.36,20.20));
    chick.rotation.y=-.20+.22*ease(t,19.6,20.8);
    chick.rotation.z=.081*Math.sin(t*5)*ease(t,19.25,20.35);
    wings.forEach((wing,i)=>{
      const side=i===0?-1:1;
      const stretch=ease(t,19.90,20.37)*(1-.65*ease(t,20.57,21.13));
      wing.rotation.z=side*(.06+.93*stretch+.11*Math.sin(t*16)*stretch);
    });
  };
}
