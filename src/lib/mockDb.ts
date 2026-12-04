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
  severity: 'CRITICAL' | 'HIGH' | 'MODERATE';
  requiredFacility: 'TRAUMA' | 'ICU' | 'GENERAL';
  status: 'REPORTED' | 'TRIAGED' | 'DISPATCHED' | 'REROUTED';
  assignedAmbulanceId: string | null;
  assignedHospitalId: string | null;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  category: 'AUDIT' | 'VOICE_INPUT' | 'BARGE_IN' | 'PII_MASK' | 'TRIAGE_SUGGESTION' | 'HITL_APPROVAL' | 'TOOL_CALL' | 'DISPATCH' | 'SURGE_ALERT' | 'REROUTE';
  message: string;
  details?: Record<string, unknown>;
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
    distanceKm: 1.8,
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
    distanceKm: 2.3,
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
    distanceKm: 3.1,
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
    distanceKm: 4.5,
  },
];

const INITIAL_AMBULANCES: Ambulance[] = [
  {
    id: 'amb-als-01',
    callSign: 'Vani ALS-01',
    type: 'ALS',
    location: [12.9820, 77.6180],
    status: 'AVAILABLE',
    etaMinutes: 4,
    assignedHospitalId: null,
    incidentLocation: [12.9750, 77.6050],
  },
  {
    id: 'amb-bls-02',
    callSign: 'Vani BLS-02',
    type: 'BLS',
    location: [12.9560, 77.5840],
    status: 'AVAILABLE',
    etaMinutes: 7,
    assignedHospitalId: null,
    incidentLocation: [12.9750, 77.6050],
  },
  {
    id: 'amb-als-03',
    callSign: 'Vani ALS-03',
    type: 'ALS',
    location: [12.9930, 77.6240],
    status: 'AVAILABLE',
    etaMinutes: 12,
    assignedHospitalId: null,
    incidentLocation: [12.9750, 77.6050],
  },
];

// Persistent state using globalThis to survive Next.js dev server hot reload
interface MockDbStore {
  incident: Incident;
  hospitals: Hospital[];
  ambulances: Ambulance[];
  auditLogs: AuditLogEntry[];
}

declare global {
  // eslint-disable-next-line no-var
  var __aegisMockDb: MockDbStore | undefined;
}

