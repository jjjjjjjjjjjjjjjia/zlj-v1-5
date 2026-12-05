'use strict';
const $=s=>document.querySelector(s), api=Circulation, canvas=$('#art'), ctx=canvas.getContext('2d',{willReadFrequently:true});
const params=new URLSearchParams(location.search);
const publicPhoto=params.has('s')?null:params.get('photo');
const previewNotice='You can preview edits here. Saving and sharing edited versions requires the online image version server.';
const original={brightness:100,contrast:100,saturation:100,clarity:0,temperature:0,tint:0,tone:'Original',opacity:100,pixelScale:100,resolution:100,noise:0,cropWidth:100,cropHeight:100,cropX:50,cropY:50,rotate:'0',marks:[]};
let state=structuredClone(original),past=[],future=[],version,source,busy=false,requestId,failedPayload,frame,zoom=100,stroke,baseline;
const ranges={}, fields={}, message=(text,error=false)=>{const status=$('#message');status.textContent=text;status.dataset.error=String(error)};
function changed(){return JSON.stringify(state)!==JSON.stringify(original);}
function controls(){
 $('#undo').disabled=busy||!past.length;$('#redo').disabled=busy||!future.length;
 $('#reset').disabled=busy||!changed();$('#save').disabled=busy||!version||!changed()||Boolean(publicPhoto);$('#resend').disabled=busy||!version||Boolean(publicPhoto&&changed());
 $('#resend').textContent=changed()&&!publicPhoto?'Save & share':'Share';
 $('#tools').disabled=busy||!version;$('#actor').disabled=busy||Boolean(publicPhoto);
}
function remember(previous){
 if(JSON.stringify(previous)===JSON.stringify(state))return;
 past.push(previous);if(past.length>70)past.shift();future=[];requestId=null;failedPayload=null;
 $('#share-links').replaceChildren();message(publicPhoto?previewNotice:'Unsaved changes');controls();
}
function restore(next){state=next;requestId=null;failedPayload=null;baseline=null;$('#share-links').replaceChildren();sync();render();controls();message(publicPhoto?previewNotice:changed()?'Unsaved changes':'');}
$('#undo').onclick=()=>{future.push(structuredClone(state));restore(past.pop());};
$('#redo').onclick=()=>{past.push(structuredClone(state));restore(future.pop());};
$('#reset').onclick=()=>{const previous=structuredClone(state);restore(structuredClone(original));remember(previous);};
function group(label){const panel=document.createElement('details'),heading=document.createElement('summary');heading.textContent=label;panel.open=label==='Adjust';panel.append(heading);$('#tools').append(panel);return panel;}
function field(parent,label,input){const l=document.createElement('label');l.append(label,input);input.setAttribute('aria-label',label);parent.append(l);return l;}
function slider(parent,key,label,min,max,initial){
 const input=document.createElement('input'),out=document.createElement('output');input.type='range';input.min=min;input.max=max;input.value=initial;
 const l=field(parent,label,input);l.insertBefore(out,input);out.value=initial;ranges[key]=[input,out];
 input.oninput=()=>{const v=Number(input.value);out.value=v;if(key==='zoom'){zoom=v;sizeView();return;}
  if(!baseline)baseline=structuredClone(state);state[key]=v;schedule();};
 input.onchange=()=>{if(baseline){remember(baseline);baseline=null;}};
}
function select(parent,key,label,values){
 const input=document.createElement('select');for(const value of values)input.add(new Option(value,value));
 field(parent,label,input);fields[key]=input;
 input.onchange=()=>{const old=structuredClone(state);state[key]=input.value;remember(old);schedule();};
}
const adj=group('Adjust');
for(const [key,low,high] of [['brightness',10,200],['contrast',10,200],['saturation',0,200],['clarity',-100,100],['temperature',-100,100],['tint',-100,100],['opacity',0,100]])slider(adj,key,key[0].toUpperCase()+key.slice(1),low,high,original[key]);
select(adj,'tone','Tone',['Original','Teal','Light green','Monochrome','Sepia']);
const pixels=group('Pixels');for(const [key,label,min,max] of [['pixelScale','Pixel scale (%)',1,100],['resolution','Resolution (%)',1,100],['noise','Noise',0,100]])slider(pixels,key,label,min,max,original[key]);
const crop=group('Crop');for(const [key,label,min,max] of [['zoom','View zoom (%)',25,300],['cropWidth','Crop width (%)',1,100],['cropHeight','Crop height (%)',1,100],['cropX','Horizontal position',0,100],['cropY','Vertical position',0,100]])slider(crop,key,label,min,max,key==='zoom'?100:original[key]);
select(crop,'rotate','Rotate (degrees)',['0','90','180','270']);
const annotate=group('Annotate'), mode=document.createElement('select');
for(const v of ['Freehand','Text','Eraser'])mode.add(new Option(v));field(annotate,'Tool',mode);
const colour=document.createElement('input');colour.type='color';colour.value='#ffffff';field(annotate,'Colour',colour);
const width=document.createElement('input');width.type='number';width.min=1;width.max=200;width.value=5;field(annotate,'Stroke width (px)',width);
const text=document.createElement('input');text.maxLength=300;text.placeholder='Click image to place';field(annotate,'Text',text);
function sync(){for(const [k,[i,o]] of Object.entries(ranges)){i.value=o.value=k==='zoom'?zoom:state[k];}for(const [k,i] of Object.entries(fields))i.value=state[k];}
function makeCanvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
function sizeView(){if(!source)return;const stage=$('.stage');const scale=Math.min(stage.clientWidth/canvas.width,stage.clientHeight/canvas.height)*zoom/100;canvas.style.width=canvas.width*scale+'px';canvas.style.height=canvas.height*scale+'px';}
new ResizeObserver(sizeView).observe($('.stage'));
function schedule(){cancelAnimationFrame(frame);frame=requestAnimationFrame(render);}
function render(){
 if(!source)return;
 const s=state,W=source.naturalWidth,H=source.naturalHeight;
 const cw=Math.max(1,Math.round(W*s.cropWidth/100)),ch=Math.max(1,Math.round(H*s.cropHeight/100));
 const w=Math.max(1,Math.round(cw*s.resolution/100)),h=Math.max(1,Math.round(ch*s.resolution/100));
 const sample=makeCanvas(Math.max(1,Math.round(w*s.pixelScale/100)),Math.max(1,Math.round(h*s.pixelScale/100)));
 sample.getContext('2d').drawImage(source,(W-cw)*s.cropX/100,(H-ch)*s.cropY/100,cw,ch,0,0,sample.width,sample.height);
 const angle=Number(s.rotate);canvas.width=angle%180?h:w;canvas.height=angle%180?w:h;
 ctx.save();ctx.translate(canvas.width/2,canvas.height/2);ctx.rotate(angle*Math.PI/180);
 const tone={Original:'',Teal:'sepia(.28) hue-rotate(139deg)','Light green':'sepia(.24) hue-rotate(53deg) brightness(1.06)',Monochrome:'grayscale(1)',Sepia:'sepia(1)'}[s.tone];
 ctx.filter=[s.clarity<0?'blur('+(-s.clarity/35)+'px)':'',tone,'saturate('+s.saturation+'%)','brightness('+s.brightness+'%)','contrast('+s.contrast+'%)'].filter(Boolean).join(' ');
 ctx.globalAlpha=s.opacity/100;ctx.imageSmoothingEnabled=s.pixelScale===100;ctx.drawImage(sample,-w/2,-h/2,w,h);ctx.restore();
 if(s.temperature||s.tint||s.clarity>0||s.noise){
  const data=ctx.getImageData(0,0,canvas.width,canvas.height),a=data.data,b=s.clarity>0?a.slice():null;
  const gain=[1+s.temperature*.002+s.tint*.0009,1-s.tint*.002,1-s.temperature*.0022+s.tint*.001];
  let seed=17;const stride=canvas.width*4;
  for(let i=0;i<a.length;i+=4){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const n=(seed/4294967296-.5)*s.noise;
   for(let c=0;c<3;c++){const j=i+c;let v=a[j];
    if(b&&i>=stride&&i<a.length-stride&&i%stride>0&&i%stride<stride-4)v+=(4*v-b[j-4]-b[j+4]-b[j-stride]-b[j+stride])*s.clarity/160;
    a[j]=v*gain[c]+n;
   }
  }ctx.putImageData(data,0,0);
 }
 if(s.marks.length){const layer=makeCanvas(canvas.width,canvas.height),pen=layer.getContext('2d');
  for(const mark of s.marks){pen.globalCompositeOperation=mark.tool==='Eraser'?'destination-out':'source-over';pen.fillStyle=pen.strokeStyle=mark.colour;pen.lineWidth=mark.width;pen.lineCap=pen.lineJoin='round';
   const points=mark.points.map(([x,y])=>[x*canvas.width,y*canvas.height]);const [x,y]=points[0];
   if(mark.tool==='Text'){pen.font=Math.max(14,mark.width*4)+'px Arial';pen.fillText(mark.text,x,y);}
   else{pen.beginPath();pen.arc(x,y,mark.width/2,0,Math.PI*2);pen.fill();pen.beginPath();pen.moveTo(x,y);for(const point of points.slice(1))pen.lineTo(...point);pen.stroke();}
  }ctx.drawImage(layer,0,0);
 }
 sizeView();
}
function point(e){const r=canvas.getBoundingClientRect();return [(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height];}
canvas.onpointerdown=e=>{if(busy||!annotate.open||!version||e.button!==0)return;
 if(mode.value==='Text'&&!text.value.trim()){text.focus();return;}
 const old=structuredClone(state),mark={tool:mode.value,colour:colour.value,width:Math.min(200,Math.max(1,Number(width.value)||1)),points:[point(e)]};
 if(mode.value==='Text')mark.text=text.value;
 state.marks.push(mark);stroke={old,mark};canvas.setPointerCapture(e.pointerId);schedule();
};
canvas.onpointermove=e=>{if(stroke&&stroke.mark.tool!=='Text'){stroke.mark.points.push(point(e));schedule();}};
canvas.onpointerup=canvas.onpointercancel=()=>{if(stroke){remember(stroke.old);stroke=null;}};
function image(src){return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(Error('Image could not be loaded.'));im.src=src;});}
function info(){document.querySelector('h1').textContent=version.title;$('#version').textContent=(version.number?'V'+String(version.number).padStart(2,'0'):'Original')+' · '+version.outputDimensions.width+' × '+version.outputDimensions.height+' px';}
async function save(){
 if(!changed())return;
 const actor=$('#actor').value.trim();if(!actor)throw Error('Enter a contributor name.');
 render();requestId ||= crypto.randomUUID();
 failedPayload ||= {rootPhotoId:version.rootPhotoId,parentVersionId:version.versionId,requestId,contributor:actor,operations:Object.fromEntries(Object.entries(state).filter(([k,v])=>JSON.stringify(v)!==JSON.stringify(original[k]))),image:canvas.toDataURL('image/png').split(',')[1]};
 const next=await api.save(failedPayload),im=await image(next.imagePath);
 const url=await api.share(next);history.replaceState(null,'',url);
 version=next;source=im;state=structuredClone(original);past=[];future=[];requestId=null;failedPayload=null;info();sync();render();message('Saved '+$('#version').textContent.split(' · ')[0]);return url;
}
async function act(resend){if(busy)return;busy=true;controls();message(changed()?'Saving…':'Preparing link…');
 try{
  if(publicPhoto){
   if(resend&&!changed())api.shareLinks($('#share-links'),location.href);
   message(previewNotice);
   return;
  }
  const savedUrl=await save();if(resend){api.shareLinks($('#share-links'),savedUrl||await api.share(version));message('Share this version');}}
 catch(e){message(e.message,true);}finally{busy=false;controls();}}
$('#save').onclick=()=>act(false);$('#resend').onclick=()=>act(true);
(async()=>{
 controls();
 try{
  if(publicPhoto){
   const catalog=await RecordArchive.catalogPhotos();
   const photo=catalog.find(item=>item.id===publicPhoto);
   if(!photo?.src)throw Error('This public image could not be found.');
   source=await image(photo.src);
   version={title:photo.title,number:0,outputDimensions:{width:source.naturalWidth,height:source.naturalHeight}};
  }else{
   version=await api.received(params.get('s'));
   source=await image(version.imagePath);
  }
  info();render();message(publicPhoto?previewNotice:'');
 }catch(e){version=null;message(e.message,true);}
 controls();
})();
