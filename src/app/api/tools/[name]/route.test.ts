import { describe, it, expect, beforeEach } from 'vitest';
import { POST } from './route';
import { resetMockDb, getMockState } from '@/lib/mockDb';

describe('POST /api/tools/propose_dispatch', () => {
  beforeEach(() => {
    resetMockDb();
  });

  it('rejects a busy ambulance with HTTP 400 and tells model to re-run check_hospital_capacity', async () => {
    const state = getMockState();
    const amb = state.ambulances.find((a) => a.id === 'amb-als-01')!;
    amb.status = 'EN_ROUTE';

    const req = new Request('http://localhost/api/tools/propose_dispatch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        args: {
          hospitalId: 'hosp-apollo',
          ambulanceId: 'amb-als-01',
          reason: 'Closest ALS unit',
        },
      }),
    });

    const res = await POST(req, { params: Promise.resolve({ name: 'propose_dispatch' }) });
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.success).toBe(false);
    expect(json.error).toContain('EN_ROUTE');
    expect(json.error).toContain('check_hospital_capacity');
  });

  it('accepts an AVAILABLE ambulance and returns PROPOSED_AWAITING_DISPATCHER_APPROVAL', async () => {
    const req = new Request('http://localhost/api/tools/propose_dispatch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        args: {
          hospitalId: 'hosp-apollo',
          ambulanceId: 'amb-als-01',
          reason: 'Closest ALS unit with trauma beds',
        },
      }),
    });

    const res = await POST(req, { params: Promise.resolve({ name: 'propose_dispatch' }) });
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.result.status).toBe('PROPOSED_AWAITING_DISPATCHER_APPROVAL');
  });
});
