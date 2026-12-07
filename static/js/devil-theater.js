import * as T from '../vendor/three/three.module.min.js';

const ease = T.MathUtils.smoothstep;
const mix = T.MathUtils.lerp;

function cloth(side,z,width,height,top,keep,world,compact) {
  const geometry=keep(new T.PlaneGeometry(1,1,compact?50:88,26));
  const colors=new Float32Array(geometry.attributes.position.count*3);
  const coords=geometry.attributes.uv;
  const positions=geometry.attributes.position;
  const mulberry=new T.Color(0x55152e), wine=new T.Color(0xb84462), gold=new T.Color(0xc5815d);
  for(let i=0;i<coords.count;i++){
    const u=coords.getX(i), v=1-coords.getY(i);
    const texture=.42+.40*Math.cos(u*75)+.13*Math.sin(u*149)+.035*Math.sin(v*210);
    const color=mulberry.clone().lerp(wine,Math.max(0,texture));
    const edge=Math.abs(u-.025)<.013||Math.abs(u-.063)<.007||Math.abs(v-.965)<.010;
    if(edge) color.lerp(gold,.63);
    colors.set([color.r,color.g,color.b],i*3);
  }
  geometry.setAttribute('color',new T.BufferAttribute(colors,3));
  const material=keep(new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.94,
    emissive:0x421027,emissiveIntensity:.42}));
  const curtain=new T.Mesh(geometry,material);
  curtain.frustumCulled=false;
  world.add(curtain);
  return (open,time)=>{
    for(let i=0;i<coords.count;i++){
      const u=coords.getX(i), v=1-coords.getY(i);
      const pleat=Math.cos(u*75+v*.46+Math.sin(time*1.25+v*5)*.22*v);
      const sweep=open*(.10+.90*Math.sin(v*1.12));
      const x=side*(-.12+u*width+open*width*.77+sweep*(1-u)*1.7);
      const hem=.28*Math.sin(u*Math.PI*3)**2+.12*pleat;
      positions.setXYZ(i,x,top-height*v+hem*v**8+open*v*.89,z+
        pleat*(.23+v*.34)*(1+.29*open)+.12*Math.sin(time+u*4+v*4)*v);
    }
    positions.needsUpdate=true;
    geometry.computeVertexNormals();
  };
}

