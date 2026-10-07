/* Bu dosya, uygulamanın genel akışını, kullanıcı etkileşimlerini ve ekran render işlemlerini yönetir. */
import {
  loadItems,
  saveItems,
  loadSavedOutfits,
  saveSavedOutfits,
  loadCalendarPlans,
  saveCalendarPlans,
  readFileAsDataUrl,
  normalizeCategory,
  categoryName
} from './storage.js?v=calendar-1';
import {
  getVisibleItems,
  getItemById,
  renderGrid,
  choiceMarkup
} from './closet.js';
import {
  createEmptyOutfit,
  getCategoryItems,
  randomizeOutfit,
  saveOutfit
} from './outfit.js?v=closet-only-1';

const PROFILE_IMAGE_KEY = 'clone-my-closet-profile-image';

const state = {
  screen: 'home',
  filter: 'all',
  items: [],
  outfits: [],
  outfit: createEmptyOutfit(),
  outfitLayout: {},
  selectedSlot: null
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
  closet: document.getElementById('screen-closet'),
  create: document.getElementById('screen-create'),
  add: document.getElementById('screen-add'),
  saved: document.getElementById('screen-saved'),
  calendar: document.getElementById('screen-calendar'),
  inspiration: document.getElementById('screen-inspiration'),
  camera: document.getElementById('screen-camera'),
  preview: document.getElementById('screen-preview'),
  category: document.getElementById('screen-category')
};

const imageInputs = [
  document.getElementById('item-image-gallery'),
  document.getElementById('item-image-camera')
];

let calendarMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let cameraStream = null;
let cameraFacingMode = 'environment';
let flashEnabled = false;
let originalPhoto = '';
let photoToSave = '';
const visualFeatureCache = new Map();

function init() {
  state.items = loadItems();
  state.outfits = loadSavedOutfits();

  bindEvents();
  renderCloset();
  renderProfilePhoto();
  renderSavedOutfits();
  renderCalendar();
  renderCreateScreen();
  showScreen('home');
}

