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
  const [appearance, setAppearance] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));
  const current = PAGES.find((p) => p.name.toLowerCase() === page)?.name ?? '';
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
            <button role="menuitem" className="menu-item" onClick={() => { setOpen(false); setAppearance(true); }}><b>Appearance</b></button>
          </div>
        )}
      </div>
      {children}
      {appearance && <Appearance onClose={() => setAppearance(false)} />}
    </header>
  );
}
