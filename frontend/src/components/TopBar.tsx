import { useState, type ReactNode } from 'react';
import { useDismiss } from '../lib/useDismiss';
import { AccountMenu } from './Account';

const PAGES = [
  { hash: '#circuit', name: 'Circuit', sub: 'Build a circuit, run it, view it in 3D' },
  { hash: '#code', name: 'Code', sub: 'Write and run Python with the simulator' },
  { hash: '#docs', name: 'Docs', sub: 'Every gate, measurement and noise explained' },
];

export { useDismiss } from '../lib/useDismiss';

export function Logo() {
  return (
    <svg width="22" height="22" viewBox="0 0 28 28" fill="none" stroke="var(--accent)" strokeWidth="2" aria-hidden="true">
      <circle cx="14" cy="14" r="11" /><ellipse cx="14" cy="14" rx="11" ry="4.5" /><line x1="14" y1="14" x2="20" y2="6" /><circle cx="20" cy="6" r="1.6" fill="var(--accent)" />
    </svg>
  );
}

export default function TopBar({ page, children, label = true }: { page: string; children?: ReactNode; label?: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));
  const current = PAGES.find((p) => p.name.toLowerCase() === page)?.name ?? '';
  return (
    <header className="topbar">
      <div className="pop-wrap" ref={ref} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <button className="round-btn" aria-label="Open menu" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
          <svg width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M3 5h12M3 9h12M3 13h12" /></svg>
        </button>
        <button className="brand" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
          <Logo /><b>Quantum Simulator</b>{label && current && <span>· {current}</span>}
        </button>
        {open && (
          <div className="popover" role="menu" aria-label="Pages" style={{ top: 44, width: 300 }}>
            {PAGES.map((p) => (
              <a key={p.hash} role="menuitem" className="menu-item" href={p.hash} aria-current={p.name === current ? 'page' : undefined} onClick={() => setOpen(false)}>
                <b>{p.name}</b><span>{p.sub}</span>
              </a>
            ))}
          </div>
        )}
      </div>
      {children}
      {!children && <div className="spacer" />}
      <AccountMenu />
    </header>
  );
}
