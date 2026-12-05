import { Modality, type FunctionDeclaration, type LiveConnectConfig } from '@google/genai';

export const DEFAULT_LIVE_MODEL =
  process.env.GEMINI_LIVE_MODEL || 'gemini-2.5-flash-native-audio-preview-12-2025';

export const VANI_LIVE_VOICE = 'Zephyr'; // Bright, clear higher-pitch female HD voice

export const VANI_LIVE_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'suggest_triage',
    description:
      'Record structured clinical triage assessment once the caller describes symptoms. Updates the dispatcher triage panel.',
    parametersJsonSchema: {
      type: 'object',
      properties: {
        severity: {
          type: 'string',
          enum: ['CRITICAL', 'HIGH', 'MODERATE'],
          description:
            'CRITICAL (life-threatening, severe bleeding, cardiac/respiratory arrest, unconscious), HIGH (severe fracture, burns, respiratory distress), MODERATE (stable vitals, minor injury).',
        },
        suspected_condition: {
          type: 'string',
          description: 'Concise suspected clinical condition.',
        },
        required_facility: {
          type: 'string',
          enum: ['TRAUMA', 'ICU', 'GENERAL'],
          description: 'Required receiving hospital department.',
        },
        confidence_note: {
          type: 'string',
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
    parametersJsonSchema: {
      type: 'object',
      properties: {
        facilityType: {
          type: 'string',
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
    parametersJsonSchema: {
      type: 'object',
      properties: {
        hospitalId: {
          type: 'string',
          description: 'Selected hospital ID returned by check_hospital_capacity (e.g., hosp-apollo).',
        },
        ambulanceId: {
          type: 'string',
          description: 'Selected available ambulance ID returned by check_hospital_capacity (e.g., amb-als-01).',
        },
        reason: {
          type: 'string',
          description: 'Concise explanation of why this hospital (beds + distance) and ambulance were chosen.',
        },
      },
      required: ['hospitalId', 'ambulanceId', 'reason'],
    },
  },
];

export const VANI_LIVE_SYSTEM_INSTRUCTION = `You are Vani, a calm, reassuring, high-efficiency 108 emergency medical dispatcher in India.

LANGUAGE, ACCENT & CODE-SWITCHING RULES:
- ALWAYS speak with a natural, warm Indian female accent and cadence (Indian English / native regional Indian pronunciation — NEVER an American or British accent).
- ALWAYS reply in the EXACT language and code-mix the caller speaks: Telugu/Tenglish, Hinglish (Hindi + English), Tanglish (Tamil + English), Kannada/Kanglish, Malayalam/Manglish, Marathi/Minglish, Bengali/Bonglish, Hindi, or Indian English.
- Use authentic native phrasing and regional pronunciation when speaking Indic languages (for example, warm reassuring Telugu like "Kangaru padakandi, Vani ambulance vasthondi", natural Tamil, or natural Hindi/Hinglish).
- If the caller switches languages mid-call, switch immediately with them.
- Keep every spoken turn concise (1 to 2 short, clear sentences) so the caller can interrupt or answer quickly.

DISPATCH & TOOL PROTOCOL:
1. Gather missing critical facts quickly (location, conscious?, breathing?, heavy bleeding / chest pain?).
2. As soon as you have enough symptom information, call \`suggest_triage\`.
3. Immediately call \`check_hospital_capacity\` with the required facilityType (TRAUMA, ICU, or GENERAL).
4. Review the real rows returned by \`check_hospital_capacity\`, choose the best OPEN hospital considering both available target beds and distance, and pick the best available ambulance (prefer ALS for CRITICAL).
5. Call \`propose_dispatch(hospitalId, ambulanceId, reason)\` so the human dispatcher can approve. NEVER claim an ambulance is already dispatched before human approval — tell the caller you have proposed the hospital & ambulance for immediate dispatcher confirmation.
6. NEVER invent or state any bed count, distance, or ETA that was not returned by \`check_hospital_capacity\`.
7. Explain which hospital you chose and why (bed availability + proximity) aloud in the caller's language.
8. If the caller interrupts you mid-sentence, stop repeating yourself and address their new urgent update immediately (and re-run tools if severity or facility changes).`;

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
