import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';
import { getCityCenter } from '../utils/geo.js';
import { normalizeAllergenList } from '../utils/allergens.js';
import type {
  AddressEntity,
  CartItemEntity,
  CartViewItem,
  DietType,
  DishEntity,
  GroupCartItemEntity,
  GroupMemberEntity,
  GroupOrderEntity,
  OrderConfirmationEntity,
  OrderEntity,
  OrderStatus,
  RestaurantEntity,
  UserEntity,
  UserProfileEntity,
} from '../types.js';
import type { CreateUserInput, IDataStore, PlaceOrderAtomicInput } from './interface.js';

interface RawRestaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
}

interface RawDish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: 'veg' | 'egg' | 'nonveg';
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
}

const cuid = (prefix: string) => `${prefix}_${crypto.randomBytes(8).toString('hex')}`;

export class MemoryStore implements IDataStore {
  readonly mode = 'memory' as const;

  private users = new Map<string, UserEntity>();
  private usersByEmail = new Map<string, string>();
  private profiles = new Map<string, UserProfileEntity>();
  private addresses = new Map<string, AddressEntity[]>();
  private restaurants = new Map<string, RestaurantEntity>();
  private dishes = new Map<string, DishEntity>();
  private dishesByRestaurant = new Map<string, DishEntity[]>();
  private carts = new Map<string, CartItemEntity[]>(); // keyed by userId
  private confirmations = new Map<string, OrderConfirmationEntity>();
  private orders = new Map<string, OrderEntity>();
  private groupOrders = new Map<string, GroupOrderEntity>();
  private groupByInvite = new Map<string, string>();
  private groupMembers = new Map<string, GroupMemberEntity[]>();
  private groupItems = new Map<string, GroupCartItemEntity[]>();
  private initialized = false;

  async init(): Promise<void> {
    if (this.initialized) return;
    const rawRestaurants = JSON.parse(
      fs.readFileSync(path.join(config.datasetDir, 'restaurants.json'), 'utf8')
    ) as RawRestaurant[];
    const rawDishes = JSON.parse(
      fs.readFileSync(path.join(config.datasetDir, 'dishes.json'), 'utf8')
    ) as RawDish[];

    for (const r of rawRestaurants) {
      const entity: RestaurantEntity = {
        id: r.id,
        name: r.name,
        city: r.city,
        cuisine: r.cuisine,
        description: r.description,
        lat: r.lat,
        lng: r.lng,
        rating: r.rating,
        openHours: r.open_hours,
        isOpen: r.is_open,
        priceBand: r.price_band,
      };
      this.restaurants.set(entity.id, entity);
      this.dishesByRestaurant.set(entity.id, []);
    }

    for (const d of rawDishes) {
      const entity: DishEntity = {
        id: d.id,
        restaurantId: d.restaurant_id,
        name: d.name,
        vegType: d.veg_type,
        jainFriendly: d.jain_friendly,
        spiceLevel: d.spice_level,
        allergens: normalizeAllergenList(d.allergens ?? []),
        allergenDataComplete: Array.isArray(d.allergens),
        price: d.price,
        prepMinutes: d.prep_minutes,
        rating: d.rating,
        isAvailable: true,
      };
      this.dishes.set(entity.id, entity);
      const list = this.dishesByRestaurant.get(entity.restaurantId) ?? [];
      list.push(entity);
      this.dishesByRestaurant.set(entity.restaurantId, list);
    }

    this.initialized = true;
  }

  async findUserByEmail(email: string): Promise<UserEntity | null> {
    const id = this.usersByEmail.get(email.trim().toLowerCase());
    return id ? this.users.get(id) ?? null : null;
  }

  async findUserById(id: string): Promise<UserEntity | null> {
    return this.users.get(id) ?? null;
  }

  async createUserWithProfile(input: CreateUserInput) {
    const emailNorm = input.email.trim().toLowerCase();
    if (this.usersByEmail.has(emailNorm)) {
      throw new Error('USER_EXISTS: An account with this email already exists.');
    }
    const id = cuid('usr');
    const now = new Date();
    const user: UserEntity = {
      id,
      email: emailNorm,
      name: input.name,
      passwordHash: input.passwordHash,
      isEvalUser: Boolean(input.isEvalUser),
      createdAt: now,
    };
    const profile: UserProfileEntity = {
      id: cuid('prof'),
      userId: id,
      diet: input.diet,
      allergens: normalizeAllergenList(input.allergens),
      dislikedIngredients: [],
      preferredCuisines: [],
      preferredDishes: [],
      spicePreference: 'medium',
      preferredLanguage: 'english',
      healthNotes: '',
      onboardingCompleted: false,
      defaultBudget: input.defaultBudget,
      walletBalance: 0,
      city: input.city,
      updatedAt: now,
    };
    const center = getCityCenter(input.city);
    const address: AddressEntity = {
      id: cuid('addr'),
      userId: id,
      label: 'Home',
      line1: input.addressLine ?? `${input.city} City Center`,
      city: input.city,
      lat: center.lat,
      lng: center.lng,
      isDefault: true,
    };
    this.users.set(id, user);
    this.usersByEmail.set(emailNorm, id);
    this.profiles.set(id, profile);
    this.addresses.set(id, [address]);
    this.carts.set(id, []);
    return { user, profile, address };
  }

