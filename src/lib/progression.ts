import type { BlockDef, Equipment, ExerciseDef, SlotDef } from '../types';

/**
 * Korak zaokruživanja kilaže po opremi. Prilagodi svojoj teretani
 * (npr. ako bučice idu po 2,5 kg, promijeni dumbbell na 2.5).
 */
export const WEIGHT_STEP: Record<Equipment, number> = {
  barbell: 2.5,
  dumbbell: 2,
  machine: 2.5,
  cable: 2.5,
  bodyweight: 2.5,
  cardio: 1
};

export interface HistorySet {
  weight: number | null;
  reps: number | null;
  rir: number | null;
}

export type SuggestionSource = 'history' | 'start' | 'ratio' | 'none';

export interface Suggestion {
  weight: number | null;
  source: SuggestionSource;
  /** Da li je u prošlom treningu dostignut vrh raspona (double progression) */
  progressed?: boolean;
}

export function isDeload(block: BlockDef, week: number): boolean {
  return block.deloadWeek === week && !!block.deload;
}

export function targetRir(slot: SlotDef, block: BlockDef, week: number): number {
  if (isDeload(block, week)) return block.deload!.rir;
  if (slot.rir === 'wave') return block.rirByWeek[Math.min(week, block.rirByWeek.length) - 1];
  return slot.rir;
}

export function targetSets(slot: SlotDef, block: BlockDef, week: number): number {
  if (isDeload(block, week)) return Math.max(1, Math.ceil(slot.sets * block.deload!.setsFactor));
  return slot.sets;
}

export function isAmrapWeek(slot: SlotDef, week: number): boolean {
  return slot.amrapWeek === week;
}

export function roundTo(weight: number, step: number): number {
  const r = Math.round(weight / step) * step;
  return Math.round(r * 100) / 100;
}

/** Procijenjeni maksimum (Epley, uz ponavljanja u rezervi). */
export function e1rm(weight: number, reps: number, rir: number): number {
  return weight * (1 + (reps + rir) / 30);
}

export function weightForReps(max: number, reps: number, rir: number): number {
  return max / (1 + (reps + rir) / 30);
}

export function increment(ex: ExerciseDef): number {
  if (ex.equipment === 'dumbbell') return WEIGHT_STEP.dumbbell;
  return ex.region === 'lower' ? 5 : 2.5;
}

export interface SuggestParams {
  slot: SlotDef;
  block: BlockDef;
  week: number;
  exercise: ExerciseDef;
  isPrimary: boolean;
  /** Ratio alternative u odnosu na primarnu vježbu (ako postoji) */
  ratio?: number;
  /** Serije ove vježbe iz zadnjeg treninga koji nije bio deload */
  lastSets: HistorySet[];
  /** Prijedlog za primarnu vježbu slota (za procjenu alternative preko ratio) */
  primarySuggestion?: number | null;
}

/** Prijedlog kilaže bez deload korekcije. */
function baseSuggestion(p: SuggestParams): Suggestion {
  const { slot, exercise, lastSets } = p;
  const step = WEIGHT_STEP[exercise.equipment];
  const rir = targetRir(slot, p.block, p.week);
  const valid = lastSets.filter((s) => s.weight !== null && s.reps !== null && s.reps > 0);

  if (valid.length > 0) {
    if ((slot.progression ?? 'double') === 'e1rm' && exercise.load === 'external') {
      const best = Math.max(...valid.map((s) => e1rm(s.weight!, s.reps!, s.rir ?? rir)));
      return { weight: roundTo(weightForReps(best, slot.reps[0], rir), step), source: 'history' };
    }
    // Dvostruka progresija: radna kilaža = kilaža prve serije
    const top = valid[0].weight!;
    const atTop = valid.filter((s) => s.weight === top);
    const completed = atTop.length >= slot.sets && atTop.every((s) => s.reps! >= slot.reps[1]);
    if (completed) {
      return { weight: roundTo(top + increment(exercise), step), source: 'history', progressed: true };
    }
    return { weight: top, source: 'history' };
  }

  if (p.isPrimary && slot.start) return { weight: slot.start.weight, source: 'start' };
  if (!p.isPrimary && p.ratio && p.primarySuggestion) {
    return { weight: roundTo(p.primarySuggestion * p.ratio, step), source: 'ratio' };
  }
  return { weight: null, source: 'none' };
}

export function suggestWeight(p: SuggestParams): Suggestion {
  if (p.exercise.load === 'none' || p.exercise.load === 'cardio') return { weight: null, source: 'none' };
  const base = baseSuggestion(p);
  // 'ratio' se računa iz prijedloga primarne vježbe, koji već sadrži deload korekciju
  if (base.weight === null || base.source === 'ratio' || !isDeload(p.block, p.week)) return base;
  // e1rm već uračunava deload kroz viši RIR; dvostruka progresija dobija smanjenje kilaže
  if ((p.slot.progression ?? 'double') === 'e1rm' && base.source === 'history') return base;
  const step = WEIGHT_STEP[p.exercise.equipment];
  return { ...base, weight: roundTo(base.weight * p.block.deload!.loadFactor, step), progressed: false };
}

/** Ponavljanja za predpopunjavanje reda serije. */
export function defaultReps(slot: SlotDef, lastSets: HistorySet[], setIndex: number, weight: number | null): number {
  const prev = lastSets[setIndex];
  if (prev && prev.reps && prev.weight === weight && slot.reps[0] !== slot.reps[1]) {
    return Math.min(Math.max(prev.reps, slot.reps[0]), slot.reps[1]);
  }
  return slot.reps[0];
}

/** Cilj ponavljanja za danas: jedno više nego prošli put na istoj kilaži (do vrha raspona). */
export function goalReps(slot: SlotDef, lastSets: HistorySet[], weight: number | null): number | null {
  if (slot.reps[0] === slot.reps[1]) return null;
  const same = lastSets.filter((s) => s.reps && s.weight === weight);
  if (same.length === 0) return null;
  const minReps = Math.min(...same.map((s) => s.reps!));
  return Math.min(minReps + 1, slot.reps[1]);
}

/**
 * Stagnacija: zadnja 3 treninga na istoj kilaži bez napretka u ponavljanjima.
 * Vraća predloženu veću kilažu ili null.
 */
export function detectStall(slot: SlotDef, exercise: ExerciseDef, sessions: HistorySet[][]): number | null {
  if ((slot.progression ?? 'double') !== 'double') return null;
  if (exercise.load !== 'external' && exercise.load !== 'added') return null;
  const recent = sessions.slice(0, 3);
  if (recent.length < 3) return null;
  const tops = recent.map((ss) => ss.find((s) => s.weight !== null && s.reps)?.weight ?? null);
  if (tops.some((w) => w === null) || new Set(tops).size !== 1) return null;
  const w = tops[0]!;
  const total = (ss: HistorySet[]) => ss.filter((s) => s.weight === w).reduce((n, s) => n + (s.reps ?? 0), 0);
  if (total(recent[0]) > total(recent[2])) return null;
  return roundTo(w + increment(exercise), WEIGHT_STEP[exercise.equipment]);
}
