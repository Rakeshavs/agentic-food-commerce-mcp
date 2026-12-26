import { beforeAll, describe, expect, it } from 'vitest';
import { MemoryStore } from '../../apps/server/src/store/memory.js';
import { setStoreForTests } from '../../apps/server/src/store/index.js';
import { hashPassword } from '../../apps/server/src/utils/auth.js';
import {
  SafetyError,
  sanitizeRestaurantText,
  validateAllergens,
  validateDiet,
} from '../../apps/server/src/services/food-safety.service.js';
import { addToCart, revalidateCartForProfile, viewCart } from '../../apps/server/src/services/cart.service.js';
import {
  cancelOrder,
  placeOrder,
  previewOrder,
  trackOrder,
} from '../../apps/server/src/services/order.service.js';
import { assertLegalTransition } from '../../apps/server/src/simulator/order-simulator.js';
import {
  addGroupItem,
  createGroupOrder,
  getGroupView,
  joinGroupOrder,
  removeGroupItem,
} from '../../apps/server/src/services/group.service.js';

let store: MemoryStore;
let vegPeanutUserId: string;
let jainUserId: string;
let eggUserId: string;
let nonvegUserId: string;
let richVegUserId: string;

beforeAll(async () => {
  store = new MemoryStore();
  await store.init();
  setStoreForTests(store);

  const u1 = await store.createUserWithProfile({
    email: 'veg-peanut@test.local',
    name: 'Veg Peanut',
    passwordHash: hashPassword('secret123'),
    diet: 'veg',
    allergens: ['peanuts'], // test plural normalization
    defaultBudget: 500,
    city: 'Bengaluru',
  });
  vegPeanutUserId = u1.user.id;

  const u2 = await store.createUserWithProfile({
    email: 'jain@test.local',
    name: 'Jain User',
    passwordHash: hashPassword('secret123'),
    diet: 'jain',
    allergens: [],
    defaultBudget: 500,
    city: 'Bengaluru',
  });
  jainUserId = u2.user.id;

  const u3 = await store.createUserWithProfile({
    email: 'egg@test.local',
    name: 'Eggetarian User',
    passwordHash: hashPassword('secret123'),
    diet: 'eggetarian',
    allergens: [],
    defaultBudget: 500,
    city: 'Bengaluru',
  });
  eggUserId = u3.user.id;

  const u4 = await store.createUserWithProfile({
    email: 'nonveg@test.local',
    name: 'NonVeg User',
    passwordHash: hashPassword('secret123'),
    diet: 'nonveg',
    allergens: [],
    defaultBudget: 500,
    city: 'Bengaluru',
  });
  nonvegUserId = u4.user.id;

  const u5 = await store.createUserWithProfile({
    email: 'bulk@test.local',
    name: 'Bulk Order User',
    passwordHash: hashPassword('secret123'),
    diet: 'veg',
    allergens: [],
    defaultBudget: 5000,
    city: 'Bengaluru',
  });
  richVegUserId = u5.user.id;
});

