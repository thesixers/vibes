import { TRANSITION_CURVES, TRANSITION_MODES } from "../data/preferencesSchema.js";

export function evaluateCurve(t, curve = TRANSITION_CURVES.S_CURVE) {
  const clamped = Math.max(0, Math.min(1, t));
  switch (curve) {
    case TRANSITION_CURVES.LINEAR:
      return clamped;
    case TRANSITION_CURVES.EXP:
      // Fast rise, smooth tail
      return 1 - (1 - clamped) * (1 - clamped);
    case TRANSITION_CURVES.LOG:
      // Slow start, strong finish
      return clamped * clamped;
    case TRANSITION_CURVES.S_CURVE:
    default:
      // Smoothstep S-curve
      return clamped * clamped * (3 - 2 * clamped);
  }
}

export function evaluateTransitionGains(
  progress,
  mode = TRANSITION_MODES.OVERLAP,
  curveIn = TRANSITION_CURVES.S_CURVE,
  curveOut = TRANSITION_CURVES.S_CURVE
) {
  const t = Math.max(0, Math.min(1, progress));
  if (mode === TRANSITION_MODES.NONE) {
    return { outGain: t < 1 ? 1 : 0, inGain: t >= 1 ? 1 : 0 };
  }
  if (mode === TRANSITION_MODES.FADE_IN_OUT) {
    // First half fades out completely; second half fades in cleanly
    if (t < 0.5) {
      const pOut = evaluateCurve(t * 2, curveOut);
      return { outGain: Math.max(0, 1 - pOut), inGain: 0 };
    }
    const pIn = evaluateCurve((t - 0.5) * 2, curveIn);
    return { outGain: 0, inGain: pIn };
  }
  // OVERLAP and SMOOTH (default)
  const pOut = evaluateCurve(t, curveOut);
  const pIn = evaluateCurve(t, curveIn);
  return {
    outGain: Math.max(0, Math.min(1, 1 - pOut)),
    inGain: Math.max(0, Math.min(1, pIn)),
  };
}

export function dbToLinearGain(dbVal) {
  if (dbVal === null || dbVal === undefined || Number.isNaN(Number(dbVal))) {
    return 1.0;
  }
  const linear = Math.pow(10, Number(dbVal) / 20);
  return Math.max(0.05, Math.min(2.0, linear));
}
