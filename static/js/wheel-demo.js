/* Isolated demo. No auth, randomness of readings, API calls or database writes. */
(() => {
  'use strict';
  const root = document.querySelector('.demo');
  const stage = document.querySelector('#stage');
  const intro = document.querySelector('#intro');
  const caption = document.querySelector('#caption');
  const line = document.querySelector('#scene-line');
  const final = document.querySelector('#final');
  const replay = document.querySelector('#replay');
  const reason = document.querySelector('#fallback-reason');
  const progress = document.querySelector('#progress');
  const skip = document.querySelector('#skip');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const DURATION = 16.8;
  let engine, frame = 0, previous = 0, elapsed = 0, stopped = true;
  let cancelled = false, disposed = false, slowFrames = 0;
  const clamp = x => Math.min(1, Math.max(0, x));
  const ease = x => { x = clamp(x); return x * x * (3 - 2 * x); };
  const segment = (t, a, b) => ease((t - a) / (b - a));

  function finish(message = '', focus = true) {
    stopped = true;
    cancelAnimationFrame(frame);
    root.classList.remove('playing');
    stage.style.opacity = '.10';
    intro.style.opacity = caption.style.opacity = 0;
    progress.style.width = '100%';
    reason.textContent = message;
    skip.hidden = true;
    document.querySelector('#time-label').textContent = 'X / Колесо Фортуны';
    document.querySelector('#announcement').textContent = 'Колесо Фортуны. Удача приходит в движение.';
    if (focus) final.focus({preventScroll: true});
  }
  skip.addEventListener('click', event => {
    event.preventDefault(); cancelled = true;
    finish('Анимация пропущена.');
  });
  replay.addEventListener('click', () => { if (engine && !disposed) play(); });
  // Respect accessibility preferences immediately, including changes while playing.
  reduced.addEventListener('change', () => {
    if (reduced.matches) { cancelled = true; replay.hidden = true; finish('Уменьшение движения включено: статичный просмотр.'); }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) cancelAnimationFrame(frame);
    else if (!stopped) { previous = performance.now(); frame = requestAnimationFrame(tick); }
  });

  function makeEngine(THREE) {
    const small = innerWidth < 650;
    const renderer = new THREE.WebGLRenderer({antialias: false, powerPreference: 'low-power'});
    renderer.setPixelRatio(1);
    renderer.setClearColor(0x04050b);
    stage.append(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(43, 1, .1, 60);
    camera.position.z = 11;
    scene.add(new THREE.AmbientLight(0xb7b9ff, 2));
    const key = new THREE.PointLight(0xffc384, 55); key.position.set(3, 3, 5); scene.add(key);
    const rim = new THREE.PointLight(0xc383ff, 35); rim.position.set(-4, -2, 4); scene.add(rim);
    const resources = [];
    function track(value) { resources.push(value); return value; }
    function material(color) { return track(new THREE.MeshBasicMaterial({color, transparent:true})); }
    function mesh(geo, mat, group) { const m = new THREE.Mesh(track(geo), mat); group.add(m); return m; }

    // Card textures are drawn in code, not generated pictures. Both sides go through ASCII.
    function cardTexture(front) {
      const c = document.createElement('canvas'); c.width = 384; c.height = 600;
      const ctx = c.getContext('2d');
      ctx.fillStyle = front ? '#47283f' : '#1c244b'; ctx.fillRect(0, 0, 384, 600);
      ctx.strokeStyle = '#e9b87c'; ctx.lineWidth = 6;
      ctx.strokeRect(16, 16, 352, 568); ctx.lineWidth = 2; ctx.strokeRect(30, 30, 324, 540);
      ctx.translate(192, 290); ctx.strokeStyle = front ? '#ffda92' : '#b4c8ff';
      for (const radius of [65, 110, 135]) {ctx.beginPath(); ctx.arc(0,0,radius,0,Math.PI*2); ctx.stroke();}
      for(let n=0;n<12;n++) { const a=n*Math.PI/6; ctx.beginPath();ctx.moveTo(Math.cos(a)*25,Math.sin(a)*25);ctx.lineTo(Math.cos(a)*132,Math.sin(a)*132);ctx.stroke(); }
      ctx.fillStyle = '#ffe3b0'; ctx.font = '44px Georgia'; ctx.textAlign = 'center'; ctx.fillText(front ? 'X' : '*', 0, 14);
      ctx.font = '21px monospace'; ctx.fillText(front ? 'FORTUNE' : '+ . * . +', 0, 215);
      return track(new THREE.CanvasTexture(c));
    }
    const card = new THREE.Group(); scene.add(card);
    const edge = material(0xd0a36d);
    const face = track(new THREE.MeshBasicMaterial({map:cardTexture(true), transparent:true}));
    const back = track(new THREE.MeshBasicMaterial({map:cardTexture(false), transparent:true}));
    mesh(new THREE.BoxGeometry(2.4,3.8,.07), [edge,edge,edge,edge,face,back], card);

    // A clockwork wheel, three concentric orbits and twelve luminous markers.
    const wheel = new THREE.Group(); scene.add(wheel);
    const rotor = new THREE.Group(); wheel.add(rotor);
    const gold = material(0xffc36f), ivory = material(0xffebbe), violet = material(0xb49bff);
    for (const [radius, tube, mat] of [[2.25,.045,gold],[2.02,.024,ivory],[.59,.05,gold],[.19,.07,ivory]]) {
      mesh(new THREE.TorusGeometry(radius,tube,6,small?80:128),mat,rotor);
    }
    for(let n=0;n<12;n++) {
      const a=n*Math.PI/6;
      const spoke=mesh(new THREE.BoxGeometry(.035,1.43,.04), n%2 ? violet:gold,rotor);
      spoke.position.set(Math.sin(a)*1.3,Math.cos(a)*1.3,0);spoke.rotation.z=-a;
      const marker=mesh(new THREE.OctahedronGeometry(.1),ivory,rotor);
      marker.position.set(Math.sin(a)*2.25,Math.cos(a)*2.25,0);
    }
    const orbit1=mesh(new THREE.TorusGeometry(2.65,.018,4,100),violet,wheel);
    const orbit2=mesh(new THREE.TorusGeometry(2.9,.012,4,100),gold,wheel);
    orbit1.rotation.x=.8; orbit2.rotation.y=.7;
    const star=mesh(new THREE.OctahedronGeometry(.25),ivory,wheel);

    // Deterministic spiral particles: visual motion only, not a tarot draw.
    const count=small?240:560;
    const positions=new Float32Array(count*3), colors=new Float32Array(count*3);
    const particleGeo=track(new THREE.BufferGeometry());
    particleGeo.setAttribute('position',new THREE.BufferAttribute(positions,3));
    for(let n=0;n<count;n++) {
      const color=new THREE.Color(n%3===0?0xc1a4ff:n%3===1?0xffbe73:0xffe6b5);
      color.toArray(colors,n*3);
    }
    particleGeo.setAttribute('color',new THREE.BufferAttribute(colors,3));
    const particleMat=track(new THREE.PointsMaterial({size:small?.065:.045,vertexColors:true,transparent:true,opacity:0,sizeAttenuation:true}));
    const particles=new THREE.Points(particleGeo,particleMat); scene.add(particles);

    // GPU ASCII post-process: sample the 3D image once per cell, select a glyph
    // by brightness, then draw that glyph from a local monospace character atlas.
    // No DOM tables or per-frame CPU pixel readbacks are needed.
    const chars=' .,:;i+*oO#@';
    const atlasCanvas=document.createElement('canvas'); atlasCanvas.width=32*chars.length;atlasCanvas.height=48;
    const ctx=atlasCanvas.getContext('2d');ctx.fillStyle='#000';ctx.fillRect(0,0,atlasCanvas.width,48);
    ctx.font='bold 34px monospace';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff';
    [...chars].forEach((char,n)=>ctx.fillText(char,n*32+16,24));
    const atlas=track(new THREE.CanvasTexture(atlasCanvas));atlas.minFilter=THREE.LinearFilter;atlas.magFilter=THREE.LinearFilter;
    const target=track(new THREE.WebGLRenderTarget(1,1));
    const shader=track(new THREE.ShaderMaterial({
      uniforms:{image:{value:target.texture},atlas:{value:atlas},grid:{value:new THREE.Vector2(100,70)},glyphs:{value:chars.length}},
      vertexShader:'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:`precision highp float;
        varying vec2 vUv; uniform sampler2D image; uniform sampler2D atlas; uniform vec2 grid; uniform float glyphs;
        void main(){
          vec2 cell=floor(vUv*grid); vec2 center=(cell+.5)/grid;
          vec3 color=texture2D(image,center).rgb;
          float light=max(color.r,max(color.g,color.b));
          float glyph=floor(clamp(light*1.35,0.,.999)*(glyphs-1.));
          vec2 local=fract(vUv*grid);
          float ink=texture2D(atlas,vec2((glyph+local.x)/glyphs,local.y)).r;
          vec3 base=vec3(.008,.009,.019);
          gl_FragColor=vec4(base+color*ink*1.65,1.);
        }`
    }));
    const postScene=new THREE.Scene();
    const postCamera=new THREE.Camera();
    mesh(new THREE.PlaneGeometry(2,2),shader,postScene);
    function resize() {
      const w=root.clientWidth,h=root.clientHeight;
      const scale=Math.min(1,1280/w,900/h);
      renderer.setSize(Math.round(w*scale),Math.round(h*scale),false);
      target.setSize(Math.round(w*scale),Math.round(h*scale));
      camera.aspect=w/h;camera.updateProjectionMatrix();
      // Coarser cells and fewer particles on phones; keep geometry inside frame.
      shader.uniforms.grid.value.set(Math.floor(w/(small?7:7)),Math.floor(h/(small?10:9)));
      camera.position.z=camera.aspect<.8?17:11;
    }
    resize();addEventListener('resize',resize);
    function update(t) {
      const flight=segment(t,2.4,5.1), flip=segment(t,5.1,6.6), emerge=segment(t,6.5,8.2);
      const end=segment(t,13.3,16.3);
      card.visible=t>2.3&&t<8.5;
      card.position.set(-8*(1-flight),Math.sin(flight*Math.PI)*2.2,0);
      card.rotation.set(.22*(1-flight),Math.PI*(1-flip),-.8*(1-flight)+Math.sin(flight*Math.PI)*.45);
      card.scale.setScalar(1-.15*Math.sin(flight*Math.PI));
      for(const mat of [edge,face,back]) mat.opacity=1-emerge;
      wheel.visible=t>6.5;
      wheel.scale.setScalar(Math.max(.001,emerge*(1-end*.18)));
      wheel.rotation.y=Math.sin(t*.6)*.22;
      wheel.rotation.x=Math.sin(t*.4)*.1;
      rotor.rotation.z=-(t-6.5)*1.4+(end*2);
      orbit1.rotation.z=t*.5; orbit2.rotation.z=-t*.4;star.rotation.y=t*2;star.rotation.z=t;
      const pulse=1+Math.sin(t*2)*.03;rotor.scale.setScalar(pulse);
      particleMat.opacity=emerge*(1-end*.5);
      for(let n=0;n<count;n++) {
        const u=n/count;
        const angle=u*Math.PI*20+t*(.4+u*.9);
        const burst=segment(t,10.3,12.8);
        const radius=.8+((u*5+t*.12)%3.6)+burst*(u*1.8);
        positions[n*3]=Math.cos(angle)*radius;
        positions[n*3+1]=Math.sin(angle)*radius*.76;
        positions[n*3+2]=Math.sin(u*48+t*.6)*1.7;
      }
      particleGeo.attributes.position.needsUpdate=true;
      camera.position.x=Math.sin(t*.35)*.12*emerge;
      camera.lookAt(0,0,0);
      renderer.setRenderTarget(target);renderer.render(scene,camera);
      renderer.setRenderTarget(null);renderer.render(postScene,postCamera);
    }
    renderer.domElement.addEventListener('webglcontextlost',event=>{event.preventDefault();disposed=true;replay.hidden=true;finish('Графика недоступна: статичный просмотр.');});
    return {update, dispose(){removeEventListener('resize',resize);resources.forEach(r=>r.dispose());renderer.dispose();stage.replaceChildren();}};
  }

  // Timeline A 0–3s: red apparition; B 2.4–5.1s: arcing flight;
  // C 5.1–6.6s: flip; D 6.5–14s: wheel and spiral; E 14–16.8s: conclusion.
  function tick(now) {
    if (stopped) return;
    const dt=(now-previous)/1000;previous=now;
    elapsed+=Math.min(dt,.1);
    if(dt>.09) slowFrames++; else slowFrames=Math.max(0,slowFrames-1);
    if(slowFrames>35) {replay.hidden=true;return finish('Для этого устройства включён статичный просмотр.');}
    const t=elapsed;
    try {engine.update(t);} catch(error) {replay.hidden=true;return finish('Не удалось продолжить эффект: статичный просмотр.');}
    intro.style.opacity=(1-segment(t,2,3.2))*(.82+.18*Math.sin(t*4));
    intro.style.transform=`translateY(${-segment(t,2,3.2)*24}px) scale(${1+segment(t,2,3.2)*.08})`;
    intro.style.filter=`blur(${segment(t,2.3,3.2)*9}px)`;
    caption.style.opacity=segment(t,5.4,6.5)*(1-segment(t,14.4,16));
    line.textContent=t<9?'Всё начинается с движения.':t<12?'Новый цикл. Новое направление.':'Шанс становится ближе.';
    stage.style.opacity=1-segment(t,14.6,16.8)*.8;
    progress.style.width=`${Math.min(100,t/DURATION*100)}%`;
    document.querySelector('#time-label').textContent=`${Math.floor(Math.min(t,DURATION)).toString().padStart(2,'0')} / 17 сек`;
    if(t>=DURATION) return finish();
    frame=requestAnimationFrame(tick);
  }
  function play() {
    if(reduced.matches) return;
    cancelAnimationFrame(frame);cancelled=false;stopped=false;elapsed=0;slowFrames=0;
    reason.textContent='';skip.hidden=false;root.classList.add('playing');
    intro.style.opacity=1; stage.style.opacity=1;
    previous=performance.now();frame=requestAnimationFrame(tick);
  }
  async function boot() {
    if(reduced.matches) {skip.hidden=true;return finish('Уменьшение движения включено: статичный просмотр.',false);}
    // A failed/slow module load never hides the usable static alternative.
    const timeout=setTimeout(()=>{cancelled=true;finish('Эффект не загрузился: статичный просмотр.',false);},8000);
    try {
      const THREE=await import(root.dataset.threeUrl);
      if(cancelled) return;
      engine=makeEngine(THREE);
      replay.hidden=false;play();
    } catch(error) {finish('Графический эффект недоступен: статичный просмотр.',false);}
    finally {clearTimeout(timeout);}
  }
  addEventListener('pagehide',()=>{cancelAnimationFrame(frame);stopped=true;engine?.dispose();disposed=true;});
  addEventListener('pageshow', event=>{if(event.persisted){replay.hidden=true;finish('Статичный просмотр после возвращения на страницу.',false);}});
  boot();
})();
