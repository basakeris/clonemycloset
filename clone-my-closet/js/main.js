/* Bu dosya, uygulamanın genel akışını, kullanıcı etkileşimlerini ve ekran render işlemlerini yönetir. */
import {
  loadItems,
  saveItems,
  loadSavedOutfits,
  saveSavedOutfits,
  readFileAsDataUrl,
  normalizeCategory,
  categoryName
} from './storage.js';
import {
  getVisibleItems,
  getItemById,
  renderGrid,
  renderSearchResults,
  choiceMarkup
} from './closet.js';
import {
  createEmptyOutfit,
  getCategoryItems,
  randomizeOutfit,
  saveOutfit
} from './outfit.js?v=shuffle-visual-1';
import { createWhiteBackgroundImage } from './image-processing.js';

const state = {
  screen: 'home',
  filter: 'all',
  items: [],
  outfits: [],
  outfit: createEmptyOutfit(),
  outfitLayout: {},
  selectedSlot: null,
  searchQuery: ''
};

let selectedCollageKey = null;

function showAddToast() {
  const toast = document.getElementById('add-success-toast');
  if (!toast) return;

  toast.classList.remove('hidden');
  toast.style.display = 'block';
  toast.style.opacity = '1';

  clearTimeout(toast._hideTimer);
  toast._hideTimer = setTimeout(() => {
    toast.classList.add('hidden');
    toast.style.display = 'none';
    toast.style.opacity = '0';
  }, 1600);
}

const screens = {
  home: document.getElementById('screen-home'),
  menu: document.getElementById('screen-menu'),
  closet: document.getElementById('screen-closet'),
  create: document.getElementById('screen-create'),
  add: document.getElementById('screen-add'),
  shuffle: document.getElementById('screen-shuffle'),
  search: document.getElementById('screen-search'),
  saved: document.getElementById('screen-saved'),
  camera: document.getElementById('screen-camera'),
  preview: document.getElementById('screen-preview'),
  category: document.getElementById('screen-category')
};

const imageInputs = [
  document.getElementById('item-image-gallery'),
  document.getElementById('item-image-camera')
];

let cameraStream = null;
let cameraFacingMode = 'environment';
let flashEnabled = false;
let originalPhoto = '';
let cleanedPhoto = '';
let photoToSave = '';

function init() {
  state.items = loadItems();
  state.outfits = loadSavedOutfits();

  bindEvents();
  renderCloset();
  renderSavedOutfits();
  renderCreateScreen();
  renderSearchResultsPanel();
  showScreen('home');
}

