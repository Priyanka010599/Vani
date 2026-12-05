'use client';

import React, { useState } from 'react';
import {
  HeartPulse,
  Volume2,
  ClipboardCheck,
  Navigation,
  Copy,
  Check,
  ShieldCheck,
  AlertOctagon,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { LANGUAGES, type LanguageKey } from '@/lib/languages';
import type { TriageResult } from '@/lib/gemini';
import type { Hospital, Ambulance, Incident } from '@/lib/mockDb';

interface GoldenHourPanelProps {
  triage: TriageResult | null;
  assignedHospital: Hospital | null;
  previousHospitalName?: string | null;
  ambulance: Ambulance | null;
  incident: Incident | null;
  isDispatched: boolean;
  isSurged: boolean;
  selectedLanguage: LanguageKey;
  onLanguageChange: (lang: LanguageKey) => void;
}

export default function GoldenHourPanel({
  triage,
  assignedHospital,
  previousHospitalName,
  ambulance,
  incident,
  isDispatched,
  isSurged,
  selectedLanguage,
  onLanguageChange,
}: GoldenHourPanelProps) {
  const [copiedBrief, setCopiedBrief] = useState(false);

  if (!isDispatched || !triage || !assignedHospital) return null;

  const langCfg = LANGUAGES[selectedLanguage] || LANGUAGES.hinglish;
  const facility = triage.required_facility || 'TRAUMA';
  const coach = langCfg.firstAid[facility] || langCfg.firstAid.TRAUMA;

  // Condition-specific ER Prep Checklist
  const erPrepChecklist =
    facility === 'TRAUMA'
      ? [
          'Reserve Trauma Bay 1 & Alert On-Call Surgeon',
          'Cross-match 2 units O-Negative Packed RBC',
          'Stage Rapid Infuser, C-Collar & 12-Lead ECG',
          'Caller PII Masked in Handoff (FHIR R4 mapping planned)',
        ]
      : facility === 'ICU'
      ? [
          'Reserve Cardiac ICU Bed & Defibrillator / Crash Cart',
          'Stage Airway Intubation Kit & Mechanical Ventilator',
          'Alert Interventional Cardiology / Intensivist Team',
          'Caller PII Masked in Handoff (FHIR R4 mapping planned)',
        ]
      : [
          'Prepare Urgent Care Assessment Bay',
          'Stage Vitals Monitor & IV Access Kit',
          'Caller PII Masked in Handoff (FHIR R4 mapping planned)',
        ];

  const incLat = incident?.location[0] ?? 12.975;
  const incLng = incident?.location[1] ?? 77.605;
  const hospLat = assignedHospital.location[0];
  const hospLng = assignedHospital.location[1];

  const googleMapsUrl = `https://www.google.com/maps/dir/?api=1&origin=${incLat},${incLng}&destination=${hospLat},${hospLng}&travelmode=driving`;

  const loadVoices = (): Promise<SpeechSynthesisVoice[]> => {
    const existing = window.speechSynthesis.getVoices();
    if (existing.length > 0) return Promise.resolve(existing);
    return new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        window.speechSynthesis.removeEventListener('voiceschanged', onChanged);
        resolve(window.speechSynthesis.getVoices());
      };
      const onChanged = () => done();
      window.speechSynthesis.addEventListener('voiceschanged', onChanged);
      setTimeout(done, 500);
    });
  };

  const speakCoach = async () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(coach.spoken);
    u.lang = langCfg.speechLang;
    const voices = await loadVoices();
    const langPrefix = langCfg.speechLang.split('-')[0].toLowerCase();
    const femaleHint = /female|zira|heera|neerja|swara|aria|samantha|victoria|google.*female|priya|aditi/i;
    const preferred =
      voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix) && femaleHint.test(v.name)) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix));
    if (preferred) u.voice = preferred;
    u.rate = 0.98;
    u.pitch = 1.1;
    window.speechSynthesis.speak(u);
  };

  const handleCopyBrief = () => {
    const brief = [
      `[VANI ER PRE-ARRIVAL SBAR HANDOFF — ZERO PII]`,
      `Target Hospital: ${assignedHospital.name}${isSurged ? ' (REROUTED SURGE CORRIDOR)' : ''}`,
      `Incoming Unit: ${ambulance?.callSign || 'Vani ALS-01'} | ETA: ${ambulance?.etaMinutes || 4} mins`,
      `Priority: ${triage.severity} | Facility: ${facility}`,
      `Suspected Condition: ${triage.suspected_condition}`,
      `ER Prep Checklist:`,
      ...erPrepChecklist.map((item) => `  - ${item}`),
      `Google Maps Corridor: ${googleMapsUrl}`,
    ].join('\n');
    navigator.clipboard.writeText(brief);
    setCopiedBrief(true);
    setTimeout(() => setCopiedBrief(false), 2000);
  };

  return (
    <div className="bg-slate-900/90 border border-cyan-800/70 rounded-xl p-4 shadow-2xl flex flex-col gap-3 animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
        <div className="flex items-center gap-2 flex-wrap">
          <HeartPulse className="w-4 h-4 text-rose-400 animate-pulse" />
          <h3 className="text-xs font-bold tracking-wider uppercase text-white">
            Golden Hour Dual-Channel Engine
          </h3>
          <span className="text-[10px] font-mono bg-cyan-950 text-cyan-300 border border-cyan-700/70 px-2 py-0.5 rounded">
            Bystander Coach + ER SBAR + Google Maps
          </span>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-[10px] font-mono text-slate-400 uppercase">Coach Language:</label>
          <select
            value={selectedLanguage}
            onChange={(e) => onLanguageChange(e.target.value as LanguageKey)}
            className="bg-slate-950 border border-slate-700 text-cyan-300 text-[11px] font-mono rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-cyan-500"
          >
            {Object.values(LANGUAGES).map((l) => (
              <option key={l.key} value={l.key}>
                {l.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Surge Re-Alert Notice */}
      {isSurged && (
        <div className="bg-rose-950/60 border border-rose-500/70 rounded-lg px-3 py-2 text-[11px] font-mono text-rose-200 flex items-center gap-2">
          <AlertOctagon className="w-4 h-4 text-rose-400 shrink-0" />
          <span>
            <strong>AUTO-HANDOFF UPDATED:</strong> {previousHospitalName || 'Primary Hospital'} ER pre-alert cancelled. New SBAR brief &amp; Google Maps corridor re-issued to{' '}
            <strong className="text-white">{assignedHospital.name}</strong>!
          </span>
        </div>
      )}

      {/* Dual-Channel Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
        {/* Channel 1: Vernacular Bystander First-Aid Coach */}
        <div className="bg-slate-950/90 border border-emerald-900/70 rounded-lg p-3 flex flex-col justify-between gap-2.5">
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono font-bold text-emerald-300 uppercase">
                1. Bystander First-Aid Coach ({langCfg.nativeTag})
              </span>
              <button
                onClick={speakCoach}
                className="flex items-center gap-1 text-[10px] font-mono bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-2.5 py-1 rounded transition cursor-pointer shadow"
              >
                <Volume2 className="w-3 h-3" />
                <span>Speak Aloud</span>
              </button>
            </div>

            <p className="text-[11px] font-mono text-slate-200 italic bg-slate-900/80 border border-slate-800 rounded p-2 leading-relaxed">
              &ldquo;{coach.spoken}&rdquo;
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[10px] font-mono">
              <div className="bg-emerald-950/30 border border-emerald-800/50 rounded p-2">
                <div className="text-emerald-400 font-bold mb-1 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" /> DO NOW
                </div>
                <ul className="space-y-1 text-slate-300">
                  {coach.dos.map((d, i) => (
                    <li key={i}>• {d}</li>
                  ))}
                </ul>
              </div>
              <div className="bg-rose-950/30 border border-rose-800/50 rounded p-2">
                <div className="text-rose-400 font-bold mb-1 flex items-center gap-1">
                  <XCircle className="w-3 h-3" /> DO NOT
                </div>
                <ul className="space-y-1 text-slate-300">
                  {coach.donts.map((d, i) => (
                    <li key={i}>• {d}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>

        {/* Channel 2: Hospital ER Pre-Arrival SBAR Brief + Google Maps Corridor */}
        <div className="bg-slate-950/90 border border-cyan-900/70 rounded-lg p-3 flex flex-col justify-between gap-2.5">
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[11px] font-mono font-bold text-cyan-300 uppercase flex items-center gap-1.5">
                <ClipboardCheck className="w-3.5 h-3.5" />
                2. ER Pre-Arrival SBAR Brief
              </span>
              <span className="text-[9px] font-mono bg-blue-950 text-blue-300 border border-blue-700/70 px-1.5 py-0.5 rounded flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" /> FHIR R4 mapping (planned)
              </span>
            </div>

            <div className="text-[11px] font-mono text-slate-300 bg-slate-900/80 border border-slate-800 rounded p-2 flex flex-col gap-1">
              <div>
                <span className="text-slate-400">Receiving ER:</span>{' '}
                <strong className="text-white">{assignedHospital.name}</strong>
              </div>
              <div>
                <span className="text-slate-400">Unit &amp; ETA:</span>{' '}
                <strong className="text-amber-300">
                  {ambulance?.callSign || 'Vani ALS-01'} ({ambulance?.etaMinutes || 4} mins)
                </strong>{' '}
                &bull; <span className="text-rose-400 font-bold">{triage.severity} {facility}</span>
              </div>
            </div>

            <ul className="space-y-1 text-[10px] font-mono text-slate-300 pl-1">
              {erPrepChecklist.map((item, i) => (
                <li key={i} className="flex items-center gap-1.5">
                  <span className="text-cyan-400">▸</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Google Ecosystem Action Buttons */}
          <div className="flex items-center gap-2 pt-1 flex-wrap">
            <a
              href={googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 flex items-center justify-center gap-1.5 bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 text-white font-bold text-[10px] font-mono uppercase tracking-wider px-3 py-2 rounded-lg transition shadow"
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>Open Google Maps Corridor</span>
            </a>

            <button
              onClick={handleCopyBrief}
              className="flex items-center justify-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-mono text-[10px] font-bold px-3 py-2 rounded-lg transition cursor-pointer"
            >
              {copiedBrief ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-400">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy ER Brief</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
