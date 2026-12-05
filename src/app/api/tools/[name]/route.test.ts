import { describe, it, expect, beforeEach } from 'vitest';
import { POST } from './route';
import { resetMockDb, getMockState } from '@/lib/mockDb';

function makeToolReq(name: string, args: Record<string, unknown>) {
  return new Request(`http://localhost/api/tools/${name}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ args }),
  });
}

describe('POST /api/tools/[name] strict validation', () => {
  beforeEach(() => {
    resetMockDb();
  });

  it('rejects suggest_triage with missing/invalid severity instead of defaulting to CRITICAL', async () => {
    const res = await POST(
      makeToolReq('suggest_triage', { symptoms: 'chest pain' }),
      { params: Promise.resolve({ name: 'suggest_triage' }) }
    );
    const json = await res.json();
    expect(res.status).toBe(400);
    expect(json.success).toBe(false);
    expect(json.error).toContain('severity required');
  });

  it('rejects suggest_triage with invalid required_facility instead of defaulting to TRAUMA', async () => {
    const res = await POST(
      makeToolReq('suggest_triage', {
        severity: 'CRITICAL',
        suspected_condition: 'Cardiac arrest',
        required_facility: 'CARDIAC',
        confidence_note: 'Unresponsive patient',
      }),
      { params: Promise.resolve({ name: 'suggest_triage' }) }
    );
    const json = await res.json();
    expect(res.status).toBe(400);
    expect(json.success).toBe(false);
    expect(json.error).toContain('required_facility required');
  });

  it('accepts suggest_triage when all clinical fields are valid', async () => {
    const res = await POST(
      makeToolReq('suggest_triage', {
        severity: 'CRITICAL',
        suspected_condition: 'Acute Cardiopulmonary Collapse',
        required_facility: 'ICU',
        confidence_note: 'Unconscious with breathing arrest',
      }),
      { params: Promise.resolve({ name: 'suggest_triage' }) }
    );
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.result.triage.required_facility).toBe('ICU');
  });

  it('rejects check_hospital_capacity with missing/invalid facilityType (e.g. lat/lng)', async () => {
    const res = await POST(
      makeToolReq('check_hospital_capacity', { latitude: 12.97, longitude: 77.6 }),
      { params: Promise.resolve({ name: 'check_hospital_capacity' }) }
    );
    const json = await res.json();
    expect(res.status).toBe(400);
    expect(json.success).toBe(false);
    expect(json.error).toContain('facilityType required');
  });

  it('rejects a busy ambulance with HTTP 400 and tells model to re-run check_hospital_capacity', async () => {
    const state = getMockState();
    const amb = state.ambulances.find((a) => a.id === 'amb-als-01')!;
    amb.status = 'EN_ROUTE';

    const res = await POST(
      makeToolReq('propose_dispatch', {
        hospitalId: 'hosp-apollo',
        ambulanceId: 'amb-als-01',
        reason: 'Closest ALS unit',
      }),
      { params: Promise.resolve({ name: 'propose_dispatch' }) }
    );
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.success).toBe(false);
    expect(json.error).toContain('EN_ROUTE');
    expect(json.error).toContain('check_hospital_capacity');
  });

  it('accepts an AVAILABLE ambulance and returns PROPOSED_AWAITING_DISPATCHER_APPROVAL', async () => {
    const res = await POST(
      makeToolReq('propose_dispatch', {
        hospitalId: 'hosp-apollo',
        ambulanceId: 'amb-als-01',
        reason: 'Closest ALS unit with trauma beds',
      }),
      { params: Promise.resolve({ name: 'propose_dispatch' }) }
    );
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.result.status).toBe('PROPOSED_AWAITING_DISPATCHER_APPROVAL');
  });
});
