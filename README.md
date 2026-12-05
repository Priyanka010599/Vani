# Vani — Real-Time Vernacular Voice AI for 108 Emergency Dispatch

> **Built with Google Gemini: Voice & Conversational AI Challenge**  
> **Live Cloud Run App:** https://aegis-voice-638103577393.asia-south1.run.app/  
> **GitHub Repository:** https://github.com/Priyanka010599/Vani

**Vani** is a single-screen, real-time vernacular 108 emergency-dispatch voice agent powered by the **Gemini Live API** (native audio-to-audio). Callers speak naturally in Hinglish, Tanglish, Telugu, Kannada, Malayalam, Marathi, Bengali, Hindi, or English—even over background street/siren noise—while Gemini Live streams 24 kHz audio replies in the caller's own language, handles mid-sentence barge-in interruptions, calls deterministic server-side hospital capacity tools, and proposes a hospital + nearest ambulance for Human-in-the-Loop (HITL) dispatcher approval.

---

## Architecture

Every arrow below maps directly to live code in this repository:

```mermaid
flowchart TD
    Mic([Browser Microphone]) --> Worklet[AudioWorklet: 16 kHz PCM16 Mono\npublic/worklets/pcm-capture-processor.js]
    Noise[CC0 Traffic + Siren WAV\npublic/audio/field-noise-traffic-siren.wav] -.->|Optional 10 dB / 5 dB SNR mix| Worklet

    Browser[liveClient.ts\nGapless 24 kHz PCM Player] -->|1. POST /api/live-token| TokenAPI[src/app/api/live-token/route.ts\nSingle-use Ephemeral Token]
    TokenAPI -->|token.name| Browser

    Worklet -->|16 kHz PCM16 chunks| Live[Gemini Live API WebSocket\nNative Audio + Transcriptions + 3 Tools]
    Live -->|24 kHz PCM16 audio + interrupted signal| Browser
    Browser -->|On interrupted=true: flush queue| AuditAPI[POST /api/audit]

    Live -->|toolCall: suggest_triage / check_hospital_capacity / propose_dispatch| Browser
    Browser -->|POST /api/tools/name| ToolsAPI[src/app/api/tools/name/route.ts]
    ToolsAPI <--> DB[(Deterministic Store\nsrc/lib/mockDb.ts\nHaversine + Facility Beds + Audit Log)]
    ToolsAPI -->|JSON result| Browser
    Browser -->|sendToolResponse| Live

    Live -->|inputTranscription| PII[src/lib/pii.ts\nMasks Stored Transcripts, Audit & SBAR]
    PII -->|Masked transcript| AuditAPI
    AuditAPI --> DB

    HITL[HITLActionBar.tsx\nDispatcher Approve Click] -->|POST /api/dispatch| DispatchAPI[src/app/api/dispatch/route.ts]
    DispatchAPI --> DB
    DispatchAPI --> Golden[GoldenHourPanel.tsx\nBystander Coach + ER SBAR + Google Maps Link]
    DispatchAPI --> Map[MapComponent.tsx\nLeaflet + OSRM Road-Snapped Route]

    Surge[ChaosSurgePanel.tsx\nSimulate Surge] -->|POST /api/surge| SurgeAPI[src/app/api/surge/route.ts]
    SurgeAPI -->|Reroute by incident.requiredFacility| DB
    SurgeAPI --> Map
    SurgeAPI --> Golden
```

> **Privacy boundary (honest disclosure):** Gemini Live receives raw audio directly for real-time speech understanding. `src/lib/pii.ts` masks caller names, phone numbers, and emails on input transcriptions **before** they are shown in the masked pane, persisted to the server audit log, or included in the hospital ER SBAR brief. The raw transcription pane stays client-side only.

---

## Rubric Mapping

