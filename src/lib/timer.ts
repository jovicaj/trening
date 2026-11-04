import { useCallback, useEffect, useState } from 'react';

const KEY = 'trening.rest';

interface RestState {
  endsAt: number | null;
  total: number;
}

function load(): RestState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as RestState;
  } catch {
    /* ignore */
  }
  return { endsAt: null, total: 0 };
}

function save(s: RestState) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}

let audioCtx: AudioContext | null = null;

/** iOS dozvoljava zvuk tek nakon dodira; poziva se na potvrdu serije. */
export function unlockAudio() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') void audioCtx.resume();
  } catch {
    /* ignore */
  }
}

function beep() {
  if (!audioCtx || audioCtx.state !== 'running') return;
  const t0 = audioCtx.currentTime;
  [0, 0.22, 0.44].forEach((offset, i) => {
    const osc = audioCtx!.createOscillator();
    const gain = audioCtx!.createGain();
    osc.frequency.value = i === 2 ? 1320 : 880;
    gain.gain.setValueAtTime(0.0001, t0 + offset);
    gain.gain.exponentialRampToValueAtTime(0.3, t0 + offset + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + offset + 0.16);
    osc.connect(gain).connect(audioCtx!.destination);
    osc.start(t0 + offset);
    osc.stop(t0 + offset + 0.18);
  });
}

export interface RestTimer {
  running: boolean;
  remaining: number;
  total: number;
  justFinished: boolean;
  start: (seconds: number) => void;
  add: (seconds: number) => void;
  stop: () => void;
}

/**
 * Tajmer pamti trenutak završetka, ne odbrojava sekunde, pa je tačan
 * i nakon zaključavanja ekrana ili prebacivanja u drugu aplikaciju.
 */
export function useRestTimer(soundOn: boolean): RestTimer {
  const [state, setState] = useState<RestState>(load);
  const [now, setNow] = useState(() => Date.now());
  const [finishedAt, setFinishedAt] = useState<number | null>(null);

  const update = useCallback((s: RestState) => {
    setState(s);
    save(s);
  }, []);

  const active = state.endsAt !== null || (finishedAt !== null && now - finishedAt < 5000);

  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    const onVisible = () => setNow(Date.now());
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [active]);

  useEffect(() => {
    if (state.endsAt !== null && now >= state.endsAt) {
      // Zvuk samo ako je app bila otvorena u trenutku završetka
      if (soundOn && now - state.endsAt < 2000) beep();
      setFinishedAt(now - state.endsAt < 60000 ? now : null);
      update({ endsAt: null, total: 0 });
    }
  }, [now, state.endsAt, soundOn, update]);

  const start = useCallback(
    (seconds: number) => {
      if (seconds <= 0) return;
      setFinishedAt(null);
      setNow(Date.now());
      update({ endsAt: Date.now() + seconds * 1000, total: seconds });
    },
    [update]
  );

  const add = useCallback(
    (seconds: number) => {
      setState((s) => {
        if (s.endsAt === null) return s;
        const endsAt = Math.max(Date.now() + 1000, s.endsAt + seconds * 1000);
        const next = { endsAt, total: Math.max(1, s.total + seconds) };
        save(next);
        return next;
      });
      setNow(Date.now());
    },
    []
  );

  const stop = useCallback(() => {
    setFinishedAt(null);
    update({ endsAt: null, total: 0 });
  }, [update]);

  const remaining = state.endsAt ? Math.max(0, Math.ceil((state.endsAt - now) / 1000)) : 0;

  return {
    running: state.endsAt !== null,
    remaining,
    total: state.total,
    justFinished: state.endsAt === null && finishedAt !== null && now - finishedAt < 5000,
    start,
    add,
    stop
  };
}
