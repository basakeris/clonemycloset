/* Bu dosya, uygulama verilerini localStorage içinde saklar ve örnek kıyafetleri hazırlar. */
const STORAGE_KEYS = Object.freeze({
  items: 'clone-my-closet-items',
  outfits: 'clone-my-closet-outfits',
  calendar: 'clone-my-closet-calendar'
});

const categoryLabels = Object.freeze({
  top: 'Üst',
  bottom: 'Alt',
  shoe: 'Ayakkabı',
  accessory: 'Aksesuar'
});

function svgEnvelope(label, category, light) {
  const bg = light ? '#f3f3f3' : '#111111';
  const fg = light ? '#111111' : '#f9f9f9';
  const categoryText = categoryLabels[category] || 'Kıyafet';
  const bodyShape = category === 'top'
    ? '<path d="M50 45 L42 55 L42 110 L58 110 L58 55 Z M83 45 L75 55 L75 110 L91 110 L91 55 Z M36 60 L64 90 L64 110 L36 110 Z M64 90 L94 60 L94 110 L64 110 Z" fill="'+fg+'" opacity="0.9"/>'
    : category === 'bottom'
      ? '<path d="M42 40 L58 40 L62 110 L38 110 Z M77 40 L93 40 L88 110 L62 110 Z M38 110 L62 110 L66 132 L34 132 Z M62 110 L88 110 L94 132 L66 132 Z" fill="'+fg+'" opacity="0.9"/>'
      : category === 'shoe'
        ? '<rect x="28" y="60" width="48" height="24" rx="8" fill="'+fg+'" opacity="0.9"/><rect x="69" y="60" width="35" height="24" rx="8" fill="'+fg+'" opacity="0.9"/><rect x="40" y="78" width="54" height="12" rx="6" fill="'+fg+'" opacity="0.9"/>'
        : '<circle cx="56" cy="52" r="18" fill="'+fg+'" opacity="0.9"/><path d="M40 70 L68 70 L78 102 L30 102 Z" fill="'+fg+'" opacity="0.9"/>';

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 140">
      <rect width="120" height="140" rx="18" fill="${bg}"/>
      <rect x="12" y="12" width="96" height="116" rx="14" fill="${bg}" stroke="${fg}" opacity="0.14"/>
      <g transform="translate(0 2)">${bodyShape}</g>
      <text x="60" y="128" text-anchor="middle" fill="${fg}" font-size="12" font-family="Arial, sans-serif" letter-spacing="2">${label}</text>
      <text x="60" y="22" text-anchor="middle" fill="${fg}" font-size="7" font-family="Arial, sans-serif" letter-spacing="3">${categoryText}</text>
    </svg>
  `)}`;
}

function makeItem(id, name, category, tone = 'dark') {
  return {
    id,
    name,
    category,
    image: svgEnvelope(name, category, tone === 'light'),
    createdAt: Date.now()
  };
}

const defaultItems = [
  makeItem('top-1', 'Yaka V', 'top', 'dark'),
  makeItem('top-2', 'Düz Tişört', 'top', 'light'),
  makeItem('bottom-1', 'Straight Pantolon', 'bottom'),
  makeItem('bottom-2', 'Jean', 'bottom', 'light'),
  makeItem('shoe-1', 'Sneaker', 'shoe', 'light'),
  makeItem('shoe-2', 'Bot', 'shoe', 'dark'),
  makeItem('accessory-1', 'Kemer', 'accessory', 'dark'),
  makeItem('accessory-2', 'Çanta', 'accessory', 'light')
];

export function categoryName(category) {
  return categoryLabels[category] || 'Kıyafet';
}

export function loadItems() {
  const raw = localStorage.getItem(STORAGE_KEYS.items);
  if (!raw) {
    localStorage.setItem(STORAGE_KEYS.items, JSON.stringify(defaultItems));
    return [...defaultItems];
  }

  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length ? parsed : [...defaultItems];
  } catch (error) {
    console.warn('Kıyafet verisi okunamadı, varsayılan veriler yüklendi.', error);
    return [...defaultItems];
  }
}

export function saveItems(items) {
  localStorage.setItem(STORAGE_KEYS.items, JSON.stringify(items));
}

export function loadSavedOutfits() {
  const raw = localStorage.getItem(STORAGE_KEYS.outfits);
  if (!raw) {
    return [];
  }

  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    console.warn('Kayıtlı kombinler okunamadı.', error);
    return [];
  }
}

export function saveSavedOutfits(outfits) {
  localStorage.setItem(STORAGE_KEYS.outfits, JSON.stringify(outfits));
}

export function loadCalendarPlans() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEYS.calendar) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    console.warn('Takvim planları okunamadı.', error);
    return [];
  }
}

export function saveCalendarPlans(plans) {
  localStorage.setItem(STORAGE_KEYS.calendar, JSON.stringify(plans));
}

export function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function normalizeCategory(value) {
  const key = String(value || '').trim().toLowerCase();
  if (['top', 'üst', 'ust'].includes(key)) return 'top';
  if (['bottom', 'alt', 'bottoms'].includes(key)) return 'bottom';
  if (['shoe', 'shoes', 'ayakkabi', 'ayakkabı'].includes(key)) return 'shoe';
  return 'accessory';
}

export function generatePlaceholderImage(label, category) {
  return svgEnvelope(label, category, true);
}

export { STORAGE_KEYS, categoryLabels, defaultItems };
