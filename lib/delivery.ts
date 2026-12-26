export const JASAAN_CENTER = { lat: 8.6531, lng: 124.7561 };
export const DELIVERY_RATE_PER_KM = 50;

export interface DeliveryFeeResult {
  fee: number;
  distanceKm: number;
  isWithinJasaan: boolean;
  label: string;
}

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function extractCoordsFromText(text?: string | null): { lat: number; lng: number } | null {
  if (!text) return null;
  const m = text.match(/COORDS:\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/i);
  if (!m) return null;
  const lat = parseFloat(m[1]);
  const lng = parseFloat(m[2]);
  if (isNaN(lat) || isNaN(lng)) return null;
  return { lat, lng };
}

export function calculateDeliveryFee(params: {
  address?: string;
  city?: string;
  coords?: { lat: number; lng: number } | null;
}): DeliveryFeeResult {
  const combined = `${params.address || ''} ${params.city || ''}`.toLowerCase();
  const hasAddress = combined.trim().length > 0;

  if (!hasAddress && !params.coords) {
    return {
      fee: 0,
      distanceKm: 0,
      isWithinJasaan: true,
      label: 'Free within Jasaan (₱50/km outside)',
    };
  }

  if (combined.includes('jasaan')) {
    return {
      fee: 0,
      distanceKm: 0,
      isWithinJasaan: true,
      label: 'Free Delivery (Within Jasaan)',
    };
  }

  const resolvedCoords = params.coords || extractCoordsFromText(params.address);
  if (resolvedCoords) {
    const distanceKm = Math.max(1, Math.round(haversineKm(JASAAN_CENTER, resolvedCoords)));
    const fee = distanceKm * DELIVERY_RATE_PER_KM;
    return {
      fee,
      distanceKm,
      isWithinJasaan: false,
      label: `Outside Jasaan (${distanceKm} km × ₱50/km)`,
    };
  }

  return {
    fee: 0,
    distanceKm: 0,
    isWithinJasaan: false,
    label: 'Pin location on map for ₱50/km fee',
  };
}
