import { describe, it, expect } from 'vitest';
import {
  computeCallCost,
  LIVE_AUDIO_INPUT_USD_PER_MIN,
  LIVE_AUDIO_OUTPUT_USD_PER_MIN,
  CLOUD_RUN_ESTIMATE_USD_PER_CALL,
  USD_TO_INR,
} from './economics';

describe('economics unit cost calculation', () => {
  it('returns $0 when no audio has been exchanged yet', () => {
    const res = computeCallCost({ inputSeconds: 0, outputSeconds: 0 });
    expect(res.totalUsd).toBe(0);
    expect(res.totalInr).toBe(0);
    expect(res.cloudRunUsd).toBe(0);
  });

  it('derives cost accurately for 1 min input + 1 min output audio', () => {
    const res = computeCallCost({ inputSeconds: 60, outputSeconds: 60 });
    const expectedUsd =
      LIVE_AUDIO_INPUT_USD_PER_MIN +
      LIVE_AUDIO_OUTPUT_USD_PER_MIN +
      CLOUD_RUN_ESTIMATE_USD_PER_CALL;

    expect(res.inputMinutes).toBeCloseTo(1, 5);
    expect(res.outputMinutes).toBeCloseTo(1, 5);
    expect(res.totalUsd).toBeCloseTo(expectedUsd, 6);
    expect(res.totalInr).toBeCloseTo(expectedUsd * USD_TO_INR, 4);
    expect(res.tooltip).toContain('ai.google.dev/gemini-api/docs/pricing');
  });

  it('clamps negative seconds safely to zero', () => {
    const res = computeCallCost({ inputSeconds: -10, outputSeconds: -5 });
    expect(res.totalUsd).toBe(0);
  });
});