function bindEvents() {
  document.getElementById('start-button').addEventListener('click', () => showScreen('menu'));

  document.querySelectorAll('[data-target]').forEach((button) => {
    button.addEventListener('click', () => {
      showScreen(button.dataset.target);
    });
  });

  document.querySelectorAll('[data-back]').forEach((button) => {
    button.addEventListener('click', () => {
      showScreen(button.dataset.back);
    });
  });

  document.querySelectorAll('.filter-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      state.filter = tab.dataset.filter;
      document.querySelectorAll('.filter-tab').forEach((item) => item.classList.toggle('active', item === tab));
      renderCloset();
    });
  });

  document.querySelectorAll('.slot-selector').forEach((slot) => {
    slot.addEventListener('click', () => {
      const slotKey = slot.dataset.slot;
      state.selectedSlot = slotKey;
      openSelectionModal(slotKey);
    });
  });

  document.getElementById('save-outfit-button').addEventListener('click', () => {
    if (!state.outfit.top || !state.outfit.bottom || !state.outfit.shoe) {
      alert('En az üst, alt ve ayakkabı seçmelisiniz.');
      return;
    }

    const layout = getCurrentCollageLayout();
    const saved = saveOutfit(state.outfit, state.items, layout);
    saved.layout = layout;
    state.outfits = [saved, ...loadSavedOutfits().filter((item) => item.id !== saved.id)];
    saveSavedOutfits(state.outfits);
    state.outfit = createEmptyOutfit();
    state.outfitLayout = {};
    selectedCollageKey = null;
    renderCreateScreen();
    renderSavedOutfits();
    showScreen('saved');
  });

  document.getElementById('view-saved-outfits-button').addEventListener('click', () => {
    renderSavedOutfits();
    showScreen('saved');
  });

  document.getElementById('collage-smaller').addEventListener('click', () => {
    adjustSelectedCollageItem((layout) => {
      layout.scale = Math.max(0.5, layout.scale - 0.1);
    });
  });
  document.getElementById('collage-larger').addEventListener('click', () => {
    adjustSelectedCollageItem((layout) => {
      layout.scale = Math.min(1.8, layout.scale + 0.1);
    });
  });
  document.getElementById('collage-rotate').addEventListener('click', () => {
    adjustSelectedCollageItem((layout) => {
      layout.rotation = (layout.rotation + 15) % 360;
    });
  });
  document.getElementById('collage-reset').addEventListener('click', resetSelectedCollageItem);

  document.querySelectorAll('[data-image-source]').forEach((button) => {
    button.addEventListener('click', () => {
      if (button.dataset.imageSource === 'camera') {
        openCamera();
        return;
      }
      document.getElementById('item-image-gallery').click();
    });
  });

  imageInputs.forEach((input) => {
    input.addEventListener('change', async (event) => {
      const [file] = event.target.files;
      if (!file) return;
      await processPhoto(file);
    });
  });

  document.getElementById('capture-camera-button').addEventListener('click', captureCameraPhoto);
  document.getElementById('switch-camera-button').addEventListener('click', () => {
    cameraFacingMode = cameraFacingMode === 'environment' ? 'user' : 'environment';
    openCamera();
  });
  document.getElementById('toggle-flash-button').addEventListener('click', toggleCameraFlash);
  document.getElementById('native-camera-button').addEventListener('click', () => {
    document.getElementById('item-image-camera').click();
  });
  document.getElementById('retake-photo-button').addEventListener('click', openCamera);
  document.getElementById('use-cleaned-button').addEventListener('click', () => {
    if (!cleanedPhoto) return;
    photoToSave = cleanedPhoto;
    showScreen('category');
  });
  document.getElementById('use-original-button').addEventListener('click', () => {
    if (!originalPhoto) return;
    photoToSave = originalPhoto;
    showScreen('category');
  });
  document.querySelectorAll('[data-add-category]').forEach((button) => {
    button.addEventListener('click', () => saveNewGarment(button.dataset.addCategory));
  });

  document.getElementById('shuffle-button').addEventListener('click', () => {
    const result = randomizeOutfit(state.items);
    const container = document.getElementById('shuffle-result');
    const selectedItems = Object.entries(result).filter(([, item]) => item?.image);

    container.replaceChildren();
    if (!selectedItems.length) {
      const empty = document.createElement('p');
      empty.className = 'collage-empty';
      empty.textContent = 'Dolabında gösterilecek kıyafet yok.';
      container.append(empty);
      return;
    }

    selectedItems.forEach(([key, item]) => {
      const layout = collageDefaults[key];
      const image = document.createElement('img');
      image.className = 'saved-collage-item shuffle-collage-item';
      image.src = item.image;
      image.alt = `${categoryName(key)}: ${item.name}`;
      image.style.left = `${layout.x}%`;
      image.style.top = `${layout.y}%`;
      image.style.width = `${layout.width}%`;
      image.style.zIndex = layout.zIndex;
      image.style.setProperty('--scale', layout.scale);
      image.style.setProperty('--rotation', `${layout.rotation}deg`);
      container.append(image);
    });
  });

  document.getElementById('search-input').addEventListener('input', (event) => {
    state.searchQuery = event.target.value;
    renderSearchResultsPanel();
  });

  document.getElementById('close-modal').addEventListener('click', closeModal);
  document.getElementById('choice-modal').addEventListener('click', (event) => {
    if (event.target.id === 'choice-modal') closeModal();
  });

  document.getElementById('choice-list').addEventListener('click', (event) => {
    const button = event.target.closest('[data-choice-id]');
    if (!button) return;
    const selectedId = button.dataset.choiceId;
    if (!state.selectedSlot) return;

    state.outfit[state.selectedSlot] = selectedId;
    renderCreateScreen();
    closeModal();
  });
}

