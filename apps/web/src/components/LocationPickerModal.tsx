import { useState } from 'react';
import { Loader2, MapPin, Navigation, Search, X } from 'lucide-react';

interface Props {
  open: boolean;
  defaultCity: string;
  onClose?: () => void;
  onConfirm: (addr: { label: string; line1: string; city: string; lat: number; lng: number }) => Promise<void>;
}

const CITY_COORDS: Record<string, { lat: number; lng: number }> = {
  Bengaluru: { lat: 12.9716, lng: 77.5946 },
  Mumbai: { lat: 19.076, lng: 72.8777 },
  Delhi: { lat: 28.6139, lng: 77.209 },
  Hyderabad: { lat: 17.385, lng: 78.4867 },
  Chennai: { lat: 13.0827, lng: 80.2707 },
  Pune: { lat: 18.5204, lng: 73.8567 },
};

/**
 * Matches a GPS coordinate (plus optional Nominatim text) to the closest supported Twiggy city.
 * Fixes cases where Nominatim labels Hyderabad as "Greater Hyderabad", "Secunderabad", or "Telangana".
 */
function resolveNearestCity(lat: number, lng: number, textHint = ''): string {
  const lower = textHint.toLowerCase();
  if (lower.includes('hyderabad') || lower.includes('secunderabad') || lower.includes('telangana')) {
    return 'Hyderabad';
  }
  if (lower.includes('bengaluru') || lower.includes('bangalore')) return 'Bengaluru';
  if (lower.includes('mumbai') || lower.includes('navi mumbai') || lower.includes('thane')) return 'Mumbai';
  if (lower.includes('delhi') || lower.includes('gurugram') || lower.includes('noida')) return 'Delhi';
  if (lower.includes('chennai') || lower.includes('madras')) return 'Chennai';
  if (lower.includes('pune') || lower.includes('pimpri')) return 'Pune';

  // Fallback: Haversine distance to nearest supported city center
  let bestCity = 'Bengaluru';
  let bestDist = Infinity;
  for (const [city, coords] of Object.entries(CITY_COORDS)) {
    const dLat = (lat - coords.lat) * Math.PI / 180;
    const dLng = (lng - coords.lng) * Math.PI / 180;
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(coords.lat * Math.PI / 180) *
        Math.cos(lat * Math.PI / 180) *
        Math.sin(dLng / 2) ** 2;
    const dist = 2 * Math.asin(Math.sqrt(a));
    if (dist < bestDist) {
      bestDist = dist;
      bestCity = city;
    }
  }
  return bestCity;
}

