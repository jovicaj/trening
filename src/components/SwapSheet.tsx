import { useEffect, useState } from 'react';
import type { BlockDef, SlotDef } from '../types';
import type { SwapScope } from '../lib/session';
import { EQUIPMENT_LABEL } from '../lib/format';

interface Props {
  def: BlockDef;
  slot: SlotDef;
  currentId: string;
  onPick: (exerciseId: string, scope: SwapScope) => void;
  onClose: () => void;
}

export default function SwapSheet({ def, slot, currentId, onPick, onClose }: Props) {
  const [scope, setScope] = useState<SwapScope>('today');
  const options = [slot.primary, ...slot.alternatives.map((a) => a.id)].filter((id) => id !== currentId);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label="Zamjena vježbe" onClick={(e) => e.stopPropagation()}>
        <h2 className="sheet__title">Zamijeni: {def.exercises[currentId].name}</h2>
        <div className="segmented" role="radiogroup" aria-label="Koliko dugo važi zamjena">
          <button role="radio" aria-checked={scope === 'today'} className={scope === 'today' ? 'on' : ''} onClick={() => setScope('today')}>
            Samo danas
          </button>
          <button role="radio" aria-checked={scope === 'block'} className={scope === 'block' ? 'on' : ''} onClick={() => setScope('block')}>
            Do kraja bloka
          </button>
        </div>
        <ul className="options">
          {options.map((id) => {
            const ex = def.exercises[id];
            return (
              <li key={id}>
                <button className="option" onClick={() => onPick(id, scope)}>
                  <span className="option__name">{ex.name}</span>
                  <span className="option__meta">
                    {EQUIPMENT_LABEL[ex.equipment]}
                    {id === slot.primary ? ', originalna vježba' : ''}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <button className="btn btn--ghost btn--block" onClick={onClose}>
          Odustani
        </button>
      </div>
    </div>
  );
}
