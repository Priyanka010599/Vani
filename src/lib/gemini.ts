import { checkHospitalCapacity, addAuditLog, getMockState, selectNearestAmbulance } from './mockDb';

export interface TriageResult {
  severity: 'CRITICAL' | 'HIGH' | 'MODERATE';
  suspected_condition: string;
  required_facility: 'TRAUMA' | 'ICU' | 'GENERAL';
  confidence_note: string;
}

export interface OrchestrationResult {
  triage: TriageResult;
  hospitalCapacity: ReturnType<typeof checkHospitalCapacity>;
  recommendedHospital: ReturnType<typeof checkHospitalCapacity>[0];
  selectedAmbulance: ReturnType<typeof getMockState>['ambulances'][0];
  toolCallLogs: Array<{
    tool: string;
    input: unknown;
    output: unknown;
    durationMs?: number;
  }>;
  latencyMs: number;
  modelMode: 'GEMINI_LIVE' | 'DETERMINISTIC_FALLBACK';
  voiceReply: string;
}

/**
 * Offline deterministic heuristic used ONLY by the explicitly-labelled
 * "Replay scripted demo (offline)" path when no Live API session is active.
 * Live voice calls use Gemini Live API + /api/tools/[name] directly.
 */
export function offlineScriptedTriage(maskedTranscript: string): TriageResult {
  const text = maskedTranscript.toLowerCase();
  if (
    text.includes('unconscious') ||
    text.includes('cardiac arrest') ||
    text.includes('collapse') ||
    text.includes('breathing problem') ||
    text.includes('icu')
  ) {
    return {
      severity: 'CRITICAL',
      suspected_condition: 'Acute Cardiopulmonary Collapse / Suspected Cardiac Arrest',
      required_facility: 'ICU',
      confidence_note:
        'Offline scripted demo classification: urgent cardiac/airway cues detected.',
    };
  }
  if (
    text.includes('chest pain') ||
    text.includes('heavy bleeding') ||
    text.includes('accident') ||
    text.includes('blood')
  ) {
    return {
      severity: 'CRITICAL',
      suspected_condition: 'Acute Poly-Trauma with Severe Hemorrhage & Cardiac Distress',
      required_facility: 'TRAUMA',
      confidence_note:
        'Offline scripted demo classification: trauma + hemorrhage keywords detected.',
    };
  }
  if (text.includes('fracture') || text.includes('burn') || text.includes('breathing')) {
    return {
      severity: 'HIGH',
      suspected_condition: 'Orthopedic / Respiratory Emergency',
      required_facility: 'ICU',
      confidence_note: 'Offline scripted demo classification: high-priority distress.',
    };
  }
  return {
    severity: 'MODERATE',
    suspected_condition: 'Non-life-threatening Injury / Routine Emergency',
    required_facility: 'GENERAL',
    confidence_note: 'Offline scripted demo classification: stable vitals reported.',
  };
}

export function runOfflineScriptedDemo(maskedTranscript: string): OrchestrationResult {
  const startedAt = Date.now();
  const toolCallLogs: OrchestrationResult['toolCallLogs'] = [];

  const t0 = Date.now();
  const triage = offlineScriptedTriage(maskedTranscript);
  toolCallLogs.push({
    tool: 'suggest_triage',
    input: { transcript: maskedTranscript },
    output: triage,
    durationMs: Date.now() - t0,
  });

  const t1 = Date.now();
  const capacity = checkHospitalCapacity(triage.required_facility);
  toolCallLogs.push({
    tool: 'check_hospital_capacity',
    input: { facilityType: triage.required_facility },
    output: capacity,
    durationMs: Date.now() - t1,
  });

  addAuditLog(
    'TOOL_CALL',
    `OFFLINE DEMO [check_hospital_capacity]: Verified live beds for [${triage.required_facility}] across ${capacity.length} hospitals.`,
    { facilityType: triage.required_facility, countChecked: capacity.length, offlineDemo: true }
  );

  const availableHospitals = capacity.filter((h) => h.isAvailable);
  const recommendedHospital = availableHospitals[0] || capacity[0];

  const mockState = getMockState();
  const selectedAmbulance =
    selectNearestAmbulance(triage.severity) || mockState.ambulances[0];

  const latencyMs = Date.now() - startedAt;

  addAuditLog(
    'TRIAGE_SUGGESTION',
    `OFFLINE DEMO TRIAGE (${latencyMs}ms): ${triage.severity} | ${triage.suspected_condition} | Facility: ${triage.required_facility}`,
    { triage, latencyMs, modelMode: 'DETERMINISTIC_FALLBACK' }
  );

  return {
    triage,
    hospitalCapacity: capacity,
    recommendedHospital,
    selectedAmbulance,
    toolCallLogs,
    latencyMs,
    modelMode: 'DETERMINISTIC_FALLBACK',
    voiceReply: `Offline demo: ${triage.severity} ${triage.required_facility} recommended at ${recommendedHospital.name} (${recommendedHospital.targetBeds} beds). Awaiting dispatcher approval.`,
  };
}
