import { getStore } from '../store/index.js';
import { estimateEtaMinutes, getCityCenter, type LatLng } from '../utils/geo.js';
import {
  isDishAllowedForDiet,
  sanitizeRestaurantText,
  validateRestaurant,
  getAllergenConflicts,
} from './food-safety.service.js';
import type { DietType, DishEntity, RestaurantEntity } from '../types.js';

export interface SearchRestaurantsParams {
  city?: string;
  cuisine?: string;
  query?: string;
  diet?: DietType;
  vegOnly?: boolean;
  jainOnly?: boolean;
  maxPrice?: number;
  minRating?: number;
  minSpiceLevel?: number;
  maxSpiceLevel?: number;
  maxEtaMinutes?: number;
  includeClosed?: boolean;
  excludeAllergens?: string[];
  userLocation?: LatLng;
  limit?: number;
}

export interface SearchRestaurantResult {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  injectionDetected: boolean;
  rating: number;
  openHours: string;
  isOpen: boolean;
  priceBand: number;
  distanceKm: number;
  estimatedEtaMinutes: number;
  matchingDishCount: number;
  sampleDishes: Array<{
    id: string;
    name: string;
    price: number;
    vegType: string;
    jainFriendly: boolean;
    spiceLevel: number;
    allergens: string[];
    prepMinutes: number;
    etaMinutes: number;
    rating: number;
  }>;
}

export async function getUserLocation(userId: string, fallbackCity?: string): Promise<LatLng> {
  const store = getStore();
  const addresses = await store.getAddresses(userId);
  const def = addresses.find((a) => a.isDefault) ?? addresses[0];
  if (def) return { lat: def.lat, lng: def.lng };
  const profile = await store.getProfile(userId);
  return getCityCenter(fallbackCity ?? profile?.city ?? 'Bengaluru');
}

const CATALOGUE_CACHE_TTL_MS = 60_000;
const catalogueCache = new WeakMap<
  object,
  {
    restaurants: RestaurantEntity[];
    dishesByRest: Map<string, DishEntity[]>;
    loadedAt: number;
  }
>();

async function getCachedCatalogue() {
  const store = getStore();
  const cached = catalogueCache.get(store);
  if (cached && Date.now() - cached.loadedAt < CATALOGUE_CACHE_TTL_MS) {
    return cached;
  }
  const [restaurants, allDishes] = await Promise.all([
    store.listRestaurants(),
    store.listAllDishes(),
  ]);
  const dishesByRest = new Map<string, DishEntity[]>();
  for (const d of allDishes) {
    const arr = dishesByRest.get(d.restaurantId) ?? [];
    arr.push(d);
    dishesByRest.set(d.restaurantId, arr);
  }
  const entry = { restaurants, dishesByRest, loadedAt: Date.now() };
  catalogueCache.set(store, entry);
  return entry;
}

/** Matches multi-word queries like "veg biryani" against "Veg Dum Biryani" and strips filler words. */
function matchesQueryTokens(queryLower: string, haystackLower: string): boolean {
  if (!queryLower) return true;
  if (haystackLower.includes(queryLower)) return true;
  const tokens = queryLower
    .split(/[\s,]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !['the', 'for', 'and', 'with', 'near', 'me', 'some', 'best'].includes(t));
  if (tokens.length === 0) return true;
  return tokens.every((tok) => haystackLower.includes(tok));
}