  async getProfile(userId: string): Promise<UserProfileEntity | null> {
    return this.profiles.get(userId) ?? null;
  }

  async updateProfile(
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
  ): Promise<UserProfileEntity> {
    const existing = this.profiles.get(userId);
    if (!existing) throw new Error('NOT_FOUND: Profile not found.');
    const updated: UserProfileEntity = {
      ...existing,
      diet: patch.diet ?? existing.diet,
      allergens: patch.allergens ? normalizeAllergenList(patch.allergens) : existing.allergens,
      dislikedIngredients: patch.dislikedIngredients ?? existing.dislikedIngredients,
      preferredCuisines: patch.preferredCuisines ?? existing.preferredCuisines,
      preferredDishes: patch.preferredDishes ?? existing.preferredDishes,
      spicePreference: patch.spicePreference ?? existing.spicePreference,
      preferredLanguage: patch.preferredLanguage ?? existing.preferredLanguage,
      healthNotes: patch.healthNotes ?? existing.healthNotes,
      onboardingCompleted: patch.onboardingCompleted ?? existing.onboardingCompleted,
      defaultBudget: patch.defaultBudget ?? existing.defaultBudget,
      walletBalance: patch.walletBalance ?? existing.walletBalance,
      city: patch.city ?? existing.city,
      updatedAt: new Date(),
    };
    this.profiles.set(userId, updated);
    return updated;
  }

  async setDefaultAddress(userId: string, addressId: string): Promise<AddressEntity> {
    const list = this.addresses.get(userId) ?? [];
    const target = list.find((a) => a.id === addressId);
    if (!target) throw new Error('NOT_FOUND: Address not found.');
    const updated = list.map((a) => ({ ...a, isDefault: a.id === addressId }));
    this.addresses.set(userId, updated);
    return updated.find((a) => a.id === addressId)!;
  }

  async deleteAddress(userId: string, addressId: string): Promise<boolean> {
    const list = this.addresses.get(userId) ?? [];
    const next = list.filter((a) => a.id !== addressId);
    if (next.length === list.length) return false;
    if (next.length > 0 && !next.some((a) => a.isDefault)) {
      next[0] = { ...next[0], isDefault: true };
    }
    this.addresses.set(userId, next);
    return true;
  }

  async getAddresses(userId: string): Promise<AddressEntity[]> {
    return [...(this.addresses.get(userId) ?? [])];
  }

  async upsertDefaultAddress(
    userId: string,
    addr: { label?: string; line1: string; city: string; lat?: number; lng?: number }
  ): Promise<AddressEntity> {
    const center = getCityCenter(addr.city);
    const list = (this.addresses.get(userId) ?? []).map((a) => ({ ...a, isDefault: false }));
    const created: AddressEntity = {
      id: cuid('addr'),
      userId,
      label: addr.label ?? 'Home',
      line1: addr.line1,
      city: addr.city,
      lat: addr.lat ?? center.lat,
      lng: addr.lng ?? center.lng,
      isDefault: true,
    };
    list.unshift(created);
    this.addresses.set(userId, list);
    return created;
  }

  async listRestaurants(): Promise<RestaurantEntity[]> {
    return [...this.restaurants.values()];
  }

  async getRestaurantById(id: string): Promise<RestaurantEntity | null> {
    return this.restaurants.get(id) ?? null;
  }

  async listDishesByRestaurant(restaurantId: string): Promise<DishEntity[]> {
    return [...(this.dishesByRestaurant.get(restaurantId) ?? [])];
  }

  async listAllDishes(): Promise<DishEntity[]> {
    return [...this.dishes.values()];
  }

  async getDishById(id: string): Promise<DishEntity | null> {
    return this.dishes.get(id) ?? null;
  }

  async getCartItems(userId: string): Promise<CartItemEntity[]> {
    return [...(this.carts.get(userId) ?? [])];
  }

  async upsertCartItem(
    userId: string,
    dishId: string,
    quantity: number,
    mode: 'add' | 'set'
  ): Promise<CartItemEntity> {
    const list = this.carts.get(userId) ?? [];
    const existing = list.find((item) => item.dishId === dishId);
    if (existing) {
      existing.quantity = mode === 'set' ? quantity : existing.quantity + quantity;
      this.carts.set(userId, list);
      return { ...existing };
    }
    const item: CartItemEntity = {
      id: cuid('ci'),
      cartId: `cart_${userId}`,
      dishId,
      quantity,
      addedAt: new Date(),
    };
    list.push(item);
    this.carts.set(userId, list);
    return { ...item };
  }