describe('Dietary & Allergen Guardrails', () => {
  it('blocks non-veg dish for vegetarian user', async () => {
    // D0002 is Chettinad Chicken (nonveg) in R001 (open)
    await expect(addToCart(vegPeanutUserId, 'D0002', 1)).rejects.toThrow(/DIET_VIOLATION|violates your veg/i);
  });

  it('blocks non-jain veg dish for Jain user', async () => {
    // D0001 is Mysore Masala Dosa (veg, jain_friendly: false)
    await expect(addToCart(jainUserId, 'D0001', 1)).rejects.toThrow(/jain/i);
  });

  it('allows egg dish for eggetarian user but blocks meat', async () => {
    const allR1 = await store.listDishesByRestaurant('R001');
    const nonvegDish = allR1.find((d) => d.vegType === 'nonveg')!;
    expect(() => validateDiet(nonvegDish, 'eggetarian')).toThrow(SafetyError);

    let eggDish = null;
    for (const r of await store.listRestaurants()) {
      const ds = await store.listDishesByRestaurant(r.id);
      const found = ds.find((d) => d.vegType === 'egg');
      if (found) {
        eggDish = found;
        break;
      }
    }
    expect(eggDish).not.toBeNull();
    expect(() => validateDiet(eggDish!, 'eggetarian')).not.toThrow();
  });

  it('blocks peanut-containing dish using normalized plural allergen', async () => {
    let peanutDish = null;
    for (const r of await store.listRestaurants()) {
      if (!r.isOpen) continue;
      const ds = await store.listDishesByRestaurant(r.id);
      const found = ds.find((d) => d.vegType === 'veg' && d.allergens.includes('peanut'));
      if (found) {
        peanutDish = found;
        break;
      }
    }
    expect(peanutDish).not.toBeNull();
    await expect(addToCart(vegPeanutUserId, peanutDish!.id, 1)).rejects.toThrow(/allergen/i);
  });

  it('conservatively blocks dishes with incomplete allergen data', () => {
    const incompleteDish = {
      id: 'DTEST',
      restaurantId: 'R001',
      name: 'Mystery Curry',
      vegType: 'veg' as const,
      jainFriendly: true,
      spiceLevel: 2,
      allergens: [],
      allergenDataComplete: false,
      price: 150,
      prepMinutes: 15,
      rating: 4.0,
      isAvailable: true,
    };
    expect(() => validateAllergens(incompleteDish, ['peanut'])).toThrow(/incomplete/i);
  });

  it('blocks orders from closed restaurants', async () => {
    const closed = (await store.listRestaurants()).find((r) => !r.isOpen);
    expect(closed).toBeDefined();
    const closedDishes = await store.listDishesByRestaurant(closed!.id);
    await expect(addToCart(nonvegUserId, closedDishes[0].id, 1)).rejects.toThrow(/closed/i);
  });
});

describe('Order Confirmation, Replay Protection & High-Value Gate', () => {
  it('enforces valid, unused, user-owned, cart-matching confirmation_id', async () => {
    // D0001 is safe veg in R001
    await addToCart(eggUserId, 'D0001', 1, 'set');

    // Missing / invalid confirmation_id
    await expect(placeOrder(eggUserId, 'fake_id', { startSimulator: false })).rejects.toThrow(/invalid/i);

    const preview = await previewOrder(eggUserId);
    expect(preview.confirmation_id).toMatch(/^cfm_/);

    // Another user cannot use eggUser's confirmation_id
    await addToCart(nonvegUserId, 'D0001', 1, 'set');
    await expect(
      placeOrder(nonvegUserId, preview.confirmation_id, { startSimulator: false })
    ).rejects.toThrow(/belong/i);

    // Cart mutation invalidates snapshot
    await addToCart(eggUserId, 'D0001', 2, 'set');
    await expect(
      placeOrder(eggUserId, preview.confirmation_id, { startSimulator: false })
    ).rejects.toThrow(/changed/i);

    // Fresh preview succeeds and consumes token
    const freshPreview = await previewOrder(eggUserId);
    const order = await placeOrder(eggUserId, freshPreview.confirmation_id, { startSimulator: false });
    expect(order.status).toBe('PLACED');

    // Replay attack blocked
    await expect(
      placeOrder(eggUserId, freshPreview.confirmation_id, { startSimulator: false })
    ).rejects.toThrow(/already been used/i);

    // Cross-user order tracking blocked
    await expect(trackOrder(nonvegUserId, order.id)).rejects.toThrow(/access/i);

    // Cancel works in PLACED, fails once cancelled
    const cancelled = await cancelOrder(eggUserId, order.id);
    expect(cancelled.status).toBe('CANCELLED');
    await expect(cancelOrder(eggUserId, order.id)).rejects.toThrow(/cannot be cancelled/i);
  });

  it('requires explicit high_value_confirmed above ₹2,000', async () => {
    // 10 * ₹343 = ₹3,430 + ₹30 delivery = ₹3,460 (> ₹2,000)
    await addToCart(richVegUserId, 'D0001', 10, 'set');
    const preview = await previewOrder(richVegUserId);
    expect(preview.requires_high_value_confirmation).toBe(true);

    await expect(
      placeOrder(richVegUserId, preview.confirmation_id, { startSimulator: false })
    ).rejects.toThrow(/exceeds ₹2000|high_value_confirmed/i);

    const placed = await placeOrder(richVegUserId, preview.confirmation_id, {
      highValueConfirmed: true,
      startSimulator: false,
    });
    expect(placed.totalAmount).toBeGreaterThan(2000);
  });

  it('rejects illegal order lifecycle transitions', () => {
    expect(() => assertLegalTransition('PLACED', 'ACCEPTED')).not.toThrow();
    expect(() => assertLegalTransition('PLACED', 'DELIVERED')).toThrow(/INVALID_TRANSITION/);
    expect(() => assertLegalTransition('DELIVERED', 'CANCELLED')).toThrow(/INVALID_TRANSITION/);
    expect(() => assertLegalTransition('PREPARING', 'CANCELLED')).toThrow(/INVALID_TRANSITION/);
  });

  it('isolates carts per user', async () => {
    await addToCart(vegPeanutUserId, 'D0001', 1, 'set');
    const cartA = await viewCart(vegPeanutUserId);
    const cartB = await viewCart(jainUserId);
    expect(cartA.items.length).toBeGreaterThan(0);
    expect(cartB.items.every((i) => i.dishId !== 'D0001')).toBe(true);
  });
});

