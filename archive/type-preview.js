(() => {
  const key = 'archive-typography-preview';
  const mode = new URLSearchParams(location.search).get('type');
  let preview = mode !== 'original';
  try {
    if (mode === 'gallery') sessionStorage.setItem(key, 'gallery');
    else if (mode === 'original') sessionStorage.setItem(key, 'original');
    else preview = sessionStorage.getItem(key) !== 'original';
  } catch {
    // The explicit preview link still works if browser storage is unavailable.
  }
  if (preview) document.documentElement.dataset.archiveType = 'gallery';
})();
