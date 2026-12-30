import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';

// Transactional in-memory IndexedDB test double: writes commit only on completion.
const records = new Map();
let failWrites = false;
globalThis.crypto ??= webcrypto;
const legacy = new Map();
globalThis.localStorage = {
  getItem: key => legacy.get(key) ?? null,
  removeItem: key => legacy.delete(key)
};
globalThis.indexedDB = {
  open() {
    const request = {};
    queueMicrotask(() => {
      request.result = {
        createObjectStore() {},
        transaction(_store, mode) {
          const pending = new Map();
          const tx = { objectStore: () => ({
            get(key) { return { result: structuredClone(records.get(key)) }; },
            put(value, key) { pending.set(key, structuredClone(value)); }
          }) };
          queueMicrotask(() => {
            if (mode === 'readwrite' && failWrites) {
              tx.error = new Error('quota');
              tx.onabort?.();
            } else {
              for (const [key, value] of pending) records.set(key, value);
              tx.oncomplete?.();
            }
          });
          return tx;
        }
      };
      request.onupgradeneeded?.();
      request.onsuccess?.();
    });
    return request;
  }
};
globalThis.FileReader ??= class {
  readAsDataURL(blob) {
    blob.arrayBuffer().then(bytes => {
      this.result = 'data:' + blob.type + ';base64,' + Buffer.from(bytes).toString('base64');
      this.onload();
    }).catch(error => this.onerror(error));
  }
};
const store = await import('../js/storage.js');
const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';

test('eski dolap, kombin, profil ve takvim doğrulanarak taşınır', async () => {
  const item = { id: 'old', name: 'Gömlek', category: 'top', image };
  legacy.set(store.STORAGE_KEYS.items, JSON.stringify([item]));
  legacy.set(store.STORAGE_KEYS.outfits, JSON.stringify([{ id: 1, outfit: { top: 'old' }, itemSnapshots: { top: item } }]));
  legacy.set(store.STORAGE_KEYS.calendar, JSON.stringify([{ date: '2026-01-01', outfitId: '1' }]));
  legacy.set('clone-my-closet-profile-image', image);
  await store.initStorage();
  assert.equal(legacy.size, 0);
  assert.equal(store.loadItems()[0].id, 'old');
  assert.equal(store.loadCalendarPlans().length, 1);
  assert.ok(records.get('closet').items[0].image instanceof Blob);
  assert.ok(records.get('closet').outfits[0].itemSnapshots.top.image instanceof Blob);
  assert.ok(records.get('closet').profile instanceof Blob);
});

test('50 fotoğraf Blob olarak kaydedilir; başarısız işlem önceki veriyi korur', async () => {
  const items = Array.from({ length: 50 }, (_, i) => ({
    id: 'photo-' + i, category: 'top', image: new Blob([Buffer.from(image.split(',')[1], 'base64')], { type: 'image/png' })
  }));
  await store.saveItems(items);
  assert.equal(store.loadItems().length, 50);
  assert.ok(records.get('closet').items.every(item => item.image instanceof Blob));
  failWrites = true;
  try { await assert.rejects(store.saveItems([]), /Kayıt yapılamadı/); }
  finally { failWrites = false; }
  assert.equal(store.loadItems().length, 50);
  assert.equal(records.get('closet').items.length, 50);
});
