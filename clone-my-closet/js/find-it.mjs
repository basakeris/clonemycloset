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
  let overlap = 0;
  const length = Math.min(first.colors.length, second.colors.length);
  for (let index = 0; index < length; index += 1) {
    overlap += Math.min(first.colors[index], second.colors[index]);
  }
  const ratioSimilarity = Math.exp(-Math.abs(Math.log(first.ratio / second.ratio)) * 0.18);
  return Math.max(0, Math.min(1, overlap * 0.88 + ratioSimilarity * 0.12));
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
