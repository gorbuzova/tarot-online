import * as T from '../vendor/three/three.module.min.js';
import {FIRST_PEAL,SECOND_PEAL,WAVE_SPEED,ease} from './judgement-city.js';

const peals=[FIRST_PEAL,SECOND_PEAL];
const tau=2*Math.PI;
export function makeTower(world,keep,compact){
  const stone=keep(new T.MeshStandardMaterial({color:0x9c8996,roughness:.80,
    emissive:0x56434f,emissiveIntensity:.23}));
  const edge=keep(new T.MeshStandardMaterial({color:0xc2a79d,roughness:.68,
    emissive:0x815e61,emissiveIntensity:.20}));
  const roof=keep(new T.MeshStandardMaterial({color:0x455b78,roughness:.62,
    emissive:0x2a415e,emissiveIntensity:.32}));
  const timber=keep(new T.MeshStandardMaterial({color:0x4c3a47,roughness:.76,
    emissive:0x574354,emissiveIntensity:.15}));
  const metal=keep(new T.MeshStandardMaterial({color:0xc3854d,roughness:.37,metalness:.48,
    emissive:0x6a2c15,emissiveIntensity:.42,side:T.DoubleSide}));
  const brass=keep(new T.MeshStandardMaterial({color:0xe6b77d,roughness:.32,metalness:.42,
    emissive:0x9f542a,emissiveIntensity:.69}));
  const enamel=keep(new T.MeshStandardMaterial({color:0x66515a,roughness:.52,metalness:.24}));
  const window=keep(new T.MeshBasicMaterial({color:0x2d233b}));
  function add(parent,geo,mat,x=0,y=0,z=0){
    const object=new T.Mesh(keep(geo),mat);
    object.position.set(x,y,z);
    parent.add(object);
    return object;
  }
  function box(parent,w,h,d,m,x,y,z){
    return add(parent,new T.BoxGeometry(w,h,d),m,x,y,z);
  }
  const tower=new T.Group();
  world.add(tower);
  box(tower,5.83,.38,5.83,edge,0,.19,0);
  box(tower,5.16,7.88,5.16,stone,0,4.14,0);
  for(const [y,breadth] of [[.62,5.49],[2.25,5.31],[5.3,5.32],[7.98,5.54],[8.43,5.89],[14.93,5.77],[15.27,6.11]]){
    box(tower,breadth,.23,breadth,edge,0,y,0);
  }
  for(const x of [-2.49,2.49]){
    for(const z of [-2.49,2.49]){
      box(tower,.69,6.55,.69,stone,x,11.69,z);
      for(const y of [8.98,11.59,14.18]) box(tower,.82,.22,.82,edge,x,y,z);
    }
  }

  const arch=new T.Shape();
  arch.moveTo(-2.51,0);arch.lineTo(-1.78,0);arch.lineTo(-1.78,2.15);
  arch.bezierCurveTo(-1.78,3.54,-.74,4.17,0,4.60);
  arch.bezierCurveTo(.74,4.17,1.78,3.54,1.78,2.15);
  arch.lineTo(1.78,0);arch.lineTo(2.51,0);arch.lineTo(2.51,6.12);arch.lineTo(-2.51,6.12);arch.closePath();
  const archVeneer=new T.ExtrudeGeometry(arch,{depth:.38,bevelEnabled:true,bevelThickness:.045,
    bevelSize:.045,bevelSegments:2,steps:1,curveSegments:compact?13:24});
  keep(archVeneer);
  for(let i=0;i<4;i++){
    const side=new T.Group(),yaw=i*Math.PI/2;
    tower.add(side);
    side.rotation.y=yaw;
    const face=new T.Mesh(archVeneer,stone);
    face.position.set(0,8.52,2.30);
    side.add(face);
    const trim=new T.CatmullRomCurve3([
      [-1.76,8.62,2.78],[-1.76,10.72,2.78],[-1.18,12.11,2.78],[0,13.07,2.78],
      [1.18,12.11,2.78],[1.76,10.72,2.78],[1.76,8.62,2.78],
    ].map(p=>new T.Vector3(...p)));
    add(side,new T.TubeGeometry(trim,compact?30:46,.093,7,false),edge);
    for(const x of [-1.22,0,1.22]){
      for(const y of [3.41,6.10]){
        box(side,.45,1.15,.095,window,x,y,2.60);
        box(side,.56,.14,.26,edge,x,y-.56,2.67);
        box(side,.049,1.11,.056,edge,x,y,2.68);
        box(side,.47,.057,.056,edge,x,y+.09,2.68);
      }
    }
  }
  const cap=add(tower,new T.CylinderGeometry(1.82,4.36,2.20,4,1),roof,0,16.33,0);
  cap.rotation.y=Math.PI/4;
  add(tower,new T.CylinderGeometry(.41,.63,2.35,8),edge,0,18.43,0);
  add(tower,new T.SphereGeometry(.31,12,8),brass,0,19.71,0);
  box(tower,4.8,.52,.56,timber,0,13.56,0);
  box(tower,4.8,.36,.33,edge,0,13.78,0);

  const swing=new T.Group();
  swing.position.set(0,13.52,0);
  world.add(swing);
  const profile=[
    [0,-.17],[.48,-.17],[.54,-.27],[.57,-.44],[.91,-.52],[1.04,-.73],
    [1.10,-1.03],[1.17,-1.43],[1.33,-1.90],[1.52,-2.27],[1.84,-2.72],
    [2.03,-2.91],[2.04,-3.04],[1.91,-3.10],[1.74,-3.03],[1.70,-2.82],
    [1.47,-2.53],[1.28,-2.22],[1.11,-1.90],[.93,-1.42],[.89,-1.04],
    [.82,-.79],[.61,-.58],[0,-.42],
  ].map(v=>new T.Vector2(...v));
  add(swing,new T.LatheGeometry(profile,compact?53:84),metal);
  for(const [r,y,thick] of [[2.001,-2.98,.067],[1.865,-2.76,.042],[1.53,-2.29,.043],
    [1.113,-1.08,.031],[.91,-.59,.046]]){
    add(swing,new T.TorusGeometry(r,thick,7,compact?52:80),brass,0,y,0).rotation.x=Math.PI/2;
  }
  const engraving=keep(new T.OctahedronGeometry(.17));
  for(let i=0;i<18;i++){
    const a=i/18*tau,x=Math.cos(a),z=Math.sin(a);
    const jewel=new T.Mesh(engraving,i%3===0?enamel:brass);
    jewel.position.set(x*1.41,-2.09,z*1.41);
    jewel.rotation.y=-a;
    jewel.scale.set(.78,1.26,.68);
    swing.add(jewel);
  }
  const pin=add(swing,new T.CylinderGeometry(.19,.19,4.6,14),enamel,0,.07,0);
  pin.rotation.z=Math.PI/2;
  const clapper=new T.Group();
  clapper.position.y=-.37;
  swing.add(clapper);
  add(clapper,new T.CylinderGeometry(.068,.095,2.53,12),enamel,0,-1.30,0);
  add(clapper,new T.SphereGeometry(.277,compact?13:21,10),brass,0,-2.66,0);

  const waves=peals.map((at,i)=>{
    const groups=[];
    const mat=keep(new T.ShaderMaterial({
      depthWrite:false,transparent:true,side:T.DoubleSide,blending:T.AdditiveBlending,
      uniforms:{radius:{value:0},strength:{value:0},color:{value:new T.Color(i===0?0x88cff9:0xecc2a0)}},
      vertexShader:`varying vec3 wp;void main(){wp=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`,
      fragmentShader:`varying vec3 wp;uniform float radius,strength;uniform vec3 color;
        void main(){
          float lengthXZ=length(wp.xz);
          float delta=lengthXZ-radius;
          float swell=exp(-delta*delta*1.75);
          float echo=exp(-pow(delta+1.39,2.)*4.4)*.35;
          float dash=.67+.33*sin(atan(wp.z,wp.x)*52.+radius*.45);
          gl_FragColor=vec4(color,(swell+echo)*dash*strength);
        }`
    }));
    for(const y of [3.63,6.75,8.95]){
      const ring=add(world,new T.PlaneGeometry(106,106),mat,0,y,0);
      ring.rotation.x=-Math.PI/2;
      groups.push(ring);
    }
    return {at,mat,groups};
  });
  const bounce=new T.PointLight(0xffcb81,9,13,1.85);
  bounce.position.set(0,10.29,1.73);
  tower.add(bounce);
  const asleep=new T.Color(0x2d233b),lit=new T.Color(0xffb76b);
  return t=>{
    const lead=ease(t,9.49,11.95);
    const age=t-FIRST_PEAL;
    const next=t-SECOND_PEAL;
    const call=(age>=0?Math.sin(age*3.35)*Math.exp(-age*.39):0);
    const reply=(next>=0?Math.sin(next*3.32)*Math.exp(-next*.66):0);
    swing.rotation.z=-Math.sin(lead*Math.PI*.99)*.26+.31*call+.23*reply;
    swing.rotation.x=.037*Math.sin(t*2.7)*ease(t,10.98,12.2);
    const knock=(offset)=>Math.exp(-((offset/.18)**2));
    clapper.rotation.z=-swing.rotation.z*.86+.48*knock(age)-.45*knock(next);
    bounce.intensity=9+42*knock(age)+32*knock(next);
    window.color.copy(asleep).lerp(lit,ease(t,FIRST_PEAL+.45,FIRST_PEAL+1.22));
    brass.emissiveIntensity=.69+.38*knock(age)+.33*knock(next);
    waves.forEach(({at,mat,groups})=>{
      const age=t-at;
      groups.forEach((g,j)=>{
        g.visible=age>=0&&age<5.7;
        g.position.y=[3.63,6.75,8.95][j]+.42*Math.sin(age*.5+j);
      });
      mat.uniforms.radius.value=Math.max(0,age)*WAVE_SPEED+1.6;
      mat.uniforms.strength.value=.30*ease(age,0,.26)*(1-ease(age,2.9,5.68));
    });
  };
}

