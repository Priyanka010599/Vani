import { NextResponse } from 'next/server';
import { maskPII } from '@/lib/pii';
import { runOfflineScriptedDemo } from '@/lib/gemini';
import { addAuditLog } from '@/lib/mockDb';

/**
 * Offline scripted demo endpoint only.
 * Live voice calls use Gemini Live API (/api/live-token + /api/tools/[name]).
 */
export async function POST(req: Request) {
  const reqStart = Date.now();
  try {
    const body = await req.json();
    const language = typeof body.language === 'string' ? body.language : 'Hinglish';
    const rawTranscript = typeof body.text === 'string' ? body.text.trim() : '';

    if (!rawTranscript) {
      return NextResponse.json(
        { success: false, error: 'Offline scripted demo requires a non-empty text transcript.' },
        { status: 400 }
      );
    }

    addAuditLog(
      'VOICE_INPUT',
      `Offline scripted demo invoked (${language}, ${rawTranscript.length} chars).`
    );

    const piiResult = maskPII(rawTranscript);

    addAuditLog(
      'PII_MASK',
      `PII MASK APPLIED: Redacted ${piiResult.redactedCount} item(s) before logging.`,
      { redactedCount: piiResult.redactedCount }
    );

    const orchestration = runOfflineScriptedDemo(piiResult.masked);
    const totalLatencyMs = Date.now() - reqStart;

    return NextResponse.json({
      success: true,
      rawTranscript,
      maskedPayload: piiResult.masked,
      piiResult,
      orchestration,
      latencyMs: totalLatencyMs,
      language,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error during offline demo';
    console.error('Offline demo error:', error);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
