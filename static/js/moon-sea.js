import * as T from '../vendor/three/three.module.min.js';

const surfaceY=-2.2;
const lunarCenter=new T.Vector3(0,12,-53);
const lunarRadius=13;
const noiseGLSL=`
  float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float noise(vec2 p){
    vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
  }
  float fbm(vec2 p){return noise(p)*.54+noise(p*2.08)*.27+noise(p*4.15)*.13+noise(p*8.21)*.06;}
`;
const worldVertex=`
  varying vec2 vUv; varying vec3 world, normalWorld;
  void main(){vUv=uv; world=(modelMatrix*vec4(position,1.)).xyz;
  normalWorld=normalize(mat3(modelMatrix)*normal);
  gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}
`;

function moonTexture(keep){
  const canvas=document.createElement('canvas');
  canvas.width=1024;
  canvas.height=512;
  const ctx=canvas.getContext('2d');
  const pixels=ctx.createImageData(canvas.width,canvas.height);
  for(let y=0;y<canvas.height;y++){
    for(let x=0;x<canvas.width;x++){
      const bands=Math.sin(x*.021+Math.sin(y*.049)*2.1)*Math.cos(y*.031-x*.012);
      const ridges=Math.sin(x*.055-y*.062)*Math.sin(y*.078+x*.039);
      const grain=((x*431+y*967+x*y*17)%137)/137;
      const level=149+bands*26+ridges*16+grain*21;
      pixels.data.set([level*.96,level,level*1.07,255],(y*canvas.width+x)*4);
    }
  }
  ctx.putImageData(pixels,0,0);
  for(let i=0;i<253;i++){
    const x=(i*339.152)%1024,y=(i*113.66)%512,r=3+Math.pow(((i*97)%257)/257,3)*46;
    for(const offset of [-1024,0,1024]){
      const gray=ctx.createRadialGradient(x+offset-r*.18,y-r*.20,0,x+offset,y,r);
      gray.addColorStop(0,'rgba(44,55,78,.63)');
      gray.addColorStop(.58,'rgba(74,82,106,.44)');
      gray.addColorStop(.77,'rgba(46,58,80,.30)');
      gray.addColorStop(.89,'rgba(224,231,236,.58)');
      gray.addColorStop(1,'rgba(192,207,230,0)');
      ctx.fillStyle=gray;
      ctx.fillRect(x+offset-r,y-r,2*r,2*r);
    }
  }
  const texture=keep(new T.CanvasTexture(canvas));
  texture.wrapS=T.RepeatWrapping;
  return texture;
}

