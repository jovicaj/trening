import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { getMeta, requestPersistentStorage } from './db';
import { ensureSeed, getActiveBlock } from './lib/session';
import { useRestTimer } from './lib/timer';
import Home from './components/Home';
import Workout from './components/Workout';
import Settings from './components/Settings';

type View = { name: 'home' } | { name: 'workout'; sessionId: number } | { name: 'settings' };

export default function App() {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<View>({ name: 'home' });
  const soundOn = useLiveQuery(() => getMeta('soundOn', true), [], true);
  const timer = useRestTimer(soundOn);
  const block = useLiveQuery(() => getActiveBlock(), [ready]);

  useEffect(() => {
    ensureSeed()
      .then(() => setReady(true))
      .catch((e: Error) => setError(e.message));
    void requestPersistentStorage();
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [view]);

  if (error) {
    return (
      <main className="page">
        <p className="error">Aplikacija nije mogla učitati podatke: {error}</p>
      </main>
    );
  }
  if (!ready || block === undefined) return <main className="page" aria-busy="true" />;

  if (!block) {
    return (
      <main className="page">
        <h1 className="display">Nema aktivnog bloka</h1>
        <p className="muted">Uvezi novi blok u podešavanjima da nastaviš.</p>
        <Settings block={null} onBack={() => setView({ name: 'home' })} />
      </main>
    );
  }

  switch (view.name) {
    case 'workout':
      return <Workout sessionId={view.sessionId} block={block} timer={timer} onBack={() => setView({ name: 'home' })} />;
    case 'settings':
      return <Settings block={block} onBack={() => setView({ name: 'home' })} />;
    default:
      return (
        <Home
          block={block}
          onOpenSession={(sessionId) => setView({ name: 'workout', sessionId })}
          onSettings={() => setView({ name: 'settings' })}
        />
      );
  }
}
