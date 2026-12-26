import { config } from '../config.js';
import type { IDataStore } from './interface.js';
import { MemoryStore } from './memory.js';
import { PrismaStore } from './prisma.js';

let storeInstance: IDataStore | null = null;

export function getStore(): IDataStore {
  if (!storeInstance) {
    const usePostgres =
      Boolean(config.databaseUrl) &&
      process.env.USE_MEMORY_DB !== 'true' &&
      !config.databaseUrl.includes('USER:PASSWORD@HOST');
    storeInstance = usePostgres ? new PrismaStore() : new MemoryStore();
  }
  return storeInstance;
}

export function setStoreForTests(store: IDataStore): void {
  storeInstance = store;
}
