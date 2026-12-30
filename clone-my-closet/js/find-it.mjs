// Local-only visual descriptors and ranking helpers for Find It in My Closet.
// These are lightweight image features, not a learned CLIP embedding.
export const MATCH_GROUPS = Object.freeze({
  strong: 0.72,
  partial: 0.48
});

export function validateImageFile(file) {
  if (!file || !String(file.type || '').startsWith('image/')) return 'Lütfen bir görsel dosyası seç.';
  if (file.size > 15 * 1024 * 1024) return 'Fotoğraf 15 MB’tan küçük olmalı.';
  return '';
}

export function compareVisualFeatures(first, second) {
  if (!first?.colors?.length || !second?.colors?.length) return 0;
  if (first.kind && second.kind && first.kind !== second.kind) return 0;
  let overlap = 0;
  const length = Math.min(first.colors.length, second.colors.length);
  for (let index = 0; index < length; index += 1) {
    overlap += Math.min(first.colors[index], second.colors[index]);
  }
  const ratioSimilarity = Math.exp(-Math.abs(Math.log(first.ratio / second.ratio)) * 0.18);
  return Math.max(0, Math.min(1, overlap * 0.88 + ratioSimilarity * 0.12));
}

// Remove only a consistent border-connected background. Interior light and dark
// fabric remains part of the descriptor, including on transparent PNGs.
export function describePixels(pixels, width, height) {
  const count = width * height;
  const visible = new Uint8Array(count);
  const border = [];
  const rgba = (i) => Array.from(pixels.slice(i * 4, i * 4 + 4));
  for (let i = 0; i < count; i++) {
    const x = i % width, y = Math.floor(i / width);
    if (pixels[i * 4 + 3] < 32) continue;
    visible[i] = 1;
    if (!x || !y || x === width - 1 || y === height - 1) border.push(i);
  }
  if (border.length >= (2 * width + 2 * height - 4) * 0.65) {
    const buckets = new Map();
    for (const i of border) {
      const [r, g, b] = rgba(i);
      const key = [r, g, b].map(v => Math.round(v / 24)).join(',');
      const bucket = buckets.get(key) || [];
      bucket.push(i);
      buckets.set(key, bucket);
    }
    const dominant = [...buckets.values()].sort((a, b) => b.length - a.length)[0];
    if (count > 4 && dominant && dominant.length >= border.length * 0.65) {
      const bg = rgba(dominant[0]);
      const close = (i) => Math.max(...bg.slice(0, 3).map((v, c) => Math.abs(v - pixels[i * 4 + c]))) <= 28;
      const queue = [];
      const visit = (i) => { if (visible[i] && close(i)) { visible[i] = 0; queue.push(i); } };
      border.forEach(visit);
      for (let n = 0; n < queue.length; n++) {
        const i = queue[n], x = i % width, y = Math.floor(i / width);
        if (x) visit(i - 1);
        if (x < width - 1) visit(i + 1);
        if (y) visit(i - width);
        if (y < height - 1) visit(i + width);
      }
      // A uniform garment or tightly cropped image is not a removable backdrop.
      if (queue.length > count * 0.9) queue.forEach(i => { visible[i] = 1; });
    }
  }
  const colors = new Array(15).fill(0);
  let minX = width, minY = height, maxX = -1, maxY = -1, neutral = 0, total = 0;
  for (let i = 0; i < count; i++) {
    if (!visible[i]) continue;
    const [r, g, b, alpha] = rgba(i);
    const max = Math.max(r, g, b), min = Math.min(r, g, b), delta = max - min;
    const weight = alpha / 255;
    if (delta < 25 || delta / Math.max(1, max) < 0.16) {
      colors[12 + (max < 65 ? 0 : max > 195 ? 2 : 1)] += weight;
      neutral += weight;
    } else {
      let hue = max === r ? (g - b) / delta : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
      hue = (hue * 60 + 360) % 360;
      colors[Math.min(11, Math.floor(hue / 30))] += weight;
    }
    total += weight;
    const x = i % width, y = Math.floor(i / width);
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  if (!total) return null;
  return { colors: colors.map(v => v / total), ratio: (maxX - minX + 1) / (maxY - minY + 1), kind: neutral / total >= 0.75 ? 'neutral' : 'color' };
}

export function categorySimilarity(queryCategory, itemCategory) {
  if (!queryCategory || queryCategory === 'all') return 1;
  return queryCategory === itemCategory ? 1 : 0;
}

export function rankClosetItems(queryFeatures, items, getFeatures, queryCategory = 'all', excludeItemId = '') {
  return items
    .filter((item) => String(item.id) !== String(excludeItemId))
    .map((item) => {
      const features = getFeatures(item);
      if (!features) return null;
      const visualScore = compareVisualFeatures(queryFeatures, features);
      const categoryScore = categorySimilarity(queryCategory, item.category);
      if (!categoryScore) return null;
      // Category is a gate selected by the user; ranking remains visual.
      return { item, score: visualScore, group: matchGroup(visualScore) };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score);
}

export function matchGroup(score) {
  if (score >= MATCH_GROUPS.strong) return 'strong';
  if (score >= MATCH_GROUPS.partial) return 'partial';
  return 'none';
}

export function guessGarmentCategory(width, height) {
  // A deliberately weak hint only; it must never be presented as detection.
  const ratio = width / Math.max(1, height);
  if (ratio > 1.65) return 'shoe';
  if (ratio > 1.12) return 'accessory';
  if (ratio < 0.55) return 'bottom';
  return 'top';
}
