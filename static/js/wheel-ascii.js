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
  const host=renderer.domElement.parentElement;
  let finalFrame=null,backdropReady=false,disposed=false;
  const backdrop=new THREE.TextureLoader().load(new URL('../images/tarot-butterfly-night.webp',import.meta.url).href,()=>{
    if(disposed)return;
    backdropReady=true;
    repaintBackdrop();
  });
  const material=new THREE.ShaderMaterial({uniforms:{image:{value:target.texture},depth:{value:target.depthTexture},atlas:{value:atlas},grid:{value:new THREE.Vector2(180,100)},glyphCount:{value:chars.length},
    backdrop:{value:backdrop},backdropOpacity:{value:0},backdropGrid:{value:new THREE.Vector2(320,180)},aspect:{value:1},sceneDetail:{value:0}},
    vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`precision highp float;varying vec2 vUv;uniform sampler2D image,depth,atlas,backdrop;uniform vec2 grid,backdropGrid;uniform float glyphCount,backdropOpacity,aspect,sceneDetail;
    vec3 wideBackdrop(vec2 uv){
      vec2 fit=vec2(clamp(aspect/1.7778,.82,1.),min(1.,1.7778/aspect));
      vec2 art=(uv-.5)*fit+.5;
      art=mix(vec2(.012),vec2(.988),art);
      float rim=smoothstep(.32,.93,length((uv-.5)*vec2(2.,2.15)));
      vec2 distanceFromCenter=abs(uv-.5)*2.;
      float titleArea=(1.-smoothstep(.76,.97,distanceFromCenter.x))*
        (1.-smoothstep(.28,.57,distanceFromCenter.y));
      return texture2D(backdrop,art).rgb*rim*(1.-.85*titleArea);
    }
    vec3 portraitBackdrop(vec2 uv){
      // Reframe the original upper and lower butterflies separately, keeping the wings and light rays intact.
      bool upper=uv.y>.5;
      float fade=upper?smoothstep(.59,.80,uv.y):1.-smoothstep(.19,.43,uv.y);
      if(fade<=0.)return vec3(0.);
      float width=.38;
      float height=width*1.7778/aspect;
      vec2 art=vec2(.607+uv.x*width, upper?.849+(uv.y-.843)*height:.229+(uv.y-.154)*height);
      fade*=smoothstep(.014,.096,art.y)*(1.-smoothstep(.917,.99,art.y));
      return texture2D(backdrop,art).rgb*fade;
    }
    void main(){
      vec2 cell=floor(vUv*grid), uv=(cell+.5)/grid;
      vec3 rgb=texture2D(image,uv).rgb;
      if(sceneDetail>0.){
        // Preserve the silhouette within each glyph cell on small screens.
        rgb=mix(rgb,texture2D(image,vUv).rgb,sceneDetail);
      }
      float peak=max(rgb.r,max(rgb.g,rgb.b));
      if(peak<.012){
        vec3 base=vec3(.004,.006,.012);
        if(backdropOpacity>0.&&texture2D(depth,vUv).r>=1.){
          vec2 art=(floor(vUv*backdropGrid)+.5)/backdropGrid;
          vec3 color;
          if(aspect<=.68)color=portraitBackdrop(art);
          else if(aspect>=1.15)color=wideBackdrop(art);
          else color=mix(portraitBackdrop(art),wideBackdrop(art),smoothstep(.68,1.15,aspect));
          float light=dot(color,vec3(.2126,.7152,.0722));
          float glyph=floor(clamp(light*1.4,0.,.999)*(glyphCount-1.));
          vec2 local=fract(vUv*backdropGrid);
          float ink=texture2D(atlas,vec2((glyph+local.x)/glyphCount,local.y)).r;
          // Keep the colored image under the glyphs so the fine wing detail and iridescent light survive.
          color=pow(color,vec3(.84));
          base+=backdropOpacity*color*(.73+.33*ink);
        }
        gl_FragColor=vec4(base,1.);
        return;
      }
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
  function paint(scene3d,camera,raw,output){
    renderer.setRenderTarget(output);
    material.uniforms.backdropOpacity.value=backdropReady?Number(host?.dataset.backdropOpacity)||0:0;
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
  }
  function repaintBackdrop(){
    if(!finalFrame||!(Number(host?.dataset.backdropOpacity)>0))return;
    const {scene3d,camera}=finalFrame;
    const layers=camera.layers.mask,autoClear=renderer.autoClear;
    try{paint(scene3d,camera,false,null);}
    finally{camera.layers.mask=layers;renderer.autoClear=autoClear;}
  }
  host?.addEventListener('ascii-backdrop-frame',repaintBackdrop);
  return {
    resize(w,h,coarse=false,renderScale=1){
      finalFrame=null;
      const mobile=w<=650||(w<h&&matchMedia('(pointer: coarse)').matches);
      const bufferScale=mobile?Math.max(1,Math.min(
        Math.max(1.25,window.devicePixelRatio||1),coarse?1.2:1.55,
        Math.sqrt(600000/(w*h)),1800/h,
      )):1;
      // Keep the text and final composite sharper than the scene's offscreen buffer.
      if(mobile)renderer.setDrawingBufferSize(w,h,bufferScale);
      else if(renderer.getPixelRatio()!==1)renderer.setPixelRatio(1);
      material.uniforms.aspect.value=w/Math.max(1,h);
      material.uniforms.sceneDetail.value=mobile?.38:0;
      material.uniforms.backdropGrid.value.set(Math.max(1,Math.floor(w/2)),Math.max(1,Math.floor(h/2.5)));
      const sceneScale=mobile?Math.max(.78,renderScale):renderScale;
      target.setSize(Math.max(1,Math.floor(Math.min(w,1600)*sceneScale)),
        Math.max(1,Math.floor(Math.min(h,1000)*sceneScale)));
      const cellWidth=mobile?(coarse?4.1:3.3):(coarse?6:4.5);
      const cellHeight=mobile?(coarse?5.4:4.4):(coarse?8:6);
      material.uniforms.grid.value.set(Math.max(1,Math.floor(w/cellWidth)),Math.max(1,Math.floor(h/cellHeight)));
    },
    render(scene3d,camera,raw=false,output=null){
      const previousLayers=camera.layers.mask;
      const previousClear=renderer.autoClear;
      try{
        camera.layers.disable(TITLE_LAYER);
        renderer.setRenderTarget(target);
        renderer.render(scene3d,camera);

        paint(scene3d,camera,raw,output);
        finalFrame=raw||output?null:{scene3d,camera};
      }finally{
        renderer.autoClear=previousClear;
        camera.layers.mask=previousLayers;
      }
    },
    dispose(){
      disposed=true;finalFrame=null;
      host?.removeEventListener('ascii-backdrop-frame',repaintBackdrop);
      target.dispose();atlas.dispose();backdrop.dispose();material.dispose();quad.geometry.dispose();
    }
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
