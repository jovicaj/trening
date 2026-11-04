import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { getMeta, setMeta } from '../db';
import type { BlockRecord } from '../types';
import { exportBackup, importFile } from '../lib/backup';
import { setWeek } from '../lib/session';
import { fmtDate } from '../lib/format';

interface Props {
  block: BlockRecord | null;
  onBack: () => void;
}

export default function Settings({ block, onBack }: Props) {
  const soundOn = useLiveQuery(() => getMeta('soundOn', true), [], true);
  const lastBackupAt = useLiveQuery(() => getMeta<number | null>('lastBackupAt', null), [], null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersisted).catch(() => setPersisted(null));
  }, []);

  const onExport = async () => {
    setMessage(null);
    try {
      const r = await exportBackup();
      if (r !== 'cancelled') setMessage({ ok: true, text: 'Podaci su izvezeni.' });
    } catch (e) {
      setMessage({ ok: false, text: `Izvoz nije uspio: ${(e as Error).message}` });
    }
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setMessage(null);
    try {
      const text = await file.text();
      const isBackup = text.includes('"trening-backup"');
      if (isBackup && !window.confirm('Vraćanje backupa briše sve trenutne podatke na ovom telefonu i zamjenjuje ih backupom. Nastaviti?')) return;
      if (!isBackup && block && !window.confirm(`Novi blok zamjenjuje "${block.name}" kao aktivni. Istorija ostaje sačuvana. Nastaviti?`)) return;
      const r = await importFile(text);
      setMessage({ ok: true, text: r.kind === 'block' ? `Uvezen blok: ${r.name}` : `Backup vraćen (${r.sessions} treninga).` });
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message });
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <main className="page">
      <header className="wk-head">
        <button className="link" onClick={onBack}>
          Nazad
        </button>
        <div className="wk-head__title">
          <h1>Podešavanja</h1>
        </div>
      </header>

      {block && (
        <section className="section panel">
          <h2 className="section__title">{block.name}</h2>
          {block.def.notes && <p className="muted">{block.def.notes}</p>}
          <div className="stepper">
            <button className="chip" onClick={() => setWeek(block, block.currentWeek - 1)} disabled={block.currentWeek <= 1}>
              Prethodna
            </button>
            <span>
              Sedmica {block.currentWeek} od {block.def.weeks}
            </span>
            <button className="chip" onClick={() => setWeek(block, block.currentWeek + 1)} disabled={block.currentWeek >= block.def.weeks}>
              Sljedeća
            </button>
          </div>
          <p className="muted small">Promijeni sedmicu ako si pauzirao ili želiš ponoviti sedmicu.</p>
        </section>
      )}

      <section className="section panel">
        <h2 className="section__title">Podaci</h2>
        <p className="muted small">
          Podaci postoje samo na ovom telefonu. Izvezi ih na kraju svakog bloka i pošalji fajl za analizu.
          {lastBackupAt ? ` Zadnji izvoz: ${fmtDate(lastBackupAt)}.` : ' Podaci još nisu izvezeni.'}
        </p>
        <button className="btn btn--primary btn--block" onClick={onExport}>
          Izvezi podatke
        </button>
        <button className="btn btn--block" onClick={() => fileRef.current?.click()}>
          Uvezi novi blok ili backup
        </button>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => onFile(e.target.files?.[0])} />
        {message && <p className={message.ok ? 'ok' : 'error'} style={{ whiteSpace: 'pre-line' }}>{message.text}</p>}
      </section>

      <section className="section panel">
        <h2 className="section__title">Tajmer odmora</h2>
        <label className="toggle">
          <input type="checkbox" checked={soundOn} onChange={(e) => setMeta('soundOn', e.target.checked)} />
          <span>Zvučni signal na kraju odmora (radi dok je app otvorena)</span>
        </label>
      </section>

      <section className="section">
        <p className="muted small">
          Trajno čuvanje: {persisted === null ? 'nepoznato' : persisted ? 'odobreno' : 'nije odobreno, redovno izvozi podatke'}.
          Verzija {__APP_VERSION__}.
        </p>
      </section>
    </main>
  );
}
