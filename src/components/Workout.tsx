import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import type { BlockRecord, SetRecord, SlotDef } from '../types';
import type { RestTimer } from '../lib/timer';
import { targetSets } from '../lib/progression';
import {
  discardSession,
  findDay,
  finishSession,
  getOverrides,
  groupOrder,
  moveGroupToEnd,
  reopenSession,
  resolveExercise,
  swapExercise
} from '../lib/session';
import SlotView from './SlotView';
import SwapSheet from './SwapSheet';
import RestTimerBar from './RestTimerBar';

interface Props {
  sessionId: number;
  block: BlockRecord;
  timer: RestTimer;
  onBack: () => void;
}

function useMinutesSince(start: number | undefined): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 15000);
    return () => window.clearInterval(id);
  }, []);
  return start ? Math.max(0, Math.floor((now - start) / 60000)) : 0;
}

export default function Workout({ sessionId, block, timer, onBack }: Props) {
  const session = useLiveQuery(() => db.sessions.get(sessionId), [sessionId]);
  const sessionBlock = useLiveQuery(
    async () => (session ? (await db.blocks.get(session.blockId)) ?? null : null),
    [session?.blockId]
  );
  const overrides = useLiveQuery(
    () => (session ? getOverrides(session.blockId) : Promise.resolve({} as Record<string, string>)),
    [session?.blockId],
    {} as Record<string, string>
  );
  const sets = useLiveQuery(() => db.sets.where('sessionId').equals(sessionId).toArray(), [sessionId], [] as SetRecord[]);
  const [swapSlot, setSwapSlot] = useState<SlotDef | null>(null);
  const minutes = useMinutesSince(session?.startedAt);

  if (session === undefined || sessionBlock === undefined) return <main className="page" aria-busy="true" />;
  if (!session || !sessionBlock) {
    return (
      <main className="page">
        <p className="error">Trening nije pronađen.</p>
        <button className="btn" onClick={onBack}>
          Nazad
        </button>
      </main>
    );
  }

  const def = sessionBlock.def ?? block.def;
  const day = findDay(def, session.dayId);
  const groups = groupOrder(day, session.order);
  const readOnly = session.status === 'done';
  const setsBySlot = (slotId: string) => sets.filter((s) => s.slotId === slotId);
  const totalTarget = day.slots.reduce((n, s) => n + targetSets(s, def, session.week), 0);
  const totalDone = day.slots.reduce((n, s) => n + Math.min(setsBySlot(s.id).length, targetSets(s, def, session.week)), 0);

  const onLogged = (slot: SlotDef) => {
    // Nakon zadnje serije cijelog treninga nema odmora
    if (totalDone + 1 >= totalTarget) timer.stop();
    else timer.start(slot.rest);
  };

  const finish = async () => {
    if (totalDone < totalTarget && !window.confirm(`Upisano je ${totalDone} od ${totalTarget} serija. Završiti trening?`)) return;
    await finishSession(session.id!);
    timer.stop();
    onBack();
  };

  const discard = async () => {
    if (!window.confirm('Odbaciti ovaj trening? Nema upisanih serija.')) return;
    await discardSession(session.id!);
    timer.stop();
    onBack();
  };

  return (
    <main className={`page page--workout plate-${day.color}`}>
      <header className="wk-head">
        <button className="link" onClick={onBack}>
          Nazad
        </button>
        <div className="wk-head__title">
          <h1>
            {day.name}: {day.focus}
          </h1>
          <p className="muted">
            Sedmica {session.week}
            {readOnly ? ', završeno' : `, ${minutes} min`}
            {', '}
            {totalDone}/{totalTarget} serija
          </p>
        </div>
      </header>

      {groups.map((group, gi) => {
        const ids = group.map((s) => s.id);
        const groupDone = group.every((s) => setsBySlot(s.id).length >= targetSets(s, def, session.week));
        const isLast = gi === groups.length - 1;
        return (
          <section key={ids.join('-')} className={`group ${group.length > 1 ? 'group--superset' : ''} ${groupDone ? 'is-complete' : ''}`}>
            {group.length > 1 && (
              <div className="group__bar">
                <span className="group__label">Superset, radi naizmjenično</span>
                {!readOnly && !groupDone && !isLast && (
                  <button className="chip" onClick={() => moveGroupToEnd(session, ids)}>
                    Kasnije
                  </button>
                )}
              </div>
            )}
            {group.map((slot) => (
              <SlotView
                key={slot.id}
                def={def}
                session={session}
                slot={slot}
                overrides={overrides}
                slotSets={setsBySlot(slot.id)}
                readOnly={readOnly}
                onSwap={setSwapSlot}
                onLogged={onLogged}
                onLater={group.length === 1 && !readOnly && !groupDone && !isLast ? () => moveGroupToEnd(session, ids) : undefined}
              />
            ))}
          </section>
        );
      })}

      <footer className="wk-foot">
        {readOnly ? (
          <button className="btn btn--block" onClick={() => reopenSession(session.id!)}>
            Uredi trening
          </button>
        ) : (
          <>
            <button className="btn btn--primary btn--block" onClick={finish}>
              Završi trening
            </button>
            {sets.length === 0 && (
              <button className="btn btn--ghost btn--block" onClick={discard}>
                Odbaci trening
              </button>
            )}
          </>
        )}
      </footer>

      {!readOnly && <RestTimerBar timer={timer} />}

      {swapSlot && (
        <SwapSheet
          def={def}
          slot={swapSlot}
          currentId={resolveExercise(session, swapSlot, overrides)}
          onClose={() => setSwapSlot(null)}
          onPick={async (exId, scope) => {
            await swapExercise(session, swapSlot, exId, scope);
            setSwapSlot(null);
          }}
        />
      )}
    </main>
  );
}
