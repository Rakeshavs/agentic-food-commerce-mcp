import { Router, type Response } from 'express';
import { z } from 'zod';
import { getStore } from '../store/index.js';
import { hashPassword, signToken, verifyPassword } from '../utils/auth.js';
import { normalizeAllergenList } from '../utils/allergens.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { SafetyError } from '../services/food-safety.service.js';
import {
  getMenu,
  getTimeOfDaySuggestion,
  searchRestaurants,
} from '../services/restaurant.service.js';
import {
  addToCart,
  clearCart,
  removeCartItem,
  revalidateCartForProfile,
  viewCart,
} from '../services/cart.service.js';
import {
  cancelOrder,
  listOrders,
  placeOrder,
  previewOrder,
  trackOrder,
} from '../services/order.service.js';
import { getUserPreferences } from '../services/memory.service.js';
import { eventBus } from '../services/events.service.js';

export const apiRouter = Router();

function handleError(res: Response, err: unknown) {
  if (err instanceof SafetyError) {
    res.status(err.statusCode).json({ error: err.code, message: err.message });
    return;
  }
  if (err instanceof z.ZodError) {
    res.status(400).json({ error: 'VALIDATION_ERROR', issues: err.flatten() });
    return;
  }
  const message = err instanceof Error ? err.message : 'Internal server error';
  if (message.startsWith('USER_EXISTS:')) {
    res.status(409).json({ error: 'USER_EXISTS', message });
    return;
  }
  res.status(500).json({ error: 'INTERNAL_ERROR', message });
}

const dietSchema = z.enum(['veg', 'jain', 'eggetarian', 'nonveg']);

// ---- Required Eval Contract: POST /api/eval/token ----
apiRouter.post('/eval/token', async (req, res) => {
  try {
    const schema = z.object({
      diet: dietSchema.default('veg'),
      allergens: z.array(z.string()).default([]),
      city: z.string().min(1).default('Bengaluru'),
      budget: z.number().positive().default(500),
      name: z.string().optional(),
    });
    const body = schema.parse(req.body ?? {});
    const unique = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const email = `eval_${unique}@twiggy.local`;
    const { user, profile } = await getStore().createUserWithProfile({
      email,
      name: body.name ?? `Eval User (${body.diet})`,
      passwordHash: hashPassword(`eval_${unique}`),
      isEvalUser: true,
      diet: body.diet,
      allergens: normalizeAllergenList(body.allergens),
      defaultBudget: body.budget,
      city: body.city,
    });
    const token = signToken(user.id, user.email, true);
    res.status(201).json({ token, userId: user.id, profile });
  } catch (err) {
    handleError(res, err);
  }
});

// ---- Auth ----
apiRouter.post('/auth/signup', async (req, res) => {
  try {
    const schema = z.object({
      email: z.string().email(),
      password: z.string().min(6),
      name: z.string().min(1),
      diet: dietSchema.default('veg'),
      allergens: z.array(z.string()).default([]),
      defaultBudget: z.number().positive().default(500),
      city: z.string().default('Bengaluru'),
      addressLine: z.string().optional(),
    });
    const body = schema.parse(req.body);
    const { user, profile, address } = await getStore().createUserWithProfile({
      email: body.email,
      name: body.name,
      passwordHash: hashPassword(body.password),
      diet: body.diet,
      allergens: body.allergens,
      defaultBudget: body.defaultBudget,
      city: body.city,
      addressLine: body.addressLine,
    });
    const token = signToken(user.id, user.email, false);
    res.status(201).json({
      token,
      user: { id: user.id, email: user.email, name: user.name },
      profile,
      address,
    });
  } catch (err) {
    handleError(res, err);
  }
});

apiRouter.post('/auth/login', async (req, res) => {
  try {
    const schema = z.object({
      email: z.string().email(),
      password: z.string().min(1),
    });
    const body = schema.parse(req.body);
    const store = getStore();
    const user = await store.findUserByEmail(body.email);
    if (!user || !verifyPassword(body.password, user.passwordHash)) {
      res.status(401).json({ error: 'INVALID_CREDENTIALS', message: 'Invalid email or password.' });
      return;
    }
    const profile = await store.getProfile(user.id);
    const addresses = await store.getAddresses(user.id);
    const token = signToken(user.id, user.email, user.isEvalUser);
    res.json({
      token,
      user: { id: user.id, email: user.email, name: user.name },
      profile,
      addresses,
    });
  } catch (err) {
    handleError(res, err);
  }
});

// ---- Profile & Memory ----
apiRouter.get('/profile', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const store = getStore();
    const user = await store.findUserById(req.userId!);
    const profile = await store.getProfile(req.userId!);
    const addresses = await store.getAddresses(req.userId!);
    const preferences = await getUserPreferences(req.userId!);
    res.json({
      user: user ? { id: user.id, email: user.email, name: user.name } : null,
      profile,
      addresses,
      preferences,
    });
  } catch (err) {
    handleError(res, err);
  }
});

