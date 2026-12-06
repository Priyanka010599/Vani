'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  PhoneCall,
  PhoneOff,
  Play,
  ShieldCheck,
  AlertCircle,
  RefreshCw,
  Zap,
  Globe,
  AlertTriangle,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { LANGUAGES, LANGUAGE_LIST, type LanguageKey } from '@/lib/languages';
import {
  GeminiLiveClient,
  type FieldNoiseSnr,
  type LiveConnectionState,
  type LiveToolCallRecord,
} from '@/lib/liveClient';
import { maskPII } from '@/lib/pii';

interface VoicePanelProps {
  onAudioTriageResult: (data: {
    rawTranscript: string;
    maskedPayload: string;
    piiResult: unknown;
    orchestration: unknown;
    latencyMs?: number;
    language?: string;
    isBargeIn?: boolean;
  }) => void;
  onLiveTranscriptUpdate?: (raw: string, masked: string) => void;
  onLiveReplyUpdate?: (reply: string) => void;
  onLiveLatencyUpdate?: (latencyMs: number) => void;
  onLiveInterrupt?: (flushMs: number) => void;
  onLiveToolCall?: (record: LiveToolCallRecord) => void;
  onLiveTurnComplete?: () => void;
  onLiveAudioUsage?: (usage: { inputSeconds: number; outputSeconds: number }) => void;
  onCallStarted?: () => void;
  onAuditRefresh?: () => void;
  isLoading: boolean;
  setIsLoading: (val: boolean) => void;
  rawTranscript: string;
  maskedPayload: string;
  lastLatencyMs: number | null;
  lastVoiceReply: string | null;
  selectedLanguage: LanguageKey;
  onLanguageChange: (lang: LanguageKey) => void;
}

