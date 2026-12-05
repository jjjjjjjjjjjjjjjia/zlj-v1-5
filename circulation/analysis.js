window.VersionAnalysis=(()=>{
 const cache=new Map(),fmt=(n,d=1)=>Number(n.toFixed(d)).toLocaleString('en-US');
 function coverage(v){
  const marks=v.operations?.marks||[];
  if(!marks.length)return 0;
  const {width:w,height:h}=v.outputDimensions,scale=Math.min(1,512/Math.max(w,h));
  const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w*scale));c.height=Math.max(1,Math.round(h*scale));
  const ctx=c.getContext('2d');ctx.scale(c.width/w,c.height/h);
  for(const m of marks){
   const points=m.points.map(([x,y])=>[x*w,y*h]);if(!points.length)continue;
   ctx.globalCompositeOperation=m.tool==='Eraser'?'destination-out':'source-over';
   ctx.lineCap=ctx.lineJoin='round';ctx.lineWidth=m.width;
   const [x,y]=points[0];
   if(m.tool==='Text'){ctx.font=Math.max(14,m.width*4)+'px Arial';ctx.fillText(m.text,x,y);}
   else{ctx.beginPath();ctx.arc(x,y,m.width/2,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.moveTo(x,y);for(const pt of points.slice(1))ctx.lineTo(...pt);ctx.stroke();}
  }
  const data=ctx.getImageData(0,0,c.width,c.height).data;let a=0;for(let i=3;i<data.length;i+=4)a+=data[i];return 100*a/(255*c.width*c.height);
 }
 async function measure(v){
  const im=new Image();im.src=v.thumbnailPath;await im.decode();const c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;
  const ctx=c.getContext('2d');ctx.drawImage(im,0,0);const data=ctx.getImageData(0,0,c.width,c.height).data;
  let weight=0,sum=0,squares=0,sat=0;const hist=Array.from({length:3},()=>[0,0,0,0]);
  for(let i=0;i<data.length;i+=4){
   const [r,g,b]=[data[i],data[i+1],data[i+2]],a=data[i+3]/255,y=.2126*r+.7152*g+.0722*b,max=Math.max(r,g,b);
   weight+=a;sum+=a*y;squares+=a*y*y;sat+=a*(max?(max-Math.min(r,g,b))/max:0);
   [r,g,b].forEach((channel,k)=>hist[k][channel>>6]+=a);
  }
  return {mean:weight?sum/weight:null,contrast:weight?Math.sqrt(Math.max(0,squares/weight-(sum/weight)**2)):null,saturation:weight?100*sat/weight:null,hist:hist.map(bins=>bins.map(x=>weight?fmt(100*x/weight,0):'—').join(' / ')),coverage:coverage(v)};
 }
 function get(v){const key=v.versionId||v.imagePath;if(!cache.has(key)){const job=measure(v).catch(e=>{cache.delete(key);throw e});cache.set(key,job);if(cache.size>128)cache.delete(cache.keys().next().value);}return cache.get(key);}
 function appendRow(dl,label,value){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=value;dl.append(dt,dd);}
 async function render(target,ref,v){
  const dl=document.createElement('dl');const [a,b]=await Promise.all([get(ref),get(v)]);
  const pixels=r=>r.outputDimensions.width*r.outputDimensions.height;
  if(pixels(ref)>0&&pixels(v)>0)appendRow(dl,'Output pixels',fmt(pixels(ref),0)+' → '+fmt(pixels(v),0)+' ('+fmt(100*pixels(v)/pixels(ref))+'% of reference)');
  const val=(m,k)=>m[k]===null?'—':fmt(m[k]);
  for(const [key,label] of [['mean','Mean luma / 255'],['contrast','Luma standard deviation'],['saturation','Mean HSV saturation (%)'],['coverage','New annotation layer (%)']])appendRow(dl,label,val(a,key)+' → '+val(b,key));
  ['Red','Green','Blue'].forEach((label,i)=>appendRow(dl,label+' bins (%)',a.hist[i]+' → '+b.hist[i]));
  target.replaceChildren(dl);const note=document.createElement('p');note.textContent='Whole-thumbnail statistics, weighted by opacity. RGB bins: 0–63, 64–127, 128–191, 192–255. Annotation coverage estimates the new layer after erasing.';target.append(note);
 }
 return {render};
})();