function getStore(): MockDbStore {
  if (!globalThis.__aegisMockDb) {
    globalThis.__aegisMockDb = {
      incident: JSON.parse(JSON.stringify(INITIAL_INCIDENT)),
      hospitals: JSON.parse(JSON.stringify(INITIAL_HOSPITALS)),
      ambulances: JSON.parse(JSON.stringify(INITIAL_AMBULANCES)),
      auditLogs: [
        {
          id: 'log-init',
          timestamp: new Date().toLocaleTimeString(),
          category: 'AUDIT' as const,
          message: 'Vani Emergency Dispatch System initialized. Telemetry live.',
        },
      ],
    };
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

export function checkHospitalCapacity(facilityType: 'TRAUMA' | 'ICU' | 'GENERAL' = 'TRAUMA') {
  const store = getStore();
  // Return all hospitals sorted by available target beds and proximity
  return store.hospitals.map((h) => {
    let targetBeds = h.generalBeds;
    if (facilityType === 'TRAUMA') targetBeds = h.traumaBeds;
    if (facilityType === 'ICU') targetBeds = h.icuBeds;

    const isAvailable = targetBeds > 0 && h.status === 'OPEN';
    return {
      id: h.id,
      name: h.name,
      location: h.location,
      distanceKm: h.distanceKm,
      traumaBeds: h.traumaBeds,
      icuBeds: h.icuBeds,
      generalBeds: h.generalBeds,
      targetBeds,
      status: h.status,
      isAvailable,
    };
  });
}

export function dispatchAmbulance(
  ambulanceId?: string,
  hospitalId?: string,
  triageDetails?: { severity: string; condition: string; requiredFacility: string }
) {
  const store = getStore();
  const ambulance = ambulanceId
    ? store.ambulances.find((a) => a.id === ambulanceId)
    : store.ambulances.find((a) => a.status === 'AVAILABLE' && a.type === 'ALS') ||
      store.ambulances[0];

  if (!ambulance) {
    throw new Error('No available ambulance found');
  }

  // Pick best available hospital if not provided
  let hospital = store.hospitals.find((h) => h.id === hospitalId);
  if (!hospital) {
    const available = store.hospitals.filter(
      (h) => h.traumaBeds > 0 && h.status === 'OPEN'
    );
    hospital = available[0] || store.hospitals[0];
  }

  ambulance.status = 'EN_ROUTE';
  ambulance.assignedHospitalId = hospital.id;

  store.incident.assignedAmbulanceId = ambulance.id;
  store.incident.assignedHospitalId = hospital.id;
  store.incident.status = 'DISPATCHED';
  if (triageDetails) {
    store.incident.reportedCondition = triageDetails.condition;
    store.incident.severity = triageDetails.severity as 'CRITICAL' | 'HIGH' | 'MODERATE';
    store.incident.requiredFacility = triageDetails.requiredFacility as 'TRAUMA' | 'ICU' | 'GENERAL';
  }

  // Decrement 1 bed as reserved
  if (hospital.traumaBeds > 0) hospital.traumaBeds -= 1;

  addAuditLog(
    'DISPATCH',
    `DISPATCH CONFIRMED: ${ambulance.callSign} (${ambulance.type}) assigned to incident. Destination: ${hospital.name}. ETA: ${ambulance.etaMinutes} mins.`,
    {
      ambulanceId: ambulance.id,
      hospitalId: hospital.id,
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

  // Force beds to 0 and status to SURGE_FULL
  hospital.traumaBeds = 0;
  hospital.icuBeds = 0;
  hospital.status = 'SURGE_FULL';

  addAuditLog(
    'SURGE_ALERT',
    `CHAOS EVENT: ${hospital.name} declared CODE BLACK / MASS SURGE. Trauma & ICU beds dropped to 0!`,
    { hospitalId: hospital.id, previousStatus: 'OPEN', newStatus: 'SURGE_FULL' }
  );

  // Find next best hospital with available trauma/ICU beds
  const alternativeHospitals = store.hospitals
    .filter((h) => h.id !== hospitalId && h.status === 'OPEN' && h.traumaBeds > 0)
    .sort((a, b) => b.traumaBeds - a.traumaBeds);

  const fallbackHospital = alternativeHospitals[0] || store.hospitals.find((h) => h.id !== hospitalId && h.generalBeds > 0);

  if (!fallbackHospital) {
    throw new Error('All regional hospitals fully saturated');
  }

  // Update current assigned ambulance and incident
  const assignedAmb = store.ambulances.find(
    (a) => a.id === store.incident.assignedAmbulanceId || a.status === 'EN_ROUTE'
  );

  const previousHospitalName = hospital.name;
  const newHospitalName = fallbackHospital.name;
  const addedEta = Math.round((fallbackHospital.distanceKm - hospital.distanceKm) * 2.5);
  const newEta = (assignedAmb ? assignedAmb.etaMinutes : 4) + Math.max(2, addedEta);

  if (assignedAmb) {
    assignedAmb.assignedHospitalId = fallbackHospital.id;
    assignedAmb.status = 'REROUTED';
    assignedAmb.etaMinutes = newEta;
  }

  store.incident.assignedHospitalId = fallbackHospital.id;
  store.incident.status = 'REROUTED';

  // Reserve a bed in new hospital
  if (fallbackHospital.traumaBeds > 0) fallbackHospital.traumaBeds -= 1;

  const rerouteReason = `${previousHospitalName} Trauma & ICU beds dropped to 0 (Surge Saturated); rerouting to ${newHospitalName}, +${Math.max(2, addedEta)} min ETA, Trauma bay confirmed (${fallbackHospital.traumaBeds} beds remaining).`;

  addAuditLog(
    'REROUTE',
    `AUTOMATED REROUTE: ${rerouteReason}`,
    {
      previousHospitalId: hospital.id,
      newHospitalId: fallbackHospital.id,
      newEta,
      rerouteReason,
    }
  );

  return {
    previousHospital: hospital,
    newHospital: fallbackHospital,
    rerouteReason,
    ambulance: assignedAmb,
    incident: store.incident,
  };
}

export function resetMockDb() {
  globalThis.__aegisMockDb = {
    incident: JSON.parse(JSON.stringify(INITIAL_INCIDENT)),
    hospitals: JSON.parse(JSON.stringify(INITIAL_HOSPITALS)),
    ambulances: JSON.parse(JSON.stringify(INITIAL_AMBULANCES)),
    auditLogs: [
      {
        id: `log-reset-${Date.now()}`,
        timestamp: new Date().toLocaleTimeString(),
        category: 'AUDIT',
        message: 'System state reset to initial factory benchmarks. All 4 hospitals re-opened with default bed capacities.',
      },
    ],
  };
  return getMockState();
}
