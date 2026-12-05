if (parent !== window) {
  savedPhotos.then(async () => {
    if (photos.size || !parent.visualSamples) return;
    const sample = parent.visualSamples[0];
    const image = new Image();
    image.src = new URL(sample.src, parent.location.href).href;
    image.alt = sample.title;
    await image.decode();
    putPhoto(0, image);
    paint();
  });
}
