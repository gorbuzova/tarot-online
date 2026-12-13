import * as T from '../vendor/three/three.module.min.js';

export const ease=T.MathUtils.smoothstep;
export const seed=i=>{
  const x=Math.sin(i*39.719+1.57)*17931.271;
  return x-Math.floor(x);
};
const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);

export function makeOrchard(world,keep,compact){
  const sphere=keep(new T.SphereGeometry(1,compact?13:19,compact?9:13));
  const box=keep(new T.BoxGeometry(1,1,1));
  const stone=keep(new T.DodecahedronGeometry(1,0));
  const material=(color,roughness=.73)=>keep(new T.MeshStandardMaterial({color,roughness}));
  const leafMats=[0x304f29,0x597635,0x819447,0xaba14f].map(color=>material(color,.90));
  const bark=material(0x513725,.9), twig=material(0x9c6e43,.88);
  const gold=material(0xe4b65c), fiber=material(0xaa693b);
  const appleSkin=material(0xbf3035,.39), pearSkin=material(0xc9a83b,.44);
  const figSkin=material(0x77526f,.63), grapeSkin=material(0x654e95,.39);
  const rind=material(0xae4c45,.61), pulp=material(0xffbf9a), aril=material(0xd73745,.36);
  const limestone=material(0xd3a679), trim=material(0xe0bb87), slate=material(0x9d7350);
  const linen=material(0xf0cd91), skin=material(0xc88862,.71);

  function mesh(parent,g,m,x=0,y=0,z=0) {
    const obj=new T.Mesh(g,m);
    obj.position.set(x,y,z);
    parent.add(obj);
    return obj;
  }
  function block(parent,m,x,y,z,width,height,depth){
    const obj=mesh(parent,box,m,x,y,z);
    obj.scale.set(width,height,depth);
    return obj;
  }
  function oval(parent,m,x,y,z,width,height,depth){
    const obj=mesh(parent,sphere,m,x,y,z);
    obj.scale.set(width,height,depth);
    return obj;
  }
  function group(parent,x=0,y=0,z=0){
    const obj=new T.Group();
    obj.position.set(x,y,z);
    parent.add(obj);
    return obj;
  }
  function tube(parent,points,width,m,segments=16){
    return mesh(parent,keep(new T.TubeGeometry(new T.CatmullRomCurve3(points),segments,width,6)),m);
  }
  function turn(profile,segments=22){
    return keep(new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),segments));
  }
  const apple=turn([[0,-.83],[.33,-.91],[.67,-.79],[.91,-.44],[1,.05],[1,.36],
    [.86,.70],[.64,.85],[.39,.86],[.17,.71],[0,.70]]);
  const pear=turn([[0,-.90],[.36,-.9],[.73,-.72],[.94,-.39],[.88,-.03],[.66,.25],
    [.41,.48],[.30,.72],[.22,.93],[0,.99]]);
  const fig=turn([[0,-.88],[.31,-.85],[.70,-.65],[.84,-.31],[.73,.02],[.48,.39],
    [.23,.69],[.09,.92],[0,.92]]);
  const pod=turn([[0,-.93],[.44,-.89],[.81,-.65],[.99,-.20],[.98,.24],[.79,.67],
    [.43,.85],[.24,.80],[.22,1],[.11,1],[.10,.77],[0,.77]]);
  const stem=keep(new T.CylinderGeometry(.026,.036,.34,7));
  const geos=[apple,pear,fig,pod],mats=[appleSkin,pearSkin,figSkin,rind];
  function fruit(parent,type,x,y,z,size,angle){
    const obj=group(parent,x,y,z);
    obj.scale.setScalar(size);
    obj.rotation.y=angle;
    if(type<4){
      mesh(obj,geos[type],mats[type]);
      if(type!==3) mesh(obj,stem,twig,.02,.92,0).rotation.z=.22;
      oval(obj,leafMats[2],.16,.94,0,.24,.046,.09).rotation.z=.29;
    }else if(type===4){
      for(let i=0;i<15;i++){
        const spread=.48+.22*seed(i);
        const ring=i*2.39,y=.50-i*.105;
        const width=spread*(1-i*.047);
        oval(obj,grapeSkin,Math.cos(ring)*width,y,Math.sin(ring)*width,.275,.30,.275);
      }
      mesh(obj,stem,twig,.02,.82,0);
    }else{
      // The cut side faces the camera, with individual seeds sitting in the pale pith.
      oval(obj,rind,0,0,0,.96,.91,.49);
      oval(obj,pulp,0,.014,.39,.84,.80,.19);
      for(let i=0;i<29;i++){
        const a=i*2.39996,r=.72*Math.sqrt((i+.4)/29);
        oval(obj,aril,r*Math.cos(a),r*Math.sin(a),.592-.17*r*r,.082,.094,.069);
      }
    }
    return obj;
  }
  function tree(x,z,kind,index,scale=1){
    const tree=group(world,x,0,z);
    tree.scale.setScalar(scale);
    const lean=-Math.sign(x);
    tube(tree,[v(),v(-.12*lean,1.05,0),v(lean*.24,1.93,.11),v(lean*.60,3.98,.06)],.28,bark,20);
    const tips=[];
    for(let i=0;i<6;i++){
      const a=i*2.22+index*.17;
      const endpoint=v(lean*1.17+Math.cos(a)*1.32,2.38+seed(index*7+i)*1.83,Math.sin(a)*1.72);
      const root=v(lean*.16,1.55+i*.22,0);
      tube(tree,[root,root.clone().lerp(endpoint,.50).add(v(0,.40,0)),endpoint],.089+i*.006,twig);
      tips.push(endpoint);
    }
    for(const [i,p] of tips.entries()){
      oval(tree,leafMats[i%3],p.x,p.y+.32,p.z,.93, .69,.86);
      for(let j=0;j<(compact?7:10);j++){
        const n=index*231+i*57+j,a=seed(n+8)*Math.PI*2;
        const width=.33+seed(n)*.32;
        const blade=oval(tree,leafMats[j%4],p.x+Math.cos(a)*(.38+seed(n+13)*.6),
          p.y+.06+seed(n+1)*.79,p.z+Math.sin(a)*(.38+seed(n+19)*.57),width,.18+seed(n+2)*.24,width*.77);
        blade.rotation.set(.45*Math.sin(a),a,.53*Math.cos(a));
      }
      const crop=fruit(tree,kind,p.x+.22*lean,p.y-.25,p.z+.28,.23+seed(i+4*index)*.13,i*.8);
      crop.rotation.z=(i%2?.16:-.12);
    }
  }
  for(const [i,[x,z,kind,scale]] of [
    [-3.1,7.5,1,1.16],[3.3,6.6,4,1.16],[-3.1,3.7,0,1.13],[3.6,2.8,3,1.12],
    [-4.72,.45,2,1.12],[4.67,-.7,1,1.22],[-7.4,1.62,1,1.35],[7.25,-3.3,2,1.32],
    [-7.2,-7.2,0,1.3],[7.9,-9.6,3,1.26],[-8,-14,2,1.3],[8,-16,1,1.21],
  ].entries()) tree(x,z,kind,i,scale);
  tube(world,[v(-3.01,2.2,3.55),v(-1.73,3.46,2.91),v(-.60,3.70,2.38),v(.06,3.02,2.23)],.12,bark);
  tube(world,[v(-1.12,3.59,2.69),v(-.46,3.94,2.67),v(.82,3.62,2.37)],.085,twig);
  for(let i=0;i<10;i++){
    const x=-1.24+i*.23;
    oval(world,leafMats[i%4],x,3.67+.12*Math.sin(i),2.42+Math.sin(i*2.3)*.35,.27,.12,.19).rotation.y=i;
  }

  const fieldMat=material(0x9b8654,.94);
  const ground=mesh(world,keep(new T.PlaneGeometry(113,105)),fieldMat,0,-.035,-9);
  ground.rotation.x=-Math.PI/2;
  const hills=material(0x9e9c60,.99);
  for(let i=0;i<8;i++){
    oval(world,hills,(i-3.5)*12,-2.61,-26-seed(i+8)*12,8+seed(i)*13,3.5+seed(i+2)*3.1,5+seed(i+9)*9);
  }
  for(let i=0;i<10;i++) block(world,limestone,0,.026,-10.65-i*.75,1.55,.09,.63).rotation.y=(seed(i)-.5)*.24;
  const tiles=new T.InstancedMesh(stone,limestone,compact?145:245);
  const dummy=new T.Object3D(),color=new T.Color();
  for(let i=0;i<tiles.count;i++){
    const row=Math.floor(i/17),col=i%17;
    dummy.position.set((col-8)*.72+(row%2)*.25,.025,-.55-row*.78);
    dummy.rotation.y=seed(i)*6.28;
    dummy.scale.set(.32+seed(i+8)*.14,.047,.36+seed(i+23)*.13);
    dummy.updateMatrix();
    tiles.setMatrixAt(i,dummy.matrix);
    color.setHSL(.073+seed(i+13)*.048,.2,.39+seed(i+4)*.43);
    tiles.setColorAt(i,color);
  }
  world.add(tiles);
  for(const s of [-1,1]){
    for(let i=0;i<11;i++){
      const z=1-i*1.03;
      block(world,i%2?limestone:slate,s*5.61,.43,z,.47,.86,1.01).rotation.y=(seed(i+22)-.5)*.032;
      block(world,trim,s*5.6,.89,z,.67,.15,1.02);
    }
    for(let i=0;i<6;i++){
      const x=s*(2.64+i*.55);
      block(world,limestone,x,1.11,-9.78,.53,2.13,.61);
      block(world,trim,x,2.28,-9.78,.56,.19,.72);
    }
    for(let j=0;j<7;j++){
      block(world,j%2?trim:limestone,s*1.94,.27+j*.40,-9.78,.70,.38,.84);
    }
  }
  for(let i=0;i<=14;i++){
    const a=i/14*Math.PI;
    const voussoir=block(world,i%2?limestone:trim,1.94*Math.cos(a),2.66+1.72*Math.sin(a),-9.78,.72,.49,.83);
    voussoir.rotation.z=a;
  }

  const wicker=turn([[0,.01],[.47,.01],[.55,.09],[.65,.23],[.73,.48],[.76,.66],[.73,.68],[.69,.55],
    [.60,.31],[.48,.13],[0,.10]],32);
  const coil=keep(new T.TorusGeometry(1,.052,6,36));
  const handle=keep(new T.TubeGeometry(new T.CatmullRomCurve3([
    v(-.71,.56,0),v(-.60,.95,0),v(-.34,1.29,0),v(0,1.40,0),v(.34,1.29,0),v(.60,.95,0),v(.71,.56,0),
  ]),23,.057,7));
  function basket(x,y,z,scale,items,index){
    const b=group(world,x,y,z);
    b.scale.setScalar(scale);
    mesh(b,wicker,fiber);
    for(let j=0;j<11;j++){
      const h=j/10;
      const woven=mesh(b,coil,j%2===0?gold:fiber,0,.077+h*.569,0);
      woven.rotation.x=Math.PI/2;
      woven.scale.setScalar(.52+.23*Math.sin(h*1.57));
    }
    mesh(b,handle,gold);
    for(let i=0;i<items.length;i++){
      const theta=i*2.399+index,r=i===0?.12:.42;
      const f=fruit(b,items[i],r*Math.cos(theta),i===0?.77:.60,r*Math.sin(theta),
        i===0?.30:.23+seed(i+index)*.08,i*.33);
      f.rotation.z=(seed(i+index)-.5)*.4;
    }
    return b;
  }
  for(const [i,[x,y,z,scale,items]] of [
    [-2.7,.09,-2.62,1.05,[5,3,2,3,1,3,0]],[2.5,.08,-2.7,1.04,[4,4,1,4,4,0]],
    [-3.7,.05,-4.9,1.27,[1,1,1,3,1,0,4]],[.05,.08,-5.27,1.16,[2,4,2,1,0,2,3]],
    [3.55,.06,-5.66,1.40,[5,3,0,3,3,2,1]],[-2.25,.10,-7.06,1.04,[0,0,2,0,3,0]],
    [1.01,.07,-7.57,.96,[1,3,1,0,2,1]],[3.48,.06,-8.07,.83,[4,2,4,1,0]],
  ].entries()) basket(x,y,z,scale,items,i);
  basket(.10,.034,2.22,1.04,[1,2,3,2,4,0],4);
  const falling=fruit(world,0,.08,2.74,2.22,.34,-.6);
  block(world,slate,-.52,.68,-9.16,2.92,.17,.82);
  for(const x of [-1.57,.49]) block(world,trim,x,.32,-9.16,.28,.66,.63);
  const gift=basket(0,0,0,.85,[5,1,4,3,2,1,0],1);
  gift.rotation.y=.27;

  const arms=group(world);
  const hands=[-1,1].map(side=>{
    const hand=group(arms);
    const sleeve=oval(hand,linen,.30,.18,-.37,.153,.149,.60);
    sleeve.rotation.set(.26,-.67,0);
    oval(hand,slate,-.037,.09,-.145,.132,.093,.106);
    oval(hand,skin,0,.018,.006,.094,.064,.125).rotation.z=side*.16;
    for(let i=0;i<3;i++) oval(hand,skin,(i-1)*.047,-.017,.09,.024,.044,.058);
    return hand;
  });
  const held=v(), helper=v();

  const skyMat=keep(new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    vertexShader:`varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 p;void main(){
      vec3 d=normalize(p);float y=smoothstep(-.19,.67,d.y);
      vec3 c=mix(vec3(.79,.48,.25),vec3(.20,.42,.55),y);
      float sun=max(0.,dot(d,normalize(vec3(-.57,.27,-.78))));
      c+=vec3(.68,.42,.20)*(pow(sun,21.)*.28+smoothstep(.998,.9995,sun)*.55);
      gl_FragColor=vec4(c,1.);
    }`
  }));
  mesh(world,keep(new T.SphereGeometry(93,32,20)),skyMat);
  world.add(new T.HemisphereLight(0xffe6c6,0x697b75,2.12));
  const sun=new T.DirectionalLight(0xffcf84,2.75);
  sun.position.set(-5,9,-3);
  world.add(sun);
  const fill=new T.DirectionalLight(0xd6e8f4,1.58);
  fill.position.set(1,4,6);
  world.add(fill);

  const count=compact?186:318;
  const sparksGeometry=keep(new T.BufferGeometry());
  const sparksPosition=new T.Float32BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage);
  sparksGeometry.setAttribute('position',sparksPosition);
  const sparksMat=keep(new T.PointsMaterial({color:0xffe099,size:.05,transparent:true,opacity:.64,
    depthWrite:false,blending:T.AdditiveBlending}));
  const sparks=new T.Points(sparksGeometry,sparksMat);
  sparks.frustumCulled=false;
  world.add(sparks);
  function sample(i,t,out){
    const phase=i*2.39996, lift=ease(t,19.5,21.64);
    const age=seed(i*13+2), radius=.21+age*.68+1.99*lift;
    return out.set(-.60+Math.cos(phase+t*.46)*radius,1.30+seed(i*5+4)*.31+lift*(.29+seed(i*5)*2.02),
      -9.14+Math.sin(phase+t*.46)*radius*.48+lift*.60);
  }
  return {
    count,sample,release:i=>21.03+seed(i*13+8)*.56,
    resize(height){sparksMat.size=height<580?.083:.064;},
    update(t){
      const step=ease(t,10.96,12.25);
      const age=Math.max(0,t-12.25);
      const bounce=.46*Math.abs(Math.sin(age*12))*Math.exp(-age*5);
      falling.position.set(.079+Math.sin(step*Math.PI)*.17,2.74-1.82*step*step+bounce,2.22+.04*step);
      falling.rotation.z=.12*Math.sin(t*5)*(1-step)+6.65*step+bounce;
      const bring=ease(t,17.4,19.52);
      const returnHands=ease(t,19.57,20.36);
      gift.visible=t>17.15;
      gift.position.set(1.38-1.98*bring,1.51-.745*bring,-10.04+.88*bring);
      gift.rotation.z=-.31*(1-bring);
      gift.updateMatrixWorld(true);
      arms.visible=t>17.15&&t<20.36;
      hands.forEach((hand,i)=>{
        held.set(i===0?-.68:.69,.58,.14);
        gift.localToWorld(held);
        helper.set(.85*returnHands,.13*returnHands,-.42*returnHands);
        hand.position.copy(held.add(helper));
        hand.rotation.y=i===0?-.20:.28;
      });
      sparksMat.opacity=.82*ease(t,18.9,20.8)*(1-ease(t,21.35,22.26));
      for(let i=0;i<count;i++){
        sample(i,t,held);
        sparksPosition.setXYZ(i,held.x,held.y,held.z);
      }
      sparksPosition.needsUpdate=true;
    },
  };
}
