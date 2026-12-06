import * as T from '../vendor/three/three.module.min.js';

export const ease=T.MathUtils.smoothstep;
export const noise=i=>T.MathUtils.euclideanModulo(Math.sin(i*12.9898+78.233)*43758.5453,1);
export const dewCenter=new T.Vector3(1.7,1.36,-22);
const tau=2*Math.PI;
const grainGLSL=`
  float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float grain(vec2 p){
    vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
  }
  float clouds(vec2 p){
    return grain(p)*.58+grain(p*2.15+8.)*.26+grain(p*4.49-4.)*.11+grain(p*9.1)*.05;
  }
`;

function terrain(x,z){
  const distant=ease(-z,16,75);
  return .19*Math.sin(x*.27+z*.15)+.17*Math.cos(z*.32-x*.1)
    +distant*(1.55+1.35*Math.cos(x*.123+z*.087)+.84*Math.sin(x*.228+z*.178));
}

export function makeSunWorld(scene,keep,compact){
  const group=new T.Group();scene.add(group);
  const time={value:0},day={value:0},opacity={value:0},wave={value:-70};
  const sunPosition=new T.Vector3(-3,-8,-72);
  const sky=new T.Mesh(keep(new T.SphereGeometry(144,36,22)),keep(new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,transparent:true,
    uniforms:{time,day,opacity,sun:{value:sunPosition}},
    vertexShader:`varying vec3 world;void main(){world=(modelMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}`,
    fragmentShader:`
      varying vec3 world; uniform float time,day,opacity; uniform vec3 sun;
      ${grainGLSL}
      void main(){
        vec3 ray=normalize(world-cameraPosition), toward=normalize(sun-cameraPosition);
        float horizon=exp(-abs(ray.y)*5.5), light=max(0.,dot(ray,toward));
        vec3 top=mix(vec3(.037,.045,.147),vec3(.05,.46,.75),day);
        vec3 low=mix(vec3(.25,.145,.29),vec3(.96,.57,.29),day);
        vec3 color=mix(top,low,horizon*.91);
        vec2 p=vec2(atan(ray.x,-ray.z)*3.3,ray.y*10.)+vec2(time*.019,0);
        float cloud=clouds(p*2.+vec2(clouds(p+19.)*.82,0.));
        float fray=smoothstep(.43,.69,cloud)*smoothstep(-.05,.14,ray.y)*(1.-smoothstep(.45,.86,ray.y));
        vec3 shade=mix(vec3(.15,.16,.28),vec3(.96,.78,.74),day);
        shade+=vec3(.31,.14,.026)*pow(light,10.)*day;
        color=mix(color,shade,fray*.88);
        float rays=pow(.5+.5*sin(atan(ray.y-toward.y,ray.x-toward.x)*19.+time*.27),5.);
        color+=vec3(1.,.51,.19)*pow(light,31.)*(.25+.75*day)*(.36+rays*.22);
        gl_FragColor=vec4(color,opacity);
      }`,
  })));
  sky.renderOrder=-5;group.add(sky);
  const sun=new T.Mesh(keep(new T.SphereGeometry(12.2,56,36)),keep(new T.ShaderMaterial({
    uniforms:{time,opacity},transparent:true,
    vertexShader:`varying vec3 local,n,view;void main(){local=normalize(position);n=normalMatrix*normal;
      vec4 p=modelViewMatrix*vec4(position,1.);view=-p.xyz;gl_Position=projectionMatrix*p;}`,
    fragmentShader:`
      varying vec3 local,n,view;uniform float time,opacity;
      ${grainGLSL}
      void main(){
        vec2 p=vec2(atan(local.x,local.z)*2.8,local.y*5.2);
        float churn=clouds(p*1.3+vec2(time*.26,-time*.11));
        float cells=clouds(p*4.+vec2(churn*2.6,-churn*1.4)+vec2(time*.39,time*.21));
        float flare=smoothstep(.26,.69,churn*.64+cells*.36);
        float limb=pow(1.-max(0.,dot(normalize(n),normalize(view))),2.1);
        vec3 fire=mix(vec3(.91,.18,.018),vec3(1.,.85,.29),flare);
        fire=mix(fire,vec3(1.,.54,.063),limb*.51);
        fire+=vec3(.15,.13,.057)*smoothstep(.61,.76,cells);
        gl_FragColor=vec4(fire,opacity);
      }`,
  })));
  group.add(sun);
  const hills=keep(new T.PlaneGeometry(200,158,compact?70:125,compact?68:112));
  hills.rotateX(-Math.PI/2);hills.translate(0,0,-53);
  const position=hills.attributes.position;
  for(let i=0;i<position.count;i++)position.setY(i,terrain(position.getX(i),position.getZ(i)));
  hills.computeVertexNormals();
  const ground=new T.Mesh(hills,keep(new T.ShaderMaterial({
    uniforms:{day,opacity,wave},transparent:true,
    vertexShader:`
      varying vec3 world,n;void main(){world=position;n=normal;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`
      varying vec3 world,n;uniform float day,opacity,wave;
      ${grainGLSL}
      void main(){
        float light=day*smoothstep(-6.,7.,world.z-wave);
        float front=exp(-abs(world.z-wave)*.19)*day;
        float texture=clouds(world.xz*.87);
        float rows=.5+.5*sin(world.x*3.1+sin(world.z*.31)*.72);
        vec3 shade=mix(vec3(.045,.11,.14),vec3(.133,.38,.105),light);
        vec3 lit=mix(shade,mix(vec3(.31,.56,.14),vec3(.65,.54,.23),texture),light*rows*.26);
        lit*=.70+texture*.39+.23*max(0.,dot(n,normalize(vec3(-.25,.68,-.58))));
        float fog=1.-exp(-distance(world,cameraPosition)*.022);
        vec3 mist=mix(vec3(.19,.178,.33),vec3(.53,.50,.29),day);
        gl_FragColor=vec4(mix(lit,mist,fog*.67)+front*vec3(.18,.139,.043),opacity);
      }`,
  })));
  group.add(ground);
  const ambient=new T.HemisphereLight(0xffebce,0x354c49,.65);
  const key=new T.DirectionalLight(0xffe6a1,2.25);key.position.set(-5,8,2);
  group.add(ambient,key);
  const fog=new T.FogExp2(0x95816e,.037);
  return {group,update(t,alpha){
    time.value=t;opacity.value=alpha;group.visible=alpha>.001;
    day.value=ease(t,8.85,13.1);wave.value=T.MathUtils.lerp(14,-66,ease(t,9.43,15.28));
    sunPosition.y=T.MathUtils.lerp(-9.8,15.6,ease(t,8.55,13.15))+.85*ease(t,18,21);
    sun.position.copy(sunPosition);
    ambient.intensity=.33+day.value*1.06;key.intensity=.23+day.value*2.15;
    fog.color.setRGB(.19+day.value*.35,.19+day.value*.28,.29+day.value*.12);
    scene.fog=fog;
  }};
}

// A cambered blade with raised midrib; used for the petals, leaves and flying petals.
export function blade(length,width,curl,leaf=false,long=12,across=6){
  const positions=[],indices=[],colors=[];
  for(let i=0;i<=long;i++){
    const u=i/long, taper=Math.sin(Math.PI*u)**(leaf?.78:.62);
    for(let j=0;j<=across;j++){
      const v=j/across*2-1;
      const edge=leaf?1+.075*Math.sin(u*48.)*Math.abs(v)**3:1;
      positions.push(length*u,width*taper*v*edge,
        curl*u*u+.13*width*taper*(1-v*v)+.065*width*taper*Math.sin(u*16)*v);
      const rib=Math.exp(-Math.abs(v)*65)*.20;
      const vein=leaf?.08*Math.max(0,Math.cos(u*52+Math.abs(v)*11)):0;
      const lum=.80+.25*u+rib+vein-.19*Math.abs(v)**3;
      colors.push(lum,lum,lum);
      if(i&&j){
        const p=i*(across+1)+j;
        indices.push(p,p-across-1,p-1,p-1,p-across-1,p-across-2);
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setIndex(indices);geo.computeVertexNormals();
  return geo;
}

function petals(detail){
  const source=blade(.83,.157,-.235,false,detail?12:5,detail?6:3);
  const points=[],closed=[],colors=[];
  const sides=[0xffaa0c,0xffcf21,0xffe15a,0xf6a615].map(hex=>new T.Color(hex));
  const open=new T.Vector3(),bud=new T.Vector3(),local=new T.Vector3();
  const geo=source.toNonIndexed(),p=geo.attributes.position,c=geo.attributes.color;
  for(let ring=0;ring<2;ring++){
    const count=ring===0?(detail?21:16):(detail?15:9);
    for(let j=0;j<count;j++){
      const id=j+ring*21,angle=j/count*tau+ring*.145+.09*(noise(id)-.5);
      const size=(ring===0?1:.74)*(.86+.25*noise(id+30));
      const radius=ring===0?.37:.34;
      const cosine=Math.cos(angle),sine=Math.sin(angle);
      for(let i=0;i<p.count;i++){
        local.fromBufferAttribute(p,i).multiplyScalar(size);
        const radial=radius+local.x;
        open.set(radial*cosine-local.y*sine,radial*sine+local.y*cosine,local.z+.042*Math.sin(j+local.x*7)-ring*.062);
        const fold=radius-local.x*.37;
        bud.set(fold*cosine-local.y*sine*.42,fold*sine+local.y*cosine*.42,.10+local.x*.72);
        points.push(open.x,open.y,open.z);closed.push(bud.x,bud.y,bud.z);
        const color=sides[id%4], variation=c.getX(i)*(.76+.25*ease(local.x,.03,.35));
        colors.push(color.r*variation,color.g*variation,color.b*variation);
      }
    }
  }
  source.dispose();geo.dispose();
  const result=new T.BufferGeometry();
  result.setAttribute('position',new T.Float32BufferAttribute(points,3));
  result.setAttribute('closed',new T.Float32BufferAttribute(closed,3));
  result.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  result.computeVertexNormals();return result;
}

function centerGeometry(detail){
  const surface=new T.SphereGeometry(1,detail?30:14,detail?18:8);surface.scale(.48,.48,.145);
  const source=new T.IcosahedronGeometry(1,0),point=source.attributes.position;
  const skin=surface.toNonIndexed(),base=skin.attributes.position.array;
  const points=Array.from(base),colors=[];
  const baseColor=new T.Color(0x442314),seedColor=new T.Color();
  for(let i=0;i<base.length/3;i++)colors.push(baseColor.r,baseColor.g,baseColor.b);
  const seeds=detail?236:50;
  for(let i=0;i<seeds;i++){
    const fraction=Math.sqrt((i+.5)/seeds),a=i*2.39996323;
    const r=fraction*.451,x=r*Math.cos(a),y=r*Math.sin(a),z=.142*Math.sqrt(1-fraction*fraction);
    const size=.017+.011*noise(i+9);
    seedColor.setHSL(.077+noise(i)*.055,.7,.14+.32*noise(i+29)+.12*fraction);
    for(let j=0;j<point.count;j++){
      points.push(x+point.getX(j)*size,y+point.getY(j)*size,z+point.getZ(j)*size*1.06);
      colors.push(seedColor.r,seedColor.g,seedColor.b);
    }
  }
  source.dispose();skin.dispose();surface.dispose();
  const result=new T.BufferGeometry();
  result.setAttribute('position',new T.Float32BufferAttribute(points,3));
  result.setAttribute('color',new T.Float32BufferAttribute(colors,3));result.computeVertexNormals();
  return result;
}

export function makeField(group,keep,compact){
  const flower=[];
  const rows=compact?15:20,columns=compact?15:22;
  for(let j=0;j<rows;j++)for(let i=0;i<columns;i++){
    const id=j*columns+i,x=(i-(columns-1)/2)*2.29+(noise(id)-.5)*1.6;
    const z=5-j*2.85+(noise(id+74)-.5)*2.0;
    if(Math.abs(x)<.95&&z>-29||Math.abs(x-dewCenter.x)<1.9&&Math.abs(z-dewCenter.z)<2.1)continue;
    flower.push({x,z,y:terrain(x,z),height:1.04+noise(id+12)*1.57,size:.41+noise(id+55)*.45,phase:noise(id+34)*tau});
  }
  for(const [x,z,height,size] of [[-1.95,-5.7,2.47,1.19],[2.17,-10.65,2.65,1.16],[-2.35,-14.5,2.38,1.19],
    [2.83,-17.2,2.70,1.19],[3.04,-22.85,2.86,1.24],[-1.60,-26.65,2.60,1.18],
    [-2.8,-34.9,3.55,1.36],[1.6,-37.4,3.35,1.35],[-1.10,-40.3,3.17,1.13],[3.0,-44,3.7,1.30]]){
    flower.push({x,z,y:terrain(x,z),height,size,phase:noise(x)*tau});
  }
  const count=flower.length;
  const colors=(hex,extra={})=>keep(new T.MeshStandardMaterial({color:hex,roughness:.72,side:T.DoubleSide,...extra}));
  const stalk=keep(new T.CylinderGeometry(.036,.073,1,7));stalk.translate(0,.5,0);
  const stems=new T.InstancedMesh(stalk,colors(0x5ca237),count);
  const leafShape=keep(blade(1,.31,.25,true,7,4));
  const leafMaterial=colors(0x54a940,{vertexColors:true,roughness:.57,emissive:0x122916,emissiveIntensity:.31});
  const leaves=new T.InstancedMesh(leafShape,leafMaterial,count*3);
  const centerMaterial=colors(0xffffff,{vertexColors:true,emissive:0x63370d,emissiveIntensity:.39});
  const petalMaterial=colors(0xffffff,{vertexColors:true,roughness:.53,emissive:0xc87a10,emissiveIntensity:.67});
  petalMaterial.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec3 closed; attribute float bloom;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',
      'vec3 transformed=mix(closed,position,smoothstep(0.,1.,bloom));');
  };
  const near=10,far=count-near;
  const sets=[false,true].map(detail=>{
    const size=detail?near:far;
    const geometry=keep(petals(detail));
    const bloom=new T.InstancedBufferAttribute(new Float32Array(size),1);
    geometry.setAttribute('bloom',bloom);
    const blossoms=new T.InstancedMesh(geometry,petalMaterial,size);
    const centers=new T.InstancedMesh(keep(centerGeometry(detail)),centerMaterial,size);
    return {blossoms,centers,bloom};
  });
  const meshes=[stems,leaves,...sets.flatMap(({blossoms,centers})=>[blossoms,centers])];
  const heroLeaf=new T.Mesh(keep(blade(1,.31,.16,true)),leafMaterial);
  heroLeaf.position.copy(dewCenter).add(new T.Vector3(.82,-.24,.04));
  heroLeaf.rotation.set(1.37,.04,Math.PI+.10,'ZYX');heroLeaf.scale.set(1.34,1.38,1.02);
  group.add(heroLeaf);
  for(const mesh of meshes){
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.frustumCulled=false;group.add(mesh);
  }
  const pose=new T.Object3D(),up=new T.Vector3(0,1,0),axis=new T.Vector3(),direction=new T.Vector3();
  const color=new T.Color();
  flower.forEach((f,i)=>{
    color.setHSL(.22+.10*noise(i+50),.50,.43+noise(i)*.16);
    for(let j=0;j<3;j++)leaves.setColorAt(i*3+j,color);
  });
  return {update(t,coarse,opacity){
    const limit=coarse?Math.floor(count*.78):count;
    // Keep near hero plants in the active set on slower devices.
    for(const mesh of meshes){
      mesh.visible=t>=8.45&&opacity>.005;
      mesh.material.transparent=opacity<.999;
      mesh.material.opacity=opacity;
    }
    if(t<8.45||opacity<=.005){heroLeaf.visible=false;return;}
    heroLeaf.visible=t>13.4&&t<21.5;
    for(let i=0;i<count;i++){
      const {x,y,z,height,size,phase}=flower[i];
      const wake=10.34+(5-z)*.076+Math.abs(x)*.026+.46*noise(i+53);
      const grow=.28+.72*ease(t,wake,wake+1.45);
      const open=ease(t,wake+.47,wake+1.89);
      const active=i<limit||z>-34||i>=far;
      const h=height*grow, sway=Math.sin(t*1.83+phase)*h*.12;
      const tilt=Math.cos(t*1.56+phase)*h*.084;
      pose.position.set(x,y,z);
      axis.set(sway,h,tilt);pose.quaternion.setFromUnitVectors(up,direction.copy(axis).normalize());
      pose.scale.set(active?1:0,axis.length(),active?1:0);
      pose.updateMatrix();stems.setMatrixAt(i,pose.matrix);
      for(let j=0;j<3;j++){
        const fraction=.27+j*.175;
        pose.position.set(x+sway*fraction,y+h*fraction,z+tilt*fraction);
        pose.rotation.set(Math.PI*.29+j*.24,phase+j*2.89,.12+j*.23);
        pose.scale.setScalar(active?h*(.36+j*.032)*(.21+.79*ease(t,wake+j*.1,wake+1.3)):0);
        pose.updateMatrix();leaves.setMatrixAt(i*3+j,pose.matrix);
      }
      pose.position.set(x+sway,y+h,z+tilt);
      pose.rotation.set(-.18-.27*noise(i),Math.sin(phase)*(.52-.26*open)-.20*open+open*.13*Math.sin(t*.72+z*.18),.15*Math.sin(t+phase));
      pose.scale.setScalar(active?size*(.35+.65*grow)*(1-.18*(1-open)):0);
      const {blossoms,centers,bloom}=sets[i<far?0:1],slot=i<far?i:i-far;
      pose.updateMatrix();centers.setMatrixAt(slot,pose.matrix);blossoms.setMatrixAt(slot,pose.matrix);
      bloom.setX(slot,open);
    }
    for(const mesh of meshes)mesh.instanceMatrix.needsUpdate=true;
    for(const {bloom} of sets)bloom.needsUpdate=true;
  }};
}
