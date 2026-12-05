'use client';

import React, { useState, useEffect, useCallback } from 'react';
import dynamic from 'next/dynamic';
import { RotateCcw, Shield, Activity, Radio } from 'lucide-react';
import VoicePanel from '@/components/VoicePanel';
import HITLActionBar from '@/components/HITLActionBar';
import ChaosSurgePanel from '@/components/ChaosSurgePanel';
import HospitalStatusGrid from '@/components/HospitalStatusCard';
import AuditLog from '@/components/AuditLog';
import ToolTraceDrawer, { type ToolCallItem } from '@/components/ToolTraceDrawer';
import GoldenHourPanel from '@/components/GoldenHourPanel';
import type { LanguageKey } from '@/lib/languages';
import { LANGUAGES } from '@/lib/languages';
import type { Hospital, Ambulance, Incident, AuditLogEntry } from '@/lib/mockDb';
import type { TriageResult, OrchestrationResult } from '@/lib/gemini';
import type { LiveToolCallRecord } from '@/lib/liveClient';
import {
  computeCallCost,
  MANUAL_108_BASELINE_SECONDS,
  MANUAL_108_BASELINE_NOTE,
} from '@/lib/economics';

// SSR-safe dynamic import for Leaflet Map
const MapComponent = dynamic(() => import('@/components/MapComponent'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full min-h-[420px] rounded-xl border border-slate-800 bg-slate-950 flex items-center justify-center text-slate-500 font-mono text-xs">
      <div className="flex items-center gap-2">
        <div className="w-3 h-3 rounded-full bg-cyan-400 animate-ping"></div>
        <span>Initializing Interactive OpenStreetMap Telemetry...</span>
      </div>
    </div>
  ),
});

