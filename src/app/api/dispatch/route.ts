import { NextResponse } from 'next/server';
import { dispatchAmbulance, addAuditLog } from '@/lib/mockDb';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { ambulanceId, hospitalId, triageDetails, approvedSeverity, dispatcherNotes } = body;

    // Log HITL approval action
    addAuditLog(
      'HITL_APPROVAL',
      `DISPATCHER APPROVED: Triage severity confirmed as [${approvedSeverity || triageDetails?.severity}]. Authorization granted for immediate emergency transport.`,
      {
        approvedSeverity: approvedSeverity || triageDetails?.severity,
        dispatcherNotes: dispatcherNotes || 'Standard Dispatch Protocol',
      }
    );

    const dispatchResult = dispatchAmbulance(ambulanceId, hospitalId, {
      severity: approvedSeverity || triageDetails?.severity || 'CRITICAL',
      condition: triageDetails?.suspected_condition || 'Acute Trauma',
      requiredFacility: triageDetails?.required_facility || 'TRAUMA',
    });

    return NextResponse.json({
      success: true,
      data: dispatchResult,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error during dispatch execution';
    console.error('Dispatch API error:', error);
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 }
    );
  }
}
