import { EventEmitter } from 'node:events';

class TwiggyEventBus extends EventEmitter {
  emitOrderUpdate(orderId: string, payload: unknown): void {
    this.emit(`order:${orderId}`, payload);
  }

  onOrderUpdate(orderId: string, listener: (payload: unknown) => void): () => void {
    const channel = `order:${orderId}`;
    this.on(channel, listener);
    return () => this.off(channel, listener);
  }

  emitGroupUpdate(groupId: string, payload: unknown): void {
    this.emit(`group:${groupId}`, payload);
  }

  onGroupUpdate(groupId: string, listener: (payload: unknown) => void): () => void {
    const channel = `group:${groupId}`;
    this.on(channel, listener);
    return () => this.off(channel, listener);
  }
}

export const eventBus = new TwiggyEventBus();
eventBus.setMaxListeners(100);
