window.Circulation = (() => {
 const channel = new BroadcastChannel('local-image-versions');
 async function request(path, body) {
  if (location.hostname.endsWith('.github.io')) {
   throw Error('Image version sharing and timelines require the Python server. Open the project through that server to use these features.');
  }
  const response = await fetch('/api/'+path, body ? {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)} : {cache:'no-store'});
  if (!response.headers.get('content-type')?.includes('application/json')) {
   throw Error('The image version server returned an unexpected response.');
  }
  const data = await response.json();
  if (!response.ok) throw Error(data.error || 'Local server unavailable.');
  return data;
 }
 async function share(record) {
  const {token} = await request('shares',{rootPhotoId:record.rootPhotoId,versionId:record.versionId});
  return new URL('share.html?s='+token,location.href).href;
 }
 function shareLinks(target,url) {
  const field=document.createElement('input'),copy=document.createElement('button'),open=document.createElement('a');
  field.value=url;field.readOnly=true;field.setAttribute('aria-label','Share link');
  copy.textContent='Copy link';copy.onclick=async()=>{try{await navigator.clipboard.writeText(url);copy.textContent='Copied';}catch{field.select();}};
  open.href=url;open.target='_blank';open.rel='noopener';open.textContent='Open in new tab';
  target.replaceChildren(field,copy,open);
 }
 function watchTimeline(currentId, refresh) {
  const update=()=>{if(!document.hidden && currentId())refresh();};
  channel.addEventListener('message',e=>{if(currentId() && e.data===currentId())refresh();});
  document.addEventListener('visibilitychange',update);
  // Recover updates from other browser profiles that cannot broadcast to this one.
  setInterval(update,10000);
 }
 return {channel,share,shareLinks,watchTimeline, timeline:id=>request('timeline/'+encodeURIComponent(id)), received:token=>request('share/'+encodeURIComponent(token)),
  root:obj=>request('root',obj),save:async obj=>{const record=await request('versions',obj);channel.postMessage(record.rootPhotoId);return record;}};
})();