function stopCamera() {
  if (cameraStream) {
    cameraStream.getTracks().forEach((track) => track.stop());
    cameraStream = null;
  }
  const video = document.getElementById('camera-video');
  if (video) video.srcObject = null;
  const captureButton = document.getElementById('capture-camera-button');
  if (captureButton) captureButton.disabled = true;
}

async function openCamera() {
  stopCamera();
  flashEnabled = false;
  const flashButton = document.getElementById('toggle-flash-button');
  flashButton.classList.remove('is-active');
  flashButton.setAttribute('aria-label', 'Flaşı aç');
  flashButton.title = 'Flaşı aç';
  showScreen('camera');

  const message = document.getElementById('camera-message');
  const nativeCameraButton = document.getElementById('native-camera-button');
  const video = document.getElementById('camera-video');
  const cameraStage = document.querySelector('.camera-stage');
  message.classList.add('hidden');
  nativeCameraButton.classList.add('hidden');
  cameraStage.classList.remove('is-live');

  if (!navigator.mediaDevices?.getUserMedia) {
    message.textContent = 'Canlı kamera rehberi güvenli bağlantı gerektiriyor. Telefon kamerası açılıyor; fotoğrafı düz zeminden, çerçevenin köşelerine değdirmeden çek.';
    message.classList.remove('hidden');
    nativeCameraButton.classList.remove('hidden');
    document.getElementById('item-image-camera').click();
    return;
  }

  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: cameraFacingMode } },
      audio: false
    });
    video.srcObject = cameraStream;
    await video.play();
    cameraStage.classList.add('is-live');
    document.getElementById('capture-camera-button').disabled = false;
  } catch (error) {
    stopCamera();
    message.textContent = error.name === 'NotAllowedError'
      ? 'Kamera izni verilmedi. Tarayıcı ayarlarından izin ver veya galeriden fotoğraf seç.'
      : 'Kamera açılamadı. Tekrar dene, telefon kamerasını kullan veya galeriden fotoğraf seç.';
    message.classList.remove('hidden');
    nativeCameraButton.classList.remove('hidden');
  }
}

async function toggleCameraFlash() {
  const track = cameraStream?.getVideoTracks()[0];
  const capabilities = track?.getCapabilities?.();
  const flashButton = document.getElementById('toggle-flash-button');

  if (!track || !capabilities?.torch) {
    showCameraError('Flaş bu cihazda veya tarayıcıda desteklenmiyor.');
    return;
  }

  flashEnabled = !flashEnabled;
  try {
    await track.applyConstraints({ advanced: [{ torch: flashEnabled }] });
    flashButton.classList.toggle('is-active', flashEnabled);
    flashButton.setAttribute('aria-label', flashEnabled ? 'Flaşı kapat' : 'Flaşı aç');
    flashButton.title = flashEnabled ? 'Flaşı kapat' : 'Flaşı aç';
  } catch (error) {
    flashEnabled = false;
    showCameraError('Flaş açılamadı. Kameranın flaş ayarlarını kontrol et.');
  }
}

async function captureCameraPhoto() {
  const video = document.getElementById('camera-video');
  if (!video.videoWidth || !video.videoHeight) return;

  const canvas = document.createElement('canvas');
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
  const photo = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
  if (!photo) {
    showCameraError('Fotoğraf alınamadı. Tekrar çek veya galeriden bir fotoğraf seç.');
    return;
  }
  await processPhoto(photo);
}

function showCameraError(text) {
  const message = document.getElementById('camera-message');
  message.textContent = text;
  message.classList.remove('hidden');
}

