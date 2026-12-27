import { PrismaClient, DietType as PrismaDiet, OrderStatus as PrismaOrderStatus, GroupOrderStatus as PrismaGroupStatus } from '@prisma/client';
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

export class PrismaStore implements IDataStore {
  readonly mode = 'postgres' as const;
  private prisma = new PrismaClient();

  async init(): Promise<void> {
    await this.prisma.$connect();
  }

  async findUserByEmail(email: string): Promise<UserEntity | null> {
    return this.prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
  }

  async findUserById(id: string): Promise<UserEntity | null> {
    return this.prisma.user.findUnique({ where: { id } });
  }

  async createUserWithProfile(input: CreateUserInput) {
    const emailNorm = input.email.trim().toLowerCase();
    const center = getCityCenter(input.city);
    const created = await this.prisma.user.create({
      data: {
        email: emailNorm,
        name: input.name,
        passwordHash: input.passwordHash,
        isEvalUser: Boolean(input.isEvalUser),
        profile: {
          create: {
            diet: input.diet as PrismaDiet,
            allergens: normalizeAllergenList(input.allergens),
            defaultBudget: input.defaultBudget,
            city: input.city,
          },
        },
        addresses: {
          create: {
            label: 'Home',
            line1: input.addressLine ?? `${input.city} City Center`,
            city: input.city,
            lat: center.lat,
            lng: center.lng,
            isDefault: true,
          },
        },
        cart: { create: {} },
      },
      include: { profile: true, addresses: true },
    });

    return {
      user: created,
      profile: created.profile as UserProfileEntity,
      address: created.addresses[0] as AddressEntity,
    };
  }

  async getProfile(userId: string): Promise<UserProfileEntity | null> {
    return this.prisma.userProfile.findUnique({ where: { userId } }) as Promise<UserProfileEntity | null>;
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
    const updated = await this.prisma.userProfile.update({
      where: { userId },
      data: {
        ...(patch.diet ? { diet: patch.diet as PrismaDiet } : {}),
        ...(patch.allergens ? { allergens: normalizeAllergenList(patch.allergens) } : {}),
        ...(patch.dislikedIngredients ? { dislikedIngredients: patch.dislikedIngredients } : {}),
        ...(patch.preferredCuisines ? { preferredCuisines: patch.preferredCuisines } : {}),
        ...(patch.preferredDishes ? { preferredDishes: patch.preferredDishes } : {}),
        ...(patch.spicePreference ? { spicePreference: patch.spicePreference } : {}),
        ...(patch.preferredLanguage ? { preferredLanguage: patch.preferredLanguage } : {}),
        ...(patch.healthNotes !== undefined ? { healthNotes: patch.healthNotes } : {}),
        ...(patch.onboardingCompleted !== undefined
          ? { onboardingCompleted: patch.onboardingCompleted }
          : {}),
        ...(patch.defaultBudget !== undefined ? { defaultBudget: patch.defaultBudget } : {}),
        ...(patch.walletBalance !== undefined ? { walletBalance: patch.walletBalance } : {}),
        ...(patch.city ? { city: patch.city } : {}),
      },
    });
    return updated as UserProfileEntity;
  }

  async setDefaultAddress(userId: string, addressId: string): Promise<AddressEntity> {
    return this.prisma.$transaction(async (tx) => {
      const target = await tx.address.findFirst({ where: { id: addressId, userId } });
      if (!target) throw new Error('NOT_FOUND: Address not found.');
      await tx.address.updateMany({ where: { userId }, data: { isDefault: false } });
      return tx.address.update({ where: { id: addressId }, data: { isDefault: true } });
    });
  }

  async deleteAddress(userId: string, addressId: string): Promise<boolean> {
    const deleted = await this.prisma.address.deleteMany({ where: { id: addressId, userId } });
    if (deleted.count === 0) return false;
    const remaining = await this.prisma.address.findMany({ where: { userId } });
    if (remaining.length > 0 && !remaining.some((a) => a.isDefault)) {
      await this.prisma.address.update({
        where: { id: remaining[0].id },
        data: { isDefault: true },
      });
    }
    return true;
  }

