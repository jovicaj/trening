import { db } from '../db';
import type { BlockDef, BlockRecord, DayDef, SessionRecord, SetRecord, SlotDef } from '../types';
import { assertBlock } from './blockValidation';
import { isDeload } from './progression';
import firstBlock from '../data/block-01.json';

export async function getActiveBlock(): Promise<BlockRecord | undefined> {
  return db.blocks.where('status').equals('active').first();
}

/** Prvo pokretanje: učitaj ugrađeni Blok 1. */
export async function ensureSeed(): Promise<void> {
  const count = await db.blocks.count();
  if (count === 0) await importBlock(assertBlock(firstBlock));
}

export async function importBlock(def: BlockDef): Promise<void> {
  await db.transaction('rw', db.blocks, async () => {
    const existing = await db.blocks.get(def.id);
    if (existing) throw new Error(`Blok "${def.id}" već postoji. Novi blok mora imati drugačiji id.`);
    await db.blocks.where('status').equals('active').modify({ status: 'done' });
    await db.blocks.add({ id: def.id, name: def.name, def, status: 'active', currentWeek: 1, importedAt: Date.now() });
  });
}

export async function setWeek(block: BlockRecord, week: number): Promise<void> {
  const w = Math.min(Math.max(1, week), block.def.weeks);
  await db.blocks.update(block.id, { currentWeek: w });
}

export function findDay(block: BlockDef, dayId: string): DayDef {
  const day = block.days.find((d) => d.id === dayId);
  if (!day) throw new Error(`Dan ${dayId} ne postoji u bloku.`);
  return day;
}

export function findSlot(day: DayDef, slotId: string): SlotDef {
  const slot = day.slots.find((s) => s.id === slotId);
  if (!slot) throw new Error(`Slot ${slotId} ne postoji.`);
  return slot;
}

/** Otvara trening u toku ili započinje novi za dati dan u tekućoj sedmici. */
export async function openSession(block: BlockRecord, dayId: string): Promise<number> {
  const week = block.currentWeek;
  const existing = await db.sessions.where({ blockId: block.id, week, dayId }).toArray();
  const inProgress = existing.find((s) => s.status === 'in_progress');
  if (inProgress) return inProgress.id!;
  const done = existing.filter((s) => s.status === 'done').sort((a, b) => b.startedAt - a.startedAt)[0];
  if (done) return done.id!;
  return startSession(block, dayId);
}

export async function startSession(block: BlockRecord, dayId: string): Promise<number> {
  const day = findDay(block.def, dayId);
  const session: SessionRecord = {
    blockId: block.id,
    week: block.currentWeek,
    dayId,
    status: 'in_progress',
    startedAt: Date.now(),
    order: day.slots.map((s) => s.id),
    swaps: {},
    deload: isDeload(block.def, block.currentWeek)
  };
  return db.sessions.add(session);
}

export async function reopenSession(sessionId: number): Promise<void> {
  await db.sessions.update(sessionId, { status: 'in_progress', finishedAt: undefined });
}

export async function finishSession(sessionId: number): Promise<void> {
  await db.sessions.update(sessionId, { status: 'done', finishedAt: Date.now() });
}

export async function discardSession(sessionId: number): Promise<void> {
  await db.transaction('rw', db.sessions, db.sets, async () => {
    await db.sets.where('sessionId').equals(sessionId).delete();
    await db.sessions.delete(sessionId);
  });
}

export function resolveExercise(session: SessionRecord, slot: SlotDef, overrides: Record<string, string>): string {
  return session.swaps[slot.id] ?? overrides[slot.id] ?? slot.primary;
}

export async function getOverrides(blockId: string): Promise<Record<string, string>> {
  const rows = await db.overrides.where('blockId').equals(blockId).toArray();
  return Object.fromEntries(rows.map((r) => [r.slotId, r.exerciseId]));
}

export type SwapScope = 'today' | 'block';

export async function swapExercise(
  session: SessionRecord,
  slot: SlotDef,
  exerciseId: string,
  scope: SwapScope
): Promise<void> {
  await db.transaction('rw', db.sessions, db.overrides, async () => {
    const swaps = { ...session.swaps };
    if (scope === 'block') {
      if (exerciseId === slot.primary) await db.overrides.delete([session.blockId, slot.id]);
      else await db.overrides.put({ blockId: session.blockId, slotId: slot.id, exerciseId });
      delete swaps[slot.id];
    } else {
      const override = await db.overrides.get([session.blockId, slot.id]);
      const blockDefault = override?.exerciseId ?? slot.primary;
      if (exerciseId === blockDefault) delete swaps[slot.id];
      else swaps[slot.id] = exerciseId;
    }
    await db.sessions.update(session.id!, { swaps });
  });
}

/** Grupiše redoslijed treninga u kartice (superset = uzastopni slotovi iste grupe). */
export function groupOrder(day: DayDef, order: string[]): SlotDef[][] {
  const groups: SlotDef[][] = [];
  for (const slotId of order) {
    const slot = day.slots.find((s) => s.id === slotId);
    if (!slot) continue;
    const last = groups[groups.length - 1];
    if (last && slot.group && last[0].group === slot.group) last.push(slot);
    else groups.push([slot]);
  }
  return groups;
}

/** Pomjera cijelu karticu (sa supersetom) na kraj treninga. */
export async function moveGroupToEnd(session: SessionRecord, slotIds: string[]): Promise<void> {
  const rest = session.order.filter((id) => !slotIds.includes(id));
  const moved = session.order.filter((id) => slotIds.includes(id));
  await db.sessions.update(session.id!, { order: [...rest, ...moved] });
}

/** Zadnji trening (bez deloada) u kojem je rađena ova vježba, osim trenutnog. */
export async function lastSetsFor(exerciseId: string, excludeSessionId?: number): Promise<SetRecord[]> {
  const all = await db.sets.where('[exerciseId+ts]').between([exerciseId, 0], [exerciseId, Infinity]).reverse().toArray();
  const candidates = all.filter((s) => !s.deload && s.sessionId !== excludeSessionId);
  if (candidates.length === 0) return [];
  const sid = candidates[0].sessionId;
  return candidates.filter((s) => s.sessionId === sid).sort((a, b) => a.setIndex - b.setIndex);
}

/** Zadnjih n treninga (bez deloada) sa ovom vježbom, najnoviji prvi. */
export async function lastSessionsFor(exerciseId: string, n: number, excludeSessionId?: number): Promise<SetRecord[][]> {
  const all = await db.sets.where('[exerciseId+ts]').between([exerciseId, 0], [exerciseId, Infinity]).reverse().toArray();
  const groups: SetRecord[][] = [];
  const seen = new Map<number, SetRecord[]>();
  for (const s of all) {
    if (s.deload || s.sessionId === excludeSessionId) continue;
    let g = seen.get(s.sessionId);
    if (!g) {
      if (groups.length >= n) break;
      g = [];
      seen.set(s.sessionId, g);
      groups.push(g);
    }
    g.push(s);
  }
  return groups.map((g) => g.sort((a, b) => a.setIndex - b.setIndex));
}

export async function logSet(set: Omit<SetRecord, 'id' | 'ts'>): Promise<number> {
  return db.sets.add({ ...set, ts: Date.now() });
}

export async function deleteSet(id: number): Promise<void> {
  await db.sets.delete(id);
}
