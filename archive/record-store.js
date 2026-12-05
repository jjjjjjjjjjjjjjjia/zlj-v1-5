window.RecordArchive=(()=>{
 let connection,catalog,urls=[];
 const db=()=>connection||=(new Promise((resolve,reject)=>{const r=indexedDB.open('image-class-personal',1);r.onupgradeneeded=()=>r.result.createObjectStore('items',{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>{connection=null;reject(r.error)}}));
 async function records(){const d=await db();return new Promise((resolve,reject)=>{const r=d.transaction('items').objectStore('items').getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
 async function put(item){const d=await db();return new Promise((resolve,reject)=>{const t=d.transaction('items','readwrite');t.objectStore('items').put(item);t.oncomplete=resolve;t.onerror=t.onabort=()=>reject(t.error)})}
 const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}};
 const actor=()=>read('archive-actor','Local contributor');
 function log(photoId,action,detail){const key='archive-history:'+photoId,entry={id:crypto.randomUUID(),actor:actor(),at:new Date().toISOString(),action,detail};const list=read(key,[]);list.push(entry);localStorage.setItem(key,JSON.stringify(list));window.dispatchEvent(new CustomEvent('archive-history-change',{detail:{photoId}}));return entry}
 function history(photoId){return read('archive-history:'+photoId,[])}
 async function personalPhotos(rows,publicCount){
   const ordered=rows.filter(p=>p.kind!=='public-override'&&!p.deleted).sort((a,b)=>a.created-b.created||a.id.localeCompare(b.id));
   const visible=ordered.map((p,i)=>({...p,code:String(publicCount+i+1),initialPixels:p.initialPixels||p.imported}));
   return Promise.all(visible.map(async photo=>{
     if (!photo.kind && photo.blob) photo.kind='local';
     try { return await window.ArchiveImportDescription.correct(photo); }
     catch { return photo; }
   }));
 }

 async function catalogPhotos(){
   catalog??=Promise.all([
     fetch('archive/catalog.json').then(r=>{if(!r.ok)throw Error('Archive could not be loaded.');return r.json()}),
     fetch('archive/sky-reference.json').then(r=>r.ok?r.json():[]).catch(()=>[]),
     fetch('archive/landscape-reference.json').then(r=>r.ok?r.json():[]).catch(()=>[]),
   ]).then(([base,sky,landscape])=>[...base.photos,...sky,...landscape]);
   return catalog;
 }
 function assemblePhotos(publicPhotos, personal) {
   const main=publicPhotos.filter(p=>!p.archiveCollection);
   const references=publicPhotos.filter(p=>p.archiveCollection);
   return numberedPhotos([...main,...personal,...references]);
 }
 async function load(){const base=await catalogPhotos();let rows=[];try{rows=await records()}catch{}const overrides=new Map(rows.filter(r=>r.kind==='public-override').map(r=>[r.photoId,r]));urls.splice(0).forEach(u=>URL.revokeObjectURL(u));const publicPhotos=base.filter(p=>!overrides.get(p.id)?.deleted).map(p=>({...p,...overrides.get(p.id)?.patch,initialPixels:p.imported,originalSource:p.source}));const personal=await personalPhotos(rows,publicPhotos.length);const photos=assemblePhotos(publicPhotos,personal);for(const p of photos)if(p.blob){p.src=URL.createObjectURL(p.blob);urls.push(p.src)}return photos}
 function numberedPhotos(photos){return photos.map((photo,index)=>({...photo,code:String(index+1)}))}
 const cleanDate=value=>{const s=String(value||'').replace(/\s*(?:date\s+)?QS:.*$/i,'').replace(/^Photographed\s*/i,'').trim();return s||'Not recorded'};
 function pixelState(p){return {initial:p.initialPixels||p.imported,current:p.imported}}
 const dimensions=s=>s?.width&&s?.height?`${s.width} × ${s.height} px`:'Not recorded';
 return {db,records,put,load,catalogPhotos,personalPhotos,assemblePhotos,numberedPhotos,actor,setActor(name){localStorage.setItem('archive-actor',JSON.stringify(name.trim()||'Local contributor'))},log,history,cleanDate,pixelState,dimensions,code:(p,total)=>'/'+String(Number(p.code)).padStart(String(Math.max(total,1)).length,'0'),date:iso=>new Date(iso).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'})};
})();
