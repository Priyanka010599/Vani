export type FacilityType = 'TRAUMA' | 'ICU' | 'GENERAL';
export type SeverityLevel = 'CRITICAL' | 'HIGH' | 'MODERATE';

export interface Hospital {
  id: string;
  name: string;
  location: [number, number]; // [lat, lng]
  address: string;
  traumaBeds: number;
  icuBeds: number;
  generalBeds: number;
  status: 'OPEN' | 'SURGE_FULL' | 'DIVERSION';
  distanceKm: number;
}

export interface Ambulance {
  id: string;
  callSign: string;
  type: 'ALS' | 'BLS';
  location: [number, number]; // [lat, lng]
  status: 'AVAILABLE' | 'EN_ROUTE' | 'ON_SCENE' | 'REROUTED';
  etaMinutes: number;
  assignedHospitalId: string | null;
  incidentLocation: [number, number];
}

export interface Incident {
  id: string;
  location: [number, number];
  address: string;
  reportedCondition: string;
  severity: SeverityLevel;
  requiredFacility: FacilityType;
  status: 'REPORTED' | 'TRIAGED' | 'DISPATCHED' | 'REROUTED';
  assignedAmbulanceId: string | null;
  assignedHospitalId: string | null;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  category:
    | 'AUDIT'
    | 'VOICE_INPUT'
    | 'BARGE_IN'
    | 'PII_MASK'
    | 'TRIAGE_SUGGESTION'
    | 'HITL_APPROVAL'
    | 'TOOL_CALL'
    | 'DISPATCH'
    | 'SURGE_ALERT'
    | 'REROUTE';
  message: string;
  details?: Record<string, unknown>;
}

/** Stated urban emergency response speed constant (Bengaluru central corridor average). */
export const URBAN_EMERGENCY_SPEED_KMH = 28;

/** Great-circle distance in kilometres between two [lat, lng] points. */
export function haversineKm(a: [number, number], b: [number, number]): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]);
  const lat1 = toRad(a[0]);
  const lat2 = toRad(b[0]);

  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Compute urban ambulance ETA in whole minutes (minimum 1 min) from distance in km. */
export function computeEtaMinutes(distanceKm: number, speedKmh = URBAN_EMERGENCY_SPEED_KMH): number {
  return Math.max(1, Math.ceil((distanceKm / speedKmh) * 60));
}

export function getFacilityBeds(hospital: Hospital, facility: FacilityType): number {
  if (facility === 'TRAUMA') return hospital.traumaBeds;
  if (facility === 'ICU') return hospital.icuBeds;
  return hospital.generalBeds;
}

export function setFacilityBeds(hospital: Hospital, facility: FacilityType, count: number): void {
  const safe = Math.max(0, count);
  if (facility === 'TRAUMA') hospital.traumaBeds = safe;
  else if (facility === 'ICU') hospital.icuBeds = safe;
  else hospital.generalBeds = safe;
}

export function decrementFacilityBed(hospital: Hospital, facility: FacilityType): void {
  const current = getFacilityBeds(hospital, facility);
  if (current > 0) {
    setFacilityBeds(hospital, facility, current - 1);
  }
}

// Initial default state (Bengaluru central coordinates: MG Road / Richmond area)
const INITIAL_INCIDENT: Incident = {
  id: 'INC-2026-911',
  location: [12.9750, 77.6050],
  address: 'MG Road Metro Station Junction, Bengaluru',
  reportedCondition: 'Pending Call Intake',
  severity: 'CRITICAL',
  requiredFacility: 'TRAUMA',
  status: 'REPORTED',
  assignedAmbulanceId: null,
  assignedHospitalId: null,
};