export default function AegisVoiceDashboard() {
  // State from backend
  const [incident, setIncident] = useState<Incident | null>(null);
  const [hospitals, setHospitals] = useState<Hospital[]>([]);
  const [ambulances, setAmbulances] = useState<Ambulance[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  // Triage & Call Intake State
  const [rawTranscript, setRawTranscript] = useState<string>('');
  const [maskedPayload, setMaskedPayload] = useState<string>('');
  const [triage, setTriage] = useState<TriageResult | null>(null);
  const [recommendedHospital, setRecommendedHospital] = useState<Hospital | null>(null);
  const [selectedAmbulance, setSelectedAmbulance] = useState<Ambulance | null>(null);
  const [proposalReason, setProposalReason] = useState<string | null>(null);

  // Dispatch & Chaos State
  const [isDispatched, setIsDispatched] = useState<boolean>(false);
  const [isSurged, setIsSurged] = useState<boolean>(false);
  const [rerouteReason, setRerouteReason] = useState<string | null>(null);
  const [previousHospitalName, setPreviousHospitalName] = useState<string | null>(null);
  const [newHospital, setNewHospital] = useState<Hospital | null>(null);
  const [reroutePulse, setReroutePulse] = useState<boolean>(false);

  // UI state
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [lastLatencyMs, setLastLatencyMs] = useState<number | null>(null);
  const [lastVoiceReply, setLastVoiceReply] = useState<string | null>(null);
  const [modelMode, setModelMode] = useState<'GEMINI_LIVE' | 'DETERMINISTIC_FALLBACK' | null>(null);
  const [toolCalls, setToolCalls] = useState<ToolCallItem[]>([]);
  const [selectedLanguage, setSelectedLanguage] = useState<LanguageKey>('hinglish');

  // Per-call operational metrics & derived unit economics
  const [callStartedAt, setCallStartedAt] = useState<number | null>(null);
  const [startToTriageSec, setStartToTriageSec] = useState<number | null>(null);
  const [startToDispatchSec, setStartToDispatchSec] = useState<number | null>(null);
  const [turnsCount, setTurnsCount] = useState<number>(0);
  const [interruptsHandled, setInterruptsHandled] = useState<number>(0);
  const [audioUsage, setAudioUsage] = useState<{ inputSeconds: number; outputSeconds: number }>({
    inputSeconds: 0,
    outputSeconds: 0,
  });

  const callCost = computeCallCost(audioUsage);

  // Fetch initial system state
  const fetchState = useCallback(async () => {
    try {
      const res = await fetch('/api/state', { cache: 'no-store' });
      const data = await res.json();
      setIncident(data.incident);
      setHospitals(data.hospitals);
      setAmbulances(data.ambulances);
      setAuditLogs(data.auditLogs);
    } catch (err) {
      console.error('Failed to fetch initial state:', err);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/state', { cache: 'no-store' });
        const data = await res.json();
        if (cancelled) return;
        setIncident(data.incident);
        setHospitals(data.hospitals);
        setAmbulances(data.ambulances);
        setAuditLogs(data.auditLogs);
      } catch (err) {
        console.error('Failed to fetch initial state:', err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Handle Call Intake / Audio Triage Response
  const handleAudioTriageResult = (data: {
    rawTranscript: string;
    maskedPayload: string;
    piiResult: unknown;
    orchestration: unknown;
    latencyMs?: number;
    language?: string;
    isBargeIn?: boolean;
  }) => {
    setRawTranscript(data.rawTranscript);
    setMaskedPayload(data.maskedPayload);
    if (typeof data.latencyMs === 'number') {
      setLastLatencyMs(data.latencyMs);
    }

    const orch = data.orchestration as OrchestrationResult;
    if (orch) {
      setTriage(orch.triage);
      setTurnsCount((c) => c + 1);
      if (callStartedAt !== null && startToTriageSec === null) {
        setStartToTriageSec(Number(((Date.now() - callStartedAt) / 1000).toFixed(1)));
      }
      if (orch.voiceReply) {
        setLastVoiceReply(orch.voiceReply);
      }
      if (orch.modelMode) {
        setModelMode(orch.modelMode);
      }
      if (orch.toolCallLogs) {
        setToolCalls(orch.toolCallLogs);
      }
      if (orch.recommendedHospital) {
        setRecommendedHospital(orch.recommendedHospital as unknown as Hospital);
      }
      if (orch.selectedAmbulance) {
        setSelectedAmbulance(orch.selectedAmbulance as unknown as Ambulance);
      }
    }

    // Refresh state and audit logs
    fetchState();
  };

  // Handle real tool calls initiated by Gemini Live API
  const handleLiveToolCall = (record: LiveToolCallRecord) => {
    setModelMode('GEMINI_LIVE');
    setToolCalls((prev) => [
      ...prev,
      {
        tool: record.tool,
        input: record.input,
        output: record.output,
        durationMs: record.durationMs,
      },
    ]);

    const output = record.output as Record<string, unknown> | undefined;
    if (!output || output.error) return;

    if (record.tool === 'suggest_triage' && output.triage) {
      setTriage(output.triage as TriageResult);
      if (callStartedAt !== null && startToTriageSec === null) {
        setStartToTriageSec(Number(((Date.now() - callStartedAt) / 1000).toFixed(1)));
      }
    } else if (record.tool === 'propose_dispatch') {
      if (output.hospital) {
        setRecommendedHospital(output.hospital as Hospital);
      }
      if (output.ambulance) {
        setSelectedAmbulance(output.ambulance as Ambulance);
      }
      if (typeof output.reason === 'string') {
        setProposalReason(output.reason);
      }
    }

    fetchState();
  };

  // Dispatcher Approves Triage & Locks Dispatch
  const handleApproveDispatch = async (approvedSeverity: 'CRITICAL' | 'HIGH' | 'MODERATE') => {
    if (!triage) return;
    setIsLoading(true);

    try {
      const res = await fetch('/api/dispatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ambulanceId: selectedAmbulance?.id || 'amb-als-01',
          hospitalId: recommendedHospital?.id || 'hosp-apollo',
          triageDetails: triage,
          approvedSeverity,
        }),
      });

      const json = await res.json();
      if (json.success) {
        setIsDispatched(true);
        if (callStartedAt !== null && startToDispatchSec === null) {
          setStartToDispatchSec(Number(((Date.now() - callStartedAt) / 1000).toFixed(1)));
        }
        setToolCalls((prev) => [
          ...prev,
          {
            tool: 'dispatch_ambulance',
            input: {
              ambulanceId: selectedAmbulance?.id || 'amb-als-01',
              hospitalId: recommendedHospital?.id || 'hosp-apollo',
              approvedSeverity,
            },
            output: {
              status: 'EN_ROUTE',
              ambulance: json.data?.ambulance?.callSign || 'Vani ALS-01',
              hospital: json.data?.hospital?.name,
              etaMinutes: json.data?.ambulance?.etaMinutes,
            },
          },
        ]);
        fetchState();
      }
    } catch (err) {
      console.error('Dispatch execution failed:', err);
    } finally {
      setIsLoading(false);
    }
  };

  // Simulate Chaos Surge
  const handleSimulateSurge = async () => {
    setIsLoading(true);
    setReroutePulse(true);

    try {
      const res = await fetch('/api/surge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hospitalId: recommendedHospital?.id || 'hosp-apollo',
        }),
      });

      const json = await res.json();
      if (json.success) {
        setPreviousHospitalName(json.data.previousHospital?.name || recommendedHospital?.name || null);
        setIsSurged(true);
        setRerouteReason(json.data.rerouteReason);
        setNewHospital(json.data.newHospital);
        setRecommendedHospital(json.data.newHospital);

        // Flash route polyline
        setTimeout(() => setReroutePulse(false), 2500);

        fetchState();
      }
    } catch (err) {
      console.error('Surge simulation failed:', err);
      setReroutePulse(false);
    } finally {
      setIsLoading(false);
    }
  };

  // Reset Demo to Factory State
  const handleResetDemo = async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/reset', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        setRawTranscript('');
        setMaskedPayload('');
        setTriage(null);
        setRecommendedHospital(null);
        setSelectedAmbulance(null);
        setProposalReason(null);
        setIsDispatched(false);
        setIsSurged(false);
        setRerouteReason(null);
        setPreviousHospitalName(null);
        setNewHospital(null);
        setReroutePulse(false);
        setLastLatencyMs(null);
        setLastVoiceReply(null);
        setModelMode(null);
        setToolCalls([]);
        setCallStartedAt(null);
        setStartToTriageSec(null);
        setStartToDispatchSec(null);
        setTurnsCount(0);
        setInterruptsHandled(0);
        setAudioUsage({ inputSeconds: 0, outputSeconds: 0 });
        fetchState();
      }
    } catch (err) {
      console.error('Reset demo failed:', err);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#070b12] text-slate-100 flex flex-col p-3 sm:p-5 gap-4">
      {/* Top Header / Navigation Bar */}
      <header className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-slate-900/90 border border-slate-800 rounded-xl px-4 py-3 shadow-2xl backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-rose-600 via-red-500 to-amber-500 flex items-center justify-center shadow-lg shadow-red-950/50">
            <Radio className="w-5 h-5 text-white animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-black tracking-wider text-white flex items-center gap-1.5 font-mono">
                VA<span className="text-cyan-400">NI</span>
              </h1>
              <span className="text-[10px] font-mono font-bold bg-cyan-950 text-cyan-300 border border-cyan-800/80 px-2 py-0.5 rounded uppercase">
                Agentic Dispatch
              </span>
            </div>
            <p className="text-[11px] text-slate-400 font-mono">
              Real-Time 108 Voice Dispatch &bull; Gemini Live API &bull; Masked Logs &amp; ER Handoff
            </p>
          </div>
        </div>

        {/* Status Indicators & Reset Button */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="flex items-center gap-2 bg-slate-950 border border-slate-800 px-3 py-1.5 rounded-lg text-xs font-mono">
            <Activity className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
            <span className="text-slate-300 font-bold">Gemini Live Audio</span>
            <span className="text-slate-600">|</span>
            <span className="text-emerald-400 flex items-center gap-1">
              <Shield className="w-3 h-3" /> Transcript PII Masking
            </span>
          </div>

          <button
            onClick={handleResetDemo}
            disabled={isLoading}
            className="flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-mono font-bold px-3 py-2 rounded-lg border border-slate-700 transition cursor-pointer shadow active:scale-95"
            title="Reset mock hospitals, bed counts, and ambulances to default"
          >
            <RotateCcw className={`w-3.5 h-3.5 text-amber-400 ${isLoading ? 'animate-spin' : ''}`} />
            <span>RESET DEMO</span>
          </button>
        </div>
      </header>

      {/* Measurable Operational Metrics & Derived Unit Economics Bar */}
      <section className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 bg-slate-900/70 border border-slate-800/90 rounded-xl px-4 py-2.5 text-xs font-mono">
        <div
          className="flex flex-col"
          title="Measured end-of-user-speech to first Gemini Live audio byte"
        >
          <span className="text-[10px] text-slate-400 uppercase">Response Latency</span>
          <span className="text-emerald-400 font-bold">
            {lastLatencyMs !== null ? `${lastLatencyMs} ms` : '— (awaiting call)'}
            {modelMode === 'GEMINI_LIVE' && (
              <span className="ml-1.5 text-[9px] bg-emerald-950 text-emerald-300 px-1 py-0.5 rounded border border-emerald-700/70">
                LIVE
              </span>
            )}
          </span>
        </div>

        <div className="flex flex-col" title={MANUAL_108_BASELINE_NOTE}>
          <span className="text-[10px] text-slate-400 uppercase">Start → Triage / Dispatch</span>
          <span className="text-cyan-300 font-bold">
            {startToTriageSec !== null ? `${startToTriageSec}s` : '—'} /{' '}
            {startToDispatchSec !== null ? `${startToDispatchSec}s` : '—'}
          </span>
          <span className="text-[9px] text-slate-500">
            {startToDispatchSec !== null
              ? `Saved ~${Math.max(0, Math.round(MANUAL_108_BASELINE_SECONDS - startToDispatchSec))}s vs 210s baseline (assumption)`
              : '108 baseline: 210s (assumption)'}
          </span>
        </div>

        <div className="flex flex-col cursor-help" title={callCost.tooltip}>
          <span className="text-[10px] text-slate-400 uppercase">Derived Cost / Call</span>
          <span className="text-amber-300 font-bold">
            {callCost.totalUsd > 0
              ? `₹${callCost.totalInr.toFixed(2)} ($${callCost.totalUsd.toFixed(4)})`
              : '₹0.00 (hover formula)'}
          </span>
          <span className="text-[9px] text-slate-500">
            In {(audioUsage.inputSeconds / 60).toFixed(2)}m · Out {(audioUsage.outputSeconds / 60).toFixed(2)}m
          </span>
        </div>

        <div className="flex flex-col">
          <span className="text-[10px] text-slate-400 uppercase">Turns · Interruptions</span>
          <span className="text-purple-300 font-bold">
            {turnsCount} turn{turnsCount === 1 ? '' : 's'} · {interruptsHandled} barge-in
            {interruptsHandled === 1 ? '' : 's'}
          </span>
        </div>

        <div className="flex flex-col">
          <span className="text-[10px] text-slate-400 uppercase">Active Language</span>
          <span className="text-slate-200 font-bold">
            {modelMode === 'GEMINI_LIVE'
              ? 'Auto-detected (Live)'
              : LANGUAGES[selectedLanguage]?.nativeTag || 'Hinglish'}
          </span>
        </div>
      </section>

      {/* Main Cockpit Grid */}
      <main className="grid grid-cols-1 lg:grid-cols-12 gap-4 flex-1">
        {/* Left Column (5 Cols on LG): Voice Input, PII Masking, Audit Log */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          {/* Voice & Call Intake with PII Side-by-Side */}
          <VoicePanel
            onAudioTriageResult={handleAudioTriageResult}
            onLiveTranscriptUpdate={(raw, masked) => {
              setRawTranscript(raw);
              setMaskedPayload(masked);
            }}
            onLiveReplyUpdate={(reply) => {
              setLastVoiceReply(reply);
              setModelMode('GEMINI_LIVE');
            }}
            onLiveLatencyUpdate={(ms) => {
              setLastLatencyMs(ms);
            }}
            onLiveInterrupt={() => {
              setInterruptsHandled((c) => c + 1);
            }}
            onLiveTurnComplete={() => {
              setTurnsCount((c) => c + 1);
            }}
            onLiveAudioUsage={(usage) => {
              setAudioUsage(usage);
            }}
            onCallStarted={() => {
              setCallStartedAt(Date.now());
              setStartToTriageSec(null);
              setStartToDispatchSec(null);
              setTurnsCount(0);
              setInterruptsHandled(0);
              setAudioUsage({ inputSeconds: 0, outputSeconds: 0 });
            }}
            onLiveToolCall={handleLiveToolCall}
            onAuditRefresh={fetchState}
            isLoading={isLoading}
            setIsLoading={setIsLoading}
            rawTranscript={rawTranscript}
            maskedPayload={maskedPayload}
            lastLatencyMs={lastLatencyMs}
            lastVoiceReply={lastVoiceReply}
            selectedLanguage={selectedLanguage}
            onLanguageChange={setSelectedLanguage}
          />

          {/* Append-Only Real-Time Audit Log */}
          <AuditLog logs={auditLogs} />
        </div>

        {/* Right Column (7 Cols on LG): HITL Bar, Chaos Surge, Leaflet Map, Hospital Telemetry */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          {/* Human-in-the-Loop Triage Recommendation & Approval Bar */}
          <HITLActionBar
            triage={triage}
            recommendedHospital={recommendedHospital}
            selectedAmbulance={selectedAmbulance}
            proposalReason={proposalReason}
            isDispatched={isDispatched}
            onApproveDispatch={handleApproveDispatch}
            isLoading={isLoading}
          />

          {/* Live Gemini Function Calling Trace */}
          <ToolTraceDrawer
            toolCalls={toolCalls}
            latencyMs={lastLatencyMs}
            modelMode={modelMode}
          />

          {/* Unique Dual-Channel Golden Hour Engine: Vernacular First-Aid Coach + ER SBAR + Google Maps Corridor */}
          <GoldenHourPanel
            triage={triage}
            assignedHospital={recommendedHospital}
            previousHospitalName={previousHospitalName}
            ambulance={selectedAmbulance}
            incident={incident}
            isDispatched={isDispatched}
            isSurged={isSurged}
            selectedLanguage={selectedLanguage}
            onLanguageChange={setSelectedLanguage}
          />

          {/* Chaos / Surge Button Panel */}
          <ChaosSurgePanel
            assignedHospital={recommendedHospital}
            isDispatched={isDispatched}
            isSurged={isSurged}
            onSimulateSurge={handleSimulateSurge}
            isLoading={isLoading}
            rerouteReason={rerouteReason}
            newHospital={newHospital}
          />

          {/* Interactive OpenStreetMap Leaflet View */}
          <div className="flex-1 min-h-[400px]">
            {incident && (
              <MapComponent
                incident={incident}
                hospitals={hospitals}
                ambulances={ambulances}
                activeRouteHospitalId={recommendedHospital?.id || null}
                activeAmbulanceId={selectedAmbulance?.id || (ambulances[0]?.id ?? null)}
                isDispatched={isDispatched}
                reroutePulse={reroutePulse}
              />
            )}
          </div>

          {/* Real-Time Hospital Capacity Telemetry Grid */}
          <HospitalStatusGrid
            hospitals={hospitals}
            assignedHospitalId={recommendedHospital?.id || null}
          />
        </div>
      </main>
    </div>
  );
}
