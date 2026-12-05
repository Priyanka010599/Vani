'use client';

import React, { useState } from 'react';
import confetti from 'canvas-confetti';
import { CheckCircle2, Siren, ArrowRight, ShieldAlert, Stethoscope } from 'lucide-react';
import type { TriageResult } from '@/lib/gemini';
import type { Hospital, Ambulance } from '@/lib/mockDb';

interface HITLActionBarProps {
  triage: TriageResult | null;
  recommendedHospital: Hospital | null;
  selectedAmbulance: Ambulance | null;
  proposalReason?: string | null;
  isDispatched: boolean;
  onApproveDispatch: (approvedSeverity: 'CRITICAL' | 'HIGH' | 'MODERATE') => void;
  isLoading: boolean;
}

export default function HITLActionBar({
  triage,
  recommendedHospital,
  selectedAmbulance,
  proposalReason,
  isDispatched,
  onApproveDispatch,
  isLoading,
}: HITLActionBarProps) {
  const [manualOverride, setManualOverride] = useState<'CRITICAL' | 'HIGH' | 'MODERATE' | null>(
    null
  );
  const overrideSeverity = manualOverride ?? triage?.severity ?? 'CRITICAL';

  const handleApprove = () => {
    // Launch celebratory confetti burst for dispatch milestone
    try {
      confetti({
        particleCount: 80,
        spread: 60,
        origin: { y: 0.8 },
        colors: ['#10b981', '#06b6d4', '#3b82f6'],
      });
    } catch {
      // Ignore if canvas unavailable
    }
    onApproveDispatch(overrideSeverity);
  };

  if (!triage) {
    return (
      <div className="bg-slate-900/60 border border-dashed border-slate-800 rounded-xl p-4 flex items-center justify-between text-slate-500 font-mono text-xs">
        <div className="flex items-center gap-2">
          <Stethoscope className="w-4 h-4 text-slate-600" />
          <span>Awaiting call intake & Gemini triage reasoning...</span>
        </div>
        <span className="bg-slate-950 px-2 py-1 rounded text-[11px] border border-slate-800">
          HITL Gate: Inactive
        </span>
      </div>
    );
  }

  const getSeverityBadge = (sev: string) => {
    switch (sev) {
      case 'CRITICAL':
        return 'bg-red-950/90 text-red-300 border-red-500/80 animate-pulse';
      case 'HIGH':
        return 'bg-amber-950/90 text-amber-300 border-amber-500/80';
      default:
        return 'bg-cyan-950/90 text-cyan-300 border-cyan-500/80';
    }
  };

  return (
    <div className={`rounded-xl border p-4 transition-all shadow-xl ${
      isDispatched
        ? 'bg-emerald-950/30 border-emerald-500/60'
        : 'bg-slate-900/90 border-slate-700/80 ring-1 ring-slate-700/50'
    }`}>
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        {/* Left: AI Triage Recommendation Details */}
        <div className="flex flex-col gap-2 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400 flex items-center gap-1.5 font-bold">
              <ShieldAlert className="w-3.5 h-3.5 text-cyan-400" />
              Gemini Triage Recommendation
            </span>
            <span
              className={`text-xs font-mono font-bold px-2.5 py-0.5 rounded border uppercase ${getSeverityBadge(
                triage.severity
              )}`}
            >
              {triage.severity} PRIORITY
            </span>
            <span className="text-xs font-mono bg-slate-800 text-slate-200 px-2 py-0.5 rounded border border-slate-700">
              Facility: {triage.required_facility}
            </span>
          </div>

          <div className="text-sm font-semibold text-slate-100 flex items-center gap-2">
            <span>{triage.suspected_condition}</span>
          </div>

          <p className="text-xs text-slate-400 font-mono italic">
            &ldquo;{triage.confidence_note}&rdquo;
          </p>

          {proposalReason && (
            <p className="text-xs text-cyan-200 font-mono bg-cyan-950/40 border border-cyan-800/60 rounded px-2.5 py-1.5">
              <strong className="text-cyan-400">Gemini Proposal:</strong> {proposalReason}
            </p>
          )}

          {/* Assigned Unit & Hospital Specs */}
          {recommendedHospital && (
            <div className="flex items-center gap-3 text-xs font-mono text-slate-300 mt-1 flex-wrap">
              <span className="flex items-center gap-1 text-cyan-300 bg-cyan-950/60 px-2 py-0.5 rounded border border-cyan-800/60">
                🚑 Assigned Unit: {selectedAmbulance?.callSign || 'Vani ALS-01'} ({selectedAmbulance?.etaMinutes || 4}m ETA)
              </span>
              <span className="flex items-center gap-1 text-emerald-300 bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-800/60">
                🏥 Target Hospital: {recommendedHospital.name} ({recommendedHospital.traumaBeds} Trauma Beds)
              </span>
            </div>
          )}
        </div>

        {/* Right: HITL Approval & Severity Override Controls */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-800">
          {!isDispatched ? (
            <>
              {/* Severity Override Selector */}
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-mono text-slate-400 uppercase">
                  Dispatcher Override:
                </label>
                <select
                  value={overrideSeverity}
                  onChange={(e) =>
                    setManualOverride(e.target.value as 'CRITICAL' | 'HIGH' | 'MODERATE')
                  }
                  disabled={isLoading}
                  className="bg-slate-950 border border-slate-700 text-slate-200 text-xs font-mono rounded px-2.5 py-2 focus:ring-1 focus:ring-cyan-500 focus:outline-none"
                >
                  <option value="CRITICAL">CRITICAL (Code Red)</option>
                  <option value="HIGH">HIGH (Priority 1)</option>
                  <option value="MODERATE">MODERATE (Standard)</option>
                </select>
              </div>

              {/* Prominent Approve Button */}
              <button
                onClick={handleApprove}
                disabled={isLoading}
                className="flex items-center justify-center gap-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs uppercase tracking-wider px-5 py-3 rounded-lg shadow-lg shadow-emerald-950/50 cursor-pointer transition-all active:scale-95 ring-2 ring-emerald-400/40"
              >
                <Siren className="w-4 h-4 animate-bounce" />
                <span>APPROVE TRIAGE &amp; DISPATCH</span>
                <ArrowRight className="w-4 h-4 ml-1" />
              </button>
            </>
          ) : (
            <div className="flex items-center gap-2 bg-emerald-950/80 border border-emerald-500/80 px-4 py-3 rounded-lg text-emerald-200 font-mono text-xs font-bold shadow-lg">
              <CheckCircle2 className="w-5 h-5 text-emerald-400" />
              <span>DISPATCH AUTHORIZED &bull; EN ROUTE</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
