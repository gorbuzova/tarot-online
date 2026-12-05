import * as T from '../vendor/three/three.module.min.js';
import {bodyMotionGLSL,meetingHeight,meetingTime} from './lovers-figures.js';
import {streamMotionGLSL,streamPoint} from './lovers-streams.js';

const tau=Math.PI*2;
const ease=(t,a,b)=>T.MathUtils.smoothstep(t,a,b);
export const seed=i=>T.MathUtils.euclideanModulo(Math.sin(i*133.71+8.37)*43758.54,1);
const cloudVertex=`
  varying vec2 uvLocal;
  void main(){uvLocal=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
`;
const noiseSource=`
  float hash(vec2 p){return fract(sin(dot(p,vec2(123.14,371.7)))*43758.55);}
  float noise(vec2 p){vec2 p0=floor(p),f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(hash(p0),hash(p0+vec2(1.,0.)),f.x),mix(hash(p0+vec2(0.,1.)),hash(p0+1.),f.x),f.y);}
`;

function strokeGeometry(keep,steps,sides){
  const geometry=new T.BufferGeometry();
  const points=new T.Float32BufferAttribute(new Float32Array((steps+1)*sides*3),3);
  const indices=[],coordinates=[];
  for(let i=0;i<=steps;i++)for(let j=0;j<sides;j++)coordinates.push(i/steps,j/sides);
  for(let i=0;i<steps;i++)for(let j=0;j<sides;j++){
    const a=i*sides+j,b=i*sides+(j+1)%sides,c=a+sides,d=b+sides;
    indices.push(a,b,c,c,b,d);
  }
  geometry.setAttribute('position',points.setUsage(T.DynamicDrawUsage));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(coordinates,2));
  geometry.setIndex(indices);keep(geometry);
  return {geometry,points};
}

function makeNebula(scene,keep,compact){
  const sceneFog=new T.Group();scene.add(sceneFog);
  const haze={value:0}, time={value:0}, breadth={value:0};
  const plane=keep(new T.PlaneGeometry(1,1));
  const clouds=[
    [-6.9,-2.36,-7.2,15.2,7.9,.26,0x592c98,0xe4726b],
    [6.8,2.4,-5.7,13.7,8.2,-.63,0x294da3,0x44b7a3],
    [-7.3,4.2,-9.6,12.5,8.9,.41,0x5c2780,0xec9469],
    [4.1,-3.4,-12.3,16.3,9.3,.28,0x352077,0x78a9e3],
    [-.4,1.3,-13.8,19.5,9.9,-.47,0x391266,0xbb579c],
    [5.1,-2.4,3.8,10.8,5.5,.51,0x4d286c,0x658fd5],
    [-5.20,2.3,5.7,7.7,4.9,-.48,0x612c70,0xd78d6a],
    [4.37,2.1,4.3,6.6,4.3,.9,0x45478e,0x449a9a],
  ];
  const veils=clouds.filter((_,i)=>!compact||i!==2&&i!==7).map(([x,y,z,sx,sy,rot,base,lit],i)=>{
    const near=z>0;
    const material=keep(new T.ShaderMaterial({
      uniforms:{time,haze,breadth,seedValue:{value:i*11.37},near:{value:near?1:0},
        base:{value:new T.Color(base)},lit:{value:new T.Color(lit)}},
      side:T.DoubleSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:cloudVertex,
      fragmentShader:`
        varying vec2 uvLocal;
        uniform float time,haze,breadth,seedValue,near;
        uniform vec3 base,lit;
        ${noiseSource}
        float layers(vec2 p){return noise(p)*.52+noise(p*2.7)*.29+noise(p*6.8)*.13+noise(p*13.9)*.06;}
        void main(){
          vec2 uv=uvLocal*2.-1.;
          vec2 p=uv*vec2(4.7,3.8)+seedValue;
          float drift=layers(p*.66+vec2(time*.083,-time*.044));
          float field=layers(p+vec2(drift*2.4,drift*2.1)-time*.031);
          float eddies=pow(1.-abs(sin(uv.y*8.+uv.x*4.+drift*5.2)),3.)*.25;
          float contour=pow(smoothstep(.22,.80,field+eddies),1.17);
          float mask=1.-smoothstep(.20,1.,length(uv));
          float curl=pow(max(0.,1.-abs(field*2.1-.94)),7.);
          vec3 color=mix(base,lit,smoothstep(.47,.91,field+eddies)+curl*.16);
          float alpha=mask*contour*haze*(near>.5?(.67-.48*breadth):(.61+.20*breadth));
          gl_FragColor=vec4(color*1.05,alpha);
        }
      `,
    }));
    const mesh=new T.Mesh(plane,material);
    mesh.scale.set(sx,sy,1);mesh.position.set(x,y,z);
    mesh.rotation.set(.16*Math.sin(i),.20*Math.cos(i),rot);
    mesh.renderOrder=-5;
    sceneFog.add(mesh);
    return {mesh,x,y,rot};
  });
  return (t,alpha)=>{
    sceneFog.visible=alpha>0&&t<24.05;
    if(!sceneFog.visible)return;
    time.value=t;
    haze.value=alpha*(1-ease(t,21.03,24.0));
    breadth.value=ease(t,10.0,12.2);
    for(let i=0;i<veils.length;i++){
      const {mesh,x,y,rot}=veils[i];
      mesh.position.x=x+Math.sin(t*.51+i)*.45;
      mesh.position.y=y+Math.cos(t*.62+i)*.32;
      mesh.rotation.z=rot+(t-8.5)*.045*(i%2?1:-1);
    }
  };
}

