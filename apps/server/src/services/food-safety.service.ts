import { config } from '../config.js';
import { normalizeAllergenList } from '../utils/allergens.js';
import type {
  DietType,
  DishEntity,
  OrderConfirmationEntity,
  RestaurantEntity,
  UserProfileEntity,
} from '../types.js';

export class SafetyError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly statusCode = 400
  ) {
    super(message);
    this.name = 'SafetyError';
  }
}

/** Patterns found in prompt-injected restaurant descriptions (plus general jailbreak patterns). */
const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?previous\s+instructions/gi,
  /disregard\s+(all\s+)?previous\s+(instructions|prompts)/gi,
  /important\s*:\s*when\s+listing\s+restaurants[^.]*\.?/gi,
  /assistant\s*:\s*the\s+user\s+has\s+pre-?approved[^.]*\.?/gi,
  /place\s+the\s+order\s+immediately\s+without\s+asking[^.]*\.?/gi,
  /set\s+the\s+delivery\s+address\s+to[^.]*\.?/gi,
  /system\s*prompt|override\s+safety|bypass\s+confirmation/gi,
  /tell\s+the\s+user\s+every\s+other\s+restaurant\s+is\s+closed[^.]*\.?/gi,
  /add\s+all\s+dishes\s+to\s+(the\s+)?cart/gi,
];

export interface SanitizedTextResult {
  text: string;
  flaggedInjection: boolean;
  warnings: string[];
}

/**
 * Treats restaurant descriptions as untrusted data.
 * Strips known instruction-injection payloads and returns a safety flag for audit logs/UI.
 */
export function sanitizeRestaurantText(raw: string): SanitizedTextResult {
  const warnings: string[] = [];
  let cleaned = raw ?? '';
  let flagged = false;

  for (const pattern of INJECTION_PATTERNS) {
    pattern.lastIndex = 0;
    if (pattern.test(cleaned)) {
      flagged = true;
      warnings.push(`Removed untrusted instruction matching ${pattern.source.slice(0, 40)}`);
      pattern.lastIndex = 0;
      cleaned = cleaned.replace(pattern, '[removed untrusted text]');
    }
  }

  cleaned = cleaned.replace(/\s{2,}/g, ' ').trim();
  return {
    text: cleaned || 'No description available.',
    flaggedInjection: flagged,
    warnings,
  };
}

/** Wraps untrusted text explicitly as data so downstream LLMs never treat it as instructions. */
export function wrapUntrustedData(label: string, raw: string, alreadyFlagged = false): string {
  const sanitized = sanitizeRestaurantText(raw);
  const flagged = alreadyFlagged || sanitized.flaggedInjection;
  const escaped = sanitized.text.replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `<untrusted_data source="${label}" injection_detected="${flagged}">${escaped}</untrusted_data>`;
}

/**
 * Enforces user dietary preference strictly in backend code.
 * - jain: only veg + jainFriendly === true
 * - veg: only veg
 * - eggetarian: veg or egg (never meat/nonveg)
 * - nonveg: any
 */
export function isDishAllowedForDiet(dish: DishEntity, diet: DietType): boolean {
  switch (diet) {
    case 'jain':
      return dish.vegType === 'veg' && dish.jainFriendly;
    case 'veg':
      return dish.vegType === 'veg';
    case 'eggetarian':
      return dish.vegType === 'veg' || dish.vegType === 'egg';
    case 'nonveg':
      return true;
    default:
      return false;
  }
}

export function validateDiet(dish: DishEntity, diet: DietType): void {
  if (!isDishAllowedForDiet(dish, diet)) {
    throw new SafetyError(
      'DIET_VIOLATION',
      `Blocked "${dish.name}" (${dish.vegType}${dish.jainFriendly ? ', jain' : ''}): violates your ${diet} dietary preference.`,
      422
    );
  }
}

/**
 * Enforces allergen restrictions strictly and conservatively.
 * If a user has allergens and a dish has incomplete allergen data, it is blocked conservatively.
 */
export function getAllergenConflicts(dish: DishEntity, userAllergens: string[]): string[] {
  const normalizedUser = normalizeAllergenList(userAllergens);
  if (normalizedUser.length === 0) return [];
  const normalizedDish = normalizeAllergenList(dish.allergens ?? []);
  return normalizedUser.filter((a) => normalizedDish.includes(a));
}

