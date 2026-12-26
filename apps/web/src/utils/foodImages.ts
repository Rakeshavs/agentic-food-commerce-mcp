/**
 * Curated high-resolution food photography URLs (Unsplash) mapped for all 46 unique
 * base dishes in `twiggy_genie_v1/dishes.json`, plus cuisine/banner fallbacks.
 */
const IMAGE_BANK = {
  // 46 unique base dishes (each has its own distinct photo URL)
  alooParatha: 'https://images.unsplash.com/photo-1626132647523-66f5bf380027?auto=format&fit=crop&w=800&q=80',
  bhelPuri: 'https://images.unsplash.com/photo-1606491956689-2ea866880c84?auto=format&fit=crop&w=800&q=80',
  butterChicken: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?auto=format&fit=crop&w=800&q=80',
  chettinadChicken: 'https://images.unsplash.com/photo-1610057099443-fde8c4d50f91?auto=format&fit=crop&w=800&q=80',
  chickenKathiRoll: 'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?auto=format&fit=crop&w=800&q=80',
  chilliPaneer: 'https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?auto=format&fit=crop&w=800&q=80',
  chocolateBrownie: 'https://images.unsplash.com/photo-1564355808539-22fda35bed7e?auto=format&fit=crop&w=800&q=80',
  choleBhature: 'https://images.unsplash.com/photo-1589647363585-f4a7d3877b10?auto=format&fit=crop&w=800&q=80',
  crabMasala: 'https://images.unsplash.com/photo-1559737558-2f5a35f4523b?auto=format&fit=crop&w=800&q=80',
  dabeli: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=800&q=80',
  dalMakhani: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=800&q=80',
  eggBiryani: 'https://images.unsplash.com/photo-1589302168068-964664d93dc0?auto=format&fit=crop&w=800&q=80',
  eggFriedRice: 'https://images.unsplash.com/photo-1603133872878-684f208fb84b?auto=format&fit=crop&w=800&q=80',
  fishFry: 'https://images.unsplash.com/photo-1580476262798-bddd9f4b7369?auto=format&fit=crop&w=800&q=80',
  fruitCustard: 'https://images.unsplash.com/photo-1488477181946-6428a0291777?auto=format&fit=crop&w=800&q=80',
  grilledChickenBowl: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=800&q=80',
  gulabJamun: 'https://images.unsplash.com/photo-1551024601-bec78aea704b?auto=format&fit=crop&w=800&q=80',
  hyderabadiChickenBiryani: 'https://images.unsplash.com/photo-1633945274405-b6c8069047b0?auto=format&fit=crop&w=800&q=80',
  idliSambar: 'https://images.unsplash.com/photo-1589301760014-d929f3979dbc?auto=format&fit=crop&w=800&q=80',
  jeeraRice: 'https://images.unsplash.com/photo-1596560548464-f010549b84d7?auto=format&fit=crop&w=800&q=80',
  kadaiPaneer: 'https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=800&q=80',
  kungPaoChicken: 'https://images.unsplash.com/photo-1525755662778-989d0524087e?auto=format&fit=crop&w=800&q=80',
  lemonRice: 'https://images.unsplash.com/photo-1516714435131-44d6b64dc6a2?auto=format&fit=crop&w=800&q=80',
  masalaDosa: 'https://images.unsplash.com/photo-1668236543090-82eba5ee5976?auto=format&fit=crop&w=800&q=80',
  meduVada: 'https://images.unsplash.com/photo-1630383249896-424e482df921?auto=format&fit=crop&w=800&q=80',
  milletKhichdi: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?auto=format&fit=crop&w=800&q=80',
  muttonBiryani: 'https://images.unsplash.com/photo-1642821373181-696a54913e93?auto=format&fit=crop&w=800&q=80',
  mysoreMasalaDosa: 'https://images.unsplash.com/photo-1589301773859-bb024d3ad558?auto=format&fit=crop&w=800&q=80',
  paneerBiryani: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=800&q=80',
  paneerButterMasala: 'https://images.unsplash.com/photo-1565557623262-b51c2513a641?auto=format&fit=crop&w=800&q=80',
  paneerTikkaSalad: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=800&q=80',
  paniPuri: 'https://images.unsplash.com/photo-1601050690117-94f5f6fa8bd7?auto=format&fit=crop&w=800&q=80',
  pavBhaji: 'https://images.unsplash.com/photo-1517244683847-7456b63c5969?auto=format&fit=crop&w=800&q=80',
  peanutChikki: 'https://images.unsplash.com/photo-1599599810769-bcde5a160d32?auto=format&fit=crop&w=800&q=80',
  prawnCurry: 'https://images.unsplash.com/photo-1559847844-5315695dadae?auto=format&fit=crop&w=800&q=80',
  quinoaSalad: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=800&q=80',
  rasmalai: 'https://images.unsplash.com/photo-1563729784474-d77dbb933a9e?auto=format&fit=crop&w=800&q=80',
  ravaUpma: 'https://images.unsplash.com/photo-1610192244261-3f33de3f55e4?auto=format&fit=crop&w=800&q=80',
  roganJosh: 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=800&q=80',
  schezwanFriedRice: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=800&q=80',
  sproutsChaat: 'https://images.unsplash.com/photo-1567337710282-00832b415979?auto=format&fit=crop&w=800&q=80',
  vadaPav: 'https://images.unsplash.com/photo-1606755962773-d324e0a13086?auto=format&fit=crop&w=800&q=80',
  vegDumBiryani: 'https://images.unsplash.com/photo-1599043513900-ed6fe01d3833?auto=format&fit=crop&w=800&q=80',
  vegHakkaNoodles: 'https://images.unsplash.com/photo-1585032226651-759b368d7246?auto=format&fit=crop&w=800&q=80',
  vegManchurian: 'https://images.unsplash.com/photo-1625220194771-7ebdea0b70b9?auto=format&fit=crop&w=800&q=80',
  vegThali: 'https://images.unsplash.com/photo-1596797038530-2c107229654b?auto=format&fit=crop&w=800&q=80',

  // Hero & Auth banners
  heroBanner: 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=1200&q=80',
  authHero: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=1000&q=80',
};

