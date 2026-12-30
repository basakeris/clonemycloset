/* Dolap verileri IndexedDB'de, görseller Blob olarak saklanır. */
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

export { svgEnvelope };
function svgEnvelope(label, category, light) {
  const bg = '#fffaf5';
  const fg = light ? '#b28d9c' : '#68516f';
  const shapes = {
    top: '<path d="M46 42 Q60 51 74 42 L92 49 106 72 88 81 81 68 82 112 Q60 117 38 112 L39 68 32 81 14 72 28 49 Z"/><path d="M46 42 Q60 67 74 42" fill="none" stroke="#fffaf5" stroke-width="3"/>',
    bottom: '<path d="M39 32 H81 L87 119 65 119 60 66 55 119 33 119 Z"/><path d="M39 40 H81 M60 40 V58" fill="none" stroke="#fffaf5" stroke-width="2"/>',
    shoe: '<path d="M20 81 L34 58 49 65 62 77 96 85 Q106 88 106 100 H17 Q13 91 20 81 Z"/><path d="M17 99 H106 M45 70 L39 79 M52 75 L46 84 M59 80 L53 89" fill="none" stroke="#fffaf5" stroke-width="3"/>',
    accessory: label === 'Kemer'
      ? '<path d="M15 65 Q60 45 105 65 V81 Q60 61 15 81 Z"/><rect x="48" y="54" width="24" height="23" rx="4" fill="none" stroke="#fffaf5" stroke-width="4"/>'
      : '<path d="M32 62 H88 L96 111 Q60 120 24 111 Z"/><path d="M43 66 V51 Q60 25 77 51 V66" fill="none" stroke="currentColor" stroke-width="6"/>'
  };
  const bodyShape = shapes[category] || shapes.accessory;

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 140">
      <rect width="120" height="140" rx="18" fill="${bg}"/>
      <g fill="${fg}" color="${fg}" stroke-linejoin="round">${bodyShape}</g>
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

const PROFILE_KEY = 'clone-my-closet-profile-image';
let database;
let current = { items: [], outfits: [], calendar: [], profile: '' };
let writes = Promise.resolve();
const urls = new Map();
const sourceBlobs = new Map();

function storageError(cause) {
  const error = new Error('Kayıt yapılamadı. Tarayıcı depolama alanını ve izinlerini kontrol et.', { cause });
  error.name = 'StorageWriteError';
  return error;
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('clone-my-closet', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('state');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(storageError(request.error));
    request.onblocked = () => reject(storageError());
  });
}

function readDatabase() {
  return new Promise((resolve, reject) => {
    const tx = database.transaction('state', 'readonly');
    const request = tx.objectStore('state').get('closet');
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(storageError(tx.error));
    tx.onerror = () => {};
  });
}

function writeDatabase(value, verified = true) {
  return new Promise((resolve, reject) => {
    const tx = database.transaction('state', 'readwrite');
    tx.objectStore('state').put(value, 'closet');
    tx.objectStore('state').put(verified, 'migration-verified');
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(storageError(tx.error));
    tx.onerror = () => {};
  });
}

function migrationVerified() {
  return new Promise((resolve, reject) => {
    const tx = database.transaction('state', 'readonly');
    const request = tx.objectStore('state').get('migration-verified');
    tx.oncomplete = () => resolve(request.result === true);
    tx.onabort = () => reject(storageError(tx.error));
  });
}

// Keep the UI's image URLs usable while persisting only binary image data.
async function mapImages(value, convert, key = '') {
  if (key === 'image' || key === 'profile') return value ? convert(value) : '';
  if (Array.isArray(value)) return Promise.all(value.map(entry => mapImages(entry, convert)));
  if (value && typeof value === 'object' && !(value instanceof Blob)) {
    const entries = await Promise.all(Object.entries(value).map(async ([k, v]) => [k, await mapImages(v, convert, k)]));
    return Object.fromEntries(entries);
  }
  return value;
}

async function toBlob(source) {
  if (source instanceof Blob) return source;
  if (sourceBlobs.has(source)) return sourceBlobs.get(source);
  if (typeof source !== 'string' || !/^(data:image\/|blob:)/.test(source)) {
    throw new Error('Desteklenmeyen görsel kaynağı.');
  }
  const response = await fetch(source);
  if (!response.ok) throw new Error('Görsel okunamadı.');
  const blob = await response.blob();
  sourceBlobs.set(source, blob);
  return blob;
}

async function hydrate(value) {
  return mapImages(value, blob => {
    if (!(blob instanceof Blob)) return blob;
    if (!urls.has(blob)) {
      const url = URL.createObjectURL(blob);
      urls.set(blob, url);
      sourceBlobs.set(url, blob);
    }
    return urls.get(blob);
  });
}

export async function initStorage() {
  database = await openDatabase();
  const stored = await readDatabase();
  if (stored && await migrationVerified()) {
    current = await hydrate(stored);
    return;
  }
  const keys = [...Object.values(STORAGE_KEYS), PROFILE_KEY];
  const legacy = keys.map(key => localStorage.getItem(key));
  const parse = (raw, fallback) => raw === null ? fallback : JSON.parse(raw);
  // A malformed legacy record must never be overwritten or removed.
  const initial = {
    items: parse(legacy[0], [...defaultItems]),
    outfits: parse(legacy[1], []),
    calendar: parse(legacy[2], []),
    profile: legacy[3] || ''
  };
  validateState(initial);
  const binary = await mapImages(initial, toBlob);
  await writeDatabase(binary, false);
  const verified = await readDatabase();
  if (!verified || await stateSignature(verified) !== await stateSignature(binary)) {
    throw storageError();
  }
  await writeDatabase(verified, true);
  current = await hydrate(verified);
  keys.forEach((key, i) => {
    try { if (localStorage.getItem(key) === legacy[i]) localStorage.removeItem(key); } catch {}
  });
}

async function stateSignature(value) {
  const encode = async blob => {
    const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
    return { type: blob.type, hash: Array.from(new Uint8Array(digest)).join(',') };
  };
  return JSON.stringify(await mapImages(value, encode));
}

function validateState(value) {
  if (!value || !Array.isArray(value.items) || !Array.isArray(value.outfits) ||
      !Array.isArray(value.calendar) || typeof value.profile !== 'string') {
    throw new Error('Eski kayıt biçimi geçersiz. Mevcut veriler korunuyor.');
  }
}

function update(patch) {
  const operation = writes.then(async () => {
    try {
      const next = { ...current, ...patch };
      const binary = await mapImages(next, toBlob);
      await writeDatabase(binary);
      current = await hydrate(binary);
    } catch (error) { throw storageError(error); }
  });
  writes = operation.catch(() => {});
  return operation;
}

export const loadItems = () => current.items;
export const loadSavedOutfits = () => current.outfits;
export const loadCalendarPlans = () => current.calendar;
export const loadProfile = () => current.profile;
export const saveItems = items => update({ items });
export const saveSavedOutfits = outfits => update({ outfits });
export const saveCalendarPlans = calendar => update({ calendar });
export const saveProfile = profile => update({ profile });
export const saveChanges = patch => update(patch);

export async function resizeStoredPhoto(source, maxSide = 1000) {
  const image = new Image();
  image.src = source;
  await image.decode();
  const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Fotoğraf küçültülemedi.');
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/png');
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
