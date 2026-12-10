import * as T from '../vendor/three/three.module.min.js';

const ease=T.MathUtils.smoothstep;
const tau=Math.PI*2;
const startAt=10.63,settleAt=15.23,restAt=16.48,leaveAt=17.93;
export const falseMoon=new T.Vector3(-.72,6.26,-1.34);
export const perch=new T.Vector3(7.78,3.54,.56);

function loop(t,out){
  const q=(t-startAt)*tau/2.29;
  return out.set(5.5*Math.sin(q),4.32+.34*Math.sin(q*2+.37),3.49*Math.cos(q)-.48);
}
const first=loop(startAt,new T.Vector3()), last=loop(settleAt,new T.Vector3());
function curve(points){
  return new T.CatmullRomCurve3(points.map(p=>p.isVector3?p:new T.Vector3(...p)));
}
const entry=curve([[-2.27,3.57,6.62],[-1.95,4.32,5.64],[-.91,4.66,4.22],first]);
const landing=curve([last,[3.55,4.14,3.02],[6.58,3.77,1.58],perch]);
const flight=curve([perch,[8.57,3.63,-.07],[10.23,3.92,.025],[13.93,5.29,-.21],[22.87,8.35,-1.44],[34,13,-3.3]]);
function unit(t,a,b){return T.MathUtils.clamp((t-a)/(b-a),0,1);}

export function pathAt(t,out){
  if(t<startAt) return entry.getPoint(unit(t,8.42,startAt),out);
  if(t<settleAt) return loop(t,out);
  if(t<restAt) return landing.getPoint(unit(t,settleAt,restAt),out);
  if(t<leaveAt) return out.copy(perch);
  return flight.getPoint(unit(t,leaveAt,21.65),out);
}