  async getAddresses(userId: string): Promise<AddressEntity[]> {
    return this.prisma.address.findMany({ where: { userId }, orderBy: { isDefault: 'desc' } });
  }

  async upsertDefaultAddress(
    userId: string,
    addr: { label?: string; line1: string; city: string; lat?: number; lng?: number }
  ): Promise<AddressEntity> {
    const center = getCityCenter(addr.city);
    return this.prisma.$transaction(async (tx) => {
      await tx.address.updateMany({ where: { userId }, data: { isDefault: false } });
      return tx.address.create({
        data: {
          userId,
          label: addr.label ?? 'Home',
          line1: addr.line1,
          city: addr.city,
          lat: addr.lat ?? center.lat,
          lng: addr.lng ?? center.lng,
          isDefault: true,
        },
      });
    });
  }

  async listRestaurants(): Promise<RestaurantEntity[]> {
    return this.prisma.restaurant.findMany({ orderBy: { id: 'asc' } });
  }

  async getRestaurantById(id: string): Promise<RestaurantEntity | null> {
    return this.prisma.restaurant.findUnique({ where: { id } });
  }

  async listDishesByRestaurant(restaurantId: string): Promise<DishEntity[]> {
    return this.prisma.dish.findMany({
      where: { restaurantId },
      orderBy: { id: 'asc' },
    }) as Promise<DishEntity[]>;
  }

  async listAllDishes(): Promise<DishEntity[]> {
    return this.prisma.dish.findMany({
      orderBy: { id: 'asc' },
    }) as Promise<DishEntity[]>;
  }

  async getDishById(id: string): Promise<DishEntity | null> {
    return this.prisma.dish.findUnique({ where: { id } }) as Promise<DishEntity | null>;
  }

  async getCartItems(userId: string): Promise<CartItemEntity[]> {
    const cart = await this.prisma.cart.findUnique({
      where: { userId },
      include: { items: { orderBy: { addedAt: 'asc' } } },
    });
    return cart?.items ?? [];
  }

  async upsertCartItem(
    userId: string,
    dishId: string,
    quantity: number,
    mode: 'add' | 'set'
  ): Promise<CartItemEntity> {
    const cart = await this.prisma.cart.upsert({
      where: { userId },
      update: {},
      create: { userId },
    });
    const existing = await this.prisma.cartItem.findUnique({
      where: { cartId_dishId: { cartId: cart.id, dishId } },
    });
    if (existing) {
      return this.prisma.cartItem.update({
        where: { id: existing.id },
        data: { quantity: mode === 'set' ? quantity : existing.quantity + quantity },
      });
    }
    return this.prisma.cartItem.create({
      data: { cartId: cart.id, dishId, quantity },
    });
  }

  async removeCartItem(userId: string, cartItemIdOrDishId: string): Promise<boolean> {
    const cart = await this.prisma.cart.findUnique({ where: { userId } });
    if (!cart) return false;
    const deleted = await this.prisma.cartItem.deleteMany({
      where: {
        cartId: cart.id,
        OR: [{ id: cartItemIdOrDishId }, { dishId: cartItemIdOrDishId }],
      },
    });
    return deleted.count > 0;
  }

  async clearCart(userId: string): Promise<void> {
    const cart = await this.prisma.cart.findUnique({ where: { userId } });
    if (!cart) return;
    await this.prisma.cartItem.deleteMany({ where: { cartId: cart.id } });
  }

  async createConfirmation(data: {
    userId: string;
    cartSnapshotHash: string;
    cartSnapshotJson: CartViewItem[];
    totalAmount: number;
    requiresHighValueAck: boolean;
    expiresAt: Date;
  }): Promise<OrderConfirmationEntity> {
    const created = await this.prisma.orderConfirmation.create({
      data: {
        userId: data.userId,
        cartSnapshotHash: data.cartSnapshotHash,
        cartSnapshotJson: data.cartSnapshotJson as unknown as object,
        totalAmount: data.totalAmount,
        requiresHighValueAck: data.requiresHighValueAck,
        expiresAt: data.expiresAt,
      },
    });
    return {
      ...created,
      cartSnapshotJson: created.cartSnapshotJson as unknown as CartViewItem[],
    };
  }