export function makeSea(scene,keep,compact){
  const group=new T.Group();
  scene.add(group);
  const time={value:0}, night={value:0}, submerged={value:0}, surreal={value:0};
  const lunar={value:moonTexture(keep)};
  const sky=new T.Mesh(keep(new T.SphereGeometry(115,24,16)),keep(new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{time,night,submerged,surreal,moonPosition:{value:lunarCenter}},
    vertexShader:worldVertex,
    fragmentShader:`
      varying vec3 world; uniform float time,night,submerged,surreal; uniform vec3 moonPosition;
      ${noiseGLSL}
      void main(){
        vec3 ray=normalize(world-cameraPosition);
        float horizon=exp(-abs(ray.y)*10.);
        float angle=max(0.,dot(ray,normalize(moonPosition-cameraPosition)));
        vec2 st=vec2(atan(ray.x,-ray.z),ray.y);
        float clouds=pow(max(0.,fbm(st*vec2(9.,39.)+vec2(time*.1,0.))-.4),1.25);
        vec3 sky=vec3(.009,.014,.042)+horizon*vec3(.04,.081,.176)
          +pow(angle,48.)*vec3(.08,.14,.26)+clouds*vec3(.17,.18,.32);
        vec2 grid=st*vec2(280.,135.);
        float star=step(.987,hash(floor(grid)))*max(0.,1.-length(fract(grid)-.5)*2.);
        sky+=star*vec3(.42,.60,1.)*smoothstep(.0,.08,ray.y);
        float rays=pow(max(0.,sin(st.x*31.+ray.y*4.+time*.8)),8.)*.50
          +pow(max(0.,sin(st.x*17.-time*.7)),14.)*.50;
        vec3 water=vec3(.008,.025,.060)+pow(max(0.,ray.y+.32),3.)*
          (vec3(.065,.24,.31)+rays*vec3(.15,.43,.48));
        water+=fbm(st*23.+time*.15)*vec3(.015,.05,.083);
        float waterline=4.*submerged*(1.-submerged);
        water+=waterline*(rays*.52+clouds*.38)*vec3(.05,.29,.43);
        water=mix(water,sky*1.12+vec3(.027,.009,.056),surreal);
        gl_FragColor=vec4(mix(sky,water,submerged)*night,1.);
      }`,
  })));
  sky.renderOrder=-10;
  group.add(sky);

  const moon=new T.Mesh(keep(new T.SphereGeometry(lunarRadius,compact?48:80,40)),
    keep(new T.ShaderMaterial({
      uniforms:{lunar,night,submerged},
      vertexShader:worldVertex,
      fragmentShader:`
        varying vec2 vUv; varying vec3 world,normalWorld;
        uniform sampler2D lunar; uniform float night,submerged;
        void main(){
          vec3 n=normalize(normalWorld),eye=normalize(cameraPosition-world);
          float limb=pow(1.-max(0.,dot(n,eye)),2.3);
          float light=max(0.,dot(n,normalize(vec3(-.57,.58,.67))));
          vec3 stone=texture2D(lunar,vUv).rgb;
          stone=pow(stone,vec3(1.7))*(.25+light*1.30)*vec3(.87,.96,1.16);
          vec3 color=stone+limb*vec3(.085,.15,.25)+pow(light,14.)*vec3(.125,.101,.063);
          gl_FragColor=vec4(color*night*(1.-submerged),1.);
        }`,
    })));
  moon.position.copy(lunarCenter);
  moon.rotation.set(.16,.55,-.19);
  group.add(moon);

  const ocean=new T.Mesh(keep(new T.PlaneGeometry(170,170,compact?42:70,compact?64:104)),
    keep(new T.ShaderMaterial({
      side:T.DoubleSide,transparent:true,
      uniforms:{lunar,time,night,submerged,surreal,moonPosition:{value:lunarCenter}},
      vertexShader:`
        uniform float time; varying vec3 world;
        void main(){
          world=(modelMatrix*vec4(position,1.)).xyz;
          vec2 p=world.xz;
          world.y+=.16*sin(p.y*1.75+time*3.1)+.14*sin(p.x*1.03+p.y*1.1-time*2.3)
            +.08*sin(p.x*2.6-p.y*1.8+time*2.8);
          gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
        }`,
      fragmentShader:`
        varying vec3 world; uniform float time,night,submerged,surreal;
        uniform vec3 moonPosition; uniform sampler2D lunar;
        ${noiseGLSL}
        void main(){
          vec2 p=world.xz;
          float a=p.y*1.75+time*3.1,b=p.x*1.03+p.y*1.1-time*2.3,c=p.x*2.6-p.y*1.8+time*2.8;
          vec3 n=normalize(vec3(-.144*cos(b)-.208*cos(c),1.,-.28*cos(a)-.154*cos(b)+.144*cos(c)));
          vec3 view=normalize(cameraPosition-world);
          vec3 ray=reflect(-view,n);
          vec3 center=moonPosition-world;
          float along=dot(center,ray);
          vec3 offset=ray*along-center;
          float disk=(1.-smoothstep(.84,1.07,length(offset)/13.))*step(0.,along);
          float stone=texture2D(lunar,offset.xy/26.+.5).r;
          float reflection=pow(max(0.,dot(normalize(center),ray)),23.);
          float distanceFade=1.-exp(-length(cameraPosition-world)*.032);
          float foam=pow(max(0.,sin(c+noise(p*2.)*3.)*.45+cos(a)*.55),6.);
          vec3 water=mix(vec3(.012,.065,.132),vec3(.029,.053,.108),distanceFade);
          water+=reflection*vec3(.05,.13,.24)+disk*stone*vec3(.64,.82,1.)
            +foam*vec3(.065,.14,.21)*(1.-distanceFade*.69);
          float caustic=pow(1.-abs(sin(c+2.*sin(b))),9.)*pow(.5+.5*cos(a-b),3.);
          water=mix(water,vec3(.016,.09,.157)+caustic*vec3(.13,.41,.47),submerged);
          gl_FragColor=vec4(water*night,1.-surreal);
        }`,
    })));
  ocean.rotation.x=-Math.PI*.5;
  ocean.position.set(0,surfaceY,-38);
  group.add(ocean);

  return {group,lunar,update(t,visibility,depth,strange){
    group.visible=visibility>0;
    time.value=t; night.value=visibility; submerged.value=depth; surreal.value=strange;
    moon.visible=depth<.98;
    ocean.visible=strange<.995;
  }};
}
