window.ArchiveTimeline=(()=>{
 const api=Circulation,$=s=>document.querySelector(s),viewer=$('#photo-viewer'),panel=$('#timeline'),links=$('#record-links');
 const el=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n;};
 let photo,rows=[],trigger,selected,epoch=0,scale=1,signature='',poll=0;
 const name=v=>v.number?'V'+String(v.number).padStart(2,'0'):'Original';
 function original(){return rows[0]||{rootPhotoId:photo.id,versionId:null,number:0,title:photo.title,imagePath:displayPhoto(photo,"preview"),thumbnailPath:displayPhoto(photo,"thumb"),outputDimensions:photo.imported||{}};}
 async function rootRecord(p){
  const cached=(await api.timeline(p.id))[0];if(cached)return cached;
  if(!p.src)throw Error('Attach an image before sharing this record.');
  const img=new Image();img.crossOrigin='anonymous';img.src=p.src;await img.decode();
  const c=el('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;c.getContext('2d').drawImage(img,0,0);
  return api.root({rootPhotoId:p.id,title:p.title,image:c.toDataURL('image/png').split(',')[1]});
 }
 async function share(v){
  const id=epoch,p=photo;
  try{links.textContent='Preparing link…';
   if(location.hostname.endsWith('.github.io')){
    if(v?.number)throw Error('Sharing an edited version requires the online image version server.');
    const catalog=await RecordArchive.catalogPhotos();
    if(!catalog.some(item=>item.id===p.id))throw Error('This image is stored in your browser. Sharing it requires the online image version server.');
    if(id!==epoch)return;
    const url=new URL('share.html',location.href);
    url.searchParams.set('photo',p.id);
    api.shareLinks(links,url.href);
    links.firstChild.before(el('span','Public original image'));
    return;
   }
   const record=v?.versionId?v:await rootRecord(p);const url=await api.share(record);
   if(id===epoch){await refresh();if(id===epoch)api.shareLinks(links,url);}}
  catch(e){if(id===epoch)links.textContent=e.message;}
 }
 let contributor="",scope="Ancestry",pendingVersion=new URLSearchParams(location.search).get("version");
 let observer,fitActive=true,offset=[0,0];
 function closeTree(){observer?.disconnect();viewer.classList.remove('timeline-open');panel.hidden=true;links.replaceChildren();$('#record-share').hidden=false;}
 async function refresh(force=false){
  if(!photo)return;const token=epoch,seq=++poll;
  try{const next=await api.timeline(photo.id);if(token!==epoch||seq!==poll)return;
   rows=next;if(pendingVersion && panel.hidden && rows.some(v=>v.versionId===pendingVersion)){selected=pendingVersion;pendingVersion=null;viewer.classList.add("timeline-open");panel.hidden=false;$("#record-share").hidden=true;force=true;}trigger.textContent='Timeline · '+(Math.max(0,rows.length-1))+' versions';
   const key=rows.map(v=>v.versionId).join('|');
   if(!panel.hidden&&(force||key!==signature))draw();signature=key;
  }catch(e){if(token===epoch){trigger.textContent='Timeline';if(!panel.hidden&&!rows.length){signature=null;panel.textContent=e.message;}}}
 }
 function bind(p,root){
  ++epoch;contributor="";scope="Ancestry";photo=p;rows=[];selected=null;signature='';closeTree();
  trigger=el('button','Timeline');trigger.className='timeline-trigger';
  const circulation=el('a','Image Circulation');
  circulation.href='index-of-class.html?'+new URLSearchParams({photo:p.id});
  const actions=el('div');actions.className='record-actions';
  actions.append(trigger,circulation);root.append(actions);
  trigger.onclick=()=>{selected=null;scale=1;fitActive=true;viewer.classList.add('timeline-open');panel.hidden=false;links.replaceChildren();$('#record-share').hidden=true;draw();panel.querySelector('header button').focus();refresh();};
  $('#record-share').onclick=()=>share(null);refresh();
 }
 function button(text,action,label){const b=el('button',text);b.type='button';b.onclick=action;if(label)b.setAttribute('aria-label',label);return b;}
 function markLabels(marks){
  return [...new Set(marks.map(mark=>mark.tool==='Text'?'Text · “'+mark.text+'”':mark.tool))];
 }
 function image(v){const im=el('img');if(v.imagePath)im.src=v.imagePath;im.alt=name(v);return im;}
 // Replay only recorded geometry so both sides of a wipe share a coordinate system.
 async function aligned(reference,steps){
  let surface=image(reference);await surface.decode();
  for(const step of steps){
   const s=step.operations,{width,height}=step.outputDimensions;
   const w=surface.naturalWidth||surface.width,h=surface.naturalHeight||surface.height;
   const cw=Math.max(1,Math.round(w*(s.cropWidth??100)/100)),ch=Math.max(1,Math.round(h*(s.cropHeight??100)/100));
   const canvas=el('canvas');canvas.width=width;canvas.height=height;
   const ctx=canvas.getContext('2d'),angle=Number(s.rotate||0);
   ctx.translate(width/2,height/2);ctx.rotate(angle*Math.PI/180);
   const dw=angle%180?height:width,dh=angle%180?width:height;
   ctx.drawImage(surface,(w-cw)*(s.cropX??50)/100,(h-ch)*(s.cropY??50)/100,cw,ch,-dw/2,-dh/2,dw,dh);
   surface=canvas;
  }
  return surface;
 }
 function draw(){
  observer?.disconnect();panel.replaceChildren();
  const nodes=rows.length?rows:[original()],root=nodes[0],byId=new Map(nodes.map(n=>[n.versionId,n])),xy=new Map();
  const children=new Map();
  for(const n of nodes.slice(1)){if(!children.has(n.parentVersionId))children.set(n.parentVersionId,[]);children.get(n.parentVersionId).push(n);}
  function ancestry(n){
   const path=[],seen=new Set();
   while(n&&!seen.has(n.versionId)){path.push(n);seen.add(n.versionId);n=byId.get(n.parentVersionId);}
   return path.reverse();
  }
  let leaf=0,depth=0;
  function place(n,d){const ys=(children.get(n.versionId)||[]).map(k=>place(k,d+1));const y=ys.length?(ys[0]+ys.at(-1))/2:leaf++;depth=Math.max(depth,d);xy.set(n.versionId,[d*150,y*110]);return y;}
  place(root,0);
  const header=el('header'),title=el('h2','Timeline'),number=el('span',$('#photo-id').textContent);
  header.append(title,number,button('Back to record',()=>{closeTree();trigger.focus();}),button('×',()=>viewer.close(),'Close timeline'));
  const network=el('section');network.className='genealogy';const viewport=el('div');viewport.className='network-view';const tree=el('div');tree.className='tree';viewport.append(tree);
  const controls=el('div');controls.className='zoom-controls';const percent=el('output');
  const W=depth*150+108,H=(leaf-1)*110+90;
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('width',W);svg.setAttribute('height',H);tree.append(svg);
  function transform(){tree.style.transform='translate('+offset[0]+'px,'+offset[1]+'px) scale('+scale+')';percent.value=Math.round(scale*100)+'%';}
  function fit(){fitActive=true;scale=Math.min(1,(viewport.clientWidth-32)/W,(viewport.clientHeight-32)/H);offset=[(viewport.clientWidth-W*scale)/2,(viewport.clientHeight-H*scale)/2];transform();}
  function zoom(f){const old=scale;fitActive=false;scale=Math.max(Math.min(.1,(viewport.clientWidth-32)/W,(viewport.clientHeight-32)/H),Math.min(3,scale*f));offset=offset.map((x,i)=>{const center=(i?viewport.clientHeight:viewport.clientWidth)/2;return center+(x-center)*scale/old;});transform();}
  controls.append(button('−',()=>zoom(1/1.25),'Zoom out'),percent,button('+',()=>zoom(1.25),'Zoom in'),button('Fit View',fit));const filters=el('div');filters.className='history-filters';
  const author=el('select'),focus=el('select');
  author.setAttribute('aria-label','Contributor filter');focus.setAttribute('aria-label','Path highlight');
  author.add(new Option('All contributors',''));const counts=new Map();
  for(const v of nodes.slice(1))counts.set(v.contributor,(counts.get(v.contributor)||0)+1);
  for(const [actor,count] of counts)author.add(new Option(actor+' · '+count,actor));
  author.value=contributor;for(const text of ['Ancestry','Descendants','All branches'])focus.add(new Option(text));focus.value=scope;
  function highlight(){
   const n=byId.get(selected)||root;const path=new Set(ancestry(n).map(v=>v.versionId));
   if(scope==='Descendants'){path.clear();const stack=[n];while(stack.length){const v=stack.pop();path.add(v.versionId);stack.push(...(children.get(v.versionId)||[]));}}
   for(const item of tree.querySelectorAll('[data-id]')){
    const v=byId.get(item.dataset.id)||root;
    const muted=contributor ? v.contributor!==contributor||!v.number : scope!=='All branches'&&!path.has(v.versionId);
    item.classList.toggle('muted',muted);if(item.tagName.toLowerCase()==='path')item.classList.toggle('traced',!muted&&path.has(v.parentVersionId));
   }
  }
  author.onchange=()=>{contributor=author.value;highlight();};focus.onchange=()=>{scope=focus.value;contributor='';author.value='';highlight();};
  filters.append(author,focus);network.append(filters,viewport,controls);
  const info=el('section');info.className='version-info';panel.append(header,network,info);
  let drag;viewport.onpointerdown=e=>{if(e.target.closest('button')||e.button!==0)return;drag=[e.clientX-offset[0],e.clientY-offset[1]];viewport.setPointerCapture(e.pointerId);};viewport.onpointermove=e=>{if(drag){fitActive=false;offset=[e.clientX-drag[0],e.clientY-drag[1]];transform();}};viewport.onlostpointercapture=()=>drag=null;
  function select(n){
   selected=n.versionId;links.replaceChildren();for(const b of tree.querySelectorAll('button'))b.setAttribute('aria-pressed',b.dataset.id===(selected||''));
   highlight();const path=ancestry(n);
   const top=el('div');top.className='viewer-top';top.append(el('h3',name(n)),button('Share',()=>share(n),'Share '+name(n)));
   const tabs=el('div'),stage=el('div'),meta=el('div');tabs.className='view-tabs';stage.className='image-stage';meta.className='version-meta';
   info.replaceChildren(top,tabs,stage,meta);
   const parent=byId.get(n.parentVersionId),compareTo=el('select');compareTo.setAttribute('aria-label','Compare with');
   for(const v of nodes.filter(v=>v!==n))compareTo.add(new Option(v===root?'Original':v===parent?'Parent · '+name(v):name(v),v.versionId));
   const modes=n.number?['Modified','Original','Parent','Compare']:nodes.length>1?['Original','Compare']:['Original'];
   const layout=el('select');layout.setAttribute('aria-label','Comparison layout');for(const s of ['Side by side','Slider','Single reference'])layout.add(new Option(s));
   const analysis=el('details'),analysisBody=el('div'),referenceInfo=el('div');analysis.className='analysis';analysis.append(el('summary','Image analysis'),analysisBody);
   let reference=parent||root;
   function analyze(){analysisBody.replaceChildren();if(!analysis.open)return;const slot=el('div');slot.textContent='Measuring…';
    analysisBody.append(el('p',name(reference)+' → '+name(n)),slot);
    const otherPath=ancestry(reference),common=path.filter(v=>otherPath.includes(v)).at(-1);
    for(const branch of [otherPath,path]){
     const steps=branch.slice(branch.indexOf(common)+1);if(!steps.length)continue;
     const details=el('details');details.append(el('summary','Recorded edits to '+name(branch.at(-1))));
     for(const v of steps){const row=el('p');row.append(el('strong',name(v)+' · '));
      row.append(Object.entries(v.operations||{}).map(([key,value])=>key==='marks'?markLabels(value).join(', '):key+' '+value).join(' · '));details.append(row);}
     analysisBody.append(details);
    }
    VersionAnalysis.render(slot,reference,n).catch(()=>slot.textContent='Image measurements unavailable.');}
   analysis.ontoggle=analyze;
   function detailsFor(v){return [name(v),v.contributor,v.createdAt&&new Date(v.createdAt).toLocaleString(),v.outputDimensions.width+' × '+v.outputDimensions.height+' px'].filter(Boolean).join(' · ');}
   async function display(mode){
    const comparing=mode==='Compare';
    for(const b of tabs.querySelectorAll('button'))b.setAttribute('aria-pressed',b.textContent===mode);
    compareTo.hidden=layout.hidden=!comparing;stage.replaceChildren();stage.classList.remove('paired');referenceInfo.replaceChildren();
    reference=comparing?byId.get(compareTo.value):mode==='Original'?root:parent||root;analyze();
    if(!comparing){stage.append(image(mode==='Original'?root:mode==='Parent'?parent:n));return;}
    const ref=reference,otherPath=ancestry(ref),common=path.filter(v=>otherPath.includes(v)).at(-1);
    const refBranch=otherPath.slice(otherPath.indexOf(common)+1),steps=path.slice(path.indexOf(common)+1);
    const geometry=v=>{const s=v.operations;return (s.cropWidth??100)!==100||(s.cropHeight??100)!==100||Number(s.rotate||0)%360!==0;};
    const comparable=ref===common||![...refBranch,...steps].some(geometry);
    layout.options[1].disabled=!comparable;if(!comparable&&layout.value==='Slider')layout.value='Side by side';
    referenceInfo.append(el('p',detailsFor(ref)+' · Common ancestor: '+name(common)));
    const refOps=el('details');refOps.append(el('summary','Reference operations'),el('pre',JSON.stringify(ref.operations||{},null,2)));referenceInfo.append(refOps);
    if(layout.value==='Single reference'){stage.append(image(ref));return;}
    if(layout.value==='Side by side'){stage.classList.add('paired');for(const v of [ref,n]){const f=el('figure');f.append(image(v),el('figcaption',name(v)));stage.append(f);}return;}
    const base=image(n),layer=el('div'),line=el('div'),slider=el('input');
    layer.className='wipe-layer';line.className='wipe-line';slider.className='wipe-control';slider.type='range';slider.min=0;slider.max=100;slider.value=50;slider.setAttribute('aria-label','Comparison divider');
    stage.append(base,layer,line,slider);const update=()=>stage.style.setProperty('--split',slider.value+'%');slider.oninput=update;update();
    try{layer.append(await aligned(ref,ref===common?steps:[]));}catch{if(layer.isConnected)stage.textContent='Comparison image unavailable.';}
   }
   for(const mode of modes)tabs.append(button(mode,()=>display(mode)));tabs.append(compareTo,layout);layout.onchange=()=>display("Compare");compareTo.onchange=()=>display('Compare');display(modes[0]);
   const facts=el('dl');for(const [k,v] of [['Contributor',n.contributor],['Date',n.createdAt&&new Date(n.createdAt).toLocaleString()],['Resolution',n.outputDimensions?.width&&n.outputDimensions.width+' × '+n.outputDimensions.height+' px']]){if(v)facts.append(el('dt',k),el('dd',v));}
   const interventions=el('div');interventions.append(el('h4','Interventions'));
   const labels={pixelScale:'Pixel scale',cropWidth:'Crop width',cropHeight:'Crop height',cropX:'Horizontal position',cropY:'Vertical position',rotate:'Rotation'};
   const list=el('ul');for(const [k,v] of Object.entries(n.operations||{})){
    if(k==='marks'){for(const label of markLabels(v))list.append(el('li',label));}
    else list.append(el('li',(labels[k]||k[0].toUpperCase()+k.slice(1))+' · '+v+(['brightness','contrast','resolution','cropWidth','cropHeight','cropX','cropY','opacity','pixelScale','saturation'].includes(k)?'%':k==='rotate'?'°':'')));
   }
   interventions.append(list.children.length?list:el('p','Original image'));
   if(n.number){const d=el('details');d.append(el('summary','Operation details'),el('pre',JSON.stringify(n.operations,null,2)));interventions.append(d);}
   const actor=facts.querySelector('dd');
   if(actor&&n.number){const filter=button(n.contributor,()=>{author.value=n.contributor;author.onchange();},'Highlight contributor '+n.contributor);filter.title='Self-reported contributor';actor.replaceChildren(filter);}
   const provenance=el('details');provenance.className='provenance';provenance.append(el('summary','Provenance'));
   const trail=el('div');for(const v of path)trail.append(button(name(v),()=>select(v)));provenance.append(trail);
   const lineage=el('dl');for(const [label,value] of [['Original image',photo.title],['Archive ID',photo.id],['Version ID',n.versionId||'Original archive record'],['Parent',parent?name(parent)+' · '+parent.versionId:'—'],['Generation depth',path.length-1]])lineage.append(el('dt',label),el('dd',String(value)));provenance.append(lineage);
   meta.append(facts,interventions);info.append(referenceInfo,provenance,analysis);
  }
  for(const n of nodes){const [x,y]=xy.get(n.versionId);if(n.parentVersionId){const [px,py]=xy.get(n.parentVersionId),p=document.createElementNS(svg.namespaceURI,'path'),mid=(px+108+x)/2;p.setAttribute('d',`M${px+108},${py+45} C${mid},${py+45} ${mid},${y+45} ${x},${y+45}`);p.dataset.id=n.versionId;svg.append(p);}
   const b=button('',()=>select(n),name(n)),im=el('img');im.alt='';im.decoding='async';if(n.thumbnailPath)im.src=n.thumbnailPath;b.append(im,el('span',name(n)));b.dataset.id=n.versionId||'';b.style.left=x+'px';b.style.top=y+'px';tree.append(b);}
  observer=new ResizeObserver(()=>{if(fitActive)fit();else transform();});observer.observe(viewport);if(fitActive)fit();else transform();select(byId.get(selected)||root);
 }
 api.watchTimeline(()=>viewer.open&&photo?.id,refresh);
 viewer.addEventListener('close',()=>{epoch++;closeTree();photo=null;});
 return {bind};
})();