const INITIAL_HOSPITALS: Hospital[] = [
  {
    id: 'hosp-apollo',
    name: 'Apollo Speciality Hospital',
    location: [12.9720, 77.5780],
    address: 'Vittal Mallya / MG Road West',
    traumaBeds: 3,
    icuBeds: 5,
    generalBeds: 14,
    status: 'OPEN',
    distanceKm: 0, // recomputed from coordinates
  },
  {
    id: 'hosp-care',
    name: 'Care Super Speciality & Trauma Center',
    location: [12.9610, 77.6300],
    address: 'Indiranagar / Richmond East',
    traumaBeds: 5,
    icuBeds: 8,
    generalBeds: 20,
    status: 'OPEN',
    distanceKm: 0,
  },
  {
    id: 'hosp-fortis',
    name: 'Fortis Emergency Center',
    location: [12.9960, 77.5900],
    address: 'Cunningham Road Medical Hub',
    traumaBeds: 2,
    icuBeds: 4,
    generalBeds: 10,
    status: 'OPEN',
    distanceKm: 0,
  },
  {
    id: 'hosp-stphilo',
    name: 'St. Philomena Urgent Care',
    location: [12.9440, 77.6050],
    address: 'Hosur Road South Extension',
    traumaBeds: 0,
    icuBeds: 2,
    generalBeds: 8,
    status: 'OPEN',
    distanceKm: 0,
  },
];

const INITIAL_AMBULANCES: Ambulance[] = [
  {
    id: 'amb-als-01',
    callSign: 'Vani ALS-01',
    type: 'ALS',
    location: [12.9735, 77.6205],
    status: 'AVAILABLE',
    etaMinutes: 0, // recomputed from coordinates
    assignedHospitalId: null,
    incidentLocation: [12.9750, 77.6050],
  },
  {
    id: 'amb-bls-02',
    callSign: 'Vani BLS-02',
    type: 'BLS',
    location: [12.9560, 77.5840],
    status: 'AVAILABLE',
    etaMinutes: 0,
    assignedHospitalId: null,
    incidentLocation: [12.9750, 77.6050],
  },
  {
    id: 'amb-als-03',
    callSign: 'Vani ALS-03',
    type: 'ALS',
    location: [12.9930, 77.6240],
    status: 'AVAILABLE',
    etaMinutes: 0,
    assignedHospitalId: null,
    incidentLocation: [12.9750, 77.6050],
  },
];

function hydrateComputedMetrics(incident: Incident, hospitals: Hospital[], ambulances: Ambulance[]) {
  for (const h of hospitals) {
    h.distanceKm = Number(haversineKm(incident.location, h.location).toFixed(2));
  }
  for (const a of ambulances) {
    a.incidentLocation = [...incident.location] as [number, number];
    const dist = haversineKm(a.location, incident.location);
    a.etaMinutes = computeEtaMinutes(dist);
  }
}

interface MockDbStore {
  incident: Incident;
  hospitals: Hospital[];
  ambulances: Ambulance[];
  auditLogs: AuditLogEntry[];
}

declare global {
  var __aegisMockDb: MockDbStore | undefined;
}

function buildInitialStore(initMessage: string): MockDbStore {
  const incident: Incident = JSON.parse(JSON.stringify(INITIAL_INCIDENT));
  const hospitals: Hospital[] = JSON.parse(JSON.stringify(INITIAL_HOSPITALS));
  const ambulances: Ambulance[] = JSON.parse(JSON.stringify(INITIAL_AMBULANCES));
  hydrateComputedMetrics(incident, hospitals, ambulances);

  return {
    incident,
    hospitals,
    ambulances,
    auditLogs: [
      {
        id: `log-init-${Date.now()}`,
        timestamp: new Date().toLocaleTimeString(),
        category: 'AUDIT',
        message: initMessage,
      },
    ],
  };
}

function getStore(): MockDbStore {
  if (!globalThis.__aegisMockDb) {
    globalThis.__aegisMockDb = buildInitialStore(
      'Vani Emergency Dispatch System initialized. Telemetry live.'
    );
  }
  return globalThis.__aegisMockDb!;
}

export function getMockState() {
  const store = getStore();
  return {
    incident: store.incident,
    hospitals: store.hospitals,
    ambulances: store.ambulances,
    auditLogs: store.auditLogs,
  };
}

export function addAuditLog(
  category: AuditLogEntry['category'],
  message: string,
  details?: Record<string, unknown>
): AuditLogEntry {
  const store = getStore();
  const entry: AuditLogEntry = {
    id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    timestamp: new Date().toLocaleTimeString(),
    category,
    message,
    details,
  };
  store.auditLogs.unshift(entry);
  return entry;
}

/**
 * Select the nearest AVAILABLE ambulance by haversine distance to incident.location.
 * Prefers ALS units when severity is CRITICAL.
 */
