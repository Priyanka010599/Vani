# 🚨 AegisVoice: Voice-Driven Agentic Emergency Dispatch System

> **A high-stakes, single-screen AI Emergency Dispatcher Cockpit powered by Google Gemini 2.5 Flash, Zero-Trust PII Masking, Deterministic Tool Execution, and Real-Time Chaos Surge Rerouting.**

---

## 🎯 The Problem & Our Solution
In high-stress emergency response (e.g. 108/911 call centers):
- Callers panic and speak in mixed dialects like **Hinglish** (*"MG Road pe accident hua hai, patient ko chest pain aur heavy bleeding hai"*).
- Traditional systems leak citizen PII (phone numbers, full names) into unencrypted dispatcher logs.
- Dispatches fail when receiving hospitals enter **Code Black / Mass Surge** with zero available trauma beds, wasting critical "golden hour" minutes.

**AegisVoice** solves this with a **single Gemini 2.5 Flash orchestrator** equipped with deterministic capacity & routing tools, backed by strict **Human-in-the-Loop (HITL)** dispatch verification and an interactive real-time map.

---

## ⚡ Core Architecture

```
[Caller Mic / 1-Click Hinglish Demo]
                │
                ▼
      [PII Sanitization Engine]
      • [NAME_REDACTED]
      • [PHONE_REDACTED]
                │
                ▼
   [Gemini 2.5 Flash Orchestrator]
   ├── Tool 1: suggest_triage (LLM reasoning: severity, condition, facility)
   ├── Tool 2: check_hospital_capacity (Deterministic query on 4 local hospitals)
   └── Tool 3: dispatch_ambulance (Deterministic nearest unit assignment)
                │
                ▼
   [Human-in-the-Loop (HITL) Gate]
   • Review AI triage suggestion & confidence note
   • Override severity dropdown (CRITICAL / HIGH / MODERATE)
   • "Approve Triage & Dispatch" CTA
                │
                ▼
   [Interactive OpenStreetMap Telemetry]
   • Incident Pin (MG Road Junction)
   • 4 Hospital Pins with live ICU/Trauma bed counts
   • Active Ambulance Pin & Neon Route Polyline
                │
    ⚡ CHAOS SURGE SIMULATION ⚡
    • "Simulate Surge: Mark Assigned Hospital Full"
    • Apollo trauma beds drop to 0
    • Orchestrator re-evaluates & snaps route to Care Super Speciality
    • Audible voice alert + append-only audit log update
```

---

## 🚀 Quickstart & Setup

### 1. Clone & Install
```bash
git clone <repo-url>
cd aegis-voice
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env.local`:
```bash
cp .env.example .env.local
```
Add your Google Gemini API key:
```env
GEMINI_API_KEY=your_gemini_api_key_here
```
*(Note: AegisVoice also includes an intelligent heuristic fallback engine so the entire 3-minute stage pitch demo works smoothly even if offline or without an API key).*

### 3. Build & Run
```bash
# Build production bundle with zero TypeScript errors
npm run build

# Start production server
npm run start
```
Open **[http://localhost:3000](http://localhost:3000)** in your browser.

---

## 🏆 3-Minute Live Pitch Walkthrough

1. **Voice Ingestion & PII Masking (Left Panel):**
   - Click **"Replay Demo Call (Hinglish)"** (or use the microphone).
   - Listen to the audio and inspect the **Side-by-Side** transcript:
     - Raw Transcript shows unredacted caller transmission.
     - Masked Payload redacts `[NAME_REDACTED]` and `[PHONE_REDACTED]` before sending to Gemini.
2. **AI Triage & Deterministic Tools:**
   - Gemini evaluates the symptoms: `CRITICAL Priority`, `Acute Poly-Trauma with Severe Hemorrhage & Cardiac Distress`, `Facility: TRAUMA`.
   - Checks bed capacity across 4 regional hospitals: Apollo, Care, Fortis, St. Philomena.
3. **Human-in-the-Loop (HITL) Approval:**
   - As dispatcher, review the AI confidence note.
   - Click **"APPROVE TRIAGE & DISPATCH"** (triggers confetti burst and locks ambulance `Aegis ALS-01` to `Apollo Speciality Hospital`).
4. **The "Wow Moment" — Chaos Surge Button:**
   - Click **"SIMULATE SURGE: MARK ASSIGNED HOSPITAL FULL"**.
   - Watch Apollo beds drop to 0 in real time.
   - The route snaps dynamically on the map to **Care Super Speciality Hospital**.
   - Dispatcher hears an audible voice alert: *"Apollo Trauma beds dropped to 0; rerouting to Care Hospital, +2 min ETA, Trauma bay confirmed"*.
   - The **Append-Only Audit Log** updates with timestamped cryptographic-style event entries.
5. **Reset Demo:**
   - Click **"RESET DEMO"** in the top navigation to restore factory benchmarks for the next pitch.