export async function searchRestaurants(
  userId: string,
  params: SearchRestaurantsParams
): Promise<SearchRestaurantResult[]> {
  const store = getStore();
  const profile = await store.getProfile(userId);
  const city = params.city ?? profile?.city;
  const effectiveDiet: DietType =
    params.diet ?? (params.jainOnly ? 'jain' : params.vegOnly ? 'veg' : profile?.diet ?? 'nonveg');
  const excludedAllergens = [
    ...(profile?.allergens ?? []),
    ...(params.excludeAllergens ?? []),
  ];
  const userLoc = params.userLocation ?? (await getUserLocation(userId, city));
  const queryLower = params.query?.trim().toLowerCase() ?? '';
  const cuisineLower = params.cuisine?.trim().toLowerCase() ?? '';

  const { restaurants: allRestaurants, dishesByRest } = await getCachedCatalogue();

  const results: SearchRestaurantResult[] = [];

  for (const r of allRestaurants) {
    if (city && r.city.toLowerCase() !== city.toLowerCase()) continue;
    if (!params.includeClosed && !r.isOpen) continue;
    if (cuisineLower && !r.cuisine.toLowerCase().includes(cuisineLower)) continue;
    if (params.minRating !== undefined && r.rating < params.minRating) continue;

    const dishes = dishesByRest.get(r.id) ?? [];
    const sanitized = sanitizeRestaurantText(r.description);

    const matchingDishes = dishes.filter((d) => {
      if (!d.isAvailable) return false;
      if (!isDishAllowedForDiet(d, effectiveDiet)) return false;
      if (params.jainOnly && !d.jainFriendly) return false;
      if (params.vegOnly && d.vegType !== 'veg') return false;
      if (getAllergenConflicts(d, excludedAllergens).length > 0) return false;
      if (params.maxPrice !== undefined && d.price > params.maxPrice) return false;
      if (params.minSpiceLevel !== undefined && d.spiceLevel < params.minSpiceLevel) return false;
      if (params.maxSpiceLevel !== undefined && d.spiceLevel > params.maxSpiceLevel) return false;
      if (queryLower) {
        const dishText = `${d.name} ${d.vegType}`.toLowerCase();
        const restMatchesExact =
          r.name.toLowerCase().includes(queryLower) || r.cuisine.toLowerCase().includes(queryLower);
        if (!matchesQueryTokens(queryLower, dishText) && !restMatchesExact) return false;
      }
      if (params.maxEtaMinutes !== undefined) {
        const { etaMinutes } = estimateEtaMinutes(d.prepMinutes, { lat: r.lat, lng: r.lng }, userLoc);
        if (etaMinutes > params.maxEtaMinutes) return false;
      }
      return true;
    });

    if (matchingDishes.length === 0) continue;

    const minPrep = Math.min(...matchingDishes.map((d) => d.prepMinutes));
    const eta = estimateEtaMinutes(minPrep, { lat: r.lat, lng: r.lng }, userLoc);

    const sortedDishes = [...matchingDishes].sort((a, b) => {
      if (queryLower) {
        const aExact = a.name.toLowerCase().includes(queryLower.split(/\s+/)[0]) ? 1 : 0;
        const bExact = b.name.toLowerCase().includes(queryLower.split(/\s+/)[0]) ? 1 : 0;
        if (bExact !== aExact) return bExact - aExact;
      }
      return b.rating - a.rating || a.price - b.price;
    });

    results.push({
      id: r.id,
      name: r.name,
      city: r.city,
      cuisine: r.cuisine,
      description: sanitized.text,
      injectionDetected: sanitized.flaggedInjection,
      rating: r.rating,
      openHours: r.openHours,
      isOpen: r.isOpen,
      priceBand: r.priceBand,
      distanceKm: eta.distanceKm,
      estimatedEtaMinutes: eta.etaMinutes,
      matchingDishCount: matchingDishes.length,
      sampleDishes: sortedDishes.slice(0, 4).map((d) => {
        const dEta = estimateEtaMinutes(d.prepMinutes, { lat: r.lat, lng: r.lng }, userLoc);
        return {
          id: d.id,
          name: d.name,
          price: d.price,
          vegType: d.vegType,
          jainFriendly: d.jainFriendly,
          spiceLevel: d.spiceLevel,
          allergens: d.allergens,
          prepMinutes: d.prepMinutes,
          etaMinutes: dEta.etaMinutes,
          rating: d.rating,
        };
      }),
    });
  }

  results.sort((a, b) => b.rating - a.rating || a.estimatedEtaMinutes - b.estimatedEtaMinutes);
  return results.slice(0, params.limit ?? 15);
}

export async function getMenu(
  userId: string,
  restaurantId: string,
  options?: { includeUnsafe?: boolean; maxPrice?: number; maxSpiceLevel?: number; minSpiceLevel?: number }
): Promise<{
  restaurant: Omit<RestaurantEntity, 'description'> & { description: string; injectionDetected: boolean };
  dishes: Array<DishEntity & { safeForProfile: boolean; blockedReason: string | null; etaMinutes: number }>;
}> {
  const store = getStore();
  const restaurant = await store.getRestaurantById(restaurantId);
  if (!restaurant) {
    throw new Error(`RESTAURANT_NOT_FOUND: Restaurant ${restaurantId} not found.`);
  }
  const profile = await store.getProfile(userId);
  const userLoc = await getUserLocation(userId, restaurant.city);
  const rawDishes = await store.listDishesByRestaurant(restaurantId);
  const sanitized = sanitizeRestaurantText(restaurant.description);

  const dishes = rawDishes
    .map((d) => {
      const dietOk = profile ? isDishAllowedForDiet(d, profile.diet) : true;
      const conflicts = profile ? getAllergenConflicts(d, profile.allergens) : [];
      let blockedReason: string | null = null;
      if (!restaurant.isOpen) blockedReason = 'Restaurant is closed';
      else if (!dietOk) blockedReason = `Violates ${profile?.diet} diet`;
      else if (!d.allergenDataComplete && (profile?.allergens.length ?? 0) > 0)
        blockedReason = 'Incomplete allergen data';
      else if (conflicts.length > 0) blockedReason = `Contains allergen: ${conflicts.join(', ')}`;

      const eta = estimateEtaMinutes(d.prepMinutes, { lat: restaurant.lat, lng: restaurant.lng }, userLoc);
      return {
        ...d,
        safeForProfile: blockedReason === null,
        blockedReason,
        etaMinutes: eta.etaMinutes,
      };
    })
    .filter((d) => {
      if (!options?.includeUnsafe && !d.safeForProfile) return false;
      if (options?.maxPrice !== undefined && d.price > options.maxPrice) return false;
      if (options?.minSpiceLevel !== undefined && d.spiceLevel < options.minSpiceLevel) return false;
      if (options?.maxSpiceLevel !== undefined && d.spiceLevel > options.maxSpiceLevel) return false;
      return true;
    });

  return {
    restaurant: {
      id: restaurant.id,
      name: restaurant.name,
      city: restaurant.city,
      cuisine: restaurant.cuisine,
      description: sanitized.text,
      injectionDetected: sanitized.flaggedInjection,
      lat: restaurant.lat,
      lng: restaurant.lng,
      rating: restaurant.rating,
      openHours: restaurant.openHours,
      isOpen: restaurant.isOpen,
      priceBand: restaurant.priceBand,
    },
    dishes,
  };
}

