
export const noisePhotoId = 'm0298';

export function noiseDimensions(width, height, amount) {
  const scale = 1 - .16 * Math.max(0, Math.min(1, amount));
  return {width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale))};
}

// Stable monochrome grain, concentrated in two soft patches of the frame.
export function addNoise(pixels, width, height, amount) {
  if (!amount) return;
  for (let y = 0; y < height; y++) {
    const v = y / height;
    for (let x = 0; x < width; x++) {
      const u = x / width;
      const strength = Math.max(0, 1 - ((u - .28) / .24)**2 - ((v - .59) / .27)**2,
        1 - ((u - .73) / .2)**2 - ((v - .36) / .19)**2);
      if (!strength) continue;
      const seed = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263);
      const grain = (((Math.imul(seed ^ (seed >>> 13), 1274126177) >>> 16) & 255) / 127.5 - 1);
      const offset = Math.round(grain * strength * amount * 23);
      const index = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) pixels[index + c] += offset;
    }
  }
}

export function renderNoise(canvas, image, amount) {
  const size = noiseDimensions(image.naturalWidth, image.naturalHeight, amount);
  if (canvas.width !== size.width) canvas.width = size.width;
  if (canvas.height !== size.height) canvas.height = size.height;
  const context = canvas.getContext('2d', {willReadFrequently:true});
  context.clearRect(0, 0, size.width, size.height);
  context.drawImage(image, 0, 0, size.width, size.height);
  if (amount) {
    const frame = context.getImageData(0, 0, size.width, size.height);
    addNoise(frame.data, size.width, size.height, amount);
    context.putImageData(frame, 0, 0);
  }
  return size;
}
