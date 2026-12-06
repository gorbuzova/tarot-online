import * as T from '../vendor/three/three.module.min.js';
import {TAU,ease,mix,oval,random,sculpt,smooth,strand,union,v} from './strength-sculpt.js';

const skull=union([
  [oval(0,.15,-.38,.79,.69,.97,-.12),.20],
  [oval(0,.10,.46,.54,.50,.96,.26),.22],
  [oval(0,-.17,1.08,.56,.27,.68,.11),.19],
  [oval(0,-.087,1.56,.60,.29,.45,-.04),.13],
  [oval(0,.355,.42,.365,.50,.61,.27),.15],
  [oval(.55,.02,.10,.38,.48,.84,-.23),.19],
  [oval(-.55,.02,.10,.38,.48,.84,-.23),.19],
  [oval(.56,.36,.53,.27,.22,.59,.22),.11],
  [oval(-.56,.36,.53,.27,.22,.59,.22),.11],
]);
const sockets=[-1,1].map(s=>oval(s*.65,.31,.744,.23,.139,.29));
const nares=[-1,1].map(s=>oval(s*.305,.036,1.822,.151,.102,.164));
const ink=new T.Color(0x175c60),jade=new T.Color(0x6cb3a0),gilt=new T.Color(0xbd8242);
function skinPaint(x,y,z,c){
  const stripes=Math.cos(z*38+Math.sin(y*17+x*7)*2.5)*Math.cos(x*32+y*18);
  const split=ease(y,-.4,.51);
  const mask=.26+.36*split+.13*Math.cos(z*4.3+y*7.7+x*5);
  c.copy(ink).lerp(jade,mask).lerp(gilt,ease(y,.27,.84)*.34)
    .multiplyScalar(.89+.11*stripes);
}

export const breath=t=>ease(t,11.94,12.79)*(1-ease(t,14.01,15.38));
export const discipline=t=>ease(t,14.51,18.05);
export const pearl=v(0,6.17,1.27);