/** Ordered from most-specific dish name to broader cuisine keywords so variants resolve accurately. */
const DISH_MATCHERS: Array<[string, string]> = [
  ['hyderabadi chicken biryani', IMAGE_BANK.hyderabadiChickenBiryani],
  ['mysore masala dosa', IMAGE_BANK.mysoreMasalaDosa],
  ['paneer butter masala', IMAGE_BANK.paneerButterMasala],
  ['paneer tikka salad', IMAGE_BANK.paneerTikkaSalad],
  ['grilled chicken bowl', IMAGE_BANK.grilledChickenBowl],
  ['chicken kathi roll', IMAGE_BANK.chickenKathiRoll],
  ['schezwan fried rice', IMAGE_BANK.schezwanFriedRice],
  ['chettinad chicken', IMAGE_BANK.chettinadChicken],
  ['chocolate brownie', IMAGE_BANK.chocolateBrownie],
  ['kung pao chicken', IMAGE_BANK.kungPaoChicken],
  ['veg hakka noodles', IMAGE_BANK.vegHakkaNoodles],
  ['veg dum biryani', IMAGE_BANK.vegDumBiryani],
  ['veg manchurian', IMAGE_BANK.vegManchurian],
  ['butter chicken', IMAGE_BANK.butterChicken],
  ['egg fried rice', IMAGE_BANK.eggFriedRice],
  ['millet khichdi', IMAGE_BANK.milletKhichdi],
  ['mutton biryani', IMAGE_BANK.muttonBiryani],
  ['paneer biryani', IMAGE_BANK.paneerBiryani],
  ['chole bhature', IMAGE_BANK.choleBhature],
  ['chilli paneer', IMAGE_BANK.chilliPaneer],
  ['fruit custard', IMAGE_BANK.fruitCustard],
  ['peanut chikki', IMAGE_BANK.peanutChikki],
  ['sprouts chaat', IMAGE_BANK.sproutsChaat],
  ['aloo paratha', IMAGE_BANK.alooParatha],
  ['dal makhani', IMAGE_BANK.dalMakhani],
  ['egg biryani', IMAGE_BANK.eggBiryani],
  ['gulab jamun', IMAGE_BANK.gulabJamun],
  ['idli sambar', IMAGE_BANK.idliSambar],
  ['kadai paneer', IMAGE_BANK.kadaiPaneer],
  ['masala dosa', IMAGE_BANK.masalaDosa],
  ['prawn curry', IMAGE_BANK.prawnCurry],
  ['quinoa salad', IMAGE_BANK.quinoaSalad],
  ['crab masala', IMAGE_BANK.crabMasala],
  ['jeera rice', IMAGE_BANK.jeeraRice],
  ['lemon rice', IMAGE_BANK.lemonRice],
  ['medu vada', IMAGE_BANK.meduVada],
  ['pani puri', IMAGE_BANK.paniPuri],
  ['pav bhaji', IMAGE_BANK.pavBhaji],
  ['rava upma', IMAGE_BANK.ravaUpma],
  ['rogan josh', IMAGE_BANK.roganJosh],
  ['bhel puri', IMAGE_BANK.bhelPuri],
  ['fish fry', IMAGE_BANK.fishFry],
  ['rasmalai', IMAGE_BANK.rasmalai],
  ['vada pav', IMAGE_BANK.vadaPav],
  ['veg thali', IMAGE_BANK.vegThali],
  ['dabeli', IMAGE_BANK.dabeli],

  // Cuisine / generic fallbacks
  ['biryani', IMAGE_BANK.vegDumBiryani],
  ['south indian', IMAGE_BANK.masalaDosa],
  ['north indian', IMAGE_BANK.dalMakhani],
  ['chinese', IMAGE_BANK.vegHakkaNoodles],
  ['street food', IMAGE_BANK.pavBhaji],
  ['dessert', IMAGE_BANK.rasmalai],
  ['healthy', IMAGE_BANK.quinoaSalad],
  ['seafood', IMAGE_BANK.prawnCurry],
  ['paneer', IMAGE_BANK.kadaiPaneer],
  ['dosa', IMAGE_BANK.masalaDosa],
  ['chicken', IMAGE_BANK.butterChicken],
];

