
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { requestCurrentPosition } from '../js/weather-client.mjs';

test('konum izni verilmişse koordinatları alır', async () => {
  const geolocation = { getCurrentPosition(success) { success({ coords: { latitude: 41.01, longitude: 28.97 } }); } };
  assert.deepEqual(await requestCurrentPosition(geolocation), { latitude: 41.01, longitude: 28.97 });
});

test('konum izni reddedildiğinde hata bilgisini korur; şehir seçme akışına düşülebilir', async () => {
  const denied = { code: 1, message: 'denied' };
  const geolocation = { getCurrentPosition(_success, failure) { failure(denied); } };
  await assert.rejects(requestCurrentPosition(geolocation), (error) => error === denied);
});

test('konum APIsi yoksa fallback için anlaşılır unsupported hatası verir', async () => {
  await assert.rejects(requestCurrentPosition(undefined), (error) => error.code === 'UNAVAILABLE');
});


test('şehir girişi konum izni gerektirmeden hava durumu aramasını başlatır', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const main = await readFile(new URL('../js/main.js', import.meta.url), 'utf8');
  assert.match(html, /id="weather-city-form"/);
  assert.match(html, /id="weather-city-input"/);
  assert.match(main, /addEventListener\('submit', searchWeatherCities\)/);
  assert.match(main, /await searchWeatherCityByName\(city\)/);
  assert.match(main, /api\/weather\/locations/);
});
