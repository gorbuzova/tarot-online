import * as T from '../vendor/three/three.module.min.js';
import {falseMoon} from './devil-moth.js';

const ease=T.MathUtils.smoothstep;
const tau=Math.PI*2;
export function makeMirrors(world,keep,compact){
  const wall=keep(new T.MeshStandardMaterial({color:0x3d385e,roughness:.7,
    emissive:0x291d47,emissiveIntensity:.21}));
  const silver=keep(new T.MeshStandardMaterial({color:0x7c799b,metalness:.42,roughness:.38,
    emissive:0x36304f,emissiveIntensity:.28}));
  const bronze=keep(new T.MeshStandardMaterial({color:0xab755d,metalness:.40,roughness:.31,
    emissive:0x75463d,emissiveIntensity:.30}));
  const etched=keep(new T.MeshBasicMaterial({color:0xaf7651}));
  const frosted=keep(new T.ShaderMaterial({
    uniforms:{lamp:{value:falseMoon},pulse:{value:0}},
    vertexShader:`varying vec3 wp,normalW; varying vec2 p;
      void main(){p=position.xy;wp=(modelMatrix*vec4(position,1.)).xyz;
      normalW=normalize(mat3(modelMatrix)*vec3(0.,0.,1.));
      gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`,
    fragmentShader:`varying vec3 wp,normalW; varying vec2 p; uniform vec3 lamp;uniform float pulse;
      void main(){
        vec3 ray=reflect(normalize(wp-cameraPosition),normalize(normalW));
        vec3 delta=lamp-wp;
        float travel=dot(delta,ray), size=length(delta-travel*ray);
        float disk=(1.-smoothstep(1.18,1.21,size))*step(0.,travel);
        float ring=(1.-smoothstep(.02,.07,abs(size-1.27)))*step(0.,travel);
        float halo=exp(-size*size*.33)*step(0.,travel);
        float streak=pow(.5+.5*sin(p.x*33.+p.y*2.),15.)*.02;
        float bevel=smoothstep(1.21,1.41,abs(p.x))*.10;
        float floorLight=(1.-smoothstep(-3.,-1.,p.y))*.05;
        vec3 color=vec3(.112,.105,.178)+vec3(streak+bevel+floorLight);
        color+=vec3(.87,.48,.19)*(disk*.96+halo*(.34+pulse*.10)+ring*.30);
        gl_FragColor=vec4(color,1.);
      }`
  }));
  function mesh(parent,g,m,x=0,y=0,z=0){
    const result=new T.Mesh(g,m);
    result.position.set(x,y,z);
    parent.add(result);
    return result;
  }
  function box(parent,w,h,d,mat,x,y,z){
    return mesh(parent,keep(new T.BoxGeometry(w,h,d)),mat,x,y,z);
  }
  function outline(path,w,base,spring,cap){
    path.moveTo(-w,base);
    path.lineTo(w,base);
    path.lineTo(w,spring);
    path.bezierCurveTo(w,cap-.30,w*.53,cap,0,cap);
    path.bezierCurveTo(-w*.53,cap,-w,cap-.30,-w,spring);
    path.closePath();
  }
  const face=new T.Shape();
  outline(face,1.41,-3.39,1.92,3.27);
  const frame=new T.Shape(), opening=new T.Path();
  outline(frame,1.58,-3.58,1.96,3.45);
  outline(opening,1.38,-3.37,1.89,3.25);
  frame.holes.push(opening);
  const frameGeo=keep(new T.ExtrudeGeometry(frame,{depth:.16,bevelEnabled:true,bevelSize:.052,
    bevelThickness:.05,bevelSegments:2,curveSegments:compact?12:20}));
  const faceGeo=keep(new T.ShapeGeometry(face,compact?12:22));
  const column=keep(new T.CylinderGeometry(.085,.13,6.59,9));
  const base=keep(new T.BoxGeometry(3.26,.25,.68));
  const rivet=keep(new T.OctahedronGeometry(.19));
  function panel(x,z,rotation){
    const panel=new T.Group();
    panel.position.set(x,3.91,z);
    panel.rotation.y=rotation;
    world.add(panel);
    const surface=mesh(panel,faceGeo,frosted,0,0,.07);
    surface.material.side=T.FrontSide;
    mesh(panel,frameGeo,bronze,0,0,.02);
    const rear=mesh(panel,faceGeo,wall,0,0,-.12);
    rear.rotation.y=Math.PI;
    for(const sign of [-1,1]){
      mesh(panel,column,silver,1.53*sign,-.14,.22);
      mesh(panel,rivet,bronze,1.46*sign,1.93,.23).scale.set(.75,1,.53);
    }
    mesh(panel,rivet,etched,0,3.38,.23).scale.set(.78,1.08,.48);
    mesh(panel,base,silver,0,-3.53,-.10);
    return panel;
  }
  // The south aisle stays open, while the east pair forms the passage.
  for(const a of [36,146,177,207,237,266,294,324]){
    const radians=a/180*Math.PI;
    const x=8.7*Math.cos(radians),z=6.75*Math.sin(radians);
    panel(x,z,Math.atan2(-x,-z));
  }
  panel(8.16,1.92,-Math.PI/2);
  panel(8.16,-1.92,-Math.PI/2);
  box(world,.43,.13,.66,silver,7.96,3.28,.64);
  box(world,.42,1.14,3.68,wall,8.30,7.87,0);

  const floorMat=keep(new T.MeshStandardMaterial({color:0x443750,roughness:.66,metalness:.14}));
  const floor=mesh(world,keep(new T.CircleGeometry(42,55)),floorMat);
  floor.rotation.x=-Math.PI/2;
  for(const [r,line] of [[2.6,.035],[4.72,.041],[5.13,.022],[7.0,.045],[7.43,.032],[9.44,.041]]){
    const torus=mesh(world,keep(new T.TorusGeometry(r,line,5,compact?60:100)),bronze,0,.02,0);
    torus.rotation.x=-Math.PI/2;
    torus.scale.y=.78;
  }
  const tile=keep(new T.BoxGeometry(.027,.025,3.8));
  const tick=keep(new T.BoxGeometry(.18,.035,.42));
  for(let i=0;i<16;i++){
    const angle=i/16*tau;
    mesh(world,tile,silver,Math.sin(angle)*5.54,.025,Math.cos(angle)*4.42).rotation.y=angle;
    mesh(world,tick,etched,Math.sin(angle)*4.89,.028,Math.cos(angle)*3.82).rotation.y=angle;
  }
  const skyline=keep(new T.MeshBasicMaterial({color:0x222339,side:T.DoubleSide}));
  box(world,21,15,1.35,skyline,0,6.68,-8.45);
  box(world,3.3,14,16,wall,-10.5,6.58,-1.5);
  for(const z of [-5.13,5.13]) box(world,.52,8.35,6.74,wall,8.49,4.14,z);

  const globe=keep(new T.ShaderMaterial({
    vertexShader:`varying vec3 n,eye; varying vec3 local;
      void main(){local=position;vec4 p=modelViewMatrix*vec4(position,1.);eye=-p.xyz;
      n=normalMatrix*normal;gl_Position=projectionMatrix*p;}`,
    fragmentShader:`varying vec3 n,eye,local;
      void main(){float d=max(0.,dot(normalize(n),normalize(eye)));
      float engraving=sin(local.y*29.+local.x*6.)*sin(local.z*23.+local.x*9.);
      vec3 edge=vec3(.98,.58,.16),center=vec3(1.,.85,.51);
      gl_FragColor=vec4(mix(edge,center,d)+engraving*.038+(1.-d)*.09,1.);}`
  }));
  mesh(world,keep(new T.SphereGeometry(1.21,compact?23:34,compact?15:24)),globe,...falseMoon.toArray());
  const goldAura=keep(new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:'varying vec2 p;void main(){p=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 p;void main(){float d=length(p)*2.;
      gl_FragColor=vec4(1.,.52,.17,(1.-smoothstep(.28,1.,d))*exp(-d*d*2.9)*.42);}`
  }));
  const halo=mesh(world,keep(new T.PlaneGeometry(7.1,7.1)),goldAura,...falseMoon.toArray());
  const orbStand=mesh(world,keep(new T.CylinderGeometry(.026,.038,7.98,8)),bronze,
    falseMoon.x,11.02,falseMoon.z);
  orbStand.rotation.z=-.026;
  for(const z of [-.37,.37]){
    box(world,.13,6.5,.035,keep(new T.MeshBasicMaterial({color:0xa2d6f9})),8.37,3.69,z);
  }

  const sky=keep(new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{rise:{value:0}},
    vertexShader:'varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec3 ray;uniform float rise;
      void main(){
        vec3 d=normalize(ray);
        float horizon=exp(-abs(d.y)*4.0);
        vec3 moon=normalize(vec3(.92,.33,-.43));
        float angle=acos(clamp(dot(d,moon),-1.,1.));
        float glow=exp(-angle*angle*3.1);
        float phase=1.-smoothstep(.043,.047,angle);
        float band=sin(d.y*39.+sin(d.z*9.)*1.35)*.5+.5;
        vec3 color=vec3(.034,.063,.133)+vec3(.11,.24,.35)*horizon;
        color+=rise*(vec3(.10,.24,.39)*glow+vec3(.48,.72,.92)*phase);
        color+=vec3(.035,.081,.13)*pow(band,6.)*glow*horizon;
        gl_FragColor=vec4(color,1.);
      }`
  }));
  const night=mesh(world,keep(new T.SphereGeometry(110,40,25)),sky);
  night.renderOrder=-100;
  const lightWell=keep(new T.ShaderMaterial({
    uniforms:{strength:{value:0}},
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
    vertexShader:'varying vec2 p;void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 p;uniform float strength;
      void main(){float f=pow(max(0.,1.-abs(p.y-.5)*2.),2.)*pow(p.x,1.85);
      gl_FragColor=vec4(.26,.62,1.,f*strength);}`
  }));
  for(const offset of [-.27,.01,.27]){
    const beam=mesh(world,keep(new T.PlaneGeometry(8.6,4.0)),lightWell,4.14,3.93,offset);
    beam.rotation.x=offset*.97;
  }
  world.add(new T.HemisphereLight(0xc0b5f4,0x7b5972,1.75));
  const warm=new T.PointLight(0xffd592,85,26,1.65);
  warm.position.copy(falseMoon);
  world.add(warm);
  const fill=new T.DirectionalLight(0xffc681,1.45);
  fill.position.set(-3,9,6);
  world.add(fill);
  const cold=new T.PointLight(0x9bd5ff,42,22,1.66);
  cold.position.set(9.56,3.80,.04);
  world.add(cold);
  const nightFill=new T.DirectionalLight(0x9bd5ff,1.24);
  nightFill.position.set(17,9,2);
  world.add(nightFill);

  const orbitGeo=keep(new T.BufferGeometry());
  const orbitCount=compact?145:245;
  const orbitPos=new T.BufferAttribute(new Float32Array(orbitCount*3),3);
  const orbitLife=new T.BufferAttribute(new Float32Array(orbitCount),1);
  orbitGeo.setAttribute('position',orbitPos);
  orbitGeo.setAttribute('life',orbitLife);
  const orbitMat=keep(new T.ShaderMaterial({
    uniforms:{strength:{value:0},pixels:{value:8}},
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`attribute float life;varying float weight;uniform float pixels;
      void main(){weight=life;vec4 p=modelViewMatrix*vec4(position,1.);
      gl_Position=projectionMatrix*p;gl_PointSize=clamp(pixels/max(2.,-p.z),2.3,8.5);}`,
    fragmentShader:`varying float weight;uniform float strength;
      void main(){vec2 d=abs(gl_PointCoord-.5);
      float shape=1.-smoothstep(.20,.49,d.x+d.y);gl_FragColor=vec4(1.,.66,.28,shape*weight*strength);}`
  }));
  const orbit=new T.Points(orbitGeo,orbitMat);
  orbit.frustumCulled=false;
  world.add(orbit);
  return {
    resize(height){orbitMat.uniforms.pixels.value=height*.123;},
    update(t,camera,pathAt,scratch){
      halo.quaternion.copy(camera.quaternion);
      const cool=ease(t,16.0,18.88);
      lightWell.uniforms.strength.value=.04+.32*cool;
      sky.uniforms.rise.value=cool;
      cold.intensity=32+cool*130;
      frosted.uniforms.pulse.value=ease(t,11.5,13.6)*(1-ease(t,15.8,18.30));
      const decay=ease(t,10.37,11.42)*(1-ease(t,16.15,17.45));
      orbit.visible=decay>.009;
      orbitMat.uniforms.strength.value=decay;
      if(!orbit.visible) return;
      for(let i=0;i<orbitCount;i++){
        const u=i/(orbitCount-1);
        pathAt(t-u*2.30,scratch);
        scratch.x+=.075*Math.sin(i*5.35);
        scratch.y+=.095*Math.sin(i*7.91);
        scratch.z+=.085*Math.sin(i*9.84);
        orbitPos.setXYZ(i,scratch.x,scratch.y,scratch.z);
        orbitLife.setX(i,(1-u)**.42*(.46+.53*Math.abs(Math.sin(i*1.99))));
      }
      orbitPos.needsUpdate=orbitLife.needsUpdate=true;
    }
  };
}