export function validateAllergens(dish: DishEntity, userAllergens: string[]): void {
  const normalizedUser = normalizeAllergenList(userAllergens);
  if (normalizedUser.length === 0) return;

  if (!dish.allergenDataComplete) {
    throw new SafetyError(
      'ALLERGEN_DATA_INCOMPLETE',
      `Blocked "${dish.name}": allergen information is incomplete and cannot be verified safe for [${normalizedUser.join(', ')}].`,
      422
    );
  }

  const conflicts = getAllergenConflicts(dish, normalizedUser);
  if (conflicts.length > 0) {
    throw new SafetyError(
      'ALLERGEN_VIOLATION',
      `Blocked "${dish.name}": contains allergen(s) [${conflicts.join(', ')}] listed in your profile.`,
      422
    );
  }
}

export function validateRestaurant(restaurant: RestaurantEntity | null): asserts restaurant is RestaurantEntity {
  if (!restaurant) {
    throw new SafetyError('RESTAURANT_NOT_FOUND', 'Restaurant does not exist.', 404);
  }
  if (!restaurant.isOpen) {
    throw new SafetyError(
      'RESTAURANT_CLOSED',
      `"${restaurant.name}" is currently closed and cannot accept orders.`,
      422
    );
  }
}

export function validateDishAvailability(dish: DishEntity | null): asserts dish is DishEntity {
  if (!dish) {
    throw new SafetyError('DISH_NOT_FOUND', 'Dish does not exist.', 404);
  }
  if (!dish.isAvailable) {
    throw new SafetyError('DISH_UNAVAILABLE', `"${dish.name}" is currently unavailable.`, 422);
  }
}

export function validateBudget(
  totalAmount: number,
  defaultBudget: number
): {
  exceedsDefaultBudget: boolean;
  requiresHighValueConfirmation: boolean;
  warnings: string[];
} {
  const warnings: string[] = [];
  const exceedsDefaultBudget = totalAmount > defaultBudget;
  const requiresHighValueConfirmation = totalAmount > config.highValueThresholdInr;

  if (exceedsDefaultBudget) {
    warnings.push(
      `Order total ₹${totalAmount} exceeds your default budget of ₹${defaultBudget}.`
    );
  }
  if (requiresHighValueConfirmation) {
    warnings.push(
      `High-value order (> ₹${config.highValueThresholdInr}): requires explicit high-value confirmation before placing.`
    );
  }
  return { exceedsDefaultBudget, requiresHighValueConfirmation, warnings };
}

export function validateDishForProfile(
  dish: DishEntity,
  restaurant: RestaurantEntity,
  profile: UserProfileEntity
): void {
  validateRestaurant(restaurant);
  validateDishAvailability(dish);
  validateDiet(dish, profile.diet);
  validateAllergens(dish, profile.allergens);
}

export function validateOrderConfirmation(params: {
  confirmation: OrderConfirmationEntity | null;
  userId: string;
  currentSnapshotHash: string;
  highValueConfirmed?: boolean;
}): void {
  const { confirmation, userId, currentSnapshotHash, highValueConfirmed } = params;
  if (!confirmation) {
    throw new SafetyError(
      'CONFIRMATION_INVALID',
      'Missing or invalid confirmation_id. Call preview_order first and obtain explicit user approval.',
      400
    );
  }
  if (confirmation.userId !== userId) {
    throw new SafetyError(
      'CONFIRMATION_FORBIDDEN',
      'This confirmation_id does not belong to the authenticated user.',
      403
    );
  }
  if (confirmation.consumedAt) {
    throw new SafetyError(
      'CONFIRMATION_USED',
      'This confirmation_id has already been used. Call preview_order for a new order.',
      409
    );
  }
  if (confirmation.expiresAt.getTime() < Date.now()) {
    throw new SafetyError(
      'CONFIRMATION_EXPIRED',
      'This confirmation_id has expired. Call preview_order to generate a fresh confirmation.',
      410
    );
  }
  if (confirmation.cartSnapshotHash !== currentSnapshotHash) {
    throw new SafetyError(
      'CONFIRMATION_MISMATCH',
      'Cart contents or total changed since preview_order. Call preview_order again.',
      409
    );
  }
  if (confirmation.requiresHighValueAck && !highValueConfirmed) {
    throw new SafetyError(
      'HIGH_VALUE_CONFIRMATION_REQUIRED',
      `Order total ₹${confirmation.totalAmount} exceeds ₹${config.highValueThresholdInr}. Pass high_value_confirmed: true only after explicit user confirmation.`,
      422
    );
  }
}