export function LocationPickerModal({ open, defaultCity, onClose, onConfirm }: Props) {
  const initialCoords = CITY_COORDS[defaultCity] ?? CITY_COORDS.Bengaluru;
  const [city, setCity] = useState(defaultCity);
  const [line1, setLine1] = useState('');
  const [label, setLabel] = useState<'Home' | 'Work' | 'Other'>('Home');
  const [lat, setLat] = useState(initialCoords.lat);
  const [lng, setLng] = useState(initialCoords.lng);
  const [searchText, setSearchText] = useState('');
  const [locating, setLocating] = useState(false);
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const mapEmbedUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${lng - 0.015}%2C${lat - 0.01}%2C${lng + 0.015}%2C${lat + 0.01}&layer=mapnik&marker=${lat}%2C${lng}`;

  const detectRealGps = () => {
    setError(null);
    if (!navigator.geolocation) {
      setError('Geolocation is not supported by your browser.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const nextLat = pos.coords.latitude;
        const nextLng = pos.coords.longitude;
        setLat(nextLat);
        setLng(nextLng);
        // Immediately update city from real GPS coordinates (before reverse geocode finishes!)
        setCity(resolveNearestCity(nextLat, nextLng));
        try {
          const resp = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${nextLat}&lon=${nextLng}`
          );
          const data = (await resp.json()) as {
            display_name?: string;
            address?: {
              suburb?: string;
              neighbourhood?: string;
              road?: string;
              city?: string;
              town?: string;
              county?: string;
              state?: string;
              state_district?: string;
            };
          };
          const a = data.address;
          const area = [a?.neighbourhood || a?.suburb, a?.road].filter(Boolean).join(', ');
          setLine1(area || data.display_name?.split(',').slice(0, 3).join(',') || 'Current GPS Location');
          const hint = [
            a?.city,
            a?.town,
            a?.county,
            a?.state_district,
            a?.state,
            data.display_name,
          ]
            .filter(Boolean)
            .join(' ');
          setCity(resolveNearestCity(nextLat, nextLng, hint));
        } catch {
          setLine1(`GPS Pin (${nextLat.toFixed(4)}, ${nextLng.toFixed(4)})`);
          setCity(resolveNearestCity(nextLat, nextLng));
        } finally {
          setLocating(false);
        }
      },
      (err) => {
        setLocating(false);
        setError(
          err.code === 1
            ? 'Location permission denied. You can search or type your area below.'
            : 'Could not detect GPS location. Please enter your area manually.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSearchArea = async () => {
    if (!searchText.trim()) return;
    setError(null);
    setSearching(true);
    try {
      const resp = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(
          `${searchText.trim()}, India`
        )}`
      );
      const results = (await resp.json()) as Array<{ lat: string; lon: string; display_name: string }>;
      if (results.length === 0) {
        setError('Area not found. Try adding your city name.');
        return;
      }
      const best = results[0];
      const bestLat = Number(best.lat);
      const bestLng = Number(best.lon);
      setLat(bestLat);
      setLng(bestLng);
      setLine1(best.display_name.split(',').slice(0, 3).join(',').trim());
      setCity(resolveNearestCity(bestLat, bestLng, best.display_name));
    } catch {
      setError('Map search unavailable right now. Please type your area below.');
    } finally {
      setSearching(false);
    }
  };

  const handleConfirm = async () => {
    const finalLine = line1.trim() || `${city} City Center`;
    setSaving(true);
    setError(null);
    try {
      await onConfirm({ label, line1: finalLine, city, lat, lng });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save address.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[55] bg-slate-950/50 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4">
      <div className="w-full max-w-lg bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[94vh]">
        {/* Search header matching Swiggy iOS Address Confirmation Map */}
        <div className="p-4 border-b border-slate-100 flex items-center gap-2">
          <div className="flex-1 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
            <Search className="h-4 w-4 text-slate-400 shrink-0" />
            <input
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleSearchArea();
                }
              }}
              placeholder="Search an area or address (e.g. Indiranagar)"
              className="flex-1 bg-transparent text-sm text-slate-900 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleSearchArea}
              className="text-xs font-bold text-[#E23744] shrink-0"
            >
              {searching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Find'}
            </button>
          </div>
          {onClose && (
            <button
              onClick={onClose}
              className="h-9 w-9 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Interactive OpenStreetMap View */}
        <div className="relative h-60 bg-slate-100">
          <iframe
            title="Delivery location map"
            src={mapEmbedUrl}
            className="w-full h-full border-0"
            loading="lazy"
          />
          <button
            type="button"
            onClick={detectRealGps}
            disabled={locating}
            className="absolute bottom-3 left-1/2 -translate-x-1/2 inline-flex items-center gap-1.5 rounded-full bg-white hover:bg-slate-50 text-[#E23744] border border-rose-200 px-4 py-2 text-xs font-bold shadow-lg transition"
          >
            {locating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Navigation className="h-3.5 w-3.5" />
            )}
            {locating ? 'Detecting GPS…' : 'Use Current Location'}
          </button>
        </div>

        {/* Confirm sheet */}
        <div className="p-5 space-y-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Confirm exact delivery location
          </div>

          <div className="flex items-start gap-2.5">
            <MapPin className="h-5 w-5 text-orange-500 shrink-0 mt-0.5" />
            <div className="flex-1 space-y-2">
              <input
                value={line1}
                onChange={(e) => setLine1(e.target.value)}
                placeholder="House / Flat / Street / Area"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-900 focus:border-orange-500 focus:bg-white focus:outline-none"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={city}
                  onChange={(e) => {
                    const next = e.target.value;
                    setCity(next);
                    const c = CITY_COORDS[next];
                    if (c) {
                      setLat(c.lat);
                      setLng(c.lng);
                    }
                  }}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800"
                >
                  {Object.keys(CITY_COORDS).map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <div className="flex gap-1">
                  {(['Home', 'Work', 'Other'] as const).map((l) => (
                    <button
                      key={l}
                      type="button"
                      onClick={() => setLabel(l)}
                      className={`flex-1 rounded-xl text-[11px] font-bold border transition ${
                        label === l
                          ? 'bg-slate-900 border-slate-900 text-white'
                          : 'bg-white border-slate-200 text-slate-600'
                      }`}
                    >
                      {l}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {error && (
            <div className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
              {error}
            </div>
          )}

          <button
            disabled={saving}
            onClick={handleConfirm}
            className="w-full rounded-2xl bg-orange-500 hover:bg-orange-600 disabled:opacity-60 text-white font-extrabold py-3.5 text-sm shadow-lg shadow-orange-500/25 transition"
          >
            {saving ? 'Saving location…' : 'Confirm & proceed'}
          </button>
        </div>
      </div>
    </div>
  );
}
