import * as T from '../vendor/three/three.module.min.js';
import {TAU,ease,lathe,mesh,noiseGLSL,tube,v} from './hermit-route.js';

function metalMap(keep){
  const w=128,h=64,bytes=new Uint8Array(w*h*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const u=x/w,p=y/h,k=(x+y*w)*4;
    const window=Math.max(0,Math.cos(u*TAU*3+.4))**45*Math.sin(p*Math.PI)**1.7;
    const sky=Math.sin(p*Math.PI)**.72;
    const flame=Math.exp(-((u-.56)**2)*140-((p-.57)**2)*44);
    bytes[k]=35+sky*82+window*81+flame*54;
    bytes[k+1]=39+sky*82+window*85+flame*39;
    bytes[k+2]=73+sky*88+window*62+flame*23;
    bytes[k+3]=255;
  }
  const map=keep(new T.DataTexture(bytes,w,h,T.RGBAFormat));
  map.mapping=T.EquirectangularReflectionMapping;map.colorSpace=T.SRGBColorSpace;map.needsUpdate=true;
  return map;
}

function star(){
  const shape=new T.Shape();
  for(let i=0;i<12;i++){
    const a=TAU*i/12+Math.PI*.5,r=i%2===0?.688:.318;
    const x=Math.cos(a)*r,y=Math.sin(a)*r;
    if(i===0)shape.moveTo(x,y);else shape.lineTo(x,y);
  }
  shape.closePath();
  const g=new T.ExtrudeGeometry(shape,{depth:.115,bevelEnabled:true,bevelThickness:.063,bevelSize:.049,bevelSegments:2});
  g.translate(0,0,-.058);return g;
}

