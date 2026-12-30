import { Suspense, lazy, useEffect, useState } from 'react';
import CircuitPage from './pages/CircuitPage';
import CodePage from './pages/CodePage';
import DocsPage from './pages/DocsPage';
const View3DPage = lazy(() => import('./pages/View3DPage'));   // three.js loads only when you open the 3D view

const PAGES = ['circuit', 'code', 'docs', '3d'];

/** Pages live in the URL hash: #circuit, #code, #docs/<topic>, #3d. */
function readHash() {
  const [page, ...rest] = window.location.hash.slice(1).split('/');
  return { page: PAGES.includes(page) ? page : 'circuit', arg: decodeURIComponent(rest.join('/')) };
}

export default function App() {
  const [route, setRoute] = useState(readHash);
  useEffect(() => {
    const on = () => setRoute(readHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  // Circuit and Code stay mounted, so your circuit and code survive switching pages.
  return (
    <>
      <div style={{ display: route.page === 'circuit' ? 'contents' : 'none' }}><CircuitPage /></div>
      <div style={{ display: route.page === 'code' ? 'contents' : 'none' }}><CodePage /></div>
      {route.page === 'docs' && <DocsPage topic={route.arg} />}
      {route.page === '3d' && <Suspense fallback={<div style={{ position: 'fixed', inset: 0, background: '#07090F', color: '#A3ABBE', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>Loading the 3D view…</div>}><View3DPage /></Suspense>}
    </>
  );
}