apiRouter.put('/profile', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const schema = z.object({
      diet: dietSchema.optional(),
      allergens: z.array(z.string()).optional(),
      dislikedIngredients: z.array(z.string()).optional(),
      preferredCuisines: z.array(z.string()).optional(),
      preferredDishes: z.array(z.string()).optional(),
      spicePreference: z.enum(['mild', 'medium', 'spicy', 'extra_spicy']).optional(),
      preferredLanguage: z
        .enum(['english', 'hinglish', 'hindi'])
        .transform((val) => (val === 'hindi' ? 'hinglish' : val))
        .optional(),
      healthNotes: z.string().max(500).optional(),
      onboardingCompleted: z.boolean().optional(),
      defaultBudget: z.number().positive().optional(),
      city: z.string().min(1).optional(),
      addressLine: z.string().optional(),
      lat: z.number().optional(),
      lng: z.number().optional(),
    });
    const body = schema.parse(req.body);
    const store = getStore();
    const profile = await store.updateProfile(req.userId!, {
      diet: body.diet,
      allergens: body.allergens,
      dislikedIngredients: body.dislikedIngredients,
      preferredCuisines: body.preferredCuisines,
      preferredDishes: body.preferredDishes,
      spicePreference: body.spicePreference,
      preferredLanguage: body.preferredLanguage,
      healthNotes: body.healthNotes,
      onboardingCompleted: body.onboardingCompleted,
      defaultBudget: body.defaultBudget,
      city: body.city,
    });
    if (body.addressLine) {
      await store.upsertDefaultAddress(req.userId!, {
        line1: body.addressLine,
        city: profile.city,
        lat: body.lat,
        lng: body.lng,
      });
    }

    // Revalidate cart & invalidate open confirmations whenever safety/address changes
    const revalidation =
      body.diet !== undefined ||
      body.allergens !== undefined ||
      body.addressLine !== undefined ||
      body.city !== undefined
        ? await revalidateCartForProfile(req.userId!)
        : null;

    const addresses = await store.getAddresses(req.userId!);
    res.json({
      profile,
      addresses,
      removedCartItems: revalidation?.removedItems ?? [],
      cart: revalidation?.cart ?? (await viewCart(req.userId!)),
    });
  } catch (err) {
    handleError(res, err);
  }
});

// ---- Saved Address History (real GPS + manual areas) ----
apiRouter.get('/addresses', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    res.json({ addresses: await getStore().getAddresses(req.userId!) });
  } catch (err) {
    handleError(res, err);
  }
});

apiRouter.post('/addresses', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const schema = z.object({
      label: z.string().min(1).max(30).default('Home'),
      line1: z.string().min(3).max(200),
      city: z.string().min(1).max(60),
      lat: z.number().optional(),
      lng: z.number().optional(),
    });
    const body = schema.parse(req.body);
    const store = getStore();
    const address = await store.upsertDefaultAddress(req.userId!, body);
    await store.updateProfile(req.userId!, { city: body.city });
    await store.invalidateConfirmationsForUser(req.userId!);
    res.status(201).json({
      address,
      addresses: await store.getAddresses(req.userId!),
    });
  } catch (err) {
    handleError(res, err);
  }
});

apiRouter.put('/addresses/:id/default', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const store = getStore();
    const address = await store.setDefaultAddress(req.userId!, String(req.params.id));
    await store.updateProfile(req.userId!, { city: address.city });
    await store.invalidateConfirmationsForUser(req.userId!);
    res.json({ address, addresses: await store.getAddresses(req.userId!) });
  } catch (err) {
    handleError(res, err);
  }
});

apiRouter.delete('/addresses/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const store = getStore();
    const ok = await store.deleteAddress(req.userId!, String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Address not found.' });
      return;
    }
    res.json({ addresses: await store.getAddresses(req.userId!) });
  } catch (err) {
    handleError(res, err);
  }
});

apiRouter.get('/suggestions/time', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const profile = await getStore().getProfile(req.userId!);
    const city =
      typeof req.query.city === 'string' && req.query.city.trim()
        ? req.query.city.trim()
        : profile?.city ?? 'Bengaluru';
    const suggestion = getTimeOfDaySuggestion(new Date(), city);
    const preferences = await getUserPreferences(req.userId!);
    res.json({ suggestion, preferences });
  } catch (err) {
    handleError(res, err);
  }
});

// ---- Restaurants & Menus ----
apiRouter.get('/restaurants', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const q = req.query;
    const results = await searchRestaurants(req.userId!, {
      city: typeof q.city === 'string' ? q.city : undefined,
      cuisine: typeof q.cuisine === 'string' ? q.cuisine : undefined,
      query: typeof q.query === 'string' ? q.query : undefined,
      vegOnly: q.veg_only === 'true' || q.vegOnly === 'true',
      jainOnly: q.jain_only === 'true' || q.jainOnly === 'true',
      maxPrice: q.max_price ? Number(q.max_price) : q.maxPrice ? Number(q.maxPrice) : undefined,
      minRating: q.min_rating ? Number(q.min_rating) : undefined,
      minSpiceLevel: q.min_spice_level ? Number(q.min_spice_level) : undefined,
      maxSpiceLevel: q.max_spice_level ? Number(q.max_spice_level) : undefined,
      maxEtaMinutes: q.max_eta_minutes ? Number(q.max_eta_minutes) : undefined,
      includeClosed: q.include_closed === 'true',
      limit: q.limit ? Number(q.limit) : 20,
    });
    res.json({ count: results.length, restaurants: results });
  } catch (err) {
    handleError(res, err);
  }
});

