export type DietType = 'veg' | 'jain' | 'eggetarian' | 'nonveg';

export interface UserProfile {
  diet: DietType;
  allergens: string[];
  dislikedIngredients: string[];
  preferredCuisines: string[];
  preferredDishes: string[];
  spicePreference: 'mild' | 'medium' | 'spicy' | 'extra_spicy';
  preferredLanguage: 'english' | 'hinglish' | 'hindi';
  healthNotes?: string;
  onboardingCompleted: boolean;
  defaultBudget: number;
  walletBalance?: number;
  city: string;
}

export interface AddressRecord {
  id: string;
  userId: string;
  label: string;
  line1: string;
  city: string;
  lat: number;
  lng: number;
  isDefault: boolean;
}

export interface UserInfo {
  id: string;
  email: string;
  name: string;
}

export interface RestaurantSampleDish {
  id: string;
  name: string;
  price: number;
  vegType: 'veg' | 'egg' | 'nonveg';
  jainFriendly: boolean;
  spiceLevel: number;
  allergens: string[];
  prepMinutes: number;
  etaMinutes: number;
  rating: number;
}

export interface RestaurantSummary {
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
  sampleDishes: RestaurantSampleDish[];
}

export interface MenuDish {
  id: string;
  restaurantId: string;
  name: string;
  vegType: 'veg' | 'egg' | 'nonveg';
  jainFriendly: boolean;
  spiceLevel: number;
  allergens: string[];
  price: number;
  prepMinutes: number;
  rating: number;
  safeForProfile: boolean;
  blockedReason: string | null;
  etaMinutes: number;
}

export interface RecommendedDishCard {
  id: string;
  name: string;
  restaurantId: string;
  restaurantName: string;
  cuisine: string;
  price: number;
  vegType: string;
  jainFriendly: boolean;
  spiceLevel: number;
  rating: number;
  etaMinutes: number;
}

export interface CartItem {
  id: string;
  dishId: string;
  dishName: string;
  restaurantId: string;
  restaurantName: string;
  vegType: 'veg' | 'egg' | 'nonveg';
  jainFriendly: boolean;
  spiceLevel: number;
  allergens: string[];
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  prepMinutes: number;
}

export interface CartView {
  userId: string;
  items: CartItem[];
  itemCount: number;
  subtotal: number;
  deliveryFee: number;
  totalAmount: number;
  restaurantIds: string[];
  estimatedEtaMinutes: number | null;
  requiresHighValueConfirmation: boolean;
  exceedsDefaultBudget: boolean;
  defaultBudget: number;
}

export interface ToolTraceEntry {
  tool: string;
  args: Record<string, unknown>;
  result: unknown;
  isError: boolean;
  durationMs: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  toolTrace?: ToolTraceEntry[];
  recommendedDishes?: RecommendedDishCard[];
  safetyAlerts?: string[];
  provider?: string;
  latencyMs?: number;
}

export interface OrderRecord {
  id: string;
  restaurantName: string;
  status: 'PLACED' | 'ACCEPTED' | 'PREPARING' | 'OUT_FOR_DELIVERY' | 'DELIVERED' | 'CANCELLED';
  subtotal: number;
  deliveryFee: number;
  totalAmount: number;
  etaMinutes: number;
  deliveryAddress: string;
  createdAt: string;
  items: Array<{ id: string; dishName: string; quantity: number; lineTotal: number }>;
  statusHistory: Array<{ id: string; status: string; note: string; createdAt: string }>;
}

export interface PreviewOrderResponse {
  confirmation_id: string;
  expires_at: string;
  cart: CartView;
  delivery_address: string;
  requires_high_value_confirmation: boolean;
  exceeds_default_budget: boolean;
  warnings: string[];
  message: string;
}

export interface GroupView {
  group: {
    id: string;
    creatorId: string;
    restaurantId: string | null;
    title: string;
    inviteToken: string;
    status: string;
    groupBudget: number;
    deliveryAddress: string;
    orderId: string | null;
  };
  inviteUrl: string;
  restaurantName: string | null;
  members: Array<{
    id: string;
    userId: string;
    displayName: string;
    role: string;
    subtotal: number;
  }>;
  items: Array<{
    id: string;
    memberId: string;
    memberName: string;
    memberUserId: string;
    dishId: string;
    dishName: string;
    vegType: string;
    allergens: string[];
    quantity: number;
    priceSnapshot: number;
    lineTotal: number;
  }>;
  subtotal: number;
  deliveryFee: number;
  totalAmount: number;
  exceedsGroupBudget: boolean;
  requiresHighValueConfirmation: boolean;
}
