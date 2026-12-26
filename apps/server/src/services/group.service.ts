import { config } from '../config.js';
import { getStore } from '../store/index.js';
import { generateInviteToken, sha256 } from '../utils/auth.js';
import { normalizeAllergenList } from '../utils/allergens.js';
import {
  SafetyError,
  validateAllergens,
  validateDiet,
  validateDishAvailability,
  validateRestaurant,
} from './food-safety.service.js';
import { eventBus } from './events.service.js';
import { startOrderSimulation } from '../simulator/order-simulator.js';
import type { DietType, GroupOrderEntity } from '../types.js';

export interface GroupView {
  group: GroupOrderEntity;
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

export async function createGroupOrder(
  userId: string,
  input: {
    title: string;
    restaurantId?: string | null;
    groupBudget?: number;
    deliveryAddress?: string;
    ttlMinutes?: number;
  }
): Promise<GroupView> {
  const store = getStore();
  const user = await store.findUserById(userId);
  const profile = await store.getProfile(userId);
  if (!user || !profile) {
    throw new SafetyError('USER_NOT_FOUND', 'User not found.', 404);
  }
  if (input.restaurantId) {
    const rest = await store.getRestaurantById(input.restaurantId);
    validateRestaurant(rest);
  }
  const addresses = await store.getAddresses(userId);
  const defaultAddr = addresses.find((a) => a.isDefault) ?? addresses[0];
  const deliveryAddress =
    input.deliveryAddress ??
    (defaultAddr ? `${defaultAddr.line1}, ${defaultAddr.city}` : `${profile.city} City Center`);

  const expiresAt = new Date(Date.now() + (input.ttlMinutes ?? 60) * 60 * 1000);
  const { group } = await store.createGroupOrder({
    creatorId: userId,
    creatorName: user.name,
    creatorDiet: profile.diet,
    creatorAllergens: profile.allergens,
    title: input.title.trim() || `${user.name}'s Group Order`,
    restaurantId: input.restaurantId ?? null,
    groupBudget: input.groupBudget ?? 2000,
    deliveryAddress,
    inviteToken: generateInviteToken(),
    expiresAt,
  });

  return getGroupView(group.id);
}

export async function getGroupView(groupId: string): Promise<GroupView> {
  const store = getStore();
  const group = await store.getGroupOrderById(groupId);
  if (!group) {
    throw new SafetyError('GROUP_NOT_FOUND', 'Group order not found.', 404);
  }
  const membersRaw = await store.getGroupMembers(groupId);
  const itemsRaw = await store.getGroupItems(groupId);
  const restaurant = group.restaurantId
    ? await store.getRestaurantById(group.restaurantId)
    : null;

  const memberMap = new Map(membersRaw.map((m) => [m.id, m]));
  const memberSubtotals = new Map<string, number>();

  const items = [];
  for (const raw of itemsRaw) {
    const dish = await store.getDishById(raw.dishId);
    const member = memberMap.get(raw.memberId);
    if (!dish || !member) continue;
    const lineTotal = raw.priceSnapshot * raw.quantity;
    memberSubtotals.set(member.id, (memberSubtotals.get(member.id) ?? 0) + lineTotal);
    items.push({
      id: raw.id,
      memberId: raw.memberId,
      memberName: member.displayName,
      memberUserId: member.userId,
      dishId: dish.id,
      dishName: dish.name,
      vegType: dish.vegType,
      allergens: dish.allergens,
      quantity: raw.quantity,
      priceSnapshot: raw.priceSnapshot,
      lineTotal,
    });
  }

  const subtotal = items.reduce((s, i) => s + i.lineTotal, 0);
  const deliveryFee = items.length > 0 ? config.deliveryFeeInr : 0;
  const totalAmount = subtotal + deliveryFee;

  return {
    group,
    inviteUrl: `${config.corsOrigin}?group=${group.inviteToken}`,
    restaurantName: restaurant?.name ?? null,
    // Privacy: never expose other participants' private diet or allergen profiles
    members: membersRaw.map((m) => ({
      id: m.id,
      userId: m.userId,
      displayName: m.displayName,
      role: m.role,
      subtotal: memberSubtotals.get(m.id) ?? 0,
    })),
    items,
    subtotal,
    deliveryFee,
    totalAmount,
    exceedsGroupBudget: totalAmount > group.groupBudget,
    requiresHighValueConfirmation: totalAmount > config.highValueThresholdInr,
  };
}

export async function joinGroupOrder(
  userId: string,
  groupIdOrInvite: string,
  overrideProfile?: { displayName?: string; diet?: DietType; allergens?: string[] }
): Promise<GroupView> {
  const store = getStore();
  const group =
    (await store.getGroupOrderById(groupIdOrInvite)) ??
    (await store.getGroupOrderByInvite(groupIdOrInvite));
  if (!group) {
    throw new SafetyError('GROUP_NOT_FOUND', 'Group order or invite token not found.', 404);
  }
  if (group.status !== 'OPEN') {
    throw new SafetyError('GROUP_NOT_OPEN', `This group order is already ${group.status}.`, 409);
  }
  if (group.expiresAt.getTime() < Date.now()) {
    throw new SafetyError('GROUP_EXPIRED', 'This group invite has expired.', 410);
  }

  const user = await store.findUserById(userId);
  const profile = await store.getProfile(userId);
  if (!user || !profile) {
    throw new SafetyError('USER_NOT_FOUND', 'User not found.', 404);
  }

  await store.addGroupMember({
    groupOrderId: group.id,
    userId,
    displayName: overrideProfile?.displayName?.trim() || user.name,
    diet: overrideProfile?.diet ?? profile.diet,
    allergens: normalizeAllergenList(overrideProfile?.allergens ?? profile.allergens),
  });

  const view = await getGroupView(group.id);
  eventBus.emitGroupUpdate(group.id, view);
  return view;
}

export async function addGroupItem(
  userId: string,
  groupId: string,
  dishId: string,
  quantity = 1
): Promise<GroupView> {
  const store = getStore();
  const group = await store.getGroupOrderById(groupId);
  if (!group) throw new SafetyError('GROUP_NOT_FOUND', 'Group order not found.', 404);
  if (group.status !== 'OPEN') {
    throw new SafetyError('GROUP_LOCKED', `Cannot add items while group is ${group.status}.`, 409);
  }

  const members = await store.getGroupMembers(groupId);
  const member = members.find((m) => m.userId === userId);
  if (!member) {
    throw new SafetyError('NOT_GROUP_MEMBER', 'Join the group order before adding items.', 403);
  }

  const dish = await store.getDishById(dishId);
  validateDishAvailability(dish);
  const restaurant = await store.getRestaurantById(dish.restaurantId);
  validateRestaurant(restaurant);

  // Enforce single-restaurant constraint per group order v1
  if (group.restaurantId && group.restaurantId !== restaurant.id) {
    throw new SafetyError(
      'GROUP_RESTAURANT_MISMATCH',
      `This group order is locked to restaurant ${group.restaurantId}.`,
      422
    );
  }

  // CRITICAL: validate against THIS participant's own diet & allergens (not creator's!)
  validateDiet(dish, member.diet);
  validateAllergens(dish, member.allergens);

  if (!group.restaurantId) {
    await store.updateGroupOrder(groupId, { restaurantId: restaurant.id });
  }

  await store.addGroupItem({
    groupOrderId: groupId,
    memberId: member.id,
    dishId: dish.id,
    quantity,
    priceSnapshot: dish.price,
  });

  const view = await getGroupView(groupId);
  eventBus.emitGroupUpdate(groupId, view);
  return view;
}

export async function removeGroupItem(
  userId: string,
  groupId: string,
  itemId: string
): Promise<GroupView> {
  const store = getStore();
  const group = await store.getGroupOrderById(groupId);
  if (!group) throw new SafetyError('GROUP_NOT_FOUND', 'Group order not found.', 404);
  if (group.status !== 'OPEN') {
    throw new SafetyError('GROUP_LOCKED', `Cannot modify items while group is ${group.status}.`, 409);
  }

  const members = await store.getGroupMembers(groupId);
  const member = members.find((m) => m.userId === userId);
  const items = await store.getGroupItems(groupId);
  const item = items.find((i) => i.id === itemId);
  if (!item) throw new SafetyError('GROUP_ITEM_NOT_FOUND', 'Group item not found.', 404);

  // Only the item owner or group creator can remove an item
  if (!member || (item.memberId !== member.id && group.creatorId !== userId)) {
    throw new SafetyError(
      'GROUP_ITEM_FORBIDDEN',
      'You can only remove your own items from the group order.',
      403
    );
  }

  await store.removeGroupItem(groupId, itemId);
  const view = await getGroupView(groupId);
  eventBus.emitGroupUpdate(groupId, view);
  return view;
}

export async function lockGroupOrder(userId: string, groupId: string): Promise<GroupView> {
  const store = getStore();
  const group = await store.getGroupOrderById(groupId);
  if (!group) throw new SafetyError('GROUP_NOT_FOUND', 'Group order not found.', 404);
  if (group.creatorId !== userId) {
    throw new SafetyError('GROUP_CREATOR_ONLY', 'Only the group creator can lock the cart.', 403);
  }
  await store.updateGroupOrder(groupId, { status: 'LOCKED' });
  const view = await getGroupView(groupId);
  eventBus.emitGroupUpdate(groupId, view);
  return view;
}

export async function previewGroupOrder(userId: string, groupId: string) {
  const store = getStore();
  const view = await getGroupView(groupId);
  if (view.group.creatorId !== userId) {
    throw new SafetyError('GROUP_CREATOR_ONLY', 'Only the group creator can preview checkout.', 403);
  }
  if (view.items.length === 0) {
    throw new SafetyError('GROUP_EMPTY', 'Add at least one item before previewing.', 400);
  }
  if (view.group.status === 'OPEN') {
    await store.updateGroupOrder(groupId, { status: 'LOCKED' });
  }

  const hash = sha256(
    JSON.stringify({
      groupId,
      total: view.totalAmount,
      items: view.items.map((i) => ({ id: i.id, dishId: i.dishId, qty: i.quantity, p: i.priceSnapshot })),
    })
  );
  const confirmation = await store.createConfirmation({
    userId,
    cartSnapshotHash: hash,
    cartSnapshotJson: [],
    totalAmount: view.totalAmount,
    requiresHighValueAck: view.requiresHighValueConfirmation,
    expiresAt: new Date(Date.now() + config.confirmationTtlSeconds * 1000),
  });
  await store.updateGroupOrder(groupId, { confirmationId: confirmation.id });

  return {
    confirmation_id: confirmation.id,
    expires_at: confirmation.expiresAt.toISOString(),
    requires_high_value_confirmation: view.requiresHighValueConfirmation,
    group: await getGroupView(groupId),
  };
}

export async function checkoutGroupOrder(
  userId: string,
  groupId: string,
  confirmationId: string,
  highValueConfirmed = false
) {
  const store = getStore();
  const view = await getGroupView(groupId);
  if (view.group.creatorId !== userId) {
    throw new SafetyError('GROUP_CREATOR_ONLY', 'Only the group creator can place the group order.', 403);
  }
  if (view.group.status === 'ORDERED') {
    throw new SafetyError('GROUP_ALREADY_ORDERED', 'This group order has already been placed.', 409);
  }
  if (view.requiresHighValueConfirmation && !highValueConfirmed) {
    throw new SafetyError(
      'HIGH_VALUE_CONFIRMATION_REQUIRED',
      `Group total ₹${view.totalAmount} exceeds ₹${config.highValueThresholdInr}. Explicit high-value confirmation required.`,
      422
    );
  }

  const hash = sha256(
    JSON.stringify({
      groupId,
      total: view.totalAmount,
      items: view.items.map((i) => ({ id: i.id, dishId: i.dishId, qty: i.quantity, p: i.priceSnapshot })),
    })
  );
  const restId = view.group.restaurantId ?? '';
  const order = await store.placeOrderAtomic({
    userId,
    confirmationId,
    cartSnapshotHash: hash,
    restaurantId: restId,
    restaurantName: view.restaurantName ?? 'Twiggy Partner',
    subtotal: view.subtotal,
    deliveryFee: view.deliveryFee,
    totalAmount: view.totalAmount,
    etaMinutes: 32,
    deliveryAddress: view.group.deliveryAddress,
    clearCart: false,
    items: view.items.map((i) => ({
      dishId: i.dishId,
      dishName: `${i.dishName} (${i.memberName})`,
      restaurantId: restId,
      quantity: i.quantity,
      unitPrice: i.priceSnapshot,
      lineTotal: i.lineTotal,
    })),
  });

  await store.updateGroupOrder(groupId, { status: 'ORDERED', orderId: order.id });
  startOrderSimulation(order.id);
  const updatedView = await getGroupView(groupId);
  eventBus.emitGroupUpdate(groupId, updatedView);
  return { order, group: updatedView };
}

export async function listGroupsForUser(userId: string) {
  return getStore().listGroupsForUser(userId);
}
