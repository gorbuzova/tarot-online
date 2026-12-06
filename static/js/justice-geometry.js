import * as T from '../vendor/three/three.module.min.js';

export const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
export const ease=T.MathUtils.smoothstep;
export const TAU=Math.PI*2;
export const hash=i=>T.MathUtils.euclideanModulo(Math.sin(i*12.9898+78.233)*43758.5453,1);

export const scaleZ=-6.1,pivotY=12.8,armLength=10;
export const firstImpact=12.68,secondImpact=17.22,bridgeLock=19.32;

export function loadBalance(t){
  if(t<=firstImpact||t>=bridgeLock)return 0;
  // A damped step in the applied torque, followed by its equal opposite.
  function response(time){
    if(time<0)return 0;
    const omega=5.1,damping=2.1;
    return 1-Math.exp(-time*damping)*(Math.cos(time*omega)+damping/omega*Math.sin(time*omega));
  }
  return (response(t-firstImpact)-response(t-secondImpact))*(1-ease(t,18.79,bridgeLock));
}

export function lathe(profile,sides=48){
  return new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),sides);
}

export function extrude(points,thickness,bevel=.075){
  const shape=new T.Shape(points.map(p=>new T.Vector2(...p)));
  const g=new T.ExtrudeGeometry(shape,{depth:thickness,bevelEnabled:bevel>0,bevelThickness:bevel,bevelSize:bevel,bevelSegments:2});
  g.translate(0,0,-thickness*.5);return g;
}

export function tube(points,radius,steps=28,sides=8){
  return new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>v(...p))),steps,radius,sides,false);
}

export function object(group,geo,mat,x=0,y=0,z=0){
  const mesh=new T.Mesh(geo,mat);mesh.position.set(x,y,z);group.add(mesh);return mesh;
}

export function makeMaterials(scene,keep){
  // A small, generated lighting map gives polished metals broad reflections and
  // window-shaped highlights without a live cubemap capture.
  const width=192,height=96,data=new Uint8Array(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const u=x/width,w=y/height;
    const sky=Math.sin(Math.PI*w)**1.4;
    const columns=Math.max(0,Math.cos(u*TAU*5+.42))**36*sky;
    const rose=Math.max(0,Math.cos((u-.59)*TAU))**33*Math.exp(-((w-.35)**2)*37);
    const k=(y*width+x)*4;
    data[k]=Math.min(255,32+92*sky+73*columns+84*rose);
    data[k+1]=Math.min(255,44+92*sky+72*columns+58*rose);
    data[k+2]=Math.min(255,68+110*sky+69*columns+36*rose);
    data[k+3]=255;
  }
  const map=keep(new T.DataTexture(data,width,height,T.RGBAFormat));
  map.mapping=T.EquirectangularReflectionMapping;
  map.colorSpace=T.SRGBColorSpace;map.needsUpdate=true;
  scene.environment=map;

  const materials=[];
  const fronts={value:-20};
  function carve(material,stone){
    material.onBeforeCompile=shader=>{
      shader.uniforms.fronts=fronts;
      shader.vertexShader='varying vec3 carved,site;\n'+shader.vertexShader.replace(
        '#include <worldpos_vertex>',`
        #include <worldpos_vertex>
        carved=position;
        vec4 sitePoint=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          sitePoint=instanceMatrix*sitePoint;
        #endif
        site=(modelMatrix*sitePoint).xyz;
      `);
      shader.fragmentShader='varying vec3 carved,site; uniform float fronts;\n'+shader.fragmentShader
        .replace('#include <color_fragment>',`
          #include <color_fragment>
          ${stone?`
            float marbling=sin(carved.x*6.7+carved.y*2.7+carved.z*4.8+1.35*sin(carved.z*2.4+carved.y*.9));
            float vein=pow(.5+.5*marbling,14.);
            float seams=pow(.5+.5*cos(carved.y*7.1+.08*sin(carved.x*9.)),25.);
            diffuseColor.rgb*=.91+.14*marbling-.15*vein-.08*seams;
          `:`
            float polish=.5+.5*sin(carved.x*25.+carved.y*133.+carved.z*19.);
            diffuseColor.rgb*=.91+polish*.13;
          `}
        `)
        .replace('#include <emissivemap_fragment>',`
          #include <emissivemap_fragment>
          float distanceOnSite=abs(site.x)+.31*abs(site.z-3.)+.35*max(0.,site.y-1.);
          float ray=exp(-abs(distanceOnSite-fronts)*.97);
          totalEmissiveRadiance+=vec3(.18,.47,.65)*ray;
        `);
    };
    material.customProgramCacheKey=()=>stone?'justice-marble':'justice-metal';
  }
  function make(color,roughness,metalness,extra={}){
    const material=keep(new T.MeshStandardMaterial({color,roughness,metalness,transparent:true,...extra}));
    materials.push(material);return material;
  }
  const brass=make(0xc89551,.31,.76,{emissive:0x5e371f,emissiveIntensity:.23});
  const dark=make(0x3e354f,.41,.61,{emissive:0x211c31,emissiveIntensity:.33});
  const gold=make(0xefc779,.29,.69,{emissive:0x5a3218,emissiveIntensity:.35});
  const silver=make(0xa7c2d5,.33,.79,{emissive:0x4f6689,emissiveIntensity:.43});
  const blue=make(0x235c77,.44,.55,{emissive:0x244061,emissiveIntensity:.46});
  const ivory=make(0xaeb6cc,.80,.06,{emissive:0x393e60,emissiveIntensity:.45});
  const slate=make(0x526286,.76,.19,{emissive:0x25375b,emissiveIntensity:.36});
  const light=make(0x9fe5ef,.40,.39,{emissive:0x55dfef,emissiveIntensity:.85});
  for(const material of [ivory,slate])carve(material,true);
  for(const material of [brass,dark,gold,silver,blue,light])carve(material,false);
  return {brass,dark,gold,silver,blue,ivory,slate,light,
    illumination(time){fronts.value=time>=bridgeLock?(time-bridgeLock)*16:-20;},
    alpha(value){
    for(const material of materials){
      material.opacity=value;
      // Preserve the usual opaque depth ordering during the main scene.
      material.transparent=value<.999;
      material.depthWrite=value>.42;
    }
  }};
}
