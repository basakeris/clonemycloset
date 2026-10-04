const MAX_SOURCE_SIZE = 1200;
const OUTPUT_SIZE = 800;
const BACKGROUND_TOLERANCE = 68;

function averageCornerColor(pixels, width, height, cornerX, cornerY) {
  const patchSize = Math.min(8, width, height);
  let red = 0;
  let green = 0;
  let blue = 0;
  let samples = 0;

  for (let y = 0; y < patchSize; y += 1) {
    for (let x = 0; x < patchSize; x += 1) {
      const sampleX = cornerX === 0 ? x : width - 1 - x;
      const sampleY = cornerY === 0 ? y : height - 1 - y;
      const offset = (sampleY * width + sampleX) * 4;
      red += pixels[offset];
      green += pixels[offset + 1];
      blue += pixels[offset + 2];
      samples += 1;
    }
  }

  return [red / samples, green / samples, blue / samples];
}

function clearCornerBackground(imageData, width, height) {
  const pixels = imageData.data;
  const pixelCount = width * height;
  const visited = new Uint8Array(pixelCount);
  const queue = new Int32Array(pixelCount);
  const corners = [
    [0, 0],
    [width - 1, 0],
    [0, height - 1],
    [width - 1, height - 1]
  ];
  const toleranceSquared = BACKGROUND_TOLERANCE ** 2;

  corners.forEach(([cornerX, cornerY], cornerIndex) => {
    const marker = 1 << cornerIndex;
    const target = averageCornerColor(pixels, width, height, cornerX, cornerY);
    const startIndex = cornerY * width + cornerX;
    let readIndex = 0;
    let writeIndex = 0;
    queue[writeIndex++] = startIndex;
    visited[startIndex] |= marker;

    while (readIndex < writeIndex) {
      const pixelIndex = queue[readIndex++];
      const offset = pixelIndex * 4;
      const red = pixels[offset] - target[0];
      const green = pixels[offset + 1] - target[1];
      const blue = pixels[offset + 2] - target[2];

      if (red * red + green * green + blue * blue > toleranceSquared) continue;
      pixels[offset + 3] = 0;

      const x = pixelIndex % width;
      const left = pixelIndex - 1;
      const right = pixelIndex + 1;
      const above = pixelIndex - width;
      const below = pixelIndex + width;

      if (x > 0 && !(visited[left] & marker)) {
        visited[left] |= marker;
        queue[writeIndex++] = left;
      }
      if (x < width - 1 && !(visited[right] & marker)) {
        visited[right] |= marker;
        queue[writeIndex++] = right;
      }
      if (pixelIndex >= width && !(visited[above] & marker)) {
        visited[above] |= marker;
        queue[writeIndex++] = above;
      }
      if (pixelIndex < pixelCount - width && !(visited[below] & marker)) {
        visited[below] |= marker;
        queue[writeIndex++] = below;
      }
    }
  });
}

function findGarmentBounds(pixels, width, height) {
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (pixels[(y * width + x) * 4 + 3] <= 10) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  }

  if (right < left || bottom < top) {
    throw new Error('Kıyafet bulunamadı. Fotoğrafı daha kontrast bir zeminde tekrar çek.');
  }

  return { left, top, right, bottom };
}

export async function createWhiteBackgroundImage(source) {
  const image = await createImageBitmap(source);
  const scale = Math.min(1, MAX_SOURCE_SIZE / Math.max(image.width, image.height));
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  const sourceCanvas = document.createElement('canvas');
  sourceCanvas.width = width;
  sourceCanvas.height = height;
  const sourceContext = sourceCanvas.getContext('2d', { willReadFrequently: true });

  if (!sourceContext) {
    image.close();
    throw new Error('Fotoğraf işlenemedi.');
  }

  sourceContext.drawImage(image, 0, 0, width, height);
  image.close();

  const imageData = sourceContext.getImageData(0, 0, width, height);
  clearCornerBackground(imageData, width, height);
  const bounds = findGarmentBounds(imageData.data, width, height);
  sourceContext.putImageData(imageData, 0, 0);

  const garmentWidth = bounds.right - bounds.left + 1;
  const garmentHeight = bounds.bottom - bounds.top + 1;
  const centerX = (bounds.left + bounds.right) / 2;
  const centerY = (bounds.top + bounds.bottom) / 2;
  const cropSize = Math.max(garmentWidth, garmentHeight) * 1.2;
  const outputScale = OUTPUT_SIZE / cropSize;
  const outputCanvas = document.createElement('canvas');
  outputCanvas.width = OUTPUT_SIZE;
  outputCanvas.height = OUTPUT_SIZE;
  const outputContext = outputCanvas.getContext('2d');

  if (!outputContext) throw new Error('Sonuç görseli oluşturulamadı.');

  outputContext.fillStyle = '#FFFFFF';
  outputContext.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
  outputContext.drawImage(
    sourceCanvas,
    OUTPUT_SIZE / 2 - centerX * outputScale,
    OUTPUT_SIZE / 2 - centerY * outputScale,
    width * outputScale,
    height * outputScale
  );

  return outputCanvas.toDataURL('image/jpeg', 0.92);
}