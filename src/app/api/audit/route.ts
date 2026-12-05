import { NextResponse } from 'next/server';
import { addAuditLog, type AuditLogEntry } from '@/lib/mockDb';

const ALLOWED_CATEGORIES: ReadonlySet<AuditLogEntry['category']> = new Set([
  'AUDIT',
  'VOICE_INPUT',
  'BARGE_IN',
  'PII_MASK',
  'TRIAGE_SUGGESTION',
  'HITL_APPROVAL',
  'TOOL_CALL',
  'DISPATCH',
  'SURGE_ALERT',
  'REROUTE',
]);

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const category = body.category as AuditLogEntry['category'];
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    const details =
      body.details && typeof body.details === 'object'
        ? (body.details as Record<string, unknown>)
        : undefined;

    if (!ALLOWED_CATEGORIES.has(category) || !message) {
      return NextResponse.json(
        { success: false, error: 'Valid category and non-empty message are required.' },
        { status: 400 }
      );
    }

    const entry = addAuditLog(category, message, details);
    return NextResponse.json({ success: true, entry });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to record audit entry';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
