// Reusable paper flight/bend for future arcana; the unique wheel story stays separate.
const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
const ramp=(t,a,b)=>smooth((t-a)/(b-a));
export function animatePaper(card,paperGeo,base,t,narrow){
      const p=ramp(t,2,4.9), flip=ramp(t,5,6.25),zoom=ramp(t,6.2,7.9);
      card.position.set(-9*(1-p)+Math.sin(p*Math.PI)*1.5,Math.sin(p*Math.PI)*2.1+Math.sin(p*Math.PI*2)*(1-p)*.4,Math.sin(p*Math.PI)*1.3+zoom*1.8);
      card.rotation.set(Math.sin((1-p)*3)*.65,Math.PI*(1-flip)+Math.sin(p*Math.PI)*.7,-.9*(1-p)+Math.sin(p*Math.PI*2)*.34);
      card.scale.setScalar((narrow?.95:1.04)*(1+zoom*.28));
      const amp=(1-p)*.70+.06+Math.sin(flip*Math.PI)*.3;
      const a=paperGeo.attributes.position.array;
      for(let i=0;i<a.length;i+=3){const x=base[i],y=base[i+1];a[i+2]=Math.sin(x*1.5+t*4)*amp+Math.sin(y*2+t*6)*amp*.25*(Math.abs(x)/1.77);}
      paperGeo.attributes.position.needsUpdate=true;paperGeo.computeVertexNormals();

}
