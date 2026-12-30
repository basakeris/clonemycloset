/* Bu dosya, kombin oluşturma, karıştırma ve kaydetme mantığını içerir. */
import { loadSavedOutfits, saveSavedOutfits, categoryName } from './storage.js';

export function createEmptyOutfit() {
  return {
    top: '',
    bottom: '',
    shoe: '',
    accessory: ''
  };
}

export function getCategoryItems(items, category) {
  return items.filter((item) => item.category === category);
}

export function randomizeOutfit(items) {
  const categories = ['top', 'bottom', 'shoe', 'accessory'];
  const randomOutfit = {};

  categories.forEach((category) => {
    const matching = items.filter((item) => item.category === category);
    if (matching.length) {
      const selected = matching[Math.floor(Math.random() * matching.length)];
      randomOutfit[category] = selected;
    }
  });

  return randomOutfit;
}

export function outfitSummary(outfit, items) {
  const summary = [];
  const keys = ['top', 'bottom', 'shoe', 'accessory'];

  keys.forEach((key) => {
    const itemId = outfit[key];
    if (!itemId) return;
    const item = items.find((entry) => entry.id === itemId);
    if (item) {
      summary.push({ label: categoryName(key), value: item.name });
    }
  });

  return summary;
}

export async function saveOutfit(outfit, items, layout = {}) {
  const saved = [...loadSavedOutfits()];
  const record = {
    id: Date.now(),
    createdAt: new Date().toISOString(),
    outfit: Object.fromEntries(
      Object.entries(outfit).filter(([, value]) => value)
    ),
    layout: JSON.parse(JSON.stringify(layout))
  };

  const summary = outfitSummary(record.outfit, items);
  saved.unshift({ ...record, summary, title: `Kombin ${saved.length + 1}` });
  await saveSavedOutfits(saved);
  return saved[0];
}

export function formatSavedOutfit(outfit, items) {
  const summary = outfitSummary(outfit, items);
  if (!summary.length) return 'Parça seçilmedi';
  return summary.map((entry) => `${entry.label}: ${entry.value}`).join(' • ');
}
