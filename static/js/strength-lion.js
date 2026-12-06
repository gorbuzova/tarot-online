import * as T from '../vendor/three/three.module.min.js';
import {TAU,ease,mix,oval,random,sculpt,smooth,strand,union,v} from './strength-sculpt.js';

const gold=new T.Color(0xbf824a),cream=new T.Color(0xf4d4a0),shade=new T.Color(0x71412c);
const bodyParts=[
  [oval(0,2.24,-.80,.84,1.02,2.02),.2],
  [oval(0,2.49,.62,.94,1.18,1.25,-.16),.37],
  [oval(0,2.43,-2.14,.72,.95,1.05),.28],
  [oval(0,3.04,1.16,.71,.99,.83,.33),.32]
];
for(const side of [-1,1]){
  const x=side*.57;
  bodyParts.push(
    [oval(x,2.08,.88,.40,1.04,.55),.26],
    [oval(x,1.12,1.05,.26,.85,.29,-.10),.17],
    [oval(x,.52,1.12,.205,.44,.25,.13),.14],
    [oval(x,.20,1.29,.31,.205,.43),.12],
    [oval(x,1.93,-2.27,.45,.90,.70,-.41),.23],
    [oval(x,1.27,-2.73,.27,.68,.55,.49),.17],
    [oval(x,.58,-2.65,.199,.48,.27,-.28),.13],
    [oval(x,.18,-2.48,.29,.19,.38),.10]
  );
  for(const toe of [-1,0,1]){
    bodyParts.push([oval(x+toe*.145,.135,1.55,.105,.126,.22),.05],
      [oval(x+toe*.13,.13,-2.23,.097,.115,.20),.045]);
  }
}
const bodyField=union(bodyParts);
const skull=union([
  [oval(0,.22,.38,.80,.69,.79,-.08),.15],
  [oval(0,.11,.73,.60,.59,.63,.24),.20],
  [oval(0,.055,1.06,.39,.39,.54,.35),.14],
  [oval(-.26,-.235,1.24,.343,.285,.435),.13],
  [oval(.26,-.235,1.24,.343,.285,.435),.13],
  [oval(-.51,-.08,.72,.309,.46,.54,-.22),.19],
  [oval(.51,-.08,.72,.309,.46,.54,-.22),.19],
  [oval(-.46,.375,.82,.29,.215,.40,.34),.13],
  [oval(.46,.375,.82,.29,.215,.40,.34),.13],
]);
const eyes=[-1,1].map(side=>oval(side*.492,.245,1.043,.248,.111,.251));
function skullField(x,y,z){
  const fold=skull(x,y,z);
  return -smooth(-fold,eyes[x<0?0:1](x,y,z),.094);
}

function coat(x,y,z,c){
  const brush=(Math.sin(z*45+Math.sin(x*11)+y*16)+Math.sin(z*67+y*24+x*53))*.5;
  c.copy(gold).lerp(shade,ease(y,2.32,3.9)*.39).lerp(cream,(1-ease(y,.09,1.95))*.46)
    .multiplyScalar(1+brush*.08);
}

function face(x,y,z,c){
  const a=Math.abs(x);
  const muzzle=ease(z,.90,1.49)*(1-ease(y,-.28,.085));
  const brow=ease(y,.40,.78)*.42;
  const eyeMark=Math.exp(-((a-.48)**2/.059+(y-.205)**2/.068))*ease(z,.62,1.23);
  const brush=Math.cos(x*57+y*21+z*28)*Math.sin(y*31-z*51+x*15);
  c.copy(gold).lerp(cream,muzzle*.83).lerp(shade,brow+eyeMark*.37).multiplyScalar(1+brush*.09);
}

const soot=new T.Color(0x281913);
const noseHighlight=new T.Color(0x9b6551);
const nosePaint=(x,y,z,c)=>c.copy(soot).lerp(noseHighlight,
  ease(y,-.18,.06)*.57+.08*Math.sin(z*189+x*81)*Math.cos(y*133-z*46));

