// ASCII post-processing for scenery and a separate glyph pass for titles.
import * as THREE from '../vendor/three/three.module.min.js';
import {bubbleCanvas} from './wheel-bubble.js';
const TITLE_LAYER=1;

export function asciiPass(renderer) {
  const chars=' .,:;=+ox%#@MW';
  const canvas=document.createElement('canvas');canvas.width=32*chars.length;canvas.height=40;
  const c=canvas.getContext('2d');c.fillStyle='#000';c.fillRect(0,0,canvas.width,40);
  c.font='900 38px monospace';c.textAlign='center';c.textBaseline='middle';c.fillStyle='#fff';
  [...chars].forEach((ch,i)=>c.fillText(ch,32*i+16,20,32));
  const atlas=new THREE.CanvasTexture(canvas);atlas.minFilter=THREE.LinearFilter;
  const target=new THREE.WebGLRenderTarget(1,1,{depthTexture:new THREE.DepthTexture(1,1)});
  const outputSize=new THREE.Vector2();
  const postCamera=new THREE.Camera();
  const material=new THREE.ShaderMaterial({uniforms:{image:{value:target.texture},atlas:{value:atlas},grid:{value:new THREE.Vector2(180,100)},glyphCount:{value:chars.length}},
    vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`precision highp float;varying vec2 vUv;uniform sampler2D image,atlas;uniform vec2 grid;uniform float glyphCount;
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
      vec3 result=rgb*(.43+.75*ink);
      gl_FragColor=vec4(result,1.);
    }`});
  const scene=new THREE.Scene();const quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),material);scene.add(quad);
  return {
    resize(w,h,coarse=false,renderScale=1){
      target.setSize(Math.max(1,Math.floor(Math.min(w,1600)*renderScale)),
        Math.max(1,Math.floor(Math.min(h,1000)*renderScale)));
      material.uniforms.grid.value.set(Math.floor(w/(coarse?6:4.5)),Math.floor(h/(coarse?8:6)));
    },
    render(scene3d,camera,raw=false,output=null){
      const previousLayers=camera.layers.mask;
      const previousClear=renderer.autoClear;
      try{
        camera.layers.disable(TITLE_LAYER);
        renderer.setRenderTarget(target);
        renderer.render(scene3d,camera);

        renderer.setRenderTarget(output);
        if(raw)renderer.render(scene3d,camera);
        else renderer.render(scene,postCamera);

        // Draw real glyphs after the scenery pass. Match their depth against the card and scenery.
        if(output)outputSize.set(output.width,output.height);
        else renderer.getDrawingBufferSize(outputSize);
        renderer.autoClear=false;
        camera.layers.set(TITLE_LAYER);
        let hasTitles=false;
        scene3d.traverseVisible(object=>{
          if(!object.layers.test(camera.layers)||!object.material?.uniforms?.sceneDepth)return;
          hasTitles=true;
          object.material.uniforms.sceneDepth.value=target.depthTexture;
          object.material.uniforms.outputSize.value.copy(outputSize);
        });
        if(hasTitles)renderer.render(scene3d,camera);
      }finally{
        renderer.autoClear=previousClear;
        camera.layers.mask=previousLayers;
      }
    },
    dispose(){target.dispose();atlas.dispose();material.dispose();quad.geometry.dispose();}
  };
}

// Each occupied cell of the rounded mask gets one character and its own trajectory.
const titleSymbols='0@0#0@0#0*+';
function makeTitleAtlas(){
  const cellWidth=76, cellHeight=90;
  const canvas=document.createElement('canvas');
  canvas.width=cellWidth*titleSymbols.length;
  canvas.height=cellHeight;
  const ctx=canvas.getContext('2d');
  ctx.font='bold 44px monospace';
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  ctx.fillStyle='#fff';
  titleSymbols.split('').forEach((symbol,index)=>{
    const x=(index+.5)*cellWidth;
    ctx.save();
    ctx.beginPath();
    ctx.rect(index*cellWidth,0,cellWidth,cellHeight);
    ctx.clip();
    ctx.translate(x,46);
    ctx.scale(1.26,1.24);
    ctx.fillText(symbol,0,0);
    ctx.restore();
  });
  const atlas=new THREE.CanvasTexture(canvas);
  atlas.minFilter=THREE.LinearFilter;
  atlas.generateMipmaps=false;
  return atlas;
}

