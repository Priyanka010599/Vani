import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { DEFAULT_LIVE_MODEL, buildBaseLiveConfig } from '@/lib/liveConfig';
import { addAuditLog } from '@/lib/mockDb';

export async function POST() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.trim() === '' || apiKey === 'your_gemini_api_key_here') {
    return NextResponse.json(
      {
        success: false,
        error:
          'GEMINI_API_KEY is not configured on the server. Add it to .env.local (or Cloud Run env vars) to start a live Gemini audio session.',
      },
      { status: 503 }
    );
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { apiVersion: 'v1alpha' },
    });

    const model = process.env.GEMINI_LIVE_MODEL || DEFAULT_LIVE_MODEL;
    const now = Date.now();
    const newSessionExpireTime = new Date(now + 60 * 1000).toISOString(); // 1 min to initiate
    const expireTime = new Date(now + 15 * 60 * 1000).toISOString(); // 15 min max session

    const token = await ai.authTokens.create({
      config: {
        uses: 1,
        newSessionExpireTime,
        expireTime,
        liveConnectConstraints: {
          model,
          config: buildBaseLiveConfig(),
        },
      },
    });

    if (!token.name) {
      return NextResponse.json(
        { success: false, error: 'Gemini authTokens.create did not return a token name.' },
        { status: 502 }
      );
    }

    addAuditLog(
      'VOICE_INPUT',
      `Ephemeral Live API token minted (single-use, 15m TTL) for model ${model}.`,
      { model, uses: 1, expireTime }
    );

    return NextResponse.json(
      {
        success: true,
        token: token.name,
        model,
        expireTime,
        newSessionExpireTime,
      },
      {
        headers: { 'Cache-Control': 'no-store, max-age=0' },
      }
    );
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : 'Failed to mint Gemini Live ephemeral token';
    console.error('Live token mint error:', error);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
