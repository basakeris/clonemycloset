/* Bu dosya, dolap görünümü, filtreleme ve arama ekranı için ortak içerik üretimini sağlar. */
import { categoryName } from './storage.js';

export function getVisibleItems(items, filter = 'all') {
  if (filter === 'all') return items;
  return items.filter((item) => item.category === filter);
}

export function getItemById(items, id) {
  return items.find((item) => item.id === id) || null;
}

export function itemCardMarkup(item) {
  const escape = (value) => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
  return `
    <article class="item-card">
      <button type="button" class="item-open" data-item-id="${escape(item.id)}" aria-label="${escape(item.name)} detayını aç">
        <img class="item-image" src="${escape(item.image)}" alt="" />
        <span class="item-name">${escape(item.name)}</span>
      </button>
    </article>
  `;
}

export function choiceMarkup(items, selectedId = '') {
  return items.map((item) => `
    <button type="button" class="choice-item" data-choice-id="${item.id}" data-selected="${selectedId === item.id ? 'true' : 'false'}">
      <img src="${item.image}" alt="${item.name}" />
      <span>${item.name}</span>
    </button>
  `).join('');
}

export function renderGrid(container, items, filter = 'all') {
  const visible = getVisibleItems(items, filter);
  container.innerHTML = visible.map(itemCardMarkup).join('');
  return visible;
}

export function renderSavedOutfitSummary(outfit) {
  const pieces = Object.entries(outfit || {})
    .filter(([key, value]) => key !== 'face' && value)
    .map(([key, value]) => `${categoryName(key)}: ${value.name || value}`)
    .join('<br />');

  return pieces || 'Parça seçilmedi';
}