export function makeMoth(world,keep,compact){
  const bodyMat=keep(new T.MeshStandardMaterial({color:0x5e5e85,roughness:.36,metalness:.34,
    emissive:0x574067,emissiveIntensity:.31}));
  const rim=keep(new T.MeshStandardMaterial({color:0xe6d6ad,roughness:.35,metalness:.28,
    emissive:0xf0b564,emissiveIntensity:.64}));
  const vein=keep(new T.MeshStandardMaterial({color:0xcccba7,roughness:.36,metalness:.27,
    emissive:0x94684c,emissiveIntensity:.58}));
  const glass=keep(new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,
    uniforms:{cold:{value:0}},
    vertexShader:`varying vec3 n,eye; varying vec2 uv0;
      void main(){uv0=uv;vec4 p=modelViewMatrix*vec4(position,1.);eye=-p.xyz;n=normalMatrix*normal;
      gl_Position=projectionMatrix*p;}`,
    fragmentShader:`varying vec3 n,eye; varying vec2 uv0; uniform float cold;
      void main(){
        float fresnel=pow(1.-abs(dot(normalize(n),normalize(eye))),2.1);
        vec3 hue=mix(vec3(.74,.37,.31),vec3(.29,.55,.72),smoothstep(.0,.90,uv0.y));
        hue=mix(hue,vec3(.29,.62,.91),cold*.70);
        float ripple=sin(uv0.y*19.+uv0.x*13.)*.5+.5;
        float bands=pow(ripple,7.)*.14;
        gl_FragColor=vec4(hue+fresnel*vec3(.32,.33,.32)+bands,.29+.35*fresnel+bands);
      }`
  }));
  const root=new T.Group();
  world.add(root);
  function add(parent,geo,mat,x=0,y=0,z=0){
    const object=new T.Mesh(keep(geo),mat);
    object.position.set(x,y,z);
    parent.add(object);
    return object;
  }
  function line(parent,nodes,r,mat){
    const path=new T.CatmullRomCurve3(nodes.map(v=>v.isVector3?v:new T.Vector3(...v)));
    return add(parent,new T.TubeGeometry(path,compact?9:15,r,5,false),mat);
  }
  for(let i=0;i<8;i++){
    const thickness=.105-.068*Math.max(0,i-2)/6;
    const ring=add(root,new T.SphereGeometry(thickness,11,8),i%3===0?vein:bodyMat,.26-i*.077);
    ring.scale.set(.84,1,1.10);
  }
  add(root,new T.SphereGeometry(.094,13,9),bodyMat,.366,.022);
  for(const side of [-1,1]){
    add(root,new T.SphereGeometry(.045,9,7),rim,.405,.036,.064*side);
    line(root,[[.40,.07,0],[.55,.14,side*.12],[.72,.24,side*.22],[.84,.22,side*.25]],.011,rim);
    line(root,[[.10,-.04,side*.08],[.14,-.17,side*.16],[.27,-.23,side*.22]],.014,vein);
    line(root,[[-.12,-.04,side*.07],[-.21,-.16,side*.16],[-.17,-.23,side*.22]],.014,vein);
  }

  const outlines=[
    [[.11,.00,.04],[.52,.017,.66],[.67,.08,1.37],[.40,.16,1.68],
      [.16,.10,1.61],[-.00,.063,1.44],[-.36,.018,1.26],[-.52,-.04,.83],[-.49,-.02,.41]],
    [[-.11,-.04,.04],[-.38,-.045,.53],[-.49,-.04,1.13],[-.76,-.065,1.20],
      [-1.04,-.09,1.0],[-1.17,-.10,.66],[-.94,-.07,.31],[-.51,-.04,.17]],
  ];
  const tips=[];
  const joints=[-1,1].map(side=>{
    const wing=new T.Group();
    wing.position.set(.03,.028,side*.08);
    root.add(wing);
    outlines.forEach((shape,i)=>{
      const points=shape.map(([x,y,z])=>new T.Vector3(x,y,side*z));
      const hub=new T.Vector3(i===0?-.04:-.53,.125,side*(i===0?.73:.51));
      const pos=[],uv=[];
      function push(v){
        pos.push(...v.toArray());
        uv.push((v.x+1.20)/1.90,Math.abs(v.z)/1.70);
      }
      points.forEach((a,j)=>{
        const b=points[(j+1)%points.length];
        push(hub);push(a);push(b);
      });
      const geometry=new T.BufferGeometry();
      geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      geometry.computeVertexNormals();
      add(wing,geometry,glass);
      // The leading edge is thicker, with thin branches inside the transparent wing.
      line(wing,[...points,points[0]],i===0?.023:.018,rim);
      points.slice(1,-1).forEach((point,j)=>{
        if(j%2!==i) return;
        const bend=hub.clone().lerp(point,.61).add(new T.Vector3(-.05,.027,side*.033));
        line(wing,[points[0],hub,bend,point],.011,vein);
      });
      if(i===0){
        const marker=new T.Object3D();
        marker.position.copy(points[3]);
        wing.add(marker);
        tips.push(marker);
      }
    });
    return {wing,side};
  });
  const a=new T.Vector3(),b=new T.Vector3();
  const warm=new T.Color(0xe9a957),cold=new T.Color(0x9be8ff);
  function pose(t){
    pathAt(t,root.position);
    pathAt(t-.027,a);pathAt(t+.027,b);
    b.sub(a);
    const rest=ease(t,16.0,restAt)*(1-ease(t,leaveAt,18.19));
    const direction=b.lengthSq()>.00001?-Math.atan2(b.z,b.x):.16;
    const tuck=ease(t,17.96,18.21)*(1-ease(t,18.74,19.06));
    const departure=ease(t,18.04,18.62),cool=ease(t,17.05,19.1);
    root.rotation.set(.16*Math.sin(t*5.2)*(1-rest),direction,.13*Math.sin(t*7.7)*(1-rest)+departure*.06);
    root.position.y+=.05*Math.sin(t*13)*(1-rest);
    joints.forEach(({wing,side})=>{
      const beat=Math.sin(t*23+side*.11);
      wing.rotation.x=side*(-.15+beat*.93*(1-rest)*(1-tuck)-rest*.76-tuck*1.30);
      wing.rotation.y=side*(.06*Math.sin(t*10)-rest*.49-tuck*.11);
    });
    glass.uniforms.cold.value=cool;
    rim.emissive.copy(warm).lerp(cold,cool);
    vein.emissive.copy(warm).lerp(cold,cool).multiplyScalar(.64);
    root.updateMatrixWorld(true);
  }
  return {pose,tip:(i,out)=>tips[i%2].getWorldPosition(out)};
}
