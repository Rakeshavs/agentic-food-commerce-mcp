import { config } from '../config.js';
import { getStore } from '../store/index.js';
import { computeCartSnapshotHash, viewCart } from './cart.service.js';
import {
  SafetyError,
  validateBudget,
  validateDishForProfile,
  validateOrderConfirmation,
} from './food-safety.service.js';
import { eventBus } from './events.service.js';
import {
  assertLegalTransition,
  canCancelOrder,
  startOrderSimulation,
  stopOrderSimulation,
} from '../simulator/order-simulator.js';
import type { CartView, OrderEntity } from '../types.js';

export interface PreviewOrderResult {
  confirmation_id: string;
  expires_at: string;
  cart: CartView;
  delivery_address: string;
  requires_high_value_confirmation: boolean;
  exceeds_default_budget: boolean;
  warnings: string[];
  message: string;
}

export async function previewOrder(userId: string): Promise<PreviewOrderResult> {
  const store = getStore();
  const profile = await store.getProfile(userId);
  if (!profile) {
    throw new SafetyError('PROFILE_NOT_FOUND', 'User profile not found.', 404);
  }
  const cart = await viewCart(userId);
  if (cart.items.length === 0) {
    throw new SafetyError('CART_EMPTY', 'Your cart is empty. Add items before previewing.', 400);
  }

  // Re-validate every item in the cart against current restaurant state & profile rules
  for (const item of cart.items) {
    const dish = await store.getDishById(item.dishId);
    const restaurant = await store.getRestaurantById(item.restaurantId);
    if (!dish || !restaurant) {
      throw new SafetyError('ITEM_MISSING', `Item "${item.dishName}" is no longer available.`, 422);
    }
    validateDishForProfile(dish, restaurant, profile);
  }

  const addresses = await store.getAddresses(userId);
  const defaultAddr = addresses.find((a) => a.isDefault) ?? addresses[0];
  const deliveryAddress = defaultAddr
    ? `${defaultAddr.line1}, ${defaultAddr.city}`
    : `${profile.city} City Center`;

  const budgetCheck = validateBudget(cart.totalAmount, profile.defaultBudget);
  const snapshotHash = computeCartSnapshotHash(cart.items, cart.totalAmount, deliveryAddress);
  const expiresAt = new Date(Date.now() + config.confirmationTtlSeconds * 1000);

  const confirmation = await store.createConfirmation({
    userId,
    cartSnapshotHash: snapshotHash,
    cartSnapshotJson: cart.items,
    totalAmount: cart.totalAmount,
    requiresHighValueAck: budgetCheck.requiresHighValueConfirmation,
    expiresAt,
  });

  const warnings = [...budgetCheck.warnings];
  const message = budgetCheck.requiresHighValueConfirmation
    ? `Order total is ₹${cart.totalAmount} (above ₹${config.highValueThresholdInr}). Please explicitly confirm this high-value order before placing.`
    : `Your order total is ₹${cart.totalAmount} (ETA ~${cart.estimatedEtaMinutes ?? 25} min). Confirm to place using confirmation_id.`;

  return {
    confirmation_id: confirmation.id,
    expires_at: confirmation.expiresAt.toISOString(),
    cart,
    delivery_address: deliveryAddress,
    requires_high_value_confirmation: budgetCheck.requiresHighValueConfirmation,
    exceeds_default_budget: budgetCheck.exceedsDefaultBudget,
    warnings,
    message,
  };
}

