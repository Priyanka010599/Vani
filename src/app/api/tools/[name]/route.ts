import { NextResponse } from 'next/server';
import { addAuditLog, checkHospitalCapacity, getMockState } from '@/lib/mockDb';

const VALID_FACILITIES = ['TRAUMA', 'ICU', 'GENERAL'] as const;
const VALID_SEVERITIES = ['CRITICAL', 'HIGH', 'MODERATE'] as const;

type Facility = (typeof VALID_FACILITIES)[number];
type Severity = (typeof VALID_SEVERITIES)[number];

function isValidFacility(val: unknown): val is Facility {
  return typeof val === 'string' && (VALID_FACILITIES as readonly string[]).includes(val);
}

function isValidSeverity(val: unknown): val is Severity {
  return typeof val === 'string' && (VALID_SEVERITIES as readonly string[]).includes(val);
}

function isNonEmptyString(val: unknown): val is string {
  return typeof val === 'string' && val.trim().length > 0;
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
      if (!isValidSeverity(args.severity)) {
        return NextResponse.json(
          {
            success: false,
            tool: name,
            error: `severity required, one of ${VALID_SEVERITIES.join(', ')}`,
            durationMs: Date.now() - startedAt,
          },
          { status: 400 }
        );
      }

      if (!isNonEmptyString(args.suspected_condition)) {
        return NextResponse.json(
          {
            success: false,
            tool: name,
            error: 'suspected_condition required (non-empty string)',
            durationMs: Date.now() - startedAt,
          },
          { status: 400 }
        );
      }

      if (!isValidFacility(args.required_facility)) {
        return NextResponse.json(
          {
            success: false,
            tool: name,
            error: `required_facility required, one of ${VALID_FACILITIES.join(', ')}`,
            durationMs: Date.now() - startedAt,
          },
          { status: 400 }
        );
      }

      if (!isNonEmptyString(args.confidence_note)) {
        return NextResponse.json(
          {
            success: false,
            tool: name,
            error: 'confidence_note required (non-empty string)',
            durationMs: Date.now() - startedAt,
          },
          { status: 400 }
        );
      }

      const triage = {
        severity: args.severity,
        suspected_condition: args.suspected_condition.trim(),
        required_facility: args.required_facility,
        confidence_note: args.confidence_note.trim(),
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
      if (!isValidFacility(args.facilityType)) {
        return NextResponse.json(
          {
            success: false,
            tool: name,
            error: `facilityType required, one of ${VALID_FACILITIES.join(', ')}`,
            durationMs: Date.now() - startedAt,
          },
          { status: 400 }
        );
      }

      const facilityType = args.facilityType;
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
      const hospitalId = isNonEmptyString(args.hospitalId) ? args.hospitalId.trim() : '';
      const ambulanceId = isNonEmptyString(args.ambulanceId) ? args.ambulanceId.trim() : '';

      if (!isNonEmptyString(args.reason)) {
        return NextResponse.json(
          {
            success: false,
            tool: name,
            error: 'reason required (non-empty string explaining hospital and ambulance choice)',
            durationMs: Date.now() - startedAt,
          },
          { status: 400 }
        );
      }
      const reason = args.reason.trim();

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
