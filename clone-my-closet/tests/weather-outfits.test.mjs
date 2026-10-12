
import test from 'node:test';
import assert from 'node:assert/strict';
import { recommendWeatherOutfits } from '../js/weather-outfits.mjs';
const item = (id, name, category, color = undefined, season = undefined) => ({ id, name, category, color, season, image: `data:image/svg+xml,${id}` });
const closet = [
  item('warm-top', 'Yün kazak', 'top', 'krem', 'winter'), item('light-top', 'Tişört', 'top', 'beyaz', 'summer'),
  item('trouser', 'Pantolon', 'bottom', 'siyah'), item('shorts', 'Şort', 'bottom', 'bej', 'summer'),
  item('boots', 'Bot', 'shoe'), item('sandals', 'Sandalet', 'shoe'),
  item('coat', 'Su geçirmez mont', 'accessory', 'lacivert', 'winter'), item('scarf', 'Atkı', 'accessory', 'kırmızı', 'winter')
];

test('soğuk havada sıcak katmanları ve kış mevsimi kayıtlarını öne alır', () => {
  const recs = recommendWeatherOutfits(closet, { temperature: 3, apparentTemperature: -1, precipitationProbability: 10, weatherCode: 3, windSpeed: 12 });
  assert.ok(recs.length); assert.equal(recs[0].top.id, 'warm-top'); assert.equal(recs[0].outerwear.id, 'coat');
  assert.ok(recs[0].reason.includes('Hissedilen -1°C'));
});

test('sıcak havada hafif üst ve şortu tercih eder', () => {
  const recs = recommendWeatherOutfits(closet, { temperature: 32, apparentTemperature: 34, precipitationProbability: 0, weatherCode: 0, windSpeed: 7 });
  assert.equal(recs[0].top.id, 'light-top'); assert.equal(recs[0].bottom.id, 'shorts');
});

test('yağmurlu havada suya dayanıklı dış giyim ve botlara öncelik verir', () => {
  const recs = recommendWeatherOutfits(closet, { temperature: 14, apparentTemperature: 13, precipitationProbability: 90, weatherCode: 61, windSpeed: 16 });
  assert.equal(recs[0].outerwear.id, 'coat'); assert.equal(recs[0].shoe.id, 'boots');
  assert.ok(recs[0].reason.includes('Yağış ihtimali %90'));
});

test('az parçalı dolapta yalnızca mevcut kıyafetleri kullanıp eksiği açıklar', () => {
  const recs = recommendWeatherOutfits([item('only-top', 'Tişört', 'top')], { temperature: 18, apparentTemperature: 18, precipitationProbability: 0, weatherCode: 2, windSpeed: 5 });
  assert.equal(recs.length, 1); assert.equal(recs[0].top.id, 'only-top');
  assert.equal(recs[0].bottom, null); assert.equal(recs[0].shoe, null);
  assert.ok(recs[0].warnings.some((warning) => warning.includes('kısmi kombin')));
});

test('boş dolap için kıyafet uydurmaz', () => assert.deepEqual(recommendWeatherOutfits([], { temperature: 20 }), []));

test('başka öneriler farklı kombinler döndürür', () => {
  const recs = recommendWeatherOutfits(closet, { temperature: 19, apparentTemperature: 19, precipitationProbability: 0, weatherCode: 1, windSpeed: 8 });
  assert.ok(recs.length > 1); assert.notEqual(recs[0].id, recs[1].id);
});


test('fotoğraftan çıkarılan renk profili kombin uyum puanını etkiler', () => {
  const hue = (index) => {
    const profile = Array(18).fill(0);
    profile[index] = 1;
    return profile;
  };
  const colorCloset = [
    { ...item('red-top', 'Üst', 'top'), colorProfile: hue(0) },
    { ...item('blue-top', 'Üst', 'top'), colorProfile: hue(6) },
    { ...item('blue-bottom', 'Alt', 'bottom'), colorProfile: hue(6) },
    { ...item('shoe', 'Ayakkabı', 'shoe'), colorProfile: hue(6) }
  ];
  const recs = recommendWeatherOutfits(colorCloset, {
    temperature: 20, apparentTemperature: 20, precipitationProbability: 0, weatherCode: 1, windSpeed: 5
  });
  assert.equal(recs[0].top.id, 'blue-top');
});