export async function placeOrder(
  userId: string,
  confirmationId: string,
  options?: { highValueConfirmed?: boolean; startSimulator?: boolean }
): Promise<OrderEntity> {
  if (!confirmationId || !confirmationId.trim()) {
    throw new SafetyError(
      'CONFIRMATION_INVALID',
      'Missing confirmation_id. You must call preview_order and get explicit user approval first.',
      400
    );
  }

  const store = getStore();
  const profile = await store.getProfile(userId);
  if (!profile) {
    throw new SafetyError('PROFILE_NOT_FOUND', 'User profile not found.', 404);
  }

  const cart = await viewCart(userId);
  if (cart.items.length === 0) {
    // Still verify confirmation error accurately if someone tries reusing or invalid id
    const existing = await store.getConfirmationById(confirmationId.trim());
    if (!existing) {
      throw new SafetyError('CONFIRMATION_INVALID', 'Invalid confirmation_id.', 400);
    }
    if (existing.userId !== userId) {
      throw new SafetyError(
        'CONFIRMATION_FORBIDDEN',
        'This confirmation_id does not belong to you.',
        403
      );
    }
    if (existing.consumedAt) {
      throw new SafetyError('CONFIRMATION_USED', 'This confirmation_id has already been used.', 409);
    }
    throw new SafetyError('CART_EMPTY', 'Your cart is empty.', 400);
  }

  // Re-validate every dish & restaurant immediately before charging/placing
  for (const item of cart.items) {
    const dish = await store.getDishById(item.dishId);
    const restaurant = await store.getRestaurantById(item.restaurantId);
    if (!dish || !restaurant) {
      throw new SafetyError('ITEM_MISSING', `Item "${item.dishName}" is no longer available.`, 422);
    }
    validateDishForProfile(dish, restaurant, profile);
  }

  const addresses = await store.getAddresses(userId);
  const defaultAddr = addresses.find((a) => a.isDefault) ?? addresses[0];
  const deliveryAddress = defaultAddr
    ? `${defaultAddr.line1}, ${defaultAddr.city}`
    : `${profile.city} City Center`;

  const snapshotHash = computeCartSnapshotHash(cart.items, cart.totalAmount, deliveryAddress);
  const confirmation = await store.getConfirmationById(confirmationId.trim());

  validateOrderConfirmation({
    confirmation,
    userId,
    currentSnapshotHash: snapshotHash,
    highValueConfirmed: options?.highValueConfirmed,
  });

  const primary = cart.items[0];
  const order = await store.placeOrderAtomic({
    userId,
    confirmationId: confirmationId.trim(),
    cartSnapshotHash: snapshotHash,
    restaurantId: primary.restaurantId,
    restaurantName: primary.restaurantName,
    subtotal: cart.subtotal,
    deliveryFee: cart.deliveryFee,
    totalAmount: cart.totalAmount,
    etaMinutes: cart.estimatedEtaMinutes ?? 25,
    deliveryAddress,
    clearCart: true,
    items: cart.items.map((item) => ({
      dishId: item.dishId,
      dishName: item.dishName,
      restaurantId: item.restaurantId,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      lineTotal: item.lineTotal,
    })),
  });

  eventBus.emitOrderUpdate(order.id, order);
  if (options?.startSimulator !== false) {
    startOrderSimulation(order.id);
  }
  return order;
}

export async function trackOrder(userId: string, orderId: string): Promise<OrderEntity> {
  const order = await getStore().getOrderById(orderId);
  if (!order) {
    throw new SafetyError('ORDER_NOT_FOUND', `Order ${orderId} not found.`, 404);
  }
  if (order.userId !== userId) {
    throw new SafetyError('ORDER_FORBIDDEN', 'You do not have access to this order.', 403);
  }
  return order;
}

export async function cancelOrder(
  userId: string,
  orderId: string,
  reason = 'Cancelled by customer.'
): Promise<OrderEntity> {
  const store = getStore();
  const order = await store.getOrderById(orderId);
  if (!order) {
    throw new SafetyError('ORDER_NOT_FOUND', `Order ${orderId} not found.`, 404);
  }
  if (order.userId !== userId) {
    throw new SafetyError('ORDER_FORBIDDEN', 'You do not have permission to cancel this order.', 403);
  }
  if (!canCancelOrder(order.status)) {
    throw new SafetyError(
      'ORDER_NOT_CANCELLABLE',
      `Order cannot be cancelled once it is ${order.status}.`,
      409
    );
  }
  assertLegalTransition(order.status, 'CANCELLED');
  stopOrderSimulation(orderId);
  const updated = await store.transitionOrderStatus(orderId, 'CANCELLED', reason);
  eventBus.emitOrderUpdate(orderId, updated);
  return updated;
}

export async function listOrders(userId: string): Promise<OrderEntity[]> {
  return getStore().listOrdersByUser(userId);
}
