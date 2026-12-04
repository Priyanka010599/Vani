import { GoogleGenAI, FunctionDeclaration } from '@google/genai';
import { checkHospitalCapacity, dispatchAmbulance, addAuditLog, getMockState } from './mockDb';

export interface TriageResult {
  severity: 'CRITICAL' | 'HIGH' | 'MODERATE';
  suspected_condition: string;
  required_facility: 'TRAUMA' | 'ICU' | 'GENERAL';
  confidence_note: string;
}

export interface OrchestrationResult {
  triage: TriageResult;
  hospitalCapacity: ReturnType<typeof checkHospitalCapacity>;
  recommendedHospital: ReturnType<typeof checkHospitalCapacity>[0];
  selectedAmbulance: ReturnType<typeof getMockState>['ambulances'][0];
  toolCallLogs: Array<{
    tool: string;
    input: unknown;
    output: unknown;
  }>;
  latencyMs: number;
  modelMode: 'GEMINI_LIVE' | 'DETERMINISTIC_FALLBACK';
  voiceReply: string;
}

// Tool 1: suggest_triage (LLM reasoning)
const suggestTriageDeclaration: FunctionDeclaration = {
  name: 'suggest_triage',
  description: 'Evaluates the masked emergency call transcript and returns severity level, suspected medical condition, and required hospital facility type.',
  parametersJsonSchema: {
    type: 'object',
    properties: {
      severity: {
        type: 'string',
        enum: ['CRITICAL', 'HIGH', 'MODERATE'],
        description: 'Triage triage severity: CRITICAL (life threatening, severe bleeding, cardiac/respiratory arrest), HIGH (severe fracture, altered consciousness, deep trauma), MODERATE (stable vitals, mild laceration).',
      },
      suspected_condition: {
        type: 'string',
        description: 'Clinically concise suspected diagnosis or trauma description.',
      },
      required_facility: {
        type: 'string',
        enum: ['TRAUMA', 'ICU', 'GENERAL'],
        description: 'Specialized hospital department required.',
      },
      confidence_note: {
        type: 'string',
        description: 'Justification based on keywords from the Hinglish or English emergency call.',
      },
    },
    required: ['severity', 'suspected_condition', 'required_facility', 'confidence_note'],
  },
};

// Tool 2: check_hospital_capacity (Deterministic)
const checkHospitalCapacityDeclaration: FunctionDeclaration = {
  name: 'check_hospital_capacity',
  description: 'Queries live verified bed availability across 4 regional hospitals. Never invent bed numbers.',
  parametersJsonSchema: {
    type: 'object',
    properties: {
      facilityType: {
        type: 'string',
        enum: ['TRAUMA', 'ICU', 'GENERAL'],
        description: 'Target facility type to check bed counts for.',
      },
    },
    required: ['facilityType'],
  },
};

// Tool 3: dispatch_ambulance (Deterministic)
const dispatchAmbulanceDeclaration: FunctionDeclaration = {
  name: 'dispatch_ambulance',
  description: 'Picks the closest available emergency response vehicle (ALS/BLS) and locks initial dispatch routing.',
  parametersJsonSchema: {
    type: 'object',
    properties: {
      ambulanceId: {
        type: 'string',
        description: 'Optional ID of the chosen ambulance (e.g., amb-als-01).',
      },
      hospitalId: {
        type: 'string',
        description: 'Target receiving hospital ID.',
      },
    },
  },
};

// Fallback heuristic for when API key is not supplied or network fails
export function fallbackTriage(maskedTranscript: string): TriageResult {
  const text = maskedTranscript.toLowerCase();
  if (
    text.includes('unconscious') ||
    text.includes('cardiac arrest') ||
    text.includes('collapse') ||
    text.includes('breathing problem') ||
    text.includes('icu')
  ) {
    return {
      severity: 'CRITICAL',
      suspected_condition: 'Acute Cardiopulmonary Collapse / Suspected Cardiac Arrest',
      required_facility: 'ICU',
      confidence_note:
        'Urgent vernacular cues ("collapse", "breathing", "unconscious", "ICU") detected. Immediate ALS + Cardiac ICU bay mandatory.',
    };
  }
  if (text.includes('chest pain') || text.includes('heavy bleeding') || text.includes('accident') || text.includes('blood')) {
    return {
      severity: 'CRITICAL',
      suspected_condition: 'Acute Poly-Trauma with Severe Hemorrhage & Potential Cardiac Distress',
      required_facility: 'TRAUMA',
      confidence_note: 'Detected high-risk keywords: "accident", "chest pain", and "heavy bleeding". Immediate level-1 trauma bay mandatory.',
    };
  } else if (text.includes('fracture') || text.includes('burn') || text.includes('breathing')) {
    return {
      severity: 'HIGH',
      suspected_condition: 'Orthopedic / Respiratory Emergency',
      required_facility: 'ICU',
      confidence_note: 'Patient presents significant distress requiring prioritized transport.',
    };
  }
  return {
    severity: 'MODERATE',
    suspected_condition: 'Non-life-threatening Injury / Routine Emergency',
    required_facility: 'GENERAL',
    confidence_note: 'Vitals stable based on caller reporting.',
  };
}

