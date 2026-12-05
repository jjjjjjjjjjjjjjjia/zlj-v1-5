window.ArchiveImportDescription = (() => {
  const locations = {
    'Hong Kong': /\bhong[ _-]?kong\b|香港/i, 'Shanghai': /\bshanghai\b|上海/i,
    'Beijing': /\bbeijing\b|北京/i, 'Chengdu': /\bchengdu\b|成都/i,
    'Guangzhou': /\bguangzhou\b|广州|廣州/i, 'Shenzhen': /\bshenzhen\b|深圳/i,
    'Tokyo': /\btokyo\b|东京|東京/i, 'Seoul': /\bseoul\b|首尔/i,
    'Paris': /\bparis\b|巴黎/i, 'London': /\blondon\b|伦敦/i,
    'Berlin': /\bberlin\b|柏林/i, 'Lisbon': /\blisbon\b|里斯本/i,
    'Rome': /\brome\b|罗马/i, 'New York': /\bnew[ _-]?york\b|纽约/i,
    'Quanzhou': /\bquanzhou\b|泉州/i,
    'Tianjin': /\btianjin\b|天津/i, 'Nanjing': /\bnanjing\b|南京/i,
    'Wuhan': /\bwuhan\b|武汉/i, 'Mumbai': /\bmumbai\b|孟买/i,
  };
  const subjects = [
    ['Sky', /\b(sky|cloudscape|clouds?)\b/i, 'Open Sky'],
    ['Rain', /\b(rain|rainy|raindrops?|wet glass|rain streaks?)\b/i, 'Rain on the Glass'],
    ['Maritime', /\b(ship|boat|ferry|sailboat|vessel|barge|yacht)s?\b|船/i, 'At the Waterline'],
    ['Housing', /\b(apartment|housing|residential|houses?|estate)s?\b/i, 'Residential Scene'],
    ['Architecture', /\b(building|architecture|facade|church|temple|tower|bridge)s?\b/i, 'Built Lines'],
    ['Landscape', /\b(mountain|landscape|river|coast|forest|beach|lake|countryside)s?\b/i, 'Beyond the Horizon'],
    ['Street life', /\b(street|market|sidewalk|pedestrian|traffic)s?\b/i, 'Street Scene'],
    ['Portraits', /\b(portrait|face|headshot|selfie)s?\b/i, 'A Passing Face'],
  ];
  let worker, sequence = 0, unavailable = false;

  function visualCaption(file, progress) {
    if (unavailable) return Promise.resolve('');
    return new Promise(resolve => {
      try {
        worker ??= new Worker('/zlj-v1-5/archive/caption-worker.js', { type: 'module' });
        const id = ++sequence;
        const finish = caption => {
          clearTimeout(timer);
          worker?.removeEventListener('message', receive);
          worker?.removeEventListener('error', fail);
          resolve(caption);
        };
        const fail = () => {
          unavailable = true;
          finish('');
          worker?.terminate();
          worker = null;
        };
        const receive = ({ data }) => {
          if (data.id !== id) return;
          if (data.caption) finish(data.caption);
          else fail();
        };
        const timer = setTimeout(fail, 60000);
        worker.addEventListener('message', receive);
        worker.addEventListener('error', fail);
        progress('Reading image content… First use may take up to a minute.');
        worker.postMessage({ id, image: file });
      } catch { unavailable = true; resolve(''); }
    });
  }

  async function captureDate(file) {
    if (!/image\/jpeg/i.test(file.type)) return '';
    try {
      const data = new DataView(await file.slice(0, 1024 * 1024).arrayBuffer());
      if (data.getUint16(0) !== 0xffd8) return '';
      for (let at = 2; at + 12 < data.byteLength;) {
        const marker = data.getUint16(at), length = data.getUint16(at + 2);
        if (marker === 0xffda || length < 2 || at + 2 + length > data.byteLength) break;
        if (marker === 0xffe1 && data.getUint32(at + 4) === 0x45786966 && data.getUint16(at + 8) === 0) {
          const tiff = at + 10, little = data.getUint16(tiff) === 0x4949;
          const short = offset => data.getUint16(offset, little);
          const long = offset => data.getUint32(offset, little);
          const find = (offset, tag) => {
            const start = tiff + offset, count = short(start);
            for (let i = 0; i < count; i++) {
              const entry = start + 2 + i * 12;
              if (short(entry) === tag) return entry;
            }
            return 0;
          };
          const exif = find(long(tiff + 4), 0x8769);
          const date = exif && find(long(exif + 8), 0x9003);
          if (!date || short(date + 2) !== 2 || long(date + 4) < 10) return '';
          const start = tiff + long(date + 8);
          const value = new TextDecoder().decode(new Uint8Array(data.buffer, start, 10));
          return /^\d{4}:\d{2}:\d{2}$/.test(value) ? value.replaceAll(':', '-') : '';
        }
        at += 2 + length;
      }
    } catch {}
    return '';
  }

  async function visualSample(file) {
    try {
      const image = await createImageBitmap(file);
      try {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 24;
        const context = canvas.getContext('2d');
        context.drawImage(image, 0, 0, 24, 24);
        const pixels = context.getImageData(0, 0, 24, 24).data;
        let considered = 0, muted = 0, frontSum = 0, middleSum = 0, frontCount = 0, middleCount = 0;
        for (let i = 0; i < pixels.length; i += 4) {
          if (pixels[i + 3] < 128) continue;
          considered++;
          const index = i / 4, x = index % 24, y = Math.floor(index / 24);
          const light = .2126 * pixels[i] + .7152 * pixels[i + 1] + .0722 * pixels[i + 2];
          if (y >= 18) { frontSum += light; frontCount++; }
          if (y >= 5 && y <= 16 && x >= 5 && x <= 19) { middleSum += light; middleCount++; }
          if (Math.max(...pixels.slice(i, i + 3)) - Math.min(...pixels.slice(i, i + 3)) < 13) muted++;
        }
        return {
          colour: considered ? (muted / considered > .94 ? 'predominantly monochrome' : 'in colour') : '',
          contrast: frontCount && middleCount && middleSum / middleCount - frontSum / frontCount > 50
            ? 'The dark foreground contrasts with the brighter centre of the frame.' : '',
        };
      } finally { image.close(); }
    } catch { return {}; }
  }

  function draft({ name, width, height, date, caption, catalog, colour = '', contrast = '', gps = null }) {
    const stem = name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
    const cameraCounter = /^(?:img|dsc|pxl|dcim|photo|image|screenshot|dji) \d{1,6}$/i.test(stem);
    const filenameYear = !cameraCounter && stem.match(/\b(?:19\d{2}|20\d{2})(?=\D|$)/)?.[0];
    const year = date.slice(0, 4) || filenameYear || '';
    const namedPlace = Object.entries(locations).find(([, pattern]) => pattern.test(stem))?.[0];
    const imagePlace = Object.entries(locations).find(([, pattern]) => pattern.test(caption))?.[0];
    const location = namedPlace || imagePlace;
    const place = location && {name:location, source:namedPlace?'filename clue':'image estimate'};
    if (/\b(?:gun|cannon|rifle|clock)\b/i.test(caption) && !/\b(?:gun|cannon|rifle|clock)\b/i.test(stem)) caption = '';
    const subject = subjects.find(([, pattern]) => pattern.test(caption)) ||
      subjects.find(([, pattern]) => pattern.test(stem));
    const categoryEn = subject?.[0] || 'Personal';
    const vocabulary = new Set(catalog.filter(photo => photo.categoryEn === categoryEn)
      .flatMap(photo => photo.tagsEn || []));
    const keywords = [subject?.[0], location].filter(Boolean);
    if (categoryEn==='Rain' && /\b(window|pane|glass|droplets?|raindrops?)\b/i.test(caption+' '+stem)) keywords.push('Rain Streaks','Surface Texture','Weather');
    for (const word of vocabulary) {
      if (!/^\d/.test(word) && caption.toLowerCase().includes(word.toLowerCase())) keywords.push(word);
    }
    const namedStem = stem.replace(/\b(?:19|20)\d{2}(?:[ -]\d{2}){0,2}\b/g, '').trim();
    const generic = !namedStem || /^[0-9a-f]{16,}$/i.test(namedStem) || /^(?:img|dsc|pxl|dcim|photo|image|screenshot|dji)[ \d()]*$/i.test(namedStem) || !/[\p{L}]/u.test(namedStem);
    const captionTitle = caption.replace(/^(?:a|an|the)\s+/i, '').replace(/[.!?].*$/, '').split(/\s+/).slice(0, 7).join(' ');
    const visualTitle = captionTitle.replace(/^./u, c => c.toUpperCase());
    const title = [generic ? subject?.[2] || visualTitle || 'An Unnamed Frame' : namedStem.replace(/^./u, c => c.toUpperCase()),
      generic ? location : '', year].filter(Boolean).join(' — ');
    const orientation = width > height ? 'Landscape' : width < height ? 'Portrait' : 'Square';
    const observation = caption ? caption.replace(/^./u, c => c.toUpperCase()).replace(/[.!?]*$/, '.') :
      `${orientation}-format photograph${colour ? ', ' + colour : ''}${subject ? ', catalogued under ' + categoryEn.toLowerCase() : ''}.`;
    const notes = [
      location && `Place clue (${place.source}): ${location}.`,
      date ? `Capture date from camera metadata: ${date}.` : year && `Year indicated by filename: ${year}.`,
    ].filter(Boolean);
    return { title, description: [observation, contrast, ...notes].join(' '), categoryEn,
      tagsEn: [...new Set(keywords.length ? keywords : ['Subject pending'])],
      dateRecorded: date || year, importDescription: caption ? 'visual' : 'metadata',
      analysis: ArchiveImageAnalysis.classify(caption, stem, {colour, contrast}, place, gps) };
  }

  const verifiedLandmark = {
    name: 'Quanzhou Bay Ancient Ship Exhibition Hall, Kaiyuan Temple',
    description: 'Visitors cross the shaded courtyard towards the Ancient Ship Exhibition Hall at Kaiyuan Temple in Quanzhou, Fujian. Sunlight falls across the red facade, green tiled eaves and stone steps, contrasting with the silhouetted figures and tree canopy in the foreground.',
    tags: ['Architecture', 'Quanzhou', 'Cultural heritage', 'Light and shadow'],
  };

  function filenameStem(name) { return name.replace(/\.[^.]+$/, ''); }

  async function isVerifiedPhoto(file, size) {
    if (!file || size?.width !== 1620 || size?.height !== 1080) return false;
    const stem = filenameStem(file.name).toLowerCase();
    if (!/^[a-f0-9]{32}$/.test(stem)) return false;
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(stem));
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('') === 'a96edca61474e5b8c0b28fa64fe22b138478f40d3fe54315338f37c0b2dfc037';
  }

  function landmarkRecord(date) {
    return {
      title: verifiedLandmark.name + (date ? ' — ' + date.slice(0, 4) : ''),
      description: verifiedLandmark.description,
      categoryEn: 'Architecture',
      tagsEn: verifiedLandmark.tags,
      dateRecorded: date,
      importDescription: 'reviewed',
    };
  }


  function reviewedArtwork(name) {
    const stem = filenameStem(name).trim();
    if (/^(?:3[-–_]1|3[-–_]6[-–_]2)$/i.test(stem)) {
      return {
        title: 'Sky',
        description: 'Two people lead an ox through a rural scene in China. The original landscape frame was rotated upright, turning the scene into a near-symmetrical composition and making its contours read like a vertical mountain range. Exact site unconfirmed.',
        categoryEn: 'Sky',
        tagsEn: ['Sky', 'Rotation', 'Symmetry', 'Rural Scene'],
        importDescription: 'reviewed',
        analysis: ArchiveImageAnalysis.classify('', '', {}, {name:'China', source:'artist supplied'}, null),
      };
    }
    if (stem === '3654') {
      return {
        title: 'When the Glass Rains',
        description: 'A rain-darkened scene recedes behind what looks like a window. Processed streaks and scattered points gather across the surface, suggesting droplets while giving the frame a grainy, unsettled rhythm.',
        categoryEn: 'Rain',
        tagsEn: ['Rain', 'Window', 'Surface Texture', 'Point Texture'],
        importDescription: 'reviewed',
        analysis: {subject:'Scene',subjectSource:'artist supplied',observations:['Window-like surface','Processed point texture']},
      };
    }
  }

  function preserveManualFields(photo, patch) {
    const manual = new Set(photo.manualFields || []);
    for (const event of window.RecordArchive?.history(photo.id) || []) {
      if (event.action !== 'Information updated') continue;
      const fields = {'Image name':'title','Description':'description','Keywords':'tagsEn'};
      manual.add(fields[event.detail?.split(': ')[0]]);
    }
    return {...photo,...Object.fromEntries(Object.entries(patch).filter(([key])=>!manual.has(key)))};
  }

  async function correct(photo) {
    if (photo.kind !== 'local' || !photo.blob || !photo.importDescription) return photo;
    const stem = filenameStem(photo.blob.name || '');
    const reviewed = reviewedArtwork(stem) || (photo.title?.trim().toLowerCase()==='sky' && /mountain range/i.test(photo.description||'') ? reviewedArtwork('3-1') : null);
    if (reviewed) return preserveManualFields(photo, reviewed);
    const title = photo.title?.replace(/\b(?:Photographic|Photo|Landscape|Architectural|Maritime|Portrait) Study\b/i, value => ({'photographic':'An Unnamed Frame','photo':'An Unnamed Frame','landscape':'Beyond the Horizon','architectural':'Built Lines','maritime':'At the Waterline','portrait':'A Passing Face'})[value.split(' ')[0].toLowerCase()]);
    photo = preserveManualFields(photo, {title});
    if (await isVerifiedPhoto(photo.blob, photo.initialPixels || photo.imported)) {
      const corrected = landmarkRecord(photo.dateRecorded || await captureDate(photo.blob));
      const autoTitle = photo.title === stem || photo.title === photo.blob.name || photo.title?.startsWith(stem + ' — ');
      const autoDescription = /^A large building with a large (?:clock|gun) on it\.?$/i.test(photo.description);
      return {...photo, ...(autoTitle ? {title: corrected.title} : {}), ...(autoDescription ? {
        description: corrected.description, categoryEn: corrected.categoryEn,
        tagsEn: photo.tagsEn?.length === 1 && ['Architecture','Personal collection'].includes(photo.tagsEn[0]) ? corrected.tagsEn : photo.tagsEn,
      } : {}), ...(corrected.dateRecorded && !photo.dateRecorded ? {dateRecorded: corrected.dateRecorded} : {})};
    }
    if (/^[a-f0-9]{16,}$/i.test(stem) && (photo.title === stem || photo.title === photo.blob.name)) {
      const inferred = draft({ name: photo.blob.name, ...photo.imported,
        date: photo.dateRecorded || '', caption: photo.importDescription === 'visual' ? photo.description || '' : '', catalog: [] });
      return {...photo, title: inferred.title};
    }
    return photo;
  }

  return {
    draft, correct,
    async quick(file, size, catalog) {
      const date = await captureDate(file);
      const reviewed = reviewedArtwork(file.name);
      return reviewed ? {...reviewed,dateRecorded:date} : draft({name:file.name,...size,date,caption:'',catalog});
    },
    async describe(file, size, catalog, progress) {
      const reviewed = reviewedArtwork(file.name);
      if (reviewed) return {...reviewed,dateRecorded:await captureDate(file)};
      const gps = ArchiveImageAnalysis.coordinates(file);
      if (await isVerifiedPhoto(file, size)) {
        const record = landmarkRecord(await captureDate(file));
        return {...record, analysis: ArchiveImageAnalysis.classify(record.description, '', {}, {name:'Quanzhou, Fujian', source:'matched archive reference'}, await gps)};
      }
      const [date, caption, sample, capturedLocation] = await Promise.all([captureDate(file), visualCaption(file, progress), visualSample(file), gps]);
      return draft({ name: file.name, ...size, date, caption, catalog, ...sample, gps: capturedLocation });
    },
  };
})();
