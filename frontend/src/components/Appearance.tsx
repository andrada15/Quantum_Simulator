import { useState } from 'react';
import { THEMES, getTheme, setTheme, type ThemeChoice } from '../lib/settings';

/** Settings panel: opens under the gear in the top-right corner. Picking a theme applies it at once. */
export default function Appearance({ onClose }: { onClose: () => void }) {
  const [theme, setT] = useState<ThemeChoice>(getTheme());
  const pick = (t: ThemeChoice) => { setT(t); setTheme(t); };
  return (
    <div className="popover right settings" role="dialog" aria-label="Settings">
      <div className="settings-head">
        <b>Settings</b>
        <button className="round-btn" aria-label="Close settings" onClick={onClose}>
          <svg width="12" height="12" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M3 3l8 8M11 3l-8 8" /></svg>
        </button>
      </div>
      <h3>Appearance</h3>
      <div role="radiogroup" aria-label="Theme" className="theme-grid">
        {THEMES.map((t) => (
          <button key={t.id} role="radio" aria-checked={theme === t.id} className="theme-card" onClick={() => pick(t.id)}>
            <span className="swatch" aria-hidden="true">{t.swatch.map((c, i) => <i key={i} style={{ background: c }} />)}</span>
            <b>{t.name}</b>
          </button>
        ))}
      </div>
    </div>
  );
}
