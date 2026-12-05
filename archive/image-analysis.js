(() => {
  const subjectTerms = [
    ['Vessel', /\b(ship|boat|ferry|sailboat|vessel|barge|yacht)s?\b|船/i],
    ['Building', /\b(house|houses|building|built|facade|church|temple|tower|bridge|apartment|architecture)s?\b/i],
    ['People', /\b(people|person|portrait|man|woman|child|crowd|men|women|children)\b/i],
    ['Scene', /\b(mountain|river|coast|beach|forest|landscape|street|market|harbou?r|ocean|lake)s?\b/i],
  ];
  const visualTerms = [
    ['Harbour or waterfront', /\b(harbou?r|port|dock|waterfront)\b/i],
    ['Water reflections', /\b(reflections?|reflected)\b/i],
    ['Silhouettes', /\bsilhouettes?\b/i],
    ['Fog or haze', /\b(fog|mist|haze|hazy)\b/i],
    ['Dawn or dusk', /\b(dawn|dusk|sunrise|sunset|twilight)\b/i],
    ['Motion blur', /\b(motion blur|blurred motion)\b/i],
  ];

  async function coordinates(file) {
    if (file.type !== 'image/jpeg') return null;
    try {
      const data = new DataView(await file.slice(0, 1024 * 1024).arrayBuffer());
      if (data.getUint16(0) !== 0xffd8) return null;
      for (let at = 2; at + 10 < data.byteLength;) {
        const marker = data.getUint16(at);
        const length = data.getUint16(at + 2);
        const end = at + 2 + length;
        if (marker === 0xffda || length < 2 || end > data.byteLength) return null;
        if (marker === 0xffe1 && length >= 16 && data.getUint32(at + 4) === 0x45786966 && data.getUint16(at + 8) === 0) {
          const tiff = new DataView(data.buffer, at + 10, end - at - 10);
          const order = tiff.getUint16(0);
          if (order !== 0x4949 && order !== 0x4d4d) return null;
          const little = order === 0x4949;
          const short = offset => tiff.getUint16(offset, little);
          const long = offset => tiff.getUint32(offset, little);
          if (short(2) !== 42) return null;
          function entry(directory, tag) {
            const count = short(directory);
            for (let i = 0; i < count; i++) {
              const offset = directory + 2 + i * 12;
              if (short(offset) === tag) return offset;
            }
          }
          const pointer = entry(long(4), 0x8825);
          if (pointer === undefined) return null;
          const gps = long(pointer + 8);
          function axis(refTag, valueTag, positive, negative) {
            const ref = entry(gps, refTag), value = entry(gps, valueTag);
            if (ref === undefined || value === undefined || short(ref + 2) !== 2 || long(ref + 4) !== 2 ||
                short(value + 2) !== 5 || long(value + 4) !== 3) return NaN;
            const sign = String.fromCharCode(tiff.getUint8(ref + 8));
            if (sign !== positive && sign !== negative) return NaN;
            const offset = long(value + 8);
            const fraction = i => long(offset + i * 8) / long(offset + i * 8 + 4);
            const minutes = fraction(1), seconds = fraction(2);
            if (minutes >= 60 || seconds >= 60) return NaN;
            return (fraction(0) + minutes / 60 + seconds / 3600) * (sign === negative ? -1 : 1);
          }
          const lat = axis(1, 2, 'N', 'S'), lon = axis(3, 4, 'E', 'W');
          return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? {lat, lon} : null;
        }
        at = end;
      }
    } catch {}
    return null;
  }

  function classify(caption, filename, sample, location, gps) {
    const visualSubject = subjectTerms.find(([,pattern]) => pattern.test(caption));
    const filenameSubject = subjectTerms.find(([,pattern]) => pattern.test(filename));
    const subject = visualSubject || filenameSubject;
    const observations = visualTerms.filter(([,pattern]) => pattern.test(caption)).map(([term]) => term);
    if (sample.colour === 'predominantly monochrome') observations.push('Predominantly monochrome');
    if (sample.contrast) observations.push('Strong foreground contrast');
    return {
      subject: subject?.[0],
      subjectSource: visualSubject ? 'image estimate' : filenameSubject ? 'filename clue' : '',
      place: location?.name, placeSource: location?.source, gps, observations,
    };
  }

  window.ArchiveImageAnalysis = { coordinates, classify };
  window.appendImportAnalysis = function appendImportAnalysis(parent, analysis) {
    if (!analysis) return;
    const notes = document.createElement('details');
    notes.className = 'analysis-notes';
    const summary = document.createElement('summary');
    summary.textContent = 'Import analysis';
    notes.append(summary);
    function line(text) {
      const p = document.createElement('p');
      if (text) p.textContent = text;
      notes.append(p);
      return p;
    }
    line(analysis.subject ? 'Subject · ' + analysis.subject + ' (' + analysis.subjectSource + ')' : 'Subject · Undetermined');
    if (analysis.place) line('Place · ' + analysis.place + ' (' + analysis.placeSource + ')');
    if (analysis.gps) {
      const {lat, lon} = analysis.gps;
      const link = document.createElement('a');
      link.href = 'https://www.openstreetmap.org/?mlat=' + lat + '&mlon=' + lon + '#map=15/' + lat + '/' + lon;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = 'Open camera GPS on map';
      line().append(link);
    } else if (!analysis.place) line('Place · Undetermined');
    if (analysis.observations.length) line('Visual observations · ' + analysis.observations.join(', '));
    line('Editing history · Unverified from the image alone');
    parent.append(notes);
  };
})();
