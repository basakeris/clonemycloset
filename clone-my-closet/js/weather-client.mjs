
export class GeolocationUnavailableError extends Error {
  constructor() {
    super('Bu tarayıcı konum paylaşımını desteklemiyor.');
    this.name = 'GeolocationUnavailableError';
    this.code = 'UNAVAILABLE';
  }
}

export function requestCurrentPosition(geolocation) {
  if (!geolocation || typeof geolocation.getCurrentPosition !== 'function') {
    return Promise.reject(new GeolocationUnavailableError());
  }
  return new Promise((resolve, reject) => {
    geolocation.getCurrentPosition(
      ({ coords }) => resolve({ latitude: coords.latitude, longitude: coords.longitude }),
      reject,
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 10 * 60 * 1000 }
    );
  });
}
