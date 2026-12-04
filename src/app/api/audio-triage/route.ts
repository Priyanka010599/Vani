import { NextResponse } from 'next/server';
import { maskPII } from '@/lib/pii';
import { runOrchestrator, transcribeAndExtractFromAudio } from '@/lib/gemini';
import { addAuditLog } from '@/lib/mockDb';

export async function POST(req: Request) {
  const reqStart = Date.now();
  try {
    const body = await req.json();
    const isBargeIn = Boolean(body.isBargeIn);
    const language = typeof body.language === 'string' ? body.language : 'Hinglish';
    let rawTranscript = '';

    if (body.audioBase64) {
      rawTranscript = await transcribeAndExtractFromAudio(
        body.audioBase64,
        body.mimeType || 'audio/webm'
      );
    } else if (body.text) {
      rawTranscript = body.text;
    } else {
      rawTranscript =
        'Hello, main Rajesh bol raha hoon, phone 9876543210. MG Road pe accident hua hai, patient ko chest pain aur heavy bleeding hai.';
    }

    // 1. Audit log raw intake or mid-sentence barge-in interruption
    if (isBargeIn) {
      addAuditLog(
        'BARGE_IN',
        `MID-SENTENCE BARGE-IN (${language}): Caller interrupted Vani voice response. Speech halted immediately; re-triaging live.`,
        { language, interrupted: true }
      );
    } else {
      addAuditLog(
        'VOICE_INPUT',
        `Voice transmission received (${language}, ${rawTranscript.length} chars). Initiating real-time PII filter.`
      );
    }

    // 2. Mask PII before passing to orchestrator or audit log
    const piiResult = maskPII(rawTranscript);

    addAuditLog(
      'PII_MASK',
      `PII MASK APPLIED: Redacted ${piiResult.redactedCount} item(s). Sanitized payload passed to Gemini Orchestrator.`,
      { redactedCount: piiResult.redactedCount }
    );

    // 3. Run Gemini Orchestrator with the masked payload
    const orchestration = await runOrchestrator(piiResult.masked, {
      isBargeIn,
      language,
    });

    const totalLatencyMs = Math.max(45, Date.now() - reqStart);

    return NextResponse.json({
      success: true,
      rawTranscript,
      maskedPayload: piiResult.masked,
      piiResult,
      orchestration,
      latencyMs: totalLatencyMs,
      isBargeIn,
      language,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error during audio triage';
    console.error('Audio triage error:', error);
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 }
    );
  }
}
