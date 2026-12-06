const graph = document.querySelector('.map-container');
const panel = document.querySelector('#circulation-details');
const result = {
  'Visual Mutation': ['Compare visible detail, colour and grain with the source.', 'Repeated compression can erase fine detail and make the image harder to verify. Preserve a full-resolution copy.'],
  'Spatial Reconfiguration': ['Check what a crop or rearrangement brings into focus and what falls outside the frame.', 'A later viewer may interpret the subject differently without the surrounding scene. Keep the source framing available.'],
  'Temporal Traces': ['Separate visible wear or fading from later edits. Date changes only when the source supports it.', 'Re-use can turn signs of age into a visual style and obscure when the image was actually made. Retain the earliest known date.'],
  'Emotional Intervention': ['Compare how tone, captions and framing affect the mood.', 'A later caption may change how viewers read the same expression or event. Keep the original description alongside the reinterpretation.'],
  'Information Addition & Removal': ['Record what was added, removed or obscured and which details can still be verified.', 'A widely copied annotation may be mistaken for original evidence. Label added material and keep the original available.'],
  'Context Migration': ['Compare the image’s purpose and audience wherever a new use is documented.', 'A future repost can lose its caption, credit or original purpose. Carry the source and date forward with the image.']
};
const general = [
  'Use the source image as the baseline. Compare framing, visible detail and captions when a later version is available.',
  'If the image circulates without its source, viewers may lose the original context. Keep the credit, date and earlier versions with any future reuse.'
];
const el = (tag, text) => {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  return node;
};
let selection = 0;
let trigger;
function closeDetails() {
  selection++;
  panel.hidden = true;
  trigger?.focus();
}
async function showDetails(origin, selected, label, category) {
  const id = ++selection;
  const context = await window.ArchivePhotoReady.catch(() => null);
  if (!context || id !== selection) return;
  const photo = context.find(selected?._photoId) || context.current;
  const version = selected?._version;
  const top = el('div');
  top.className = 'image-info-top';
  const close = el('button', 'Close');
  close.type = 'button';
  close.onclick = closeDetails;
  top.append(el('strong', photo.title), close);
  const content = el('section');
  content.className = 'image-info-body circulation-assessment';
  const heading = label && label !== 'Source Image' ? label : 'Image assessment';
  const [assessment, impact] = result[category] || result[label] || general;
  content.append(el('h2', heading), el('p', assessment));
  if (version) {
    content.append(el('h3', 'Recorded change'), el('p', 'V' + String(version.number).padStart(2, '0') + ' · ' + (version.contributor || 'Contributor not recorded')));
  } else {
    const history = photo.provenance?.earlierCirculation;
    if (history) content.append(el('h3', 'Documented circulation'), el('p', history));
  }
  content.append(el('h3', 'Potential future impact'), el('p', impact));
  const actions = el('div');
  actions.className = 'circulation-detail-actions';
  const share = el('button', 'Share');
  share.type = 'button';
  const links = el('div');
  links.setAttribute('role', 'status');
  share.onclick = async () => {
    try {
      if (version) {
        Circulation.shareLinks(links, await Circulation.share(version));
        return;
      }
      const publicPhotos = await RecordArchive.catalogPhotos();
      if (!publicPhotos.some(item => item.id === photo.id)) {
        links.textContent = 'Sharing this browser upload requires the online image version server.';
        return;
      }
      const url = new URL('share.html', location.href);
      url.searchParams.set('photo', photo.id);
      Circulation.shareLinks(links, url.href);
    } catch (error) { links.textContent = error.message; }
  };
  actions.append(share);
  content.append(actions, links);
  panel.replaceChildren(top, content);
  panel.hidden = false;
  trigger = [...graph.querySelectorAll('.node')].find(node => node.dataset.uri === origin.dataset.uri && origin.dataset.uri) || origin;
}
document.addEventListener('click', event => {
  const source = event.target.closest('[data-source-details]');
  if (source) {
    showDetails(source);
    return;
  }
  const node = event.target.closest('.map-container .node');
  if (!node || event.target.closest('.path-port')) return;
  const selected = window.archiveGraphController?.find(node.dataset.uri);
  if (selected?._version) event.stopPropagation();
  const label = node.querySelector('.node-label h2')?.textContent.trim();
  const category = node.querySelector('.node-label h3')?.textContent.trim();
  showDetails(node, selected, label, category);
}, true);
function labelNodes() {
  for (const node of graph.querySelectorAll('.node:not([role="button"])')) {
    node.tabIndex = 0;
    node.setAttribute('role', 'button');
    node.setAttribute('aria-controls', panel.id);
  }
}
new MutationObserver(labelNodes).observe(graph, {childList: true, subtree: true});
labelNodes();
graph.addEventListener('keydown', event => {
  if (event.target.matches('.node') && ['Enter', ' '].includes(event.key)) {
    event.preventDefault();
    event.target.click();
  }
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !panel.hidden) closeDetails();
});
