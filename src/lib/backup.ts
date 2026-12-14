import { db, setMeta } from '../db';
import type { BlockRecord, MetaRecord, OverrideRecord, SessionRecord, SetRecord } from '../types';
import { validateBlock } from './blockValidation';
import { importBlock } from './session';
import type { BlockDef } from '../types';

export interface Backup {
  type: 'trening-backup';
  version: 1;
  exportedAt: string;
  blocks: BlockRecord[];
  sessions: SessionRecord[];
  sets: SetRecord[];
  overrides: OverrideRecord[];
  meta: MetaRecord[];
}

export async function buildBackup(): Promise<Backup> {
  return {
    type: 'trening-backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    blocks: await db.blocks.toArray(),
    sessions: await db.sessions.toArray(),
    sets: await db.sets.toArray(),
    overrides: await db.overrides.toArray(),
    meta: await db.meta.toArray()
  };
}

/** Na iPhoneu otvara share sheet (Sačuvaj u Fajlove, pošalji...); inače preuzima fajl. */
export async function shareOrDownload(filename: string, text: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const file = new File([text], filename, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled';
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return 'downloaded';
}

export async function exportBackup(): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const data = await buildBackup();
  const stamp = new Date().toISOString().slice(0, 10);
  const result = await shareOrDownload(`trening-backup-${stamp}.json`, JSON.stringify(data, null, 1));
  if (result !== 'cancelled') await setMeta('lastBackupAt', Date.now());
  return result;
}

export type ImportResult = { kind: 'block'; name: string } | { kind: 'backup'; sessions: number };

/** Prepoznaje da li je fajl novi blok ili kompletan backup. */
export async function importFile(text: string): Promise<ImportResult> {
  let parsed: unknown;
  try {
    // iOS ponekad doda BOM ili sačuva fajl kao .txt; sadržaj je i dalje JSON
    parsed = JSON.parse(text.replace(/^\uFEFF/, '').trim());
  } catch {
    throw new Error('Fajl nije ispravan JSON.');
  }
  const obj = parsed as { type?: string };
  if (obj.type === 'trening-backup') {
    const b = parsed as Backup;
    await db.transaction('rw', [db.blocks, db.sessions, db.sets, db.overrides, db.meta], async () => {
      await Promise.all([db.blocks.clear(), db.sessions.clear(), db.sets.clear(), db.overrides.clear(), db.meta.clear()]);
      await db.blocks.bulkPut(b.blocks);
      await db.sessions.bulkPut(b.sessions);
      await db.sets.bulkPut(b.sets);
      await db.overrides.bulkPut(b.overrides);
      await db.meta.bulkPut(b.meta);
    });
    return { kind: 'backup', sessions: b.sessions.length };
  }
  const errors = validateBlock(parsed);
  if (errors.length) throw new Error(`Blok nije ispravan:\n${errors.join('\n')}`);
  const def = parsed as BlockDef;
  await importBlock(def);
  return { kind: 'block', name: def.name };
}
