
const clean = (value = '') => String(value)
  .toLocaleLowerCase('tr-TR')
  .replaceAll('ı', 'i')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '');

const contains = (text, words) => words.some((word) => text.includes(word));
const outerwearWords = ['mont', 'kaban', 'parka', 'yagmurluk', 'ceket', 'windbreaker', 'trench', 'anorak'];
const warmWords = ['kazak', 'hirka', 'sweatshirt', 'hoodie', 'polar', 'yun', 'termal', 'triko', 'mont', 'kaban', 'parka'];
const lightWords = ['tisort', 't-shirt', 'bluz', 'crop', 'atlet', 'keten', 'sort', 'etek', 'sandalet', 'terlik'];
const bootWords = ['bot', 'cizme', 'kar botu'];
const wetWords = ['su gecirmez', 'waterproof', 'yagmurluk', 'yagmur botu', 'rain boot'];
const seasonWords = {
  winter: ['kis', 'winter', 'sonbahar', 'autumn'],
  summer: ['yaz', 'summer', 'ilkbahar', 'spring']
};
const colorWords = ['siyah', 'beyaz', 'gri', 'bej', 'krem', 'lacivert', 'mavi', 'kirmizi', 'yesil', 'sari', 'pembe', 'mor', 'kahverengi', 'black', 'white', 'gray', 'navy', 'blue', 'red', 'green', 'yellow', 'pink', 'brown'];
const neutralColors = new Set(['siyah', 'beyaz', 'gri', 'bej', 'krem', 'black', 'white', 'gray']);

function garmentInfo(item) {
  const name = clean(item?.name || '');
  const category = clean(item?.category || '');
  const labels = [item?.season, item?.seasons].flat().filter(Boolean).map(clean).join(' ');
  const text = `${name} ${clean(item?.color || '')} ${Array.isArray(item?.colors) ? item.colors.map(clean).join(' ') : ''}`;
  const outerwear = contains(text, outerwearWords);
  let type = outerwear ? 'outerwear' : category;
  if (['ust', 'top', 'tops'].includes(type)) type = 'top';
  else if (['alt', 'bottom', 'bottoms'].includes(type)) type = 'bottom';
  else if (['ayakkabi', 'shoe', 'shoes'].includes(type)) type = 'shoe';
  else if (!outerwear && !['top', 'bottom', 'shoe'].includes(type)) type = 'accessory';

  const explicitlyWarm = contains(text, warmWords);
  const explicitlyLight = contains(text, lightWords);
  const warmth = explicitlyWarm ? 2 : explicitlyLight ? 0 : type === 'outerwear' ? 2 : 1;
  const rawSeason = `${labels} ${name}`;
  const colors = colorWords.filter((color) => text.includes(color));
  return {
    item, type, warmth,
    short: contains(text, ['sort', 'etek', 'skirt', 'shorts']),
    boot: contains(text, bootWords),
    waterproof: contains(text, wetWords),
    scarf: contains(text, ['atki', 'sal', 'scarf']),
    season: contains(rawSeason, seasonWords.winter) ? 'winter'
      : contains(rawSeason, seasonWords.summer) ? 'summer' : '',
    colors
  };
}

function thermalScore(info, temperature, type) {
  let score = 0;
  if (type === 'top' || type === 'outerwear') {
    if (temperature <= 8) score += info.warmth === 2 ? 2.8 : info.warmth === 1 ? 0.6 : -1.2;
    else if (temperature <= 16) score += info.warmth === 2 ? 1.6 : info.warmth === 1 ? 1 : 0.2;
    else if (temperature >= 29) score += info.warmth === 0 ? 2 : info.warmth === 1 ? 0.1 : -2.4;
    else if (temperature >= 24) score += info.warmth === 0 ? 1.4 : info.warmth === 2 ? -1.1 : 0.5;
  }
  if (type === 'bottom') {
    if (temperature <= 12) score += info.short ? -2.5 : 1;
    else if (temperature >= 27) score += info.short ? 2 : 0.3;
  }
  if (type === 'shoe') {
    if (temperature <= 8) score += info.boot ? 1.4 : 0;
    if (temperature >= 27) score += contains(clean(info.item.name), ['sandalet', 'terlik']) ? 1.4 : 0;
  }
  return score;
}

function seasonScore(info, temperature) {
  if (!info.season) return 0;
  if (temperature <= 12) return info.season === 'winter' ? 0.8 : -0.8;
  if (temperature >= 24) return info.season === 'summer' ? 0.8 : -0.8;
  return 0;
}

function dominantVisualHue(info) {
  const profile = info.item.colorProfile;
  if (!Array.isArray(profile) && !(profile instanceof Float32Array)) return null;
  const hueBins = Array.from(profile).slice(0, 12);
  const total = hueBins.reduce((sum, value) => sum + Number(value || 0), 0);
  if (total < 0.5) return null;
  const max = Math.max(...hueBins);
  const index = hueBins.indexOf(max);
  return max / total >= 0.17 ? index : null;
}

function colorScore(infos) {
  let score = 0;
  const namedColors = [...new Set(infos.flatMap((info) => info.colors))];
  const namedAccents = namedColors.filter((color) => !neutralColors.has(color));
  if (namedAccents.length === 1) score += 0.3;
  else if (namedAccents.length > 2) score -= 0.2;

  const visualHues = infos.map(dominantVisualHue);
  for (let first = 0; first < visualHues.length; first += 1) {
    if (visualHues[first] == null) continue;
    for (let second = first + 1; second < visualHues.length; second += 1) {
      if (visualHues[second] == null) continue;
      const rawDistance = Math.abs(visualHues[first] - visualHues[second]);
      const distance = Math.min(rawDistance, 12 - rawDistance);
      if (distance <= 2) score += 0.35;
      else if (distance >= 5) score += 0.15;
      else score -= 0.18;
    }
  }
  return score;
}

