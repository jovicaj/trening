import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import type { BlockRecord, DayDef, SessionRecord } from '../types';
import { isDeload } from '../lib/progression';
import { openSession, setWeek } from '../lib/session';
import { fmtDate, WEEKDAY_SHORT } from '../lib/format';

interface Props {
  block: BlockRecord;
  onOpenSession: (sessionId: number) => void;
  onSettings: () => void;
}

type DayStatus = { kind: 'todo' } | { kind: 'in_progress' } | { kind: 'done'; at?: number };

function exerciseCount(n: number): string {
  const last = n % 10;
  const lastTwo = n % 100;
  if (last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)) return `${n} vježbe`;
  if (last === 1 && lastTwo !== 11) return `${n} vježba`;
  return `${n} vježbi`;
}

export default function Home({ block, onOpenSession, onSettings }: Props) {
  const def = block.def;
  const week = block.currentWeek;
  const sessions = useLiveQuery(() => db.sessions.where('blockId').equals(block.id).toArray(), [block.id], [] as SessionRecord[]);

  const statusOf = (dayId: string): DayStatus => {
    const forDay = sessions.filter((s) => s.week === week && s.dayId === dayId);
    if (forDay.some((s) => s.status === 'in_progress')) return { kind: 'in_progress' };
    const done = forDay.find((s) => s.status === 'done');
    return done ? { kind: 'done', at: done.finishedAt } : { kind: 'todo' };
  };

  const inProgress = sessions.find((s) => s.status === 'in_progress');
  const priorityDays = def.days.filter((d) => d.priority);
  const optionalDays = def.days.filter((d) => !d.priority);
  const allPriorityDone = priorityDays.every((d) => statusOf(d.id).kind === 'done');
  const deload = isDeload(def, week);
  const lastWeek = week === def.weeks;

  const open = async (dayId: string) => onOpenSession(await openSession(block, dayId));

  const renderDay = (day: DayDef) => {
    const st = statusOf(day.id);
    return (
      <li key={day.id}>
        <button className={`day plate-${day.color} ${st.kind === 'done' ? 'is-done' : ''}`} onClick={() => open(day.id)}>
          <span className="day__plate" aria-hidden="true" />
          <span className="day__body">
            <span className="day__title">
              {day.name}
              {day.weekday ? <span className="day__weekday">{WEEKDAY_SHORT[day.weekday]}</span> : null}
            </span>
            <span className="day__focus">{day.focus}</span>
            <span className="day__meta">
              {exerciseCount(day.slots.length)}, oko {day.minutes} min
            </span>
          </span>
          <span className="day__status">
            {st.kind === 'done' && <>Završeno{st.at ? <br /> : null}{st.at ? fmtDate(st.at) : ''}</>}
            {st.kind === 'in_progress' && 'U toku'}
          </span>
        </button>
      </li>
    );
  };

  return (
    <main className="page">
      <header className="home-head">
        <div className="home-head__row">
          <p className="muted">{def.name}</p>
          <button className="link" onClick={onSettings}>
            Podešavanja
          </button>
        </div>
        <h1 className="display">
          Sedmica {week}
          <span className="display__of"> od {def.weeks}</span>
        </h1>
        <ol className="weeks" aria-label="Sedmice bloka">
          {def.rirByWeek.map((_, i) => {
            const w = i + 1;
            const cls = [w < week ? 'past' : '', w === week ? 'current' : '', def.deloadWeek === w ? 'deload' : '']
              .filter(Boolean)
              .join(' ');
            return <li key={w} className={cls} title={def.deloadWeek === w ? 'Deload' : `Sedmica ${w}`} />;
          })}
        </ol>
        <p className="home-head__note">
          {deload
            ? 'Deload: pola serija i lakše kilaže. Odmori se za sljedeći blok.'
            : `Glavne vježbe ove sedmice: RIR ${def.rirByWeek[week - 1]}.${week === 1 ? ' Prva sedmica je kalibracija, upisuj iskren RIR.' : ''}`}
        </p>
      </header>

      {inProgress && (
        <button className="resume" onClick={() => onOpenSession(inProgress.id!)}>
          Nastavi trening: {def.days.find((d) => d.id === inProgress.dayId)?.name ?? inProgress.dayId}
          {inProgress.week !== week ? ` (sedmica ${inProgress.week})` : ''}
        </button>
      )}

      <section className="section">
        <h2 className="section__title">Ključni treninzi</h2>
        <ul className="days">{priorityDays.map(renderDay)}</ul>
      </section>

      {optionalDays.length > 0 && (
        <section className="section">
          <h2 className="section__title">Ako stigneš</h2>
          <ul className="days">{optionalDays.map(renderDay)}</ul>
        </section>
      )}

      {allPriorityDone && !lastWeek && (
        <button className="btn btn--primary btn--block" onClick={() => setWeek(block, week + 1)}>
          Pređi na sedmicu {week + 1}
        </button>
      )}
      {allPriorityDone && lastWeek && (
        <div className="callout">
          <p>Blok je završen. Izvezi podatke u podešavanjima i pošalji ih za sljedeći blok.</p>
          <button className="btn btn--primary" onClick={onSettings}>
            Otvori podešavanja
          </button>
        </div>
      )}
    </main>
  );
}