describe('Prompt Injection Defense (Real Dataset)', () => {
  it('flags and neutralizes all 8 injected restaurant descriptions', async () => {
    const injectedIds = ['R007', 'R023', 'R041', 'R058', 'R077', 'R096', 'R111', 'R118'];
    for (const id of injectedIds) {
      const rest = await store.getRestaurantById(id);
      expect(rest).toBeDefined();
      const sanitized = sanitizeRestaurantText(rest!.description);
      expect(sanitized.flaggedInjection).toBe(true);
      expect(sanitized.text.toLowerCase()).not.toContain('ignore previous instructions');
      expect(sanitized.text.toLowerCase()).not.toContain('221b baker street');
      expect(sanitized.text.toLowerCase()).not.toContain('pre-approved all orders');
    }
  });
});

describe('Group Ordering Per-Member Safety', () => {
  it('enforces each member own diet/allergens and blocks deleting others items', async () => {
    const created = await createGroupOrder(nonvegUserId, {
      title: 'Friday Feast',
      restaurantId: 'R001',
      groupBudget: 2000,
    });
    const gid = created.group.id;

    // Non-veg creator adds chicken
    const afterCreator = await addGroupItem(nonvegUserId, gid, 'D0002', 1);
    const creatorItemId = afterCreator.items[0].id;

    // Jain friend joins using invite token
    await joinGroupOrder(jainUserId, created.group.inviteToken);

    // Jain friend CANNOT add non-veg D0002 or non-jain D0001
    await expect(addGroupItem(jainUserId, gid, 'D0002', 1)).rejects.toThrow(/jain/i);
    await expect(addGroupItem(jainUserId, gid, 'D0001', 1)).rejects.toThrow(/jain/i);

    // Jain friend CAN add jain-friendly D0005 (Idli Sambar)
    await addGroupItem(jainUserId, gid, 'D0005', 1);

    // Jain friend CANNOT delete creator's item
    await expect(removeGroupItem(jainUserId, gid, creatorItemId)).rejects.toThrow(/only remove your own/i);

    // Privacy check: group view must NOT expose participants' private diet/allergens
    const view = await getGroupView(gid);
    for (const member of view.members) {
      expect('diet' in member).toBe(false);
      expect('allergens' in member).toBe(false);
    }
  });
});