async function processPhoto(source) {
  stopCamera();
  const overlay = document.getElementById('processing-overlay');
  const errorMessage = document.getElementById('processing-error');
  const cleanedPreview = document.getElementById('cleaned-preview');
  const cleanedEmpty = document.getElementById('cleaned-preview-empty');
  const originalPreview = document.getElementById('original-preview');
  const useCleanedButton = document.getElementById('use-cleaned-button');

  overlay.classList.remove('hidden');
  errorMessage.classList.add('hidden');
  cleanedEmpty.classList.add('hidden');
  cleanedPreview.classList.remove('hidden');
  useCleanedButton.disabled = false;
  await new Promise((resolve) => requestAnimationFrame(resolve));

  originalPhoto = '';
  cleanedPhoto = '';
  originalPreview.removeAttribute('src');

  try {
    originalPhoto = await readFileAsDataUrl(source);
    originalPreview.src = originalPhoto;
    cleanedPhoto = await createWhiteBackgroundImage(source);
    cleanedPreview.src = cleanedPhoto;
  } catch (error) {
    console.error('Arka plan temizlenemedi.', error);
    if (originalPhoto) originalPreview.src = originalPhoto;
    cleanedPreview.classList.add('hidden');
    cleanedEmpty.classList.remove('hidden');
    errorMessage.textContent = 'Arka plan silinemedi, tekrar dene ya da olduğu gibi kullan.';
    errorMessage.classList.remove('hidden');
    useCleanedButton.disabled = true;
  } finally {
    imageInputs.forEach((input) => {
      input.value = '';
    });
    overlay.classList.add('hidden');
  }

  showScreen('preview');
}

function saveNewGarment(category) {
  if (!photoToSave) return;
  const nextItem = {
    id: `${category}-${Date.now()}`,
    name: categoryName(category),
    category: normalizeCategory(category),
    image: photoToSave,
    createdAt: Date.now()
  };

  state.items = [nextItem, ...state.items];
  saveItems(state.items);
  renderCloset();
  renderSearchResultsPanel();
  renderCreateScreen();
  originalPhoto = '';
  cleanedPhoto = '';
  photoToSave = '';
  showScreen('closet');
  showAddToast();
}

function openSelectionModal(slotKey) {
  const modal = document.getElementById('choice-modal');
  const list = document.getElementById('choice-list');
  const items = getCategoryItems(state.items, slotKey === 'accessory' ? 'accessory' : slotKey);

  if (!items.length) {
    list.innerHTML = '<div class="empty-state">Bu kategori için ürün yok.</div>';
    modal.classList.remove('hidden');
    return;
  }

  list.innerHTML = choiceMarkup(items, state.outfit[slotKey]);
  modal.classList.remove('hidden');
}

function closeModal() {
  document.getElementById('choice-modal').classList.add('hidden');
  state.selectedSlot = null;
}

function showScreen(screenName) {
  if (state.screen === 'camera' && screenName !== 'camera') stopCamera();
  Object.entries(screens).forEach(([key, element]) => {
    element.classList.toggle('hidden', key !== screenName);
    if (key === screenName) {
      element.classList.add('active');
    } else {
      element.classList.remove('active');
    }
  });

  state.screen = screenName;
}

function renderCloset() {
  const container = document.getElementById('closet-grid');
  const empty = document.getElementById('closet-empty');
  const visible = renderGrid(container, state.items, state.filter);
  empty.classList.toggle('hidden', visible.length > 0);
  container.classList.toggle('hidden', visible.length === 0);
}

function renderCreateScreen() {
  const slotMap = {
    top: document.querySelector('.slot-selector[data-slot="top"]'),
    bottom: document.querySelector('.slot-selector[data-slot="bottom"]'),
    shoe: document.querySelector('.slot-selector[data-slot="shoe"]'),
    accessory: document.querySelector('.slot-selector[data-slot="accessory"]')
  };

  Object.entries(slotMap).forEach(([key, box]) => {
    if (!box) return;
    const item = getItemById(state.items, state.outfit[key]);
    const value = box.querySelector(`[data-slot-value="${key}"]`);
    value.textContent = item ? item.name : 'Seç';
    box.classList.toggle('is-filled', Boolean(item));
    box.setAttribute('aria-pressed', String(Boolean(item)));
  });

  renderOutfitCollage();
}

const collageDefaults = {
  top: { x: 50, y: 23, width: 54, scale: 1, rotation: 0, zIndex: 3 },
  bottom: { x: 52, y: 53, width: 68, scale: 1, rotation: 0, zIndex: 2 },
  shoe: { x: 51, y: 85, width: 66, scale: 1, rotation: 0, zIndex: 3 },
  accessory: { x: 25, y: 40, width: 38, scale: 1, rotation: 0, zIndex: 4 }
};

