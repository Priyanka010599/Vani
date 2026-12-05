/**
 * Derived per-call unit economics for Vani on Gemini Live API + Google Cloud Run.
 *
 * Pricing source: https://ai.google.dev/gemini-api/docs/pricing (verified 2026-12-05)
 *   - Gemini Live API Native Audio Input:  $3.00 / 1M tokens (~$0.005 / min)
 *   - Gemini Live API Native Audio Output: $12.00 / 1M tokens (~$0.018 / min)
 * Cloud Run (asia-south1, 1 vCPU, 1 GiB) amortized API/tool compute share:
 *   - ~$0.0008 per call (estimated ~15s active server/tool request time)
 */

export const PRICING_SOURCE_URL = 'https://ai.google.dev/gemini-api/docs/pricing';
export const PRICING_VERIFIED_DATE = '2026-12-05';

export const LIVE_AUDIO_INPUT_USD_PER_MIN = 0.005;
export const LIVE_AUDIO_OUTPUT_USD_PER_MIN = 0.018;
export const CLOUD_RUN_ESTIMATE_USD_PER_CALL = 0.0008;
export const USD_TO_INR = 84;

/**
 * Manual 108 CAD baseline used for time-saved comparison.
 * Marked explicitly as an operational assumption (no single audited national average).
 */
export const MANUAL_108_BASELINE_SECONDS = 210; // 3.5 mins (baseline: assumption)
export const MANUAL_108_BASELINE_NOTE =
  'Manual 108 baseline: 210s (3.5 min) — baseline: assumption (verbal intake + manual hospital phone check)';

export interface CallCostBreakdown {
  inputMinutes: number;
  outputMinutes: number;
  audioInputUsd: number;
  audioOutputUsd: number;
  cloudRunUsd: number;
  totalUsd: number;
  totalInr: number;
  tooltip: string;
}

export function computeCallCost(usage: {
  inputSeconds: number;
  outputSeconds: number;
}): CallCostBreakdown {
  const safeInSec = Math.max(0, usage.inputSeconds || 0);
  const safeOutSec = Math.max(0, usage.outputSeconds || 0);

  const inputMinutes = safeInSec / 60;
  const outputMinutes = safeOutSec / 60;

  const audioInputUsd = inputMinutes * LIVE_AUDIO_INPUT_USD_PER_MIN;
  const audioOutputUsd = outputMinutes * LIVE_AUDIO_OUTPUT_USD_PER_MIN;
  const cloudRunUsd = safeInSec > 0 || safeOutSec > 0 ? CLOUD_RUN_ESTIMATE_USD_PER_CALL : 0;

  const totalUsd = audioInputUsd + audioOutputUsd + cloudRunUsd;
  const totalInr = totalUsd * USD_TO_INR;

  const tooltip = [
    `Live Audio Input: ${inputMinutes.toFixed(2)} min × $${LIVE_AUDIO_INPUT_USD_PER_MIN}/min = $${audioInputUsd.toFixed(4)}`,
    `Live Audio Output: ${outputMinutes.toFixed(2)} min × $${LIVE_AUDIO_OUTPUT_USD_PER_MIN}/min = $${audioOutputUsd.toFixed(4)}`,
    `Cloud Run (asia-south1 est.): $${cloudRunUsd.toFixed(4)}`,
    `Total: $${totalUsd.toFixed(4)} (₹${totalInr.toFixed(2)} @ ₹${USD_TO_INR}/USD)`,
    `Source: ${PRICING_SOURCE_URL} (checked ${PRICING_VERIFIED_DATE})`,
  ].join('\n');

  return {
    inputMinutes,
    outputMinutes,
    audioInputUsd,
    audioOutputUsd,
    cloudRunUsd,
    totalUsd,
    totalInr,
    tooltip,
  };
}