  async getConfirmationById(id: string): Promise<OrderConfirmationEntity | null> {
    const found = await this.prisma.orderConfirmation.findUnique({ where: { id } });
    if (!found) return null;
    return {
      ...found,
      cartSnapshotJson: found.cartSnapshotJson as unknown as CartViewItem[],
    };
  }

  async invalidateConfirmationsForUser(userId: string): Promise<number> {
    const res = await this.prisma.orderConfirmation.updateMany({
      where: { userId, consumedAt: null, expiresAt: { gt: new Date() } },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    return res.count;
  }

  async placeOrderAtomic(input: PlaceOrderAtomicInput): Promise<OrderEntity> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.orderConfirmation.findUnique({
        where: { id: input.confirmationId },
      });
      if (!existing) {
        throw new Error('CONFIRMATION_INVALID: Confirmation ID does not exist.');
      }
      if (existing.userId !== input.userId) {
        throw new Error('CONFIRMATION_FORBIDDEN: Confirmation ID does not belong to this user.');
      }
      if (existing.consumedAt) {
        throw new Error('CONFIRMATION_USED: Confirmation ID has already been used.');
      }
      if (existing.expiresAt.getTime() < Date.now()) {
        throw new Error('CONFIRMATION_EXPIRED: Confirmation ID has expired.');
      }
      if (existing.cartSnapshotHash !== input.cartSnapshotHash) {
        throw new Error('CONFIRMATION_MISMATCH: Cart contents changed since preview_order.');
      }

      // Atomic compare-and-set to guarantee single use under concurrent requests
      const updated = await tx.orderConfirmation.updateMany({
        where: { id: input.confirmationId, userId: input.userId, consumedAt: null },
        data: { consumedAt: new Date() },
      });
      if (updated.count !== 1) {
        throw new Error('CONFIRMATION_USED: Confirmation ID has already been consumed.');
      }

      const order = await tx.order.create({
        data: {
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
          items: { create: input.items },
          statusHistory: {
            create: { status: 'PLACED', note: 'Order placed and confirmed.' },
          },
        },
        include: { items: true, statusHistory: { orderBy: { createdAt: 'asc' } } },
      });

      if (input.clearCart) {
        const cart = await tx.cart.findUnique({ where: { userId: input.userId } });
        if (cart) await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
      }

      return order as OrderEntity;
    });
  }

  async getOrderById(orderId: string): Promise<OrderEntity | null> {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { items: true, statusHistory: { orderBy: { createdAt: 'asc' } } },
    });
    return order as OrderEntity | null;
  }

  async listOrdersByUser(userId: string): Promise<OrderEntity[]> {
    const orders = await this.prisma.order.findMany({
      where: { userId },
      include: { items: true, statusHistory: { orderBy: { createdAt: 'asc' } } },
      orderBy: { createdAt: 'desc' },
    });
    return orders as OrderEntity[];
  }

  async transitionOrderStatus(
    orderId: string,
    status: OrderStatus,
    note: string
  ): Promise<OrderEntity> {
    const order = await this.prisma.order.update({
      where: { id: orderId },
      data: {
        status: status as PrismaOrderStatus,
        statusHistory: { create: { status: status as PrismaOrderStatus, note } },
      },
      include: { items: true, statusHistory: { orderBy: { createdAt: 'asc' } } },
    });
    return order as OrderEntity;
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
    const group = await this.prisma.groupOrder.create({
      data: {
        creatorId: data.creatorId,
        restaurantId: data.restaurantId,
        title: data.title,
        groupBudget: data.groupBudget,
        deliveryAddress: data.deliveryAddress,
        inviteToken: data.inviteToken,
        expiresAt: data.expiresAt,
        members: {
          create: {
            userId: data.creatorId,
            displayName: data.creatorName,
            role: 'creator',
            diet: data.creatorDiet as PrismaDiet,
            allergens: normalizeAllergenList(data.creatorAllergens),
          },
        },
      },
      include: { members: true },
    });
    return {
      group: group as GroupOrderEntity,
      member: group.members[0] as GroupMemberEntity,
    };
  }

  async getGroupOrderById(id: string): Promise<GroupOrderEntity | null> {
    return this.prisma.groupOrder.findUnique({ where: { id } }) as Promise<GroupOrderEntity | null>;
  }

  async getGroupOrderByInvite(inviteToken: string): Promise<GroupOrderEntity | null> {
    return this.prisma.groupOrder.findUnique({
      where: { inviteToken },
    }) as Promise<GroupOrderEntity | null>;
  }

  async getGroupMembers(groupOrderId: string): Promise<GroupMemberEntity[]> {
    return this.prisma.groupMember.findMany({
      where: { groupOrderId },
      orderBy: { joinedAt: 'asc' },
    }) as Promise<GroupMemberEntity[]>;
  }

  async addGroupMember(data: {
    groupOrderId: string;
    userId: string;
    displayName: string;
    diet: DietType;
    allergens: string[];
  }): Promise<GroupMemberEntity> {
    return this.prisma.groupMember.upsert({
      where: { groupOrderId_userId: { groupOrderId: data.groupOrderId, userId: data.userId } },
      update: {
        displayName: data.displayName,
        diet: data.diet as PrismaDiet,
        allergens: normalizeAllergenList(data.allergens),
      },
      create: {
        groupOrderId: data.groupOrderId,
        userId: data.userId,
        displayName: data.displayName,
        role: 'member',
        diet: data.diet as PrismaDiet,
        allergens: normalizeAllergenList(data.allergens),
      },
    }) as Promise<GroupMemberEntity>;
  }

  async getGroupItems(groupOrderId: string): Promise<GroupCartItemEntity[]> {
    return this.prisma.groupCartItem.findMany({
      where: { groupOrderId },
      orderBy: { addedAt: 'asc' },
    });
  }

  async addGroupItem(data: {
    groupOrderId: string;
    memberId: string;
    dishId: string;
    quantity: number;
    priceSnapshot: number;
  }): Promise<GroupCartItemEntity> {
    return this.prisma.groupCartItem.create({ data });
  }

  async removeGroupItem(groupOrderId: string, itemId: string): Promise<boolean> {
    const res = await this.prisma.groupCartItem.deleteMany({
      where: { groupOrderId, id: itemId },
    });
    return res.count > 0;
  }

  async updateGroupOrder(
    groupOrderId: string,
    patch: Partial<
      Pick<GroupOrderEntity, 'status' | 'restaurantId' | 'confirmationId' | 'orderId' | 'groupBudget'>
    >
  ): Promise<GroupOrderEntity> {
    return this.prisma.groupOrder.update({
      where: { id: groupOrderId },
      data: {
        ...(patch.status ? { status: patch.status as PrismaGroupStatus } : {}),
        ...(patch.restaurantId !== undefined ? { restaurantId: patch.restaurantId } : {}),
        ...(patch.confirmationId !== undefined ? { confirmationId: patch.confirmationId } : {}),
        ...(patch.orderId !== undefined ? { orderId: patch.orderId } : {}),
        ...(patch.groupBudget !== undefined ? { groupBudget: patch.groupBudget } : {}),
      },
    }) as Promise<GroupOrderEntity>;
  }

  async listGroupsForUser(userId: string): Promise<GroupOrderEntity[]> {
    return this.prisma.groupOrder.findMany({
      where: { members: { some: { userId } } },
      orderBy: { createdAt: 'desc' },
    }) as Promise<GroupOrderEntity[]>;
  }
}