function getCollageLayout(key, item) {
  const current = state.outfitLayout[key];
  if (!current || current.itemId !== item.id) {
    state.outfitLayout[key] = { itemId: item.id, ...collageDefaults[key] };
  }
  return state.outfitLayout[key];
}

function applyCollageLayout(image, layout) {
  image.style.left = `${layout.x}%`;
  image.style.top = `${layout.y}%`;
  image.style.width = `${layout.width}%`;
  image.style.zIndex = layout.zIndex;
  image.style.setProperty('--scale', layout.scale);
  image.style.setProperty('--rotation', `${layout.rotation}deg`);
}

function updateCollageToolbar() {
  const item = selectedCollageKey
    ? getItemById(state.items, state.outfit[selectedCollageKey])
    : null;
  const label = document.getElementById('collage-selection-label');
  label.textContent = item ? `${categoryName(selectedCollageKey)} seçili` : 'Parça seç';
  document.querySelectorAll('.collage-tool').forEach((button) => {
    button.disabled = !item;
  });
  document.querySelectorAll('.collage-item').forEach((image) => {
    image.classList.toggle('is-selected', image.dataset.collageKey === selectedCollageKey);
  });
}

function selectCollageItem(key) {
  selectedCollageKey = key;
  updateCollageToolbar();
}

function renderOutfitCollage() {
  const board = document.getElementById('outfit-collage');
  const empty = document.getElementById('collage-empty');
  board.querySelectorAll('.collage-item').forEach((image) => image.remove());
  const keys = ['top', 'bottom', 'shoe', 'accessory'];
  const selectedItems = keys
    .map((key) => ({ key, item: getItemById(state.items, state.outfit[key]) }))
    .filter(({ item }) => item);

  empty.classList.toggle('hidden', selectedItems.length > 0);

  selectedItems.forEach(({ key, item }) => {
    const layout = getCollageLayout(key, item);
    const image = document.createElement('img');
    image.className = 'collage-item';
    image.dataset.collageKey = key;
    image.src = item.image;
    image.alt = `${categoryName(key)}: ${item.name}`;
    image.draggable = false;
    image.setAttribute('role', 'button');
    image.setAttribute('aria-label', `${categoryName(key)} görselini sürükleyerek taşı`);
    applyCollageLayout(image, layout);

    image.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      selectCollageItem(key);
      image.classList.add('is-dragging');
      image.setPointerCapture(event.pointerId);
      const boardBounds = board.getBoundingClientRect();
      const startX = layout.x;
      const startY = layout.y;
      const pointerX = event.clientX;
      const pointerY = event.clientY;

      const move = (moveEvent) => {
        layout.x = Math.max(3, Math.min(97, startX + ((moveEvent.clientX - pointerX) / boardBounds.width) * 100));
        layout.y = Math.max(3, Math.min(97, startY + ((moveEvent.clientY - pointerY) / boardBounds.height) * 100));
        applyCollageLayout(image, layout);
      };
      const end = () => {
        image.classList.remove('is-dragging');
        image.removeEventListener('pointermove', move);
        image.removeEventListener('pointerup', end);
        image.removeEventListener('pointercancel', end);
      };

      image.addEventListener('pointermove', move);
      image.addEventListener('pointerup', end);
      image.addEventListener('pointercancel', end);
    });
    image.addEventListener('click', () => selectCollageItem(key));
    board.append(image);
  });

  if (selectedCollageKey && !state.outfit[selectedCollageKey]) selectedCollageKey = null;
  updateCollageToolbar();
}

function adjustSelectedCollageItem(adjustment) {
  if (!selectedCollageKey) return;
  const item = getItemById(state.items, state.outfit[selectedCollageKey]);
  if (!item) return;
  adjustment(getCollageLayout(selectedCollageKey, item));
  renderOutfitCollage();
  selectCollageItem(selectedCollageKey);
}

function resetSelectedCollageItem() {
  if (!selectedCollageKey) return;
  const item = getItemById(state.items, state.outfit[selectedCollageKey]);
  if (!item) return;
  state.outfitLayout[selectedCollageKey] = { itemId: item.id, ...collageDefaults[selectedCollageKey] };
  renderOutfitCollage();
  selectCollageItem(selectedCollageKey);
}

