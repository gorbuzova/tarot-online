import * as T from '../vendor/three/three.module.min.js';

export const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
export const ease=T.MathUtils.smoothstep;
export const mix=T.MathUtils.lerp;
export const TAU=Math.PI*2;
export const random=i=>T.MathUtils.euclideanModulo(Math.sin(i*127.1+36.31)*43758.5453,1);

export function oval(x,y,z,a,b,c,tilt=0){
  const co=Math.cos(tilt),si=Math.sin(tilt),radius=Math.min(a,b,c);
  return (px,py,pz)=>{
    const h=py-y,d=pz-z;
    return (Math.hypot((px-x)/a,(co*h+si*d)/b,(co*d-si*h)/c)-1)*radius;
  };
}

export function smooth(a,b,k){
  const bridge=Math.max(k-Math.abs(a-b),0)/k;
  return Math.min(a,b)-bridge*bridge*k*.25;
}

export function union(parts){
  return (x,y,z)=>{
    let d=parts[0][0](x,y,z);
    for(let i=1;i<parts.length;i++){
      const [part,blend]=parts[i];
      d=smooth(d,part(x,y,z),blend);
    }
    return d;
  };
}

const corners=[[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]];
const cells=[[0,1,2,6],[0,2,3,6],[0,3,7,6],[0,7,4,6],[0,4,5,6],[0,5,1,6]];
const edges=[[0,1],[0,2],[0,3],[1,2],[1,3],[2,3]];

// Triangulate a smooth implicit surface. Interpolate the sampled gradient across
// each tetrahedron so shared edges also share a normal at anatomy seams.
export function sculpt(field,min,max,resolution,paint){
  const [nx,ny,nz]=resolution,dy=nx+1,dz=dy*(ny+1);
  const step=min.map((p,i)=>(max[i]-p)/resolution[i]);
  const values=new Float32Array(dz*(nz+1)),grad=new Float32Array(values.length*3);
  const index=(x,y,z)=>x+dy*y+dz*z;
  const point=(x,y,z)=>[min[0]+x*step[0],min[1]+y*step[1],min[2]+z*step[2]];
  for(let z=0;z<=nz;z++)for(let y=0;y<=ny;y++)for(let x=0;x<=nx;x++){
    values[index(x,y,z)]=field(...point(x,y,z));
  }
  for(let z=1;z<nz;z++)for(let y=1;y<ny;y++)for(let x=1;x<nx;x++){
    const i=index(x,y,z);
    grad[i*3]=(values[i+1]-values[i-1])/step[0];
    grad[i*3+1]=(values[i+dy]-values[i-dy])/step[1];
    grad[i*3+2]=(values[i+dz]-values[i-dz])/step[2];
  }
  const pos=[],norm=[],colors=[],color=new T.Color(),ab=v(),ac=v(),normal=v();
  function write(a,b,c){
    ab.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);ac.set(c[0]-a[0],c[1]-a[1],c[2]-a[2]);
    ab.cross(ac);
    if(ab.x*(a[3]+b[3]+c[3])+ab.y*(a[4]+b[4]+c[4])+ab.z*(a[5]+b[5]+c[5])<0)[b,c]=[c,b];
    for(const [x,y,z,gx,gy,gz] of [a,b,c]){
      pos.push(x,y,z);normal.set(gx,gy,gz).normalize();norm.push(...normal);
      if(paint){paint(x,y,z,color);colors.push(color.r,color.g,color.b);}
    }
  }
  for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
    const ids=corners.map(([a,b,c])=>index(x+a,y+b,z+c));
    if(ids.every(i=>values[i]>=0)||ids.every(i=>values[i]<=0))continue;
    const points=corners.map(([a,b,c])=>point(x+a,y+b,z+c));
    for(const cell of cells){
      const cross=[];
      for(const [a,b] of edges){
        const ca=cell[a],cb=cell[b],ia=ids[ca],ib=ids[cb];
        if((values[ia]<0)===(values[ib]<0))continue;
        const t=values[ia]/(values[ia]-values[ib]);
        cross.push({a,b,point:[...points[ca].map((p,i)=>mix(p,points[cb][i],t)),
          ...[0,1,2].map(n=>mix(grad[ia*3+n],grad[ib*3+n],t))]});
      }
      if(cross.length<3)continue;
      if(cross.length===4){
        // The intersected edges give the adjacency of the section polygon.
        const first=cross[0];
        const far=cross.findIndex(e=>e.a!==first.a&&e.a!==first.b&&e.b!==first.a&&e.b!==first.b);
        [cross[2],cross[far]]=[cross[far],cross[2]];
        write(cross[0].point,cross[2].point,cross[3].point);
      }
      write(cross[0].point,cross[1].point,cross[2].point);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geometry.setAttribute('normal',new T.Float32BufferAttribute(norm,3));
  if(paint)geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  return geometry;
}

export function strand(points,radii,sides=8,steps=14){
  const curve=new T.CatmullRomCurve3(points);
  const frames=curve.computeFrenetFrames(steps,false);
  const p=[],uv=[],indices=[];
  const point=v(),tangent=v();
  for(let row=0;row<=steps;row++){
    const u=row/steps,slot=Math.min(radii.length-2,Math.floor(u*(radii.length-1)));
    const radius=mix(radii[slot],radii[slot+1],u*(radii.length-1)-slot);
    curve.getPointAt(u,point);
    for(let col=0;col<=sides;col++){
      const a=col/sides*TAU;
      tangent.copy(point).addScaledVector(frames.normals[row],radius*Math.cos(a))
        .addScaledVector(frames.binormals[row],radius*Math.sin(a)*.64);
      p.push(...tangent);uv.push(col/sides,u);
      if(col<sides&&row<steps){
        const j=row*(sides+1)+col,k=j+sides+1;
        indices.push(j,j+1,k,j+1,k+1,k);
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(indices);g.computeVertexNormals();
  // Weld the duplicated UV seam's normals.
  const n=g.attributes.normal;
  for(let row=0;row<=steps;row++){
    const a=row*(sides+1),b=a+sides;
    point.fromBufferAttribute(n,a);tangent.fromBufferAttribute(n,b).add(point).normalize();
    n.setXYZ(a,...tangent);n.setXYZ(b,...tangent);
  }
  return g;
}
