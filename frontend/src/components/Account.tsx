import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api } from '../lib/api';
import { THEMES, getTheme, setTheme, type ThemeChoice } from '../lib/settings';
import { useDismiss } from '../lib/useDismiss';

interface Auth {
  user: string | null;
  openSignIn: (reason?: string) => void;
  openSettings: () => void;
  signOut: () => Promise<void>;
}
const AuthCtx = createContext<Auth>({ user: null, openSignIn: () => {}, openSettings: () => {}, signOut: async () => {} });
export const useAuth = () => useContext(AuthCtx);

/** Holds who is signed in (signing in is optional) and the two dialogs: Sign in and Settings. */
export function AccountProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<string | null>(null);
  const [signIn, setSignIn] = useState<{ reason?: string } | null>(null);
  const [settings, setSettings] = useState(false);
  useEffect(() => { api.me().then((r) => setUser(r.username), () => setUser(null)); }, []);
  const signOut = useCallback(async () => { try { await api.logout(); } catch { /* already signed out */ } setUser(null); }, []);
  return (
    <AuthCtx.Provider value={{ user, openSignIn: (reason) => setSignIn({ reason }), openSettings: () => setSettings(true), signOut }}>
      {children}
      {signIn && <SignInDialog reason={signIn.reason} onClose={() => setSignIn(null)} onDone={(u) => { setUser(u); setSignIn(null); }} />}
      {settings && <SettingsDialog onClose={() => setSettings(false)} />}
    </AuthCtx.Provider>
  );
}

/** The person icon at the right of the top bar: account and settings in one place. */
export function AccountMenu() {
  const { user, openSignIn, openSettings, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));
  return (
    <div className="pop-wrap" ref={ref}>
      <button className="round-btn" aria-label={user ? 'Account: ' + user : 'Account and settings'} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}
        style={user ? { background: 'var(--accent)', color: 'var(--accent-ink)', borderColor: 'var(--accent)', fontWeight: 700, fontSize: 13 } : undefined}>
        {user ? user.slice(0, 1).toUpperCase() : (
          <svg width="17" height="17" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><circle cx="9" cy="6.2" r="3.2" /><path d="M2.8 16c.8-3.2 3.3-5 6.2-5s5.4 1.8 6.2 5" /></svg>
        )}
      </button>
      {open && (
        <div className="popover right" role="menu" style={{ width: 250, top: 42 }}>
          <div style={{ padding: '8px 10px 10px', borderBottom: '1px solid var(--line)', marginBottom: 4 }}>
            {user ? <><div style={{ fontWeight: 600 }}>{user}</div><div className="hint">Signed in · your code can be saved</div></>
              : <><div style={{ fontWeight: 600 }}>Not signed in</div><div className="hint">Sign in only if you want to save your code.</div></>}
          </div>
          {!user && <button className="menu-plain" role="menuitem" onClick={() => { setOpen(false); openSignIn(); }}>Sign in or create an account</button>}
          {user && <a className="menu-plain" role="menuitem" href="#code" onClick={() => setOpen(false)} style={{ display: 'flex', alignItems: 'center', textDecoration: 'none', color: 'var(--ink)' }}>My files</a>}
          <button className="menu-plain" role="menuitem" onClick={() => { setOpen(false); openSettings(); }}>Settings</button>
          {user && <button className="menu-plain" role="menuitem" onClick={() => { setOpen(false); signOut(); }}>Sign out</button>}
        </div>
      )}
    </div>
  );
}

function SignInDialog({ reason, onClose, onDone }: { reason?: string; onClose: () => void; onDone: (user: string) => void }) {
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(null);
    try { const r = mode === 'in' ? await api.login(username, password) : await api.register(username, password); onDone(r.username); }
    catch (x: any) { setErr(x.message); }
    setBusy(false);
  };
  return (
    <div className="backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <form className="dialog" role="dialog" aria-label={mode === 'in' ? 'Sign in' : 'Create an account'} onSubmit={submit}>
        <h2>{mode === 'in' ? 'Sign in' : 'Create an account'}</h2>
        <div className="hint" style={{ fontSize: 13 }}>{reason ?? 'An account is optional. It lets you save your code and open it again later.'}</div>
        <label className="field-col">Username<input id="qs-username" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} required minLength={3} maxLength={32} /></label>
        <label className="field-col">Password<input id="qs-password" type="password" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} maxLength={128} />
          {mode === 'up' && <span className="hint">At least 8 characters.</span>}</label>
        {err && <div className="alert" role="alert">{err}</div>}
        <div className="actions" style={{ justifyContent: 'space-between' }}>
          <button type="button" className="link-btn" onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setErr(null); }}>{mode === 'in' ? 'Create an account instead' : 'I already have an account'}</button>
          <span style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="pill-btn" onClick={onClose}>Cancel</button>
            <button type="submit" className="run-btn" disabled={busy}>{busy ? '…' : mode === 'in' ? 'Sign in' : 'Create account'}</button>
          </span>
        </div>
      </form>
    </div>
  );
}

function SettingsDialog({ onClose }: { onClose: () => void }) {
  const [theme, setT] = useState<ThemeChoice>(getTheme());
  const pick = (t: ThemeChoice) => { setT(t); setTheme(t); };
  return (
    <div className="backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dialog" role="dialog" aria-label="Settings" style={{ width: 'min(520px, calc(100vw - 32px))' }}>
        <h2>Settings</h2>
        <div className="group-title">Appearance</div>
        <div role="radiogroup" aria-label="Theme" className="theme-grid">
          {THEMES.map((t) => (
            <button key={t.id} role="radio" aria-checked={theme === t.id} className="theme-card" onClick={() => pick(t.id)}>
              <span className="swatch" aria-hidden="true">{t.swatch.map((c, i) => <i key={i} style={{ background: c }} />)}</span>
              <b>{t.name}</b><span>{t.sub}</span>
            </button>
          ))}
        </div>
        <div className="actions"><button className="run-btn" onClick={onClose}>Done</button></div>
      </div>
    </div>
  );
}