function getCurrentCollageLayout() {
  const layout = {};
  document.querySelectorAll('.collage-item').forEach((image) => {
    const key = image.dataset.collageKey;
    const item = getItemById(state.items, state.outfit[key]);
    if (!item) return;

    const current = state.outfitLayout[key] || {};
    layout[key] = {
      itemId: item.id,
      x: Number.parseFloat(image.style.left) || current.x || collageDefaults[key].x,
      y: Number.parseFloat(image.style.top) || current.y || collageDefaults[key].y,
      width: Number.parseFloat(image.style.width) || current.width || collageDefaults[key].width,
      scale: Number.parseFloat(image.style.getPropertyValue('--scale')) || current.scale || 1,
      rotation: Number.parseFloat(image.style.getPropertyValue('--rotation')) || current.rotation || 0,
      zIndex: Number.parseInt(image.style.zIndex, 10) || current.zIndex || collageDefaults[key].zIndex
    };
  });
  return layout;
}

function renderSavedOutfits() {
  const container = document.getElementById('saved-outfits');
  const outfits = loadSavedOutfits();

  if (!outfits.length) {
    container.innerHTML = '<div class="empty-state">Henüz kaydedilmiş kombin yok.</div>';
    return;
  }

  container.innerHTML = outfits.map((entry) => {
    return `
      <article class="saved-card">
        <div class="saved-card-header">
          <h4>${entry.title || 'Kombin'}</h4>
          <div class="saved-card-actions">
            <button type="button" class="rename-button" data-rename-id="${entry.id}">İsim Değiştir</button>
            <button type="button" data-delete-id="${entry.id}">Sil</button>
          </div>
        </div>
        <div class="saved-collage" data-saved-collage="${entry.id}" aria-label="${entry.title || 'Kaydedilmiş kombin'} görseli"></div>
      </article>
    `;
  }).join('');

  container.querySelectorAll('[data-saved-collage]').forEach((board) => {
    const entry = outfits.find((outfit) => String(outfit.id) === board.dataset.savedCollage);
    if (entry) renderSavedCollage(board, entry);
  });

  container.querySelectorAll('[data-delete-id]').forEach((button) => {
    button.addEventListener('click', () => {
      const filtered = loadSavedOutfits().filter((item) => item.id !== Number(button.dataset.deleteId));
      saveSavedOutfits(filtered);
      renderSavedOutfits();
    });
  });

  container.querySelectorAll('[data-rename-id]').forEach((button) => {
    button.addEventListener('click', () => {
      const outfitsList = loadSavedOutfits();
      const target = outfitsList.find((item) => item.id === Number(button.dataset.renameId));
      if (!target) return;

      const nextTitle = window.prompt('Yeni kombin adı', target.title || 'Kombin');
      if (nextTitle === null) return;

      const trimmed = nextTitle.trim();
      if (!trimmed) return;

      target.title = trimmed;
      saveSavedOutfits(outfitsList);
      renderSavedOutfits();
    });
  });
}

function renderSavedCollage(board, entry) {
  const keys = ['top', 'bottom', 'shoe', 'accessory'];
  let imageCount = 0;

  keys.forEach((key) => {
    const item = getItemById(state.items, entry.outfit?.[key]);
    if (!item) return;

    const layout = entry.layout?.[key] || { itemId: item.id, ...collageDefaults[key] };
    const image = document.createElement('img');
    image.src = item.image;
    image.alt = `${categoryName(key)}: ${item.name}`;
    image.className = 'saved-collage-item';
    image.style.left = `${layout.x}%`;
    image.style.top = `${layout.y}%`;
    image.style.width = `${layout.width}%`;
    image.style.zIndex = layout.zIndex;
    image.style.setProperty('--scale', layout.scale);
    image.style.setProperty('--rotation', `${layout.rotation}deg`);
    board.append(image);
    imageCount += 1;
  });

  if (!imageCount) {
    board.textContent = 'Kombin görseli bulunamadı.';
    board.classList.add('saved-collage-empty');
  }
}

function renderSearchResultsPanel() {
  const query = state.searchQuery || '';
  const container = document.getElementById('search-results');
  renderSearchResults(container, state.items, query);
}

window.addEventListener('DOMContentLoaded', init);
