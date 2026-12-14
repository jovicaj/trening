import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { BlockDef, SessionRecord, SetRecord, SlotDef } from '../types';
import { defaultReps, detectStall, goalReps, isAmrapWeek, suggestWeight, targetRir, targetSets, type Suggestion } from '../lib/progression';
import { deleteSet, lastSessionsFor, lastSetsFor, logSet, resolveExercise } from '../lib/session';
import { EQUIPMENT_LABEL, fmtNum, fmtReps, fmtWeight, seriesWord, weightUnitHint } from '../lib/format';
import { unlockAudio } from '../lib/timer';
import { DoneSetRow, PendingSetRow, SetHeader } from './SetRow';

interface Props {
  def: BlockDef;
  session: SessionRecord;
  slot: SlotDef;
  overrides: Record<string, string>;
  slotSets: SetRecord[];
  readOnly: boolean;
  onSwap: (slot: SlotDef) => void;
  onLogged: (slot: SlotDef) => void;
  /** Samo za pojedinačne vježbe; superset ima dugme na nivou grupe */
  onLater?: () => void;
}

const SOURCE_NOTE: Record<Suggestion['source'], string> = {
  history: '',
  start: 'Početna kilaža bloka',
  ratio: 'Procjena, provjeri prvom serijom',
  none: ''
};

