// Hands the circuit drawn on the Circuit page to the 3D view (kept in this tab's sessionStorage so a reload of #3d still has it).
import type { ArchId } from '../data/model';
import type { CorrectionSettings } from './correction';

/** Limits of the 3D view (bigger circuits get a message instead of a story). */
export const MAX_QUBITS = 4, MAX_GATES = 10;
export const HAS_3D: string[] = ['transmon', 'ion', 'atom', 'spin', 'photonic'];

export interface Circuit3D { arch: ArchId; json: object; correction?: CorrectionSettings }
const KEY = 'qs-3d';
let current: Circuit3D | null = null;

export function setCircuit3D(c: Circuit3D) {
  current = c;
  try { sessionStorage.setItem(KEY, JSON.stringify(c)); } catch { /* storage blocked: the in-memory copy still works */ }
}

export function getCircuit3D(): Circuit3D | null {
  if (current) return current;
  try { const v = sessionStorage.getItem(KEY); if (v) return JSON.parse(v); } catch { /* ignore */ }
  return null;
}
