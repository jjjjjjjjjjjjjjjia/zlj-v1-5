const $=s=>document.querySelector(s),grid=$('.grid'),viewer=$('#photo-viewer');let basePublic=[],publicPhotos=[],photos=[],visible=[],current=0,filter=new URLSearchParams(location.search).get('collection')==='sky'?'Sky':'All',database;const objectUrls=[];
const storageChannel=typeof BroadcastChannel==="function"?new BroadcastChannel("image-class-personal"):null;
let refreshTail=Promise.resolve(), catalogReady=false, refreshOnClose=false, storageFailed=false;
const node=(tag,text,cls)=>{const x=document.createElement(tag);if(text)x.textContent=text;if(cls)x.className=cls;return x};
function safeURL(value){if(!value)return '';const u=new URL(value);if(!['http:','https:'].includes(u.protocol))throw Error('Use an http or https URL.');return u.href}
function status(text){$('#library-status').textContent=text}
async function save(item){
 await RecordArchive.put(item);
 storageChannel?.postMessage("changed");
}
function refresh(){const pending=refreshTail.then(readLibrary);refreshTail=pending.catch(()=>{});return pending;}
async function readLibrary(){
 try{database=await RecordArchive.db();libraryRecords=await RecordArchive.records();if(storageFailed)status('');storageFailed=false;}catch{storageFailed=true;database=null;status('Saved uploads could not be read. Return to this tab to retry.');}
 objectUrls.splice(0).forEach(u=>URL.revokeObjectURL(u));const overrides=new Map(libraryRecords.filter(p=>p.kind==='public-override').map(p=>[p.photoId,p]));publicPhotos=basePublic.filter(p=>!overrides.get(p.id)?.deleted).map(p=>({...p,...overrides.get(p.id)?.patch,initialPixels:p.initialPixels||p.imported,originalSource:p.source}));const personal=await RecordArchive.personalPhotos(libraryRecords,publicPhotos.length);for(const p of personal)if(p.blob){p.src=URL.createObjectURL(p.blob);objectUrls.push(p.src)}for(const p of publicPhotos)if(p.blob){p.src=URL.createObjectURL(p.blob);objectUrls.push(p.src)}photos=RecordArchive.assemblePhotos(publicPhotos,personal);buildFilters();render();updateTrash();
}
function buildFilters() {
 const subjects = ['All','Architecture','Housing','Portraits','Street life',
  ...['Landscape','Maritime','Rain'].filter(category => photos.some(p => p.categoryEn === category)), 'Sky'];
 const groups = [[subjects,'Subjects'], [['My uploads','Web links'],'Personal archive']];
 if (!groups.some(([names]) => names.includes(filter))) filter = 'All';
 const filters = $('.filters');
 filters.replaceChildren(...groups.map(([names,label]) => {
  const group = node('div',null,'filter-group');
  group.setAttribute('role','group');
  group.setAttribute('aria-label',label);
  for (const name of names) {
   const button = node('button',name);
   button.classList.toggle('active',name === filter);
   button.setAttribute('aria-pressed',name === filter);
   button.onclick = () => {
    filter = name;
    if (name === 'My uploads') $('#search').value = '';
    for (const item of filters.querySelectorAll('button')) {
     item.classList.toggle('active',item === button);
     item.setAttribute('aria-pressed',item === button);
    }
    render();
   };
   group.append(button);
  }
  return group;
 }));
}
function matchesFilter(photo) {
 if (filter === 'All') return true;
 if (filter === 'My uploads') return photo.kind === 'local';
 if (filter === 'Web links') return photo.kind === 'web';
 return photo.categoryEn === filter || photo.tagsEn.some(tag => tag.toLowerCase() === filter.toLowerCase());
}
const layouts=['editorial','museum','contact','portfolio'];
const layoutSelect=$('#archive-layout');
let savedLayout;
try{savedLayout=localStorage.getItem('visual-first-gallery-layout')}catch{}
layoutSelect.value=layouts.includes(savedLayout)?savedLayout:layouts[0];
document.body.dataset.archiveLayout=layoutSelect.value;
layoutSelect.onchange=()=>{
 document.body.dataset.archiveLayout=layoutSelect.value;
 try{localStorage.setItem('visual-first-gallery-layout',layoutSelect.value)}catch{}
};
function render(){
 const q=$('#search').value.trim().toLowerCase();
 visible=photos.filter(p=>matchesFilter(p)&&[p.title,p.description,p.author,p.region,p.source,...p.tagsEn].concat(p.code,[...(p.analysis?.observations||[])]).join(' ').toLowerCase().includes(q));
 grid.replaceChildren(...visible.map(p=>{
  const open=()=>show(photos.indexOf(p));
  const tile=node('button',null,'tile'),picture=node('span',null,'picture');
  tile.type='button';tile.dataset.photoId=p.id;tile.setAttribute('aria-label',p.title);tile.onclick=open;
  if(p.src){
   const img=node('img');img.src=displayPhoto(p,'thumb');img.alt=p.title;
   if(p.imported?.width){img.width=p.imported.width;img.height=p.imported.height}
   img.loading='lazy';img.decoding='async';img.onerror=()=>picture.replaceChildren(node('span','Image unavailable','reference-placeholder'));picture.append(img);
  }else picture.append(node('span','Web reference','reference-placeholder'));
  tile.append(picture,node('span',p.title,'tile-title'));
  const card=node('article',null,'archive-tile');
  const meta=node('div',null,'tile-footer');
  const source=node('button','Source','source-link');
  source.type='button';source.setAttribute('aria-label','Source: '+p.title);source.onclick=open;
  meta.append(node('span','/'+formatCode(p.code,photos.length),'tile-meta'),source);
  const circulation=node('a','Image circulation','maximize-link');
  circulation.href='index-of-class.html?'+new URLSearchParams({photo:p.id});
  circulation.setAttribute('aria-label','Image circulation: '+p.title);
  const actions=node('div',null,'tile-actions');
  if(p.kind==='web')actions.append(node('span','Web links','web-entry-label'));
  actions.append(circulation);
  card.append(tile,meta,actions);
  return card;
 }));
 const resultCount=$('#result-count');resultCount.hidden=filter==='All'&&!q;
 resultCount.textContent=visible.length+' results'+(filter==='All'?'':' · '+filter);
 $('#empty').hidden=visible.length>0;
 $('#empty').textContent=filter==='My uploads'&&!q?(storageFailed?'Saved uploads are temporarily unavailable.':'No uploads saved in this browser profile.'):'No images found. Try another search.';
 $('#total-count').textContent=photos.filter(p=>p.src).length+' photographs total';
}
function link(selector,url,label){const a=$(selector);a.textContent=label;a.hidden=!url;if(url)a.href=url;else a.removeAttribute('href')}
function show(index){if(!photos.length)return;current=(index+photos.length)%photos.length;const p=photos[current],s=p.imported||{};viewer.dataset.photoId=p.id;$('#photo-id').textContent=formatCode(p.code||current+1,photos.length)+' / '+photos.length;$('#full').hidden=!p.src;$('#no-image').hidden=!!p.src;if(p.src){$('#full').src=displayPhoto(p,'preview');$('#full').onclick=()=>{$('#full').src=p.src;};}else $('#full').removeAttribute('src');$('#full').alt=p.title;$('#pixel-caption').textContent=s.ratio||'';$('#image-stage').scrollTop=0;viewer.scrollTop=0;renderRecord(p);history.replaceState(null,'','#'+p.id);if(!viewer.open)viewer.showModal()}

