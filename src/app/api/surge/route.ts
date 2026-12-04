import { NextResponse } from 'next/server';
import { simulateHospitalSurge, getMockState } from '@/lib/mockDb';

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    let hospitalId = body.hospitalId;

    if (!hospitalId) {
      const state = getMockState();
      hospitalId = state.incident.assignedHospitalId || 'hosp-apollo';
    }

    const rerouteResult = simulateHospitalSurge(hospitalId);

    return NextResponse.json({
      success: true,
      data: rerouteResult,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error during surge simulation';
    console.error('Surge API error:', error);
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 }
    );
  }
}
