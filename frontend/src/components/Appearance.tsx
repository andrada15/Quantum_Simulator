import { useState } from 'react';
import { THEMES, getTheme, setTheme, type ThemeChoice } from '../lib/settings';

export default function Appearance({ onClose }: { onClose: () => void }) {
  const [theme, setT] = useState<ThemeChoice>(getTheme());
  const pick = (t: ThemeChoice) => { setT(t); setTheme(t); };
  return (
    <div className="backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }} onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
      <div className="dialog" role="dialog" aria-label="Appearance" style={{ width: 'min(520px, calc(100vw - 32px))' }}>
        <h2>Appearance</h2>
        <div role="radiogroup" aria-label="Theme" className="theme-grid">
          {THEMES.map((t) => (
            <button key={t.id} role="radio" aria-checked={theme === t.id} className="theme-card" onClick={() => pick(t.id)}>
              <span className="swatch" aria-hidden="true">{t.swatch.map((c, i) => <i key={i} style={{ background: c }} />)}</span>
              <b>{t.name}</b>
            </button>
          ))}
        </div>
        <div className="actions"><button className="run-btn" autoFocus onClick={onClose}>Done</button></div>
      </div>
    </div>
  );
}
