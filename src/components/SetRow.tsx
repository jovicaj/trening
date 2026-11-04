import { useState } from 'react';
import type { ExerciseDef, SetRecord } from '../types';
import { fmtNum, fmtWeight, parseNum } from '../lib/format';

const RIR_OPTIONS = [0, 1, 2, 3, 4, 5];

interface DoneProps {
  set: SetRecord;
  index: number;
  exercise: ExerciseDef;
  /** Prikazuje naziv vježbe ako je serija rađena na drugoj vježbi u istom slotu */
  otherName?: string;
  onUndo?: () => void;
}

export function DoneSetRow({ set, index, exercise, otherName, onUndo }: DoneProps) {
  let main: string;
  if (exercise.load === 'cardio') main = `${fmtNum(set.minutes ?? 0)} min`;
  else if (exercise.load === 'none' || set.weight === null) main = `${set.reps ?? 0} ponavljanja`;
  else main = `${fmtWeight(exercise, set.weight)} × ${set.reps ?? 0}`;

  return (
    <li className="set set--done">
      <span className="set__idx">{index + 1}</span>
      <span className="set__summary">
        <span className="set__main">{main}</span>
        {exercise.load !== 'cardio' && set.rir !== null && <span className="set__rir">RIR {set.rir}</span>}
        {set.amrap && <span className="tag">AMRAP</span>}
        {otherName && <span className="set__other">{otherName}</span>}
      </span>
      {onUndo && (
        <button className="set__undo" onClick={onUndo} aria-label={`Poništi seriju ${index + 1}`}>
          Poništi
        </button>
      )}
    </li>
  );
}

interface PendingProps {
  index: number;
  exercise: ExerciseDef;
  defaultWeight: number | null;
  defaultReps: number;
  defaultRir: number;
  defaultMinutes?: number;
  amrap: boolean;
  /** Sljedeća serija na redu dobija istaknuto dugme */
  next: boolean;
  onLog: (v: { weight: number | null; reps: number | null; rir: number | null; minutes: number | null }) => void;
}

/** Zaglavlje kolona iznad redova za unos */
export function SetHeader({ exercise }: { exercise: ExerciseDef }) {
  if (exercise.load === 'cardio') return null;
  return (
    <li className={`set set--header ${exercise.load === 'none' ? 'set--noweight' : ''}`} aria-hidden="true">
      <span />
      {exercise.load !== 'none' && <span>{exercise.load === 'added' ? '+kg' : 'kg'}</span>}
      <span>Pon.</span>
      <span>RIR</span>
      <span />
    </li>
  );
}

export function PendingSetRow(p: PendingProps) {
  const [weight, setWeight] = useState(p.defaultWeight !== null ? fmtNum(p.defaultWeight) : '');
  const [reps, setReps] = useState(String(p.defaultReps));
  const [rir, setRir] = useState(p.amrap ? 0 : p.defaultRir);
  const [minutes, setMinutes] = useState(String(p.defaultMinutes ?? ''));
  const [error, setError] = useState<string | null>(null);
  const load = p.exercise.load;

  const submit = () => {
    if (load === 'cardio') {
      const m = parseNum(minutes);
      if (m === null || m <= 0) return setError('Upiši minute');
      return p.onLog({ weight: null, reps: null, rir: null, minutes: m });
    }
    const r = parseNum(reps);
    if (r === null || r <= 0 || !Number.isInteger(r)) return setError('Upiši broj ponavljanja');
    let w: number | null = null;
    if (load !== 'none') {
      w = parseNum(weight);
      if (w === null || w < 0) return setError(load === 'added' ? 'Upiši teg (0 bez tega)' : 'Upiši kilažu');
    }
    setError(null);
    p.onLog({ weight: w, reps: r, rir, minutes: null });
  };

  if (load === 'cardio') {
    return (
      <li className={`set ${p.next ? 'set--next' : ''}`}>
        <span className="set__idx">{p.index + 1}</span>
        <label className="field field--wide">
          <input inputMode="numeric" value={minutes} onChange={(e) => { setMinutes(e.target.value); setError(null); }} aria-label="Minute" />
          <span className="field__unit">min</span>
        </label>
        <button className="set__log" onClick={submit} aria-label="Potvrdi">
          ✓
        </button>
        {error && <p className="set__error">{error}</p>}
      </li>
    );
  }

  return (
    <li className={`set ${p.amrap ? 'set--amrap' : ''} ${p.next ? 'set--next' : ''} ${load === 'none' ? 'set--noweight' : ''}`}>
      <span className="set__idx">{p.index + 1}</span>
      {load !== 'none' && (
        <label className="field">
          <input
            inputMode="decimal"
            value={weight}
            onChange={(e) => { setWeight(e.target.value); setError(null); }}
            aria-label={load === 'added' ? 'Dodatni teg u kg' : 'Kilaža u kg'}
            placeholder="–"
          />
        </label>
      )}
      <label className="field field--reps">
        <input inputMode="numeric" value={reps} onChange={(e) => { setReps(e.target.value); setError(null); }} aria-label="Ponavljanja" />
      </label>
      <label className="field field--rir">
        <select value={rir} onChange={(e) => setRir(Number(e.target.value))} aria-label="Ponavljanja u rezervi (RIR)">
          {RIR_OPTIONS.map((v) => (
            <option key={v} value={v}>
              {v}
              {v === 5 ? '+' : ''}
            </option>
          ))}
        </select>
      </label>
      <button className="set__log" onClick={submit} aria-label={`Potvrdi seriju ${p.index + 1}`}>
        ✓
      </button>
      {p.amrap && <p className="set__hint">Zadnja serija: maksimalan broj ponavljanja s dobrom tehnikom.</p>}
      {error && <p className="set__error">{error}</p>}
    </li>
  );
}
