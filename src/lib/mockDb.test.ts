import { describe, it, expect, beforeEach } from 'vitest';
import {
  resetMockDb,
  getMockState,
  haversineKm,
  computeEtaMinutes,
  checkHospitalCapacity,
  selectNearestAmbulance,
  dispatchAmbulance,
  simulateHospitalSurge,
} from './mockDb';

describe('mockDb deterministic dispatch & surge logic', () => {
  beforeEach(() => {
    resetMockDb();
  });

  it('computes accurate haversine distance and positive ETA', () => {
    const dist = haversineKm([12.9750, 77.6050], [12.9720, 77.5780]);
    expect(dist).toBeGreaterThan(2.5);
    expect(dist).toBeLessThan(3.5);
    expect(computeEtaMinutes(dist)).toBeGreaterThanOrEqual(5);
  });

  it('orders checkHospitalCapacity by availability first, then real haversine distance', () => {
    const trauma = checkHospitalCapacity('TRAUMA');
    // St. Philomena has 0 trauma beds so it must be ranked last
    expect(trauma[trauma.length - 1].id).toBe('hosp-stphilo');
    expect(trauma[trauma.length - 1].isAvailable).toBe(false);

    // Available hospitals must be sorted strictly by ascending coordinate distance
    const available = trauma.filter((h) => h.isAvailable);
    for (let i = 1; i < available.length; i++) {
      expect(available[i].distanceKm).toBeGreaterThanOrEqual(available[i - 1].distanceKm);
    }
  });

  it('selects nearest AVAILABLE ambulance and prefers ALS for CRITICAL', () => {
    const state = getMockState();
    // Move BLS-02 right next to the incident so it is closer than ALS-01
    const bls = state.ambulances.find((a) => a.id === 'amb-bls-02')!;
    bls.location = [12.9751, 77.6051];

    // CRITICAL must still prefer nearest ALS unit (amb-als-01)
    const criticalPick = selectNearestAmbulance('CRITICAL');
    expect(criticalPick?.type).toBe('ALS');
    expect(criticalPick?.id).toBe('amb-als-01');

    // MODERATE picks the closest unit overall (amb-bls-02)
    const moderatePick = selectNearestAmbulance('MODERATE');
    expect(moderatePick?.id).toBe('amb-bls-02');

    // If ALS-01 is busy, CRITICAL picks next nearest ALS (amb-als-03)
    state.ambulances.find((a) => a.id === 'amb-als-01')!.status = 'EN_ROUTE';
    const nextAls = selectNearestAmbulance('CRITICAL');
    expect(nextAls?.id).toBe('amb-als-03');
  });

  it('decrements only the bed type matching incident.requiredFacility on dispatch', () => {
    const before = getMockState().hospitals.find((h) => h.id === 'hosp-fortis')!;
    const origTrauma = before.traumaBeds;
    const origIcu = before.icuBeds;
    const origGen = before.generalBeds;

    dispatchAmbulance('amb-als-01', 'hosp-fortis', {
      severity: 'CRITICAL',
      condition: 'Cardiac Arrest',
      requiredFacility: 'ICU',
    });

    const after = getMockState().hospitals.find((h) => h.id === 'hosp-fortis')!;
    expect(after.icuBeds).toBe(origIcu - 1);
    expect(after.traumaBeds).toBe(origTrauma);
    expect(after.generalBeds).toBe(origGen);
  });

  it('reroutes ICU surge by ICU beds to nearest OPEN hospital and names ICU in rerouteReason', () => {
    // Dispatch an ICU case to the nearest ICU hospital (Fortis: ~2.84 km)
    const rankedIcu = checkHospitalCapacity('ICU');
    const primary = rankedIcu[0];
    const secondNearest = rankedIcu[1];

    dispatchAmbulance('amb-als-01', primary.id, {
      severity: 'CRITICAL',
      condition: 'Acute Respiratory Failure',
      requiredFacility: 'ICU',
    });

    const secondBeforeTrauma = getMockState().hospitals.find((h) => h.id === secondNearest.id)!.traumaBeds;
    const secondBeforeIcu = getMockState().hospitals.find((h) => h.id === secondNearest.id)!.icuBeds;

    const surge = simulateHospitalSurge(primary.id);

    // Primary hospital ICU beds dropped to 0 and marked SURGE_FULL
    expect(surge.previousHospital.icuBeds).toBe(0);
    expect(surge.previousHospital.status).toBe('SURGE_FULL');

    // Rerouted to the next nearest OPEN hospital with ICU beds
    expect(surge.newHospital.id).toBe(secondNearest.id);
    expect(surge.newHospital.icuBeds).toBe(secondBeforeIcu - 1);
    expect(surge.newHospital.traumaBeds).toBe(secondBeforeTrauma);

    // Reroute reason explicitly names ICU (not Trauma)
    expect(surge.rerouteReason).toContain('ICU');
    expect(surge.rerouteReason).not.toContain('Trauma bay confirmed');
  });
});