export function getFoodImage(dishOrName?: string, cuisine?: string): string {
  const dishKey = (dishOrName ?? '').toLowerCase();
  const combinedKey = `${dishOrName ?? ''} ${cuisine ?? ''}`.toLowerCase();

  for (const [needle, url] of DISH_MATCHERS) {
    if (dishKey.includes(needle)) return url;
  }
  for (const [needle, url] of DISH_MATCHERS) {
    if (combinedKey.includes(needle)) return url;
  }
  return IMAGE_BANK.vegThali;
}

export const HERO_FOOD_IMAGE = IMAGE_BANK.heroBanner;
export const AUTH_HERO_IMAGE = IMAGE_BANK.authHero;
export const FALLBACK_FOOD_IMAGE =
  'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=800&q=80';

/** Ensures no food thumbnail ever renders broken — swaps to a reliable fallback food photo. */
export function handleFoodImgError(e: React.SyntheticEvent<HTMLImageElement>): void {
  const img = e.currentTarget;
  if (img.dataset.fallbackApplied) return;
  img.dataset.fallbackApplied = 'true';
  img.src = FALLBACK_FOOD_IMAGE;
}

export const FOOD_CATEGORIES = [
  { id: 'all', label: 'All', cuisine: '', image: IMAGE_BANK.vegThali },
  { id: 'biryani', label: 'Biryani', cuisine: 'Biryani', image: IMAGE_BANK.hyderabadiChickenBiryani },
  { id: 'south', label: 'South Indian', cuisine: 'South Indian', image: IMAGE_BANK.masalaDosa },
  { id: 'north', label: 'Paneer & North', cuisine: 'North Indian', image: IMAGE_BANK.kadaiPaneer },
  { id: 'chinese', label: 'Chinese', cuisine: 'Chinese', image: IMAGE_BANK.vegHakkaNoodles },
  { id: 'street', label: 'Street Food', cuisine: 'Street Food', image: IMAGE_BANK.pavBhaji },
  { id: 'desserts', label: 'Desserts', cuisine: 'Desserts', image: IMAGE_BANK.gulabJamun },
  { id: 'healthy', label: 'Healthy', cuisine: 'Healthy', image: IMAGE_BANK.quinoaSalad },
  { id: 'seafood', label: 'Seafood', cuisine: 'Seafood', image: IMAGE_BANK.prawnCurry },
];