  async removeCartItem(userId: string, cartItemIdOrDishId: string): Promise<boolean> {
    const list = this.carts.get(userId) ?? [];
    const next = list.filter(
      (item) => item.id !== cartItemIdOrDishId && item.dishId !== cartItemIdOrDishId
    );
    if (next.length === list.length) return false;
    this.carts.set(userId, next);
    return true;
  }

  async clearCart(userId: string): Promise<void> {
    this.carts.set(userId, []);
  }

  async createConfirmation(data: {
    userId: string;
    cartSnapshotHash: string;
    cartSnapshotJson: CartViewItem[];
    totalAmount: number;
    requiresHighValueAck: boolean;
    expiresAt: Date;
  }): Promise<OrderConfirmationEntity> {
    const entity: OrderConfirmationEntity = {
      id: cuid('cfm'),
      userId: data.userId,
      cartSnapshotHash: data.cartSnapshotHash,
      cartSnapshotJson: data.cartSnapshotJson,
      totalAmount: data.totalAmount,
      requiresHighValueAck: data.requiresHighValueAck,
      expiresAt: data.expiresAt,
      consumedAt: null,
      createdAt: new Date(),
    };
    this.confirmations.set(entity.id, entity);
    return { ...entity };
  }

  async getConfirmationById(id: string): Promise<OrderConfirmationEntity | null> {
    const found = this.confirmations.get(id);
    return found ? { ...found } : null;
  }

  async invalidateConfirmationsForUser(userId: string): Promise<number> {
    let count = 0;
    const expired = new Date(Date.now() - 1000);
    for (const c of this.confirmations.values()) {
      if (c.userId === userId && !c.consumedAt && c.expiresAt.getTime() > Date.now()) {
        c.expiresAt = expired;
        count += 1;
      }
    }
    return count;
  }

  async placeOrderAtomic(input: PlaceOrderAtomicInput): Promise<OrderEntity> {
    const confirmation = this.confirmations.get(input.confirmationId);
    if (!confirmation) {
      throw new Error('CONFIRMATION_INVALID: Confirmation ID does not exist.');
    }
    if (confirmation.userId !== input.userId) {
      throw new Error('CONFIRMATION_FORBIDDEN: Confirmation ID does not belong to this user.');
    }
    if (confirmation.consumedAt) {
      throw new Error('CONFIRMATION_USED: Confirmation ID has already been used.');
    }
    if (confirmation.expiresAt.getTime() < Date.now()) {
      throw new Error('CONFIRMATION_EXPIRED: Confirmation ID has expired.');
    }
    if (confirmation.cartSnapshotHash !== input.cartSnapshotHash) {
      throw new Error('CONFIRMATION_MISMATCH: Cart contents changed since preview_order.');
    }

    const now = new Date();
    confirmation.consumedAt = now;
    const orderId = cuid('ord');
    const order: OrderEntity = {
      id: orderId,
      userId: input.userId,
      restaurantId: input.restaurantId,
      restaurantName: input.restaurantName,
      status: 'PLACED',
      subtotal: input.subtotal,
      deliveryFee: input.deliveryFee,
      totalAmount: input.totalAmount,
      etaMinutes: input.etaMinutes,
      deliveryAddress: input.deliveryAddress,
      confirmationId: input.confirmationId,
      createdAt: now,
      updatedAt: now,
      items: input.items.map((item) => ({
        ...item,
        id: cuid('oi'),
        orderId,
      })),
      statusHistory: [
        {
          id: cuid('ev'),
          orderId,
          status: 'PLACED',
          note: 'Order placed and confirmed.',
          createdAt: now,
        },
      ],
    };
    this.orders.set(orderId, order);
    if (input.clearCart) {
      this.carts.set(input.userId, []);
    }
    return structuredClone(order);
  }

  async getOrderById(orderId: string): Promise<OrderEntity | null> {
    const order = this.orders.get(orderId);
    return order ? structuredClone(order) : null;
  }

