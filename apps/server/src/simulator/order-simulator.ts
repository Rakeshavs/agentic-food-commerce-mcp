import { config } from '../config.js';
import { getStore } from '../store/index.js';
import { eventBus } from '../services/events.service.js';
import type { OrderStatus } from '../types.js';

export const ALLOWED_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PLACED: ['ACCEPTED', 'CANCELLED'],
  ACCEPTED: ['PREPARING', 'CANCELLED'],
  PREPARING: ['OUT_FOR_DELIVERY'],
  OUT_FOR_DELIVERY: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
};

const NEXT_STATUS: Partial<Record<OrderStatus, { status: OrderStatus; note: string }>> = {
  PLACED: { status: 'ACCEPTED', note: 'Restaurant accepted your order.' },
  ACCEPTED: { status: 'PREPARING', note: 'Chef is freshly preparing your dishes.' },
  PREPARING: { status: 'OUT_FOR_DELIVERY', note: 'Delivery partner picked up your order.' },
  OUT_FOR_DELIVERY: { status: 'DELIVERED', note: 'Order delivered. Enjoy your meal!' },
};

const activeTimers = new Map<string, NodeJS.Timeout>();

export function assertLegalTransition(from: OrderStatus, to: OrderStatus): void {
  const allowed = ALLOWED_TRANSITIONS[from] ?? [];
  if (!allowed.includes(to)) {
    throw new Error(`INVALID_TRANSITION: Cannot transition order from ${from} to ${to}.`);
  }
}

export function stopOrderSimulation(orderId: string): void {
  const timer = activeTimers.get(orderId);
  if (timer) {
    clearTimeout(timer);
    activeTimers.delete(orderId);
  }
}

export function startOrderSimulation(orderId: string, intervalMs = config.orderStepIntervalMs): void {
  stopOrderSimulation(orderId);
  if (intervalMs <= 0) return;

  const scheduleNext = () => {
    const timer = setTimeout(async () => {
      try {
        const store = getStore();
        const order = await store.getOrderById(orderId);
        if (!order || order.status === 'CANCELLED' || order.status === 'DELIVERED') {
          stopOrderSimulation(orderId);
          return;
        }
        const next = NEXT_STATUS[order.status];
        if (!next) {
          stopOrderSimulation(orderId);
          return;
        }
        assertLegalTransition(order.status, next.status);
        const updated = await store.transitionOrderStatus(orderId, next.status, next.note);
        eventBus.emitOrderUpdate(orderId, updated);
        if (updated.status !== 'DELIVERED') {
          scheduleNext();
        } else {
          stopOrderSimulation(orderId);
        }
      } catch {
        stopOrderSimulation(orderId);
      }
    }, intervalMs);

    if (typeof timer.unref === 'function') timer.unref();
    activeTimers.set(orderId, timer);
  };

  scheduleNext();
}

export function canCancelOrder(status: OrderStatus): boolean {
  return status === 'PLACED' || status === 'ACCEPTED';
}
