const wheel = document.querySelector('.wheel');
const track = document.querySelector('.cards');
const counter = document.querySelector('.counter');
const status = document.querySelector('[role="status"]');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

const addPhotos = document.querySelector('.add-photos');
const photoInput = document.querySelector('.photo-input');
const uploadMessage = document.querySelector('.upload-message');

const settings = document.querySelector('.settings');
const settingsButton = document.querySelector('.link-settings');
const linkForm = settings.querySelector(".settings-link");
const linkMessage = settings.querySelector(".settings-message");
const cards = [];
const photos = new Map();
const gallery = document.querySelector('.gallery');
const galleryBody = gallery.querySelector('.gallery-body');
const galleryGrid = gallery.querySelector('.gallery-grid');

function renderGallery() {
  const entries = [...photos].sort(([left], [right]) => left - right);
  gallery.querySelector('.gallery-count').textContent = entries.length + ' images';
  gallery.querySelector('.gallery-empty').hidden = entries.length > 0;
  const prints = entries.map(([index, photo]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'gallery-print';
    button.dataset.index = index;
    button.classList.toggle('portrait', photo.naturalHeight > photo.naturalWidth);
    const thumb = document.createElement('img');
    thumb.loading = 'lazy';
    thumb.decoding = 'async';
    thumb.src = photo.src;
    thumb.alt = photoDetails.get(index)?.title ?? photo.alt;
    const number = document.createElement('span');
    number.className = 'gallery-print-number';
    number.setAttribute('aria-hidden', 'true');
    number.textContent = String(index + 1).padStart(2, '0');
    button.append(thumb, number);
    return button;
  });
  galleryGrid.replaceChildren(...prints);
}

document.querySelector('.gallery-toggle').addEventListener('click', async () => {
  await savedPhotos;
  if (gallery.open) return;
  renderGallery();
  gallery.showModal();
  galleryBody.scrollTop = 0;
});
gallery.querySelector('.gallery-back').addEventListener('click', () => gallery.close());
galleryGrid.addEventListener('click', event => {
  const button = event.target.closest('.gallery-print');
  if (button) showPhoto(Number(button.dataset.index));
});

const photoDetails = new Map();
const detail = document.querySelector('.photo-detail');
const detailForm = detail.querySelector('form');
const detailPhoto = detail.querySelector('img');
const detailMessage = detail.querySelector('.detail-message');
const saveDetail = detail.querySelector('.detail-save');
const deleteDetail = detail.querySelector('.detail-delete');
const linkTools = detail.querySelector(".detail-link-tools");
const openLink = detail.querySelector(".detail-open-link");
const previewLink = detail.querySelector(".link-preview-toggle");
const linkPreview = detail.querySelector(".link-preview");
let detailIndex;

function closeLinkPreview() {
  linkPreview.hidden = true;
  linkPreview.removeAttribute("src");
  previewLink.setAttribute("aria-expanded", "false");
  previewLink.textContent = "Preview in Frame";
}

previewLink.addEventListener("click", () => {
  if (!linkPreview.hidden) return closeLinkPreview();
  linkPreview.src = openLink.href;
  linkPreview.hidden = false;
  previewLink.setAttribute("aria-expanded", "true");
  previewLink.textContent = "Hide Web Preview";
});

function showPhoto(index) {
  const photo = photos.get(index);
  if (!photo || detail.open) return;
  detailIndex = index;
  const entry = photoDetails.get(detailIndex);
  detailPhoto.parentElement.style.setProperty('--photo-ratio', photo.naturalWidth / photo.naturalHeight);
  detailPhoto.src = photo.src;
  detailPhoto.alt = entry?.title || photo.alt;
  detailForm.elements.title.value = entry?.title ?? (photo.dataset.webUrl ? photo.alt : photo.alt.replace(/\.[^.]+$/, ''));
  const webUrl = photo.dataset.webUrl;
  detail.querySelector('#detail-heading').textContent = webUrl ? 'Web Record' : 'Photo Record';
  linkTools.hidden = !webUrl;
  if (webUrl) openLink.href = webUrl;
  else openLink.removeAttribute("href");
  detailForm.elements.source.value = entry?.source ?? webUrl ?? "";
  detailForm.elements.description.value = entry?.description ?? '';
  detail.querySelector('.detail-dimensions').textContent = photo.naturalWidth + ' × ' + photo.naturalHeight + ' px';
  detailMessage.textContent = '';
  detail.showModal();
  detail.querySelector('.detail-close').focus();
}

detail.querySelector('.detail-close').addEventListener('click', () => detail.close());
detail.addEventListener('click', (event) => { if (event.target === detail) detail.close(); });
detail.addEventListener('close', () => {
  detailPhoto.removeAttribute('src');
  closeLinkPreview();
  detailMessage.textContent = '';
});

