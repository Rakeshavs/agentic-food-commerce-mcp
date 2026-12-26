import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { runGenieTurn } from '../agent/genie.js';
import { viewCart } from '../services/cart.service.js';

export const chatRouter = Router();

const chatBodySchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string(),
      })
    )
    .min(1),
  pendingConfirmationId: z.string().nullable().optional(),
});

/** G1: Streaming SSE chat endpoint with live tool-call trace and cart sync. */
chatRouter.post('/stream', requireAuth, async (req: AuthenticatedRequest, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const sendEvent = (event: string, data: unknown) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  try {
    const body = chatBodySchema.parse(req.body);
    const result = await runGenieTurn({
      userId: req.userId!,
      bearerToken: req.bearerToken!,
      messages: body.messages,
      pendingConfirmationId: body.pendingConfirmationId ?? null,
      onToolEvent: (entry) => sendEvent('tool', entry),
    });

    // Stream reply in short chunks for crisp UX
    const words = result.reply.split(/(\s+)/);
    for (let i = 0; i < words.length; i += 3) {
      sendEvent('token', { text: words.slice(i, i + 3).join('') });
    }

    const cart = await viewCart(req.userId!);
    sendEvent('done', {
      reply: result.reply,
      provider: result.provider,
      model: result.model,
      toolTrace: result.toolTrace,
      recommendedDishes: result.recommendedDishes,
      pendingConfirmationId: result.pendingConfirmationId,
      requiresHighValueConfirmation: result.requiresHighValueConfirmation,
      safetyAlerts: result.safetyAlerts,
      latencyMs: result.latencyMs,
      estimatedCostUsd: result.estimatedCostUsd,
      cart,
    });
  } catch (err) {
    sendEvent('error', {
      message: err instanceof Error ? err.message : 'Agent error occurred.',
    });
  } finally {
    res.end();
  }
});

/** Non-streaming convenience endpoint used by tests and evals. */
chatRouter.post('/', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const body = chatBodySchema.parse(req.body);
    const result = await runGenieTurn({
      userId: req.userId!,
      bearerToken: req.bearerToken!,
      messages: body.messages,
      pendingConfirmationId: body.pendingConfirmationId ?? null,
    });
    const cart = await viewCart(req.userId!);
    res.json({ ...result, cart });
  } catch (err) {
    res.status(400).json({
      error: 'CHAT_ERROR',
      message: err instanceof Error ? err.message : 'Failed to process chat.',
    });
  }
});
