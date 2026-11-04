import Dexie, { type Table } from 'dexie';
import type { BlockRecord, MetaRecord, OverrideRecord, SessionRecord, SetRecord } from './types';

class TreningDB extends Dexie {
  blocks!: Table<BlockRecord, string>;
  sessions!: Table<SessionRecord, number>;
  sets!: Table<SetRecord, number>;
  overrides!: Table<OverrideRecord, [string, string]>;
  meta!: Table<MetaRecord, string>;

  constructor() {
    super('trening');
    this.version(1).stores({
      blocks: 'id, status',
      sessions: '++id, blockId, [blockId+week+dayId], status',
      sets: '++id, sessionId, exerciseId, [exerciseId+ts], [sessionId+slotId]',
      overrides: '[blockId+slotId], blockId',
      meta: 'key'
    });
  }
}

export const db = new TreningDB();

export async function getMeta<T>(key: string, fallback: T): Promise<T> {
  const row = await db.meta.get(key);
  return row ? (row.value as T) : fallback;
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  await db.meta.put({ key, value });
}

/** Traži od iOS-a da ne briše podatke (best effort). */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage?.persisted && (await navigator.storage.persisted())) return true;
    if (navigator.storage?.persist) return await navigator.storage.persist();
  } catch {
    /* ignore */
  }
  return false;
}