export function makeDragonHead(group,keep,compact,uniforms){
  const root=new T.Group();group.add(root);
  const {vanish}=uniforms;
  function paint(color,extra={}){
    const mat=keep(new T.MeshStandardMaterial({color,roughness:.65,...extra,transparent:true}));
    mat.defines={USE_UV:''};
    mat.onBeforeCompile=shader=>{
      shader.uniforms.vanish=vanish;
      shader.vertexShader='varying vec3 carved;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\ncarved=position;');
      shader.fragmentShader='uniform float vanish; varying vec3 carved;\n'+
         shader.fragmentShader.replace('#include <alphatest_fragment>',String.raw`
          #include <alphatest_fragment>
          float erosion=fract(sin(dot(floor(carved*89.),vec3(19.2,36.3,17.1)))*47451.71);
          if(erosion<vanish)discard;
        `);
    };
    return mat;
  }
  const mats=[];
  function mat(color,extra){
    const m=paint(color,extra);mats.push(m);return m;
  }
  const skin=mat(0xffffff,{vertexColors:true,metalness:.08});
  const horn=mat(0xd0a361,{roughness:.58,vertexColors:true});
  const hairA=mat(0x552d23,{vertexColors:true});
  const hairB=mat(0xbf873d,{vertexColors:true});
  const hairC=mat(0x755338,{vertexColors:true});
  const gum=mat(0x340a13,{roughness:.46});
  const tongue=mat(0xb75646,{roughness:.51});
  const ivory=mat(0xf9dfaa);
  const pupil=mat(0x1d1418);
  const amber=mat(0xf2bc59,{emissive:0xff9a34,emissiveIntensity:.49,roughness:.38});
  const gleam=mat(0xffe6a9,{emissive:0xffd69a,emissiveIntensity:.55});
  const rim=mat(0x86623b);
  const crest=mat(0x8c964f,{roughness:.63});
  const cheek=mat(0x39716b,{roughness:.67});

  function put(g,m,p=root){
    const mesh=new T.Mesh(keep(g),m);p.add(mesh);return mesh;
  }
  function orb(m,x,y,z,sx,sy,sz,p=root){
    const mesh=put(new T.SphereGeometry(1,compact?16:22,12),m,p);
    mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);return mesh;
  }
  function locks(points,radii,m,p=root,sides=8,steps=15){
    const shape=strand(points,radii,sides,steps);
    if(m.vertexColors){
      const uv=shape.attributes.uv,values=[];
      for(let i=0;i<uv.count;i++){
        const u=uv.getY(i),turn=uv.getX(i);
        const bands=.77+.23*Math.cos(u*68+turn*TAU*.76);
        const k=(.38+.52*ease(u,0,.92))*bands+.14;
        values.push(k,k,k);
      }
      shape.setAttribute('color',new T.Float32BufferAttribute(values,3));
    }
    return put(shape,m,p);
  }
  function faceField(x,y,z){
    const i=x<0?0:1;
    return -smooth(smooth(-skull(x,y,z),sockets[i](x,y,z),.10),nares[i](x,y,z),.06);
  }
  put(sculpt(faceField,[-1.15,-.65,-1.47],[1.15,1.05,2.14],
    compact?[43,34,52]:[56,44,68],skinPaint),skin);

  const jaw=new T.Group();jaw.position.set(0,-.27,-.23);root.add(jaw);
  const lower=union([
    [oval(0,-.24,.83,.57,.275,1.00,-.025),.20],
    [oval(0,-.171,1.47,.533,.196,.68,.083),.14],
    [oval(.31,-.246,.34,.264,.378,.66,.42),.13],
    [oval(-.31,-.246,.34,.264,.378,.66,.42),.13],
  ]);
  put(sculpt(lower,[-.76,-.76,-.48],[.76,.25,2.26],[42,26,54],
    (x,y,z,c)=>c.copy(gilt).lerp(jade,ease(y,-.52,-.04)*.55).multiplyScalar(.80+.14*Math.cos(z*27+x*13))),skin,jaw);
  for(let i=0;i<6;i++){
    const z=.15+i*.247,y=.628-.06*i+.065*Math.sin(i*1.4);
    for(const sign of [-1,1]){
      locks([v(sign*.047,y-.065,z+.18),v(sign*.138,y-.006,z+.08),
        v(sign*.195,y-.004,z-.025),v(sign*.28,y-.068,z-.17)],
        [.031,.077,.069,.008],i%3===0?crest:cheek);
    }
  }
  const mouth=[];
  mouth.push(orb(gum,0,-.314,1.25,.44,.111,.64));
  mouth.push(orb(gum,0,-.024,1.11,.493,.092,.87,jaw));
  mouth.push(orb(tongue,0,.014,1.15,.218,.038,.49,jaw));

  const whiskerBases=[];
  const eyes=[];
  for(const s of [-1,1]){
    const eye=new T.Group();root.add(eye);eye.position.set(s*.639,.319,.86);
    eye.rotation.y=s*.60;eye.rotation.z=s*.28;eyes.push(eye);
    orb(pupil,0,0,.012,.208,.126,.055,eye);
    orb(amber,0,.007,.054,.143,.092,.046,eye);
    orb(pupil,s*.022,.006,.094,.035,.077,.016,eye);
    orb(gleam,-s*.032,.051,.097,.023,.016,.009,eye);
    locks([v(-.21,.015,.022),v(-.09,.098,.08),v(.06,.099,.085),v(.22,.011,.036)],
      [.016,.048,.045,.009],rim,eye,8);
    locks([v(-.21,.015,.022),v(-.10,-.083,.062),v(.07,-.091,.066),v(.22,.011,.036)],
      [.008,.023,.021,.008],cheek,eye,7);

    const brow=[v(s*.33,.473,.908),v(s*.63,.534,.79),v(s*.90,.702,.25),
      v(s*1.03,.82,-.24),v(s*1.27,1.11,-.55)];
    locks(brow,[.103,.174,.144,.082,.005],horn,root,10,21);
    orb(pupil,s*.31,.039,1.839,.144,.081,.068).rotation.z=s*.20;
    // Antlers grow along the cheek axis before dividing into backward-swept branches.
    locks([v(s*.56,.59,-.60),v(s*.76,1.12,-.97),v(s*.93,1.59,-1.34),
      v(s*1.01,2.20,-1.72),v(s*.91,2.85,-1.86)],[.25,.202,.143,.081,.003],horn,root,11,26);
    locks([v(s*.83,1.39,-1.22),v(s*1.12,1.79,-1.53),v(s*1.47,2.08,-1.82),
      v(s*1.64,2.50,-2.16)],[.113,.104,.068,.003],horn,root,9,16);
    locks([v(s*.73,.94,-.94),v(s*1.19,1.11,-1.42),v(s*1.50,1.40,-1.91)],
      [.111,.086,.004],horn,root,9,15);
    locks([v(s*.70,.39,-.62),v(s*1.03,.64,-.91),v(s*1.45,.65,-1.55),v(s*1.53,.81,-1.98)],
      [.15,.23,.117,.006],cheek,root,8,15);
    for(let i=0;i<9;i++){
      const station=i/8,z=mix(.28,1.70,station),thickness=.047+random(i+s*41)*.034;
      const x=s*mix(.52,.46,station);
      const y=-.293;
      const fang=thickness*(i===6?4.7:2.8);
      mouth.push(locks([v(x,y,z),v(x+s*.014,y-fang*.45,z+.023),v(x-s*.02,y-fang,z-.053)],
        [thickness,thickness*.63,.004],ivory,root,7,8));
      const zy=z+.24;
      mouth.push(locks([v(x*.91,-.115,zy),v(x*.95,-.041,zy+.01),v(x*.91,i===5?.12:.032,zy-.045)],
        [thickness*.76,thickness*.4,.004],ivory,jaw,7,7));
    }
    whiskerBases.push({side:s,start:v(s*.452,-.132,1.71)});
  }
  const hair=[hairA,hairC,hairB];
  const tufts=[];
  for(let i=0;i<(compact?29:45);i++){
    const a=TAU*i/(compact?29:45);
    const x=Math.cos(a),y=Math.sin(a),s=Math.sign(x);
    const span=.78+random(i+21)*1.01;
    const start=v(x*.61,y*.48-.03,-.43);
    const tuft=locks([start,v(x*.93,y*.76,-.59),
      v(x*(1.17+span*.38),y*(.95+span*.29)+(y<0?-.41:.24),-1.10-span*.32),
      v(x*(1.16+span*.61)+s*.18,y*(.81+span*.47)+(y<0?-.58:.49),-1.46-span*.53)],
      [.078,.19+random(i)*.08,.12,.005],hair[i%3],root,8,14);
    tufts.push(tuft);
  }
  for(const s of [-1,1])for(let i=0;i<5;i++){
    const x=s*(.10+i*.077);
    locks([v(x,-.48,1.52),v(x*1.24,-.72,1.04),v(x*1.64,-.82-i*.041,.44)],
      [.082,.062,.002],hair[(i+2)%3],jaw,7,13);
    locks([v(s*.50,-.07,1.39-i*.19),v(s*(.75+i*.045),-.27,1.24-i*.22),
      v(s*(.87+i*.106),-.46-i*.053,.71-i*.23)],[.080,.106,.005],hair[i%3],root,7,13);
  }

  const whiskers=whiskerBases.map(({side,start})=>{
    const mesh=locks([start,v(side*.92,-.10,2.06),v(side*1.9,.13,2.32),
      v(side*2.85,.61,2.35),v(side*3.1,1.04,2.16),v(side*2.71,1.53,1.97)],
      [.054,.045,.036,.027,.014,.0038],horn,root,7,45);
    return {mesh,base:mesh.geometry.attributes.position.array.slice(),side};
  });
  const point=v(),lift=v(.0,-.36,1.71);
  return {root,update(t,alpha){
    const fire=breath(t),calm=discipline(t);
    const opening=.028+.43*fire+.044*Math.sin(t*7.4)*fire;
    jaw.rotation.x=opening;
    for(const parts of mouth)parts.visible=opening>.086;
    for(const eye of eyes)eye.scale.y=1-.30*ease(t,18.01,19.87)+.028*Math.sin(t*2.03);
    for(const [i,tuft] of tufts.entries()){
      tuft.rotation.set(Math.sin(t*3.4+i*.6)*.072*(1-calm*.65),
        Math.cos(t*2.8+i)*.075*(1-calm*.65),Math.sin(t*2.84+i*.29)*.045);
    }
    for(const {mesh,base,side} of whiskers){
      const position=mesh.geometry.attributes.position,uv=mesh.geometry.attributes.uv;
      for(let i=0;i<position.count;i++){
        const u=uv.getY(i),wave=u*u*(1-calm*.57);
        point.fromArray(base,i*3);
        point.x+=side*wave*.32*Math.sin(t*3.24-u*4.9);
        point.y+=wave*.53*Math.sin(t*4.10-u*5.2+side);
        point.z+=wave*.29*Math.cos(t*3.37-u*7);
        position.setXYZ(i,...point);
      }
      position.needsUpdate=true;mesh.frustumCulled=false;
    }
    for(const material of mats)material.opacity=alpha;
  },mouth(out){
    return root.localToWorld(out.copy(lift));
  }};
}
