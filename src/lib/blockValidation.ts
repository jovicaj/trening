import type { BlockDef } from '../types';

const EQUIPMENT = ['barbell', 'dumbbell', 'machine', 'cable', 'bodyweight', 'cardio'];
const LOADS = ['external', 'added', 'none', 'cardio'];
const COLORS = ['red', 'blue', 'yellow', 'green', 'gray'];

/** Vraća listu grešaka; prazna lista znači da je blok ispravan. */
export function validateBlock(input: unknown): string[] {
  const errors: string[] = [];
  const b = input as Partial<BlockDef>;
  if (!b || typeof b !== 'object') return ['Fajl nije JSON objekat.'];
  if (b.schemaVersion !== 1) errors.push('schemaVersion mora biti 1.');
  if (!b.id || typeof b.id !== 'string') errors.push('Nedostaje id bloka.');
  if (!b.name) errors.push('Nedostaje naziv bloka.');
  if (!Number.isInteger(b.weeks) || (b.weeks ?? 0) < 1) errors.push('weeks mora biti cijeli broj ≥ 1.');
  if (!Array.isArray(b.rirByWeek) || b.rirByWeek.length !== b.weeks) {
    errors.push('rirByWeek mora imati po jednu vrijednost za svaku sedmicu.');
  }
  if (b.deloadWeek !== undefined && (b.deloadWeek < 1 || b.deloadWeek > (b.weeks ?? 0))) {
    errors.push('deloadWeek je izvan trajanja bloka.');
  }
  if (b.deloadWeek !== undefined && !b.deload) errors.push('deloadWeek je postavljen, ali nedostaju deload parametri.');

  const exercises = b.exercises ?? {};
  for (const [id, ex] of Object.entries(exercises)) {
    if (!ex.name) errors.push(`Vježba ${id}: nedostaje naziv.`);
    if (!EQUIPMENT.includes(ex.equipment)) errors.push(`Vježba ${id}: nepoznata oprema "${ex.equipment}".`);
    if (!LOADS.includes(ex.load)) errors.push(`Vježba ${id}: nepoznat tip opterećenja "${ex.load}".`);
  }

  if (!Array.isArray(b.days) || b.days.length === 0) {
    errors.push('Blok nema nijedan dan.');
    return errors;
  }

  const dayIds = new Set<string>();
  const slotIds = new Set<string>();
  for (const day of b.days) {
    if (dayIds.has(day.id)) errors.push(`Dan ${day.id} se ponavlja.`);
    dayIds.add(day.id);
    if (!COLORS.includes(day.color)) errors.push(`Dan ${day.id}: nepoznata boja "${day.color}".`);
    if (!Array.isArray(day.slots) || day.slots.length === 0) errors.push(`Dan ${day.id} nema vježbi.`);
    for (const slot of day.slots ?? []) {
      const where = `Slot ${slot.id}`;
      if (slotIds.has(slot.id)) errors.push(`${where} se ponavlja (id slota mora biti jedinstven u bloku).`);
      slotIds.add(slot.id);
      if (!exercises[slot.primary]) errors.push(`${where}: primarna vježba "${slot.primary}" nije definisana.`);
      for (const alt of slot.alternatives ?? []) {
        if (!exercises[alt.id]) errors.push(`${where}: alternativa "${alt.id}" nije definisana.`);
        if (alt.id === slot.primary) errors.push(`${where}: alternativa je ista kao primarna vježba.`);
      }
      if (!Number.isInteger(slot.sets) || slot.sets < 1) errors.push(`${where}: broj serija mora biti ≥ 1.`);
      if (!Array.isArray(slot.reps) || slot.reps.length !== 2 || slot.reps[0] > slot.reps[1]) {
        errors.push(`${where}: reps mora biti [min, max].`);
      }
      if (slot.rir !== 'wave' && typeof slot.rir !== 'number') errors.push(`${where}: rir mora biti broj ili "wave".`);
      const primary = exercises[slot.primary];
      if (primary?.load === 'cardio' && !slot.minutes) errors.push(`${where}: cardio slot treba "minutes".`);
    }
  }
  return errors;
}

export function assertBlock(input: unknown): BlockDef {
  const errors = validateBlock(input);
  if (errors.length) throw new Error(errors.join('\n'));
  return input as BlockDef;
}
