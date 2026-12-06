import * as T from '../vendor/three/three.module.min.js';
import {center,ease,lathe,tau} from './magician-shapes.js';

function arch(width,bottom,spring){
  const shape=new T.Shape();
  shape.moveTo(-width,bottom);shape.lineTo(-width,spring);
  for(let i=1;i<=27;i++){
    const angle=Math.PI-i/27*Math.PI;
    shape.lineTo(Math.cos(angle)*width,spring+Math.sin(angle)*width);
  }
  shape.lineTo(width,bottom);shape.closePath();return shape;
}

export function makeWorkshop(scene,keep,compact){
  const room=new T.Group();scene.add(room);
  const time={value:0},visible={value:0},pulse={value:0};
  const materials=[];
  const materialsFor=(color,emissive,roughness=.65,metalness=.1)=>{
    const mat=keep(new T.MeshStandardMaterial({color,emissive,emissiveIntensity:.42,roughness,metalness,transparent:true}));
    materials.push(mat);return mat;
  };
  const limestone=materialsFor(0x5c698f,0x223650),carving=materialsFor(0x928ba9,0x473d66);
  const gold=materialsFor(0xd29951,0x9d5425,.32,.61),rim=materialsFor(0x63c7c1,0x146e78,.40,.48);
  const dark=materialsFor(0x313347,0x14132d,.52,.34);
  function mesh(geo,material,parent=room){
    const object=new T.Mesh(geo,material);parent.add(object);return object;
  }
  const floor=mesh(keep(new T.CircleGeometry(33,100)),keep(new T.ShaderMaterial({
    transparent:true,uniforms:{time,visible,pulse},vertexShader:`varying vec2 p;
      void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;uniform float time,visible,pulse;
      void main(){
        float r=length(p),a=atan(p.y,p.x);
        vec2 q=abs(fract(p*.67)-.5);
        float mortar=smoothstep(.43,.48,max(q.x,q.y));
        float tessera=.5+.5*sin(p.x*7.+cos(p.y*4.))+cos(p.y*10.)*.24;
        float metal=pow(max(0.,cos(r*2.35)),20.)*.37*step(4.,r);
        float rosette=pow(.5+.5*cos(a*16.),7.)*exp(-abs(r-7.4)*.93);
        float sweep=exp(-abs(r-(time-19.25)*9.)*1.1)*pulse;
        vec3 c=mix(vec3(.067,.10,.19),vec3(.17,.13,.22),tessera*.6);
        c*=1.-mortar*.47;
        c+=vec3(.31,.19,.078)*(metal+rosette)*.80+vec3(.29,.70,.70)*sweep*.53;
        gl_FragColor=vec4(c,visible);
      }`
  })));
  floor.rotation.x=-Math.PI*.5;floor.position.y=-.09;

  const shaft=keep(lathe([[0,0],[.71,0],[.71,.19],[.48,.29],[.43,.57],[.40,6.70],
    [.54,6.91],[.53,7.17],[.72,7.30],[.72,7.56],[0,7.56]],20));
  const bead=keep(new T.TorusGeometry(.44,.037,5,20));
  const aperture=arch(1.93,-2.62,1.0);
  const frameShape=arch(2.49,-3.16,1.02);
  const hole=new T.Path(aperture.getPoints(20));hole.closePath();frameShape.holes.push(hole);
  const frame=keep(new T.ExtrudeGeometry(frameShape,{depth:.53,bevelEnabled:true,
    bevelThickness:.065,bevelSize:.065,bevelSegments:2,curveSegments:20}));
  const glazing=keep(new T.ShapeGeometry(aperture,26));
  const glass=keep(new T.ShaderMaterial({
    side:T.DoubleSide,transparent:true,uniforms:{time,visible,pulse},
    vertexShader:`varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;uniform float time,visible,pulse;
      void main(){
        vec2 q=mat2(.707,-.707,.707,.707)*p;
        float lead=(1.-smoothstep(.018,.06,min(abs(fract(q.x*1.58)-.5),abs(fract(q.y*1.58)-.5))));
        float mullion=1.-smoothstep(.028,.066,min(abs(p.x),abs(abs(p.x)-.95)));
        float pane=.5+.5*sin(floor(q.x*1.58)*2.1+floor(q.y*1.58)*1.62);
        float beam=.70+.30*sin(p.y*1.3+time*.53);
        vec3 c=mix(vec3(.15,.43,.65),vec3(.48,.28,.59),pane)*beam;
        c=mix(c,vec3(.065,.09,.16),max(lead*.64,mullion))*(.85+pulse*.29);
        gl_FragColor=vec4(c,visible);
      }`
  }));
  const pillars=compact?13:16;
  const beamGeo=keep(new T.ConeGeometry(1,1,16,1,true));
  const beamMat=keep(new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,uniforms:{visible,pulse},
    vertexShader:`varying vec2 p;void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;uniform float visible,pulse;void main(){
      float form=sin(p.y*3.14159)*(.35+.65*pow(.5+.5*cos(p.x*6.28),4.));
      gl_FragColor=vec4(.22+pulse*.39,.48+pulse*.30,.80,form*visible*(.085+pulse*.13));
    }`,
  }));
  const direction=new T.Vector3(),position=new T.Vector3(),up=new T.Vector3(0,1,0);
  for(let i=0;i<pillars;i++){
    const angle=(i+.5)*tau/pillars;
    const radial=new T.Vector3(Math.sin(angle),0,Math.cos(angle));
    const col=mesh(shaft,limestone);col.position.copy(radial).multiplyScalar(11.9);
    col.scale.y=1.55;
    for(const y of [.53,2.5,4.23,6.06,7.76,9.43,10.75]){
      const ring=mesh(bead,carving);ring.rotation.x=Math.PI*.5;
      ring.position.copy(col.position);ring.position.y=y;
    }
    const between=angle+Math.PI/pillars;
    if(Math.cos(between)>.71)continue;
    const window=new T.Group();room.add(window);
    window.position.set(Math.sin(between)*12.4,6.40,Math.cos(between)*12.4);
    window.rotation.y=between+Math.PI;
    mesh(frame,carving,window);const pane=mesh(glazing,glass,window);pane.position.z=-.065;
    if(i%2===0){
      const high=new T.Vector3(window.position.x*.98,7.7,window.position.z*.98);
      const low=new T.Vector3(window.position.x*.34,.17,window.position.z*.34);
      const beam=mesh(beamGeo,beamMat);
      direction.subVectors(high,low);beam.position.copy(position.copy(high).lerp(low,.5));
      beam.quaternion.setFromUnitVectors(up,direction.clone().normalize());
      beam.scale.set(1.27,direction.length(),1.27);beam.renderOrder=5;
    }
  }
  for(const [r,y,tube] of [[11.7,2.8,.14],[11.7,10.8,.25],[11.0,11.44,.19],[9.1,13.07,.23],[6.3,14.2,.17]]){
    const band=mesh(keep(new T.TorusGeometry(r,tube,8,100)),y>11?gold:carving);
    band.rotation.x=Math.PI*.5;band.position.y=y;
  }
  const ribs=keep(new T.TorusGeometry(9.4,.155,8,46,Math.PI));
  for(let i=0;i<5;i++){
    const vault=mesh(ribs,limestone);vault.rotation.y=i*Math.PI/5;vault.scale.y=.45;vault.position.y=10.4;
  }
  for(const [bottom,top,height,y,mat] of [[5.18,4.85,.30,.15,dark],[4.80,4.50,.24,.42,carving],
      [4.42,4.36,.21,.65,gold],[4.25,4.21,.17,.82,dark]]){
    const base=mesh(keep(new T.CylinderGeometry(top,bottom,height,92)),mat);base.position.y=y;
  }
  for(const [r,y,mat] of [[4.13,.91,rim],[3.64,.92,gold],[2.98,.93,rim],[1.68,.94,gold]]){
    const band=mesh(keep(new T.TorusGeometry(r,.052,6,92)),mat);band.rotation.x=Math.PI*.5;band.position.y=y;
  }
  const mechanisms=[];
  for(const [radius,y] of [[6.55,7.47],[6.99,8.48],[7.58,9.44]]){
    const band=new T.Group();band.position.y=y;room.add(band);mechanisms.push(band);
    for(const delta of [-.11,.11]){
      const rail=mesh(keep(new T.TorusGeometry(radius+delta,.08,7,100)),gold,band);rail.rotation.x=Math.PI*.5;
    }
    const clips=keep(new T.BoxGeometry(.23,.18,.39)),count=compact?31:48,block=new T.InstancedMesh(clips,carving,count);
    const dummy=new T.Object3D();
    for(let i=0;i<count;i++){
      const a=i/count*tau;dummy.position.set(Math.cos(a)*radius,0,Math.sin(a)*radius);
      dummy.rotation.y=-a;dummy.updateMatrix();block.setMatrixAt(i,dummy.matrix);
    }
    band.add(block);
  }
  const domeLight=new T.HemisphereLight(0xffddd7,0x7594c6,1.36);
  const key=new T.DirectionalLight(0xffe6c6,2.0);key.position.set(1,9,10);
  const glow=new T.PointLight(0xffcf97,28,21,1.35);glow.position.copy(center);
  room.add(domeLight,key,glow);
  return {room,update(t,alpha){
    room.visible=alpha>.002;
    time.value=t;visible.value=alpha;
    pulse.value=ease(t,19.12,19.85)*(1-ease(t,20.44,21.8));
    glow.intensity=18+16*ease(t,12.25,16)+98*pulse.value;
    for(const [i,band] of mechanisms.entries()){
      band.rotation.set(.13*Math.sin(t*.47+i),t*(i%2?-.31:.23),.09*Math.cos(t*.56+i));
    }
    for(const mat of materials)mat.opacity=alpha;
  }};
}