export function makeChimes(){
  let context,last=-1,frames=0;
  function enable(){
    if(!window.AudioContext) return;
    try{
      context??=new AudioContext();
      if(context.state==='suspended') context.resume().catch(()=>{});
    }catch{ /* The visual wave carries each strike when sound is blocked. */ }
  }
  if(navigator.userActivation?.hasBeenActive) enable();
  addEventListener('pointerdown',enable);
  addEventListener('keydown',enable);
  function ring(){
    const t=context.currentTime;
    const partials=[[123,.044,2.7],[247,.065,3.4],[294,.029,1.92],[373,.041,1.26],
      [510,.015,.92],[681,.013,.82],[912,.007,.64]];
    for(const [hz,volume,length] of partials){
      const voice=context.createOscillator(),gain=context.createGain();
      voice.frequency.value=hz;
      gain.gain.setValueAtTime(.0001,t);
      gain.gain.exponentialRampToValueAtTime(volume,t+.012);
      gain.gain.exponentialRampToValueAtTime(.0001,t+length);
      voice.connect(gain).connect(context.destination);
      voice.start(t);
      voice.stop(t+length+.025);
      voice.onended=()=>gain.disconnect();
    }
  }
  return {
    update(t){
      const step=t-last;
      frames=step>0&&step<.18?frames+1:0;
      if(frames>=3&&!document.hidden&&context?.state==='running'&&peals.some(at=>last<at&&t>=at)) ring();
      last=t;
    },
    dispose(){
      removeEventListener('pointerdown',enable);
      removeEventListener('keydown',enable);
      if(context&&context.state!=='closed') context.close().catch(()=>{});
    }
  };
}
