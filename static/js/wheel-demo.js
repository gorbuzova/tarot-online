// Player controls only. All story/rendering lives in wheel-story.js and wheel-ascii.js.
(() => {
  const root=document.querySelector('.demo'),stage=document.querySelector('#stage'),final=document.querySelector('#final');
  const skip=document.querySelector('#skip'),replay=document.querySelector('#replay'),reason=document.querySelector('#fallback-reason');
  const panel=document.querySelector('#debug-panel'),pause=document.querySelector('#pause'),scrub=document.querySelector('#scrub'),rawMode=document.querySelector('#raw-mode');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)'),params=new URLSearchParams(location.search);
  let engine,raf=0,t=0,last=0,paused=root.dataset.debugEnabled==='true'&&params.has('debug'),raw=false,disposed=false,cancelled=false,slow=0,qualityReduced=false;
  const duration=Number(root.dataset.duration)||22;
  const canDebug=root.dataset.debugEnabled==='true';
  const debug=canDebug&&params.has('debug');
  panel.hidden=!debug;root.classList.toggle('debugging',debug);
  function staticView(message){cancelAnimationFrame(raf);paused=true;root.classList.remove('playing','graphics-ready','loading');root.classList.remove('debugging');panel.hidden=true;stage.style.display='none';reason.textContent=message;skip.hidden=true;replay.hidden=true;}
  function complete(focus=true){paused=true;cancelAnimationFrame(raf);root.classList.remove('playing','debugging');panel.hidden=true;root.classList.add('settled');skip.hidden=true;reason.textContent='';document.querySelector('#announcement').textContent=root.dataset.finalPhrase;if(focus)final.focus({preventScroll:true});}
  function draw(){engine?.render(t,raw);scrub.value=t.toFixed(2);document.querySelector('#progress').style.width=`${t/duration*100}%`;}
  function tick(now){
    if(paused||disposed)return;
    const dt=(now-last)/1000;last=now;t=Math.min(duration,t+Math.min(dt,.25));
    if(dt>.10)slow++;else slow=Math.max(0,slow-1);
    if(slow>18&&!qualityReduced){qualityReduced=true;engine.reduceQuality();}
    if(slow>60)return staticView('На этом устройстве включён статичный просмотр.');
    try{draw();}catch(error){console.error('Wheel scene render failed',error);return staticView('Не удалось продолжить графический эффект.');}
    if(t>=duration)return complete();raf=requestAnimationFrame(tick);
  }
  function play(){if(!engine||disposed||reduced.matches)return;t=0;paused=false;slow=0;root.classList.add('playing');root.classList.remove('debugging','settled','skipped');panel.hidden=true;skip.hidden=false;last=performance.now();raf=requestAnimationFrame(tick);}
  skip.addEventListener('click',event=>{event.preventDefault();cancelled=true;if(engine){t=duration;root.classList.add('skipped');draw();complete();}else staticView('Анимация пропущена.');});
  replay.addEventListener('click',play);
  pause.addEventListener('click',()=>{paused=!paused;pause.textContent=paused?'Продолжить':'Пауза';if(!paused){last=performance.now();raf=requestAnimationFrame(tick);}else cancelAnimationFrame(raf);});
  function seek(value){if(!engine)return;cancelAnimationFrame(raf);paused=true;pause.textContent='Продолжить';t=Math.min(duration,Math.max(0,Number(value)||0));root.classList.add('playing','debugging');panel.hidden=false;skip.hidden=false;draw();}
  scrub.addEventListener('input',()=>seek(scrub.value));document.querySelector('#shot').addEventListener('change',event=>seek(event.target.value));
  rawMode.addEventListener('change',()=>{raw=rawMode.checked;draw();});
  document.addEventListener('keydown',event=>{if(event.target.matches('input,select,button'))return;if(canDebug&&event.key.toLowerCase()==='d'){panel.hidden=!panel.hidden;root.classList.toggle('debugging',!panel.hidden);}if(event.code==='Space'&&engine){event.preventDefault();pause.click();}});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelAnimationFrame(raf);else if(!paused){last=performance.now();raf=requestAnimationFrame(tick);}});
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
      root.classList.remove('loading');root.classList.add('graphics-ready');replay.hidden=false;reason.textContent='';
      if(debug){seek(params.get('t')||0);}else if(root.dataset.autoplay==='true')play();else{t=duration;draw();complete(false);}
    }catch(error){console.error('Wheel scene initialization failed',error);staticView('Графический эффект недоступен. Можно продолжить без анимации.');}
    finally{clearTimeout(timer);}
  }
  root.classList.add('loading');
  boot();
})();