export function makeTheater(world,keep,compact) {
  const stone=keep(new T.MeshStandardMaterial({color:0x414466,roughness:.86,emissive:0x1d2441,emissiveIntensity:.58}));
  const ribs=keep(new T.MeshStandardMaterial({color:0x5a5274,roughness:.65,metalness:.19,emissive:0x242441,emissiveIntensity:.43}));
  const brass=keep(new T.MeshStandardMaterial({color:0xa97b60,roughness:.40,metalness:.52,emissive:0x453031,emissiveIntensity:.5}));
  const plank=keep(new T.MeshStandardMaterial({color:0x68515f,vertexColors:true,roughness:.76,
    emissive:0x30283d,emissiveIntensity:.72}));
  const dark=keep(new T.MeshStandardMaterial({color:0x392c4b,roughness:.83}));
  const box=keep(new T.BoxGeometry(1,1,1));
  const circle=keep(new T.CylinderGeometry(1,1,1,compact?50:84));
  const detail=compact?12:20;
  function mesh(geometry,mat,x,y,z,sx=1,sy=1,sz=1){
    const object=new T.Mesh(geometry,mat);
    object.position.set(x,y,z);
    object.scale.set(sx,sy,sz);
    world.add(object);
    return object;
  }
  const deck=keep(new T.CircleGeometry(8.7,compact?64:108));
  const pos=deck.attributes.position;
  const shade=new Float32Array(pos.count*3);
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getY(i);
    const n=.84+.16*Math.cos(x*11+Math.sin(z*1.6)*.5)+.12*Math.cos(z*2+x*.51);
    shade.set([n,n*.93,n*.89],i*3);
  }
  deck.setAttribute('color',new T.BufferAttribute(shade,3));
  mesh(deck,plank,0,0,0).rotation.x=-Math.PI/2;
  mesh(circle,stone,0,-.84,0,8.75,1.64,8.75);
  mesh(circle,dark,0,-1.85,0,9.12,.45,9.12);
  mesh(circle,brass,0,-.34,0,8.82,.12,8.82);
  for(const radius of [7.28,7.47,8.31,8.51]){
    const ring=mesh(keep(new T.TorusGeometry(radius,.032,6,96)),brass,0,.018,0);
    ring.rotation.x=-Math.PI/2;
  }
  for(let i=0;i<52;i++){
    const angle=i*Math.PI/26;
    const panel=mesh(box,i%4===0?brass:ribs,8.71*Math.sin(angle),-.96,8.71*Math.cos(angle),.69,.73,.26);
    panel.rotation.y=angle;
  }
  for(let i=0;i<8;i++){
    const width=8.7+i*.55;
    mesh(box,i%2===0?stone:ribs,0,-.29-i*.34,8.8+i*.57,width,.35,.71);
    mesh(box,brass,0,-.13-i*.34,9.13+i*.57,width,.052,.21);
  }

  function column(x,z,height,radius) {
    const profile=[[0,1.23],[.16,1.23],[.22,1.09],[.34,.92],[.9,.73],
      [height-.98,.61],[height-.64,.88],[height-.42,1.04],[height-.18,1.22],[height,1.23]];
    mesh(keep(new T.LatheGeometry(profile.map(([y,r])=>new T.Vector2(r*radius,y)),detail)),stone,x,0,z);
    for(let j=0;j<7;j++){
      const angle=j*Math.PI*2/7;
      mesh(circle,ribs,x+radius*.69*Math.cos(angle),height*.48,z+radius*.69*Math.sin(angle),
        radius*.125,height-1.48,radius*.125);
    }
    for(const [y,r] of [[.29,1.05],[height-.49,1.08],[height-.11,1.25]]){
      mesh(circle,brass,x,y,z,r*radius,.075,r*radius);
    }
  }

  function arch(radius,base,z,width) {
    const points=Array.from({length:25},(_,i)=>{
      const a=i*Math.PI/24;
      return new T.Vector3(radius*Math.cos(a),base+radius*.65*Math.sin(a),z);
    });
    const curve=new T.CatmullRomCurve3(points);
    mesh(keep(new T.TubeGeometry(curve,44,width,8)),stone,0,0,0);
    points.forEach((p,i)=>{
      if(i%2) return;
      const block=mesh(box,i===12?brass:ribs,p.x,p.y,p.z+.26,width*1.75,width*1.33,.90);
      block.rotation.z=Math.atan2(p.y-base,p.x)-Math.PI/2;
    });
    for(const rise of [-.30,.39]){
      const trim=new T.CatmullRomCurve3(points.map(p=>p.clone().add(new T.Vector3(0,rise,.49))));
      mesh(keep(new T.TubeGeometry(trim,42,.065,6)),brass,0,0,0);
    }
  }

  for(const [z,r,h] of [[7,10.8,12.8],[.1,10.1,13.2],[-7.9,10.7,15],[-16,12,15.6]]){
    column(-r,z,h,.62);column(r,z,h,.62);arch(r,h,z,.51);
  }
  for(const side of [-1,1]){
    for(let y=5.5;y<22;y+=5.3){
      mesh(box,stone,side*12.7,y,-2,4,.52,35);
      mesh(box,brass,side*11,y+.29,-2,.28,.11,35);
      mesh(box,ribs,side*10.9,y+1.22,-2,.22,.17,35);
      for(let z=-17;z<14;z+=1.24){
        mesh(circle,brass,side*10.9,y+.76,z,.055,.97,.055);
      }
    }
  }
  for(let z=-10;z<10;z+=3.4){
    mesh(box,ribs,0,22.8,z,25,.46,.71);
    for(const x of [-7.3,7.3]) mesh(box,stone,x,26,z,.65,7.6,.67);
  }

  const openingCurtains=[-1,1].map(side=>cloth(side,7.7,11.65,15.8,16.05,keep,world,compact));
  const backdropCurtains=[-1,1].map(side=>cloth(side,-6.7,10.3,16.9,16.75,keep,world,compact));
  mesh(box,dark,0,-2.25,4,165,.3,155);
  const skyMat=keep(new T.ShaderMaterial({
    uniforms:{day:{value:0}},
    side:T.BackSide,depthWrite:false,
    vertexShader:`varying vec3 p; void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 p; uniform float day;
    void main(){
      vec3 q=normalize(p);
      float horizon=exp(-abs(q.y-.02)*5.5);
      float haze=pow(max(0.,dot(q,normalize(vec3(.11,.06,-1.)))),18.);
      vec3 night=mix(vec3(.018,.021,.062),vec3(.095,.072,.137),horizon*.76);
      vec3 light=mix(vec3(.21,.50,.62),vec3(.90,.78,.58),horizon)+haze*vec3(.19,.19,.16);
      gl_FragColor=vec4(mix(night,light,day),1.);
      #include <colorspace_fragment>
    }`
  }));
  mesh(keep(new T.SphereGeometry(126,32,20)),skyMat,0,0,0).renderOrder=-2;
  const landscape=new T.Group();
  world.add(landscape);
  for(let layer=0;layer<4;layer++){
    const shape=new T.Shape();
    shape.moveTo(-65,-7);
    for(let x=-65;x<=65;x+=1){
      const terrain=(Math.sin(x*.10+layer)*1.52+Math.cos(x*.24+layer*2)*.45)*(1-Math.exp(-x*x/90)*.78);
      shape.lineTo(x,terrain+.8-layer*.55);
    }
    shape.lineTo(65,-7);
    shape.closePath();
    const material=keep(new T.MeshBasicMaterial({color:[0x9993ae,0x7c8eac,0x5d829a,0x4c7188][layer],fog:false}));
    const skyline=new T.Mesh(keep(new T.ShapeGeometry(shape)),material);
    skyline.position.set(0,.2,-56+layer*8);
    landscape.add(skyline);
  }
  const beamMaterial=keep(new T.ShaderMaterial({
    uniforms:{strength:{value:.76}},side:T.DoubleSide,transparent:true,depthWrite:false,
    blending:T.AdditiveBlending,
    vertexShader:`varying vec2 coord; varying vec3 normalV, eye;
      void main(){coord=uv; vec4 p=modelViewMatrix*vec4(position,1.);eye=-p.xyz;normalV=normalMatrix*normal;gl_Position=projectionMatrix*p;}`,
    fragmentShader:`uniform float strength;varying vec2 coord;varying vec3 normalV,eye;
      void main(){float rim=pow(abs(dot(normalize(normalV),normalize(eye))),1.8);
      float cloud=.48+.52*sin(coord.x*31.415+coord.y*3.);
      float opacity=strength*rim*(.43+.57*cloud)*smoothstep(0.,.19,coord.y)*(1.-smoothstep(.68,1.,coord.y));
      gl_FragColor=vec4(.27,.36,.55,opacity*.31);}`
  }));
  const beamGeometry=keep(new T.CylinderGeometry(.24,2.3,1,26,1,true));
  function beam(from,to){
    const a=new T.Vector3(...from),b=new T.Vector3(...to),delta=a.clone().sub(b);
    const center=a.clone().lerp(b,.5);
    const shaft=mesh(beamGeometry,beamMaterial,...center,1,delta.length(),1);
    shaft.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize());
  }
  beam([-9.3,17,-2],[-1,0,1]);beam([9,16,-4],[1,0,-1]);beam([-6,17,6],[2,0,1]);

  const ambient=new T.HemisphereLight(0xc3c5ff,0x665068,1.55);
  const key=new T.DirectionalLight(0xffc7a2,2.35);
  key.position.set(5,8,9);
  const rim=new T.DirectionalLight(0xa1d7ff,1.75);
  rim.position.set(-7,11,-8);
  const loft=new T.PointLight(0x97c3ff,36,19,1.13);
  loft.position.set(-2,17,4.7);
  const morning=new T.DirectionalLight(0xffe0b5,0);
  morning.position.set(1,4,-8);
  world.add(ambient,key,rim,loft,morning);
  function update(t) {
    const reveal=ease(t,18,20.66);
    const opening=ease(t,8.36,10.22);
    openingCurtains.forEach(c=>c(opening,t));
    backdropCurtains.forEach(c=>c(reveal,t));
    skyMat.uniforms.day.value=reveal;
    beamMaterial.uniforms.strength.value=mix(.56,.86,reveal);
    morning.intensity=2.2*reveal;
    ambient.intensity=mix(1.38,2.08,reveal);
    landscape.visible=reveal>.02;
  }
  return {update};
}
