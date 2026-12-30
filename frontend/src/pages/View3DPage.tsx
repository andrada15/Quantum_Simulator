import { useEffect, useRef, useState } from 'react';
import { mountArch } from '../three/arch3d';
import { HAS_3D, getCircuit3D } from '../lib/view3d';
import '../three/arch3d.css';

/** Full-screen 3D view of the architecture chosen on the Circuit page, following the circuit drawn there.
 *  Space plays / pauses, arrow keys step, the menu top-right picks the zoom level. */
export default function View3DPage() {
  const ref = useRef<HTMLDivElement>(null);
  const [snap] = useState(getCircuit3D);
  const arch = snap && HAS_3D.includes(snap.arch) ? snap.arch : null;

  useEffect(() => {
    if (!arch) return;
    const root = ref.current!;
    let dispose = () => {};
    try { dispose = mountArch(root, arch, snap!.json); } catch (e) { console.error(e); }
    return () => { dispose(); root.innerHTML = ''; };
  }, [arch, snap]);

  useEffect(() => {
    const leave = (e: KeyboardEvent) => { if (e.key === 'Escape') window.location.hash = '#circuit'; };
    window.addEventListener('keydown', leave);
    return () => window.removeEventListener('keydown', leave);
  }, []);

  return (
    <div className="a3d">
      <div ref={ref} style={{ position: 'absolute', inset: 0 }} />
      {!arch && <div className="block"><div><b>No hardware chosen</b><span>Pick an architecture on the Circuit page to see it in 3D.</span></div></div>}
    </div>
  );
}
