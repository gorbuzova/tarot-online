import * as T from '../vendor/three/three.module.min.js';
import {ease,impact,landHeight,noiseGLSL,random,strike,tau} from './star-world.js';

const worldVertex=`
  varying vec3 world,n;void main(){
    world=(modelMatrix*vec4(position,1.)).xyz;n=normal;
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
  }`;

export function makeLake(scene,renderer,keep,compact){
  const group=new T.Group();scene.add(group);
  const time={value:0},opacity={value:0},awake={value:0};
  const sky=new T.Mesh(keep(new T.SphereGeometry(128,36,23)),keep(new T.ShaderMaterial({
    side:T.BackSide,transparent:true,depthWrite:false,uniforms:{time,opacity,awake},
    vertexShader:worldVertex,fragmentShader:`
      varying vec3 world;uniform float time,opacity,awake;
      ${noiseGLSL}
      void main(){
        vec3 ray=normalize(world-cameraPosition);
        float horizon=exp(-abs(ray.y)*5.5);
        vec3 c=mix(vec3(.021,.029,.103),vec3(.091,.146,.255),horizon);
        vec2 p=vec2(atan(ray.x,-ray.z)*3.1,ray.y*8.);
        float cloud=smoothstep(.35,.68,fbm(p*2.+vec2(time*.03,0.)));
        c=mix(c,mix(vec3(.105,.14,.245),vec3(.16,.095,.21),cloud),cloud*.62*horizon);
        c+=awake*vec3(.016,.043,.047)*horizon;
        gl_FragColor=vec4(c,opacity);
      }`
  })));
  sky.renderOrder=-5;group.add(sky);

  const stars=keep(new T.BufferGeometry()), positions=[], colors=[],tint=new T.Color();
  for(let i=0;i<(compact?860:1630);i++){
    const az=tau*random(i+1),height=.075+random(i+40)*.91,r=Math.sqrt(1-height*height)*94;
    positions.push(Math.sin(az)*r,height*94-.65,Math.cos(az)*r);
    const strength=.19+.81*random(i+314)**2;
    tint.setHSL(.49+.28*random(i+120),.35+random(i+134)*.28,strength);
    colors.push(tint.r,tint.g,tint.b);
  }
  stars.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  stars.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const starField=new T.Points(stars,keep(new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,vertexColors:true,
    uniforms:{time,opacity},
    vertexShader:`varying vec3 tint;uniform float time;
      void main(){tint=color*(.72+.28*sin(position.x*1.72+position.z+time*1.7));
      vec4 p=modelViewMatrix*vec4(position,1.);
      gl_PointSize=clamp(170./-p.z*max(.48,max(color.r,color.b)*1.58),1.6,5.);gl_Position=projectionMatrix*p;}`,
    fragmentShader:`varying vec3 tint;uniform float opacity;void main(){
      vec2 uv=gl_PointCoord-.5;float q=length(uv);
      gl_FragColor=vec4(tint,opacity*(1.-smoothstep(.06,.5,q)));
    }`,
  })));
  group.add(starField);

  const groundGeometry=keep(new T.PlaneGeometry(166,151,compact?89:133,compact?80:121));
  groundGeometry.rotateX(-Math.PI/2);groundGeometry.translate(0,0,-18);
  const grid=groundGeometry.attributes.position;
  for(let i=0;i<grid.count;i++){
    const x=grid.getX(i),z=grid.getZ(i),ridge=ease(Math.abs(x)*.68+Math.max(0,-z)*.67,27,74);
    const mountain=ridge*(4.4+3.1*Math.sin(z*.096+x*.13)**2+5.0*Math.abs(Math.sin(x*.125-z*.063))**1.5
      +2.6*Math.cos(x*.32+z*.22));
    grid.setY(i,landHeight(x,z)+mountain);
  }
  groundGeometry.computeVertexNormals();
  const ground=new T.Mesh(groundGeometry,keep(new T.ShaderMaterial({
    uniforms:{time,opacity,awake},transparent:true,vertexShader:worldVertex,
    fragmentShader:`
      varying vec3 world,n;uniform float time,opacity,awake;
      ${noiseGLSL}
      void main(){
        if(world.y<-.018)discard;
        float texture=fbm(world.xz*1.14);
        float light=max(0.,dot(normalize(n),normalize(vec3(-.25,.78,.61))));
        float moss=smoothstep(.38,.65,texture);
        float shore=exp(-max(0.,world.y)*1.9);
        float distanceFade=smoothstep(18.,84.,distance(world,cameraPosition));
        vec3 c=mix(vec3(.047,.063,.098),vec3(.073,.135,.119),moss)*(.64+.37*light);
        c=mix(c,vec3(.093,.137,.171),shore*.64);
        c+=awake*mix(vec3(.008,.028,.022),vec3(.054,.128,.093),moss)*light;
        c=mix(c,vec3(.087,.114,.189),distanceFade*.77);
        gl_FragColor=vec4(c,opacity);
      }`,
  })));
  group.add(ground);

  const reflected=keep(new T.WebGLRenderTarget(1,1,{depthBuffer:true}));
  const mirror=new T.PerspectiveCamera();
  const reflectionMatrix=new T.Matrix4(),direction=new T.Vector3(),up=new T.Vector3();
  let coarse=false,width=1,height=1;
  const waves=`
    float wave(vec2 p){
      vec2 d=p-vec2(0.,-12.);float r=length(d),age=max(0.,time-${strike.toFixed(2)});
      float front=r-age*4.9;
      float ring=sin(front*4.35)*exp(-abs(front)*.42)*exp(-age*.25)*smoothstep(0.,.20,age);
      float trailing=sin(front*2.2-1.6)*exp(-abs(front+2.9)*.26)*exp(-age*.33)*smoothstep(0.,.48,age);
      return .035*sin(p.x*1.7+time*1.32+p.y*.63)+.026*sin(p.y*2.1-time*1.79+p.x*.72)
        +ring*.29+trailing*.13;
    }`;
  const surface=keep(new T.PlaneGeometry(112,126,compact?126:190,compact?126:196));
  surface.rotateX(-Math.PI/2);surface.translate(0,0,-13);
  const water=new T.Mesh(surface,keep(new T.ShaderMaterial({
    transparent:true,uniforms:{time,opacity,awake,reflection:{value:reflected.texture},reflectionMatrix:{value:reflectionMatrix}},
    vertexShader:`
      uniform float time;uniform mat4 reflectionMatrix;
      varying vec3 world;varying vec4 reflectionUV;
      ${waves}
      void main(){
        world=position;world.y+=wave(position.xz)*.68;
        reflectionUV=reflectionMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader:`
      uniform float time,opacity,awake;uniform sampler2D reflection;
      varying vec3 world;varying vec4 reflectionUV;
      ${waves}
      void main(){
        float h=wave(world.xz);
        vec2 sl=vec2(wave(world.xz+vec2(.07,0.))-h,wave(world.xz+vec2(0.,.07))-h)/.07;
        vec3 n=normalize(vec3(-sl.x,1.,-sl.y));
        vec3 eye=normalize(cameraPosition-world);
        float fresnel=pow(1.-clamp(dot(n,eye),0.,1.),2.6);
        vec2 uv=reflectionUV.xy/reflectionUV.w*.5+.5+sl*vec2(.056,.026);
        vec3 mirrorColor=texture2D(reflection,clamp(uv,.002,.998)).rgb;
        float radius=length(world.xz-vec2(0.,-12.)),age=max(0.,time-${strike.toFixed(2)});
        float front=radius-age*4.9;
        float sparkle=pow(.5+.5*sin(radius*4.35-age*21.3),7.)*exp(-abs(front)*.72)
          *exp(-age*.31)*smoothstep(0.,.23,age);
        float light=exp(-radius*.22)*exp(-age*.38)*smoothstep(0.,.22,age);
        vec3 c=vec3(.024,.068,.115)+mirrorColor*(.5+.52*fresnel);
        c+=vec3(.23,.72,.84)*sparkle*.77+vec3(.20,.42,.76)*light*.81;
        c+=vec3(.09,.17,.22)*max(0.,dot(n,normalize(vec3(.14,.81,.45))))*awake*.36;
        gl_FragColor=vec4(c,opacity);
      }`,
  })));
  water.renderOrder=2;group.add(water);
  return {group,opacity,awake,update(t,alpha){
    time.value=t;opacity.value=alpha;awake.value=ease(t,13.07,21.08);group.visible=alpha>.002;
  },resize(w,h,low){
    width=w;height=h;coarse=low;
    const scale=Math.min(coarse?.26:compact?.32:.44,680/w,460/h);
    reflected.setSize(Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale)));
  },reflect(camera){
    if(!group.visible)return;
    camera.getWorldDirection(direction);
    mirror.copy(camera,false);mirror.layers.set(0);
    mirror.position.y*=-1;direction.y*=-1;
    up.set(0,1,0).applyQuaternion(camera.quaternion);up.y*=-1;
    mirror.up.copy(up).negate();
    mirror.lookAt(direction.add(mirror.position));mirror.updateMatrixWorld();
    reflectionMatrix.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);
    const previous=renderer.getRenderTarget();
    water.visible=false;
    try{renderer.setRenderTarget(reflected);renderer.render(scene,mirror);}
    finally{water.visible=true;renderer.setRenderTarget(previous);}
  }};
}
