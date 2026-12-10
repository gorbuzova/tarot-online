import {IMPACTS} from './devil-key.js';

// Only play during continuous playback. Scrubbing and reduced-motion views stay quiet.
export function makeImpacts() {
  let audio,noise,last=-1,frames=0;
  function enable(){
    if(!window.AudioContext) return;
    try{
      if(!audio){
        audio=new AudioContext();
        noise=audio.createBuffer(1,Math.floor(audio.sampleRate*.36),audio.sampleRate);
        const samples=noise.getChannelData(0);
        for(let i=0;i<samples.length;i++) samples[i]=(Math.random()*2-1)*(1-i/samples.length)**2;
      }
      if(audio.state==='suspended') audio.resume().catch(()=>{});
    }catch{ /* Sound is optional when unavailable or blocked by the browser. */ }
  }
  if(navigator.userActivation?.hasBeenActive) enable();
  addEventListener('pointerdown',enable);
  addEventListener('keydown',enable);

  function strike(heavy){
    const t=audio.currentTime;
    const gain=audio.createGain(),clang=audio.createOscillator(),rumble=audio.createBufferSource();
    const filter=audio.createBiquadFilter();
    filter.type=heavy?'lowpass':'bandpass';
    filter.frequency.value=heavy?850:2450;
    filter.Q.value=heavy?.65:2.5;
    gain.gain.setValueAtTime(.0001,t);
    gain.gain.exponentialRampToValueAtTime(heavy?.12:.07,t+.012);
    gain.gain.exponentialRampToValueAtTime(.0001,t+.39);
    clang.type=heavy?'triangle':'sine';
    clang.frequency.setValueAtTime(heavy?123:740,t);
    clang.frequency.exponentialRampToValueAtTime(heavy?47:420,t+.17);
    rumble.buffer=noise;
    rumble.connect(filter).connect(gain);
    clang.connect(gain).connect(audio.destination);
    rumble.start();
    clang.start();
    clang.stop(t+.40);
    clang.onended=()=>gain.disconnect();
  }
  return {
    update(t){
      const step=t-last;
      frames=step>0&&step<.18?frames+1:0;
      if(frames>=3&&!document.hidden&&audio?.state==='running'){
        const impact=IMPACTS.findIndex(at=>last<at&&t>=at);
        if(impact>=0) strike(impact<2);
      }
      last=t;
    },
    dispose(){
      removeEventListener('pointerdown',enable);
      removeEventListener('keydown',enable);
      if(audio&&audio.state!=='closed') audio.close().catch(()=>{});
    }
  };
}
