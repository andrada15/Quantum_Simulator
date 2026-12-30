import { useState, type ReactNode } from 'react';
import { useDismiss } from '../lib/useDismiss';
import Appearance from './Appearance';

const PAGES = [{ hash: '#circuit', name: 'Circuit' }, { hash: '#code', name: 'Code' }, { hash: '#docs', name: 'Docs' }];

export { useDismiss } from '../lib/useDismiss';

export function Logo() {
  return (
    <svg width="22" height="22" viewBox="0 0 28 28" fill="none" stroke="var(--accent)" strokeWidth="2" aria-hidden="true">
      <circle cx="14" cy="14" r="11" /><ellipse cx="14" cy="14" rx="11" ry="4.5" /><line x1="14" y1="14" x2="20" y2="6" /><circle cx="20" cy="6" r="1.6" fill="var(--accent)" />
    </svg>
  );
}

export default function TopBar({ page, children }: { page: string; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [settings, setSettings] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));
  const setRef = useDismiss(settings, () => setSettings(false));
  const current = PAGES.find((p) => p.hash === '#' + page)?.name ?? '';
  return (
    <header className="topbar">
      <div className="pop-wrap" ref={ref} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <button className="round-btn" aria-label="Open menu" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
          <svg width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M3 5h12M3 9h12M3 13h12" /></svg>
        </button>
        <button className="brand" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
          <Logo /><b>Quantum Simulator</b>
        </button>
        {open && (
          <div className="popover" role="menu" aria-label="Pages" style={{ top: 44, width: 220 }}>
            {PAGES.map((p) => (
              <a key={p.hash} role="menuitem" className="menu-item" href={p.hash} aria-current={p.name === current ? 'page' : undefined} onClick={() => setOpen(false)}>
                <b>{p.name}</b>
              </a>
            ))}
          </div>
        )}
      </div>
      {children}
      <div className="pop-wrap settings-wrap" ref={setRef}>
        <button className="round-btn gear" aria-label="Settings" title="Settings" aria-haspopup="dialog" aria-expanded={settings} onClick={() => setSettings(!settings)}>
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></svg>
        </button>
        {settings && <Appearance onClose={() => setSettings(false)} />}
      </div>
    </header>
  );
}
