import * as T from '../vendor/three/three.module.min.js';
import {blade,dewCenter,ease,noise} from './sun-world.js';

const tau=2*Math.PI;
const colorBands=[0xff5b57,0xff963a,0xffe98a,0x82e884,0x42dbff,0x8c88ff,0xe587ea];

export function makeDew(scene,renderer,keep,compact){
  const size=compact?256:512;
  const reflected=keep(new T.WebGLRenderTarget(size,size,{depthBuffer:true}));
  const probe=new T.PerspectiveCamera(83,1,.28,230);
  probe.position.copy(dewCenter).add(new T.Vector3(0,.27,.15));
  probe.lookAt(-3,5.7,-47);
  const time={value:0},prism={value:0};
  const droplet=keep(new T.SphereGeometry(1,56,40));
  const vertices=droplet.attributes.position;
  for(let i=0;i<vertices.count;i++){
    const y=vertices.getY(i), spread=1+.17*y-.06*y*y;
    vertices.setXYZ(i,vertices.getX(i)*spread+.09*y,y,vertices.getZ(i)*spread);
  }
  droplet.computeVertexNormals();
  const mesh=new T.Mesh(droplet,keep(new T.ShaderMaterial({
    uniforms:{time,prism,landscape:{value:reflected.texture}},
    vertexShader:`
      varying vec3 local,n,view;
      void main(){
        local=position;n=normalMatrix*normal;
        vec4 p=modelViewMatrix*vec4(position,1.);view=-p.xyz;gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying vec3 local,n,view;uniform float time,prism;uniform sampler2D landscape;
      void main(){
        vec3 N=normalize(n),V=normalize(view);
        float fac=max(0.,dot(N,V)),fresnel=pow(1.-fac,2.4);
        vec2 uv=vec2(.5)-N.xy*(.32+.14*length(N.xy));
        float bend=.015*prism+.004*fresnel;
        vec3 landscapeColor=vec3(texture2D(landscape,uv+vec2(bend,0)).r,
          texture2D(landscape,uv).g,texture2D(landscape,uv-vec2(bend,0)).b);
        vec3 color=mix(landscapeColor*.87+vec3(.01,.055,.058),vec3(.32,.68,.86),fresnel*.81);
        float wedge=local.y*.8+local.x*.36+.09*sin(local.z*5.+time*2.);
        vec3 spectrum=.55+.45*cos((wedge*1.72+vec3(.02,.35,.68))*6.283);
        float light=prism*exp(-abs(local.x*.72-local.y*.31+local.z*.18)*2.9);
        color=mix(color,spectrum,light*.63)+spectrum*light*.23;
        float highlight=pow(max(0.,dot(N,normalize(vec3(-.41,.63,.66)))),43.);
        float caustic=fresnel*pow(.5+.5*sin(local.y*23.+local.x*10.+local.z*7.),5.);
        color+=highlight*vec3(1.,.94,.76)*1.24+caustic*vec3(.41,.70,.78)*.42;
        gl_FragColor=vec4(color,1.);
      }`,
  })));
  mesh.position.copy(dewCenter);
  mesh.scale.set(.36,.29,.32);scene.add(mesh);
  return {update(t,coarse){
    mesh.visible=false;
    if(t<14.1||t>17.61)return;
    time.value=t;prism.value=ease(t,16.02,17.38);
    const resolution=coarse?Math.floor(size/2):size;
    if(reflected.width!==resolution)reflected.setSize(resolution,resolution);
    const target=renderer.getRenderTarget();
    renderer.setRenderTarget(reflected);
    renderer.render(scene,probe);
    renderer.setRenderTarget(target);
    mesh.visible=true;
    mesh.scale.set(.36+.005*Math.sin(t*5),.29,.32);
  }};
}

