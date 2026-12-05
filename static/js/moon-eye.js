import * as T from '../vendor/three/three.module.min.js';

const tau=Math.PI*2;
const random=i=>T.MathUtils.euclideanModulo(Math.sin(i*129.61+43.1)*32719.55,1);
const eyeY=-4.15, eyeZ=-29;
const surfaceVertex=`
  varying vec2 vUv; varying vec3 vLocal;
  void main(){vUv=uv; vLocal=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
`;
const irisNoise=`
  float random(vec2 p){return fract(sin(dot(p,vec2(125.1,395.7)))*43758.54);}
  float smoothNoise(vec2 p){vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(random(i),random(i+vec2(1,0)),f.x),mix(random(i+vec2(0,1)),random(i+1.),f.x),f.y);}
`;

export function makeEye(parent,keep,compact,lunar){
  const group=new T.Group();
  group.position.set(0,eyeY,eyeZ);
  parent.add(group);
  const opacity={value:0}, time={value:0}, pupil={value:0}, aperture={value:0};
  const ball=new T.Mesh(keep(new T.PlaneGeometry(10.24,4.7,compact?48:80,36)),
    keep(new T.ShaderMaterial({
      uniforms:{opacity,time,pupil,aperture,lunar},transparent:true,
      vertexShader:surfaceVertex,
      fragmentShader:`
        varying vec3 vLocal; uniform float opacity,time,pupil,aperture; uniform sampler2D lunar;
        ${irisNoise}
        void main(){
          vec2 pos=vLocal.xy;
          float outline=pow(max(0.,cos(pos.x/5.15*1.5708)),.78);
          float drift=.16*sin(pos.x*.45);
          if(pos.y>2.16*outline*aperture+drift || pos.y < -1.88*outline*aperture-drift) discard;
          vec2 gaze=vec2(.26*sin(time*1.5)*(1.-pupil),.07);
          vec2 p=pos-gaze;
          float r=length(p),a=atan(p.y,p.x);
          float shade=clamp(1.-abs(pos.y)*.27-abs(pos.x)*.11,.12,1.);
          float vessels=pow(max(0.,sin(pos.x*8.+pos.y*19.+smoothNoise(pos*5.)*4.)),12.);
          vec3 white=mix(vec3(.35,.225,.34),vec3(.69,.85,.96),shade)
            +vessels*(1.-shade)*vec3(.11,.007,.046);
          float radius=1.62+pupil*.60;
          float ring=r/radius;
          float streak=smoothNoise(vec2(a*96.,r*3.))+smoothNoise(vec2(a*45.+sin(r*9.)*2.,r*7.))*.65;
          float veins=sin(a*105.+r*23.+6.*smoothNoise(vec2(a*15.,r*8.)));
          vec3 iris=mix(vec3(.16,.27,.68),vec3(.28,.92,.89),clamp(streak+veins*.19-.27,0.,1.));
          iris=mix(iris,vec3(.67,.26,.78),smoothstep(.2,.8,smoothNoise(vec2(a*7.,r*4.)))*.57);
          vec2 moonUV=p/radius*.46+vec2(.55+time*.014,.52);
          iris+=texture2D(lunar,moonUV).rgb*vec3(.46,.51,.63)*smoothstep(.17,.95,pupil+.35);
          vec2 moonlet=p-vec2(-.66,.70);
          float moonDisk=1.-smoothstep(.34,.38,length(moonlet));
          float craters=texture2D(lunar,moonlet*.76+vec2(.60,.54)).r;
          iris=mix(iris,vec3(.57,.71,.83)*craters*(1.2+moonlet.y),
            moonDisk*smoothstep(.02,.24,pupil)*(1.-smoothstep(.55,.95,pupil)));
          iris*=.27+.79*(1.-smoothstep(.78,.99,ring));
          iris+=vec3(.56,.64,.97)*exp(-abs(ring-.85)*32.)*.2;
          float well=.42+pupil*1.68;
          if(pupil>.61 && r<well*smoothstep(.61,.95,pupil)) discard;
          vec3 pit=vec3(.003,.004,.019)+vec3(.13,.11,.32)*exp(-abs(r-well)*19.);
          iris=mix(pit,iris,smoothstep(well-.075,well+.035,r));
          vec3 color=mix(white,iris,1.-smoothstep(radius-.04,radius+.07,r));
          vec2 gleam=(p-vec2(-.49,.62))*vec2(.87,2.1);
          color+=exp(-dot(gleam,gleam)*24.)*vec3(.8,.96,1.)*(1.-pupil);
          color+=exp(-dot(p-vec2(.57,-.46),p-vec2(.57,-.46))*52.)*vec3(.28,.54,.89)*(1.-pupil);
          gl_FragColor=vec4(color,opacity);
        }`,
    })));
  const ballPoints=ball.geometry.attributes.position;
  for(let i=0;i<ballPoints.count;i++){
    const x=ballPoints.getX(i),y=ballPoints.getY(i);
    ballPoints.setZ(i,.65*Math.max(0,1-(x/5.2)**2-(y/3.0)**2));
  }
  ball.frustumCulled=false;
  group.add(ball);
  const lids=[1,-1].map(side=>{
    const geometry=keep(new T.PlaneGeometry(10.4,1,compact?58:86,12));
    const material=keep(new T.ShaderMaterial({
      uniforms:{opacity,time,side:{value:side}},transparent:true,side:T.DoubleSide,
      vertexShader:surfaceVertex,
      fragmentShader:`
        varying vec2 vUv; varying vec3 vLocal; uniform float opacity,time,side;
        ${irisNoise}
        void main(){
          float fold=exp(-abs(vUv.y-.27-.055*cos(vLocal.x))*14.);
          float rim=exp(-vUv.y*44.);
          float lashes=pow(.5+.5*sin(vLocal.x*43.+vUv.y*24.),10.)*exp(-vUv.y*18.);
          float noise=smoothNoise(vLocal.xy*21.);
          float sweep=pow(max(0.,cos(vLocal.x*.48+vLocal.y*.6+time*.19)),3.);
          vec3 color=vec3(.028,.039,.096)+fold*vec3(.18,.13,.34)+rim*vec3(.31,.43,.69)
            +lashes*vec3(.13,.12,.19)+noise*vec3(.038,.039,.085)+sweep*vec3(.065,.098,.16);
          color*=side>0.?1.:.76;
          float shape=smoothstep(0.,.09,1.-abs(vUv.x-.5)*2.)*(1.-smoothstep(.71,1.,vUv.y));
          gl_FragColor=vec4(color,opacity*shape);
        }`,
    }));
    const mesh=new T.Mesh(geometry,material);
    mesh.frustumCulled=false;
    mesh.renderOrder=2;
    group.add(mesh);
    return {mesh,side};
  });
  return {group,update(t,alpha,open,dilation){
    group.visible=alpha>0;
    if(!group.visible)return;
    opacity.value=alpha;
    pupil.value=dilation;
    aperture.value=open;
    time.value=t;
    for(const {mesh,side} of lids){
      const positions=mesh.geometry.attributes.position,uv=mesh.geometry.attributes.uv;
      for(let i=0;i<positions.count;i++){
        const x=(uv.getX(i)-.5)*10.4, blend=uv.getY(i);
        const arch=Math.pow(Math.max(0,Math.cos(x/5.2*Math.PI*.5)),.78);
        const margin=(side>0?2.16:1.88)*open*arch+(!open?0:.16*Math.sin(x*.45));
        const y=side*T.MathUtils.lerp(margin,(side>0?3.42:2.86)*arch+.22,blend);
        const z=.78-.10*blend-.36*(x/5.2)**2+.21*Math.sin(blend*Math.PI)*arch;
        positions.setXYZ(i,x,y,z);
      }
      positions.needsUpdate=true;
    }
    // At rest the two overlapping lids hide the iris. The inner arc opens as one surface.
    ball.visible=open>.06;
  }};
}

