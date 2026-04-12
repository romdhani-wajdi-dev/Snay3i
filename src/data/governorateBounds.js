// Approximate GPS bounding boxes for all 24 Tunisian governorates
// Format: { minLat, maxLat, minLng, maxLng, center: { lat, lng } }
// Used for geofencing: validates that a professional's pin is within their registered region.

const GOVERNORATE_BOUNDS = {
  'Tunis': { minLat: 36.70, maxLat: 36.87, minLng: 10.08, maxLng: 10.25, center: { lat: 36.80, lng: 10.17 } },
  'Ariana': { minLat: 36.80, maxLat: 37.00, minLng: 10.05, maxLng: 10.25, center: { lat: 36.87, lng: 10.16 } },
  'Ben Arous': { minLat: 36.55, maxLat: 36.77, minLng: 10.05, maxLng: 10.35, center: { lat: 36.65, lng: 10.23 } },
  'Manouba': { minLat: 36.70, maxLat: 36.95, minLng: 9.75, maxLng: 10.10, center: { lat: 36.81, lng: 9.87 } },
  'Nabeul': { minLat: 36.40, maxLat: 37.10, minLng: 10.40, maxLng: 11.10, center: { lat: 36.74, lng: 10.74 } },
  'Zaghouan': { minLat: 36.15, maxLat: 36.60, minLng: 9.80, maxLng: 10.30, center: { lat: 36.40, lng: 10.14 } },
  'Bizerte': { minLat: 36.90, maxLat: 37.35, minLng: 9.20, maxLng: 10.00, center: { lat: 37.27, lng: 9.87 } },
  'Béja': { minLat: 36.35, maxLat: 36.95, minLng: 8.95, maxLng: 9.55, center: { lat: 36.73, lng: 9.18 } },
  'Jendouba': { minLat: 36.30, maxLat: 36.85, minLng: 8.25, maxLng: 9.00, center: { lat: 36.50, lng: 8.78 } },
  'Le Kef': { minLat: 35.70, maxLat: 36.50, minLng: 8.20, maxLng: 8.85, center: { lat: 36.18, lng: 8.71 } },
  'Siliana': { minLat: 35.80, maxLat: 36.40, minLng: 9.00, maxLng: 9.65, center: { lat: 36.08, lng: 9.37 } },
  'Kairouan': { minLat: 35.20, maxLat: 36.10, minLng: 9.50, maxLng: 10.20, center: { lat: 35.68, lng: 10.10 } },
  'Kassérine': { minLat: 34.85, maxLat: 35.65, minLng: 8.20, maxLng: 9.10, center: { lat: 35.17, lng: 8.83 } },
  'Sidi Bouzid': { minLat: 34.50, maxLat: 35.30, minLng: 8.80, maxLng: 9.70, center: { lat: 34.88, lng: 9.48 } },
  'Sousse': { minLat: 35.60, maxLat: 36.10, minLng: 10.30, maxLng: 10.70, center: { lat: 35.83, lng: 10.60 } },
  'Monastir': { minLat: 35.60, maxLat: 35.85, minLng: 10.65, maxLng: 11.10, center: { lat: 35.78, lng: 10.83 } },
  'Mahdia': { minLat: 35.05, maxLat: 35.60, minLng: 10.40, maxLng: 11.10, center: { lat: 35.50, lng: 11.04 } },
  'Sfax': { minLat: 34.30, maxLat: 35.10, minLng: 10.10, maxLng: 11.20, center: { lat: 34.74, lng: 10.76 } },
  'Gafsa': { minLat: 34.05, maxLat: 34.90, minLng: 8.20, maxLng: 9.10, center: { lat: 34.43, lng: 8.78 } },
  'Tozeur': { minLat: 33.70, maxLat: 34.30, minLng: 7.70, maxLng: 8.50, center: { lat: 33.92, lng: 8.13 } },
  'Kebili': { minLat: 33.00, maxLat: 34.10, minLng: 8.20, maxLng: 9.20, center: { lat: 33.70, lng: 8.97 } },
  'Gabès': { minLat: 33.50, maxLat: 34.30, minLng: 9.40, maxLng: 10.30, center: { lat: 33.88, lng: 10.10 } },
  'Médenine': { minLat: 33.00, maxLat: 33.90, minLng: 10.20, maxLng: 11.60, center: { lat: 33.35, lng: 10.50 } },
  'Tataouine': { minLat: 32.00, maxLat: 33.30, minLng: 9.50, maxLng: 11.50, center: { lat: 32.93, lng: 10.45 } },
};

export default GOVERNORATE_BOUNDS;