export function makeLantern(group,keep,uniforms){
  const body=new T.Group();group.add(body);
  const golds=[];
  const map=metalMap(keep);
  function metal(color,roughness,metalness,shine){
    const material=keep(new T.MeshStandardMaterial({color,roughness,metalness,
      envMap:map,envMapIntensity:1.55,emissive:shine,emissiveIntensity:.39,transparent:true}));
    golds.push(material);return material;
  }
  const brass=metal(0xbd8b45,.28,.74,0x9b4420);
  const dark=metal(0x584047,.50,.75,0x391d22);
  const burnish=metal(0xe4ac62,.38,.69,0xb5722b);
  const pale=metal(0xb69b87,.33,.79,0x8c4d2e);
  const {alpha,flame,t}=uniforms;

  const bottom=keep(lathe([[0,-1.34],[.51,-1.34],[.64,-1.25],[.82,-1.21],[.98,-1.04],[1.06,-.96],
    [1.035,-.87],[.99,-.80],[.93,-.75],[.91,-.61],[0,-.61]],6));
  const roof=keep(lathe([[0,.93],[.91,.93],[1.08,.96],[1.14,1.08],[1.085,1.14],[.92,1.19],[.77,1.32],
    [.65,1.49],[.53,1.63],[.42,1.67],[.30,1.75],[.27,1.91],[0,1.93]],6));
  mesh(body,bottom,brass).rotation.y=Math.PI/6;
  mesh(body,roof,brass).rotation.y=Math.PI/6;
  for(const [r,y,tube,mat] of [[1,-.89,.062,burnish],[.86,-1.1,.07,dark],[.66,-1.26,.051,pale],
      [1.045,1.02,.061,burnish],[.94,1.16,.045,dark],[.70,1.40,.065,pale],[.37,1.72,.05,burnish]]){
    const fascia=mesh(body,keep(new T.TorusGeometry(r,tube,8,6)),mat,0,y);
    fascia.rotation.x=Math.PI*.5;
  }
  const knob=keep(lathe([[0,1.86],[.28,1.86],[.28,1.95],[.20,2.01],[.16,2.13],[.24,2.23],[.16,2.31],[0,2.34]],30));
  mesh(body,knob,dark);
  mesh(body,keep(tube([[-.17,2.12,0],[-.43,2.31,0],[-.51,2.62,0],[-.25,2.87,.02],
    [.15,2.87,.02],[.46,2.64,.01],[.41,2.31,0],[.17,2.13,0]],.102,45,11)),burnish);
  const bolt=keep(new T.SphereGeometry(.156,13,9));
  const spine=keep(tube([[.89,-.77,0],[.914,-.25,0],[.90,.21,0],[.98,.61,0],[1.02,.99,0]],.068,19,9));
  const vine=keep(tube([[.98,-.78,0],[1.08,-.64,.18],[1.02,-.26,.165],
    [.99,-.06,.049],[.96,-.24,-.05],[.948,-.42,-.01]],.039,19,7));
  const rib=keep(tube([[1.052,1.085,0],[.903,1.24,0],[.71,1.42,0],[.56,1.68,0],[.30,1.76,0]],.053,17,7));
  const glass=new T.ShaderMaterial({
    uniforms,side:T.DoubleSide,transparent:true,depthWrite:false,
    vertexShader:`varying vec3 p,n,eye;void main(){
      p=position;n=normalMatrix*normal;vec4 view=modelViewMatrix*vec4(position,1.);eye=-view.xyz;gl_Position=projectionMatrix*view;
    }`,
    fragmentShader:noiseGLSL+String.raw`
      varying vec3 p,n,eye;uniform float alpha,flame,t;
      void main(){
        vec3 N=normalize(n),V=normalize(eye);
        float edge=pow(1.-abs(dot(N,V)),2.);
        float sheen=pow(max(0.,dot(reflect(-V,N),normalize(vec3(.69,.33,.64)))),5.);
        float cloud=fbm(vec2(p.x*3.1,p.y*3.9)+vec2(.08*t,0.));
        float amber=pow(max(0.,cos(p.y*1.6+p.x*.9)),3.)*.45*flame;
        vec3 tone=vec3(.11,.38,.47)*(edge*.90+.52*sheen)+vec3(.79,.40,.09)*amber;
        gl_FragColor=vec4(tone,alpha*(.07+edge*.60+sheen*.36+cloud*.085));
      }`
  });
  keep(glass);
  for(let i=0;i<6;i++){
    const a=i/6*TAU,b=a+TAU/6;
    const spoke=new T.Group();spoke.rotation.y=-a;body.add(spoke);
    mesh(spoke,spine,dark);mesh(spoke,vine,burnish);mesh(spoke,rib,pale);
    for(const [x,y] of [[.96,-.76],[1.03,1.025],[.91,.13]])mesh(spoke,bolt,burnish,x,y);
    const pane=new T.BufferGeometry();
    pane.setAttribute('position',new T.Float32BufferAttribute([
      Math.cos(a)*.885,-.77,Math.sin(a)*.885,Math.cos(b)*.885,-.77,Math.sin(b)*.885,
      Math.cos(a)*.993,.98,Math.sin(a)*.993,Math.cos(b)*.993,.98,Math.sin(b)*.993
    ],3));pane.setIndex([0,2,1,1,2,3]);pane.computeVertexNormals();
    const sheet=mesh(body,keep(pane),glass);sheet.renderOrder=5;
  }
  const wick=keep(new T.MeshStandardMaterial({
    color:0xffe6a1,emissive:0xffb747,emissiveIntensity:1.36,roughness:.26,transparent:true
  }));
  const emblem=mesh(body,keep(star()),wick,0,.12);emblem.renderOrder=2;
  const ring=mesh(body,keep(new T.TorusGeometry(.773,.025,7,48)),pale,0,.12,0);
  ring.renderOrder=3;
  const cinder=mesh(body,keep(new T.IcosahedronGeometry(.27,2)),wick,0,.117);

  const halo=mesh(group,keep(new T.PlaneGeometry(5.8,5.8)),keep(new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
    vertexShader:`varying vec2 p;void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float alpha,flame;varying vec2 p;void main(){
      float r=length(p-.5)*2.;
      gl_FragColor=vec4(1.,.51,.115,alpha*pow(max(0.,1.-r),3.42)*.46*flame);
    }`
  })));
  halo.renderOrder=8;
  const warm=new T.PointLight(0xffb86b,0,19,1.45);group.add(warm);
  const light=uniforms.lamp.value;
  return (time,opacity,camera)=>{
    const fade=1-ease(time,21.98,22.95);
    body.visible=opacity*fade>.005;halo.visible=body.visible;
    if(!body.visible){warm.intensity=0;return;}
    body.position.copy(light);
    body.rotation.set(.035*Math.cos(time*1.64),.33+.51*Math.sin(time*.78),.085*Math.sin(time*1.92));
    body.scale.setScalar(.78+.18*ease(time,9.20,10.22)+.12*ease(time,19.67,21.17));
    emblem.rotation.y=-body.rotation.y*.70;
    ring.rotation.y=emblem.rotation.y;
    cinder.rotation.set(time*.4,time*.7,time*.56);
    halo.position.copy(light);halo.quaternion.copy(camera.quaternion);
    halo.scale.setScalar(.75+flame.value*.38);
    warm.position.copy(light);warm.intensity=56*flame.value*opacity*fade;
    wick.emissiveIntensity=.61+flame.value*1.05;wick.opacity=opacity*fade;
    for(const material of golds){
      material.opacity=opacity*fade;material.depthWrite=opacity*fade>.47;
    }
  };
}
