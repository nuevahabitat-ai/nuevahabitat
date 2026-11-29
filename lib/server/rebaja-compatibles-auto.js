/**
 * Rebaja → compatibles (reexporta motor estricto).
 */
import { planRebajaCompatiblesWaFromCore, dispatchWaPlanToVps, buildRebajaWaText } from './inmueble-compatibles-wa-auto.js';

export { buildRebajaWaText };

export async function planRebajaCompatiblesWa(opts) {
  return planRebajaCompatiblesWaFromCore(opts);
}

export async function dispatchRebajaWaPlanToVps(planResult, opts) {
  return dispatchWaPlanToVps(planResult, { ...opts, motivo: 'rebaja_compatible' });
}