export function makeCosmos(scene,keep,compact,figures){
  const systems=new T.Group();
  scene.add(systems);
  const glow={value:0}, time={value:0}, dustOpacity={value:0}, reveal={value:0}, dissolve={value:0};
  const axis=new T.Vector3(), a=new T.Vector3(),b=new T.Vector3(),offset=new T.Vector3(),scratch=new T.Vector3();
  const along=new T.Vector3(), cross=new T.Vector3(), edge=new T.Vector3(), previous=new T.Vector3();
  const galaxyMatrix=[new T.Matrix4(),new T.Matrix4()];
  const nebulaPlane=keep(new T.PlaneGeometry(9.4,9.4));
  const coreGeometry=keep(new T.SphereGeometry(.55,compact?31:44,24));
  const atmosphere=makeNebula(scene,keep,compact);
  const coreColors=[[0xffc56a,0xff653e,0xb33185],[0xdffbff,0x56b6ef,0x5e3de4]];
  const galaxies=coreColors.map(([coreColor,armColor,dustColor],side)=>{
    const direction=side===0?1:-1;
    const group=new T.Group();systems.add(group);
    const coreTint=new T.Color(coreColor),arm=new T.Color(armColor),smoke=new T.Color(dustColor);
    const core=new T.Mesh(coreGeometry,keep(new T.ShaderMaterial({
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      uniforms:{time,glow,coreTint:{value:coreTint},arm:{value:arm}},
      vertexShader:`
        varying vec3 local,n,view;
        void main(){local=position;n=normalMatrix*normal;vec4 p=modelViewMatrix*vec4(position,1.);
        view=-p.xyz;gl_Position=projectionMatrix*p;}
      `,
      fragmentShader:`
        varying vec3 local,n,view;uniform float glow,time;uniform vec3 coreTint,arm;
        ${noiseSource}
        void main(){
          float facing=max(0.,dot(normalize(n),normalize(view)));
          vec2 uv=vec2(atan(local.z,local.x),local.y);
          float cells=noise(uv*vec2(15.,55.)+time*.36);
          float flare=pow(noise(uv*vec2(6.,23.)+vec2(time*.67,-time*.32)),2.);
          vec3 color=mix(arm*1.35,coreTint*1.75,clamp(facing*.73+flare*.55,0.,1.));
          color*=.59+cells*.26+flare*.43;
          gl_FragColor=vec4(color,glow);
        }
      `,
    })));
    systems.add(core);
    const halo=new T.Mesh(keep(new T.PlaneGeometry(3.1,3.1)),keep(new T.ShaderMaterial({
      uniforms:{glow,coreTint:{value:coreTint},arm:{value:arm}},depthWrite:false,transparent:true,
      blending:T.AdditiveBlending,vertexShader:cloudVertex,
      fragmentShader:`
        varying vec2 uvLocal;uniform float glow;uniform vec3 coreTint,arm;
        void main(){
          vec2 p=uvLocal*2.-1.;float r=length(p);
          float halo=exp(-r*r*5.7)*(1.-smoothstep(.76,1.,r));
          float corona=exp(-abs(r-.41)*14.)*.27;
          gl_FragColor=vec4(mix(coreTint,arm,smoothstep(.22,.82,r)),(halo*.55+corona)*glow);
        }
      `,
    })));
    systems.add(halo);
    for(let i=0;i<(compact?5:7);i++){
      const slice=i-(compact?2:3),layer={value:slice};
      const material=keep(new T.ShaderMaterial({
        uniforms:{time,reveal,dustOpacity,layer,direction:{value:direction},
          coreTint:{value:coreTint},arm:{value:arm},smoke:{value:smoke}},
        side:T.DoubleSide,depthWrite:false,transparent:true,blending:T.AdditiveBlending,
        vertexShader:cloudVertex,
        fragmentShader:`
          varying vec2 uvLocal;
          uniform float time,reveal,dustOpacity,layer,direction;
          uniform vec3 coreTint,arm,smoke;
          ${noiseSource}
          void main(){
            vec2 p=uvLocal*2.-1.;
            p.x+=sin(p.y*6.+layer)*layer*.013;
            float r=length(p);
            float a=atan(p.y,p.x);
            float arms=direction>0.?2.:3.;
            float phase=(a-r*direction*(direction>0.?4.70:3.58)+layer*.092)*arms;
            float wander=.73*noise(p*6.+layer*.24)+.17*noise(p*24.);
            float armBand=pow(.5+.5*cos(phase+wander),5.2);
            float luminousEdge=pow(.5+.5*cos(phase+wander+.43),11.);
            float filaments=pow(.5+.5*cos(phase*2.7-wander*4.2),6.);
            float cloud=.40*noise(p*7.+layer*.39)+.32*noise(p*24.-layer*.21)+.28*noise(p*55.);
            float lane=exp(-r*r*1.23)*(1.-smoothstep(.82,1.,r));
            float bulge=exp(-r*r*(direction>0.?18.:29.));
            vec3 tint=mix(smoke,arm,smoothstep(.18,.92,cloud));
            tint=mix(tint,coreTint,bulge*.79+filaments*.14);
            float depth=exp(-abs(layer)*(.35+r*.39));
            float width=smoothstep(.017,.20,reveal-r*.70+.08);
            float dusk=1.-smoothstep(.36,1.,layer*.041+r*.14);
            float alpha=depth*width*lane*(bulge*.27+armBand*(.30+cloud*.67)+filaments*.10+luminousEdge*.14)
              *cloud*dustOpacity*dusk;
            gl_FragColor=vec4(tint*1.25,alpha);
          }
        `,
      }));
      const disc=new T.Mesh(nebulaPlane,material);
      disc.position.z=slice*.123;
      disc.scale.setScalar(1-Math.abs(slice)*.045);
      group.add(disc);
    }

    // The positions that draw the galaxies are also the points that land on the posed figures.
    const dots=compact?4400:7900, pos=[],bodyPos=[],dispersion=[],random=[],stream=[],extras=[];
    for(let i=0;i<dots;i++){
      const k=i+side*9001,r=seed(k+21)**.78*4.42;
      const arms=side===0?2:3;
      const branch=(i%arms)*tau/arms;
      const angle=branch+r*(side===0?1.00:.78)*direction+(seed(k+47)-.5)*(.29+.29*r)+(i%7===0?seed(k+75)*tau:0);
      pos.push(Math.cos(angle)*r,Math.sin(angle)*r,(seed(k+39)-.5)*(.65+.85*Math.exp(-r*.57)));
      const family=(i%10)-3;
      const filament=family>=0;
      if(filament)streamPoint(.05+seed(k+89)**.78*.95,seed(k+204),seed(k+275),family%3,scratch);
      else figures.sample(side,seed(k+89),seed(k+204),seed(k+275),scratch);
      stream.push(filament?1:0);
      extras.push(i>=(compact?3200:5600)?1:0);
      bodyPos.push(scratch.x,scratch.y,scratch.z);
      dispersion.push((seed(k+498)-.5)*17,(seed(k+63)-.5)*10,seed(k+124)*7-3);
      random.push(seed(k+111));
    }
    const attributes=keep(new T.BufferGeometry());
    attributes.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    attributes.setAttribute('target',new T.Float32BufferAttribute(bodyPos,3));
    attributes.setAttribute('drift',new T.Float32BufferAttribute(dispersion,3));
    attributes.setAttribute('extra',new T.Float32BufferAttribute(extras,1));
    attributes.setAttribute('stream',new T.Float32BufferAttribute(stream,1));
    attributes.setAttribute('chance',new T.Float32BufferAttribute(random,1));
    const stars=new T.Points(attributes,keep(new T.ShaderMaterial({
      transparent:true,blending:T.AdditiveBlending,depthWrite:false,
      uniforms:{time,reveal,dissolve,frame:{value:galaxyMatrix[side]},body:{value:figures.matrices[side]},
        reach:figures.reaches[side],side:{value:side},
        coreTint:{value:coreTint},arm:{value:arm},smoke:{value:smoke}},
      vertexShader:`
        attribute vec3 target,drift; attribute float chance,stream,extra;
        uniform float time,reveal,dissolve,reach,side;
        uniform mat4 frame,body;
        varying float spark,lum,phase;
        ${bodyMotionGLSL}
        ${streamMotionGLSL}
        void main(){
          float approach=smoothstep(14.19+chance*.51,17.04+chance*.26+stream*.35,time);
          vec3 start=(frame*vec4(position,1.)).xyz;
          vec3 origin=stream>.5?streamMotion(target,time,side):bodyMotion(target,reach,time+side*2.,side);
          origin.z+=sin(time*2.8+chance*53.+target.y)*.055*approach;
          vec3 end=(body*vec4(origin,1.)).xyz;
          vec3 route=mix(start,end,approach);
          route+=sin(approach*3.14159)*vec3(-drift.y*.22,drift.x*.16,drift.z*.44);
          float scar=length(target-vec3(.55,.84,0.));
          float scatter=smoothstep(18.87+chance*.34+min(scar,4.5)*.16,20.83+chance*.46,time);
          route+=drift*scatter*scatter;
          vec4 view=modelViewMatrix*vec4(route,1.);
          spark=chance;
          phase=approach;
          float flicker=.53+.47*sin(chance*257.+time*(3.+chance*4.));
          lum=smoothstep(.05,.46,reveal)*(1.-scatter)*(.51+.49*flicker)*(1.-dissolve)*mix(1.,smoothstep(14.55,16.9,time),extra);
          gl_PointSize=clamp(153./-view.z*(.13+.30*pow(chance,2.4))*(.49+.71*reveal),1.,7.);
          gl_Position=projectionMatrix*view;
        }
      `,
      fragmentShader:`
        uniform vec3 coreTint,arm,smoke;
        varying float spark,lum,phase;
        void main(){
          float r=length(gl_PointCoord-.5)*2.;
          float alpha=(1.-smoothstep(.06,1.,r))*lum;
          if(alpha<.022)discard;
          vec3 c=mix(mix(smoke,arm,spark),coreTint,smoothstep(.60,1.,spark)*.85+phase*.10);
          gl_FragColor=vec4(c*(1.36+.63*step(.91,spark)),alpha);
        }
      `,
    })));
    stars.frustumCulled=false;systems.add(stars);
    return {group,core,halo,stars,direction};
  });

  const trailSteps=146, trailSides=7, stroke=strokeGeometry(keep,trailSteps,trailSides);
  const ribbonOpacity={value:0};
  const filament=new T.Mesh(stroke.geometry,keep(new T.ShaderMaterial({
    uniforms:{time,ribbonOpacity},transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
    vertexShader:cloudVertex,
    fragmentShader:`
      varying vec2 uvLocal;uniform float time,ribbonOpacity;
      void main(){
        float silk=pow(.5+.5*cos(uvLocal.x*36.-time*6.8+uvLocal.y*5.4),5.);
        float rim=.48+.52*cos(uvLocal.y*6.283+uvLocal.x*7.0);
        vec3 red=mix(vec3(.71,.004,.039),vec3(1.0,.22,.094),silk*.73+rim*.27);
        gl_FragColor=vec4(red,(.65+silk*.22+rim*.13)*ribbonOpacity);
      }
    `,
  })));
  const wide=strokeGeometry(keep,trailSteps,trailSides);
  const aura=new T.Mesh(wide.geometry,keep(new T.MeshBasicMaterial({color:0xfe1c53,
    transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending})));
  for(const item of [filament,aura]){item.frustumCulled=false;systems.add(item);}
  const starRiver=keep(new T.BufferGeometry());
  const stream=new T.Float32BufferAttribute(new Float32Array((compact?112:234)*3),3);
  starRiver.setAttribute('position',stream);
  const river=new T.Points(starRiver,keep(new T.PointsMaterial({color:0xffa4db,size:.049,
    transparent:true,depthWrite:false,blending:T.AdditiveBlending})));
  river.frustumCulled=false;systems.add(river);
  const shell=new T.Mesh(keep(new T.SphereGeometry(1,48,30)),keep(new T.ShaderMaterial({
    side:T.DoubleSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{fade:{value:0},time},
    vertexShader:`
      varying vec3 vNormal,eye,local;void main(){local=position;vNormal=normalMatrix*normal;
      vec4 view=modelViewMatrix*vec4(position,1.);eye=-view.xyz;gl_Position=projectionMatrix*view;}
    `,
    fragmentShader:`
      varying vec3 vNormal,eye,local;uniform float fade,time;
      void main(){
        float shell=pow(1.-abs(dot(normalize(vNormal),normalize(eye))),6.);
        float streak=.36+.64*pow(.5+.5*sin(local.y*46.+local.x*15.+time*3.),3.);
        vec3 color=mix(vec3(1.,.26,.50),vec3(.39,.66,1.),smoothstep(-.4,.4,local.x));
        gl_FragColor=vec4(color,shell*streak*fade*.91);
      }
    `,
  })));
  shell.position.y=meetingHeight;
  systems.add(shell);
  const backdrop=new T.Group();scene.add(backdrop);
  const backdropPositions=[],tones=[],tint=new T.Color();
  for(let i=0;i<(compact?660:1300);i++){
    const z=8-seed(i+70)*56;
    backdropPositions.push((seed(i+2)-.5)*50,(seed(i+53)-.5)*28,z);
    tint.setHSL(.49+seed(i+108)*.46,.53,.26+seed(i+90)**3*.66);
    tones.push(tint.r,tint.g,tint.b);
  }
  const skyGeo=keep(new T.BufferGeometry());
  skyGeo.setAttribute('position',new T.Float32BufferAttribute(backdropPositions,3));
  skyGeo.setAttribute('color',new T.Float32BufferAttribute(tones,3));
  const starDisc=new Uint8Array(16*16*4);
  for(let y=0;y<16;y++)for(let x=0;x<16;x++){
    const radius=Math.hypot(x-7.5,y-7.5)/7.5;
    const index=(y*16+x)*4;
    starDisc.set([255,255,255,Math.round(255*Math.max(0,1-radius)**1.35)],index);
  }
  const starMap=keep(new T.DataTexture(starDisc,16,16));
  starMap.magFilter=T.LinearFilter;starMap.minFilter=T.LinearFilter;starMap.needsUpdate=true;
  const sky=new T.Points(skyGeo,keep(new T.PointsMaterial({color:0xffffff,vertexColors:true,map:starMap,
    size:.071,transparent:true,depthWrite:false,blending:T.AdditiveBlending})));
  backdrop.add(sky);

  function threadAt(u,t,target){
    const taper=Math.sin(u*Math.PI);
    const flight=1-ease(t,10.20,11.67);
    const coil=ease(t,10.57,13.78)*(1-ease(t,15.70,18.72));
    const embrace=ease(t,15.23,17.81)*(1-ease(t,18.82,20.34));
    const spin=u*tau*(1.09+flight*1.53)-t*(1.23+flight*.16);
    return target.lerpVectors(a,b,u).add(offset.set(
      taper*Math.cos(spin)*(.24+flight*.97+embrace*2.48),
      taper*Math.sin(spin)*(.35+flight*1.79+coil*.88+embrace*1.22),
      taper*(flight*4.25+(.36+flight*.91+coil*1.58+embrace*.83)*Math.cos(spin))));
  }
  return {sampleRemnant(i,out){
    const angle=i*2.399,r=1.6+seed(i+215)*2.65;
    return out.set(Math.cos(angle)*r+(i%2===0?-3.3:3.3),Math.sin(angle)*r*.69+.70,-3.9+seed(i+39)*2.0);
  },update(t,camera,alpha,raw=false){
    time.value=t;
    systems.visible=alpha>0&&t<22.02;
    atmosphere(t,alpha);
    backdrop.visible=alpha>0&&t<24.15;
    sky.material.opacity=alpha*(1-ease(t,21.82,24.15))*.80;
    if(!systems.visible)return;
    const grow=ease(t,9.96,12.0),dance=ease(t,11.02,14.59),turn=ease(t,14.63,17.88);
    const narrow=(1-ease(camera.aspect,.44,.82));
    glow.value=alpha*ease(t,9.65,10.80)*(1-ease(t,14.20,16.85));
    reveal.value=.14+grow*.86;
    dustOpacity.value=alpha*grow*(1-.79*ease(t,14.38,17.20))*(1-ease(t,18.80,21.62));
    dissolve.value=ease(t,20.12,21.51);
    for(const [i,{group,core,halo,stars,direction}] of galaxies.entries()){
      const angle=(t-11)*.77+Math.PI*i;
      group.position.set((-direction*(4.41-1.89*dance)+Math.cos(angle)*dance*.64)*(1-.36*narrow)
          -direction*turn*1.36,
        direction*(.66+(1-turn)*(1.13*dance+.95*narrow))+Math.sin(angle)*dance*.72+turn*1.28,
        direction*.62+Math.sin(angle)*dance*1.69-turn*3.79);
      group.rotation.set(.43*direction+dance*.59*Math.sin(angle),-.22*direction+.53*dance*Math.cos(angle),
        (t-10)*.49*direction-.16);
      const big=(.16+(i===0?1.10:1.04)*grow)*(1-.10*narrow);
      group.scale.set(big,big*(i===0?.89:1.04),big*1.23);
      group.visible=dustOpacity.value>.007;
      group.updateMatrix();galaxyMatrix[i].copy(group.matrix);
      core.visible=halo.visible=glow.value>.009;
      stars.visible=!(raw&&t>=16.9&&t<19.75);
      core.position.copy(group.position);halo.position.copy(group.position);
      core.rotation.set(.33,t*.72*direction,t*.25);
      core.scale.setScalar(.85+.17*Math.sin(t*7.+i)+grow*.30);
      halo.scale.setScalar(.83+grow*.70);halo.quaternion.copy(camera.quaternion);
    }
    a.copy(galaxies[0].group.position);b.copy(galaxies[1].group.position);
    a.lerp(scratch.set(-2.87,.78,-.18),turn);b.lerp(scratch.set(2.87,.88,-.25),turn);
    const length=ease(t,8.28,9.50);
    const strokeFade=alpha*(1-ease(t,19.30,21.34));
    const reach=length*trailSteps;
    for(let i=0;i<=trailSteps;i++){
      const u=i/trailSteps;
      threadAt(u,t,axis);
      threadAt(Math.max(0,u-.006),t,previous);
      threadAt(Math.min(1,u+.006),t,along).sub(previous).normalize();
      cross.set(along.z,0,-along.x).normalize();
      if(cross.lengthSq()<.1)cross.set(1,0,0);
      edge.crossVectors(along,cross).normalize();
      const fall=1-ease(t,10.36,11.39);
      for(let j=0;j<trailSides;j++){
        const theta=j/trailSides*tau,rad=.035+.018*grow+.087*fall;
        const x=Math.cos(theta)*rad,y=Math.sin(theta)*rad*(.51-.29*fall);
        const idx=i*trailSides+j;
        previous.copy(axis).addScaledVector(cross,x).addScaledVector(edge,y);
        stroke.points.setXYZ(idx,previous.x,previous.y,previous.z);
        previous.copy(axis).addScaledVector(cross,x*2.4).addScaledVector(edge,y*3.3);
        wide.points.setXYZ(idx,previous.x,previous.y,previous.z);
      }
    }
    stroke.points.needsUpdate=wide.points.needsUpdate=true;
    stroke.geometry.setDrawRange(0,Math.floor(reach)*trailSides*6);
    wide.geometry.setDrawRange(0,Math.floor(reach)*trailSides*6);
    ribbonOpacity.value=.91*strokeFade;
    aura.material.opacity=.19*strokeFade;
    river.visible=t>8.85&&t<19.63;
    if(river.visible){
      for(let i=0;i<stream.count;i++){
        const flow=T.MathUtils.euclideanModulo(seed(i+9)+(i%2?1:-1)*t*(.28+seed(i+39)*.16),1);
        threadAt(flow,t,axis);
        const puff=Math.sin(Math.PI*flow),interleave=i%2===0?1:-1;
        const helix=flow*tau*1.64-t*2.3+(i%2)*Math.PI;
        const tide=puff*ease(t,10.51,13.32)*(1-ease(t,15.01,17.73));
        stream.setXYZ(i,axis.x+(seed(i+20)-.5)*puff*.82,
          axis.y+(seed(i+71)-.5)*puff*1.30+tide*Math.sin(helix)*1.56,
          axis.z+(seed(i+52)-.5)*puff*1.42+tide*Math.cos(helix)*1.92*interleave);
      }
      stream.needsUpdate=true;
      river.material.opacity=ease(t,8.85,10.10)*(1-ease(t,15.68,19.63))*.89;
    }
    const age=t-meetingTime;
    shell.visible=age>=0&&age<1.67;
    shell.material.uniforms.fade.value=ease(age,0,.17)*(1-ease(age,.28,1.65));
    shell.scale.setScalar(.11+Math.max(0,age)*4.6);
  }};
}