export function textTiles(lines,color,assemblyEnd=21.45,compact=false) {
  const {width,height,cells,stepX,stepY}=bubbleCanvas(lines,color,compact);
  // Let the halo extend beyond a cell while keeping the ink inside its own row.
  const tileWidth=35.2*stepX/width, tileHeight=35.2*stepY/width;
  const geo=new THREE.PlaneGeometry(tileWidth,tileHeight);
  const atlas=makeTitleAtlas();
  const colors=new Float32Array(cells.length*3);
  const glyphs=new Float32Array(cells.length);
  const coords=new Float32Array(cells.length*2);
  const material=new THREE.ShaderMaterial({
    transparent:true,depthTest:false,depthWrite:false,blending:THREE.AdditiveBlending,
    uniforms:{
      atlas:{value:atlas},sceneDepth:{value:null},outputSize:{value:new THREE.Vector2()},
      occlude:{value:true},glyphCount:{value:titleSymbols.length},scatter:{value:0},
      assemble:{value:1},assemblyMode:{value:0},assemblyEnd:{value:assemblyEnd},
      inverseScale:{value:1},sourceOffsetY:{value:0},tint:{value:new THREE.Color(0xffffff)},
    },
    vertexShader:`attribute vec2 tile;attribute vec4 sourcePoint;attribute vec3 glyphColor;attribute float glyph;uniform float scatter,assemble,assemblyMode,assemblyEnd,inverseScale,sourceOffsetY;varying vec2 vUv;varying vec3 vColor;varying float vGlyph,fade;
    float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    void main(){vUv=uv;vGlyph=glyph;vColor=glyphColor;float seed=hash(tile);vec4 p=instanceMatrix*vec4(position,1.);
      float cluster=hash(floor(tile*vec2(16.,7.)));
      float flight=clamp((scatter-cluster*.42)/.58,0.,1.);
      vec3 velocity=vec3(cos(seed*6.283)*28.,sin(seed*6.283)*16.,(seed-.5)*6.);
      p.xyz+=velocity*flight*flight+vec3(sin(seed*17.+flight*6.),cos(seed*31.+flight*5.),sin(seed*9.))*flight;
      fade=1.-smoothstep(.5,1.,flight);
      if(assemblyMode>.5){
        float age=assemble-sourcePoint.w-seed*.38;
        float q=smoothstep(0.,assemblyEnd-sourcePoint.w-seed*.38,age);
        vec3 start=(sourcePoint.xyz-vec3(0.,sourceOffsetY,0.))*inverseScale;
        p.xyz=mix(start+position,p.xyz,q);
        p.xy+=vec2(sin(seed*30.+q*5.),cos(seed*19.+q*4.))*sin(q*3.14159)*(1.-q)*1.5;
        fade=smoothstep(0.,.48,age)*mix(.48,1.,q);
      }
      gl_Position=projectionMatrix*modelViewMatrix*p;}`,
    fragmentShader:`uniform sampler2D atlas,sceneDepth;
    uniform vec2 outputSize;
    uniform vec3 tint;
    uniform bool occlude;
    uniform float glyphCount;
    varying vec2 vUv;
    varying vec3 vColor;
    varying float vGlyph,fade;
    void main(){
      if(occlude&&gl_FragCoord.z>texture2D(sceneDepth,gl_FragCoord.xy/outputSize).r+.0001)discard;
      vec2 glyphUv=(vUv-.5)*(3.2/2.2)+.5;
      float sampleInk=0.;
      if(all(greaterThan(glyphUv,vec2(0.)))&&all(lessThan(glyphUv,vec2(1.)))){
        sampleInk=texture2D(atlas,vec2((vGlyph+glyphUv.x)/glyphCount,glyphUv.y)).a;
      }
      float ink=pow(sampleInk,.57);
      float distanceSquared=dot(vUv-.5,vUv-.5);
      float halo=.25*exp(-65.*distanceSquared)+.085*exp(-17.*distanceSquared);
      float opacity=clamp(ink+halo,0.,1.)*fade;
      if(opacity<.007)discard;
      vec3 color=mix(vColor,min(vec3(1.),vColor*1.22+vec3(.11,.22,.11)),ink*.82);
      gl_FragColor=vec4(color*tint,opacity);
    }`});
  geo.setAttribute('tile',new THREE.InstancedBufferAttribute(coords,2));
  geo.setAttribute('glyph',new THREE.InstancedBufferAttribute(glyphs,1));
  geo.setAttribute('glyphColor',new THREE.InstancedBufferAttribute(colors,3));
  const sources=new Float32Array(cells.length*4);
  geo.setAttribute('sourcePoint',new THREE.InstancedBufferAttribute(sources,4));
  const mesh=new THREE.InstancedMesh(geo,material,cells.length),dummy=new THREE.Object3D();
  const bounds={halfWidth:0,top:0,bottom:0};
  cells.forEach(({x,y,rgb,glyph},i)=>{
    coords.set([x/width,1-y/height],i*2);
    colors.set(rgb,i*3);
    glyphs[i]=glyph;
    dummy.position.set((x-width/2)/width*11,(height/2-y)/width*11,0);
    bounds.halfWidth=Math.max(bounds.halfWidth,Math.abs(dummy.position.x)+tileWidth/2);
    bounds.top=Math.max(bounds.top,dummy.position.y+tileHeight/2);
    bounds.bottom=Math.max(bounds.bottom,-dummy.position.y+tileHeight/2);
    dummy.updateMatrix();
    mesh.setMatrixAt(i,dummy.matrix);
  });
  mesh.layers.set(TITLE_LAYER);
  mesh.frustumCulled=false;
  mesh.renderOrder=10;
  return {mesh,bounds,
    scatter(value){material.uniforms.scatter.value=value;},
    setSources(sample){for(let i=0;i<cells.length;i++)sample(i).toArray(sources,i*4);geo.attributes.sourcePoint.needsUpdate=true;material.uniforms.assemblyMode.value=1;},
    assemble(value,scale,verticalOffset=0){
      material.uniforms.assemble.value=value;
      material.uniforms.inverseScale.value=1/scale;
      material.uniforms.sourceOffsetY.value=verticalOffset;
    },
    dispose(){geo.dispose();material.dispose();atlas.dispose();}};
}
