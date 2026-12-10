import * as T from '../vendor/three/three.module.min.js';
import {rockTop} from './devil-bird.js';

const smooth=T.MathUtils.smoothstep;
export function grain(i){
  const n=Math.sin(i*48.197+1.42)*43758.5453;
  return n-Math.floor(n);
}

export function makeLedge(world,keep,compact){
  const sky=keep(new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,fog:false,
    uniforms:{dawn:{value:0}},
    vertexShader:'varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec3 ray;uniform float dawn;
      void main(){
        vec3 d=normalize(ray);
        float h=clamp(d.y*.86+.38,0.,1.);
        float streak=sin(d.y*40.+sin(d.x*11.)*.79+d.z*2.)*.5+.5;
        float band=pow(streak,6.)*(1.-smoothstep(.22,.63,abs(d.y)));
        float glow=pow(max(0.,dot(d,normalize(vec3(.55,.13,-.91)))),5.);
        vec3 base=mix(vec3(.25,.22,.35),vec3(.039,.037,.099),smoothstep(.0,.84,h));
        base+=vec3(.16,.09,.13)*glow+vec3(.035,.030,.048)*band;
        base+=dawn*(vec3(.55,.30,.15)*glow+vec3(.085,.047,.063)*band);
        gl_FragColor=vec4(base,1.);
      }`
  }));
  const skyMesh=new T.Mesh(keep(new T.SphereGeometry(105,28,20)),sky);
  skyMesh.renderOrder=-100;
  world.add(skyMesh);
  const basalt=keep(new T.MeshStandardMaterial({vertexColors:true,roughness:.87,metalness:.08,
    emissive:0x51465c,emissiveIntensity:.13,side:T.DoubleSide}));
  const floor=keep(new T.MeshStandardMaterial({color:0x40394f,roughness:.94}));
  const ground=new T.Mesh(keep(new T.CircleGeometry(75,50)),floor);
  ground.rotation.x=-Math.PI/2;
  ground.position.y=-.12;
  world.add(ground);

  function rock(x,z,rx,rz,levels,seed,tint=0x64617e){
    const stages=levels.map((layer,j)=>Array.from({length:9},(_,i)=>{
      const a=i/9*Math.PI*2;
      const facet=layer[1]*(.86+grain(seed+i*6)*.25);
      return new T.Vector3(x+Math.cos(a)*rx*facet+(j%2)*.1,
        layer[0]+(grain(seed+81+j*19+i)-.5)*layer[2],z+Math.sin(a)*rz*facet);
    }));
    const vertices=[],colors=[],color=new T.Color(tint);
    function face(a,b,c,i,up){
      const shade=color.clone().multiplyScalar((up?1.21:.86)*(.72+grain(seed+i)*.49));
      for(const v of [a,b,c]){
        vertices.push(...v.toArray()); colors.push(shade.r,shade.g,shade.b);
      }
    }
    for(let j=0;j<stages.length-1;j++){
      for(let i=0;i<9;i++){
        const next=(i+1)%9;
        const a=stages[j][i],b=stages[j][next],c=stages[j+1][i],d=stages[j+1][next];
        face(a,c,b,j*10+i,false);face(b,c,d,j*14+i+61,false);
      }
    }
    const top=stages.at(-1);
    for(let i=0;i<9;i++) face(top[i],new T.Vector3(x,levels.at(-1)[0],z),top[(i+1)%9],140+i,true);
    const geometry=keep(new T.BufferGeometry());
    geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geometry.computeVertexNormals();
    world.add(new T.Mesh(geometry,basalt));
  }

  rock(-.02,-.41,2.24,1.23,[[-.17,1.10,.03],[.70,.91,.25],[1.37,1.06,.24],[1.85,.98,.24],
    [2.13,.99,.15],[rockTop,.86,.045]],82,0x77718b);
  rock(-3.68,-.09,.91,.75,[[-.18,1.09,.03],[.17,1,.10],[.52,.67,.13],[.76,.62,.09]],34,0x726887);
  for(let i=0;i<(compact?19:32);i++){
    const z=-4.3-grain(i*3)*40, x=(grain(i+42)*2-1)*(10-z*.7);
    const height=1+grain(i*7+4)*(4.2-z*.12);
    rock(x,z,1.2+grain(i+19)*4.5,1.3+grain(i+61)*2.8,[[-.1,1.35,.04],[height*.41,1,.51],
      [height*.8,.78,.94],[height,.49,.86]],i*13+3,i%3?0x4c4b6e:0x605273);
  }
  for(const side of [-1,1]){
    rock(side*8.5,3.1,4.65,2.2,[[-.2,1.14,.03],[.94,1,.48],[3.02,.72,.66],[4.05,.43,.36]],side+42);
  }
  const light=new T.DirectionalLight(0xffdea4,2.65);
  const fill=new T.DirectionalLight(0xaab8ff,2.25);
  const rim=new T.DirectionalLight(0xffaa62,2.04);
  const bounce=new T.HemisphereLight(0xc6c6fb,0x977076,2.33);
  light.position.set(4,9,7);
  fill.position.set(-5,3,5);
  rim.position.set(8,6,-9);
  world.add(light,fill,rim,bounce);
  return t=>{
    const dawn=smooth(t,16.36,20.96);
    sky.uniforms.dawn.value=dawn;
    rim.intensity=2.04+dawn*2.86;
  };
}
