import type {
  AddressEntity,
  CartItemEntity,
  CartViewItem,
  DietType,
  DishEntity,
  GroupCartItemEntity,
  GroupMemberEntity,
  GroupOrderEntity,
  GroupOrderStatus,
  OrderConfirmationEntity,
  OrderEntity,
  OrderItemEntity,
  OrderStatus,
  RestaurantEntity,
  UserEntity,
  UserProfileEntity,
} from '../types.js';

export interface CreateUserInput {
  email: string;
  name: string;
  passwordHash: string;
  isEvalUser?: boolean;
  diet: DietType;
  allergens: string[];
  defaultBudget: number;
  city: string;
  addressLine?: string;
}

export interface PlaceOrderAtomicInput {
  userId: string;
  confirmationId: string;
  cartSnapshotHash: string;
  restaurantId: string;
  restaurantName: string;
  subtotal: number;
  deliveryFee: number;
  totalAmount: number;
  etaMinutes: number;
  deliveryAddress: string;
  items: Omit<OrderItemEntity, 'id' | 'orderId'>[];
  clearCart: boolean;
}

export interface IDataStore {
  readonly mode: 'postgres' | 'memory';
  init(): Promise<void>;

  // Users & profiles
  findUserByEmail(email: string): Promise<UserEntity | null>;
  findUserById(id: string): Promise<UserEntity | null>;
  createUserWithProfile(input: CreateUserInput): Promise<{
    user: UserEntity;
    profile: UserProfileEntity;
    address: AddressEntity;
  }>;
  getProfile(userId: string): Promise<UserProfileEntity | null>;
  updateProfile(
    userId: string,
    patch: Partial<
      Pick<
        UserProfileEntity,
        | 'diet'
        | 'allergens'
        | 'dislikedIngredients'
        | 'preferredCuisines'
        | 'preferredDishes'
        | 'spicePreference'
        | 'preferredLanguage'
        | 'healthNotes'
        | 'onboardingCompleted'
        | 'defaultBudget'
        | 'walletBalance'
        | 'city'
      >
    >
  ): Promise<UserProfileEntity>;
  getAddresses(userId: string): Promise<AddressEntity[]>;
  upsertDefaultAddress(
    userId: string,
    addr: { label?: string; line1: string; city: string; lat?: number; lng?: number }
  ): Promise<AddressEntity>;
  setDefaultAddress(userId: string, addressId: string): Promise<AddressEntity>;
  deleteAddress(userId: string, addressId: string): Promise<boolean>;

  // Catalogue
  listRestaurants(): Promise<RestaurantEntity[]>;
  getRestaurantById(id: string): Promise<RestaurantEntity | null>;
  listDishesByRestaurant(restaurantId: string): Promise<DishEntity[]>;
  listAllDishes(): Promise<DishEntity[]>;
  getDishById(id: string): Promise<DishEntity | null>;

  // Cart (per-user isolated)
  getCartItems(userId: string): Promise<CartItemEntity[]>;
  upsertCartItem(userId: string, dishId: string, quantity: number, mode: 'add' | 'set'): Promise<CartItemEntity>;
  removeCartItem(userId: string, cartItemIdOrDishId: string): Promise<boolean>;
  clearCart(userId: string): Promise<void>;

  // Confirmations & Orders
  createConfirmation(data: {
    userId: string;
    cartSnapshotHash: string;
    cartSnapshotJson: CartViewItem[];
    totalAmount: number;
    requiresHighValueAck: boolean;
    expiresAt: Date;
  }): Promise<OrderConfirmationEntity>;
  getConfirmationById(id: string): Promise<OrderConfirmationEntity | null>;
  invalidateConfirmationsForUser(userId: string): Promise<number>;
  placeOrderAtomic(input: PlaceOrderAtomicInput): Promise<OrderEntity>;
  getOrderById(orderId: string): Promise<OrderEntity | null>;
  listOrdersByUser(userId: string): Promise<OrderEntity[]>;
  transitionOrderStatus(orderId: string, status: OrderStatus, note: string): Promise<OrderEntity>;

  // Group Orders
  createGroupOrder(data: {
    creatorId: string;
    creatorName: string;
    creatorDiet: DietType;
    creatorAllergens: string[];
    title: string;
    restaurantId: string | null;
    groupBudget: number;
    deliveryAddress: string;
    inviteToken: string;
    expiresAt: Date;
  }): Promise<{ group: GroupOrderEntity; member: GroupMemberEntity }>;
  getGroupOrderById(id: string): Promise<GroupOrderEntity | null>;
  getGroupOrderByInvite(inviteToken: string): Promise<GroupOrderEntity | null>;
  getGroupMembers(groupOrderId: string): Promise<GroupMemberEntity[]>;
  addGroupMember(data: {
    groupOrderId: string;
    userId: string;
    displayName: string;
    diet: DietType;
    allergens: string[];
  }): Promise<GroupMemberEntity>;
  getGroupItems(groupOrderId: string): Promise<GroupCartItemEntity[]>;
  addGroupItem(data: {
    groupOrderId: string;
    memberId: string;
    dishId: string;
    quantity: number;
    priceSnapshot: number;
  }): Promise<GroupCartItemEntity>;
  removeGroupItem(groupOrderId: string, itemId: string): Promise<boolean>;
  updateGroupOrder(
    groupOrderId: string,
    patch: Partial<
      Pick<GroupOrderEntity, 'status' | 'restaurantId' | 'confirmationId' | 'orderId' | 'groupBudget'>
    >
  ): Promise<GroupOrderEntity>;
  listGroupsForUser(userId: string): Promise<GroupOrderEntity[]>;
}

export type { GroupOrderStatus };