export default function SlotView({ def, session, slot, overrides, slotSets, readOnly, onSwap, onLogged, onLater }: Props) {
  const week = session.week;
  const exId = resolveExercise(session, slot, overrides);
  const ex = def.exercises[exId];
  const isPrimary = exId === slot.primary;
  const alt = slot.alternatives.find((a) => a.id === exId);
  const rir = targetRir(slot, def, week);
  const nSets = targetSets(slot, def, week);
  const cardio = ex.load === 'cardio';

  const [bump, setBump] = useState<{ exId: string; weight: number } | null>(null);
  const history = useLiveQuery(async () => {
    const recent = await lastSessionsFor(exId, 3, session.id);
    const last = recent[0] ?? [];
    const primaryLast = !isPrimary && alt?.ratio ? await lastSetsFor(slot.primary, session.id) : [];
    return { last, recent, primaryLast };
  }, [exId, session.id, isPrimary, alt?.ratio, slot.primary]);

  if (!ex) return <p className="error">Vježba "{exId}" nije definisana u bloku.</p>;

  let suggestion: Suggestion = { weight: null, source: 'none' };
  if (history) {
    const primarySuggestion =
      !isPrimary && alt?.ratio
        ? suggestWeight({ slot, block: def, week, exercise: def.exercises[slot.primary], isPrimary: true, lastSets: history.primaryLast }).weight
        : null;
    suggestion = suggestWeight({
      slot,
      block: def,
      week,
      exercise: ex,
      isPrimary,
      ratio: alt?.ratio,
      lastSets: history.last,
      primarySuggestion
    });
  }

  const sortedDone = [...slotSets].sort((a, b) => a.setIndex - b.setIndex);
  const doneCount = sortedDone.length;
  const pendingCount = readOnly ? 0 : Math.max(0, nSets - doneCount);
  const lastLoggedHere = [...sortedDone].reverse().find((s) => s.exerciseId === exId && s.weight !== null);
  const bumpWeight = bump && bump.exId === exId ? bump.weight : null;
  const workingWeight = lastLoggedHere?.weight ?? bumpWeight ?? suggestion.weight;
  const showHistory = !readOnly && !cardio && history && history.last.length > 0;
  const lastLine = showHistory
    ? `Prošli put: ${
        ex.load === 'none' || history.last[0].weight === null ? '' : `${fmtWeight(ex, history.last[0].weight)} × `
      }${history.last.map((s) => s.reps ?? 0).join(', ')}`
    : null;
  const goal = showHistory && !session.deload ? goalReps(slot, history.last, workingWeight) : null;
  const stallWeight =
    !readOnly && !session.deload && history && doneCount === 0 && bumpWeight === null && !suggestion.progressed
      ? detectStall(slot, ex, history.recent)
      : null;
  const amrap = !session.deload && isAmrapWeek(slot, week);
  const unitHint = weightUnitHint(ex);

  const target = cardio
    ? `${fmtReps(slot.minutes!)} min`
    : `${nSets} ${seriesWord(nSets)} × ${fmtReps(slot.reps)}${ex.unilateral ? ` ${ex.unilateral}` : ''}, RIR ${rir}`;

  const log = async (v: { weight: number | null; reps: number | null; rir: number | null; minutes: number | null }, index: number) => {
    unlockAudio();
    await logSet({
      sessionId: session.id!,
      blockId: session.blockId,
      week,
      slotId: slot.id,
      exerciseId: exId,
      setIndex: doneCount,
      weight: v.weight,
      reps: v.reps,
      rir: v.rir,
      minutes: v.minutes,
      amrap: amrap && index === nSets - 1,
      swapped: !isPrimary,
      deload: session.deload
    });
    onLogged(slot);
  };

  return (
    <div className={`slot ${doneCount >= nSets ? 'is-complete' : ''}`}>
      <div className="slot__head">
        <h3 className="slot__name">{ex.name}</h3>
        {!readOnly && (
          <div className="slot__actions">
            {onLater && (
              <button className="chip" onClick={onLater}>
                Kasnije
              </button>
            )}
            {slot.alternatives.length > 0 && (
              <button className="chip" onClick={() => onSwap(slot)}>
                Zamijeni
              </button>
            )}
          </div>
        )}
      </div>

      <p className="slot__target">{target}</p>

      <div className="slot__tags">
        <span className="tag">{EQUIPMENT_LABEL[ex.equipment]}</span>
        {!isPrimary && <span className="tag tag--swap">Umjesto: {def.exercises[slot.primary].name}</span>}
        {session.deload && <span className="tag">Deload</span>}
      </div>

      {!cardio && ex.load !== 'none' && !readOnly && (
        <div className="suggest">
          {workingWeight !== null ? (
            <>
              <span className="suggest__weight">{fmtWeight(ex, workingWeight)}</span>
              <span className="suggest__note">
                {[unitHint, suggestion.progressed ? 'Povećanje u odnosu na prošli put' : SOURCE_NOTE[suggestion.source]]
                  .filter(Boolean)
                  .join('. ')}
              </span>
            </>
          ) : (
            <span className="suggest__note">
              Prvi put: odaberi kilažu s kojom ostaješ na RIR {rir}{unitHint ? ` (${unitHint})` : ''}.
            </span>
          )}
        </div>
      )}

      {(lastLine || goal) && (
        <p className="history">
          {lastLine}
          {goal ? `. Cilj danas: ${goal}${goal < slot.reps[1] ? '+' : ''} ponavljanja po seriji.` : ''}
        </p>
      )}

      {stallWeight !== null && (
        <div className="stall">
          <p>Tri treninga zaredom isti rezultat. Ako ti je lagano, povećaj kilažu.</p>
          <button className="chip" onClick={() => setBump({ exId, weight: stallWeight })}>
            Povećaj na {ex.load === 'added' ? '+' : ''}{fmtNum(stallWeight)} kg
          </button>
        </div>
      )}

      {(ex.cues?.length || slot.note) && (
        <details className="cues">
          <summary>Savjeti</summary>
          <ul>
            {ex.cues?.map((c) => <li key={c}>{c}</li>)}
            {slot.note && <li>{slot.note}</li>}
          </ul>
        </details>
      )}

      <ol className="sets">
        {sortedDone.map((s, i) => (
          <DoneSetRow
            key={s.id}
            set={s}
            index={i}
            exercise={def.exercises[s.exerciseId] ?? ex}
            otherName={s.exerciseId !== exId ? def.exercises[s.exerciseId]?.name : undefined}
            onUndo={readOnly ? undefined : () => deleteSet(s.id!)}
          />
        ))}
        {history && pendingCount > 0 && <SetHeader exercise={ex} />}
        {history &&
          Array.from({ length: pendingCount }, (_, k) => {
            const index = doneCount + k;
            const dReps = defaultReps(slot, history.last, index, workingWeight);
            const isAmrap = amrap && index === nSets - 1;
            return (
              <PendingSetRow
                key={`${exId}-${index}-${workingWeight}-${dReps}`}
                index={index}
                exercise={ex}
                defaultWeight={ex.load === 'added' ? workingWeight ?? 0 : workingWeight}
                defaultReps={dReps}
                defaultRir={rir}
                defaultMinutes={slot.minutes?.[0]}
                amrap={isAmrap}
                next={k === 0}
                onLog={(v) => log(v, index)}
              />
            );
          })}
      </ol>
    </div>
  );
}