function streamGeometry(compact){
  const points=[],indices=[],data=[],colors=[];
  const bands=colorBands.map(c=>new T.Color(c)),steps=compact?78:125;
  for(let stream=0;stream<3;stream++){
    for(let i=0;i<bands.length;i++){
      const n=(i-3)/3, start=points.length/3, band=bands[i];
      for(let j=0;j<=steps;j++){
        const u=j/steps,m=Math.sin(u*Math.PI),a=u*(3.25+stream*.37)+stream*.92;
        const arc=(1.34+stream*.34)*Math.pow(u,.74);
        const x=dewCenter.x+Math.sin(a)*8.8*arc*.76+(stream-1)*u*5.7;
        const y=dewCenter.y+(1.8+stream*.56)*m+(2.2+stream*.43)*u+n*(.063+.79*m);
        const z=dewCenter.z-u*(22+stream*4)+3.6*m*Math.cos(a);
        const width=(.036+Math.pow(m,.67)*.205)*(.70+stream*.13);
        for(const cross of [-1,1]){
          points.push(x+width*cross*.22,y+width*cross,z+width*cross*.88);
          data.push(u,(cross+1)/2,stream);
          colors.push(band.r,band.g,band.b);
        }
        if(j){const k=start+j*2;indices.push(k-2,k-1,k,k,k-1,k+1);}
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setIndex(indices);geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geo.setAttribute('flow',new T.Float32BufferAttribute(data,3));
  geo.setAttribute('tint',new T.Float32BufferAttribute(colors,3));
  return geo;
}

export function makeSpectrum(group,keep,compact){
  const time={value:0},extent={value:0},fade={value:0};
  const material=keep(new T.ShaderMaterial({
    uniforms:{time,extent,fade},side:T.DoubleSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`attribute vec3 flow,tint;varying vec3 lane,color;
      uniform float time;
      void main(){
        lane=flow;color=tint;
        vec3 p=position;
        p.y+=sin(flow.x*13.-time*2.35+flow.z)*flow.x*.65;
        p.x+=sin(flow.x*11.+time*1.58+flow.z)*flow.x*.85;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`varying vec3 lane,color; uniform float time,extent,fade;
      void main(){
        float front=1.-smoothstep(extent-.12,extent,lane.x);
        float ribbon=pow(max(0.,1.-abs(lane.y*2.-1.)),.68);
        float pulse=.60+.40*pow(.5+.5*sin(lane.x*46.-time*8.+lane.z*3.),3.);
        vec3 glint=mix(color,vec3(1.,.89,.71),.14*pulse);
        gl_FragColor=vec4(glint,front*ribbon*pulse*fade*.54);
      }`,
  }));
  const ribbons=new T.Mesh(keep(streamGeometry(compact)),material);
  ribbons.frustumCulled=false;group.add(ribbons);
  const incidentCurve=new T.LineCurve3(new T.Vector3(-3,15.6,-72),dewCenter);
  const beam=new T.Mesh(keep(new T.TubeGeometry(incidentCurve,12,.14,9,false)),keep(new T.ShaderMaterial({
    uniforms:{intensity:{value:0}},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    side:T.DoubleSide,
    vertexShader:`varying vec2 coord;void main(){coord=uv;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float intensity;varying vec2 coord;void main(){
      float edge=pow(.5+.5*cos(coord.y*6.283),1.35);
      gl_FragColor=vec4(1.,.79,.32,intensity*(.28+edge*.60));
    }`,
  })));
  group.add(beam);
  return {update(t){
    time.value=t;extent.value=1.18*ease(t,16.45,19.24);
    fade.value=ease(t,16.45,17.87)*(1-ease(t,21.03,23.18));
    ribbons.visible=fade.value>.001;
    const beamStrength=ease(t,15.84,16.36)*(1-ease(t,17.38,18.06));
    beam.visible=beamStrength>.002;beam.material.uniforms.intensity.value=beamStrength*.46;
  }};
}

export function makePetalFlight(group,keep,compact){
  const count=compact?76:153;
  const sheet=keep(blade(1,.27,-.32));
  const material=keep(new T.MeshStandardMaterial({color:0xffffff,vertexColors:true,
    emissive:0xde8709,emissiveIntensity:.61,side:T.DoubleSide,roughness:.48}));
  const petals=new T.InstancedMesh(sheet,material,count);
  petals.instanceMatrix.setUsage(T.DynamicDrawUsage);petals.frustumCulled=false;group.add(petals);
  const flecks=new Float32Array(count*9),colors=new Float32Array(flecks.length);
  const mistGeo=keep(new T.BufferGeometry());
  const dots=new T.Float32BufferAttribute(flecks,3).setUsage(T.DynamicDrawUsage);
  mistGeo.setAttribute('position',dots);mistGeo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const mist=new T.Points(mistGeo,keep(new T.PointsMaterial({vertexColors:true,transparent:true,depthWrite:false,
    blending:T.AdditiveBlending,size:.077,opacity:.74})));
  mist.frustumCulled=false;group.add(mist);
  const dummy=new T.Object3D(),tone=new T.Color(),point=new T.Vector3();
  const path=Array.from({length:count},(_,i)=>{
    tone.setHSL(.073+.084*noise(i+55),.91,.54+noise(i+71)*.14);
    petals.setColorAt(i,tone);
    for(let j=0;j<3;j++){
      tone.setHex(colorBands[(i+j*2)%7]);
      colors.set([tone.r,tone.g,tone.b],i*9+j*3);
    }
    return {start:17.81+noise(i+37)*1.77,release:21.40+noise(i+95)*1.12,
      angle:noise(i+2)*tau,speed:.76+noise(i+25)*1.2,radius:1.04+noise(i+59)*5.7,
      depth:-19-noise(i+67)*22,scale:.15+noise(i+121)**2*.63};
  });
  function sample(i,t,target){
    const p=path[i],age=Math.max(0,t-p.start);
    const swirl=p.angle+age*p.speed, lift=ease(age,0,2.35);
    return target.set(Math.sin(swirl)*p.radius*(.56+.53*lift)+Math.sin(age*1.53)*1.43,
      .72+lift*(1.55+p.radius*.47)+.85*Math.cos(swirl*.76)+.25*Math.sin(t*3+i),
      p.depth-age*(1.28+noise(i+28)*1.89)+Math.cos(swirl)*3.02);
  }
  return {count,sample,release:i=>path[i].release,update(t,coarse){
    petals.visible=mist.visible=t>17.8&&t<23.78;
    if(!petals.visible)return;
    for(let i=0;i<count;i++){
      const p=path[i],age=t-p.start;
      sample(i,t,dummy.position);
      dummy.rotation.set(t*1.87+i,t*2.11+i*2.4,Math.sin(t*2.2+i)*1.3+i);
      const scale=(coarse&&i%3===0?0:p.scale)*ease(age,0,.51)*(1-ease(t,p.release-.15,p.release+.32));
      dummy.scale.setScalar(scale);dummy.updateMatrix();petals.setMatrixAt(i,dummy.matrix);
      for(let j=0;j<3;j++){
        sample(i,t-j*.093,point);
        const visible=age>0&&t<p.release+.34;
        dots.setXYZ(i*3+j,point.x+.19*Math.sin(i+j*3+t),visible?point.y+j*.10:-100,point.z+j*.13);
      }
    }
    mist.material.opacity=.83*(1-ease(t,22,23.12));
    petals.instanceMatrix.needsUpdate=dots.needsUpdate=true;
  }};
}
