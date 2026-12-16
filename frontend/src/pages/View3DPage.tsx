import { useEffect, useRef } from 'react';
import markup from '../three/markup.html?raw';
import { mountTransmon } from '../three/transmon';
import '../three/view3d.css';

/** Full-screen 3D view of the transmon. Space plays / pauses, arrow keys step, the menu top-right picks the zoom level. */
export default function View3DPage() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current!;
    root.innerHTML = markup;
    let dispose = () => {};
    try { dispose = mountTransmon(root); } catch (e) { console.error(e); }
    return () => { dispose(); root.innerHTML = ''; };
  }, []);
  return (
    <div className="v3d">
      <div ref={ref} style={{ position: 'absolute', inset: 0 }} />
      <a className="back3d" href="#circuit" aria-label="Back to the circuit">← Circuit</a>
    </div>
  );
}