deleteDetail.addEventListener('click', async () => {
  const index = detailIndex;
  const photo = photos.get(index);
  if (!photo) return;

  saveDetail.disabled = true;
  deleteDetail.disabled = true;
  try {
    const db = await savedPhotos;
    if (db) {
      await new Promise((resolve, reject) => {
        const transaction = db.transaction(['photos', 'details'], 'readwrite');
        transaction.oncomplete = resolve;
        transaction.onabort = () => reject(transaction.error);
        transaction.objectStore('photos').delete(index);
        transaction.objectStore('details').delete(index);
      });
    }

    photos.delete(index);
    photoDetails.delete(index);
    detail.close();
    paint();
    URL.revokeObjectURL(photo.src);
    if (gallery.open) {
      renderGallery();
      gallery.querySelector('.gallery-back').focus({ preventScroll: true });
    } else {
      wheel.focus({ preventScroll: true });
    }
    status.textContent = 'Photo deleted';
  } catch {
    detailMessage.textContent = 'Could not delete the photo. Try again.';
  } finally {
    saveDetail.disabled = false;
    deleteDetail.disabled = false;
  }
});

detailForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (saveDetail.disabled) return;
  const title = detailForm.elements.title.value.trim();
  if (!title) {
    detailMessage.textContent = 'Enter a photo name.';
    detailForm.elements.title.focus();
    return;
  }
  const entry = {
    title,
    source: detailForm.elements.source.value.trim(),
    description: detailForm.elements.description.value.trim(),
  };
  const index = detailIndex;
  photoDetails.set(index, entry);
  detailPhoto.alt = title;
  const thumbnail = galleryGrid.querySelector('[data-index="' + index + '"] img');
  if (thumbnail) thumbnail.alt = title;
  saveDetail.disabled = true;
  deleteDetail.disabled = true;
  let message = 'Saved';
  try {
    const db = await savedPhotos;
    if (!db) throw new Error('Storage unavailable');
    await new Promise((resolve, reject) => {
      const transaction = db.transaction('details', 'readwrite');
      transaction.oncomplete = resolve;
      transaction.onabort = () => reject(transaction.error);
      transaction.objectStore('details').put(entry, index);
    });
  } catch {
    message = 'Updated for this session. Browser storage is unavailable.';
  } finally {
    saveDetail.disabled = false;
    deleteDetail.disabled = false;
    if (detail.open && detailIndex === index) detailMessage.textContent = message;
  }
});


function appendCard() {
  const card = document.createElement('figure');
  card.className = 'card';
  track.append(card);
  cards.push(card);
}

for (let index = 0; index < 6; index++) appendCard();

function putPhoto(index, image) {
  photos.set(index, image);
}

function loadImage(file) {
  if (file.webUrl) return makeWebPhoto(file);
  const image = new Image();
  image.src = URL.createObjectURL(file);
  image.alt = file.name;
  return image.decode().then(() => image, (error) => {
    URL.revokeObjectURL(image.src);
    throw error;
  });
}

function openPhotos() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('library-wheel', 2);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('photos')) db.createObjectStore('photos');
      db.createObjectStore('details');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

const savedPhotos = openPhotos().then(async (db) => {
  const request = db.transaction('photos').objectStore('photos').openCursor();
  const loads = [];
  await new Promise((resolve, reject) => {
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return resolve();
      const { key, value } = cursor;
      loads.push(loadImage(value).then(image => putPhoto(key, image)).catch(() => {}));
      cursor.continue();
    };
  });
  await Promise.all(loads);
  await new Promise((resolve, reject) => {
    const request = db.transaction('details').objectStore('details').openCursor();
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return resolve();
      photoDetails.set(cursor.key, cursor.value);
      cursor.continue();
    };
  });
  paint();
  return db;
}).catch(() => null);

addPhotos.addEventListener('click', () => photoInput.click());

