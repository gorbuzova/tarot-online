import * as T from '../vendor/three/three.module.min.js';
import {TAU,ease,mix,random,strand,v} from './strength-sculpt.js';
import {breath,discipline,makeDragonHead,pearl} from './strength-dragon-head.js';

const open=new T.CatmullRomCurve3([
  v(-.42,8.64,2.2),v(-1.70,8.39,1.02),v(-2.35,7.12,.37),v(-2.3,5.15,1.02),
  v(-3.52,4.10,2.40),v(-5.95,4.74,2.58),v(-7.81,6.30,.69),v(-7.72,5.54,-2.39),
  v(-5.52,3.38,-3.68),v(-2.05,2.29,-3.15),v(2.05,2.48,-2.78),v(5.55,4.34,-2.98),
  v(6.30,7.23,-4.07),v(4.98,9.28,-5.35),v(2.36,8.42,-5.68),v(2.9,7.48,-4.72)
]);
const loop=new T.CatmullRomCurve3([
  v(-1.02,9.35,1.66),v(-2.87,9.24,.47),v(-4.42,8.12,-.40),v(-5.18,6.03,-.56),
  v(-4.77,3.64,.13),v(-3.05,2.15,1.07),v(-.4,1.85,1.7),v(2.95,2.67,1.4),
  v(4.80,4.4,.55),v(4.80,7.27,-.55),v(3.54,9.62,-1.33),v(.95,10.58,-2.20),
  v(-2.41,10.13,-2.46),v(-3.92,8.64,-3.65),v(-2.99,7.28,-4.64),v(-.65,7.18,-3.60)
]);
const coiled=v();
function spine(u,t,out){
  const calm=discipline(t);
  const wrap=ease(t,15.78,19.25);
  open.getPointAt(u,out);loop.getPointAt(u,coiled);
  out.lerp(coiled,wrap);
  const wave=(1-calm*.63)*(.23+.42*ease(u,.06,.78));
  out.x+=wave*Math.sin(u*15-t*1.63)+breath(t)*1.11*(1-ease(u,0,.25));
  out.y+=wave*.69*Math.sin(u*17-t*1.26)+breath(t)*.47*(1-ease(u,0,.27));
  out.z+=wave*1.26*Math.sin(u*18-t*1.97);
  return out;
}
const profile=u=>(.665+.426*ease(u,.01,.26))*(1-.988*ease(u,.54,1));
const eyeAim=v(),lookMatrix=new T.Matrix4(),up=v(0,1,0),calmAim=pearl.clone().add(v(.8,.73,2.5));
const front=v(0,0,1),other=v(.8,0,.2);

const bodyVertex=[
  'varying vec2 tex; varying vec3 point,facing;',
  'void main(){tex=uv;facing=normalize(mat3(modelMatrix)*normal);point=(modelMatrix*vec4(position,1.)).xyz;',
  'gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}'
].join('\n');
const bodyFragment=String.raw`
  uniform float clock,opacity,vanish,charge;
  varying vec2 tex;
  varying vec3 point,facing;
  float hash(vec2 a){return fract(sin(dot(a,vec2(127.1,311.7)))*43758.5453);}
  void main(){
    float r=hash(floor(tex*vec2(1420.,471.)));
    if(r<vanish)discard;
    vec3 n=normalize(facing),view=normalize(cameraPosition-point);
    float u=tex.x,angle=tex.y*6.283185;
    vec2 p=vec2(u*81.0,tex.y*21.0);
    float column=floor(p.x);
    p.y+=mod(column,2.)*.5;
    vec2 id=floor(p);
    vec2 cell=fract(p)-vec2(.44,.5);
    float plate=1.-smoothstep(.30,.50,length(vec2(cell.x*.92,cell.y*(.95+cell.x*.8))));
    float glint=exp(-abs(length(vec2(cell.x*.83,cell.y))- .37)*21.)*smoothstep(-.3,.24,cell.x);
    float belly=smoothstep(.52,.77,cos(angle-.76-.12*sin(u*29.)));
    float seam=smoothstep(.84,.967,fract(u*68.+cos(angle)*.52));
    float broken=hash(id*.74);
    float flecks=.5+.5*sin(u*3640.+angle*173.+sin(u*130.));
    vec3 blue=mix(vec3(.022,.15,.17),vec3(.24,.65,.53),plate*(.70+.23*broken));
    blue+=glint*vec3(.13,.26,.20)+flecks*.025;
    vec3 ocher=mix(vec3(.68,.49,.29),vec3(.39,.24,.16),seam*.82);
    ocher+=.093*cos(angle*2.5)+.05*broken;
    vec3 base=mix(blue,ocher,belly);
    float key=max(0.,dot(n,normalize(vec3(-.46,.71,.46))));
    float edge=pow(1.-abs(dot(view,n)),2.);
    float warm=exp(-length((point-vec3(.0,6.0,2.0))*vec3(.21,.28,.23)));
    base*=.60+key*.56;
    base+=edge*vec3(.13,.22,.25)*.81;
    base+=vec3(.70,.24,.062)*warm*charge*(.36+.64*key);
    base+=.07*vec3(.9,.86,.49)*pow(.5+.5*sin(u*32.-clock*2.4),4.)*charge;
    gl_FragColor=vec4(base,opacity);
  }
`;

