import { config } from '../config.js';
import { getStore } from '../store/index.js';
import { estimateEtaMinutes } from '../utils/geo.js';
import { sha256 } from '../utils/auth.js';
import {
  SafetyError,
  validateBudget,
  validateDishAvailability,
  validateDishForProfile,
  validateRestaurant,
} from './food-safety.service.js';
import { getUserLocation } from './restaurant.service.js';
import type { CartView, CartViewItem } from '../types.js';

export function computeCartSnapshotHash(
  items: CartViewItem[],
  totalAmount: number,
  deliveryAddress = ''
): string {
  const canonical = items
    .map((i) => ({ dishId: i.dishId, quantity: i.quantity, unitPrice: i.unitPrice }))
    .sort((a, b) => a.dishId.localeCompare(b.dishId));
  return sha256(JSON.stringify({ items: canonical, totalAmount, deliveryAddress }));
}

/**
 * Revalidates every item in a user's cart after a diet or allergen profile change.
 * Removes dishes that now violate the user's restrictions and invalidates pending confirmations.
 */
export async function revalidateCartForProfile(userId: string): Promise<{
  removedItems: Array<{ dishId: string; dishName: string; reason: string }>;
  cart: CartView;
}> {
  const store = getStore();
  const profile = await store.getProfile(userId);
  if (!profile) {
    throw new SafetyError('PROFILE_NOT_FOUND', 'User profile not found.', 404);
  }
  const rawItems = await store.getCartItems(userId);
  const removedItems: Array<{ dishId: string; dishName: string; reason: string }> = [];

  for (const ci of rawItems) {
    const dish = await store.getDishById(ci.dishId);
    const restaurant = dish ? await store.getRestaurantById(dish.restaurantId) : null;
    if (!dish || !restaurant) {
      await store.removeCartItem(userId, ci.id);
      removedItems.push({ dishId: ci.dishId, dishName: ci.dishId, reason: 'No longer available' });
      continue;
    }
    try {
      validateDishForProfile(dish, restaurant, profile);
    } catch (err) {
      await store.removeCartItem(userId, ci.id);
      removedItems.push({
        dishId: dish.id,
        dishName: dish.name,
        reason: err instanceof Error ? err.message : 'Violates updated safety profile',
      });
    }
  }

  await store.invalidateConfirmationsForUser(userId);
  return { removedItems, cart: await viewCart(userId) };
}

export async function viewCart(userId: string): Promise<CartView> {
  const store = getStore();
  const profile = await store.getProfile(userId);
  if (!profile) {
    throw new SafetyError('PROFILE_NOT_FOUND', 'User profile not found.', 404);
  }
  const rawItems = await store.getCartItems(userId);
  const userLoc = await getUserLocation(userId, profile.city);

  const items: CartViewItem[] = [];
  let maxEta: number | null = null;
  const restaurantSet = new Set<string>();

  for (const ci of rawItems) {
    const dish = await store.getDishById(ci.dishId);
    if (!dish) continue;
    const restaurant = await store.getRestaurantById(dish.restaurantId);
    if (!restaurant) continue;

    restaurantSet.add(restaurant.id);
    const eta = estimateEtaMinutes(
      dish.prepMinutes,
      { lat: restaurant.lat, lng: restaurant.lng },
      userLoc
    );
    maxEta = maxEta === null ? eta.etaMinutes : Math.max(maxEta, eta.etaMinutes);

    items.push({
      id: ci.id,
      dishId: dish.id,
      dishName: dish.name,
      restaurantId: restaurant.id,
      restaurantName: restaurant.name,
      vegType: dish.vegType,
      jainFriendly: dish.jainFriendly,
      spiceLevel: dish.spiceLevel,
      allergens: dish.allergens,
      unitPrice: dish.price,
      quantity: ci.quantity,
      lineTotal: dish.price * ci.quantity,
      prepMinutes: dish.prepMinutes,
    });
  }

  const subtotal = items.reduce((sum, i) => sum + i.lineTotal, 0);
  const deliveryFee = items.length > 0 ? config.deliveryFeeInr : 0;
  const totalAmount = subtotal + deliveryFee;
  const budgetCheck = validateBudget(totalAmount, profile.defaultBudget);

  return {
    userId,
    items,
    itemCount: items.reduce((sum, i) => sum + i.quantity, 0),
    subtotal,
    deliveryFee,
    totalAmount,
    restaurantIds: [...restaurantSet],
    estimatedEtaMinutes: maxEta,
    requiresHighValueConfirmation: budgetCheck.requiresHighValueConfirmation,
    exceedsDefaultBudget: budgetCheck.exceedsDefaultBudget,
    defaultBudget: profile.defaultBudget,
  };
}

export async function addToCart(
  userId: string,
  dishId: string,
  quantity = 1,
  mode: 'add' | 'set' = 'add'
): Promise<CartView> {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 50) {
    throw new SafetyError('INVALID_QUANTITY', 'Quantity must be an integer between 1 and 50.', 400);
  }
  const store = getStore();
  const profile = await store.getProfile(userId);
  if (!profile) {
    throw new SafetyError('PROFILE_NOT_FOUND', 'User profile not found.', 404);
  }
  const dish = await store.getDishById(dishId);
  validateDishAvailability(dish);
  const restaurant = await store.getRestaurantById(dish.restaurantId);
  validateRestaurant(restaurant);

  // HARD GUARDRAIL: Enforce diet, allergens, availability, and open restaurant in code
  validateDishForProfile(dish, restaurant, profile);

  await store.upsertCartItem(userId, dish.id, quantity, mode);
  return viewCart(userId);
}

export async function removeCartItem(userId: string, itemIdOrDishId: string): Promise<CartView> {
  const store = getStore();
  const removed = await store.removeCartItem(userId, itemIdOrDishId);
  if (!removed) {
    throw new SafetyError('CART_ITEM_NOT_FOUND', 'Item not found in your cart.', 404);
  }
  return viewCart(userId);
}

export async function clearCart(userId: string): Promise<CartView> {
  await getStore().clearCart(userId);
  return viewCart(userId);
}