photoInput.addEventListener('change', async () => {
  const files = Array.from(photoInput.files);
  photoInput.value = '';
  if (!files.length) return;
  addPhotos.disabled = true;
  settingsButton.disabled = true;
  uploadMessage.hidden = true;
  uploadMessage.textContent = '';
  const db = await savedPhotos;
  const loaded = await Promise.allSettled(files.map(loadImage));
  let slot = Math.round(position);
  const added = [];
  for (const [index, result] of loaded.entries()) {
    if (result.status !== 'fulfilled') continue;
    while (photos.has(slot)) slot++;
    putPhoto(slot, result.value);
    added.push({ slot, file: files[index] });
    slot++;
  }
  if (added.length) {
    clearTimeout(settleTimer);
    target = added[0].slot;
    snap();
    if (db) {
      try {
        await new Promise((resolve, reject) => {
          const transaction = db.transaction('photos', 'readwrite');
          transaction.oncomplete = resolve;
          transaction.onabort = () => reject(transaction.error);
          const store = transaction.objectStore('photos');
          for (const { slot, file } of added) store.put(file, slot);
        });
      } catch {
        uploadMessage.textContent = 'Photos added. Browser storage could not save them.';
      }
    } else {
      uploadMessage.textContent = 'Photos added for this session.';
    }
  }
  if (!added.length || added.length < files.length) {
    uploadMessage.textContent = added.length ? 'Some photos could not be opened.' : 'These photos could not be opened.';
  }
  uploadMessage.hidden = !uploadMessage.textContent;
  addPhotos.disabled = false;
  settingsButton.disabled = false;
});
const limit = (value, min, max) => Math.min(max, Math.max(min, value));
let position = 0;
let target = 0;
let active = -1;
let radius = 0;
let swipeSpacing = 0;
const anglePerCard = Math.PI / 10;
let frame = 0;
let lastFrame = 0;
let settleTimer = 0;
let drag;
let pointerX = 0;
let pointerY = 0;
let leanX = 0;
let leanY = 0;

