// Preview either the original photo or the background-removed result.
export async function createPhotoEditor(canvas, originalUrl, cutoutUrl) {
  const load = async url => {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  };
  const [original, cutout] = await Promise.all([load(originalUrl), load(cutoutUrl)]);
  const scale = Math.min(1, 1000 / Math.max(original.naturalWidth, original.naturalHeight));
  canvas.width = Math.max(1, Math.round(original.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(original.naturalHeight * scale));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const draw = image => { ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.drawImage(image, 0, 0, canvas.width, canvas.height); };
  draw(original);
  const source = ctx.getImageData(0, 0, canvas.width, canvas.height);
  draw(cutout);
  const mask = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const output = new ImageData(new Uint8ClampedArray(source.data), canvas.width, canvas.height);
  let mode = 'cutout';
  function reset(next) {
    mode = next;
    for (let i = 3; i < output.data.length; i += 4) output.data[i] = next === 'original' ? source.data[i] : mask.data[i];
    ctx.putImageData(output, 0, 0);
  }
  reset('cutout');
  return {
    reset,
    get mode() { return mode; },
    exportImage() { return canvas.toDataURL('image/png'); }
  };
}
