import type { RestTimer } from '../lib/timer';
import { fmtClock } from '../lib/format';

export default function RestTimerBar({ timer }: { timer: RestTimer }) {
  if (!timer.running && !timer.justFinished) return null;
  const progress = timer.running && timer.total > 0 ? 1 - timer.remaining / timer.total : 1;

  return (
    <div className={`rest ${timer.justFinished ? 'rest--done' : ''}`} role="timer" aria-live="polite">
      <div className="rest__track" aria-hidden="true">
        <div className="rest__fill" style={{ transform: `scaleX(${progress})` }} />
      </div>
      <div className="rest__row">
        {timer.running ? (
          <>
            <span className="rest__label">Odmor</span>
            <span className="rest__clock">{fmtClock(timer.remaining)}</span>
            <button className="chip" onClick={() => timer.add(-15)}>
              −15
            </button>
            <button className="chip" onClick={() => timer.add(15)}>
              +15
            </button>
            <button className="chip" onClick={timer.stop}>
              Preskoči
            </button>
          </>
        ) : (
          <>
            <span className="rest__clock rest__clock--go">Sljedeća serija</span>
            <button className="chip" onClick={timer.stop}>
              Zatvori
            </button>
          </>
        )}
      </div>
    </div>
  );
}