export function selectNearestAmbulance(severity: SeverityLevel = 'CRITICAL'): Ambulance | null {
  const store = getStore();
  const available = store.ambulances.filter((a) => a.status === 'AVAILABLE');
  if (available.length === 0) return null;

  const pool =
    severity === 'CRITICAL'
      ? available.filter((a) => a.type === 'ALS').length > 0
        ? available.filter((a) => a.type === 'ALS')
        : available
      : available;

  const sorted = [...pool].sort(
    (a, b) =>
      haversineKm(a.location, store.incident.location) -
      haversineKm(b.location, store.incident.location)
  );
  return sorted[0] ?? null;
}

/**
 * Deterministic hospital capacity query ordered by:
 *   1. Available target beds > 0 and status === 'OPEN'
 *   2. Real haversine distance from incident.location (ascending)
 */
export function checkHospitalCapacity(facilityType: FacilityType = 'TRAUMA') {
  const store = getStore();
  return store.hospitals
    .map((h) => {
      const targetBeds = getFacilityBeds(h, facilityType);
      const distanceKm = Number(haversineKm(store.incident.location, h.location).toFixed(2));
      h.distanceKm = distanceKm;
      const isAvailable = targetBeds > 0 && h.status === 'OPEN';
      return {
        id: h.id,
        name: h.name,
        location: h.location,
        address: h.address,
        distanceKm,
        etaMinutes: computeEtaMinutes(distanceKm),
        traumaBeds: h.traumaBeds,
        icuBeds: h.icuBeds,
        generalBeds: h.generalBeds,
        targetBeds,
        facilityType,
        status: h.status,
        isAvailable,
      };
    })
    .sort((a, b) => {
      if (a.isAvailable !== b.isAvailable) return a.isAvailable ? -1 : 1;
      return a.distanceKm - b.distanceKm;
    });
}

export function dispatchAmbulance(
  ambulanceId?: string,
  hospitalId?: string,
  triageDetails?: { severity: string; condition: string; requiredFacility: string }
) {
  const store = getStore();

  const severity: SeverityLevel =
    triageDetails?.severity === 'HIGH' || triageDetails?.severity === 'MODERATE'
      ? triageDetails.severity
      : triageDetails?.severity === 'CRITICAL'
      ? 'CRITICAL'
      : store.incident.severity;

  const facility: FacilityType =
    triageDetails?.requiredFacility === 'ICU' ||
    triageDetails?.requiredFacility === 'GENERAL' ||
    triageDetails?.requiredFacility === 'TRAUMA'
      ? triageDetails.requiredFacility
      : store.incident.requiredFacility;

  const ambulance = ambulanceId
    ? store.ambulances.find((a) => a.id === ambulanceId)
    : selectNearestAmbulance(severity) || store.ambulances[0];

  if (!ambulance) {
    throw new Error('No available ambulance found');
  }

  let hospital = hospitalId ? store.hospitals.find((h) => h.id === hospitalId) : undefined;
  if (!hospital) {
    const ranked = checkHospitalCapacity(facility);
    const best = ranked.find((h) => h.isAvailable) || ranked[0];
    hospital = store.hospitals.find((h) => h.id === best.id);
  }
  if (!hospital) {
    throw new Error('No hospital found');
  }

  // Recompute real ETA from ambulance -> incident -> hospital
  const ambToIncKm = haversineKm(ambulance.location, store.incident.location);
  const incToHospKm = haversineKm(store.incident.location, hospital.location);
  hospital.distanceKm = Number(incToHospKm.toFixed(2));
  ambulance.etaMinutes = computeEtaMinutes(ambToIncKm + incToHospKm);
  ambulance.status = 'EN_ROUTE';
  ambulance.assignedHospitalId = hospital.id;

  store.incident.assignedAmbulanceId = ambulance.id;
  store.incident.assignedHospitalId = hospital.id;
  store.incident.status = 'DISPATCHED';
  store.incident.severity = severity;
  store.incident.requiredFacility = facility;
  if (triageDetails?.condition) {
    store.incident.reportedCondition = triageDetails.condition;
  }

  // Reserve 1 bed of the required facility type (not always trauma!)
  decrementFacilityBed(hospital, facility);

  const remainingTargetBeds = getFacilityBeds(hospital, facility);

  addAuditLog(
    'DISPATCH',
    `DISPATCH CONFIRMED: ${ambulance.callSign} (${ambulance.type}) assigned to incident. Destination: ${hospital.name} (${facility} bay reserved, ${remainingTargetBeds} ${facility} beds remaining). ETA: ${ambulance.etaMinutes} mins.`,
    {
      ambulanceId: ambulance.id,
      hospitalId: hospital.id,
      facility,
      remainingTargetBeds,
      etaMinutes: ambulance.etaMinutes,
      severity: store.incident.severity,
    }
  );

  return {
    ambulance,
    hospital,
    incident: store.incident,
  };
}

