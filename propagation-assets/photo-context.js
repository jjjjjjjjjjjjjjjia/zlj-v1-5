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
 if (current.src) {
  const preview = el('img');
  preview.className = 'source-preview';
  preview.alt = current.title;
  preview.src = displayPhoto(current,"preview");
  preview.onerror = () => {preview.hidden = true;};
  figure.append(preview);
 }
 const welcome = el('figcaption');
 welcome.append(
  el('h1','Image Circulation'),
  el('p','Start with the source photograph.'),
  el('p','Follow how edits change the image.'),
  el('p','Explore what changes when the image reaches a new context.')
 );
 figure.append(welcome);
 box.append(figure);
 const date = RecordArchive.cleanDate(current.dateRecorded || current.year);
 const number = RecordArchive.code(current,photos.length).slice(1);
 box.append(el('small',date === 'Not recorded' ? number : number+' / '+date));
 const dateSuffix = ' '+date;
 const displayTitle = current.title.endsWith(dateSuffix) ? current.title.slice(0,-dateSuffix.length) : current.title;
 const title = el('h2',displayTitle || current.title);
 title.className = 'current-photo-title';
 box.append(title);
 if (current.description) {
  const description = el('p',current.description);
  description.className = 'current-photo-description';
  box.append(description);
 }
 const impact = el('details');
 impact.className = 'circulation-outcomes';
 impact.append(el('summary','Image impact & outcomes'));
 const history = current.provenance?.earlierCirculation;
 if (history) impact.append(el('p',history));
 const pixels = RecordArchive.pixelState(current);
 if (pixels.initial?.width && pixels.current?.width) {
  impact.append(el('p','Image dimensions · '+RecordArchive.dimensions(pixels.initial)+' → '+RecordArchive.dimensions(pixels.current)));
 }
 const compare = el('button','Compare source and tone study');
 compare.type = 'button';
 compare.dataset.contextCompare = '';
 compare.disabled = !current.src;
 impact.append(compare);
 box.append(impact);
 const link = el('a','View record');
 link.href = 'images.html#'+encodeURIComponent(current.id);
 const name = el('input');
 name.value = RecordArchive.actor();
 name.maxLength = 80;
 name.setAttribute('aria-label','Contributor display name');
 name.title = 'Edit contributor name';
 name.className = 'contributor-name';
 const state = el('p',requested && current.id !== requested ? 'Requested image unavailable. Showing the first available image.' : '');
 state.className = 'photo-local-note';
 state.setAttribute('role','status');
 let feedbackTimer;
 name.onchange = () => {
  clearTimeout(feedbackTimer);
  try {
   RecordArchive.setActor(name.value);
   name.value = RecordArchive.actor();
   state.textContent = 'Contributor saved.';
   feedbackTimer = setTimeout(() => {state.textContent = '';},3000);
  } catch {state.textContent = 'Contributor name could not be saved.';}
 };
 box.append(link,name,state);
 document.body.append(box);
 const tabs=document.querySelector('.page-index');if(tabs){const legend=el('div');legend.className='relation-legend';for(const [type,title,description]of [['evolution','Recorded','Saved versions and edits.'],['semantic','Interpreted','Manually linked keywords.']]){const row=el('div'),line=el('span');line.className='legend-line '+type;const text=el('div');text.append(el('strong',title),el('p',description));row.append(line,text);legend.append(row)}tabs.prepend(legend)}
 return context;
})();
