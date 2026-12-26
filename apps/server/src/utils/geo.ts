export interface LatLng {
  lat: number;
  lng: number;
}

/** Canonical city-center coordinates used when a user has no explicit GPS address. */
export const CITY_CENTERS: Record<string, LatLng> = {
  Bengaluru: { lat: 12.9716, lng: 77.5946 },
  Mumbai: { lat: 19.076, lng: 72.8777 },
  Delhi: { lat: 28.6139, lng: 77.209 },
  Hyderabad: { lat: 17.385, lng: 78.4867 },
  Chennai: { lat: 13.0827, lng: 80.2707 },
  Pune: { lat: 18.5204, lng: 73.8567 },
};

export function getCityCenter(city: string): LatLng {
  const match = Object.keys(CITY_CENTERS).find(
    (c) => c.toLowerCase() === city.trim().toLowerCase()
  );
  return match ? CITY_CENTERS[match] : CITY_CENTERS.Bengaluru;
}

/** Haversine distance in kilometers. */
export function haversineKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      sinLng *
      sinLng;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Documented travel-time approximation for urban Indian delivery:
 * ~22 km/h effective speed (~2.7 min/km) + 3 min pickup/drop buffer, clamped [5, 45] min.
 */
export function estimateTravelMinutes(from: LatLng, to: LatLng): number {
  const km = haversineKm(from, to);
  const raw = Math.round(3 + km * 2.7);
  return Math.max(5, Math.min(45, raw));
}

export function estimateEtaMinutes(prepMinutes: number, from: LatLng, to: LatLng): {
  distanceKm: number;
  travelMinutes: number;
  etaMinutes: number;
} {
  const distanceKm = Number(haversineKm(from, to).toFixed(1));
  const travelMinutes = estimateTravelMinutes(from, to);
  return { distanceKm, travelMinutes, etaMinutes: prepMinutes + travelMinutes };
}
