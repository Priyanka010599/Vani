import { NextResponse } from 'next/server';
import { addAuditLog, checkHospitalCapacity, getMockState } from '@/lib/mockDb';

type Facility = 'TRAUMA' | 'ICU' | 'GENERAL';
type Severity = 'CRITICAL' | 'HIGH' | 'MODERATE';

function normalizeFacility(val: unknown): Facility {
  if (val === 'ICU' || val === 'GENERAL' || val === 'TRAUMA') return val;
  return 'TRAUMA';
}

function normalizeSeverity(val: unknown): Severity {
  if (val === 'CRITICAL' || val === 'HIGH' || val === 'MODERATE') return val;
  return 'CRITICAL';
}

export async function POST(
  req: Request,
  context: { params: Promise<{ name: string }> }
) {
  const startedAt = Date.now();
  try {
    const { name } = await context.params;
    const body = await req.json().catch(() => ({}));
    const args = (body?.args && typeof body.args === 'object' ? body.args : body) as Record<
      string,
      unknown
    >;

    if (name === 'suggest_triage') {
      const triage = {
        severity: normalizeSeverity(args.severity),
        suspected_condition:
          typeof args.suspected_condition === 'string' && args.suspected_condition.trim()
            ? args.suspected_condition.trim()
            : 'Acute Emergency',
        required_facility: normalizeFacility(args.required_facility),
        confidence_note:
          typeof args.confidence_note === 'string' && args.confidence_note.trim()
            ? args.confidence_note.trim()
            : 'Assessed via Gemini Live audio session.',
      };

      const state = getMockState();
      state.incident.severity = triage.severity;
      state.incident.reportedCondition = triage.suspected_condition;
      state.incident.requiredFacility = triage.required_facility;
      if (state.incident.status === 'REPORTED') {
        state.incident.status = 'TRIAGED';
      }

      addAuditLog(
        'TRIAGE_SUGGESTION',
        `TOOL [suggest_triage]: ${triage.severity} | ${triage.suspected_condition} | Facility: ${triage.required_facility}`,
        { triage }
      );

      return NextResponse.json({
        success: true,
        tool: name,
        result: { recorded: true, triage },
        durationMs: Date.now() - startedAt,
      });
    }

    if (name === 'check_hospital_capacity') {
      const facilityType = normalizeFacility(args.facilityType);
      const hospitals = checkHospitalCapacity(facilityType);
      const state = getMockState();
      const availableAmbulances = state.ambulances.filter((a) => a.status === 'AVAILABLE');

      addAuditLog(
        'TOOL_CALL',
        `TOOL [check_hospital_capacity]: Queried live ${facilityType} beds across ${hospitals.length} hospitals (${hospitals.filter((h) => h.isAvailable).length} open) & ${availableAmbulances.length} available ambulances.`,
        { facilityType, hospitalsCount: hospitals.length, availableAmbulances: availableAmbulances.length }
      );

      return NextResponse.json({
        success: true,
        tool: name,
        result: {
          facilityType,
          hospitals,
          availableAmbulances,
        },
        durationMs: Date.now() - startedAt,
      });
    }

    if (name === 'propose_dispatch') {
      const state = getMockState();
      const hospitalId = typeof args.hospitalId === 'string' ? args.hospitalId : '';
      const ambulanceId = typeof args.ambulanceId === 'string' ? args.ambulanceId : '';
      const reason =
        typeof args.reason === 'string' && args.reason.trim()
          ? args.reason.trim()
          : 'Proposed by Gemini Live based on verified capacity and proximity.';

      const hospital = state.hospitals.find((h) => h.id === hospitalId);
      const ambulance = state.ambulances.find((a) => a.id === ambulanceId);

      if (!hospital) {
        return NextResponse.json(
          {
            success: false,
            tool: name,
            error: `Unknown hospitalId "${hospitalId}". Call check_hospital_capacity first and choose a valid ID.`,
            durationMs: Date.now() - startedAt,
          },
          { status: 400 }
        );
      }

      if (!ambulance) {
        return NextResponse.json(
          {
            success: false,
            tool: name,
            error: `Unknown ambulanceId "${ambulanceId}". Call check_hospital_capacity first and choose an available ambulance ID.`,
            durationMs: Date.now() - startedAt,
          },
          { status: 400 }
        );
      }

      if (ambulance.status !== 'AVAILABLE') {
        return NextResponse.json(
          {
            success: false,
            tool: name,
            error: `Ambulance "${ambulanceId}" is not available (status: ${ambulance.status}). Call check_hospital_capacity again and choose an available ambulance ID.`,
            durationMs: Date.now() - startedAt,
          },
          { status: 400 }
        );
      }

      addAuditLog(
        'TOOL_CALL',
        `TOOL [propose_dispatch]: Proposed ${ambulance.callSign} -> ${hospital.name} (awaiting HITL approval). Reason: ${reason}`,
        { hospitalId: hospital.id, ambulanceId: ambulance.id, reason, status: 'AWAITING_HITL' }
      );

      return NextResponse.json({
        success: true,
        tool: name,
        result: {
          status: 'PROPOSED_AWAITING_DISPATCHER_APPROVAL',
          hospital,
          ambulance,
          reason,
        },
        durationMs: Date.now() - startedAt,
      });
    }

    return NextResponse.json(
      { success: false, error: `Unknown tool "${name}".` },
      { status: 404 }
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Tool execution error';
    console.error('Tool API error:', error);
    return NextResponse.json(
      { success: false, error: message, durationMs: Date.now() - startedAt },
      { status: 500 }
    );
  }
}
