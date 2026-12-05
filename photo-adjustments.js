const photoAdjustments = (() => {
  const dialog = document.querySelector('.photo-adjuster');
  const form = dialog.querySelector('form');
  const notice = form.querySelector('.adjust-status');
  const preview = form.querySelector('.adjust-preview img');
  const previewCanvas = form.querySelector('.adjust-preview canvas');
  const recordHistory = document.querySelector('.adjust-history');
  const openFromRecord = document.querySelector('.open-photo-adjust');
  const original = {
    pixels: 100, clarity: 0, saturation: 100, brightness: 100,
    contrast: 100, opacity: 100, tone: 'original', temperature: 0, tint: 0,
  };
  const labels = {
    pixels: '像素比例', clarity: '清晰度', saturation: '饱和度',
    brightness: '亮度', contrast: '明暗对比', opacity: '透明度',
    tone: '色调预设', temperature: '色温', tint: '色调',
  };
  const tones = {
    original: ['原色', ''],
    teal: ['蓝绿', 'sepia(.28) hue-rotate(139deg)'],
    'light-green': ['浅绿', 'sepia(.24) hue-rotate(53deg) brightness(1.06)'],
    'yellow-blue': ['黄蓝', 'url(#tone-yellow-blue)'],
  };
  const models = new WeakMap();
  const filterDefs = document.querySelector('.photo-filters defs');
  const colorCorrections = new WeakMap();
  let colorFilterCount = 0;
  const archiveEdits = new Map();
  let editing;
  let recordButton;
  let previewFrame;

  const rulers = new Map();
  const toolButtons = [...form.querySelectorAll('.adjust-tool')];
  for (const button of toolButtons) {
    const key = button.dataset.tool;
    const panel = document.getElementById(button.getAttribute('aria-controls'));
    const input = form.elements[key];
    const min = Number(input.min);
    const max = Number(input.max);
    const neutral = Math.round((original[key] - min) / (max - min) * 40);
    const bars = panel.querySelector('.adjust-bars');
    const ticks = Array.from({ length: 41 }, (_, index) => {
      const tick = document.createElement('span');
      tick.style.setProperty('--tick-height', (index % 10 === 0 ? 25 : index % 5 === 0 ? 19 : 12) + 'px');
      tick.classList.toggle('is-neutral', index === neutral);
      return tick;
    });
    bars.append(...ticks);
    rulers.set(key, { min, max, ticks, panel, output: panel.querySelector('output') });
    button.addEventListener('click', () => {
      for (const other of toolButtons) {
        const selected = other === button;
        other.setAttribute('aria-pressed', String(selected));
        rulers.get(other.dataset.tool).panel.hidden = !selected;
      }
    });
  }

  function readHistory(id) {
    if (!id) return [];
    if (!archiveEdits.has(id)) {
      let history = [];
      try {
        const stored = JSON.parse(localStorage.getItem('archive-photo-edits:' + id));
        if (Array.isArray(stored)) history = stored;
      } catch {
        // The history remains available for the current page when storage is unavailable.
      }
      archiveEdits.set(id, history);
    }
    return archiveEdits.get(id);
  }

  function savedParams(model) {
    return { ...original, ...model.history.at(-1)?.params };
  }

  function sizeAt(image, percent) {
    return [image.naturalWidth, image.naturalHeight]
      .map(dimension => Math.max(1, Math.round(dimension * percent / 100)));
  }

  function clarityFilter(value) {
    if (!value) return '';
    if (value < 0) return 'blur(' + (-value / 35) + 'px)';
    const id = 'archive-sharpen-' + value;
    if (!document.getElementById(id)) {
      const ns = 'http://www.w3.org/2000/svg';
      const filter = document.createElementNS(ns, 'filter');
      const kernel = document.createElementNS(ns, 'feConvolveMatrix');
      const amount = value / 160;
      filter.setAttribute('id', id);
      filter.setAttribute('color-interpolation-filters', 'sRGB');
      kernel.setAttribute('order', '3');
      kernel.setAttribute('preserveAlpha', 'true');
      kernel.setAttribute('kernelMatrix', [0, -amount, 0, -amount, 1 + 4 * amount, -amount, 0, -amount, 0].join(' '));
      filter.append(kernel);
      filterDefs.append(filter);
    }
    return 'url(#' + id + ')';
  }


  function colorFilter(source, temperature, tint) {
    if (!temperature && !tint) return '';
    let correction = colorCorrections.get(source);
    if (!correction) {
      const ns = 'http://www.w3.org/2000/svg';
      const filter = document.createElementNS(ns, 'filter');
      const transfer = document.createElementNS(ns, 'feComponentTransfer');
      filter.id = 'photo-color-' + (++colorFilterCount);
      filter.setAttribute('color-interpolation-filters', 'sRGB');
      const channels = ['R', 'G', 'B'].map(channel => {
        const curve = document.createElementNS(ns, 'feFunc' + channel);
        curve.setAttribute('type', 'linear');
        transfer.append(curve);
        return curve;
      });
      filter.append(transfer);
      filterDefs.append(filter);
      correction = { filter, channels };
      colorCorrections.set(source, correction);
    }
    const warmth = temperature / 100;
    const magenta = tint / 100;
    const slopes = [
      1 + warmth * .20 + magenta * .09,
      1 - magenta * .20,
      1 - warmth * .22 + magenta * .10,
    ];
    correction.channels.forEach((curve, i) => curve.setAttribute('slope', slopes[i].toFixed(4)));
    return 'url(#' + correction.filter.id + ')';
  }

  function updateRulers(params, image) {
    for (const [key, ruler] of rulers) {
      const value = params[key];
      const index = Math.round((value - ruler.min) / (ruler.max - ruler.min) * (ruler.ticks.length - 1));
      ruler.active?.classList.remove('is-active');
      ruler.active = ruler.ticks[index];
      ruler.active?.classList.add('is-active');
      ruler.output.textContent = format(key, value);
      if (key === 'pixels') ruler.output.title = sizeAt(image, value).join(' × ') + ' px';
    }
  }

  function applyPreview(image, canvas, source, params) {
    const filters = [
      clarityFilter(params.clarity),
      tones[params.tone][1],
      colorFilter(source, params.temperature, params.tint),
      'saturate(' + params.saturation + '%)',
      'brightness(' + params.brightness + '%)',
      'contrast(' + params.contrast + '%)',
    ].filter(Boolean).join(' ');
    let pixelated = false;
    if (params.pixels < 100) {
      const [width, height] = sizeAt(source, params.pixels);
      const limit = Math.min(1, 1800 / Math.max(width, height));
      const w = Math.max(1, Math.round(width * limit));
      const h = Math.max(1, Math.round(height * limit));
      const key = [source.src, w, h].join('|');
      const ctx = canvas.getContext('2d');
      if (ctx) {
        if (canvas.dataset.sample !== key) {
          canvas.width = w;
          canvas.height = h;
          ctx.drawImage(source, 0, 0, w, h);
          canvas.dataset.sample = key;
        }
        pixelated = true;
      }
    }
    canvas.hidden = !pixelated;
    image.style.visibility = pixelated ? 'hidden' : '';
    const surface = pixelated ? canvas : image;
    surface.style.filter = filters;
    surface.style.opacity = params.opacity / 100;
  }

  function detach(button) {
    const model = models.get(button);
    if (!model) return;
    if (editing === model) dialog.close();
    model.canvas.remove();
    colorCorrections.get(model.image)?.filter.remove();
    models.delete(button);
  }

  function attach(button, image, id) {
    const prior = models.get(button);
    const history = prior && prior.id === id ? prior.history : readHistory(id);
    detach(button);
    const canvas = document.createElement('canvas');
    canvas.className = 'node-pixels';
    canvas.hidden = true;
    canvas.setAttribute('aria-hidden', 'true');
    button.append(canvas);
    const model = { button, image, canvas, id, history };
    models.set(button, model);
    applyPreview(image, canvas, image, savedParams(model));
    if (recordButton === button) showHistory(button);
  }

  function format(key, value) {
    if (key === 'tone') return tones[value][0];
    if (['clarity', 'temperature', 'tint'].includes(key)) return (value > 0 ? '+' : '') + value;
    return value + '%';
  }

  function describeChanges(before, after, image) {
    return Object.keys(original).filter(key => before[key] !== after[key]).map(key => {
      const comparison = key === 'pixels'
        ? sizeAt(image, before.pixels).join(' × ') + ' → ' + sizeAt(image, after.pixels).join(' × ') + ' px (' + before.pixels + '% → ' + after.pixels + '%)'
        : format(key, before[key]) + ' → ' + format(key, after[key]);
      return labels[key] + ' ' + comparison;
    });
  }

  function showHistory(button) {
    recordButton = button;
    const model = models.get(button);
    openFromRecord.hidden = !model;
    recordHistory.replaceChildren();
    recordHistory.hidden = !model?.history.length;
    if (recordHistory.hidden) return;
    const heading = document.createElement('h3');
    heading.textContent = '传播调节记录';
    const list = document.createElement('ol');
    for (const entry of model.history) {
      const row = document.createElement('li');
      const label = document.createElement('strong');
      label.textContent = '第 ' + entry.round + ' 次传播';
      const changes = document.createElement('p');
      changes.textContent = entry.changes.join('；') || '记录了传播预期';
      row.append(label, changes);
      if (entry.next) {
        const next = document.createElement('p');
        next.textContent = '下一次传播预期 ' + entry.next;
        row.append(next);
      }
      list.append(row);
    }
    recordHistory.append(heading, list);
  }

  function values() {
    return Object.fromEntries(Object.keys(original).map(key => {
      const input = form.elements[key];
      return [key, key === 'tone' ? input.value : Number(input.value)];
    }));
  }

  function fill(params) {
    for (const [key, value] of Object.entries(params)) form.elements[key].value = value;
  }

  function refreshPreview() {
    if (!editing) return;
    const params = values();
    const { image, canvas } = editing;
    applyPreview(image, canvas, image, params);
    applyPreview(preview, previewCanvas, image, params);
    updateRulers(params, image);
  }

  function openAdjuster(button) {
    const model = models.get(button);
    if (!model || dialog.open) return;
    editing = model;
    fill(savedParams(model));
    notice.textContent = '';
    form.elements.next.value = '';
    preview.referrerPolicy = 'no-referrer';
    preview.src = model.image.src;
    dialog.showModal();
    refreshPreview();
  }

  document.querySelector('.graph').addEventListener('contextmenu', event => {
    const button = event.target.closest('.graph-node');
    if (!models.has(button)) return;
    event.preventDefault();
    openAdjuster(button);
  });
  openFromRecord.addEventListener('click', () => openAdjuster(recordButton));
  form.querySelector('.adjust-close').addEventListener('click', () => dialog.close());
  form.querySelector('.adjust-reset').addEventListener('click', () => {
    fill(original);
    refreshPreview();
  });
  form.querySelector('.adjust-params').addEventListener('input', () => {
    if (!previewFrame) previewFrame = requestAnimationFrame(() => {
      previewFrame = undefined;
      refreshPreview();
    });
  });

  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!editing) return;
    const params = values();
    const changes = describeChanges(savedParams(editing), params, editing.image);
    const next = form.elements.next.value.trim();
    if (!changes.length && !next) {
      notice.textContent = '请先调整参数，或填写下一次传播预期。';
      return;
    }
    const { history, id, button } = editing;
    history.push({ round: (history.at(-1)?.round ?? 0) + 1, changes, next, params });
    if (id) {
      try {
        localStorage.setItem('archive-photo-edits:' + id, JSON.stringify(history));
      } catch {
        document.querySelector('.link-status').textContent = '传播记录已添加，浏览器存储不可用，本次打开有效。';
      }
    }
    if (recordButton === button) showHistory(button);
    dialog.close();
  });

  dialog.addEventListener('close', () => {
    cancelAnimationFrame(previewFrame);
    previewFrame = undefined;
    if (editing) applyPreview(editing.image, editing.canvas, editing.image, savedParams(editing));
    preview.removeAttribute('src');
    previewCanvas.hidden = true;
    editing = undefined;
  });

  return { attach, detach, showHistory };
})();
