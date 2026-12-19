import { openDB, type DBSchema } from 'idb';
import type { TransactionInput } from '../lib/domain';

export interface Batch { id: string; actor: number; created: number; items: TransactionInput[]; error?: string }
interface OperationsDb extends DBSchema {
  batches: { key: string; value: Batch; indexes: { actor: number } };
  catalog: { key: string; value: unknown };
}

let database: ReturnType<typeof connect> | undefined;
function connect() {
  return openDB<OperationsDb>('ayam-baghdad-operations', 1, {
    upgrade(db) {
      db.createObjectStore('batches', { keyPath: 'id' }).createIndex('actor', 'actor');
      db.createObjectStore('catalog');
    },
  });
}
const store = () => database ??= connect().catch((error) => { database = undefined; throw error; });
export const batchesFor = async (actor: number) => (await (await store()).getAllFromIndex('batches', 'actor', actor)).sort((a, b) => a.created - b.created);
export const putBatch = async (batch: Batch) => (await store()).put('batches', batch);
export const removeBatch = async (id: string) => (await store()).delete('batches', id);
export const getCatalog = async <T,>(key: string) => (await (await store()).get('catalog', key)) as T | undefined;
export const saveCatalog = async (key: string, data: unknown) => (await store()).put('catalog', data, key);