function makeSkin(group,keep,compact,uniforms){
  const rows=compact?174:242,sides=compact?30:42;
  const count=(rows+1)*(sides+1);
  const geo=keep(new T.BufferGeometry());
  const pos=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage);
  const nor=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage);
  const uv=[],idx=[];
  for(let i=0;i<=rows;i++)for(let j=0;j<=sides;j++){
    uv.push(i/rows,j/sides);
    if(i===rows||j===sides)continue;
    const k=i*(sides+1)+j,n=k+sides+1;
    idx.push(k,k+1,n,n,k+1,n+1);
  }
  geo.setAttribute('position',pos);geo.setAttribute('normal',nor);
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(idx);
  const material=keep(new T.ShaderMaterial({uniforms,vertexShader:bodyVertex,fragmentShader:bodyFragment,
    transparent:true,side:T.DoubleSide}));
  const mesh=new T.Mesh(geo,material);mesh.frustumCulled=false;group.add(mesh);

  const point=v(),ahead=v(),behind=v();
  const tangent=v(),belly=v(),side=v(),n=v();
  function frame(u,t){
    spine(u,t,point);spine(Math.min(1,u+.003),t,ahead);spine(Math.max(0,u-.003),t,behind);
    tangent.subVectors(ahead,behind).normalize();
    belly.copy(front).lerp(other,ease(Math.abs(tangent.dot(front)),.85,.998));
    belly.addScaledVector(tangent,-belly.dot(tangent)).normalize();
    side.crossVectors(tangent,belly).normalize();
  }
  const finMat=keep(new T.MeshStandardMaterial({color:0xffffff,roughness:.71,transparent:true}));
  const fin=keep(strand([v(),v(.04,.35,.12),v(.15,.66,.37),v(.12,.96,.89)],[.20,.24,.139,.004],7,10));
  const fins=new T.InstancedMesh(fin,finMat,compact?77:133);fins.frustumCulled=false;group.add(fins);
  fins.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const dummy=new T.Object3D(),dir=v(),rotation=new T.Matrix4(),facing=v(),color=new T.Color();
  const limbMat=keep(new T.MeshStandardMaterial({color:0x408584,roughness:.68,transparent:true}));
  const fingerMat=keep(new T.MeshStandardMaterial({color:0x588779,roughness:.7,transparent:true}));
  const clawMat=keep(new T.MeshStandardMaterial({color:0xd5af71,roughness:.46,transparent:true}));
  const limbs=[];
  for(const [slot,u] of [.237,.308,.552,.604].entries()){
    const s=slot%2?1:-1;
    const limb=new T.Group();group.add(limb);
    function piece(vertices,thickness,material,parent=limb){
      parent.add(new T.Mesh(keep(strand(vertices,thickness,8,17)),material));
    }
    const elbow=v(s*.88,-.47,.51),wrist=v(s*1.18,-1.15,1.15);
    const palm=new T.Group();palm.position.copy(wrist);limb.add(palm);
    piece([v(),v(s*.39,-.24,.22),elbow,v(s*1.03,-.81,.72),wrist,
      wrist.clone().add(v(s*.13,-.15,.08))],[.416,.36,.307,.216,.156,.086],limbMat);
    for(let i=0;i<4;i++){
      const junction=v(s*(.036+i*.072),-.072-i*.036,(-1.5+i)*.074);
      const mid=junction.clone().add(v(s*(.18+i*.056),-.15,.05+i*.053));
      const tip=mid.clone().add(v(s*.17,-.15,.18-i*.023));
      piece([junction,mid,tip],[.091,.065,.044],fingerMat,palm);
      piece([tip,tip.clone().add(v(s*.12,-.039,.10)),tip.clone().add(v(s*.073,-.161,.23))],
        [.064,.048,.002],clawMat,palm);
    }
    limbs.push({limb,palm,u,s});
  }

  return (t,alpha,coarse)=>{
    for(let i=0;i<=rows;i++){
      const u=i/rows,r=profile(u);
      frame(u,t);
      for(let j=0;j<=sides;j++){
        const a=j/sides*TAU,flatten=.91+.09*Math.cos(a);
        n.copy(belly).multiplyScalar(Math.cos(a)).addScaledVector(side,Math.sin(a));
        const index=i*(sides+1)+j;
        pos.setXYZ(index,point.x+n.x*r*flatten,point.y+n.y*r*flatten,point.z+n.z*r*flatten);
        nor.setXYZ(index,...n);
      }
    }
    pos.needsUpdate=nor.needsUpdate=true;
    const cap=fins.instanceMatrix.count;
    fins.count=coarse?Math.floor(cap*.61):cap;
    for(let i=0;i<fins.count;i++){
      const u=.027+i/fins.count*.965,r=profile(u);
      frame(u,t);
      const angle=Math.PI*.60+Math.sin(i*.72)*.16;
      dir.copy(belly).multiplyScalar(Math.cos(angle)).addScaledVector(side,Math.sin(angle));
      facing.crossVectors(dir,tangent).normalize();
      rotation.makeBasis(facing,dir,tangent);
      dummy.position.copy(point).addScaledVector(dir,r*.80);
      dummy.quaternion.setFromRotationMatrix(rotation);
      dummy.scale.setScalar(r*(.58+random(i+20)*.50)*(1-uniforms.vanish.value));
      dummy.updateMatrix();fins.setMatrixAt(i,dummy.matrix);
      color.setHex(i%5===0?0xe1a857:i%3===0?0x7a4b2e:0x925d32);fins.setColorAt(i,color);
    }
    fins.instanceMatrix.needsUpdate=true;fins.instanceColor.needsUpdate=true;
    for(const {limb,palm,u,s} of limbs){
      const calm=discipline(t);
      frame(u,t);
      limb.position.copy(point).addScaledVector(side,s*profile(u)*.48).addScaledVector(belly,.39);
      limb.rotation.set(.22*Math.sin(t*2.6+u*19),.33*Math.sin(t*2.9+u*12)*(1-calm*.7),s*(.26+.29*calm));
      palm.rotation.z=s*(.25*calm+.15*Math.sin(t*3.1+u));
    }
    for(const m of [finMat,limbMat,fingerMat,clawMat])m.opacity=alpha*(1-uniforms.vanish.value);
  };
}

