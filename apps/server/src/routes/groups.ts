import { Router, type Response } from 'express';
import { z } from 'zod';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { SafetyError } from '../services/food-safety.service.js';
import {
  addGroupItem,
  checkoutGroupOrder,
  createGroupOrder,
  getGroupView,
  joinGroupOrder,
  listGroupsForUser,
  lockGroupOrder,
  previewGroupOrder,
  removeGroupItem,
} from '../services/group.service.js';
import { eventBus } from '../services/events.service.js';

export const groupsRouter = Router();

function handleError(res: Response, err: unknown) {
  if (err instanceof SafetyError) {
    res.status(err.statusCode).json({ error: err.code, message: err.message });
    return;
  }
  if (err instanceof z.ZodError) {
    res.status(400).json({ error: 'VALIDATION_ERROR', issues: err.flatten() });
    return;
  }
  res.status(500).json({
    error: 'INTERNAL_ERROR',
    message: err instanceof Error ? err.message : 'Internal server error',
  });
}

groupsRouter.get('/', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    res.json({ groups: await listGroupsForUser(req.userId!) });
  } catch (err) {
    handleError(res, err);
  }
});

groupsRouter.post('/', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const schema = z.object({
      title: z.string().min(1).max(80),
      restaurantId: z.string().nullable().optional(),
      groupBudget: z.number().positive().default(2000),
      deliveryAddress: z.string().optional(),
      ttlMinutes: z.number().int().min(10).max(240).default(60),
    });
    const body = schema.parse(req.body);
    res.status(201).json(await createGroupOrder(req.userId!, body));
  } catch (err) {
    handleError(res, err);
  }
});

groupsRouter.get('/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    res.json(await getGroupView(String(req.params.id)));
  } catch (err) {
    handleError(res, err);
  }
});

groupsRouter.post('/:id/join', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const schema = z.object({
      displayName: z.string().optional(),
      diet: z.enum(['veg', 'jain', 'eggetarian', 'nonveg']).optional(),
      allergens: z.array(z.string()).optional(),
    });
    const body = schema.parse(req.body ?? {});
    res.json(await joinGroupOrder(req.userId!, String(req.params.id), body));
  } catch (err) {
    handleError(res, err);
  }
});

groupsRouter.post('/:id/items', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const schema = z.object({
      dishId: z.string().min(1),
      quantity: z.number().int().min(1).max(20).default(1),
    });
    const body = schema.parse(req.body);
    res.status(201).json(await addGroupItem(req.userId!, String(req.params.id), body.dishId, body.quantity));
  } catch (err) {
    handleError(res, err);
  }
});

groupsRouter.delete('/:id/items/:itemId', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    res.json(await removeGroupItem(req.userId!, String(req.params.id), String(req.params.itemId)));
  } catch (err) {
    handleError(res, err);
  }
});

groupsRouter.post('/:id/lock', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    res.json(await lockGroupOrder(req.userId!, String(req.params.id)));
  } catch (err) {
    handleError(res, err);
  }
});

groupsRouter.post('/:id/preview', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    res.json(await previewGroupOrder(req.userId!, String(req.params.id)));
  } catch (err) {
    handleError(res, err);
  }
});

groupsRouter.post('/:id/checkout', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const schema = z.object({
      confirmationId: z.string().min(1),
      highValueConfirmed: z.boolean().default(false),
    });
    const body = schema.parse(req.body);
    res.status(201).json(
      await checkoutGroupOrder(req.userId!, String(req.params.id), body.confirmationId, body.highValueConfirmed)
    );
  } catch (err) {
    handleError(res, err);
  }
});

groupsRouter.get('/:id/stream', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const groupId = String(req.params.id);
    const initial = await getGroupView(groupId);
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    const send = (payload: unknown) => res.write(`data: ${JSON.stringify(payload)}\n\n`);
    send(initial);
    const unsub = eventBus.onGroupUpdate(groupId, (updated) => send(updated));
    const hb = setInterval(() => res.write(': heartbeat\n\n'), 15000);
    req.on('close', () => {
      clearInterval(hb);
      unsub();
      res.end();
    });
  } catch (err) {
    handleError(res, err);
  }
});
