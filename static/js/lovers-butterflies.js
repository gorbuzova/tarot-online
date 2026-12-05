import {meetingHeight} from './lovers-figures.js';
import {moveStream,streamPoint} from './lovers-streams.js';
import * as T from '../vendor/three/three.module.min.js';
import {seed} from './lovers-cosmos.js';

const tau=Math.PI*2;
const ease=(t,a,b)=>T.MathUtils.smoothstep(t,a,b);
export const titleStart=21.78;

function wingGeometry(compact){
  const positions=[],indices=[],uv=[],kind=[];
  const upper=new T.Shape();
  upper.moveTo(0,0);
  upper.bezierCurveTo(.26,.64,.76,1.08,1.31,1.01);
  upper.bezierCurveTo(1.48,.89,1.38,.54,1.18,.40);
  upper.bezierCurveTo(1.09,.24,.93,.12,.66,.024);
  upper.bezierCurveTo(.40,-.12,.19,-.09,0,0);
  const lower=new T.Shape();
  lower.moveTo(.01,-.02);
  lower.bezierCurveTo(.25,.12,.55,.16,.88,.18);
  lower.bezierCurveTo(1.03,.026,1.04,-.16,.90,-.29);
  lower.bezierCurveTo(.87,-.57,.65,-.60,.69,-.87);
  lower.bezierCurveTo(.55,-.84,.49,-.62,.39,-.56);
  lower.bezierCurveTo(.18,-.56,.04,-.33,.01,-.02);
  for(const sign of [-1,1])for(const [part,path] of [upper,lower].entries()){
    const edge=path.getSpacedPoints(compact?36:55).slice(0,-1);
    const center=part===0?new T.Vector2(.61,.35):new T.Vector2(.49,-.24);
    const levels=compact?5:9,len=edge.length,start=positions.length/3;
    for(let row=0;row<=levels;row++){
      const r=row/levels;
      for(let j=0;j<len;j++){
        const x=T.MathUtils.lerp(center.x,edge[j].x,r),y=T.MathUtils.lerp(center.y,edge[j].y,r);
        const relief=.069*(1-r*r)+.034*Math.sin(x*5.2+y*12)*x;
        positions.push(sign*x,y,relief);uv.push(x,y);kind.push(part,r);
        if(row){
          const n=start+row*len+j,k=start+row*len+(j+1)%len;
          indices.push(n-len,n,k-len,n,k,k-len);
        }
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setAttribute('lobe',new T.Float32BufferAttribute(kind,2));
  geometry.setIndex(indices);
  return geometry;
}

export function makeButterflies(scene,keep,compact,figures,space){
  const group=new T.Group();scene.add(group);
  const count=compact?43:91, time={value:0};
  const butterflyGeometry=keep(wingGeometry(compact));
  butterflyGeometry.setAttribute('phase',new T.InstancedBufferAttribute(
    Float32Array.from({length:count},(_,i)=>seed(i+381)),1));
  const wings=new T.InstancedMesh(butterflyGeometry,keep(new T.ShaderMaterial({
    side:T.DoubleSide,uniforms:{time},
    vertexShader:`
      attribute vec2 lobe; attribute float phase; uniform float time;
      varying vec2 uvLocal,wing; varying vec3 color; varying float glint;
      void main(){
        uvLocal=uv;wing=lobe;color=instanceColor;vec3 p=position;
        float flap=sin(time*(14.+phase*7.)+phase*53.);
        float angle=.36+flap*.83;
        float reach=abs(p.x);
        p.z+=reach*sin(angle)*.88+sin(reach*4.3+flap)*reach*.075;
        p.x*=.57+.43*abs(cos(angle));
        glint=.56+.44*cos(angle+uv.y*1.65+phase*7.);
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec2 uvLocal,wing; varying vec3 color; varying float glint;
      uniform float time;
      void main(){
        vec2 st=uvLocal-vec2(.01,-.07);
        float th=atan(st.y,st.x);
        float veins=pow(.5+.5*cos(th*25.+st.x*4.+sin(st.y*13.)),16.)*.48;
        float rim=smoothstep(.86,1.,wing.y);
        vec2 eyes=uvLocal-(wing.x<.5?vec2(1.03,.70):vec2(.76,-.22));
        float dotSize=length(eyes*vec2(1.,1.22));
        float pupil=1.-smoothstep(.059,.095,dotSize);
        float ring=exp(-pow((dotSize-.107)*25.,2.));
        float iridescence=.45+.55*sin(uvLocal.x*6.4+uvLocal.y*7.1+time*3.);
        vec3 hue=mix(color,vec3(.39,.64,1.)*.87,iridescence*.34+wing.x*.14);
        hue*=.65+.78*glint;
        hue*=1.-veins*.64-rim*.47-pupil*.43;
        hue+=rim*.12*vec3(1.,.51,.74)+ring*.58*vec3(1.,.75,.44);
        float freckles=pow(max(0.,sin(uvLocal.x*41.+uvLocal.y*33.)*
          cos(uvLocal.y*42.-uvLocal.x*25.)),12.);
        hue+=vec3(.71,.91,1.)*(freckles*.25+veins*.05);
        gl_FragColor=vec4(hue,1.);
      }`,
  })),count);
  wings.frustumCulled=false;group.add(wings);
  const abdomen=keep(new T.SphereGeometry(1,12,8));abdomen.scale(.080,.45,.071);
  const bodies=new T.InstancedMesh(abdomen,keep(new T.MeshBasicMaterial({color:0xffffff})),count);
  bodies.frustumCulled=false;group.add(bodies);

  const dummy=new T.Object3D(), tint=new T.Color(),origin=new T.Vector3(),delta=new T.Vector3();
  const colors=[0xf28bb8,0xffaf74,0x8968d9,0x6ab8fa,0x68dccc,0xffdf83,0xde84ed];
  const paths=Array.from({length:count},(_,i)=>{
    const point=new T.Vector3();
    if(i%7===0)space.sampleRemnant(i,point);
    else if(i%3===0){
      const side=i%2;
      streamPoint(.25+seed(i+61)*.62,seed(i+73),seed(i+96),i%4===0?2:side,point);
      moveStream(point,19.35,side).applyMatrix4(figures.matrixAt(side,19.35));
    }
    else figures.sampleWorld(i%2,seed(i+85),seed(i+44),seed(i+112),19.35,point);
    const born=18.98+Math.min(1.48,point.distanceTo(origin.set(0,meetingHeight,0))*.25)+seed(i+64)*.29;
    const near=i<13;
    const angle=i*2.399,dist=near?1.00+seed(i+7)*1.95:2.6+seed(i+7)*5.45;
    tint.setHex(colors[i%colors.length]);
    wings.setColorAt(i,tint);
    bodies.setColorAt(i,tint.multiplyScalar(.47));
    return {born,point,angle,dist,release:titleStart+seed(i+372)*1.17,
      phase:seed(i+123)*tau,depth:near?2.70+seed(i+142)*6.51:-2.50+seed(i+142)*10.4,
      size:near?.44+seed(i+34)*.23:.21+seed(i+34)**1.85*.73};
  });
  function sample(i,t,narrow,target){
    const {born,point,angle,dist,phase,depth}=paths[i];
    const a=Math.max(0,t-born), sweep=angle+a*(.52+seed(i+19)*.78);
    const bloom=ease(a,0,1.32);
    origin.set(Math.cos(sweep)*dist,Math.sin(sweep)*dist*.64,
      depth*bloom+Math.sin(phase+a*1.74)*.68*bloom);
    target.copy(point).lerp(origin,bloom);
    target.add(delta.set(Math.sin(a*4.34+phase)*bloom*.41,Math.sin(a*3.86+phase)*bloom*.38,0));
    if(narrow)target.x*=1-.25*ease(a,.25,1.4);
    return target;
  }
  const gleam=keep(new T.BufferGeometry());
  const dustCount=count*5;
  const dust=new T.Float32BufferAttribute(new Float32Array(dustCount*3),3);
  const sizes=new T.Float32BufferAttribute(new Float32Array(dustCount),1);
  const tints=new T.Float32BufferAttribute(new Float32Array(dustCount*3),3);
  gleam.setAttribute('position',dust);gleam.setAttribute('fade',sizes);gleam.setAttribute('tint',tints);
  for(let i=0;i<dustCount;i++){
    tint.setHex(colors[i%colors.length]);tints.setXYZ(i,tint.r,tint.g,tint.b);
  }
  const sparkles=new T.Points(gleam,keep(new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    vertexShader:`
      attribute float fade;attribute vec3 tint;varying float alpha;varying vec3 color;
      void main(){color=tint;alpha=fade;gl_PointSize=3.+4.*fade;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader:`
      varying float alpha;varying vec3 color;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;float r=dot(p,p);float spoke=exp(-abs(p.x*p.y)*23.);
        gl_FragColor=vec4(color*1.63,(1.-smoothstep(.04,1.,r))*spoke*alpha);
      }
    `,
  })));
  sparkles.frustumCulled=false;group.add(sparkles);
  return {count,sample,release(i){return paths[i].release;},update(t,narrow){
    group.visible=t>18.91&&t<24.15;
    if(!group.visible)return;
    time.value=t;
    for(let i=0;i<count;i++){
      const {born,release,phase,size}=paths[i],age=t-born;
      sample(i,t,narrow,dummy.position);
      dummy.rotation.set(Math.sin(age+phase)*.68,Math.cos(age*1.72+phase)*.73,
        Math.sin(age*2.92+phase)*.73+phase*.18);
      const scale=size*ease(age,0,.52)*(1-ease(t,release,release+.47));
      dummy.scale.setScalar(scale);dummy.updateMatrix();
      wings.setMatrixAt(i,dummy.matrix);
      bodies.setMatrixAt(i,dummy.matrix);
    }
    wings.instanceMatrix.needsUpdate=bodies.instanceMatrix.needsUpdate=true;
    for(let i=0;i<dustCount;i++){
      const j=i%count,release=paths[j].release,age=t-release;
      sample(j,Math.min(t,release),narrow,dummy.position);
      const walk=Math.max(0,age);
      dummy.position.add(delta.set(Math.sin(i*1.69)*walk*2.78,Math.cos(i*2.57)*walk*1.52,walk*(seed(i)*3-1.6)));
      dust.setXYZ(i,dummy.position.x,dummy.position.y,dummy.position.z);
      sizes.setX(i,ease(age,0,.26)*(1-ease(age,.48,1.29)));
    }
    dust.needsUpdate=sizes.needsUpdate=true;
  }};
}
