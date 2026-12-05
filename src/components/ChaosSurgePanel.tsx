'use client';

import React from 'react';
import { AlertTriangle, Zap, Volume2, ArrowRight } from 'lucide-react';
import type { Hospital } from '@/lib/mockDb';

interface ChaosSurgePanelProps {
  assignedHospital: Hospital | null;
  isDispatched: boolean;
  isSurged: boolean;
  onSimulateSurge: () => void;
  isLoading: boolean;
  rerouteReason: string | null;
  newHospital: Hospital | null;
}

function loadVoices(): Promise<SpeechSynthesisVoice[]> {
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
}

export default function ChaosSurgePanel({
  assignedHospital,
  isDispatched,
  isSurged,
  onSimulateSurge,
  isLoading,
  rerouteReason,
  newHospital,
}: ChaosSurgePanelProps) {
  // Dispatch voice announcement via Web Speech API (prefer female voice)
  const speakRerouteAlert = React.useCallback(async (reason: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(reason);
    const voices = await loadVoices();
    const femaleHint = /female|zira|heera|neerja|swara|aria|samantha|victoria|google.*female|priya|aditi/i;
    const preferred =
      voices.find((v) => v.lang.toLowerCase().includes('en-in') && femaleHint.test(v.name)) ||
      voices.find((v) => femaleHint.test(v.name));
    if (preferred) utterance.voice = preferred;
    utterance.rate = 1.02;
    utterance.pitch = 1.1;
    window.speechSynthesis.speak(utterance);
  }, []);

  React.useEffect(() => {
    if (rerouteReason) {
      void speakRerouteAlert(rerouteReason);
    }
  }, [rerouteReason, speakRerouteAlert]);

  const handleSurgeClick = () => {
    onSimulateSurge();
  };

  return (
    <div className="flex flex-col gap-3 bg-slate-900/90 border border-slate-800 rounded-xl p-4 shadow-xl">
      <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
        <div className="flex items-center gap-2">
          <Zap className="w-4 h-4 text-amber-400" />
          <h3 className="text-xs font-bold tracking-wider uppercase text-slate-200">
            Chaos Engine &bull; Surge Simulator
          </h3>
        </div>
        <span className="text-[10px] font-mono bg-amber-950 text-amber-300 border border-amber-800/80 px-2 py-0.5 rounded font-bold">
          LIVE CHAOS TEST
        </span>
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="text-xs text-slate-400 font-mono">
          {assignedHospital ? (
            <span>
              Primary Corridor: <strong className="text-cyan-300">{assignedHospital.name}</strong> ({assignedHospital.traumaBeds} beds available)
            </span>
          ) : (
            <span className="text-slate-600">Awaiting initial ambulance dispatch to test surge rerouting...</span>
          )}
        </div>

        {/* The Chaos Button */}
        <button
          onClick={handleSurgeClick}
          disabled={!isDispatched || isSurged || isLoading}
          className={`w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg font-black text-xs uppercase tracking-wider transition-all shadow-lg cursor-pointer ${
            !isDispatched
              ? 'bg-slate-800/80 text-slate-500 border border-slate-700 cursor-not-allowed opacity-60'
              : isSurged
              ? 'bg-rose-950 text-rose-300 border border-rose-600/80 cursor-default ring-2 ring-rose-500/40'
              : 'bg-gradient-to-r from-rose-600 via-amber-600 to-rose-600 hover:from-rose-500 hover:to-amber-500 text-white border border-rose-400 shadow-rose-950/80 ring-2 ring-rose-500/50 hover:scale-105 active:scale-95'
          }`}
        >
          <AlertTriangle className="w-4 h-4 animate-bounce" />
          <span>
            {isSurged
              ? 'HOSPITAL FULL &bull; REROUTED'
              : 'SIMULATE SURGE: MARK ASSIGNED HOSPITAL FULL'}
          </span>
        </button>
      </div>

      {/* Reroute Alert Display */}
      {rerouteReason && (
        <div className="mt-1 bg-rose-950/40 border border-rose-500/80 rounded-lg p-3 flex flex-col gap-2 animate-fadeIn">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-mono font-bold text-rose-400 flex items-center gap-1.5 uppercase tracking-wide">
              <AlertTriangle className="w-4 h-4 text-rose-400" />
              Dynamic Auto-Reroute Activated
            </span>
            <button
              onClick={() => speakRerouteAlert(rerouteReason)}
              title="Repeat audio announcement"
              className="text-xs text-rose-300 hover:text-white flex items-center gap-1 bg-rose-900/60 px-2 py-0.5 rounded border border-rose-700/60 cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>Announce Voice</span>
            </button>
          </div>

          <p className="text-xs font-mono text-slate-200 leading-relaxed bg-slate-950/80 p-2.5 rounded border border-rose-900/60">
            {rerouteReason}
          </p>

          {newHospital && (
            <div className="flex items-center gap-2 text-xs font-mono text-emerald-300 pt-1">
              <span>New Destination:</span>
              <strong className="text-white flex items-center gap-1">
                <ArrowRight className="w-3.5 h-3.5 text-cyan-400 inline" />
                {newHospital.name}
              </strong>
              <span className="bg-emerald-950 text-emerald-300 text-[10px] px-2 py-0.2 rounded border border-emerald-800">
                {newHospital.traumaBeds} Trauma Beds Confirmed
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