function shaderPose(mat,time,amount){
  mat.onBeforeCompile=shader=>{
    shader.uniforms.pace=time;shader.uniforms.dissolve=amount;
    shader.vertexShader='uniform float pace; varying vec3 bodyLocal;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',String.raw`
      #include <begin_vertex>
      float stepA=smoothstep(.03,.46,pace),stepB=smoothstep(.46,.97,pace);
      float side=smoothstep(-.19,.19,position.x);
      float front=smoothstep(-1.59,-.60,position.z);
      float step=mix(mix(stepA,stepB,side),mix(stepB,stepA,side),front);
      float stance=1.-smoothstep(.20,2.14,position.y);
      transformed.z+=stance*(step-pace)*1.02;
      transformed.y+=stance*.29*sin(step*3.141593);
      transformed.x+=sin(pace*6.283)*.032*smoothstep(.6,2.8,position.y);
      bodyLocal=position;
    `);
    shader.fragmentShader='uniform float dissolve; varying vec3 bodyLocal;\n'+shader.fragmentShader.replace(
      '#include <alphatest_fragment>',String.raw`
      #include <alphatest_fragment>
      float d=fract(sin(dot(floor(bodyLocal*67.),vec3(19.2,36.3,17.1)))*47451.71);
      if(d<dissolve)discard;
    `);
  };
}

function maneMaterial(hue,time,force,fade,keep){
  const mat=keep(new T.MeshStandardMaterial({color:hue,roughness:.85,vertexColors:true}));
  mat.defines={USE_UV:''};
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{windTime:time,windForce:force,maneFade:fade});
    shader.vertexShader='uniform float windTime,windForce; varying vec2 fiber;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',String.raw`
      #include <begin_vertex>
      fiber=uv;
      float u=uv.y*uv.y;
      float flutter=sin(windTime*5.-u*5.+position.y*1.6)+sin(windTime*8.+position.x*5.-u*8.)*.28;
      transformed.x+=u*(.21+flutter*.34)*windForce;
      transformed.y+=u*(.14*sin(windTime*4.+position.x*2.-u*7.)+.08)*windForce;
      transformed.z+=u*(.14+flutter*.27)*windForce;
    `);
    shader.fragmentShader='uniform float maneFade; varying vec2 fiber;\n'+shader.fragmentShader.replace(
      '#include <alphatest_fragment>',String.raw`
      #include <alphatest_fragment>
      float erosion=fract(sin(dot(floor(fiber*81.),vec2(12.99,51.18)))*43758.54);
      if(erosion<maneFade*(.57+fiber.y*.61))discard;
      diffuseColor.rgb*=.72+.28*pow(.5+.5*sin(fiber.x*283.0+fiber.y*.74),.7);
    `);
  };
  return mat;
}

