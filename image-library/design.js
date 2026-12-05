const grid = document.querySelector('.photo-grid');
const fileWindow = document.querySelector('.file-window');
const iframe = document.querySelector('iframe');
const input = document.querySelector('input[type=file]');
const dialog = document.querySelector('.settings-dialog');
const notice = document.querySelector('.notice');
const objectUrls = [];
let records = [];
let database;
let demo = true;

const dock = document.querySelector('.library-dock');
const trigger = document.querySelector('.book-trigger');
let previewTimer;
function collapseWindow() {
  fileWindow.classList.remove('expanded');
  dock.classList.remove('preview-open');
  trigger.setAttribute('aria-expanded', 'false');
  if (database) refreshPhotos();
}
function schedulePreview() {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(() => dock.classList.add('preview-open'), 800);
}
function hidePreview() {
  clearTimeout(previewTimer);
  dock.classList.remove('preview-open');
}
dock.addEventListener('pointerenter', event => {
  if (event.pointerType !== 'touch') schedulePreview();
});
dock.addEventListener('pointerleave', hidePreview);
trigger.addEventListener('focus', schedulePreview);
dock.addEventListener('focusout', event => {
  if (!dock.contains(event.relatedTarget)) hidePreview();
});
trigger.addEventListener('click', expandWindow);
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    hidePreview();
    if (!iframe.contentDocument.querySelector('dialog[open]')) collapseWindow();
  }
});

function expandWindow() {
  clearTimeout(previewTimer);
  fileWindow.classList.add('expanded');
  trigger.setAttribute('aria-expanded', 'true');
}

document.querySelector('.expand-window').addEventListener('click', () => {
  if (fileWindow.classList.contains('expanded')) collapseWindow();
  else expandWindow();
});
document.querySelector('.window-cover').addEventListener('click', expandWindow);
document.querySelector('.close-window').addEventListener('click', collapseWindow);
document.querySelector('.settings').addEventListener('click', () => dialog.showModal());
document.querySelector('.web-settings').addEventListener('click', () => {
  dialog.close();
  expandWindow();
  iframe.contentDocument.querySelector('.link-settings')?.click();
});
document.querySelector('.add').addEventListener('click', () => input.click());

async function render(entries) {
  const figures = await Promise.all(entries.map(async (entry, index) => {
    const image = new Image();
    image.src = entry.src;
    image.alt = entry.title;
    await image.decode().catch(() => {});
    const figure = document.createElement('figure');
    figure.className = 'photo-item';
    figure.style.setProperty('--ratio', (image.naturalWidth || 3) / (image.naturalHeight || 4));
    figure.tabIndex = 0;
    figure.setAttribute('role', 'button');
    figure.setAttribute('aria-label', '查看 ' + entry.title);
    const frame = document.createElement('div');
    frame.className = 'frame';
    const inner = document.createElement('div');
    inner.className = 'frame-inner';
    const mount = document.createElement('div');
    mount.className = 'mount';
    mount.style.setProperty('--ratio', (image.naturalWidth || 3) / (image.naturalHeight || 4));
    mount.append(image);
    inner.append(mount);
    frame.append(inner);
    const caption = document.createElement('figcaption');
    const filename = document.createElement('span');
    filename.className = 'filename';
    filename.textContent = entry.title;
    const meta = document.createElement('span');
    meta.className = 'meta';
    meta.textContent = String(index + 1).padStart(2, '0') + ' / ' + image.naturalWidth + ' × ' + image.naturalHeight;
    caption.append(filename, meta);
    figure.append(frame, caption);
    function open() {
      if (demo) {
        const viewer = document.createElement('dialog');
        viewer.className = 'photo-viewer';
        const close = document.createElement('button');
        close.textContent = '×';
        close.setAttribute('aria-label', '关闭照片');
        const full = image.cloneNode();
        close.onclick = () => viewer.close();
        viewer.append(close, full);
        document.body.append(viewer);
        viewer.addEventListener('close', () => viewer.remove());
        viewer.showModal();
        return;
      }
      expandWindow();
      iframe.contentWindow.showPhoto?.(entry.slot);
    }
    figure.addEventListener('click', open);
    figure.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        open();
      }
    });
    return figure;
  }));
  grid.replaceChildren(...figures);
  document.querySelector('.count').textContent = (demo ? '示意照片 · ' : '') + entries.length + ' 张';
}

async function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('library-wheel', 2);
    request.onupgradeneeded = () => {
      for (const name of ['photos', 'details']) {
        if (!request.result.objectStoreNames.contains(name)) request.result.createObjectStore(name);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function readPhotos() {
  const values = await new Promise((resolve, reject) => {
    const request = database.transaction('photos').objectStore('photos').openCursor();
    const entries = [];
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return resolve(entries);
      entries.push({slot:cursor.key, value:cursor.value});
      cursor.continue();
    };
  });
  const entries = await Promise.all(values.map(async ({slot, value}) => {
    if (value instanceof Blob) {
      const src = URL.createObjectURL(value);
      objectUrls.push(src);
      return {src, title:value.name || '照片', slot};
    }
    if (value.webUrl && iframe.contentWindow.makeWebPhoto) {
      const image = await iframe.contentWindow.makeWebPhoto(value);
      return {src:image.src, title:value.name || '网页收藏', slot};
    }
    return null;
  }));
  return entries.filter(Boolean);
}

let refreshGeneration = 0;
async function refreshPhotos() {
  const generation = ++refreshGeneration;
  const entries = await readPhotos().catch(() => null);
  if (!entries || generation !== refreshGeneration) return;
  const previousUrls = objectUrls.splice(0, objectUrls.length - entries.filter(e=>e.src.startsWith('blob:')).length);
  demo = entries.length === 0;
  records = entries;
  await render(demo ? window.visualSamples : entries);
  previousUrls.forEach(url => URL.revokeObjectURL(url));
}

input.addEventListener('change', async () => {
  const files = [...input.files].filter(file => file.type.startsWith('image/'));
  input.value = '';
  if (!files.length) return;
  try {
    database ??= await openDatabase();
    await new Promise((resolve, reject) => {
      const tx = database.transaction('photos', 'readwrite');
      const store = tx.objectStore('photos');
      const keys = store.getAllKeys();
      keys.onsuccess = () => {
        let slot = keys.result.length ? Math.max(...keys.result.map(Number)) + 1 : 0;
        for (const file of files) store.put(file, slot++);
      };
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    await refreshPhotos();
    iframe.contentWindow.location.reload();
    notice.textContent = '';
  } catch {
    notice.textContent = '浏览器暂时无法保存照片，请使用 Chrome 或 Edge 打开。';
  }
});

async function initialize() {
  await render(window.visualSamples);
  try {
    database = await openDatabase();
    records = await readPhotos();
    if (records.length) {
      demo = false;
      await render(records);
    }
  } catch {
    notice.textContent = '可查看视觉方案，照片保存暂不可用。';
  }
}
initialize();

