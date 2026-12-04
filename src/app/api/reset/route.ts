import { NextResponse } from 'next/server';
import { resetMockDb } from '@/lib/mockDb';

export async function POST() {
  try {
    const freshState = resetMockDb();
    return NextResponse.json({
      success: true,
      message: 'Demo state reset successfully.',
      data: freshState,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error during reset';
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 }
    );
  }
}