| Rubric Item | Implementation |
| :--- | :--- |
| **Live audio-to-audio (Gemini Live API)** | Ephemeral token minting in [src/app/api/live-token/route.ts](src/app/api/live-token/route.ts), 16 kHz PCM16 capture in [public/worklets/pcm-capture-processor.js](public/worklets/pcm-capture-processor.js), and 24 kHz gapless playback in [src/lib/liveClient.ts](src/lib/liveClient.ts). |
| **Sub-second real-time flow** | Direct browser-to-Gemini Live WebSocket (`sendRealtimeInput` ~100 ms chunks) configured in [src/lib/liveConfig.ts](src/lib/liveConfig.ts) and [src/lib/liveClient.ts](src/lib/liveClient.ts). |
| **Mid-sentence interruption (barge-in)** | Server `interrupted === true` and `toolCallCancellation` handling immediately flush the 24 kHz playback queue and log `BARGE_IN` via [src/lib/liveClient.ts](src/lib/liveClient.ts) and [src/app/api/audit/route.ts](src/app/api/audit/route.ts). |
| **Vernacular & code-switched fluency** | System instruction steering native-audio replies in caller's language/code-mix in [src/lib/liveConfig.ts](src/lib/liveConfig.ts) + 8-language offline demo & First-Aid Coach in [src/lib/languages.ts](src/lib/languages.ts). |
| **Acoustic & field noise resilience** | Real AudioWorklet SNR mixing (10 dB / 5 dB) with `noiseSuppression: false, echoCancellation: false` using [public/audio/field-noise-traffic-siren.wav](public/audio/field-noise-traffic-siren.wav) in [public/worklets/pcm-capture-processor.js](public/worklets/pcm-capture-processor.js) and [src/lib/liveClient.ts](src/lib/liveClient.ts). |
| **Gemini reasoning over org data** | Model-invoked `suggest_triage`, `check_hospital_capacity`, and `propose_dispatch` declared in [src/lib/liveConfig.ts](src/lib/liveConfig.ts), executed server-side in [src/app/api/tools/[name]/route.ts](src/app/api/tools/%5Bname%5D/route.ts), and visualized in [src/components/ToolTraceDrawer.tsx](src/components/ToolTraceDrawer.tsx). |
| **Deterministic action execution & HITL** | Haversine nearest-unit selection, facility-specific bed reservation (`TRAUMA` / `ICU` / `GENERAL`), and surge rerouting in [src/lib/mockDb.ts](src/lib/mockDb.ts) (tested in [src/lib/mockDb.test.ts](src/lib/mockDb.test.ts)), gated by [src/components/HITLActionBar.tsx](src/components/HITLActionBar.tsx) and [src/app/api/dispatch/route.ts](src/app/api/dispatch/route.ts). |
| **Visible response latency** | Un-floored client-side end-of-user-speech → first Gemini audio byte measurement in [src/lib/liveClient.ts](src/lib/liveClient.ts), displayed live in [src/components/VoicePanel.tsx](src/components/VoicePanel.tsx) and [src/app/page.tsx](src/app/page.tsx). |
| **Measurable operational impact** | Per-call `Start → Triage`, `Start → Dispatch`, turns, and barge-in counters compared against an explicitly-labelled 210s `baseline: assumption` in [src/app/page.tsx](src/app/page.tsx) and [src/lib/economics.ts](src/lib/economics.ts). |
| **Derived unit economics** | Live per-call USD/INR cost calculated from measured input/output audio minutes × published Live API pricing (`ai.google.dev/gemini-api/docs/pricing`, checked 2026-12-05) + Cloud Run compute share in [src/lib/economics.ts](src/lib/economics.ts) (tested in [src/lib/economics.test.ts](src/lib/economics.test.ts)). |

---

## Bundled Field Noise Asset Attribution

- **File:** `public/audio/field-noise-traffic-siren.wav` (16 kHz mono, 16-bit PCM, 8-second loop, RMS `0.20`).
- **Source & License:** Synthesized specifically for Vani (band-limited pink/brown road traffic rumble + alternating 660/880 Hz distant ambulance siren + urban horn harmonics) and dedicated to the public domain under **CC0 1.0 Universal**. You may replace this file with any other 16 kHz mono CC0 WAV recording without code changes.

---

## Local Development & Testing

```bash
npm install
cp .env.example .env.local   # Set GEMINI_API_KEY=... (optional: GEMINI_LIVE_MODEL=...)
npm test                     # Vitest unit tests (mockDb + economics)
npm run lint                 # ESLint
npm run build                # Production Next.js build
npm run start                # http://localhost:3000
```

## Cloud Run Deployment Notes

- Built via the multi-stage Node 22 [Dockerfile](Dockerfile) (`public/worklets/` and `public/audio/` are bundled into the runner image).
- Deployed to Google Cloud Run (`asia-south1`) with **`--max-instances 1`** because `src/lib/mockDb.ts` holds in-memory demo hospital, fleet, and audit state.
- **Shared Demo State:** Because a single container instance serves all visitors, state is shared across concurrent visitors; click **RESET DEMO** (or `POST /api/reset`) at any time to restore factory hospital bed counts, ambulance positions, and audit logs.
