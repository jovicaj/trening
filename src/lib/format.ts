import type { Equipment, ExerciseDef } from '../types';

export function fmtNum(n: number): string {
  const rounded = Math.round(n * 100) / 100;
  return String(rounded).replace('.', ',');
}

export function fmtWeight(ex: ExerciseDef, w: number): string {
  if (ex.load === 'added') return w === 0 ? 'bez tega' : `+${fmtNum(w)} kg`;
  return `${fmtNum(w)} kg`;
}

export function weightUnitHint(ex: ExerciseDef): string | null {
  if (ex.equipment === 'dumbbell' && ex.load === 'external') return 'po bučici';
  if (ex.load === 'added') return 'dodatni teg';
  return null;
}

export function fmtClock(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

export function fmtDate(ts: number): string {
  const d = new Date(ts);
  return `${d.getDate()}.${d.getMonth() + 1}.`;
}

export function fmtReps([min, max]: [number, number]): string {
  return min === max ? `${min}` : `${min}–${max}`;
}

export function seriesWord(n: number): string {
  const lastTwo = n % 100;
  const last = n % 10;
  if (last === 1 && lastTwo !== 11) return 'serija';
  if (last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)) return 'serije';
  return 'serija';
}

export const EQUIPMENT_LABEL: Record<Equipment, string> = {
  barbell: 'Šipka',
  dumbbell: 'Bučice',
  machine: 'Mašina',
  cable: 'Sajla',
  bodyweight: 'Tijelo',
  cardio: 'Kardio'
};

export const WEEKDAY_SHORT = ['', 'Pon', 'Uto', 'Sri', 'Čet', 'Pet', 'Sub', 'Ned'];

/** Parsira unos sa zarezom ili tačkom ("77,5" ili "77.5"). */
export function parseNum(input: string): number | null {
  const v = input.trim().replace(',', '.');
  if (v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