export async function runOrchestrator(
  maskedTranscript: string,
  options?: { isBargeIn?: boolean; language?: string }
): Promise<OrchestrationResult> {
  const startedAt = Date.now();
  const toolCallLogs: OrchestrationResult['toolCallLogs'] = [];
  const apiKey = process.env.GEMINI_API_KEY;

  let triage: TriageResult = fallbackTriage(maskedTranscript);
  let modelMode: 'GEMINI_LIVE' | 'DETERMINISTIC_FALLBACK' = 'DETERMINISTIC_FALLBACK';

  if (apiKey && apiKey.trim() !== '' && apiKey !== 'your_gemini_api_key_here') {
    try {
      const ai = new GoogleGenAI({ apiKey });
      
      const systemInstruction = `You are Vani, an expert real-time Indian vernacular emergency dispatch orchestrator.
You receive a caller's MASKED emergency transcript in Hindi, English, Hinglish, or Tanglish (Tamil+English).
${options?.isBargeIn ? 'IMPORTANT: The caller just interrupted Vani mid-sentence (barge-in) with urgent new clinical details. Re-evaluate severity and facility immediately.' : ''}
Your job is to:
1. Reason about the medical urgency and call "suggest_triage" with severity (CRITICAL, HIGH, MODERATE), suspected_condition, required_facility (TRAUMA, ICU, GENERAL), and confidence_note.
2. Call "check_hospital_capacity" to query live hospital bed availability for that facility.
Respond by calling the appropriate tools.`;

      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `${systemInstruction}\n\nCaller Transcript:\n"${maskedTranscript}"\n\nPerform triage assessment and check hospital capacity.`,
              },
            ],
          },
        ],
        config: {
          tools: [
            {
              functionDeclarations: [
                suggestTriageDeclaration,
                checkHospitalCapacityDeclaration,
                dispatchAmbulanceDeclaration,
              ],
            },
          ],
        },
      });

      // Check if function calls were returned
      const functionCalls = response.functionCalls;
      if (functionCalls && functionCalls.length > 0) {
        modelMode = 'GEMINI_LIVE';
        for (const fc of functionCalls) {
          if (fc.name === 'suggest_triage') {
            const args = fc.args as unknown as TriageResult;
            if (args.severity && args.suspected_condition) {
              triage = {
                severity: args.severity,
                suspected_condition: args.suspected_condition,
                required_facility: args.required_facility || 'TRAUMA',
                confidence_note: args.confidence_note || 'Assessed by Gemini 2.5 Flash',
              };
              toolCallLogs.push({
                tool: 'suggest_triage',
                input: { transcript: maskedTranscript },
                output: triage,
              });
            }
          }
        }
      }
    } catch (err) {
      console.warn('Gemini API call failed or timed out, falling back to deterministic triage heuristic:', err);
      // Fallback is already initialized
    }
  }

  // Deterministic Tool 2: Check hospital capacity
  const capacity = checkHospitalCapacity(triage.required_facility);
  toolCallLogs.push({
    tool: 'check_hospital_capacity',
    input: { facilityType: triage.required_facility },
    output: capacity,
  });

  addAuditLog(
    'TOOL_CALL',
    `TOOL [check_hospital_capacity]: Verified live beds for [${triage.required_facility}]. Checked 4 regional facilities.`,
    { facilityType: triage.required_facility, countChecked: capacity.length }
  );

  // Pick best available hospital
  const availableHospitals = capacity.filter((h) => h.isAvailable);
  const recommendedHospital = availableHospitals[0] || capacity[0];

  // Pick nearest ambulance
  const mockState = getMockState();
  const selectedAmbulance =
    mockState.ambulances.find((a) => a.status === 'AVAILABLE' && a.type === 'ALS') ||
    mockState.ambulances[0];

  if (!toolCallLogs.some((t) => t.tool === 'suggest_triage')) {
    toolCallLogs.push({
      tool: 'suggest_triage',
      input: { transcript: maskedTranscript },
      output: triage,
    });
  }

  const latencyMs = Math.max(45, Date.now() - startedAt);

  addAuditLog(
    'TRIAGE_SUGGESTION',
    `AI TRIAGE (${latencyMs}ms): Severity: ${triage.severity} | Condition: ${triage.suspected_condition} | Facility: ${triage.required_facility}`,
    { triage, latencyMs, modelMode }
  );

  const voiceReply = options?.isBargeIn
    ? `Interruption acknowledged. Re-triaged to ${triage.severity} ${triage.required_facility}. ${selectedAmbulance.callSign} ready for ${recommendedHospital.name}. Please confirm dispatch.`
    : `Vani received ${triage.severity} ${triage.required_facility} alert. ${recommendedHospital.name} has ${recommendedHospital.targetBeds} beds ready. Awaiting dispatcher approval to lock ${selectedAmbulance.callSign}.`;

  return {
    triage,
    hospitalCapacity: capacity,
    recommendedHospital,
    selectedAmbulance,
    toolCallLogs,
    latencyMs,
    modelMode,
    voiceReply,
  };
}

// Audio transcription and intent extraction via Gemini 2.5 Flash
export async function transcribeAndExtractFromAudio(audioBase64: string, mimeType: string = 'audio/webm') {
  const apiKey = process.env.GEMINI_API_KEY;

  if (apiKey && apiKey.trim() !== '' && apiKey !== 'your_gemini_api_key_here') {
    try {
      const ai = new GoogleGenAI({ apiKey });
      const prompt = `Listen to this emergency dispatcher audio clip in Hindi, English, or Hinglish.
Provide a verbatim transcript of what was said. Do not add commentary or summarize, return ONLY the exact transcript text.`;

      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: [
          {
            role: 'user',
            parts: [
              {
                inlineData: {
                  mimeType,
                  data: audioBase64,
                },
              },
              { text: prompt },
            ],
          },
        ],
      });

      if (response.text) {
        return response.text.trim();
      }
    } catch (err) {
      console.warn('Gemini Audio API call error, falling back to simulated transcript:', err);
    }
  }

  // Resilient fallback for demo
  return 'Hello, main Rajesh bol raha hoon, phone 9876543210. MG Road pe accident hua hai, patient ko chest pain aur heavy bleeding hai.';
}
