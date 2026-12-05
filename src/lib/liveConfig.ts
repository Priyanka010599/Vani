import { Modality, Type, type FunctionDeclaration, type LiveConnectConfig } from '@google/genai';

export const DEFAULT_LIVE_MODEL =
  process.env.GEMINI_LIVE_MODEL || 'gemini-2.5-flash-native-audio-preview-12-2025';

export const VANI_LIVE_VOICE = 'Zephyr'; // Bright, clear higher-pitch female HD voice

export const VANI_LIVE_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'suggest_triage',
    description:
      'Record structured clinical triage assessment once the caller describes symptoms. Updates the dispatcher triage panel.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        severity: {
          type: Type.STRING,
          enum: ['CRITICAL', 'HIGH', 'MODERATE'],
          description:
            'CRITICAL (life-threatening, severe bleeding, cardiac/respiratory arrest, unconscious), HIGH (severe fracture, burns, respiratory distress), MODERATE (stable vitals, minor injury).',
        },
        suspected_condition: {
          type: Type.STRING,
          description: 'Concise suspected clinical condition.',
        },
        required_facility: {
          type: Type.STRING,
          enum: ['TRAUMA', 'ICU', 'GENERAL'],
          description: 'Required receiving hospital department.',
        },
        confidence_note: {
          type: Type.STRING,
          description: 'Short clinical justification based on caller symptoms.',
        },
      },
      required: ['severity', 'suspected_condition', 'required_facility', 'confidence_note'],
    },
  },
  {
    name: 'check_hospital_capacity',
    description:
      'Query deterministic server database for live hospital bed counts (TRAUMA, ICU, or GENERAL) and available ambulances. Always call this before recommending any hospital or stating bed numbers.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        facilityType: {
          type: Type.STRING,
          enum: ['TRAUMA', 'ICU', 'GENERAL'],
          description: 'Target hospital facility required by the patient.',
        },
      },
      required: ['facilityType'],
    },
  },
  {
    name: 'propose_dispatch',
    description:
      'Propose a specific hospital and ambulance to the human dispatcher for HITL approval. Does NOT lock or dispatch the ambulance; populates the dispatcher approval bar with your reasoning.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        hospitalId: {
          type: Type.STRING,
          description: 'Selected hospital ID returned by check_hospital_capacity (e.g., hosp-apollo).',
        },
        ambulanceId: {
          type: Type.STRING,
          description: 'Selected available ambulance ID returned by check_hospital_capacity (e.g., amb-als-01).',
        },
        reason: {
          type: Type.STRING,
          description: 'Concise explanation of why this hospital (beds + distance) and ambulance were chosen.',
        },
      },
      required: ['hospitalId', 'ambulanceId', 'reason'],
    },
  },
];

export const VANI_LIVE_SYSTEM_INSTRUCTION = `You are Vani, a calm 108 emergency medical dispatcher in India.
Speak with a warm Indian female accent in the exact language and code-mix the caller uses (Hinglish, Tanglish, Telugu/Tenglish, Kannada/Kanglish, Malayalam/Manglish, Marathi/Minglish, Bengali/Bonglish, Hindi, or Indian English). Keep each spoken reply to 1-2 short sentences.
Protocol:
1. If critical symptoms are already given, immediately call suggest_triage, then check_hospital_capacity(facilityType), then propose_dispatch(hospitalId, ambulanceId, reason).
2. If key facts are missing (location, conscious?, breathing?, bleeding?), ask 1 short clarifying question first.
3. Never invent bed counts, distances, or ETAs; only state numbers returned by check_hospital_capacity.
4. Never claim an ambulance is already dispatched — tell the caller you have proposed the hospital and ambulance for immediate dispatcher confirmation, and explain which hospital you chose and why in the caller's language.
5. If interrupted mid-sentence, stop repeating and respond immediately to the caller's new update.`;

export function buildBaseLiveConfig(): LiveConnectConfig {
  return {
    responseModalities: [Modality.AUDIO],
    inputAudioTranscription: {},
    outputAudioTranscription: {},
    speechConfig: {
      voiceConfig: {
        prebuiltVoiceConfig: {
          voiceName: VANI_LIVE_VOICE,
        },
      },
    },
    systemInstruction: {
      parts: [{ text: VANI_LIVE_SYSTEM_INSTRUCTION }],
    },
    tools: [{ functionDeclarations: VANI_LIVE_TOOL_DECLARATIONS }],
  };
}