export function simulateHospitalSurge(hospitalId: string) {
  const store = getStore();
  const hospital = store.hospitals.find((h) => h.id === hospitalId);
  if (!hospital) {
    throw new Error(`Hospital ${hospitalId} not found`);
  }

  const facility: FacilityType = store.incident.requiredFacility || 'TRAUMA';

  // Mark assigned hospital saturated for this facility (0 beds + SURGE_FULL)
  setFacilityBeds(hospital, facility, 0);
  hospital.status = 'SURGE_FULL';

  addAuditLog(
    'SURGE_ALERT',
    `CHAOS EVENT: ${hospital.name} declared CODE BLACK / MASS SURGE. ${facility} beds dropped to 0!`,
    { hospitalId: hospital.id, facility, previousStatus: 'OPEN', newStatus: 'SURGE_FULL' }
  );

  // Pick nearest OPEN hospital with available beds of incident.requiredFacility
  const candidates = store.hospitals
    .filter(
      (h) =>
        h.id !== hospitalId &&
        h.status === 'OPEN' &&
        getFacilityBeds(h, facility) > 0
    )
    .sort(
      (a, b) =>
        haversineKm(store.incident.location, a.location) -
        haversineKm(store.incident.location, b.location)
    );

  const fallbackHospital = candidates[0];
  if (!fallbackHospital) {
    throw new Error(`No OPEN regional hospital has available ${facility} beds`);
  }

  const assignedAmb = store.ambulances.find(
    (a) => a.id === store.incident.assignedAmbulanceId || a.status === 'EN_ROUTE'
  );

  const prevDistKm = haversineKm(store.incident.location, hospital.location);
  const newDistKm = haversineKm(store.incident.location, fallbackHospital.location);
  fallbackHospital.distanceKm = Number(newDistKm.toFixed(2));

  const deltaKm = Math.max(0, newDistKm - prevDistKm);
  const addedEta = computeEtaMinutes(deltaKm);
  const newEta = (assignedAmb ? assignedAmb.etaMinutes : computeEtaMinutes(prevDistKm)) + addedEta;

  if (assignedAmb) {
    assignedAmb.assignedHospitalId = fallbackHospital.id;
    assignedAmb.status = 'REROUTED';
    assignedAmb.etaMinutes = newEta;
  }

  store.incident.assignedHospitalId = fallbackHospital.id;
  store.incident.status = 'REROUTED';

  // Reserve 1 bed of incident.requiredFacility in the new hospital
  decrementFacilityBed(fallbackHospital, facility);
  const remainingBeds = getFacilityBeds(fallbackHospital, facility);

  const rerouteReason = `${hospital.name} ${facility} beds dropped to 0 (Surge Saturated); rerouting to nearest open facility ${fallbackHospital.name} (${fallbackHospital.distanceKm} km), +${addedEta} min ETA, ${facility} bay confirmed (${remainingBeds} ${facility} beds remaining).`;

  addAuditLog('REROUTE', `AUTOMATED REROUTE: ${rerouteReason}`, {
    previousHospitalId: hospital.id,
    newHospitalId: fallbackHospital.id,
    facility,
    remainingBeds,
    newEta,
    rerouteReason,
  });

  return {
    previousHospital: hospital,
    newHospital: fallbackHospital,
    rerouteReason,
    ambulance: assignedAmb,
    incident: store.incident,
  };
}

export function resetMockDb() {
  globalThis.__aegisMockDb = buildInitialStore(
    'System state reset to initial factory benchmarks. All 4 hospitals re-opened with default bed capacities.'
  );
  return getMockState();
}
