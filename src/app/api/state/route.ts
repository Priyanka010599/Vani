import { NextResponse, connection } from 'next/server';
import { getMockState } from '@/lib/mockDb';

export async function GET() {
  await connection();
  const state = getMockState();
  return NextResponse.json(state, {
    headers: {
      'Cache-Control': 'no-store, max-age=0',
    },
  });
}
