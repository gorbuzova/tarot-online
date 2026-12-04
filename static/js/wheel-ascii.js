// Dense color ASCII post-process. Shared by every shot, including all large text.
import * as THREE from '../vendor/three/three.module.min.js';
import {bubbleCanvas} from './wheel-bubble.js';
export function asciiPass(renderer) {
  const chars=' .,:;=+ox%#@MW';
  const canvas=document.createElement('canvas');canvas.width=32*chars.length;canvas.height=40;
  const c=canvas.getContext('2d');c.fillStyle='#000';c.fillRect(0,0,canvas.width,40);
  c.font='900 38px monospace';c.textAlign='center';c.textBaseline='middle';c.fillStyle='#fff';
  [...chars].forEach((ch,i)=>c.fillText(ch,32*i+16,20,32));
  const atlas=new THREE.CanvasTexture(canvas);atlas.minFilter=THREE.LinearFilter;
  const target=new THREE.WebGLRenderTarget(1,1);
  const material=new THREE.ShaderMaterial({uniforms:{image:{value:target.texture},atlas:{value:atlas},grid:{value:new THREE.Vector2(180,100)},glyphCount:{value:chars.length},titleMode:{value:0}},
    vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`precision highp float;varying vec2 vUv;uniform sampler2D image,atlas;uniform vec2 grid;uniform float glyphCount,titleMode;
    void main(){
      vec2 cell=floor(vUv*grid), uv=(cell+.5)/grid;
      vec3 rgb=texture2D(image,uv).rgb;
      float peak=max(rgb.r,max(rgb.g,rgb.b));
      if(peak<.012){gl_FragColor=vec4(.004,.006,.012,1.);return;}
      // Gamma expansion preserves midtone surfaces; colored cell backing closes gaps.
      rgb=pow(max(rgb,vec3(0.)),vec3(.70));
      float l=dot(rgb,vec3(.2126,.7152,.0722));
      float index=floor(clamp(l*.92+.08,0.,.999)*(glyphCount-1.));
      vec2 local=fract(vUv*grid);
      float ink=texture2D(atlas,vec2((index+local.x)/glyphCount,local.y)).r;
      bool title=titleMode>.5;
      bool finale=titleMode>1.5;
      // Match the opening's dense grid. Keep the gold below clipping so its ink stays visible.
      if(finale)rgb*=.78/max(1.,max(rgb.r,max(rgb.g,rgb.b)));
      vec3 result=rgb*((title?.64:.43)+.75*ink);
      if(title){
        vec2 d=1./grid;
        vec3 glow=texture2D(image,uv+vec2(d.x,0.)).rgb+texture2D(image,uv-vec2(d.x,0.)).rgb
          +texture2D(image,uv+vec2(0.,d.y)).rgb+texture2D(image,uv-vec2(0.,d.y)).rgb;
        result+=glow*(finale?.035:.11);
      }
      gl_FragColor=vec4(result,1.);
    }`});
  const scene=new THREE.Scene();const quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),material);scene.add(quad);
  return {
    resize(w,h,coarse=false){material.uniforms.titleMode.value=0;target.setSize(Math.min(w,1600),Math.min(h,1000));material.uniforms.grid.value.set(Math.floor(w/(coarse?6:4.5)),Math.floor(h/(coarse?8:6)));},
    textQuality(w,h,mode){
      material.uniforms.titleMode.value=mode;
      material.uniforms.grid.value.set(Math.floor(w/(w<650?2.3:4)),Math.floor(h/(w<650?3.2:5)));
    },
    render(scene3d,camera,raw=false,output=null){
      if(raw){renderer.setRenderTarget(output);renderer.render(scene3d,camera);return;}
      renderer.setRenderTarget(target);renderer.render(scene3d,camera);renderer.setRenderTarget(output);renderer.render(scene,new THREE.Camera());
    },
    dispose(){target.dispose();atlas.dispose();material.dispose();quad.geometry.dispose();}
  };
}