function bindEvents() {
  document.getElementById('start-button').addEventListener('click', () => showScreen('closet'));

  document.querySelectorAll('[data-target]').forEach((button) => {
    button.addEventListener('click', () => {
      if (button.dataset.target === 'calendar') renderCalendar();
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

  document.getElementById('profile-avatar-button').addEventListener('click', () => {
    document.getElementById('profile-gallery-input').click();
  });
  const photoMenuToggle = document.getElementById('profile-photo-menu-toggle');
  const photoMenu = document.getElementById('profile-photo-menu');
  const closePhotoMenu = () => {
    photoMenu.classList.add('hidden');
    photoMenuToggle.setAttribute('aria-expanded', 'false');
  };
  photoMenuToggle.addEventListener('click', () => {
    const willOpen = photoMenu.classList.contains('hidden');
    photoMenu.classList.toggle('hidden', !willOpen);
    photoMenuToggle.setAttribute('aria-expanded', String(willOpen));
  });
  document.getElementById('profile-gallery-button').addEventListener('click', () => {
    closePhotoMenu();
    document.getElementById('profile-gallery-input').click();
  });
  document.getElementById('profile-camera-button').addEventListener('click', () => {
    closePhotoMenu();
    document.getElementById('profile-camera-input').click();
  });
  document.addEventListener('click', (event) => {
    if (!event.target.closest('.profile-photo-actions')) closePhotoMenu();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closePhotoMenu();
  });
  ['profile-gallery-input', 'profile-camera-input'].forEach((id) => {
    document.getElementById(id).addEventListener('change', async (event) => {
      const [file] = event.target.files;
      event.target.value = '';
      if (file) await updateProfilePhoto(file);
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

  document.getElementById('calendar-previous').addEventListener('click', () => {
    calendarMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1);
    renderCalendar();
  });
  document.getElementById('calendar-next').addEventListener('click', () => {
    calendarMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1);
    renderCalendar();
  });
  document.getElementById('calendar-grid').addEventListener('click', handleCalendarGridClick);
  document.getElementById('calendar-add-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const date = document.getElementById('calendar-date-input');
    const outfit = document.getElementById('calendar-outfit-select');
    date.removeAttribute('min');
    date.removeAttribute('max');
    if (!form.reportValidity() || !outfit.value) return;
    scheduleOutfitOnDate(date.value, outfit.value);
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
  document.getElementById('continue-photo-button').addEventListener('click', () => {
    if (!originalPhoto) return;
    photoToSave = originalPhoto;
    showScreen('category');
  });
  document.querySelectorAll('[data-add-category]').forEach((button) => {
    button.addEventListener('click', () => saveNewGarment(button.dataset.addCategory));
  });

  document.getElementById('shuffle-outfit-button').addEventListener('click', () => {
    const randomized = randomizeOutfit(state.items);
    if (!Object.keys(randomized).length) {
      window.alert('Önce dolabına birkaç kıyafet ekle.');
      return;
    }
    state.outfit = createEmptyOutfit();
    state.outfitLayout = {};
    selectedCollageKey = null;
    Object.entries(randomized).forEach(([key, item]) => {
      state.outfit[key] = item.id;
      state.outfitLayout[key] = { itemId: item.id, ...collageDefaults[key] };
    });
    renderCreateScreen();
  });

  document.getElementById('inspiration-image-input').addEventListener('change', async (event) => {
    const [file] = event.target.files;
    event.target.value = '';
    if (!file) return;
    await findSimilarItems(file);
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
  const originalPreview = document.getElementById('original-preview');
  const overlay = document.getElementById('processing-overlay');
  const errorMessage = document.getElementById('processing-error');
  originalPhoto = '';
  photoToSave = '';
  originalPreview.removeAttribute('src');
  errorMessage.classList.add('hidden');
  overlay.classList.remove('hidden');

  try {
    const formData = new FormData();
    formData.append('file', source, source.name || 'closet-photo.jpg');
    const response = await fetch('/api/remove-background', {
      method: 'POST',
      body: formData
    });

    if (!response.ok) {
      const result = await response.json().catch(() => ({}));
      throw new Error(result.detail || 'Fotoğraf işlenemedi. Tekrar deneyin.');
    }

    const transparentPng = await response.blob();
    if (transparentPng.type !== 'image/png') {
      throw new Error('Arka plan servisi PNG görsel döndürmedi.');
    }
    originalPhoto = await readFileAsDataUrl(transparentPng);
    photoToSave = originalPhoto;
    originalPreview.src = originalPhoto;
  } catch (error) {
    console.error('Fotoğraf okunamadı.', error);
    errorMessage.textContent = window.location.protocol === 'file:'
      ? 'Arka plan kaldırma için uygulamayı README’deki Python sunucusuyla açın.'
      : error.message || 'Fotoğraf işlenemedi. Tekrar deneyin.';
    errorMessage.classList.remove('hidden');
    showScreen('add');
  } finally {
    overlay.classList.add('hidden');
    imageInputs.forEach((input) => {
      input.value = '';
    });
  }

  if (originalPhoto) showScreen('preview');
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
  renderCreateScreen();
  originalPhoto = '';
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

function renderProfilePhoto() {
  const photo = localStorage.getItem(PROFILE_IMAGE_KEY);
  const image = document.getElementById('profile-avatar-image');
  const placeholder = document.getElementById('profile-avatar-placeholder');
  image.classList.toggle('hidden', !photo);
  placeholder.classList.toggle('hidden', Boolean(photo));
  if (photo) image.src = photo;
}

async function updateProfilePhoto(file) {
  if (!file.type.startsWith('image/')) return;
  try {
    const source = await readFileAsDataUrl(file);
    const image = new Image();
    image.src = source;
    await image.decode();
    const maxSide = 640;
    const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Fotoğraf düzenlenemedi.');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    localStorage.setItem(PROFILE_IMAGE_KEY, canvas.toDataURL('image/jpeg', 0.84));
    renderProfilePhoto();
  } catch (error) {
    console.error('Profil fotoğrafı kaydedilemedi.', error);
    alert('Fotoğraf kaydedilemedi. Daha küçük bir fotoğraf seçip tekrar dene.');
  }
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
            <button type="button" data-schedule-id="${entry.id}">Takvime ekle</button>
          </div>
        </div>
        <form class="calendar-schedule-form hidden" data-schedule-form="${entry.id}">
          <label>Tarih <input type="date" name="date" required /></label>
          <button type="submit">Günü kaydet</button>
        </form>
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
      const deletedId = button.dataset.deleteId;
      const filtered = loadSavedOutfits().filter((item) => String(item.id) !== deletedId);
      saveSavedOutfits(filtered);
      saveCalendarPlans(loadCalendarPlans().filter((plan) => String(plan.outfitId) !== deletedId));
      renderSavedOutfits();
      renderCalendar();
    });
  });

  container.querySelectorAll('[data-schedule-id]').forEach((button) => {
    button.addEventListener('click', () => {
      const form = container.querySelector(`[data-schedule-form="${button.dataset.scheduleId}"]`);
      form.classList.toggle('hidden');
      if (!form.classList.contains('hidden')) {
        const dateInput = form.querySelector('input[type="date"]');
        dateInput.removeAttribute('min');
        dateInput.removeAttribute('max');
        dateInput.focus();
      }
    });
  });

  container.querySelectorAll('[data-schedule-form]').forEach((form) => {
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (!form.reportValidity()) return;
      const date = new FormData(form).get('date');
      const outfitId = form.dataset.scheduleForm;
      scheduleOutfitOnDate(date, outfitId);
    });
  });

  container.querySelectorAll('[data-rename-id]').forEach((button) => {
    button.addEventListener('click', () => {
      const outfitsList = loadSavedOutfits();
      const target = outfitsList.find((item) => String(item.id) === button.dataset.renameId);
      if (!target) return;
      const header = button.closest('.saved-card-header');
      const title = header.querySelector('h4');
      const form = document.createElement('form');
      form.className = 'rename-form';
      const input = document.createElement('input');
      input.type = 'text';
      input.maxLength = 48;
      input.required = true;
      input.value = target.title || 'Kombin';
      input.setAttribute('aria-label', 'Kombin adı');
      const save = document.createElement('button');
      save.type = 'submit';
      save.textContent = 'Kaydet';
      const cancel = document.createElement('button');
      cancel.type = 'button';
      cancel.textContent = 'Vazgeç';
      input.addEventListener('input', () => input.setCustomValidity(''));
      form.append(input, save, cancel);
      title.replaceWith(form);
      button.disabled = true;
      input.focus();
      input.select();

      const restore = () => renderSavedOutfits();
      cancel.addEventListener('click', restore);
      input.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') restore();
      });
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        const trimmed = input.value.trim();
        if (!trimmed) {
          input.setCustomValidity('Kombin adı boş olamaz.');
          input.reportValidity();
          return;
        }
        target.title = trimmed;
        saveSavedOutfits(outfitsList);
        renderSavedOutfits();
      });
    });
  });
}

