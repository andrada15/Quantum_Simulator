// Appearance: the chosen theme is remembered in this browser (localStorage) and applied to <html data-theme="…">.
export type ThemeChoice = 'system' | 'light' | 'dark' | 'latte' | 'mocha' | 'panda' | 'nord' | 'atom';

export const THEMES: { id: ThemeChoice; name: string; sub: string; swatch: [string, string, string] }[] = [
  { id: 'system', name: 'System', sub: 'Light or dark, like your computer', swatch: ['#E6E8F0', '#1C1B19', '#1D4ED8'] },
  { id: 'light', name: 'Light', sub: 'Off-white and white', swatch: ['#E6E8F0', '#FFFFFF', '#1D4ED8'] },
  { id: 'dark', name: 'Dark', sub: 'Warm dark grey', swatch: ['#1C1B19', '#282724', '#7AA2FF'] },
  { id: 'latte', name: 'Catppuccin Latte', sub: 'Catppuccin, light', swatch: ['#E6E9EF', '#EFF1F5', '#8839EF'] },
  { id: 'mocha', name: 'Catppuccin Mocha', sub: 'Catppuccin, dark', swatch: ['#181825', '#1E1E2E', '#CBA6F7'] },
  { id: 'panda', name: 'Panda', sub: 'Panda Syntax colours, dark', swatch: ['#242526', '#292A2B', '#FF75B5'] },
  { id: 'nord', name: 'Nord', sub: 'Arctic blues, dark', swatch: ['#3B4252', '#2E3440', '#88C0D0'] },
  { id: 'atom', name: 'Atom One Light', sub: 'Atom One, light', swatch: ['#EAEAEB', '#FAFAFA', '#4078F2'] },
];

const KEY = 'qs-theme';
const media = () => window.matchMedia('(prefers-color-scheme: dark)');

export function getTheme(): ThemeChoice {
  try { const v = localStorage.getItem(KEY) as ThemeChoice | null; if (v && THEMES.some((t) => t.id === v)) return v; } catch { /* storage blocked */ }
  return 'system';
}

export function applyTheme(choice: ThemeChoice) {
  const resolved = choice === 'system' ? (media().matches ? 'dark' : 'light') : choice;
  document.documentElement.dataset.theme = resolved;
}

export function setTheme(choice: ThemeChoice) {
  try { localStorage.setItem(KEY, choice); } catch { /* storage blocked: still applies for this visit */ }
  applyTheme(choice);
}

/** Apply on start and follow the computer's setting while "System" is chosen. */
export function initTheme() {
  applyTheme(getTheme());
  media().addEventListener('change', () => { if (getTheme() === 'system') applyTheme('system'); });
}