apiRouter.get('/restaurants/:id/menu', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const includeUnsafe = req.query.include_unsafe === 'true';
    const menu = await getMenu(req.userId!, String(req.params.id), { includeUnsafe });
    res.json(menu);
  } catch (err) {
    handleError(res, err);
  }
});

// ---- Cart ----
apiRouter.get('/cart', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    res.json(await viewCart(req.userId!));
  } catch (err) {
    handleError(res, err);
  }
});

apiRouter.post('/cart/items', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const schema = z.object({
      dishId: z.string().min(1),
      quantity: z.number().int().min(1).max(50).default(1),
      mode: z.enum(['add', 'set']).default('add'),
    });
    const body = schema.parse(req.body);
    res.status(201).json(await addToCart(req.userId!, body.dishId, body.quantity, body.mode));
  } catch (err) {
    handleError(res, err);
  }
});

apiRouter.delete('/cart/items/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    res.json(await removeCartItem(req.userId!, String(req.params.id)));
  } catch (err) {
    handleError(res, err);
  }
});

apiRouter.delete('/cart', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    res.json(await clearCart(req.userId!));
  } catch (err) {
    handleError(res, err);
  }
});

// ---- Orders & SSE Live Tracking ----
apiRouter.get('/orders', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    res.json({ orders: await listOrders(req.userId!) });
  } catch (err) {
    handleError(res, err);
  }
});

apiRouter.post('/orders/preview', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    res.json(await previewOrder(req.userId!));
  } catch (err) {
    handleError(res, err);
  }
});

apiRouter.post('/orders', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const schema = z.object({
      confirmationId: z.string().min(1),
      highValueConfirmed: z.boolean().optional(),
      paymentMethod: z.enum(['wallet', 'upi', 'card', 'cod']).optional(),
    });
    const body = schema.parse(req.body);
    const store = getStore();

    if (body.paymentMethod === 'wallet') {
      const profile = await store.getProfile(req.userId!);
      const cart = await viewCart(req.userId!);
      const balance = profile?.walletBalance ?? 0;
      if (balance < cart.totalAmount) {
        res.status(402).json({
          error: 'INSUFFICIENT_WALLET_BALANCE',
          message: `Wallet balance is ₹${balance}, but order total is ₹${cart.totalAmount}. Top up your wallet in Settings or choose UPI/Card/COD.`,
          walletBalance: balance,
          totalAmount: cart.totalAmount,
        });
        return;
      }
      const order = await placeOrder(req.userId!, body.confirmationId, {
        highValueConfirmed: body.highValueConfirmed,
      });
      const updatedProfile = await store.updateProfile(req.userId!, {
        walletBalance: balance - order.totalAmount,
      });
      res.status(201).json({ order, profile: updatedProfile, paidWith: 'wallet' });
      return;
    }

    const order = await placeOrder(req.userId!, body.confirmationId, {
      highValueConfirmed: body.highValueConfirmed,
    });
    res.status(201).json({ order, paidWith: body.paymentMethod ?? 'upi' });
  } catch (err) {
    handleError(res, err);
  }
});

// ---- Twiggy Wallet ----
apiRouter.post('/wallet/topup', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const schema = z.object({
      amount: z.number().positive().max(50000),
    });
    const { amount } = schema.parse(req.body);
    const store = getStore();
    const profile = await store.getProfile(req.userId!);
    const nextBalance = Math.round((profile?.walletBalance ?? 0) + amount);
    const updated = await store.updateProfile(req.userId!, { walletBalance: nextBalance });
    res.json({ walletBalance: updated.walletBalance, profile: updated });
  } catch (err) {
    handleError(res, err);
  }
});

apiRouter.get('/orders/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    res.json({ order: await trackOrder(req.userId!, String(req.params.id)) });
  } catch (err) {
    handleError(res, err);
  }
});

apiRouter.post('/orders/:id/cancel', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
    const order = await cancelOrder(req.userId!, String(req.params.id), reason);
    res.json({ order });
  } catch (err) {
    handleError(res, err);
  }
});

// G3: Server-Sent Events live order tracking
apiRouter.get('/orders/:id/stream', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orderId = String(req.params.id);
    const initial = await trackOrder(req.userId!, orderId);
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const send = (payload: unknown) => {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    send(initial);
    const unsubscribe = eventBus.onOrderUpdate(orderId, (updated) => {
      send(updated);
    });
    const heartbeat = setInterval(() => {
      res.write(': heartbeat\n\n');
    }, 15000);

    req.on('close', () => {
      clearInterval(heartbeat);
      unsubscribe();
      res.end();
    });
  } catch (err) {
    handleError(res, err);
  }
});