function renderCalendar() {
  const grid = document.getElementById('calendar-grid');
  const title = document.getElementById('calendar-month-title');
  const empty = document.getElementById('calendar-empty');
  const year = calendarMonth.getFullYear();
  const month = calendarMonth.getMonth();
  title.textContent = new Intl.DateTimeFormat('tr-TR', { month: 'long', year: 'numeric' }).format(calendarMonth);
  grid.replaceChildren();

  ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'].forEach((weekday) => {
    const label = document.createElement('div');
    label.className = 'calendar-weekday';
    label.textContent = weekday;
    grid.append(label);
  });

  const firstWeekday = (new Date(year, month, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  for (let index = 0; index < firstWeekday; index += 1) {
    const blank = document.createElement('div');
    blank.className = 'calendar-day calendar-day-empty';
    blank.setAttribute('aria-hidden', 'true');
    grid.append(blank);
  }

  const plans = loadCalendarPlans();
  const savedOutfits = loadSavedOutfits();
  const outfitSelect = document.getElementById('calendar-outfit-select');
  const selectedOutfitId = outfitSelect.value;
  outfitSelect.replaceChildren();
  const defaultOption = document.createElement('option');
  defaultOption.value = '';
  defaultOption.textContent = savedOutfits.length ? 'Kombin seç' : 'Önce kombin kaydet';
  outfitSelect.append(defaultOption);
  savedOutfits.forEach((outfit) => {
    const option = document.createElement('option');
    option.value = String(outfit.id);
    option.textContent = outfit.title || 'Kombin';
    outfitSelect.append(option);
  });
  if (savedOutfits.some((outfit) => String(outfit.id) === selectedOutfitId)) outfitSelect.value = selectedOutfitId;
  outfitSelect.disabled = savedOutfits.length === 0;
  document.querySelector('#calendar-add-form button[type="submit"]').disabled = savedOutfits.length === 0;
  const dateInput = document.getElementById('calendar-date-input');
  dateInput.removeAttribute('min');
  dateInput.removeAttribute('max');
  if (!dateInput.value) {
    const today = new Date();
    dateInput.value = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  }
  let monthPlanCount = 0;
  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  for (let day = 1; day <= daysInMonth; day += 1) {
    const dayKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const cell = document.createElement('div');
    cell.className = 'calendar-day';
    if (dayKey === todayKey) cell.classList.add('calendar-day-today');
    const number = document.createElement('span');
    number.className = 'calendar-day-number';
    number.textContent = String(day);
    const addDay = document.createElement('button');
    addDay.type = 'button';
    addDay.className = 'calendar-select-day';
    addDay.dataset.calendarSelectDate = dayKey;
    addDay.setAttribute('aria-label', `${day} ${new Intl.DateTimeFormat('tr-TR', { month: 'long' }).format(calendarMonth)} için kombin ayarla`);
    addDay.title = 'Bu güne kombin ayarla';
    addDay.textContent = '+';
    const dayHeader = document.createElement('div');
    dayHeader.className = 'calendar-day-header';
    dayHeader.append(number, addDay);
    cell.append(dayHeader);

    plans.filter((plan) => plan.date === dayKey).forEach((plan) => {
      const outfit = savedOutfits.find((entry) => String(entry.id) === String(plan.outfitId));
      if (!outfit) return;
      monthPlanCount += 1;
      const event = document.createElement('article');
      event.className = 'calendar-day-event';
      const eventTitle = document.createElement('strong');
      eventTitle.textContent = outfit.title || 'Kombin';
      const preview = document.createElement('div');
      preview.className = 'calendar-outfit-preview';
      renderSavedCollage(preview, outfit);
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'calendar-remove-button';
      remove.dataset.calendarRemoveDate = plan.date;
      remove.dataset.calendarRemoveOutfit = plan.outfitId;
      remove.setAttribute('aria-label', `${eventTitle.textContent} kombinini takvimden kaldır`);
      remove.textContent = '×';
      event.append(eventTitle, preview, remove);
      cell.append(event);
    });
    grid.append(cell);
  }

  const totalCells = grid.children.length;
  const trailing = (7 - (totalCells % 7)) % 7;
  for (let index = 0; index < trailing; index += 1) {
    const blank = document.createElement('div');
    blank.className = 'calendar-day calendar-day-empty';
    blank.setAttribute('aria-hidden', 'true');
    grid.append(blank);
  }
  empty.classList.toggle('hidden', monthPlanCount > 0);
}

function handleCalendarGridClick(event) {
  const removeButton = event.target.closest('[data-calendar-remove-date]');
  if (removeButton) {
    const plans = loadCalendarPlans().filter((plan) => !(plan.date === removeButton.dataset.calendarRemoveDate && String(plan.outfitId) === removeButton.dataset.calendarRemoveOutfit));
    saveCalendarPlans(plans);
    renderCalendar();
    return;
  }

  const addButton = event.target.closest('[data-calendar-select-date]');
  if (!addButton) return;
  const dateInput = document.getElementById('calendar-date-input');
  dateInput.value = addButton.dataset.calendarSelectDate;
  document.getElementById('calendar-outfit-select').focus();
}

function scheduleOutfitOnDate(date, outfitId) {
  const plans = loadCalendarPlans().filter((plan) => !(plan.date === date && String(plan.outfitId) === String(outfitId)));
  plans.push({ id: `${date}-${outfitId}`, date, outfitId: String(outfitId) });
  saveCalendarPlans(plans);
  renderCalendar();
  showScreen('calendar');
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

async function getImageFeatures(source) {
  const image = new Image();
  image.src = typeof source === 'string' ? source : await readFileAsDataUrl(source);
  await image.decode();

  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Fotoğraf okunamadı.');
  context.drawImage(image, 0, 0, size, size);

  const pixels = context.getImageData(0, 0, size, size).data;
  const colors = new Float32Array(18);
  let included = 0;
  for (let index = 0; index < pixels.length; index += 4) {
    const red = pixels[index] / 255;
    const green = pixels[index + 1] / 255;
    const blue = pixels[index + 2] / 255;
    const max = Math.max(red, green, blue);
    const min = Math.min(red, green, blue);
    const delta = max - min;
    const saturation = max === 0 ? 0 : delta / max;
    // Beyaz arka planı azaltıp kumaş renklerini öne çıkar.
    if (max > 0.88 && saturation < 0.12) continue;
    let hue = 0;
    if (delta) {
      if (max === red) hue = ((green - blue) / delta) % 6;
      else if (max === green) hue = (blue - red) / delta + 2;
      else hue = (red - green) / delta + 4;
      hue = (hue * 60 + 360) % 360;
    }
    const hueBin = Math.min(11, Math.floor(hue / 30));
    colors[hueBin] += Math.max(0.18, saturation);
    const toneBin = Math.min(5, Math.floor(max * 6));
    colors[12 + toneBin] += 0.45;
    included += 1;
  }
  if (!included) {
    for (let index = 0; index < pixels.length; index += 4) {
      const brightness = (pixels[index] + pixels[index + 1] + pixels[index + 2]) / (3 * 255);
      colors[12 + Math.min(5, Math.floor(brightness * 6))] += 1;
      included += 1;
    }
  }
  const total = colors.reduce((sum, value) => sum + value, 0) || 1;
  for (let index = 0; index < colors.length; index += 1) colors[index] /= total;
  return { colors, ratio: image.naturalWidth / Math.max(1, image.naturalHeight) };
}

function compareImageFeatures(first, second) {
  let overlap = 0;
  for (let index = 0; index < first.colors.length; index += 1) {
    overlap += Math.min(first.colors[index], second.colors[index]);
  }
  const ratioSimilarity = Math.exp(-Math.abs(Math.log(first.ratio / second.ratio)) * 0.18);
  return overlap * 0.88 + ratioSimilarity * 0.12;
}

async function findSimilarItems(file, excludeItemId = '') {
  const loading = document.getElementById('inspiration-loading');
  const results = document.getElementById('inspiration-results');
  loading.classList.remove('hidden');
  results.classList.add('hidden');
  results.replaceChildren();
  showScreen('inspiration');

  try {
    const reference = await getImageFeatures(file);
    const ranked = await Promise.all(state.items.map(async (item) => {
      if (String(item.id) === String(excludeItemId)) return null;
      try {
        let features = visualFeatureCache.get(item.id);
        if (!features) {
          features = await getImageFeatures(item.image);
          visualFeatureCache.set(item.id, features);
        }
        return { item, score: compareImageFeatures(reference, features) };
      } catch (error) {
        console.warn('Dolap fotoğrafı karşılaştırılamadı.', error);
        return null;
      }
    }));
    ranked.sort((a, b) => (b?.score || 0) - (a?.score || 0));
    const matches = ranked.filter(Boolean);
    const comparableCount = state.items.filter((item) => String(item.id) !== String(excludeItemId)).length;
    renderInspirationResults(results, typeof file === 'string' ? file : URL.createObjectURL(file), matches, comparableCount);
  } catch (error) {
    console.error('İlham fotoğrafı okunamadı.', error);
    results.innerHTML = '<div class="empty-state">Bu fotoğraf açılamadı. Başka bir görsel seç.</div>';
    results.classList.remove('hidden');
  } finally {
    loading.classList.add('hidden');
  }
}

function renderInspirationResults(container, file, matches, comparableCount) {
  const referenceUrl = typeof file === 'string' ? file : URL.createObjectURL(file);
  const heading = document.createElement('div');
  heading.className = 'inspiration-reference';
  heading.innerHTML = `<img src="${referenceUrl}" alt="Seçilen ilham fotoğrafı" /><div><span>İLHAM FOTOĞRAFI</span><strong>Dolabına göre öneriler</strong></div>`;
  container.append(heading);

  if (!matches.length) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = comparableCount === 0
      ? 'Dolabında karşılaştırılacak başka parça yok. Birkaç kıyafet daha ekleyip tekrar dene.'
      : 'Dolap fotoğrafları karşılaştırılamadı. Kıyafetlerini tekrar ekleyip dene.';
    container.append(empty);
    appendClosetReturnButton(container);
    container.classList.remove('hidden');
    return;
  }

  const comboCategories = ['top', 'bottom', 'shoe'];
  const categoryPicks = comboCategories.map((category) => matches.filter(({ item }) => item.category === category).slice(0, 3));
  const comboSection = document.createElement('section');
  comboSection.className = 'inspiration-section';
  comboSection.innerHTML = '<h3>Kombin fikirleri</h3><p>Fotoğrafın renklerine en yakın dolap parçalarıyla.</p>';
  const combos = [];
  if (categoryPicks.every((items) => items.length)) {
    categoryPicks[0].forEach((top) => categoryPicks[1].forEach((bottom) => categoryPicks[2].forEach((shoe) => {
      combos.push([top, bottom, shoe]);
    })));
    combos.sort((a, b) => b.reduce((sum, match) => sum + match.score, 0) - a.reduce((sum, match) => sum + match.score, 0));
  }
  if (combos.length) {
    combos.slice(0, 3).forEach((combo, index) => {
      const card = document.createElement('article');
      card.className = 'inspiration-combo-card';
      card.innerHTML = `<strong>Fikir ${index + 1}</strong><div class="inspiration-combo-items"></div>`;
      const itemsWrap = card.querySelector('.inspiration-combo-items');
      combo.forEach(({ item }) => {
        const piece = document.createElement('div');
        piece.className = 'inspiration-piece';
        const image = document.createElement('img');
        image.src = item.image;
        image.alt = item.name;
        const label = document.createElement('span');
        label.textContent = `${categoryName(item.category)} · ${item.name}`;
        piece.append(image, label);
        itemsWrap.append(piece);
      });
      comboSection.append(card);
    });
  } else {
    const note = document.createElement('div');
    note.className = 'empty-state';
    note.textContent = 'Tam kombin fikri için dolabında üst, alt ve ayakkabı kategorilerinden parça olmalı.';
    comboSection.append(note);
  }
  container.append(comboSection);

  const pieceSection = document.createElement('section');
  pieceSection.className = 'inspiration-section';
  pieceSection.innerHTML = '<h3>Benzer parçalar</h3><p>Görsel renkleri en çok benzeyen kıyafetler.</p><div class="inspiration-match-grid"></div>';
  const grid = pieceSection.querySelector('.inspiration-match-grid');
  matches.slice(0, 8).forEach(({ item, score }) => {
    const card = document.createElement('article');
    card.className = 'inspiration-match-card';
    const image = document.createElement('img');
    image.src = item.image;
    image.alt = item.name;
    const label = document.createElement('span');
    label.textContent = `${categoryName(item.category)} · ${item.name}`;
    const percent = document.createElement('small');
    percent.textContent = `Görsel benzerlik %${Math.round(score * 100)}`;
    card.append(image, label, percent);
    grid.append(card);
  });
  container.append(pieceSection);
  appendClosetReturnButton(container);
  container.classList.remove('hidden');
}

function appendClosetReturnButton(container) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'secondary-button';
  button.textContent = 'Dolabıma dön';
  button.addEventListener('click', () => showScreen('closet'));
  container.append(button);
}

window.addEventListener('DOMContentLoaded', init);