export function makeDragon(parent,keep,compact){
  const group=new T.Group();parent.add(group);
  const uniforms={clock:{value:0},opacity:{value:0},vanish:{value:0},charge:{value:0}};
  const skin=makeSkin(group,keep,compact,uniforms);
  const head=makeDragonHead(group,keep,compact,uniforms);

  return {mouth:head.mouth,update(t,alpha,coarse){
    const reveal=ease(t,9.29,10.65),dissolve=ease(t,20.92,22.42);
    group.visible=alpha*reveal*(1-dissolve)>.003;
    if(!group.visible)return;
    uniforms.opacity.value=alpha*reveal;
    uniforms.vanish.value=dissolve;
    uniforms.charge.value=breath(t)*.62+discipline(t)*.52;
    skin(t,alpha*reveal,coarse);
    spine(0,t,head.root.position);
    const focus=ease(t,15.47,19.85);
    eyeAim.set(4.47,7.63,8.50).lerp(calmAim,focus);
    eyeAim.x+=Math.sin(t*1.6)*(.61-.49*focus);
    lookMatrix.lookAt(eyeAim,head.root.position,up);
    head.root.quaternion.setFromRotationMatrix(lookMatrix);
    head.root.rotateZ(Math.sin(t*1.5)*.09*(1-focus*.81));
    head.update(t,alpha*reveal*(1-dissolve*.68));
  }};
}