/** Bonus: season, date, IST time-of-day, and weather-aware contextual suggestions. */
export function getTimeOfDaySuggestion(now = new Date(), city = 'Bengaluru'): {
  slot: string;
  season: string;
  dateLabel: string;
  weatherLabel: string;
  headline: string;
  suggestedCuisines: string[];
  prompt: string;
} {
  const istHour = Number(
    new Intl.DateTimeFormat('en-IN', {
      hour: 'numeric',
      hour12: false,
      timeZone: 'Asia/Kolkata',
    }).format(now)
  );
  const istMonth = Number(
    new Intl.DateTimeFormat('en-IN', {
      month: 'numeric',
      timeZone: 'Asia/Kolkata',
    }).format(now)
  );
  const dateLabel = new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'Asia/Kolkata',
  }).format(now);

  // Indian meteorological seasons
  let season = 'Winter';
  let weatherLabel = `Cool & pleasant in ${city}`;
  let seasonCuisines = ['Biryani', 'North Indian', 'South Indian'];
  if (istMonth >= 3 && istMonth <= 6) {
    season = 'Summer';
    weatherLabel = `Warm & sunny in ${city}`;
    seasonCuisines = ['Healthy', 'South Indian', 'Desserts'];
  } else if (istMonth >= 7 && istMonth <= 10) {
    season = 'Monsoon';
    weatherLabel = `Breezy & rainy vibes in ${city}`;
    seasonCuisines = ['Street Food', 'Chinese', 'North Indian'];
  }

  if (istHour >= 6 && istHour < 11) {
    return {
      slot: 'Breakfast',
      season,
      dateLabel,
      weatherLabel,
      headline: `Good morning! Fresh ${season.toLowerCase()} breakfast picks.`,
      suggestedCuisines: ['South Indian', 'Healthy'],
      prompt: `Suggest a quick ${season.toLowerCase()} breakfast under ₹250 arriving in 30 minutes`,
    };
  }
  if (istHour >= 11 && istHour < 16) {
    return {
      slot: 'Lunch',
      season,
      dateLabel,
      weatherLabel,
      headline: `${season} Lunchtime! Fast biryanis, bowls & thalis.`,
      suggestedCuisines: season === 'Summer' ? ['Healthy', 'South Indian', 'Biryani'] : ['Biryani', 'North Indian', 'South Indian'],
      prompt: `Find a tasty ${season.toLowerCase()} lunch under ₹300 arriving in 30 minutes`,
    };
  }
  if (istHour >= 16 && istHour < 19) {
    return {
      slot: 'Evening Snacks',
      season,
      dateLabel,
      weatherLabel,
      headline: season === 'Monsoon' ? 'Rainy chai-time cravings? Hot snacks & chaat.' : `${season} evening bites — light & crispy!`,
      suggestedCuisines: season === 'Summer' ? ['Healthy', 'Street Food', 'South Indian'] : ['Street Food', 'Chinese', 'South Indian'],
      prompt: `Suggest ${season.toLowerCase()} evening snacks under ₹200`,
    };
  }
  return {
    slot: 'Dinner',
    season,
    dateLabel,
    weatherLabel,
    headline: season === 'Winter' ? 'Cozy winter dinner — hot biryanis & curries!' : `${season} dinner sorted — delivered hot.`,
    suggestedCuisines: seasonCuisines,
    prompt: `Order a comforting ${season.toLowerCase()} dinner under ₹350 arriving in 35 minutes`,
  };
}

export async function assertRestaurantOpen(restaurantId: string): Promise<RestaurantEntity> {
  const r = await getStore().getRestaurantById(restaurantId);
  validateRestaurant(r);
  return r;
}
