import { describe, expect, it } from 'vitest';
import block from '../data/block-01.json';
import type { BlockDef } from '../types';
import { validateBlock } from './blockValidation';
import { e1rm, suggestWeight, targetRir, targetSets, weightForReps } from './progression';

const def = block as unknown as BlockDef;
const day = (id: string) => def.days.find((d) => d.id === id)!;
const slot = (dayId: string, slotId: string) => day(dayId).slots.find((s) => s.id === slotId)!;

describe('blok 1', () => {
  it('prolazi validaciju', () => {
    expect(validateBlock(def)).toEqual([]);
  });

  it('svaki prioritetni dan ima 6–7 vježbi', () => {
    for (const d of def.days.filter((x) => x.priority)) {
      expect(d.slots.length).toBeGreaterThanOrEqual(6);
      expect(d.slots.length).toBeLessThanOrEqual(7);
    }
  });
});

describe('RIR i deload', () => {
  it('wave slot prati rirByWeek', () => {
    const s = slot('A', 'A1');
    expect([1, 2, 3, 4, 5].map((w) => targetRir(s, def, w))).toEqual([3, 2, 2, 1, 1]);
  });

  it('deload sedmica: pola serija, RIR 4', () => {
    const s = slot('A', 'A1');
    expect(targetSets(s, def, 6)).toBe(2);
    expect(targetRir(s, def, 6)).toBe(4);
  });
});

describe('e1RM progresija (čučanj)', () => {
  const s = slot('A', 'A1');
  const exercise = def.exercises.back_squat;

  it('prva sedmica koristi početnu kilažu', () => {
    const r = suggestWeight({ slot: s, block: def, week: 1, exercise, isPrimary: true, lastSets: [] });
    expect(r).toEqual({ weight: 77.5, source: 'start' });
  });

  it('nakon 77,5 × 5 @RIR3 predlaže 80 kg za RIR 2', () => {
    const lastSets = Array.from({ length: 4 }, () => ({ weight: 77.5, reps: 5, rir: 3 }));
    const r = suggestWeight({ slot: s, block: def, week: 2, exercise, isPrimary: true, lastSets });
    expect(r.weight).toBe(80);
  });

  it('lakša serija od očekivane (RIR 5) diže prijedlog', () => {
    const lastSets = [{ weight: 77.5, reps: 5, rir: 5 }];
    const r = suggestWeight({ slot: s, block: def, week: 2, exercise, isPrimary: true, lastSets });
    expect(r.weight).toBe(85);
  });

  it('e1rm i weightForReps su inverzni', () => {
    expect(weightForReps(e1rm(100, 5, 2), 5, 2)).toBeCloseTo(100);
  });
});

describe('dvostruka progresija', () => {
  const s = slot('A', 'A2'); // bench 3 × 8–10
  const exercise = def.exercises.bench_press;

  it('sve serije na vrhu raspona: +2,5 kg', () => {
    const lastSets = Array.from({ length: 3 }, () => ({ weight: 60, reps: 10, rir: 2 }));
    const r = suggestWeight({ slot: s, block: def, week: 2, exercise, isPrimary: true, lastSets });
    expect(r).toEqual({ weight: 62.5, source: 'history', progressed: true });
  });

  it('nije dostignut vrh: ista kilaža', () => {
    const lastSets = [10, 9, 8].map((reps) => ({ weight: 60, reps, rir: 2 }));
    const r = suggestWeight({ slot: s, block: def, week: 2, exercise, isPrimary: true, lastSets });
    expect(r.weight).toBe(60);
  });

  it('noge napreduju po 5 kg', () => {
    const rdl = slot('C', 'C3');
    const lastSets = Array.from({ length: 3 }, () => ({ weight: 70, reps: 10, rir: 2 }));
    const r = suggestWeight({ slot: rdl, block: def, week: 2, exercise: def.exercises.rdl, isPrimary: true, lastSets });
    expect(r.weight).toBe(75);
  });

  it('deload smanjuje kilažu za 10%', () => {
    const lastSets = Array.from({ length: 3 }, () => ({ weight: 60, reps: 9, rir: 2 }));
    const r = suggestWeight({ slot: s, block: def, week: 6, exercise, isPrimary: true, lastSets });
    expect(r.weight).toBe(55);
  });
});

describe('zamjena vježbe', () => {
  it('bučice dobijaju procjenu preko ratio od primarne vježbe', () => {
    const s = slot('A', 'A2');
    const r = suggestWeight({
      slot: s,
      block: def,
      week: 1,
      exercise: def.exercises.db_bench_press,
      isPrimary: false,
      ratio: 0.38,
      lastSets: [],
      primarySuggestion: 60
    });
    expect(r).toEqual({ weight: 22, source: 'ratio' });
  });

  it('alternativa bez istorije i bez ratio traži kalibraciju', () => {
    const s = slot('A', 'A1');
    const r = suggestWeight({ slot: s, block: def, week: 1, exercise: def.exercises.hack_squat, isPrimary: false, lastSets: [] });
    expect(r).toEqual({ weight: null, source: 'none' });
  });
});

describe('cilj i stagnacija', () => {
  const curl = slot('A', 'A6'); // leg curl 3 × 10–15
  const ex = def.exercises.seated_leg_curl;
  const same = Array.from({ length: 3 }, () => ({ weight: 80, reps: 10, rir: 1 }));

  it('cilj je +1 ponavljanje na istoj kilaži', async () => {
    const { goalReps } = await import('./progression');
    expect(goalReps(curl, same, 80)).toBe(11);
    expect(goalReps(curl, same, 85)).toBeNull();
  });

  it('tri ista treninga predlažu povećanje', async () => {
    const { detectStall } = await import('./progression');
    expect(detectStall(curl, ex, [same, same, same])).toBe(85);
    expect(detectStall(curl, ex, [same, same])).toBeNull();
    const better = [{ weight: 80, reps: 12, rir: 1 }, ...same.slice(1)];
    expect(detectStall(curl, ex, [better, same, same])).toBeNull();
  });

  it('glavne vježbe (e1rm) nemaju upozorenje', async () => {
    const { detectStall } = await import('./progression');
    const sq = Array.from({ length: 4 }, () => ({ weight: 80, reps: 5, rir: 1 }));
    expect(detectStall(slot('A', 'A1'), def.exercises.back_squat, [sq, sq, sq])).toBeNull();
  });
});