function weatherFlags(weather) {
  const feelsLike = Number.isFinite(Number(weather.apparentTemperature))
    ? Number(weather.apparentTemperature) : Number(weather.temperature);
  const temperature = Number.isFinite(feelsLike) ? feelsLike : 18;
  const precipitation = Number(weather.precipitationProbability) || 0;
  const wind = Number(weather.windSpeed) || 0;
  const code = Number(weather.weatherCode);
  return {
    temperature, precipitation, wind,
    rain: precipitation >= 40 || [51, 53, 55, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99].includes(code),
    cold: temperature <= 10,
    windy: wind >= 28,
    hot: temperature >= 25
  };
}

function explainOutfit(outfit, flags) {
  const reasons = [];
  const warnings = [];
  if (flags.cold) reasons.push(`Hissedilen ${Math.round(flags.temperature)}°C nedeniyle sıcak tutan parçalar öne çıktı.`);
  else if (flags.hot) reasons.push(`Hissedilen ${Math.round(flags.temperature)}°C nedeniyle hafif parçalar seçildi.`);
  else reasons.push(`Ilık hava için dengeli ve katmanlanabilir parçalar seçildi (${Math.round(flags.temperature)}°C hissedilen).`);
  if (flags.rain) reasons.push(`Yağış ihtimali %${Math.round(flags.precipitation)} olduğu için koruyucu parçalar değerlendirildi.`);
  if (flags.windy) reasons.push(`Rüzgâr ${Math.round(flags.wind)} km/sa olduğu için dış giyim tercih edildi.`);
  const all = [outfit.top, outfit.bottom, outfit.outerwear, outfit.shoe, outfit.accessory].filter(Boolean);
  const hasRainProtection = all.some((item) => garmentInfo(item).waterproof);
  if (flags.rain && !hasRainProtection) warnings.push('Dolabında yağışa dayanıklı olduğu belirtilen bir parça görünmüyor; öneri mevcut kıyafetlerinle sınırlı.');
  if ((flags.cold || flags.windy) && !outfit.outerwear) warnings.push('Dolabında uygun dış giyim görünmediği için yalnızca kayıtlı parçaların kullanıldı.');
  if (!outfit.top || !outfit.bottom || !outfit.shoe) warnings.push('Dolabında yeterli parça olmadığı için mümkün olan parçalarla kısmi kombin hazırlandı.');
  return { reason: reasons.join(' '), warnings };
}

export function recommendWeatherOutfits(items, weather, limit = 12) {
  const flags = weatherFlags(weather || {});
  const garments = (Array.isArray(items) ? items : [])
    .filter((item) => item && item.id != null && item.image)
    .map(garmentInfo);
  if (!garments.length) return [];

  const tops = garments.filter((entry) => entry.type === 'top').slice(0, 8);
  const bottoms = garments.filter((entry) => entry.type === 'bottom').slice(0, 8);
  const shoes = garments.filter((entry) => entry.type === 'shoe').slice(0, 8);
  const outerwear = garments.filter((entry) => entry.type === 'outerwear').slice(0, 5);
  const accessories = garments.filter((entry) => entry.type === 'accessory' && !entry.scarf).slice(0, 3);
  const scarves = garments.filter((entry) => entry.type === 'accessory' && entry.scarf).slice(0, 3);
  const seasonalLayer = flags.cold || flags.rain || flags.windy;
  const optionalOuterwear = outerwear.length && seasonalLayer ? [null, ...outerwear] : [null];
  const optionalAccessory = accessories.length || (flags.cold && scarves.length)
    ? [null, ...(flags.cold ? [...scarves, ...accessories] : accessories)] : [null];
  const options = (values) => values.length ? values : [null];
  const candidates = [];

  for (const top of options(tops)) {
    for (const bottom of options(bottoms)) {
      for (const shoe of options(shoes)) {
        for (const layer of optionalOuterwear) {
          for (const accessory of optionalAccessory) {
            const chosen = [top, bottom, shoe, layer, accessory].filter(Boolean);
            if (!chosen.length) continue;
            let score = 0;
            for (const piece of chosen) {
              score += thermalScore(piece, flags.temperature, piece.type);
              score += seasonScore(piece, flags.temperature);
            }
            if (flags.rain) {
              if (chosen.some((piece) => piece.waterproof)) score += 4.5;
              if (shoe?.waterproof || shoe?.boot) score += 2.2;
              if (layer?.waterproof) score += 1.5;
            }
            if (flags.windy && layer) score += 2.2;
            if (flags.cold && layer) score += 1.8;
            if (flags.cold && accessory?.scarf) score += 1.2;
            if (flags.rain && !chosen.some((piece) => piece.waterproof)) score -= 0.4;
            if (top && bottom && shoe) score += 2;
            score += colorScore(chosen);
            const outfit = {
              top: top?.item || null, bottom: bottom?.item || null,
              outerwear: layer?.item || null, shoe: shoe?.item || null,
              accessory: accessory?.item || null
            };
            const signature = [outfit.top, outfit.bottom, outfit.outerwear, outfit.shoe, outfit.accessory]
              .map((piece) => piece?.id ?? '-').join('|');
            candidates.push({ id: signature, score, ...outfit, ...explainOutfit(outfit, flags) });
          }
        }
      }
    }
  }

  candidates.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  const unique = [];
  const signatures = new Set();
  for (const candidate of candidates) {
    if (signatures.has(candidate.id)) continue;
    signatures.add(candidate.id);
    unique.push(candidate);
    if (unique.length >= limit) break;
  }
  return unique;
}