$('#close').onclick=()=>viewer.close();viewer.addEventListener('close',()=>history.replaceState(null,'',location.pathname));viewer.addEventListener('keydown',e=>{if(viewer.classList.contains('timeline-open')||e.target.closest?.('input,textarea,select,form,[contenteditable]'))return;if(e.key==='ArrowLeft')stepPhoto(-1);if(e.key==='ArrowRight')stepPhoto(1)});$('#search').oninput=()=>{render()};
const settings=$('#settings-dialog');$('#settings-trigger').onclick=()=>settings.showModal();$('#settings-close').onclick=()=>settings.close();$('#choose-files').onclick=()=>$('#file-input').click();$('#import-button').onclick=()=>$('#file-input').click();
for (const button of settings.querySelectorAll('.settings-sections button')) {
 button.onclick = () => {
  for (const item of settings.querySelectorAll('.settings-sections button')) {
   item.setAttribute('aria-pressed',item === button);
   document.getElementById(item.getAttribute('aria-controls')).hidden = item !== button;
  }
 };
}
function measure(src){return new Promise((resolve,reject)=>{const img=new Image();const timer=setTimeout(()=>{img.src='';reject(Error('Image could not be loaded. Check the direct image URL.'))},20000);img.onload=()=>{clearTimeout(timer);resolve({width:img.naturalWidth,height:img.naturalHeight})};img.onerror=()=>{clearTimeout(timer);reject(Error('Image could not be loaded. Use a direct image URL or import a local file.'))};img.src=src})}
function state(size,format,bytes){let a=size.width,b=size.height;while(b){const r=a%b;a=b;b=r}return {...size,ratio:`${size.width/a}:${size.height/a}`,format,bytes}}
function personalBase(kind,title){return{id:'u'+crypto.randomUUID(),kind,title,description:'',created:Date.now(),categoryEn:'Personal',tagsEn:['Personal collection'],region:'Not specified',author:'Not supplied',rights:'Rights not supplied',source:'',collection:'',provenance:{provider:'User contribution',collection:'Personal collection',origin:kind==='local'?'Local file imported by a user':'Web reference added by a user',earlierCirculation:'Not supplied by the contributor'}}}

