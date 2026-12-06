window.ArchivePhotoReady=(async()=>{
 const photos=await RecordArchive.load();if(!photos.length)throw Error('The image archive is empty.');
 const params=new URLSearchParams(location.search),requested=params.get('photo'),current=photos.find(p=>p.id===requested)||photos[0];
 const context={photos,current,keyword:params.get('keyword')||'',find:id=>photos.find(p=>p.id===id)};window.ArchivePhotoContext=context;
 const el=(tag,text)=>{const e=document.createElement(tag);if(text)e.textContent=text;return e},box=el('section');box.className='photo-switcher';box.setAttribute('aria-label','Current source image');
 const search = el('input');
 search.type = 'search';
 search.placeholder = 'Find image…';
 search.setAttribute('list','source-images');
 const label = el('label','Source image');
 label.htmlFor = search.id = 'source-search';
 const list = el('datalist');
 list.id = 'source-images';
 const choices = new Map();
 for (const photo of photos) {
  const option = el('option');
  option.value = RecordArchive.code(photo,photos.length).slice(1)+' / '+photo.title;
  choices.set(option.value,photo.id);
  list.append(option);
 }
 function switchPhoto(id) {
  const next = new URLSearchParams({photo:id});
  for (const key of ['icons','spatial']) if (params.has(key)) next.set(key,params.get(key));
  location.href = 'index-of-class.html?'+next;
 }
 search.oninput = () => {
  if (choices.has(search.value)) switchPhoto(choices.get(search.value));
 };
 search.onkeydown = event => {
  if (event.key !== 'Enter' || event.isComposing) return;
  const query = search.value.trim().replace(/^\//,'').toLowerCase();
  const matches = photos.filter(p => (/^\d+$/.test(query) && Number(p.code) === Number(query)) || p.title.toLowerCase() === query);
  if (matches.length === 1) switchPhoto(matches[0].id);
 };
 box.append(label, search, list);
 const figure = el('figure');
 figure.className = 'circulation-source';
 const caption = el('figcaption',current.title);
 if (current.src) {
  const button = el('button');
  button.type = 'button';
  button.dataset.sourceDetails = '';
  button.setAttribute('aria-label','View photo information for '+current.title);
  button.setAttribute('aria-controls','circulation-details');
  const preview = el('img');
  preview.className = 'source-preview';
  preview.alt = '';
  preview.src = displayPhoto(current,'preview');
  preview.onerror = () => { preview.hidden = true; button.textContent = 'View photo information'; };
  button.append(preview);
  figure.append(button);
 } else {
  const button = el('button','View photo information');
  button.type = 'button';
  button.dataset.sourceDetails = '';
  figure.append(button);
 }
 figure.append(caption);
 box.prepend(figure);
 document.querySelector('#app').append(box);
 return context;
})();