export default function VoicePanel({
  onAudioTriageResult,
  onLiveTranscriptUpdate,
  onLiveReplyUpdate,
  onLiveLatencyUpdate,
  onLiveInterrupt,
  onLiveToolCall,
  onLiveTurnComplete,
  onLiveAudioUsage,
  onCallStarted,
  onAuditRefresh,
  isLoading,
  setIsLoading,
  rawTranscript,
  maskedPayload,
  lastLatencyMs,
  lastVoiceReply,
  selectedLanguage,
  onLanguageChange,
}: VoicePanelProps) {
  const [liveState, setLiveState] = useState<LiveConnectionState>('idle');
  const [liveError, setLiveError] = useState<string | null>(null);
  const [liveNotice, setLiveNotice] = useState<string | null>(null);
  const [interruptCount, setInterruptCount] = useState(0);
  const [lastFlushMs, setLastFlushMs] = useState<number | null>(null);
  const [fieldNoiseSnr, setFieldNoiseSnr] = useState<FieldNoiseSnr>('off');
  const [isTurnOpen, setIsTurnOpen] = useState(false);
  const [totalRedactedCount, setTotalRedactedCount] = useState(0);

  const liveClientRef = useRef<GeminiLiveClient | null>(null);
  const finalizedRawRef = useRef<string>('');
  const finalizedMaskedRef = useRef<string>('');
  const openTurnRawRef = useRef<string>('');
  const turnIdleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const liveReplyRef = useRef<string>('');

  const isLiveActive =
    liveState === 'connecting' ||
    liveState === 'reconnecting' ||
    liveState === 'listening' ||
    liveState === 'speaking' ||
    liveState === 'interrupted';

  const clearTurnTimer = useCallback(() => {
    if (turnIdleTimerRef.current) {
      clearTimeout(turnIdleTimerRef.current);
      turnIdleTimerRef.current = null;
    }
  }, []);

  // Flush the buffered caller turn: mask whole turn once, update masked pane, write 1 audit entry
  const flushOpenInputTurn = useCallback(() => {
    clearTurnTimer();
    const buffered = openTurnRawRef.current.trim();
    if (!buffered) {
      setIsTurnOpen(false);
      return;
    }

    openTurnRawRef.current = '';
    setIsTurnOpen(false);

    const maskedResult = maskPII(buffered);
    finalizedRawRef.current = finalizedRawRef.current
      ? `${finalizedRawRef.current}\n${buffered}`
      : buffered;
    finalizedMaskedRef.current = finalizedMaskedRef.current
      ? `${finalizedMaskedRef.current}\n${maskedResult.masked}`
      : maskedResult.masked;

    setTotalRedactedCount((prev) => prev + maskedResult.redactedCount);
    onLiveTranscriptUpdate?.(finalizedRawRef.current, finalizedMaskedRef.current);

    fetch('/api/audit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        category: maskedResult.redactedCount > 0 ? 'PII_MASK' : 'VOICE_INPUT',
        message:
          maskedResult.redactedCount > 0
            ? `Caller turn (${maskedResult.redactedCount} PII item(s) redacted): "${maskedResult.masked}"`
            : `Caller turn (no PII detected): "${maskedResult.masked}"`,
        details: { redactedCount: maskedResult.redactedCount },
      }),
    })
      .then(() => onAuditRefresh?.())
      .catch(() => {});
  }, [clearTurnTimer, onAuditRefresh, onLiveTranscriptUpdate]);

  useEffect(() => {
    return () => {
      clearTurnTimer();
      liveClientRef.current?.disconnect();
      liveClientRef.current = null;
    };
  }, [clearTurnTimer]);

  const handleStartLiveCall = async () => {
    setLiveError(null);
    setLiveNotice(null);
    clearTurnTimer();
    finalizedRawRef.current = '';
    finalizedMaskedRef.current = '';
    openTurnRawRef.current = '';
    liveReplyRef.current = '';
    setIsTurnOpen(false);
    setTotalRedactedCount(0);
    onCallStarted?.();

    const client = new GeminiLiveClient({
      onStateChange: (next) => {
        setLiveState(next);
      },
      onInputTranscription: (chunk, isFinal) => {
        if (!isFinal || !chunk) return;
        // Concatenate sub-word fragments exactly as received (no added spaces)
        openTurnRawRef.current += chunk;
        setIsTurnOpen(true);

        // Raw pane shows client-side live fragments; masked pane stays on finalized masked turns only
        const liveRawDisplay = finalizedRawRef.current
          ? `${finalizedRawRef.current}\n${openTurnRawRef.current}`
          : openTurnRawRef.current;
        onLiveTranscriptUpdate?.(liveRawDisplay, finalizedMaskedRef.current);

        // Flush automatically after 1.5s of no new fragments
        clearTurnTimer();
        turnIdleTimerRef.current = setTimeout(() => {
          flushOpenInputTurn();
        }, 1500);
      },
      onOutputTranscription: (chunk) => {
        // Concatenate output fragments exactly as received (preserves Indic script words)
        liveReplyRef.current += chunk;
        onLiveReplyUpdate?.(liveReplyRef.current);
      },
      onLatencyMeasured: (ms) => {
        onLiveLatencyUpdate?.(ms);
      },
      onInterrupted: (flushMs) => {
        flushOpenInputTurn();
        setInterruptCount((c) => c + 1);
        setLastFlushMs(flushMs);
        liveReplyRef.current = '';
        onLiveInterrupt?.(flushMs);
      },
      onTurnComplete: () => {
        flushOpenInputTurn();
        liveReplyRef.current = '';
        onLiveTurnComplete?.();
      },
      onToolCallExecuted: (record) => {
        onLiveToolCall?.(record);
      },
      onAudioUsageUpdate: (usage) => {
        onLiveAudioUsage?.(usage);
      },
      onStatusNotice: (notice) => {
        setLiveNotice(notice);
      },
      onError: (msg) => {
        setLiveError(msg);
      },
      onAuditEvent: () => {
        onAuditRefresh?.();
      },
    });

    liveClientRef.current = client;
    try {
      await client.connect({ fieldNoiseSnr });
      onAuditRefresh?.();
    } catch {
      // Error already surfaced via onError callback
    }
  };

  const handleFieldNoiseChange = (snr: FieldNoiseSnr) => {
    setFieldNoiseSnr(snr);
    liveClientRef.current?.setFieldNoiseSnr(snr);
  };

  const handleEndLiveCall = () => {
    flushOpenInputTurn();
    liveClientRef.current?.disconnect();
    liveClientRef.current = null;
    setLiveState('idle');
  };

  // Offline scripted demo (kept clearly labelled for offline/no-mic fallback)
  const handleReplayScriptedDemo = async (langKey: LanguageKey = selectedLanguage) => {
    if (isLiveActive) {
      handleEndLiveCall();
    }
    onLanguageChange(langKey);
    setLiveError(null);
    setIsLoading(true);
    setIsTurnOpen(false);
    onCallStarted?.();
    const sc = LANGUAGES[langKey];

    const t0 = performance.now();
    try {
      const res = await fetch('/api/audio-triage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: sc.demoTranscript,
          language: sc.label,
          isBargeIn: false,
        }),
      });
      const data = await res.json();
      const clientLatency = Math.round(performance.now() - t0);
      if (data.success) {
        const count =
          typeof data.piiResult?.redactedCount === 'number'
            ? data.piiResult.redactedCount
            : maskPII(data.rawTranscript || '').redactedCount;
        setTotalRedactedCount(count);
        onAudioTriageResult({ ...data, latencyMs: data.latencyMs ?? clientLatency });
      } else {
        setLiveError(data.error || 'Offline demo request failed.');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Offline demo request failed.';
      setLiveError(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const statusBadge = () => {
    switch (liveState) {
      case 'connecting':
        return { label: 'CONNECTING LIVE...', cls: 'bg-amber-950 text-amber-300 border-amber-600/80' };
      case 'reconnecting':
        return { label: 'RECONNECTING (1011)...', cls: 'bg-amber-950 text-amber-300 border-amber-400 animate-pulse' };
      case 'listening':
        return { label: 'LIVE • LISTENING (16kHz PCM)', cls: 'bg-emerald-950 text-emerald-300 border-emerald-500/80' };
      case 'speaking':
        return { label: 'LIVE • VANI SPEAKING (24kHz PCM)', cls: 'bg-cyan-950 text-cyan-300 border-cyan-500/80' };
      case 'interrupted':
        return { label: 'BARGE-IN • QUEUE FLUSHED', cls: 'bg-amber-950 text-amber-300 border-amber-400 animate-pulse' };
      case 'error':
        return { label: 'LIVE ERROR', cls: 'bg-rose-950 text-rose-300 border-rose-500/80' };
      default:
        return { label: 'IDLE', cls: 'bg-slate-950 text-slate-400 border-slate-700' };
    }
  };

  const badge = statusBadge();
  const effectiveRedactedCount = rawTranscript ? totalRedactedCount : 0;

  return (
    <div className="flex flex-col gap-3.5 bg-slate-900/80 border border-slate-800 rounded-xl p-4 shadow-xl">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-3 flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <div
            className={`w-2.5 h-2.5 rounded-full ${
              isLiveActive ? 'bg-emerald-400 animate-ping' : 'bg-cyan-400'
            }`}
          ></div>
          <h2 className="text-sm font-bold tracking-wide uppercase text-slate-100">
            Gemini Live Voice Session
          </h2>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <span className={`text-[10px] font-mono px-2 py-0.5 rounded border font-bold ${badge.cls}`}>
            {badge.label}
          </span>

          {lastLatencyMs !== null && (
            <span
              title="Measured end-of-user-speech to first Gemini audio byte"
              className="text-[10px] font-mono bg-emerald-950/90 text-emerald-300 border border-emerald-700/80 px-2 py-0.5 rounded flex items-center gap-1 font-bold"
            >
              <Zap className="w-3 h-3" />
              {lastLatencyMs} ms
            </span>
          )}
        </div>
      </div>

      {/* Live Status / Reconnect Notice Banner */}
      {liveNotice && !liveError && (
        <div className="bg-amber-950/50 border border-amber-500/70 rounded-lg px-3 py-2 text-[11px] font-mono text-amber-200 flex items-center gap-2">
          <RefreshCw
            className={`w-3.5 h-3.5 text-amber-400 shrink-0 ${
              liveState === 'reconnecting' ? 'animate-spin' : ''
            }`}
          />
          <span>{liveNotice}</span>
        </div>
      )}

      {/* Live Error Banner */}
      {liveError && (
        <div className="bg-rose-950/60 border border-rose-500/80 rounded-lg p-2.5 text-xs font-mono text-rose-200 flex items-start justify-between gap-3 flex-wrap">
          <div className="flex items-start gap-2 flex-1 min-w-[200px]">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-rose-300">Live Session Unavailable</div>
              <div className="text-[11px] mt-0.5">{liveError}</div>
            </div>
          </div>
          <button
            onClick={() => handleReplayScriptedDemo(selectedLanguage)}
            disabled={isLoading}
            className="shrink-0 bg-slate-900 hover:bg-slate-800 text-cyan-300 border border-cyan-700/80 text-[10px] font-bold px-2.5 py-1.5 rounded cursor-pointer"
          >
            Run offline scripted demo
          </button>
        </div>
      )}

      {/* Primary Live Call Controls: Start Call / End Call */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <button
          onClick={isLiveActive ? handleEndLiveCall : handleStartLiveCall}
          disabled={isLoading || liveState === 'connecting'}
          className={`flex items-center justify-center gap-2 py-3 px-4 rounded-lg font-bold text-xs tracking-wider uppercase transition-all cursor-pointer shadow-lg ${
            isLiveActive
              ? 'bg-rose-600 hover:bg-rose-700 text-white ring-2 ring-rose-400/50'
              : 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white ring-2 ring-emerald-400/30'
          }`}
        >
          {liveState === 'connecting' ? (
            <>
              <RefreshCw className="w-4 h-4 animate-spin" />
              <span>Connecting Live...</span>
            </>
          ) : isLiveActive ? (
            <>
              <PhoneOff className="w-4 h-4" />
              <span>End Live Call</span>
            </>
          ) : (
            <>
              <PhoneCall className="w-4 h-4" />
              <span>Start Live Call (Gemini Audio)</span>
            </>
          )}
        </button>

        {/* Clearly labelled offline scripted demo */}
        <button
          onClick={() => handleReplayScriptedDemo(selectedLanguage)}
          disabled={isLoading || isLiveActive}
          className="flex items-center justify-center gap-2 py-3 px-4 rounded-lg font-semibold text-xs tracking-wider transition-all cursor-pointer bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 disabled:opacity-50"
        >
          {isLoading ? (
            <RefreshCw className="w-4 h-4 animate-spin" />
          ) : (
            <Play className="w-4 h-4 text-cyan-400" />
          )}
          <span>Replay scripted demo (offline)</span>
        </button>
      </div>

      {/* Field Noise Mixing (Honest AudioWorklet SNR Injection) */}
      <div className="flex items-center justify-between gap-2 bg-slate-950/80 border border-slate-800 rounded-lg px-3 py-2 flex-wrap">
        <span
          title="Mixes bundled CC0 traffic+siren WAV directly into the outgoing 16 kHz PCM stream with browser noiseSuppression & echoCancellation disabled. Use headphones when enabled."
          className="text-[11px] font-mono text-slate-400 flex items-center gap-1.5"
        >
          {fieldNoiseSnr !== 'off' ? (
            <Volume2 className="w-3.5 h-3.5 text-amber-400" />
          ) : (
            <VolumeX className="w-3.5 h-3.5 text-slate-500" />
          )}
          <span>Field Noise Mix (Into Mic Stream):</span>
        </span>
        <div className="flex items-center gap-1">
          {(
            [
              { id: 'off', label: 'OFF' },
              { id: '10db', label: '10 dB SNR' },
              { id: '5db', label: '5 dB SNR' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              onClick={() => handleFieldNoiseChange(opt.id)}
              className={`px-2 py-1 rounded text-[10px] font-mono font-bold border transition cursor-pointer ${
                fieldNoiseSnr === opt.id
                  ? opt.id === 'off'
                    ? 'bg-slate-800 text-slate-200 border-slate-600'
                    : 'bg-amber-950/90 text-amber-300 border-amber-500/80'
                  : 'bg-slate-900 text-slate-500 border-slate-800 hover:text-slate-300'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Language selector (used for offline scripted demo & First-Aid Coach display) */}
      <div className="flex items-center justify-between gap-2 bg-slate-950/80 border border-slate-800 rounded-lg px-3 py-2 flex-wrap">
        <span className="text-[11px] font-mono text-slate-400 flex items-center gap-1.5">
          <Globe className="w-3.5 h-3.5 text-cyan-400" />
          Offline Demo / Coach Language:
        </span>
        <select
          value={selectedLanguage}
          onChange={(e) => onLanguageChange(e.target.value as LanguageKey)}
          disabled={isLoading}
          className="bg-slate-900 border border-cyan-800/70 text-cyan-200 text-xs font-mono font-bold rounded px-2.5 py-1 focus:outline-none focus:ring-1 focus:ring-cyan-500"
        >
          {LANGUAGE_LIST.map((lang) => (
            <option key={lang.key} value={lang.key}>
              {lang.label} ({lang.nativeTag})
            </option>
          ))}
        </select>
      </div>

      {/* Live Turn-Taking & Barge-In Telemetry Strip */}
      {(isLiveActive || lastVoiceReply || interruptCount > 0) && (
        <div className="flex flex-col gap-1.5 bg-slate-950/80 border border-slate-800 rounded-lg p-2.5 text-[11px] font-mono">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-cyan-400 font-bold uppercase text-[10px]">
              {liveState === 'speaking'
                ? '🔊 Gemini Native Audio Speaking (Speak anytime to barge in)'
                : '🤖 Vani Output Transcription'}
            </span>
            {interruptCount > 0 && (
              <span className="text-[10px] bg-amber-950/80 text-amber-300 border border-amber-600/60 px-1.5 py-0.5 rounded">
                Barge-Ins: {interruptCount}
                {lastFlushMs !== null ? ` (flush ${lastFlushMs} ms)` : ''}
              </span>
            )}
          </div>
          <p className="text-slate-300 leading-snug">
            {lastVoiceReply ||
              (isLiveActive
                ? 'Speak in Hinglish, Tanglish, Hindi, Telugu, Kannada, Malayalam, Marathi, Bengali, or English...'
                : 'No spoken reply yet.')}
          </p>
        </div>
      )}

      {/* Side-by-Side Transcript & PII Redaction View */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono flex-wrap gap-1">
          <span className="flex items-center gap-1">
            <AlertCircle className="w-3.5 h-3.5 text-amber-400" />
            Masking protects transcripts, audit log &amp; ER handoff (Gemini hears raw audio)
          </span>
          <span className="flex items-center gap-1 text-emerald-400">
            <ShieldCheck className="w-3.5 h-3.5" />
            Raw stays client-side
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="bg-slate-950/90 border border-slate-800 rounded-lg p-3 flex flex-col justify-between">
            <div className="text-[10px] font-mono uppercase text-slate-400 mb-1 flex items-center justify-between">
              <span>Raw Input Transcription</span>
              <span className="text-amber-400 font-bold">Client-Only</span>
            </div>
            <p className="text-xs font-mono text-slate-300 leading-relaxed min-h-[50px] whitespace-pre-wrap">
              {rawTranscript || (
                <span className="text-slate-600 italic">
                  Click &ldquo;Start Live Call&rdquo; to speak directly to Gemini Live API, or run the offline scripted demo.
                </span>
              )}
            </p>
          </div>

          <div className="bg-slate-950/90 border border-cyan-900/60 rounded-lg p-3 flex flex-col justify-between">
            <div className="text-[10px] font-mono uppercase text-cyan-400 mb-1 flex items-center justify-between">
              <span>Masked Transcript (Audit &amp; SBAR)</span>
              {effectiveRedactedCount > 0 ? (
                <span className="bg-emerald-950 text-emerald-300 px-1.5 py-0.5 rounded text-[9px]">
                  PII REDACTED ({effectiveRedactedCount})
                </span>
              ) : (
                <span className="bg-slate-900 text-slate-400 px-1.5 py-0.5 rounded text-[9px]">
                  No PII detected
                </span>
              )}
            </div>
            <div className="text-xs font-mono text-slate-200 leading-relaxed min-h-[50px] whitespace-pre-wrap">
              {maskedPayload || isTurnOpen ? (
                <>
                  {maskedPayload &&
                    maskedPayload
                      .split(/(\[NAME_REDACTED\]|\[PHONE_REDACTED\]|\[EMAIL_REDACTED\])/g)
                      .map((part, idx) => {
                        if (part === '[NAME_REDACTED]') {
                          return (
                            <span
                              key={idx}
                              className="bg-amber-950/80 text-amber-300 border border-amber-500/60 px-1 py-0.5 rounded font-bold mx-0.5"
                            >
                              [NAME_REDACTED]
                            </span>
                          );
                        }
                        if (part === '[PHONE_REDACTED]') {
                          return (
                            <span
                              key={idx}
                              className="bg-rose-950/80 text-rose-300 border border-rose-500/60 px-1 py-0.5 rounded font-bold mx-0.5"
                            >
                              [PHONE_REDACTED]
                            </span>
                          );
                        }
                        if (part === '[EMAIL_REDACTED]') {
                          return (
                            <span
                              key={idx}
                              className="bg-purple-950/80 text-purple-300 border border-purple-500/60 px-1 py-0.5 rounded font-bold mx-0.5"
                            >
                              [EMAIL_REDACTED]
                            </span>
                          );
                        }
                        return <span key={idx}>{part}</span>;
                      })}
                  {isTurnOpen && (
                    <span className="text-slate-500 italic">
                      {maskedPayload ? '\n…' : '…'}
                    </span>
                  )}
                </>
              ) : (
                <span className="text-slate-600 italic">Awaiting live call transcription...</span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