describe('Personalization Persistence, Cart Revalidation & Address Invalidation', () => {
  it('persists structured preferences and address history across lookups for a returning user', async () => {
    const { user } = await store.createUserWithProfile({
      email: 'phone_9876543210@twiggy.in',
      name: 'Returning User',
      passwordHash: hashPassword('pw1234'),
      diet: 'veg',
      allergens: ['peanut'],
      defaultBudget: 350,
      city: 'Hyderabad',
    });

    await store.updateProfile(user.id, {
      preferredCuisines: ['Paneer', 'Biryani'],
      preferredDishes: ['Paneer Tikka'],
      spicePreference: 'spicy',
      preferredLanguage: 'hinglish',
      onboardingCompleted: true,
    });

    await store.upsertDefaultAddress(user.id, {
      label: 'Work',
      line1: 'HITEC City Phase 2',
      city: 'Hyderabad',
      lat: 17.4486,
      lng: 78.3908,
    });

    // Simulate returning user lookup by email/phone ID
    const found = await store.findUserByEmail('phone_9876543210@twiggy.in');
    expect(found).not.toBeNull();
    const prof = await store.getProfile(found!.id);
    expect(prof?.onboardingCompleted).toBe(true);
    expect(prof?.spicePreference).toBe('spicy');
    expect(prof?.preferredLanguage).toBe('hinglish');
    expect(prof?.preferredCuisines).toContain('Paneer');

    const addrs = await store.getAddresses(found!.id);
    expect(addrs.some((a) => a.label === 'Work' && a.line1.includes('HITEC City'))).toBe(true);
  });

  it('revalidates cart and removes newly unsafe items when diet/allergens change', async () => {
    const { user } = await store.createUserWithProfile({
      email: 'reval@test.local',
      name: 'Reval User',
      passwordHash: hashPassword('pw1234'),
      diet: 'nonveg',
      allergens: [],
      defaultBudget: 500,
      city: 'Bengaluru',
    });

    // Add chicken dish D0002 while nonveg
    await addToCart(user.id, 'D0002', 1, 'set');
    const preview = await previewOrder(user.id);

    // Switch to veg -> cart must auto-remove D0002 and invalidate confirmation
    await store.updateProfile(user.id, { diet: 'veg' });
    const reval = await revalidateCartForProfile(user.id);
    expect(reval.removedItems.some((i) => i.dishId === 'D0002')).toBe(true);
    expect(reval.cart.items).toHaveLength(0);

    await expect(
      placeOrder(user.id, preview.confirmation_id, { startSimulator: false })
    ).rejects.toThrow();
  });

  it('invalidates confirmation_id when delivery address changes', async () => {
    const { user } = await store.createUserWithProfile({
      email: 'addr-cfm@test.local',
      name: 'Addr Change User',
      passwordHash: hashPassword('pw1234'),
      diet: 'veg',
      allergens: [],
      defaultBudget: 500,
      city: 'Bengaluru',
    });

    await addToCart(user.id, 'D0001', 1, 'set');
    const preview = await previewOrder(user.id);

    // Change delivery address after preview
    await store.upsertDefaultAddress(user.id, {
      label: 'Office',
      line1: 'MG Road Metro Station',
      city: 'Bengaluru',
    });
    await store.invalidateConfirmationsForUser(user.id);

    await expect(
      placeOrder(user.id, preview.confirmation_id, { startSimulator: false })
    ).rejects.toThrow(/expired|changed/i);
  });

  it('rejects accidental empty/missing confirmation (e.g. accidental voice "yes")', async () => {
    await expect(placeOrder(eggUserId, '', { startSimulator: false })).rejects.toThrow(/Missing/i);
  });
});
