import * as T from '../vendor/three/three.module.min.js';

// Each screen fragment refracts the live ASCII image beneath it.
export function makeGlass(renderer, keep, noise) {
  const target = keep(new T.WebGLRenderTarget(1,1));
  const scene = new T.Scene();
  const camera = new T.Camera();
  const screen = new T.Mesh(keep(new T.PlaneGeometry(2,2)),keep(new T.ShaderMaterial({
    uniforms:{frame:{value:target.texture}},depthTest:false,depthWrite:false,
    vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:'varying vec2 vUv;uniform sampler2D frame;void main(){gl_FragColor=texture2D(frame,vUv);}',
  })));
  scene.add(screen);
  const shards=[];
  const origin=new T.Vector2(.09,.06);
  const rays=Array.from({length:14},(_,i)=>{
    const angle=(i+noise(i+31)*.52)*Math.PI*2/14;
    return [.12,.34,.68,1.42,3.3].map((r,j)=>{
      const direction=angle+(noise(i*8+j)-.5)*.16;
      const distance=r*(.78+noise(i*5+j+40)*.43);
      return origin.clone().add(new T.Vector2(Math.cos(direction)*distance,Math.sin(direction)*distance));
    });
  });
  function shard(a,b,c,ring) {
    const index=shards.length;
    const center=a.clone().add(b).add(c).multiplyScalar(1/3);
    const geometry=keep(new T.BufferGeometry());
    geometry.setAttribute('position',new T.Float32BufferAttribute([a,b,c].flatMap(p=>[p.x-center.x,p.y-center.y,0]),3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute([a,b,c].flatMap(p=>[p.x*.5+.5,p.y*.5+.5]),2));
    geometry.setAttribute('corner',new T.Float32BufferAttribute([1,0,0,0,1,0,0,0,1],3));
    const material=keep(new T.ShaderMaterial({
      uniforms:{frame:{value:target.texture},activity:{value:0},edgeLight:{value:0},shift:{value:new T.Vector2()}},
      transparent:true,depthTest:false,depthWrite:false,side:T.DoubleSide,
      vertexShader:`attribute vec3 corner;varying vec3 bary;varying vec2 vUv;
        void main(){bary=corner;vUv=uv;gl_Position=modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec3 bary;varying vec2 vUv;uniform sampler2D frame;uniform float activity,edgeLight;uniform vec2 shift;
        void main(){
          float border=min(bary.x,min(bary.y,bary.z));
          float edge=1.-smoothstep(0.,max(fwidth(border)*1.45,.002),border);
          vec2 uv=clamp(vUv+shift,0.,1.);
          vec3 color=texture2D(frame,uv).rgb;
          color=color*.89+vec3(.11,.24,.34)*(.11+abs(shift.x));
          gl_FragColor=vec4(color+edge*vec3(.45,.78,1.)*edgeLight,activity);
        }`,
    }));
    const mesh=new T.Mesh(geometry,material);
    mesh.renderOrder=index+1;
    mesh.frustumCulled=false;
    scene.add(mesh);
    shards.push({mesh,center,ring,seed:noise(index+74)});
  }
  for(let i=0;i<rays.length;i++){
    const a=rays[i],b=rays[(i+1)%rays.length];
    shard(origin,a[0],b[0],0);
    for(let j=1;j<a.length;j++){
      shard(a[j-1],a[j],b[j],j);
      shard(a[j-1],b[j],b[j-1],j);
    }
  }
  return {
    target,
    resize(w,h){target.setSize(Math.min(w,1600),Math.min(h,1000));},
    render(age){
      for(const {mesh,center,ring,seed} of shards){
        const reveal=Math.min(1,Math.max(0,(age-ring*.043)*22));
        const falling=Math.max(0,age-.22-ring*.025-seed*.18);
        const fade=1-Math.min(1,falling/1.26);
        mesh.visible=reveal>0&&fade>0;
        mesh.position.set(center.x+(center.x-origin.x)*falling*.46,
          center.y+(center.y-origin.y)*falling*.27-1.42*falling*falling,0);
        mesh.rotation.set(falling*(seed-.5)*3,falling*(seed-.48)*4,falling*(seed-.44)*2);
        mesh.material.uniforms.activity.value=reveal*fade;
        mesh.material.uniforms.edgeLight.value=.8*Math.exp(-falling*1.6);
        mesh.material.uniforms.shift.value.set((seed-.5)*(.012+falling*.17),falling*.055);
      }
      renderer.setRenderTarget(null);
      renderer.render(scene,camera);
    },
  };
}
