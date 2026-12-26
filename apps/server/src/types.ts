export type DietType = 'veg' | 'jain' | 'eggetarian' | 'nonveg';
export type VegType = 'veg' | 'egg' | 'nonveg';
export type OrderStatus =
  | 'PLACED'
  | 'ACCEPTED'
  | 'PREPARING'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED';

export type GroupOrderStatus = 'OPEN' | 'LOCKED' | 'ORDERED' | 'EXPIRED' | 'CANCELLED';

export interface UserEntity {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  isEvalUser: boolean;
  createdAt: Date;
}

export interface UserProfileEntity {
  id: string;
  userId: string;
  diet: DietType;
  allergens: string[];
  dislikedIngredients: string[];
  preferredCuisines: string[];
  preferredDishes: string[];
  spicePreference: string;
  preferredLanguage: string;
  healthNotes: string;
  onboardingCompleted: boolean;
  defaultBudget: number;
  walletBalance: number;
  city: string;
  updatedAt: Date;
}

export interface AddressEntity {
  id: string;
  userId: string;
  label: string;
  line1: string;
  city: string;
  lat: number;
  lng: number;
  isDefault: boolean;
}

export interface RestaurantEntity {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  openHours: string;
  isOpen: boolean;
  priceBand: number;
}

export interface DishEntity {
  id: string;
  restaurantId: string;
  name: string;
  vegType: VegType;
  jainFriendly: boolean;
  spiceLevel: number;
  allergens: string[];
  allergenDataComplete: boolean;
  price: number;
  prepMinutes: number;
  rating: number;
  isAvailable: boolean;
}

export interface CartItemEntity {
  id: string;
  cartId: string;
  dishId: string;
  quantity: number;
  addedAt: Date;
}

export interface CartViewItem {
  id: string;
  dishId: string;
  dishName: string;
  restaurantId: string;
  restaurantName: string;
  vegType: VegType;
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
  items: CartViewItem[];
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

export interface OrderConfirmationEntity {
  id: string;
  userId: string;
  cartSnapshotHash: string;
  cartSnapshotJson: CartViewItem[];
  totalAmount: number;
  requiresHighValueAck: boolean;
  expiresAt: Date;
  consumedAt: Date | null;
  createdAt: Date;
}

export interface OrderItemEntity {
  id: string;
  orderId: string;
  dishId: string;
  dishName: string;
  restaurantId: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface OrderStatusEventEntity {
  id: string;
  orderId: string;
  status: OrderStatus;
  note: string;
  createdAt: Date;
}

export interface OrderEntity {
  id: string;
  userId: string;
  restaurantId: string;
  restaurantName: string;
  status: OrderStatus;
  subtotal: number;
  deliveryFee: number;
  totalAmount: number;
  etaMinutes: number;
  deliveryAddress: string;
  confirmationId: string;
  createdAt: Date;
  updatedAt: Date;
  items: OrderItemEntity[];
  statusHistory: OrderStatusEventEntity[];
}

export interface GroupMemberEntity {
  id: string;
  groupOrderId: string;
  userId: string;
  displayName: string;
  role: 'creator' | 'member';
  diet: DietType;
  allergens: string[];
  joinedAt: Date;
}

export interface GroupCartItemEntity {
  id: string;
  groupOrderId: string;
  memberId: string;
  dishId: string;
  quantity: number;
  priceSnapshot: number;
  addedAt: Date;
}

export interface GroupOrderEntity {
  id: string;
  creatorId: string;
  restaurantId: string | null;
  title: string;
  inviteToken: string;
  status: GroupOrderStatus;
  groupBudget: number;
  deliveryAddress: string;
  confirmationId: string | null;
  orderId: string | null;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}
