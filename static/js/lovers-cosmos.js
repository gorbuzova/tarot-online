import * as T from '../vendor/three/three.module.min.js';
import {contactTime} from './lovers-hands.js';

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
  const indices=[];
  for(let i=0;i<steps;i++)for(let j=0;j<sides;j++){
    const a=i*sides+j,b=i*sides+(j+1)%sides,c=a+sides,d=b+sides;
    indices.push(a,b,c,c,b,d);
  }
  geometry.setAttribute('position',points.setUsage(T.DynamicDrawUsage));
  geometry.setIndex(indices);keep(geometry);
  return {geometry,points};
}

export function makeCosmos(scene,keep,compact,hands){
  const systems=new T.Group();
  scene.add(systems);
  const glow={value:0}, time={value:0}, dustOpacity={value:0}, reveal={value:0}, dissolve={value:0};
  const axis=new T.Vector3(), a=new T.Vector3(),b=new T.Vector3(),offset=new T.Vector3(),scratch=new T.Vector3();
  const galaxyMatrix=[new T.Matrix4(),new T.Matrix4()];
  const nebulaPlane=keep(new T.PlaneGeometry(9.4,9.4));
  const coreGeometry=keep(new T.SphereGeometry(.55,compact?31:44,24));
  const coreColors=[[0xffcc7d,0xf63575,0x9b38c5],[0xd8f8ff,0x4abde9,0x4941d4]];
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
            float phase=(a-r*direction*4.28+layer*.11)*2.0;
            float wander=.73*noise(p*6.+layer*.24)+.17*noise(p*24.);
            float armBand=pow(.5+.5*cos(phase+wander),4.6);
            float luminousEdge=pow(.5+.5*cos(phase+wander+.43),11.);
            float filaments=pow(.5+.5*cos(phase*2.7-wander*4.2),6.);
            float cloud=.40*noise(p*7.+layer*.39)+.32*noise(p*24.-layer*.21)+.28*noise(p*55.);
            float lane=exp(-r*r*2.0)*(1.-smoothstep(.8,1.,r));
            float bulge=exp(-r*r*17.);
            vec3 tint=mix(smoke,arm,smoothstep(.18,.92,cloud));
            tint=mix(tint,coreTint,bulge*.79+filaments*.14);
            float depth=exp(-abs(layer)*(.35+r*.39));
            float width=smoothstep(.017,.20,reveal-r*.70+.08);
            float dusk=1.-smoothstep(.36,1.,layer*.041+r*.14);
            float alpha=depth*width*lane*(bulge*.39+armBand*(.24+cloud*.58)+filaments*.08+luminousEdge*.11)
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

    // The positions that draw the galaxies are also the points that land on the fingers.
    const dots=compact?2350:4050, pos=[],handPos=[],dispersion=[],random=[];
    for(let i=0;i<dots;i++){
      const k=i+side*9001,r=seed(k+21)**.78*4.42;
      const branch=(i%2)*Math.PI;
      const angle=branch+r*.98*direction+(seed(k+47)-.5)*(.36+.51*r)+(i%5===0?seed(k+75)*tau:0);
      pos.push(Math.cos(angle)*r,Math.sin(angle)*r,(seed(k+39)-.5)*(.32+.45*Math.exp(-r*.57)));
      hands.sample(seed(k+89),seed(k+204),seed(k+275),scratch);
      handPos.push(scratch.x,scratch.y,scratch.z);
      dispersion.push((seed(k+498)-.5)*17,(seed(k+63)-.5)*10,seed(k+124)*7-3);
      random.push(seed(k+111));
    }
    const attributes=keep(new T.BufferGeometry());
    attributes.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    attributes.setAttribute('target',new T.Float32BufferAttribute(handPos,3));
    attributes.setAttribute('drift',new T.Float32BufferAttribute(dispersion,3));
    attributes.setAttribute('chance',new T.Float32BufferAttribute(random,1));
    const stars=new T.Points(attributes,keep(new T.ShaderMaterial({
      transparent:true,blending:T.AdditiveBlending,depthWrite:false,
      uniforms:{time,reveal,dissolve,frame:{value:galaxyMatrix[side]},hand:{value:hands.matrix[side]},
        coreTint:{value:coreTint},arm:{value:arm},smoke:{value:smoke}},
      vertexShader:`
        attribute vec3 target,drift; attribute float chance;
        uniform float time,reveal,dissolve;
        uniform mat4 frame,hand;
        varying float spark,lum,phase;
        void main(){
          float approach=smoothstep(14.98+chance*.30,17.78+chance*.21,time);
          vec3 start=(frame*vec4(position,1.)).xyz;
          vec3 end=(hand*vec4(target,1.)).xyz;
          vec3 route=mix(start,end,approach);
          route+=sin(approach*3.14159)*vec3(-drift.y*.14,drift.x*.115,drift.z*.30);
          float scatter=smoothstep(18.97+chance*.39+abs(target.x)*.118,20.78+chance*.45,time);
          route+=drift*scatter*scatter;
          vec4 view=modelViewMatrix*vec4(route,1.);
          spark=chance;
          phase=approach;
          float flicker=.53+.47*sin(chance*257.+time*(3.+chance*4.));
          lum=smoothstep(.05,.46,reveal)*(1.-scatter)*(.51+.49*flicker)*(1.-dissolve);
          gl_PointSize=clamp(138./-view.z*(.11+.30*pow(chance,2.4))*(.48+.65*reveal),1.,7.);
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

  const trailSteps=96, trailSides=6, stroke=strokeGeometry(keep,trailSteps,trailSides);
  const filament=new T.Mesh(stroke.geometry,keep(new T.MeshBasicMaterial({color:0xff294c,
    transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending})));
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
  systems.add(shell);
  const backdrop=new T.Group();scene.add(backdrop);
  const backdropPositions=[],tones=[],tint=new T.Color();
  for(let i=0;i<(compact?340:720);i++){
    backdropPositions.push((seed(i+2)-.5)*56,(seed(i+53)-.5)*28,-3-seed(i+70)*49);
    tint.setHSL(.56+seed(i+108)*.39,.45,.22+seed(i+90)**3*.61);
    tones.push(tint.r,tint.g,tint.b);
  }
  const skyGeo=keep(new T.BufferGeometry());
  skyGeo.setAttribute('position',new T.Float32BufferAttribute(backdropPositions,3));
  skyGeo.setAttribute('color',new T.Float32BufferAttribute(tones,3));
  const sky=new T.Points(skyGeo,keep(new T.PointsMaterial({color:0xffffff,vertexColors:true,
    size:.071,transparent:true,depthWrite:false,blending:T.AdditiveBlending})));
  backdrop.add(sky);

  function threadAt(u,t,target){
    const taper=Math.sin(u*Math.PI);
    const braid=ease(t,11,14)*(1-ease(t,16.3,18.64));
    return target.lerpVectors(a,b,u).add(offset.set(
      taper*Math.sin(u*tau-t*1.12)*.17, taper*(.19+braid*.95)*Math.sin(u*tau*1.13-t*2.04),
      taper*(.30+braid*1.30)*Math.cos(u*tau*1.21-t*1.55)));
  }
  return {update(t,camera,alpha){
    time.value=t;
    systems.visible=alpha>0&&t<21.91;
    backdrop.visible=alpha>0&&t<24.15;
    sky.material.opacity=alpha*(1-ease(t,21.82,24.15))*.80;
    if(!systems.visible)return;
    const grow=ease(t,9.78,12.05),dance=ease(t,11.02,14.57),turn=ease(t,14.85,17.85);
    const narrow=(1-ease(camera.aspect,.44,.82));
    glow.value=alpha*ease(t,8.52,9.31)*(1-ease(t,14.92,16.88));
    reveal.value=.14+grow*.86;
    dustOpacity.value=alpha*grow*(1-ease(t,14.77,17.32));
    dissolve.value=ease(t,20.12,21.51);
    for(const [i,{group,core,halo,direction}] of galaxies.entries()){
      const angle=(t-11)*.77+Math.PI*i;
      group.position.set(-direction*(3.92-2.03*dance)*(1-.20*narrow)+Math.cos(angle)*dance*.56,
        direction*(.37+(1-turn)*.92*dance)+Math.sin(angle)*dance*.57,
        direction*.52+Math.sin(angle)*dance*.92);
      group.rotation.set(.43*direction+dance*.50*Math.sin(angle),-.22*direction+.44*dance*Math.cos(angle),
        (t-10)*.39*direction-.16);
      group.scale.setScalar((.19+.93*grow)*(1-.10*narrow));
      group.visible=dustOpacity.value>.007;
      group.updateMatrix();galaxyMatrix[i].copy(group.matrix);
      core.visible=halo.visible=glow.value>.009;
      core.position.copy(group.position);halo.position.copy(group.position);
      core.rotation.set(.33,t*.72*direction,t*.25);
      core.scale.setScalar(.85+.17*Math.sin(t*7.+i)+grow*.30);
      halo.scale.setScalar(.83+grow*.70);halo.quaternion.copy(camera.quaternion);
    }
    a.copy(galaxies[0].group.position);b.copy(galaxies[1].group.position);
    a.lerp(scratch.set(-.06,0,.02),turn);b.lerp(scratch.set(.06,0,.02),turn);
    const length=ease(t,9.09,10.38);
    const strokeFade=1-ease(t,18.55,20.13);
    const reach=length*trailSteps;
    for(let i=0;i<=trailSteps;i++){
      const u=i/trailSteps;
      threadAt(u,t,axis);
      for(let j=0;j<trailSides;j++){
        const theta=j/trailSides*tau,rad=.012+.019*grow;
        const x=Math.cos(theta)*rad,y=Math.sin(theta)*rad;
        const idx=i*trailSides+j;
        stroke.points.setXYZ(idx,axis.x,axis.y+x,axis.z+y);
        wide.points.setXYZ(idx,axis.x,axis.y+x*3.2,axis.z+y*3.2);
      }
    }
    stroke.points.needsUpdate=wide.points.needsUpdate=true;
    stroke.geometry.setDrawRange(0,Math.floor(reach)*trailSides*6);
    wide.geometry.setDrawRange(0,Math.floor(reach)*trailSides*6);
    filament.material.opacity=.97*strokeFade;
    aura.material.opacity=.22*strokeFade;
    river.visible=t>11&&t<17.5;
    if(river.visible){
      for(let i=0;i<stream.count;i++){
        const flow=T.MathUtils.euclideanModulo(seed(i+9)+(i%2?1:-1)*t*(.28+seed(i+39)*.16),1);
        threadAt(flow,t,axis);
        const puff=Math.sin(Math.PI*flow);
        stream.setXYZ(i,axis.x+(seed(i+20)-.5)*puff*.82,
          axis.y+(seed(i+71)-.5)*puff*1.34,axis.z+(seed(i+52)-.5)*puff*1.42);
      }
      stream.needsUpdate=true;
      river.material.opacity=ease(t,11,12.11)*(1-ease(t,15.1,17.5))*.89;
    }
    const age=t-contactTime;
    shell.visible=age>=0&&age<1.67;
    shell.material.uniforms.fade.value=ease(age,0,.17)*(1-ease(age,.28,1.65));
    shell.scale.setScalar(.11+Math.max(0,age)*4.6);
  }};
}