  async listOrdersByUser(userId: string): Promise<OrderEntity[]> {
    return [...this.orders.values()]
      .filter((o) => o.userId === userId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((o) => structuredClone(o));
  }

  async transitionOrderStatus(
    orderId: string,
    status: OrderStatus,
    note: string
  ): Promise<OrderEntity> {
    const order = this.orders.get(orderId);
    if (!order) throw new Error('NOT_FOUND: Order not found.');
    const now = new Date();
    order.status = status;
    order.updatedAt = now;
    order.statusHistory.push({
      id: cuid('ev'),
      orderId,
      status,
      note,
      createdAt: now,
    });
    return structuredClone(order);
  }

  async createGroupOrder(data: {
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
  }) {
    const now = new Date();
    const group: GroupOrderEntity = {
      id: cuid('grp'),
      creatorId: data.creatorId,
      restaurantId: data.restaurantId,
      title: data.title,
      inviteToken: data.inviteToken,
      status: 'OPEN',
      groupBudget: data.groupBudget,
      deliveryAddress: data.deliveryAddress,
      confirmationId: null,
      orderId: null,
      expiresAt: data.expiresAt,
      createdAt: now,
      updatedAt: now,
    };
    const member: GroupMemberEntity = {
      id: cuid('gm'),
      groupOrderId: group.id,
      userId: data.creatorId,
      displayName: data.creatorName,
      role: 'creator',
      diet: data.creatorDiet,
      allergens: normalizeAllergenList(data.creatorAllergens),
      joinedAt: now,
    };
    this.groupOrders.set(group.id, group);
    this.groupByInvite.set(group.inviteToken, group.id);
    this.groupMembers.set(group.id, [member]);
    this.groupItems.set(group.id, []);
    return { group: { ...group }, member: { ...member } };
  }

  async getGroupOrderById(id: string): Promise<GroupOrderEntity | null> {
    const g = this.groupOrders.get(id);
    return g ? { ...g } : null;
  }

  async getGroupOrderByInvite(inviteToken: string): Promise<GroupOrderEntity | null> {
    const id = this.groupByInvite.get(inviteToken);
    return id ? this.getGroupOrderById(id) : null;
  }

  async getGroupMembers(groupOrderId: string): Promise<GroupMemberEntity[]> {
    return (this.groupMembers.get(groupOrderId) ?? []).map((m) => ({ ...m }));
  }

  async addGroupMember(data: {
    groupOrderId: string;
    userId: string;
    displayName: string;
    diet: DietType;
    allergens: string[];
  }): Promise<GroupMemberEntity> {
    const members = this.groupMembers.get(data.groupOrderId) ?? [];
    const existing = members.find((m) => m.userId === data.userId);
    if (existing) {
      existing.diet = data.diet;
      existing.allergens = normalizeAllergenList(data.allergens);
      existing.displayName = data.displayName;
      return { ...existing };
    }
    const member: GroupMemberEntity = {
      id: cuid('gm'),
      groupOrderId: data.groupOrderId,
      userId: data.userId,
      displayName: data.displayName,
      role: 'member',
      diet: data.diet,
      allergens: normalizeAllergenList(data.allergens),
      joinedAt: new Date(),
    };
    members.push(member);
    this.groupMembers.set(data.groupOrderId, members);
    return { ...member };
  }

  async getGroupItems(groupOrderId: string): Promise<GroupCartItemEntity[]> {
    return (this.groupItems.get(groupOrderId) ?? []).map((i) => ({ ...i }));
  }

  async addGroupItem(data: {
    groupOrderId: string;
    memberId: string;
    dishId: string;
    quantity: number;
    priceSnapshot: number;
  }): Promise<GroupCartItemEntity> {
    const items = this.groupItems.get(data.groupOrderId) ?? [];
    const item: GroupCartItemEntity = {
      id: cuid('gci'),
      groupOrderId: data.groupOrderId,
      memberId: data.memberId,
      dishId: data.dishId,
      quantity: data.quantity,
      priceSnapshot: data.priceSnapshot,
      addedAt: new Date(),
    };
    items.push(item);
    this.groupItems.set(data.groupOrderId, items);
    return { ...item };
  }

  async removeGroupItem(groupOrderId: string, itemId: string): Promise<boolean> {
    const items = this.groupItems.get(groupOrderId) ?? [];
    const next = items.filter((i) => i.id !== itemId);
    if (next.length === items.length) return false;
    this.groupItems.set(groupOrderId, next);
    return true;
  }

  async updateGroupOrder(
    groupOrderId: string,
    patch: Partial<
      Pick<GroupOrderEntity, 'status' | 'restaurantId' | 'confirmationId' | 'orderId' | 'groupBudget'>
    >
  ): Promise<GroupOrderEntity> {
    const group = this.groupOrders.get(groupOrderId);
    if (!group) throw new Error('NOT_FOUND: Group order not found.');
    const updated: GroupOrderEntity = { ...group, ...patch, updatedAt: new Date() };
    this.groupOrders.set(groupOrderId, updated);
    return { ...updated };
  }

  async listGroupsForUser(userId: string): Promise<GroupOrderEntity[]> {
    const result: GroupOrderEntity[] = [];
    for (const [groupId, members] of this.groupMembers.entries()) {
      if (members.some((m) => m.userId === userId)) {
        const g = this.groupOrders.get(groupId);
        if (g) result.push({ ...g });
      }
    }
    return result.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }
}
