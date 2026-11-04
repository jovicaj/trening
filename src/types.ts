// ---------- Definicija bloka (JSON koji se importuje) ----------

export type Equipment = 'barbell' | 'dumbbell' | 'machine' | 'cable' | 'bodyweight' | 'cardio';
export type Region = 'upper' | 'lower' | 'core' | 'cardio';

/**
 * Kako se vježba opterećuje:
 * - external: kilaža na šipki/mašini (za bučice: po bučici)
 * - added: dodatni teg uz tjelesnu težinu (zgibovi, propadanja)
 * - none: bez kilaže, samo ponavljanja
 * - cardio: minute
 */
export type LoadType = 'external' | 'added' | 'none' | 'cardio';

export interface ExerciseDef {
  name: string;
  equipment: Equipment;
  region: Region;
  load: LoadType;
  cues?: string[];
  /** Npr. "po nozi", "po strani" */
  unilateral?: string;
}

export interface Alternative {
  id: string;
  /** Okvirni odnos kilaže prema primarnoj vježbi slota (za prvu procjenu). */
  ratio?: number;
}

export type Progression = 'e1rm' | 'double';

export interface SlotDef {
  id: string;
  /** Slotovi sa istom grupom rade se kao superset. */
  group?: string;
  sets: number;
  /** [min, max]; za fiksan broj ponavljanja min = max */
  reps: [number, number];
  /** Broj ili "wave" (prati rirByWeek bloka) */
  rir: number | 'wave';
  rest: number;
  progression?: Progression;
  primary: string;
  alternatives: Alternative[];
  start?: { weight: number };
  /** Zadnja serija je AMRAP u sedmici amrapWeek */
  amrapWeek?: number;
  /** Za cardio slotove */
  minutes?: [number, number];
  note?: string;
}

export interface DayDef {
  id: string;
  name: string;
  focus: string;
  priority: boolean;
  /** 1 = ponedjeljak ... 7 = nedjelja (samo prijedlog) */
  weekday?: number;
  color: 'red' | 'blue' | 'yellow' | 'green' | 'gray';
  minutes: number;
  slots: SlotDef[];
}

export interface BlockDef {
  schemaVersion: 1;
  id: string;
  name: string;
  weeks: number;
  rirByWeek: number[];
  deloadWeek?: number;
  deload?: { setsFactor: number; loadFactor: number; rir: number };
  exercises: Record<string, ExerciseDef>;
  days: DayDef[];
  notes?: string;
}

// ---------- Podaci u bazi ----------

export interface BlockRecord {
  id: string;
  name: string;
  def: BlockDef;
  status: 'active' | 'done';
  currentWeek: number;
  importedAt: number;
}

export interface SessionRecord {
  id?: number;
  blockId: string;
  week: number;
  dayId: string;
  status: 'in_progress' | 'done';
  startedAt: number;
  finishedAt?: number;
  /** Redoslijed slotova u ovom treningu */
  order: string[];
  /** Zamjene samo za ovaj trening: slotId -> exerciseId */
  swaps: Record<string, string>;
  deload: boolean;
}

export interface SetRecord {
  id?: number;
  sessionId: number;
  blockId: string;
  week: number;
  slotId: string;
  exerciseId: string;
  setIndex: number;
  weight: number | null;
  reps: number | null;
  rir: number | null;
  minutes?: number | null;
  amrap: boolean;
  swapped: boolean;
  deload: boolean;
  ts: number;
}

/** Zamjena do kraja bloka */
export interface OverrideRecord {
  blockId: string;
  slotId: string;
  exerciseId: string;
}

export interface MetaRecord {
  key: string;
  value: unknown;
}