export function makeVortex(parent,keep,compact,lunar){
  const group=new T.Group();
  group.position.set(0,eyeY,eyeZ-.75);
  parent.add(group);
  const time={value:0}, fade={value:0};
  const geometry=keep(new T.CylinderGeometry(3.0,5.25,43,compact?36:56,18,true));
  geometry.rotateX(-Math.PI/2);
  geometry.translate(0,0,-21.5);
  group.add(new T.Mesh(geometry,keep(new T.ShaderMaterial({
    side:T.DoubleSide,transparent:true,depthWrite:false,
    uniforms:{time,fade,lunar},
    vertexShader:surfaceVertex,
    fragmentShader:`
      varying vec3 vLocal; varying vec2 vUv; uniform float time,fade; uniform sampler2D lunar;
      ${irisNoise}
      void main(){
        float z=-vLocal.z, angle=vUv.x;
        float screw=angle*25.1327+z*.51-time*5.4;
        float streak=pow(max(0.,sin(screw)),8.);
        float swirl=sin(angle*56.55-z*.76+time*5.5);
        float veil=pow(.5+.5*swirl,3.)*smoothNoise(vec2(angle*29.+z*.32,z*.55-time*2.6));
        float ribs=pow(max(0.,sin(z*1.9-time*9.+angle*18.85)),16.);
        float rock=texture2D(lunar,vec2(fract(angle+z*.009),fract(z*.085-time*.32))).r;
        vec3 col=mix(vec3(.13,.27,.74),vec3(.48,.16,.68),.5+.5*sin(angle*12.566+z*.33-time));
        col*=.21+veil*.76+streak*.4+rock*.24;
        col+=ribs*streak*vec3(.44,.62,.75);
        gl_FragColor=vec4(col,fade*smoothstep(0.,4.,z)*(.42+veil*.5));
      }`,
  }))));
  const count=compact?85:180, dummy=new T.Object3D();
  const mirror=keep(new T.OctahedronGeometry(1,0));
  const material=keep(new T.MeshBasicMaterial({color:0xffffff,transparent:true}));
  const shards=new T.InstancedMesh(mirror,material,count);
  shards.frustumCulled=false;
  group.add(shards);
  const tint=new T.Color();
  for(let i=0;i<count;i++){
    tint.setHSL(.49+random(i)*.35,.67,.40+random(i+67)*.43);
    shards.setColorAt(i,tint);
  }
  function sample(i,t,target){
    const depth=T.MathUtils.euclideanModulo(random(i+31)*42-(t-24.65)*(8+random(i+68)*5),42);
    const phase=i*2.399+depth*.21+(t-24.65)*(1.70+random(i+54)*.6);
    const radius=.45+random(i+12)*4.7;
    return target.set(Math.cos(phase)*radius,Math.sin(phase)*radius,-depth);
  }
  return {group,count,sample(i,t,target){return sample(i,t,target).add(group.position);},update(t,alpha){
    group.visible=alpha>0;
    if(!group.visible)return;
    time.value=t;
    fade.value=alpha;
    material.opacity=alpha;
    for(let i=0;i<count;i++){
      sample(i,t,dummy.position);
      const scale=.035+random(i+18)**3*.29;
      dummy.scale.set(scale,scale*(.52+random(i+52)),scale*.20);
      dummy.rotation.set(t*1.1+i,t*(1+random(i+89))+i,t+i*.26);
      dummy.updateMatrix();
      shards.setMatrixAt(i,dummy.matrix);
    }
    shards.instanceMatrix.needsUpdate=true;
  }};
}