// Each occupied text tile is an independent piece of the letter mask, not a whole-text fade.
export function textTiles(lines,color,assemblyEnd=21.45) {
  const canvas=bubbleCanvas(lines,color),c=canvas.getContext('2d');
  const height=canvas.height,data=c.getImageData(0,0,1400,height).data, step=5, tiles=[];
  for(let y=0;y<height;y+=step)for(let x=0;x<1400;x+=step){
    if(data[(Math.min(height-1,y+2)*1400+Math.min(1399,x+2))*4+3]>35)tiles.push([x,y]);
  }
  const geo=new THREE.PlaneGeometry(11*step/1400,11*step/1400);
  const origins=new Float32Array(tiles.length*2);
  const texture=new THREE.CanvasTexture(canvas);
  const material=new THREE.ShaderMaterial({transparent:true,depthTest:true,depthWrite:false,uniforms:{map:{value:texture},scatter:{value:0},assemble:{value:1},assemblyMode:{value:0},assemblyEnd:{value:assemblyEnd},inverseScale:{value:1},tint:{value:new THREE.Color(0xffffff)},tileSize:{value:new THREE.Vector2(step/1400,step/height)}},
    vertexShader:`attribute vec2 tile;attribute vec4 sourcePoint;uniform float scatter,assemble,assemblyMode,assemblyEnd,inverseScale;varying vec2 vUv;varying vec2 vTile;varying float fade;
    float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    void main(){vUv=uv;vTile=tile;float seed=hash(tile);vec4 p=instanceMatrix*vec4(position,1.);
      float cluster=hash(floor(tile*vec2(16.,7.)));
      float flight=clamp((scatter-cluster*.42)/.58,0.,1.);
      vec3 velocity=vec3(cos(seed*6.283)*28.,sin(seed*6.283)*16.,(seed-.5)*6.);
      p.xyz+=velocity*flight*flight+vec3(sin(seed*17.+flight*6.),cos(seed*31.+flight*5.),sin(seed*9.))*flight;
      fade=1.-smoothstep(.5,1.,flight);
      if(assemblyMode>.5){
        float age=assemble-sourcePoint.w-seed*.38;
        float q=smoothstep(0.,assemblyEnd-sourcePoint.w-seed*.38,age);
        vec3 start=sourcePoint.xyz*inverseScale;
        p.xyz=mix(start+position,p.xyz,q);
        p.xy+=vec2(sin(seed*30.+q*5.),cos(seed*19.+q*4.))*sin(q*3.14159)*(1.-q)*1.5;
        fade=smoothstep(0.,.48,age)*mix(.48,1.,q);
      }
      gl_Position=projectionMatrix*modelViewMatrix*p;}`,
    fragmentShader:`uniform sampler2D map;uniform vec3 tint;uniform vec2 tileSize;varying vec2 vUv,vTile;varying float fade;
    void main(){vec4 sampleColor=texture2D(map,vTile+vUv*tileSize);float a=sampleColor.a;if(a<.1)discard;vec3 rgb=sampleColor.rgb;
      // Boost saturation before brightness, so red remains red rather than washing to cream.
      rgb=pow(rgb,vec3(2.2))*1.65;
      gl_FragColor=vec4(rgb*tint,a*fade);}`});
  geo.setAttribute('tile',new THREE.InstancedBufferAttribute(origins,2));
  const sources=new Float32Array(tiles.length*4);geo.setAttribute('sourcePoint',new THREE.InstancedBufferAttribute(sources,4));
  const mesh=new THREE.InstancedMesh(geo,material,tiles.length),dummy=new THREE.Object3D();
  tiles.forEach(([x,y],i)=>{origins[i*2]=x/1400;origins[i*2+1]=1-(y+step)/height;dummy.position.set((x-700)/1400*11,(height/2-y)/1400*11,0);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);});
  mesh.frustumCulled=false;mesh.renderOrder=10;
  return {mesh,
    scatter(value){material.uniforms.scatter.value=value;},
    setSources(sample){for(let i=0;i<tiles.length;i++)sample(i).toArray(sources,i*4);geo.attributes.sourcePoint.needsUpdate=true;material.uniforms.assemblyMode.value=1;},
    assemble(value,scale){material.uniforms.assemble.value=value;material.uniforms.inverseScale.value=1/scale;},
    dispose(){geo.dispose();material.dispose();texture.dispose();}};
}
