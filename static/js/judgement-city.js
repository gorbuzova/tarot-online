import * as T from '../vendor/three/three.module.min.js';

export const FIRST_PEAL=12.46, SECOND_PEAL=16.40, WAVE_SPEED=9.4;
export const ease=T.MathUtils.smoothstep;
export function seed(i){
  const n=Math.sin(i*53.176+6.283)*21731.476;
  return n-Math.floor(n);
}

export function makeCity(world,keep,compact){
  const skyMat=keep(new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms:{dawn:{value:0}},
    vertexShader:`varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 ray;uniform float dawn;
      void main(){
        vec3 d=normalize(ray);float h=abs(d.y);
        vec3 east=normalize(vec3(-.57,.14,-.94));
        float glow=pow(max(0.,dot(d,east)),5.);
        float cloud=pow(.5+.5*sin(d.y*39.+sin(d.x*7.)*1.22+d.z),7.)*exp(-h*4.);
        vec3 base=mix(vec3(.21,.22,.38),vec3(.039,.075,.16),smoothstep(.0,.54,h));
        base+=glow*(vec3(.21,.10,.08)+dawn*vec3(.27,.16,.069));
        base+=cloud*(vec3(.07,.058,.094)+dawn*vec3(.12,.066,.048));
        gl_FragColor=vec4(base,1.);}`
  }));
  function add(geo,mat,x=0,y=0,z=0){
    const object=new T.Mesh(keep(geo),mat);
    object.position.set(x,y,z);
    world.add(object);
    return object;
  }
  const sky=add(new T.SphereGeometry(148,40,28),skyMat);
  sky.renderOrder=-100;
  const stone=keep(new T.MeshStandardMaterial({color:0xffffff,roughness:.80,
    emissive:0x263957,emissiveIntensity:.39}));
  const roofMat=keep(new T.MeshStandardMaterial({color:0xffffff,roughness:.69,
    emissive:0x203749,emissiveIntensity:.42,side:T.DoubleSide}));
  const streetMat=keep(new T.ShaderMaterial({
    uniforms:{time:{value:0}},
    vertexShader:`varying vec3 wp;void main(){wp=(modelMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`,
    fragmentShader:`varying vec3 wp;uniform float time;
      void main(){
        vec2 q=wp.xz*1.7;q.x+=mod(floor(q.y),2.)*.5;
        vec2 edge=abs(fract(q)-.5);
        float seam=smoothstep(.42,.50,max(edge.x,edge.y));
        float distanceFromTower=length(wp.xz);
        float r1=abs(distanceFromTower-(time-${FIRST_PEAL.toFixed(2)})*${WAVE_SPEED.toFixed(1)});
        float r2=abs(distanceFromTower-(time-${SECOND_PEAL.toFixed(2)})*${WAVE_SPEED.toFixed(1)});
        float glow=exp(-r1*r1*.62)*step(${FIRST_PEAL.toFixed(2)},time)+exp(-r2*r2*.28)*step(${SECOND_PEAL.toFixed(2)},time);
        float grey=.012*sin(wp.x*23.+wp.z*9.);
        vec3 floor=vec3(.16,.18,.29)+grey-vec3(.06)*seam;
        gl_FragColor=vec4(floor+vec3(.15,.43,.65)*glow,1.);}`
  }));
  add(new T.PlaneGeometry(205,205),streetMat,0,-.045,0).rotation.x=-Math.PI*.5;
  const sun=new T.DirectionalLight(0xffcc9a,2.34);
  sun.position.set(-12,10,-16);
  const fill=new T.DirectionalLight(0xa6c7ec,1.81);
  fill.position.set(6,12,16);
  world.add(sun,fill,new T.HemisphereLight(0xaec4ff,0x76575d,1.88));

  const buildings=[],windows=[];
  const towns=[0x5c6385,0x90808a,0x6d778c,0x827589,0x52667d].map(p=>new T.Color(p));
  const rooftops=[0x465575,0x8d6364,0x494e6e,0x626882,0x52536e].map(p=>new T.Color(p));
  const accents=[0xc0ad9d,0xaa9b9b,0x9b9eae].map(p=>new T.Color(p));
  const cols=[-23.4,-17.4,-11.55,-5.27,5.27,11.55,17.4,23.4];
  for(let row=0; row<10; row++){
    for(let col=0; col<cols.length; col++){
      const n=row*cols.length+col;
      const x=cols[col]+(seed(n*15)-.5)*.81,z=28-row*6.35+(seed(n*18)-.5)*1.1;
      const w=3.63+seed(n*7)*1.16,d=3.35+seed(n*3)*1.30,h=3.18+seed(n*17)**1.37*3.1;
      const reach=Math.hypot(x,z);
      const late=n!==20&&n!==28&&seed(n+19)<.34;
      const received=(late?SECOND_PEAL:FIRST_PEAL)+Math.max(0,reach-1.6)/WAVE_SPEED;
      const tone=Math.floor(seed(n+62)*towns.length);
      const yaw=col%3===0?Math.PI/2:0;
      buildings.push({x,z,w,d,h,n,reach,tone,yaw,received});
      const floors=h>4.7?3:2;
      for(let floor=0;floor<floors;floor++){
        const y=.86+floor*(h-1.32)/floors;
        for(const f of [-1,1]){
          for(const j of [-1,1]){
            const fade=received+seed(n*21+j*53+floor*7+f*.23)*.38+.10*floor;
            windows.push({n,x:x+j*w*.235,y,z:z+f*(d*.5+.013),yaw:f===1?0:Math.PI,born:fade});
          }
        }
        if(!compact||row<6){
          for(const f of [-1,1]){
            windows.push({n,x:x+f*(w*.5+.015),y,z:z-.02,yaw:f*Math.PI/2,
              born:received+.055+floor*.074+seed(n*9+f)*.24});
          }
        }
      }
    }
  }

  function instances(geo,mat,count,animated=false){
    const result=new T.InstancedMesh(keep(geo),mat,count);
    if(animated) result.instanceMatrix.setUsage(T.DynamicDrawUsage);
    world.add(result);
    return result;
  }
  const dummy=new T.Object3D();
  const tint=new T.Color(),smallGlow=new T.Color();
  function place(mesh,i,x,y,z,w,h,d,yaw=0){
    dummy.position.set(x,y,z);
    dummy.rotation.set(0,yaw,0);
    dummy.scale.set(w,h,d);
    dummy.updateMatrix();
    mesh.setMatrixAt(i,dummy.matrix);
  }
  function hip(){
    const a=[-.57,0,-.57],b=[.57,0,-.57],c=[.57,0,.57],d=[-.57,0,.57];
    const e=[0,.90,-.36],f=[0,.90,.36];
    const positions=[a,e,b,b,e,f,b,f,c,c,f,d,d,f,e,d,e,a].flat();
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.computeVertexNormals();
    return g;
  }
  const walls=instances(new T.BoxGeometry(1,1,1),stone,buildings.length);
  const roofs=instances(hip(),roofMat,buildings.length);
  const moldings=instances(new T.BoxGeometry(1,1,1),stone,buildings.length*3);
  const chimneys=instances(new T.BoxGeometry(1,1,1),stone,buildings.length);
  const ridge=instances(new T.CylinderGeometry(.11,.11,1,5),roofMat,buildings.length);
  const doors=instances(new T.BoxGeometry(1,1,1),stone,buildings.length);
  for(const [i,{x,z,w,d,h,n,tone,yaw}] of buildings.entries()){
    place(walls,i,x,h/2,z,w,h,d);
    walls.setColorAt(i,towns[tone]);
    const hipHeight=1.13+seed(n*4)*1.18;
    place(roofs,i,x,h+.15,z,yaw===0?w:d,hipHeight,yaw===0?d:w,yaw);
    roofs.setColorAt(i,rooftops[tone]);
    place(chimneys,i,x+w*.24,h+hipHeight*.60,z-d*.28,.39,.94,.46);
    chimneys.setColorAt(i,accents[tone%3]);
    dummy.position.set(x,h+.16+hipHeight*.91,z);
    dummy.rotation.set(Math.PI/2,0,yaw);
    dummy.scale.set(1,(yaw===0?d:w)*.77,1);
    dummy.updateMatrix();
    ridge.setMatrixAt(i,dummy.matrix);
    ridge.setColorAt(i,rooftops[tone]);
    for(let j=0;j<3;j++){
      place(moldings,i*3+j,x,[.13,h*.55,h+.024][j],z,w+[.19,.13,.33][j],[.26,.105,.23][j],d+[.19,.13,.33][j]);
      moldings.setColorAt(i,accents[tone%3]);
    }
    place(doors,i,x,.46,z+d/2+.033,.54,.91,.08);
    doors.setColorAt(i,tint.copy(towns[tone]).multiplyScalar(.39));
  }

  function arch(w,h){
    const s=new T.Shape();
    s.moveTo(-w,-h);s.lineTo(w,-h);s.lineTo(w,h*.27);
    s.quadraticCurveTo(w,h,0,h);s.quadraticCurveTo(-w,h,-w,h*.27);
    s.closePath();
    return new T.ShapeGeometry(s,8);
  }
  const glassMat=keep(new T.MeshBasicMaterial({color:0xffffff}));
  const shutterMat=keep(new T.MeshStandardMaterial({color:0xffffff,roughness:.66,
    emissive:0x141f3d,emissiveIntensity:.44}));
  const frames=instances(arch(.385,.52),roofMat,windows.length);
  const glass=instances(arch(.27,.39),glassMat,windows.length,true);
  const corona=instances(new T.PlaneGeometry(1.70,2.12),keep(new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`varying vec2 p;void main(){p=uv*2.-1.;
      gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;void main(){
      float r=dot(p,p);float glow=exp(-r*3.1)*(1.-smoothstep(.62,1.,r));
      gl_FragColor=vec4(1.,.51,.16,glow*.39);
    }`
  })),windows.length,true);
  corona.renderOrder=2;
  const sill=instances(new T.BoxGeometry(.83,.095,.15),stone,windows.length);
  const bars=instances(new T.BoxGeometry(.045,.67,.045),roofMat,windows.length);
  const panel=new T.BoxGeometry(.275,.736,.064);
  const left=instances(panel,shutterMat,windows.length,true),right=instances(panel.clone(),shutterMat,windows.length,true);
  left.instanceMatrix.setUsage(T.DynamicDrawUsage);
  right.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const night=new T.Color(0x161b35),warm=new T.Color(0xffc270),yellow=new T.Color(0xffda96);
  for(const [i,{n,x,y,z,yaw}] of windows.entries()){
    const s=Math.sin(yaw),c=Math.cos(yaw);
    place(frames,i,x,y,z,1,1,1,yaw);
    frames.setColorAt(i,accents[n%3]);
    place(sill,i,x+s*.085,y-.46,z+c*.085,1,1,1,yaw);
    sill.setColorAt(i,accents[n%3]);
    place(bars,i,x+s*.046,y-.032,z+c*.046,1,1,1,yaw);
    bars.setColorAt(i,tint.copy(towns[n%5]).multiplyScalar(.63));
    for(const shutter of [left,right]) shutter.setColorAt(i,tint.copy(rooftops[n%5]).multiplyScalar(.67));
  }
  const responseNight=new T.Color(0x26395d),responseWave=new T.Color(0x69c8ed),awake=new T.Color(0xc28b6e);
  return {
    windows,
    update(t){
      const dawn=ease(t,FIRST_PEAL,20.72);
      skyMat.uniforms.dawn.value=dawn;
      streetMat.uniforms.time.value=t;
      sun.intensity=2.34+1.33*dawn;
      for(const [i,{reach,tone,received}] of buildings.entries()){
        const a=reach-(t-FIRST_PEAL)*WAVE_SPEED,b=reach-(t-SECOND_PEAL)*WAVE_SPEED;
        const pass=(t>=FIRST_PEAL?Math.exp(-a*a*.18)*.62:0)+(t>=SECOND_PEAL?Math.exp(-b*b*.11)*.72:0);
        roofs.setColorAt(i,tint.copy(rooftops[tone]).lerp(responseWave,pass));
        walls.setColorAt(i,tint.copy(towns[tone]).lerp(responseNight,.17*(1-dawn)).lerp(awake,ease(t,received+.26,received+.67)*.17).lerp(responseWave,pass*.28));
      }
      walls.instanceColor.needsUpdate=roofs.instanceColor.needsUpdate=true;
      for(const [i,{n,x,y,z,yaw,born}] of windows.entries()){
        const open=ease(t,born+.095,born+.55);
        const light=ease(t,born+.22,born+.56);
        const since=Math.max(0,t-born);
        const vibration=Math.sin(since*53)*Math.exp(-since*12)*.038;
        const nx=Math.sin(yaw),nz=Math.cos(yaw);
        place(glass,i,x+nx*.036+nz*vibration,y,z+nz*.036-nx*vibration,1,1,1,yaw);
        tint.copy(warm).lerp(yellow,seed(i*13+n)*.85);
        smallGlow.copy(night).lerp(tint,light*(.74+seed(i*11+n)*.25));
        glass.setColorAt(i,smallGlow);
        place(corona,i,x+nx*.107,y,z+nz*.107,light,light,light,yaw);
        const angle=open*(2.76+seed(n+i*5)*.24);
        for(const sign of [-1,1]){
          const hinge=yaw+sign*angle;
          place(sign===-1?left:right,i,
            x+nz*sign*.284+nx*.096-Math.cos(hinge)*sign*.134,y-.031,
            z-nx*sign*.284+nz*.096+Math.sin(hinge)*sign*.134,
            1,1,1,hinge);
        }
      }
      for(const item of [glass,left,right,corona]) item.instanceMatrix.needsUpdate=true;
      glass.instanceColor.needsUpdate=true;
    }
  };
}