export function makeLion(parent,keep,compact){
  const root=new T.Group();parent.add(root);
  const neck=new T.Group();root.add(neck);neck.position.set(0,3.31,1.10);
  const time={value:0},force={value:1},fade={value:0},pace={value:0};
  const materials=[];
  function material(color,spec={}){
    const mat=keep(new T.MeshStandardMaterial({color,roughness:.79,...spec,transparent:true}));
    materials.push(mat);return mat;
  }
  function object(geometry,material,parent=neck){
    const mesh=new T.Mesh(keep(geometry),material);parent.add(mesh);return mesh;
  }
  const skin=material(0xffffff,{vertexColors:true}),faceSkin=material(0xffffff,{vertexColors:true});
  shaderPose(skin,pace,fade);
  const body=object(sculpt(bodyField,[-1.42,-.22,-3.56],[1.42,4.36,2.12],
    compact?[30,44,58]:[37,55,72],coat),skin,root);
  body.renderOrder=1;body.frustumCulled=false;
  object(sculpt(skullField,[-1.06,-.66,-.57],[1.06,1.17,1.81],
    compact?[43,38,47]:[57,51,63],face),faceSkin);
  const leather=material(0x44251d),earColor=material(0x905738);
  const velvet=material(0xffffff,{vertexColors:true,roughness:.65});
  const dark=material(0x23141b,{roughness:.62});
  const mouth=material(0x2d0b14,{roughness:.44});
  const tooth=material(0xffe6bb,{roughness:.46});
  const iris=material(0xbe781f,{emissive:0x502400,emissiveIntensity:.42,roughness:.33});
  const pupil=material(0x100b09,{roughness:.33});
  const highlight=material(0xffebbd,{emissive:0xffe0b0,emissiveIntensity:.35});

  function patchEllipsoid(mat,x,y,z,sx,sy,sz,parent=neck){
    const mesh=object(new T.SphereGeometry(1,24,16),mat,parent);
    mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);return mesh;
  }
  const lids=[],closedLids=[];
  const lidFur=material(0xb77b51);
  for(const sign of [-1,1]){
    const ear=new T.Group();ear.rotation.z=-sign*.37;ear.rotation.y=sign*.33;
    ear.position.set(sign*.665,.69,.14);neck.add(ear);
    object(sculpt(union([[oval(0,0,0,.276,.321,.135),.10],[oval(0,-.16,-.064,.252,.24,.14),.12]]),
      [-.33,-.46,-.28],[.33,.38,.20],[19,22,14],face),faceSkin,ear);
    patchEllipsoid(earColor,0,.015,.109,.166,.212,.043,ear);

    const socket=new T.Group();socket.position.set(sign*.485,.25,1.097);
    socket.rotation.y=sign*.42;socket.rotation.z=sign*.15;socket.scale.set(.93,.73,1);neck.add(socket);
    const opening=new T.Group();socket.add(opening);lids.push(opening);
    const lid=patchEllipsoid(lidFur,0,.043,.028,.204,.1,.047,socket);
    closedLids.push(lid);
    patchEllipsoid(dark,0,0,.016,.211,.106,.066,opening);
    patchEllipsoid(iris,-sign*.017,-.004,.072,.088,.084,.030,opening);
    patchEllipsoid(pupil,-sign*.016,-.004,.100,.039,.057,.014,opening);
    patchEllipsoid(highlight,-sign*.042,.027,.112,.018,.016,.009,opening);
    const upper=[v(-.211,.002,.025),v(-.126,.077,.071),v(0,.095,.082),v(.139,.063,.071),v(.212,-.014,.025)];
    object(strand(upper,[.010,.026,.031,.023,.009],7,17),leather,opening);
    object(strand([v(-.21,.002,.025),v(-.125,-.069,.066),v(.031,-.084,.078),v(.21,-.014,.025)],
      [.009,.021,.022,.009],7,16),leather,opening);
  }

  const nose=(x,y,z)=>{
    const a=.183+.12*ease(y,-.26,.052);
    return oval(0,-.090,1.567,a,.155,.142)(x,y,z);
  };
  object(sculpt(nose,[-.34,-.29,1.38],[.34,.10,1.76],[27,18,19],nosePaint),velvet);
  for(const sign of [-1,1]){
    const nostril=patchEllipsoid(dark,sign*.134,-.085,1.692,.094,.035,.019);
    nostril.rotation.z=sign*.21;
    for(let i=0;i<8;i++){
      const dz=.15*random(i+41),dy=.14*random(i+19);
      const x=sign*(.20+random(i+77)*.28);
      patchEllipsoid(leather,x,-.246-dy,1.592-dz,.016,.014,.013);
    }
    for(let i=0;i<5;i++){
      const y=-.30-i*.036;
      object(strand([v(sign*.33,y,1.55),v(sign*.62,y-.01,1.54),v(sign*.90,y+.035-i*.018,1.43),
        v(sign*(1.07+i*.04),y+.08-i*.031,1.18)],[.014,.008,.005,.0015],5,11),tooth);
    }
  }
  object(strand([v(0,-.17,1.705),v(0,-.31,1.633),v(0,-.295,1.646)],[.022,.025,.014],6,9),leather);
  const jaw=new T.Group();jaw.position.set(0,-.29,.55);neck.add(jaw);
  const jawField=union([
    [oval(0,-.265,.61,.475,.235,.619,-.09),.12],
    [oval(0,-.196,.29,.517,.283,.43),.21],
    [oval(0,-.198,.86,.37,.163,.327),.13],
  ]);
  object(sculpt(jawField,[-.65,-.60,-.23],[.74,.22,1.55],[40,26,47],
    (x,y,z,c)=>c.copy(cream).lerp(gold,ease(y,-.39,-.08)*.55).multiplyScalar(.92+.06*Math.sin(z*94+x*39))),faceSkin,jaw);
  patchEllipsoid(mouth,0,-.067,.49,.365,.071,.431,jaw);
  const palate=patchEllipsoid(mouth,0,-.438,.81,.445,.151,.51);
  const tongue=material(0xa65252,{roughness:.43});
  patchEllipsoid(tongue,0,-.003,.55,.198,.046,.319,jaw);
  for(const sign of [-1,1]){
    object(strand([v(sign*.301,-.376,1.364),v(sign*.310,-.508,1.367),v(sign*.273,-.655,1.367)],
      [.064,.054,.005],8,10),tooth);
    object(strand([v(sign*.269,-.075,.855),v(sign*.275,.020,.889),v(sign*.255,.099,.875)],
      [.048,.038,.004],7,8),tooth,jaw);
    for(let i=0;i<4;i++){
      patchEllipsoid(tooth,sign*(.15+i*.055),-.05,.994-i*.083,.044,.079,.047,jaw);
    }
  }

  // The head and shoulder layers start inside the neck. Each tapered lock has
  // an individual bend and color, and different lengths expose its neighbors.
  const mane=object(sculpt(union([[oval(0,-.34,.11,.97,1.23,1.02),.16],
    [oval(0,-.87,-.48,1.06,1.14,1.23,.38),.33]]),
    [-1.22,-2.24,-1.89],[1.22,1.1,1.30],[27,34,32],
    (x,y,z,c)=>c.copy(shade).lerp(gold,.28+Math.sin(x*31+z*19+y*12)*.15)),faceSkin);
  const furColors=[0xa06239,0xb47545,0x663827,0xc18a53,0x825335,0xd0a36d];
  const fur=furColors.map(hue=>maneMaterial(hue,time,force,fade,keep));
  const locks=[];
  for(let layer=0;layer<3;layer++){
    const count=compact?[29,36,39][layer]:[44,54,64][layer];
    for(let i=0;i<count;i++){
      const id=i+layer*67,a=i/count*TAU+random(id)*.22;
      const x=Math.cos(a),y=Math.sin(a);
      const chin=Math.max(0,-y);
      const start=v(x*(.70+layer*.18),.18+y*(.65+layer*.18)-layer*.25,.45-layer*.25+chin*.53);
      const length=(.64+random(id+40)*.63)*(1+layer*.21);
      const bend=(random(id+40)-.5)*.49;
      const end=v(start.x+x*length*.55+bend,start.y+length*(y*.53-.55),start.z-length*(.68-chin*.22));
      const points=[start,v(start.x+x*.26,start.y+y*.24-.11,start.z+.12+chin*.23),
        v(mix(start.x,end.x,.68)+bend,mix(start.y,end.y,.66),mix(start.z,end.z,.54)),end];
      const width=(.068+random(id+70)*.106)*(1+layer*.15);
      const geo=strand(points,[width*.18,width,width*.74,width*.42,.0045],compact?6:8,compact?9:13);
      const colors=[];const light=new T.Color();
      for(let j=0;j<geo.attributes.uv.count;j++){
        const f=geo.attributes.uv.getY(j);
        light.setScalar(.41+ease(f,0,.8)*.49+.12*Math.sin(f*12+id));colors.push(...light);
      }
      geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
      const lock=object(geo,fur[(i+layer*3)%fur.length]);lock.userData.detail=layer===2&&i%2===0;
      locks.push(lock);
    }
  }

  const tail=new T.Group();root.add(tail);tail.position.set(0,2.64,-2.81);
  object(strand([v(0,0,0),v(-.36,-.35,-.65),v(-.62,-.91,-1.10),v(-.44,-1.49,-1.57),v(-.28,-1.34,-2.29)],
    [.142,.123,.093,.076,.056],9,31),material(0xbb814e),tail);
  object(strand([v(-.30,-1.34,-2.23),v(-.24,-1.32,-2.46),v(-.17,-1.21,-2.73),v(-.04,-1.10,-2.86)],
    [.06,.185,.126,.007],9,14),material(0x553229),tail);

  return {root,neck,update(t,alpha,harmony,coarse){
    const roar=ease(t,11.91,12.76)*(1-ease(t,13.21,13.99));
    const bow=ease(t,13.75,15.92)*(1-ease(t,18.05,19.35));
    const slowClose=ease(t,19.03,20.36);
    const blink=ease(t,10.94,11.11)*(1-ease(t,11.15,11.34));
    root.position.set(-.42,1.02,pace.value*1.02);
    root.rotation.z=Math.sin(t*3.4)*.018*(1-harmony);
    neck.rotation.set(bow*.31-roar*.24+Math.sin(t*2.7)*.021, -.19*Math.sin(t*.92)*(.32+.68*(1-harmony)),.025*Math.cos(t*2.4));
    neck.position.y=3.31+.095*roar-.135*bow+.029*Math.sin(t*3.2);
    palate.visible=roar>.19;
    jaw.rotation.x=-.028+roar*.60+Math.sin(t*30)*.022*roar+.085*bow;
    const shut=Math.max(slowClose,blink);
    for(const [i,eye] of lids.entries()){
      eye.scale.y=1-.93*shut;
      closedLids[i].visible=shut>.23;
      closedLids[i].scale.y=.081*shut;
    }
    tail.rotation.set(Math.sin(t*3.6)*(.09+.08*(1-harmony)),Math.sin(t*2.7)*(.15+.18*(1-harmony)),.10);
    time.value=t;force.value=1.42-harmony*1.05+roar*.45;
    pace.value=ease(t,14.45,17.12);fade.value=ease(t,20.74,22.17);
    const visible=alpha*(1-ease(t,21.22,22.22));
    root.visible=visible>.002;
    for(const mat of materials)mat.opacity=visible;
    for(const lock of locks)lock.visible=!(coarse&&lock.userData.detail);
    mane.visible=fade.value<.86;
  }};
}
