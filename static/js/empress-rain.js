import * as T from '../vendor/three/three.module.min.js';
import {ease,seed} from './empress-nest.js';

export function makeRain(world, keep, compact) {
  const count=compact?186:320, rainCount=compact?240:440;
  const rainGeometry=keep(new T.BufferGeometry());
  const streaks=new T.Float32BufferAttribute(new Float32Array(rainCount*9),3).setUsage(T.DynamicDrawUsage);
  rainGeometry.setAttribute('position',streaks);
  const rainMat=keep(new T.MeshBasicMaterial({color:0x9ac4e8,side:T.DoubleSide,transparent:true,opacity:.45,
    depthWrite:false,blending:T.AdditiveBlending}));
  const shower=new T.Mesh(rainGeometry,rainMat);
  shower.frustumCulled=false;
  world.add(shower);

  const geom=keep(new T.BufferGeometry());
  const glints=new T.Float32BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage);
  geom.setAttribute('position',glints);
  const colors=[];
  for(let i=0;i<count;i++){
    const c=new T.Color(0x9adfff).lerp(new T.Color(0xffcb70),seed(i+4));
    colors.push(c.r,c.g,c.b);
  }
  geom.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const dropsMat=keep(new T.PointsMaterial({color:0xffffff,size:.048,transparent:true,
    vertexColors:true,depthWrite:false,blending:T.AdditiveBlending}));
  const drops=new T.Points(geom,dropsMat);
  drops.frustumCulled=false;
  drops.renderOrder=2;
  world.add(drops);
  const temp=new T.Vector3();
  function sample(i,t,out){
    const side=i%2===0?-1:1;
    const phase=T.MathUtils.euclideanModulo(t*(.87+seed(i*9)*.81)+seed(i+1),1);
    const cover=ease(t,12.9,16.0);
    const startX=(seed(i*14+12)-.5)*.81;
    const startZ=.20+(seed(i*3+9)-.5)*.63;
    const trail=ease(phase,.55,1);
    const runoff=ease(phase,.32,.88);
    const release=ease(t,19.65,21.46);
    const x=T.MathUtils.lerp(startX,side*(.29+1.55*runoff),cover);
    const y=T.MathUtils.lerp(
      2.8-2.36*Math.min(1,phase/.57)+Math.sin(trail*Math.PI)*.34,
      2.64-1.10*ease(phase,0,.32)-1.75*runoff,cover);
    return out.set(
      T.MathUtils.lerp(x,side*(.85+1.72*seed(i*3+8)),release),
      T.MathUtils.lerp(y,.29+seed(i*7+1)*1.59,release),
      T.MathUtils.lerp(startZ,startZ-.69*cover+trail*.27,release*(1-.46*seed(i*2)))
    );
  }
  return {
    count,sample,release:i=>21.02+seed(i*15+4)*.60,
    resize(height){dropsMat.size=height<580?.072:.054;},
    update(t){
      const cover=ease(t,12.9,16.05), pause=ease(t,15.95,17.33);
      rainMat.opacity=.53*(1-pause);
      shower.visible=rainMat.opacity>.006;
      if(shower.visible){
        for(let i=0;i<rainCount;i++){
          const baseX=(seed(i*19+3)-.5)*17;
          const z=(seed(i*11+45)-.49)*13;
          const progress=T.MathUtils.euclideanModulo(t*(.62+seed(i*3)*.65)+seed(i*8+9),1);
          const height=5.9-progress*8.6;
          const x=baseX-progress*(2.45-.96*cover);
          const central=Math.abs(x)<1.50&&z> -1.30&&z<.38;
          const canopy=1.53-.71*Math.abs(x);
          const shown=!central||height>canopy||seed(i+71)>cover;
          const span=shown?.23+.31*seed(i+3):0;
          const width=span*.077;
          streaks.setXYZ(i*3,x,height,z);
          streaks.setXYZ(i*3+1,x+span*.31-width,height+span,z-.022);
          streaks.setXYZ(i*3+2,x+span*.31+width,height+span*.96,z-.022);
        }
        streaks.needsUpdate=true;
      }
      dropsMat.opacity=(.71*(1-pause)+.68*ease(t,18.75,20.87))*(1-ease(t,21.16,22.26));
      for(let i=0;i<count;i++){
        sample(i,t,temp);
        glints.setXYZ(i,temp.x,temp.y,temp.z);
      }
      glints.needsUpdate=true;
    },
  };
}