function paint() {
  const focus = Math.round(position);
  const start = Math.floor(position) - 2;
  for (const [slot, card] of cards.entries()) {
    const index = start + slot;
    const offset = index - position;
    const distance = Math.abs(offset);
    const visible = distance < 3;
    card.hidden = !visible;
    card.style.visibility = visible ? 'visible' : 'hidden';
    card.setAttribute('aria-hidden', String(index !== focus));
    if (!visible) continue;

    const photo = photos.get(index);
    if (card.firstElementChild?.src !== photo?.src) {
      card.replaceChildren(...(photo ? [photo.cloneNode()] : []));
      if (card.firstElementChild) card.firstElementChild.draggable = false;
    }
    card.dataset.index = index;
    card.toggleAttribute('data-photo', Boolean(photo));

    const angle = offset * anglePerCard;
    const x = Math.sin(angle) * radius;
    const y = (1 - Math.cos(angle)) * radius;
    const influence = Math.exp(-distance * distance * 1.8);
    card.style.zIndex = String(100 - Math.round(distance * 10));
    card.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%) rotate(${offset * 21.5}deg) rotateY(${leanX * influence * 3}deg) rotateX(${leanY * influence * -3}deg)`;
  }

  if (focus !== active) {
    active = focus;
    counter.textContent = String(focus + 1).padStart(2, '0');
  }
}

function tick(now) {
  frame = 0;
  const elapsed = lastFrame ? Math.min(50, now - lastFrame) : 16;
  lastFrame = now;
  const amount = reducedMotion.matches ? 1 : 1 - Math.exp(-elapsed / (drag ? 42 : 105));
  position += (target - position) * amount;
  leanX += (pointerX - leanX) * amount;
  leanY += (pointerY - leanY) * amount;
  const moving = Math.max(Math.abs(target - position), Math.abs(pointerX - leanX),
    Math.abs(pointerY - leanY)) > 0.001;
  if (!moving) {
    position = target;
    lastFrame = 0;
  }
  paint();
  if (moving) requestPaint();
}

function requestPaint() {
  if (!frame) frame = requestAnimationFrame(tick);
}

function measure() {
  radius = wheel.clientWidth * 0.984;
  swipeSpacing = Math.sin(anglePerCard) * radius;
  paint();
}

function snap() {
  target = Math.max(0, Math.round(target));
  const description = photos.get(target)?.alt ?? 'Empty frame';
  status.textContent = description + ', ' + (target + 1);
  requestPaint();
}

function step(direction) {
  clearTimeout(settleTimer);
  target = Math.round(target) + direction;
  snap();
}

document.addEventListener('wheel', (event) => {
  if (event.ctrlKey || drag || detail.open || gallery.open || settings.open) return;
  event.preventDefault();
  const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
  const multiplier = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? wheel.clientHeight : 1;
  target = Math.max(0, target + limit(delta * multiplier / 160, -4, 4));
  clearTimeout(settleTimer);
  settleTimer = setTimeout(snap, 170);
  requestPaint();
}, { passive: false });

wheel.addEventListener('pointerdown', (event) => {
  if (!event.isPrimary || event.button !== 0) return;
  clearTimeout(settleTimer);
  target = position;
  drag = {
    id: event.pointerId, x: event.clientX, y: event.clientY, start: position,
    index: Number(event.target.closest('.card[data-photo]')?.dataset.index), moved: false,
  };
  wheel.setPointerCapture(event.pointerId);
  wheel.classList.add('is-dragging');
});

wheel.addEventListener('pointermove', (event) => {
  if (drag?.id === event.pointerId) {
    const horizontal = drag.x - event.clientX;
    const vertical = drag.y - event.clientY;
    if (!drag.moved && Math.hypot(horizontal, vertical) < 6) return;
    drag.moved = true;
    const travel = Math.abs(horizontal) >= Math.abs(vertical) ? horizontal : vertical;
    const spacing = event.pointerType === 'mouse' ? Math.min(280, swipeSpacing) : swipeSpacing;
    target = Math.max(0, drag.start + travel / spacing);
  } else if (!drag && event.pointerType === 'mouse' && !reducedMotion.matches) {
    pointerX = event.clientX / wheel.clientWidth * 2 - 1;
    pointerY = event.clientY / wheel.clientHeight * 2 - 1;
  }
  requestPaint();
});

function stopDrag(event) {
  if (drag?.id !== event.pointerId) return;
  const finished = drag;
  drag = undefined;
  wheel.classList.remove('is-dragging');
  snap();
  const closeToStart = Math.hypot(event.clientX - finished.x, event.clientY - finished.y) < 6;
  if (event.type === 'pointerup' && !finished.moved && closeToStart) showPhoto(finished.index);
}

for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  wheel.addEventListener(type, stopDrag);
}

wheel.addEventListener('pointerleave', () => {
  pointerX = 0;
  pointerY = 0;
  requestPaint();
});

document.addEventListener('keydown', (event) => {
  if (event.altKey || event.metaKey || event.ctrlKey || drag || detail.open || gallery.open || settings.open) return;
  if (event.key === 'Enter' && document.activeElement === wheel) {
    showPhoto(Math.round(position));
    return;
  }
  const direction = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key];
  if (!direction) return;
  event.preventDefault();
  step(direction);
});


window.addEventListener('resize', measure);
measure();

async function makeWebPhoto({ webUrl, name }) {
  const url = new URL(webUrl);
  const image = new Image();
  image.alt = name;
  image.dataset.webUrl = webUrl;
  image.referrerPolicy = 'no-referrer';

  if (/\.(?:avif|gif|jpe?g|png|webp|svg|bmp|ico)$/i.test(url.pathname)) {
    image.src = webUrl;
    let timeout;
    try {
      await Promise.race([
        image.decode(),
        new Promise((_, reject) => {
          timeout = setTimeout(() => reject(new Error('Image timed out')), 4000);
        }),
      ]);
      return image;
    } catch {
      // A link card is still available when the image host blocks loading.
    } finally {
      clearTimeout(timeout);
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = 900;
  canvas.height = 620;
  const context = canvas.getContext('2d');
  context.fillStyle = '#25221e';
  context.fillRect(0, 0, 900, 620);
  context.strokeStyle = '#9f9071';
  context.lineWidth = 2;
  context.strokeRect(36, 36, 828, 548);
  context.fillStyle = '#f4ead2';
  context.font = '28px monospace';
  context.fillText('WEB / LINK ↗', 72, 110);
  context.font = 'bold 58px sans-serif';
  const characters = Array.from(name);
  for (let row = 0; row < 3 && row * 13 < characters.length; row++) {
    const line = characters.slice(row * 13, (row + 1) * 13).join('');
    context.fillText(line + (row === 2 && characters.length > 39 ? '…' : ''), 72, 245 + row * 73, 756);
  }
  context.font = '27px monospace';
  context.fillText(url.hostname, 72, 525, 756);
  image.src = canvas.toDataURL('image/png');
  await image.decode();
  return image;
}

settingsButton.addEventListener('click', () => {
  linkMessage.textContent = '';
  settings.showModal();
});
settings.querySelector('.settings-close').addEventListener('click', () => settings.close());

linkForm.addEventListener('submit', async event => {
  event.preventDefault();
  const submit = linkForm.querySelector('button[type="submit"]');
  if (submit.disabled) return;

  const url = URL.parse(linkForm.elements.url.value.trim());
  if (!url || !['https:', 'http:'].includes(url.protocol) || url.username || url.password) {
    linkMessage.textContent = 'Enter a valid HTTP or HTTPS URL.';
    return;
  }

  submit.disabled = true;
  linkMessage.textContent = 'Adding…';
  try {
    const record = { webUrl: url.href, name: linkForm.elements.title.value.trim() || url.hostname };
    const db = await savedPhotos;
    const image = await makeWebPhoto(record);
    if (!db) throw new Error('Storage unavailable');

    let slot = Math.round(position);
    while (photos.has(slot)) slot++;
    await new Promise((resolve, reject) => {
      const transaction = db.transaction('photos', 'readwrite');
      transaction.oncomplete = resolve;
      transaction.onabort = () => reject(transaction.error);
      transaction.objectStore('photos').add(record, slot);
    });
    putPhoto(slot, image);
    clearTimeout(settleTimer);
    target = slot;
    snap();
    linkForm.reset();
    settings.close();
    wheel.focus({ preventScroll: true });
  } catch {
    linkMessage.textContent = 'Could not save the link. Try again.';
  } finally {
    submit.disabled = false;
  }
});