let importAnalysisQueue=Promise.resolve();
async function fillImportDraft(photo) {
  const next = await ArchiveImportDescription.describe(photo.blob, photo.imported, basePublic, () => {});
  const fields = ['title','description','categoryEn','tagsEn','dateRecorded','importDescription','analysis'];
  await new Promise((resolve,reject)=>{
    const tx=database.transaction('items','readwrite'), store=tx.objectStore('items'), request=store.get(photo.id);
    request.onsuccess=()=>{
      const latest=request.result;
      if(!latest || latest.deleted || latest.blob?.name!==photo.blob.name || latest.blob?.size!==photo.blob.size || latest.blob?.lastModified!==photo.blob.lastModified) return;
      const patch=Object.fromEntries(fields.filter(key=>!latest.manualFields?.includes(key)&&JSON.stringify(latest[key])===JSON.stringify(photo[key])).map(key=>[key,next[key]]));
      store.put({...latest,...patch});
    };
    tx.oncomplete=resolve;
    tx.onerror=tx.onabort=()=>reject(tx.error);
  });
  await refresh();
  const index=photos.findIndex(item=>item.id===photo.id);
  if(viewer.open && viewer.dataset.photoId===photo.id && index>=0 &&
      !viewer.contains(document.activeElement?.closest('[contenteditable]'))) show(index);
}
$('#file-input').onchange=async event=>{
  const files=[...event.target.files], imported=[];
  event.target.value='';
  if($('#import-button').disabled)return;
  let errors=0;
  $('#import-button').disabled=$('#choose-files').disabled=true;
  status('Importing photographs…');
  try {
    for(const file of files) {
      if(!file.type.startsWith('image/')){errors++;continue}
      const url=URL.createObjectURL(file);
      try {
        const size=await measure(url), photo=personalBase('local',file.name);
        photo.blob=file;
        photo.imported=state(size,file.type.split('/')[1].toUpperCase(),file.size);
        Object.assign(photo,await ArchiveImportDescription.quick(file,size,basePublic));
        await save(photo);
        recordActivity(photo.id,'Image imported','Local file · '+photo.title+' · '+RecordArchive.dimensions(photo.imported));
        imported.push(photo);
      }catch{errors++}finally{URL.revokeObjectURL(url)}
    }
    if(imported.length){filter='My uploads';$('#search').value='';await refresh()}
    status(imported.length+' imported'+(errors?'. '+errors+' failed.':'.'));
  }finally{
    $('#import-button').disabled=$('#choose-files').disabled=false;
  }
  for(const photo of imported) if(photo.importDescription!=='reviewed') importAnalysisQueue=importAnalysisQueue.then(()=>fillImportDraft(photo)).catch(()=>{});
};
function directImage(url){
 return /\.(?:jpe?g|png|webp|gif|avif|svg)(?:[?#]|$)/i.test(url);
}
async function readPublicPreview(source){
 const url=new URL(source);
 if(url.username||url.password||!url.hostname.includes('.')||url.hostname.endsWith('.local'))throw Error('Enter a public webpage URL for preview lookup.');
 url.hash='';
 const endpoint=new URL('https://api.microlink.io/');
 endpoint.searchParams.set('url',url.href);
 const response=await fetch(endpoint,{signal:AbortSignal.timeout(12000),referrerPolicy:'no-referrer'});
 if(!response.ok)throw Error('The preview service could not read this website.');
 const {status,data}=await response.json();
 if(status!=='success'||!data)throw Error('The website did not return a public preview.');
 const text=(value,limit)=>typeof value==='string'?value.trim().slice(0,limit):'';
 let image='';
 try{image=safeURL(data.image?.url||'')}catch{}
 return {title:text(data.title,240),description:text(data.description,2000),
  webMetadata:{author:text(data.author,200),publisher:text(data.publisher,200),date:text(data.date,80)},image};
}
async function attachReferencePreview(record,url){
 try{
  const size=await measure(url);
  record.src=url;
  record.imported=state(size,'Linked image',null);
  return true;
 }catch{return false}
}
$('#reference-form').onsubmit=async event=>{
 event.preventDefault();
 const button=$('#save-reference'),feedback=$('#reference-status');
 button.disabled=true;
 feedback.textContent='Saving reference…';
 try{
  const source=safeURL($('#reference-url').value.trim());
  const direct=directImage(source);
  const image=safeURL($('#reference-image').value.trim())||(direct?source:'');
  let preview, note='';
  if(!direct&&$('#reference-lookup').checked){
   feedback.textContent='Reading the public preview…';
   try{preview=await readPublicPreview(source)}catch{note=' Public preview unavailable. You can add a direct image URL or enter source notes.'}
  }
  const p=personalBase('web',$('#reference-title').value.trim()||preview?.title||new URL(source).hostname);
  p.source=source;p.collection=source;p.provenance.collection=new URL(source).hostname;
  p.author=$('#reference-author').value.trim()||'Not supplied';
  p.description=$('#reference-notes').value.trim()||preview?.description||'';
  p.provenance.origin=$('#reference-origin').value;
  p.tagsEn=$('#reference-tags').value.split(',').map(x=>x.trim()).filter(Boolean);
  if(!p.tagsEn.length)p.tagsEn=['Web reference'];
  if(preview)p.webMetadata=preview.webMetadata;
  const previewImage=image||preview?.image;
  if(previewImage&&!await attachReferencePreview(p,previewImage)){
   if(image)throw Error('The direct image could not be loaded. Check its URL or leave the field blank.');
   note=' The website supplied a preview image that could not be loaded.';
  }else if(preview&&!previewImage)note=' This page did not provide a preview image.';
  await save(p);recordActivity(p.id,'Web reference added',p.source);
  filter='Web links';$('#search').value='';await refresh();event.target.reset();
  feedback.textContent='Reference saved in this browser.'+note;
 }catch(error){feedback.textContent=error.message||'Could not save this reference.'}
 finally{button.disabled=false}
};
window.addEventListener('hashchange',()=>{
 const index=photos.findIndex(p=>p.id===location.hash.slice(1));
 if(index>=0)show(index);
 else if(!location.hash&&viewer.open)viewer.close();
});
RecordArchive.catalogPhotos().then(async data=>{basePublic=data;publicPhotos=data;catalogReady=true;await refresh();const i=photos.findIndex(p=>p.id===location.hash.slice(1));if(i>=0)show(i)}).catch(()=>status('The archive could not be loaded. Please refresh to try again.'));

function refreshSavedUploads(){
 if(!catalogReady)return;
 if(viewer.open){refreshOnClose=true;return}
 refresh().catch(()=>status('Saved uploads could not be refreshed.'));
}
storageChannel?.addEventListener('message',refreshSavedUploads);
window.addEventListener('pageshow',event=>{if(event.persisted)refreshSavedUploads()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshSavedUploads()});
viewer.addEventListener('close',()=>{if(refreshOnClose){refreshOnClose=false;refreshSavedUploads()}});
function stepPhoto(delta){const i=visible.indexOf(photos[current]);if(i>=0&&visible.length){show(photos.indexOf(visible[(i+delta+visible.length)%visible.length]))}else show(current+delta)}

function formatCode(value,total){return String(Number(value)).padStart(String(Math.max(1,total)).length,'0')}

let libraryRecords=[],lastDeletion=null;
const imageMenu=node('div',null,'image-context-menu');imageMenu.setAttribute('role','menu');imageMenu.hidden=true;const menuEdit=node('button','Edit information'),menuDelete=node('button','Delete');for(const b of [menuEdit,menuDelete]){b.type='button';b.setAttribute('role','menuitem')}imageMenu.append(menuEdit,menuDelete,node('small','Your library in this browser'));document.body.append(imageMenu);let contextPhoto=null;
function closeImageMenu(){imageMenu.hidden=true;contextPhoto=null}
grid.addEventListener('contextmenu',e=>{const tile=e.target.closest('.tile');if(!tile)return;e.preventDefault();contextPhoto=photos.find(p=>p.id===tile.dataset.photoId);if(!contextPhoto)return;imageMenu.hidden=false;const r=tile.getBoundingClientRect(),x=e.clientX||r.left+20,y=e.clientY||r.top+20;imageMenu.style.left=Math.max(8,Math.min(innerWidth-230,x))+'px';imageMenu.style.top=Math.max(8,Math.min(innerHeight-150,y))+'px';menuEdit.focus()});document.addEventListener('pointerdown',e=>{if(!imageMenu.contains(e.target))closeImageMenu()});document.addEventListener('keydown',e=>{if(e.key==='Escape')closeImageMenu();if(!imageMenu.hidden&&['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();(document.activeElement===menuEdit?menuDelete:menuEdit).focus()}});window.addEventListener('scroll',closeImageMenu,true);window.addEventListener('resize',closeImageMenu);
menuEdit.onclick=()=>{const p=contextPhoto;closeImageMenu();if(p){show(photos.indexOf(p));editInformation()}};
menuDelete.onclick=async()=>{const p=contextPhoto;closeImageMenu();if(!p)return;try{const id=p.kind==='local'||p.kind==='web'?p.id:'public:'+p.id,previous=libraryRecords.find(r=>r.id===id);lastDeletion={id,previous};await save(previous?{...previous,deleted:true,deletedAt:Date.now()}:{id,photoId:p.id,kind:'public-override',deleted:true,deletedAt:Date.now(),patch:{}});recordActivity(p.id,'Image deleted','Moved to Trash in this browser.');await refresh();status('Image deleted from this browser’s library.');const undo=node('button','Undo');undo.type='button';undo.onclick=undoDeletion;$('#library-status').append(document.createTextNode(' '),undo)}catch(error){status('Could not delete this image. Browser storage may be unavailable.')}};
async function undoDeletion(){if(!lastDeletion)return;try{if(lastDeletion.previous)await save(lastDeletion.previous);else{await new Promise((resolve,reject)=>{const tx=database.transaction('items','readwrite');tx.objectStore('items').delete(lastDeletion.id);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)})}const restored=lastDeletion.previous?.photoId||lastDeletion.previous?.id||lastDeletion.id.replace(/^public:/,'');recordActivity(restored,'Image restored','Deletion undone.');lastDeletion=null;await refresh();status('Image restored.')}catch{status('The image could not be restored.')}}
function updateTrash(){const target=$('#library-trash');if(!target)return;const items=libraryRecords.filter(r=>r.deleted);target.replaceChildren();if(!items.length){target.append(node('p','Trash is empty.'));return}for(const r of items){const row=node('div',null,'trash-row'),title=r.kind==='public-override'?(r.patch?.title||basePublic.find(p=>p.id===r.photoId)?.title||'Image'):(r.title||'Image');const restore=node('button','Restore');restore.type='button';restore.onclick=async()=>{try{await save({...r,deleted:false});recordActivity(r.photoId||r.id,'Image restored','Restored from Trash.');await refresh();status('Image restored.')}catch{status('The image could not be restored.')}};row.append(node('span',title),restore);target.append(row)}}

function editInformation(){document.querySelector('.direct-title')?.focus()}
async function commitRecord(p,patch,action,detail,reopen=true){
 const previous=libraryRecords.find(r=>r.id===(p.kind==='local'||p.kind==='web'?p.id:'public:'+p.id));
 if(p.kind==='local'||p.kind==='web')await save({...previous,...patch,manualFields:[...new Set([...(previous?.manualFields||[]),...Object.keys(patch)])]});else await save({...previous,id:'public:'+p.id,photoId:p.id,kind:'public-override',deleted:false,patch:{...previous?.patch,...patch}});
 try{RecordArchive.log(p.id,action,detail)}catch{status('Saved. Activity history could not be stored.');}
 const id=p.id;await refresh();const index=photos.findIndex(x=>x.id===id);if(reopen&&index>=0)show(index);
}
function renderRecord(p){
 const root=document.querySelector('.detail-info');root.replaceChildren();root.classList.add('minimal-record');
 const message=node('p',null,'record-status');message.setAttribute('role','status');
 function section(label){const box=node('section',null,'minimal-section');box.append(node('h3',label));root.append(box);return box}
 function editable(box,label,value,patchFor,{multiline=false,required=false,cls=''}={}){
  const field=node('p',value||'—','direct-value '+cls);field.setAttribute('contenteditable','plaintext-only');field.setAttribute('role','textbox');field.setAttribute('aria-label',label);field.setAttribute('aria-multiline',String(multiline));field.tabIndex=0;field.spellcheck=false;box.append(field);let original=String(value||''),saving=false;
  field.onkeydown=e=>{if(e.isComposing)return;if(e.key==='Escape'){e.preventDefault();field.textContent=original||'—';field.blur()}else if(e.key==='Enter'&&(!multiline||e.ctrlKey||e.metaKey)){e.preventDefault();field.blur()}};
  field.onfocus=()=>{if(!original&&field.textContent==='—')field.textContent=''};
  field.onblur=async()=>{if(saving)return;const next=field.textContent.trim();if(next===original||(next==='—'&&!original)){field.textContent=original||'—';return}if(required&&!next){field.textContent=original;message.textContent=label+' cannot be empty.';return}if(next.length>(multiline?6000:600)){field.textContent=original||'—';message.textContent='This value is too long.';return}saving=true;field.setAttribute('aria-busy','true');try{await commitRecord(p,patchFor(next),'Information updated',label+': '+next,false);original=next;field.textContent=next||'—';message.textContent='Saved';}catch(error){field.textContent=original||'—';message.textContent=error.message||'Could not save changes.'}finally{saving=false;field.removeAttribute('aria-busy')}};
  return field;
 }
 const info=section('Photo information');editable(info,'Image name',p.title,v=>({title:v}),{required:true,cls:'direct-title'});
 const description=section('Description');editable(description,'Description',p.description,v=>({description:v}),{multiline:true});window.appendImportAnalysis(description,p.analysis);
 const keywords=section('Keywords'),terms=node('div',null,'record-keywords');keywords.append(terms);function renderKeywords(tags){terms.replaceChildren(...tags.map(word=>node('span',word)))}renderKeywords(p.tagsEn);
 const heading=keywords.querySelector('h3');heading.tabIndex=0;heading.setAttribute('role','button');heading.setAttribute('aria-label','Edit keywords');function editKeywords(){if(keywords.querySelector('[contenteditable]'))return;terms.hidden=true;const field=editable(keywords,'Keywords',p.tagsEn.join(', '),v=>({tagsEn:v.split(',').map(x=>x.trim()).filter(Boolean)}));const blur=field.onblur;field.onblur=async()=>{await blur();const updated=photos.find(x=>x.id===p.id)||p;p.tagsEn=updated.tagsEn;renderKeywords(updated.tagsEn);terms.hidden=false;field.remove()};field.focus()}heading.onclick=editKeywords;heading.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();editKeywords()}};
 const pixels=section('Pixels'),pair=node('div',null,'record-pixels'),initial=p.initialPixels||p.imported,current=p.imported;for(const [label,size]of [['Initial',initial],['Current',current]]){const item=node('div');item.append(node('span',label),node('p',RecordArchive.dimensions(size)));pair.append(item)}pixels.append(pair);if(initial?.width&&current?.width){const changed=initial.width!==current.width||initial.height!==current.height;pixels.append(node('p',changed?'Dimensions changed':'Unchanged','pixel-change'))}
 const file=node('input'),replace=node('button','Replace image','replace-image');file.type='file';file.accept='image/*';file.hidden=true;replace.type='button';replace.onclick=()=>file.click();file.onchange=async()=>{const selected=file.files[0];if(!selected)return;let url;try{if(!selected.type.startsWith('image/'))throw Error('Choose an image file.');url=URL.createObjectURL(selected);const size=await measure(url),next=state(size,selected.type.split('/')[1].toUpperCase(),selected.size);await commitRecord(p,{blob:selected,initialPixels:initial,imported:next},'Image file replaced',RecordArchive.dimensions(current)+' → '+RecordArchive.dimensions(next));}catch(error){message.textContent=error.message||'Could not replace image.'}finally{if(url)URL.revokeObjectURL(url)}};pixels.append(replace,file);
 const source=section('Source');
 if(p.kind==='web'&&p.source){
  const website=node('a','Open source webpage');website.href=safeURL(p.source);website.rel='noopener noreferrer';website.target='_blank';source.append(website);
  const metadata=p.webMetadata||{};
  for(const [label,value] of [['Page author',metadata.author],['Publisher',metadata.publisher],['Page date',metadata.date?.slice(0,10)]]){
   if(value)source.append(node('p',label+' · '+value));
  }
  if(!p.src||!p.description){
   const update=node('button','Look up public preview with Microlink','replace-image');update.type='button';
   update.onclick=async()=>{
    update.disabled=true;message.textContent='Reading the public preview…';
    try{
     const preview=await readPublicPreview(p.source);
     const latest=photos.find(item=>item.id===p.id);
     if(!latest)return;
     const patch={webMetadata:preview.webMetadata};
     if(!latest.description && preview.description)patch.description=preview.description;
     if(latest.title===new URL(latest.source).hostname && preview.title)patch.title=preview.title;
     if(!latest.src && preview.image)await attachReferencePreview(patch,preview.image);
     await commitRecord(latest,patch,'Web reference updated',latest.source,viewer.open&&viewer.dataset.photoId===p.id);
    }catch(error){message.textContent=error.message}
    finally{update.disabled=false}
   };
   source.append(update);
  }
 }
 const date=RecordArchive.cleanDate(p.dateRecorded||(p.kind==='local'?'':p.provenance?.origin)||p.year||'');editable(source,'Source date',date==='Not recorded'?'':date,v=>({dateRecorded:v}));editable(source,'Source person',(p.author||'').replace(/^The original uploader was (.+?) at .*$/i,'$1'),v=>({author:v}));if(['sky-reference','landscape-reference'].includes(p.archiveCollection)){const credit=node('a','NASA source record','replace-image');credit.href=p.source;credit.target='_blank';credit.rel='noopener noreferrer';source.append(credit)}root.append(message);ArchiveTimeline.bind(p,root);
}


function recordActivity(id,action,detail){try{RecordArchive.log(id,action,detail)}catch{}}
