const graph = document.querySelector('.map-container');
const preview = document.createElement('span');
preview.className = 'node-hover-photo';
preview.setAttribute('aria-hidden', 'true');

let activeNode;
let delay;
let imageUrl;
let generation = 0;

function firstArchivedPhoto() {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('library-wheel');
    open.onupgradeneeded = () => open.transaction.abort();
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      if (!db.objectStoreNames.contains('photos')) {
        db.close();
        resolve(null);
        return;
      }
      const transaction = db.transaction('photos');
      const request = transaction.objectStore('photos').openCursor();
      transaction.oncomplete = transaction.onabort = () => db.close();
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor || cursor.value instanceof Blob) resolve(cursor?.value ?? null);
        else cursor.continue();
      };
    };
  });
}

function dismiss() {
  generation++;
  clearTimeout(delay);
  activeNode?.classList.remove('preview-active');
  activeNode = undefined;
  preview.remove();
  preview.replaceChildren();
  if (imageUrl) URL.revokeObjectURL(imageUrl);
  imageUrl = undefined;
}

async function show(node) {
  if (!node.isConnected || activeNode !== node) return;
  const { left, top, width } = node.getBoundingClientRect();
  const center = left + width / 2;
  const safeInset = Math.min(108, Math.max(58, innerWidth * 0.075)) / 2 + 8;
  const clamped = Math.max(safeInset, Math.min(innerWidth - safeInset, center));
  preview.style.setProperty('--preview-shift', (clamped - center) + 'px');
  preview.classList.toggle('below', top < 160);
  node.classList.add('preview-active');
  node.append(preview);
  if (!node.classList.contains('home-node')) return;

  const requestGeneration = generation;
  const photo = await firstArchivedPhoto().catch(() => null);
  if (requestGeneration !== generation || !preview.isConnected || !photo) return;
  imageUrl = URL.createObjectURL(photo);
  const image = document.createElement('img');
  image.alt = '';
  image.src = imageUrl;
  preview.append(image);
}

graph.addEventListener('pointerover', event => {
  const shape = event.target.closest('.node-inner');
  const node = shape?.closest('.node-visible');
  if (!node || activeNode === node || event.pointerType === 'touch' || event.buttons) return;
  dismiss();
  activeNode = node;
  delay = setTimeout(() => show(node), 800);
});

graph.addEventListener('pointerout', event => {
  const shape = event.target.closest('.node-inner');
  if (shape && shape.closest('.node') === activeNode && !shape.contains(event.relatedTarget)) dismiss();
});

graph.addEventListener('pointerdown', dismiss);
window.addEventListener('blur', dismiss);

