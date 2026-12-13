// Player controls only. All story/rendering lives in wheel-story.js and wheel-ascii.js.
(() => {
  const root=document.querySelector('.demo'),stage=document.querySelector('#stage'),final=document.querySelector('#final');
  const skip=document.querySelector('#skip'),replay=document.querySelector('#replay'),reason=document.querySelector('#fallback-reason');
  const panel=document.querySelector('#debug-panel'),pause=document.querySelector('#pause'),scrub=document.querySelector('#scrub'),rawMode=document.querySelector('#raw-mode');
  const progress=document.querySelector('#progress');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)'),params=new URLSearchParams(location.search);
  const phone=matchMedia('(max-width: 600px), (pointer: coarse)');
  let engine,raf=0,t=0,last=0,paused=root.dataset.debugEnabled==='true'&&params.has('debug'),raw=false,disposed=false,cancelled=false,slow=0,qualityReduced=false;
  let nextDraw=0,stalls=0;
  const duration=Number(root.dataset.duration)||22;
  const canDebug=root.dataset.debugEnabled==='true';
  const debug=canDebug&&params.has('debug');
  panel.hidden=!debug;root.classList.toggle('debugging',debug);
  function staticView(message){cancelAnimationFrame(raf);paused=true;root.classList.remove('playing','graphics-ready','loading');root.classList.remove('debugging');panel.hidden=true;stage.style.display='none';reason.textContent=message;skip.hidden=true;replay.hidden=true;}
  function complete(focus=true){paused=true;cancelAnimationFrame(raf);root.classList.remove('playing','debugging');panel.hidden=true;root.classList.add('settled');skip.hidden=true;reason.textContent='';document.querySelector('#announcement').textContent=root.dataset.finalPhrase;if(focus)final.focus({preventScroll:true});}
  function draw(){engine?.render(t,raw);if(!panel.hidden)scrub.value=t.toFixed(2);progress.style.transform=`scaleX(${t/duration})`;}
  function schedule(){
    cancelAnimationFrame(raf);
    if(document.hidden||!engine||paused||disposed)return;
    last=performance.now();
    nextDraw=last;
    slow=stalls=0;
    raf=requestAnimationFrame(tick);
  }
  function lowerQuality(){
    if(qualityReduced)return;
    qualityReduced=true;
    engine.reduceQuality();
  }
  function tick(now){
    if(paused||disposed||document.hidden)return;
    const dt=Math.max(0,(now-last)/1000);last=now;t=Math.min(duration,t+dt);
    slow=dt>.055?slow+dt:Math.max(0,slow-dt);
    stalls=dt>.15?stalls+dt:Math.max(0,stalls-dt);
    try{
      if(slow>.7)lowerQuality();
      if(stalls>3)return staticView('На этом устройстве включён статичный просмотр.');
      const interval=phone.matches?1000/30:0;
      if(now+1>=nextDraw||!interval||t>=duration){
        draw();
        nextDraw=Math.max(nextDraw+interval,now);
      }
    }catch(error){console.error('Wheel scene render failed',error);return staticView('Не удалось продолжить графический эффект.');}
    if(t>=duration)return complete();
    raf=requestAnimationFrame(tick);
  }
  function play(){if(!engine||disposed||reduced.matches)return;t=0;paused=false;root.classList.add('playing');root.classList.remove('debugging','settled','skipped');panel.hidden=true;skip.hidden=false;schedule();}
  skip.addEventListener('click',event=>{event.preventDefault();cancelled=true;if(engine){t=duration;root.classList.add('skipped');draw();complete();}else staticView('Анимация пропущена.');});
  replay.addEventListener('click',play);
  pause.addEventListener('click',()=>{paused=!paused;pause.textContent=paused?'Продолжить':'Пауза';schedule();});
  function seek(value){if(!engine)return;cancelAnimationFrame(raf);paused=true;pause.textContent='Продолжить';t=Math.min(duration,Math.max(0,Number(value)||0));root.classList.add('playing','debugging');panel.hidden=false;skip.hidden=false;draw();}
  scrub.addEventListener('input',()=>seek(scrub.value));document.querySelector('#shot').addEventListener('change',event=>seek(event.target.value));
  rawMode.addEventListener('change',()=>{raw=rawMode.checked;draw();});
  document.addEventListener('keydown',event=>{if(event.target.matches('input,select,button'))return;if(canDebug&&event.key.toLowerCase()==='d'){panel.hidden=!panel.hidden;root.classList.toggle('debugging',!panel.hidden);}if(event.code==='Space'&&engine){event.preventDefault();pause.click();}});
  document.addEventListener('visibilitychange',schedule);
  reduced.addEventListener('change',()=>{if(reduced.matches){cancelled=true;staticView('Уменьшение движения включено.');}});
  stage.addEventListener('scene-error',()=>staticView('WebGL недоступен. Можно продолжить без анимации.'));
  addEventListener('resize',()=>requestAnimationFrame(()=>{
    if(engine&&paused&&!disposed&&root.classList.contains('graphics-ready'))draw();
  }));
  addEventListener('pagehide',()=>{cancelAnimationFrame(raf);engine?.dispose();disposed=true;});
  addEventListener('pageshow',event=>{if(event.persisted)staticView('Статичный просмотр после возвращения на страницу.');});
  async function boot(){
    if(reduced.matches)return staticView('Уменьшение движения включено.');
    const timer=setTimeout(()=>{cancelled=true;staticView('Эффект не загрузился. Можно продолжить без анимации.');},12000);
    try{
      const module=await import(root.dataset.sceneUrl);if(cancelled)return;
      engine=await module.makeStory(stage,root.dataset.cardUrl,{finalPhrase:root.dataset.finalPhrase});if(cancelled){engine.dispose();return;}
      const lowMemory=navigator.deviceMemory>0&&navigator.deviceMemory<=4;
      const fewCores=navigator.hardwareConcurrency>0&&navigator.hardwareConcurrency<=4;
      if(!debug&&phone.matches&&(lowMemory||fewCores))lowerQuality();
      root.classList.remove('loading');root.classList.add('graphics-ready');replay.hidden=false;reason.textContent='';
      if(debug){seek(params.get('t')||0);}else if(root.dataset.autoplay==='true')play();else{t=duration;draw();complete(false);}
    }catch(error){console.error('Wheel scene initialization failed',error);staticView('Графический эффект недоступен. Можно продолжить без анимации.');}
    finally{clearTimeout(timer);}
  }
  root.classList.add('loading');
  boot();
})();
