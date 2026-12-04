'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  Mic,
  MicOff,
  Play,
  ShieldCheck,
  AlertCircle,
  RefreshCw,
  Hand,
  Volume2,
  VolumeX,
  Zap,
  Globe,
} from 'lucide-react';
import { LANGUAGES, LANGUAGE_LIST, type LanguageKey } from '@/lib/languages';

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
  isLoading,
  setIsLoading,
  rawTranscript,
  maskedPayload,
  lastLatencyMs,
  lastVoiceReply,
  selectedLanguage,
  onLanguageChange,
}: VoicePanelProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [activeSpeaker, setActiveSpeaker] = useState<'CALLER' | 'VANI' | null>(null);
  const [fieldNoiseOn, setFieldNoiseOn] = useState(false);
  const [bargeInTriggered, setBargeInTriggered] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const noiseSourceRef = useRef<AudioBufferSourceNode | null>(null);

  const activeLangCfg = LANGUAGES[selectedLanguage] || LANGUAGES.hinglish;

  useEffect(() => {
    return () => {
      if (noiseSourceRef.current) {
        try {
          noiseSourceRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, []);

  const toggleFieldNoise = () => {
    if (fieldNoiseOn) {
      try {
        noiseSourceRef.current?.stop();
      } catch {
        // ignore
      }
      noiseSourceRef.current = null;
      setFieldNoiseOn(false);
      return;
    }

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = audioCtxRef.current || new AudioCtx();
      audioCtxRef.current = ctx;

      const bufferSize = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0.0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.03 * white) / 1.03;
        lastOut = data[i];
      }

      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;

      const gain = ctx.createGain();
      gain.gain.value = 0.08;

      noise.connect(gain);
      gain.connect(ctx.destination);
      noise.start();

      noiseSourceRef.current = noise;
      setFieldNoiseOn(true);
    } catch (err) {
      console.warn('Web Audio ambient noise unavailable:', err);
    }
  };

  const speakText = (text: string, lang: string, speaker: 'CALLER' | 'VANI') => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    utterance.rate = speaker === 'VANI' ? 1.05 : 1.08;
    utterance.pitch = speaker === 'VANI' ? 0.95 : 1.1;
    utterance.onstart = () => {
      setIsSpeaking(true);
      setActiveSpeaker(speaker);
    };
    utterance.onend = () => {
      setIsSpeaking(false);
      setActiveSpeaker(null);
    };
    utterance.onerror = () => {
      setIsSpeaking(false);
      setActiveSpeaker(null);
    };
    window.speechSynthesis.speak(utterance);
  };

  const handleReplayDemo = async (langKey: LanguageKey = selectedLanguage) => {
    onLanguageChange(langKey);
    setBargeInTriggered(false);
    setIsLoading(true);
    const sc = LANGUAGES[langKey];
    speakText(sc.demoTranscript, sc.speechLang, 'CALLER');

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
        onAudioTriageResult({ ...data, latencyMs: data.latencyMs || clientLatency });
        if (data.orchestration?.voiceReply) {
          setTimeout(() => {
            speakText(data.orchestration.voiceReply, 'en-IN', 'VANI');
          }, 1200);
        }
      }
    } catch (err) {
      console.error('Demo call triage failed:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleBargeIn = async () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
    setActiveSpeaker(null);
    setBargeInTriggered(true);
    setIsLoading(true);

    const sc = activeLangCfg;
    speakText(sc.bargeInTranscript, sc.speechLang, 'CALLER');

    const t0 = performance.now();
    try {
      const res = await fetch('/api/audio-triage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: sc.bargeInTranscript,
          language: `${sc.label} (Barge-In)`,
          isBargeIn: true,
        }),
      });
      const data = await res.json();
      const clientLatency = Math.round(performance.now() - t0);
      if (data.success) {
        onAudioTriageResult({
          ...data,
          latencyMs: data.latencyMs || clientLatency,
          isBargeIn: true,
        });
        if (data.orchestration?.voiceReply) {
          setTimeout(() => {
            speakText(data.orchestration.voiceReply, 'en-IN', 'VANI');
          }, 1000);
        }
      }
    } catch (err) {
      console.error('Barge-in triage failed:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const startRecording = async () => {
    const wasVaniSpeaking = isSpeaking && activeSpeaker === 'VANI';
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      setActiveSpeaker(null);
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream, { mimeType: 'audio/webm' });
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const reader = new FileReader();
        reader.readAsDataURL(audioBlob);
        reader.onloadend = async () => {
          const base64Data = (reader.result as string).split(',')[1];
          setIsLoading(true);
          const t0 = performance.now();
          try {
            const res = await fetch('/api/audio-triage', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                audioBase64: base64Data,
                mimeType: 'audio/webm',
                language: `Live Mic (${activeLangCfg.label})`,
                isBargeIn: wasVaniSpeaking,
              }),
            });
            const data = await res.json();
            const clientLatency = Math.round(performance.now() - t0);
            if (data.success) {
              onAudioTriageResult({ ...data, latencyMs: data.latencyMs || clientLatency });
              if (data.orchestration?.voiceReply) {
                speakText(data.orchestration.voiceReply, 'en-IN', 'VANI');
              }
            }
          } catch (err) {
            console.error('Mic audio triage failed:', err);
          } finally {
            setIsLoading(false);
          }
        };

        stream.getTracks().forEach((track) => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
    } catch (err) {
      console.warn('Microphone permission denied or not available:', err);
      alert('Microphone access unavailable or denied. Use the Replay Demo Call button for any language.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  return (
    <div className="flex flex-col gap-3.5 bg-slate-900/80 border border-slate-800 rounded-xl p-4 shadow-xl">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-3 flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <div className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-pulse"></div>
          <h2 className="text-sm font-bold tracking-wide uppercase text-slate-100">
            Pan-India Voice Call Intake
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={toggleFieldNoise}
            title="Simulate realistic street/traffic background noise"
            className={`flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded border transition cursor-pointer ${
              fieldNoiseOn
                ? 'bg-amber-950/90 text-amber-300 border-amber-500/70'
                : 'bg-slate-950 text-slate-400 border-slate-700 hover:text-slate-200'
            }`}
          >
            {fieldNoiseOn ? <Volume2 className="w-3 h-3" /> : <VolumeX className="w-3 h-3" />}
            <span>Field Noise: {fieldNoiseOn ? 'ON' : 'OFF'}</span>
          </button>

          {lastLatencyMs !== null && (
            <span className="text-[10px] font-mono bg-emerald-950/90 text-emerald-300 border border-emerald-700/80 px-2 py-0.5 rounded flex items-center gap-1 font-bold">
              <Zap className="w-3 h-3" />
              {lastLatencyMs} ms
            </span>
          )}
        </div>
      </div>

      {/* All-India Language Selector Bar */}
      <div className="flex items-center justify-between gap-2 bg-slate-950/80 border border-slate-800 rounded-lg px-3 py-2 flex-wrap">
        <span className="text-[11px] font-mono text-slate-400 flex items-center gap-1.5">
          <Globe className="w-3.5 h-3.5 text-cyan-400" />
          Caller Language (8 Indic + EN):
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

      {/* Action Buttons: Live Mic + Selected Language Demo + Quick Tanglish/Hinglish Toggle */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <button
          onClick={isRecording ? stopRecording : startRecording}
          disabled={isLoading}
          className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg font-semibold text-xs tracking-wider transition-all cursor-pointer shadow-lg ${
            isRecording
              ? 'bg-rose-600 hover:bg-rose-700 text-white animate-pulse ring-4 ring-rose-500/30'
              : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
          }`}
        >
          {isRecording ? (
            <>
              <MicOff className="w-4 h-4 text-white" />
              <span>STOP MIC (ANY LANGUAGE)</span>
            </>
          ) : (
            <>
              <Mic className="w-4 h-4 text-rose-400" />
              <span>LIVE MIC (ANY LANGUAGE)</span>
            </>
          )}
        </button>

        <button
          onClick={() => handleReplayDemo(selectedLanguage)}
          disabled={isLoading || isRecording}
          className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg font-bold text-xs tracking-wider transition-all cursor-pointer shadow-lg ${
            isSpeaking && activeSpeaker === 'CALLER'
              ? 'bg-amber-600 text-white ring-2 ring-amber-400/50'
              : 'bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white'
          }`}
        >
          {isLoading ? (
            <RefreshCw className="w-4 h-4 animate-spin" />
          ) : (
            <Play className="w-4 h-4 fill-white" />
          )}
          <span>REPLAY {activeLangCfg.nativeTag} CALL</span>
        </button>
      </div>

      {/* Turn-Taking & Mid-Sentence Interruption (Barge-In) Strip */}
      {rawTranscript && (
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 bg-slate-950/80 border border-slate-800 rounded-lg p-2.5">
          <div className="text-[11px] font-mono text-slate-300 flex-1 leading-snug">
            <span className="text-cyan-400 font-bold uppercase text-[10px] mr-1.5">
              {activeSpeaker === 'VANI' ? '🔊 Vani Speaking:' : '🤖 Vani Turn-Taking Reply:'}
            </span>
            <span>{lastVoiceReply || 'Ready for dispatcher confirmation or caller interruption.'}</span>
          </div>

          <button
            onClick={handleBargeIn}
            disabled={isLoading}
            className={`shrink-0 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg font-bold text-[10px] uppercase tracking-wider transition cursor-pointer border ${
              bargeInTriggered
                ? 'bg-amber-950/80 text-amber-300 border-amber-500/70'
                : 'bg-amber-600 hover:bg-amber-500 text-white border-amber-400 shadow-lg'
            }`}
          >
            <Hand className="w-3.5 h-3.5" />
            <span>{bargeInTriggered ? 'Barge-In Processed ✓' : 'Interrupt Mid-Sentence (Barge-In)'}</span>
          </button>
        </div>
      )}

      {/* Audio Waveform / Playing Indicator */}
      {(isRecording || isSpeaking) && (
        <div className="flex items-center justify-center gap-1.5 py-1.5 bg-slate-950/60 rounded-lg border border-slate-800">
          <div className="w-1 h-3.5 bg-cyan-400 animate-pulse"></div>
          <div className="w-1 h-5 bg-cyan-500 animate-pulse delay-75"></div>
          <div className="w-1 h-3 bg-cyan-400 animate-pulse delay-150"></div>
          <div className="w-1 h-6 bg-cyan-300 animate-pulse delay-100"></div>
          <div className="w-1 h-4 bg-cyan-500 animate-pulse delay-200"></div>
          <span className="text-[11px] font-mono text-cyan-300 ml-2">
            {isRecording
              ? 'Listening (Any Indian Language / Code-Switched Speech)...'
              : activeSpeaker === 'VANI'
              ? 'Vani responding aloud (click Interrupt Mid-Sentence to test barge-in)...'
              : `Streaming ${activeLangCfg.label} emergency audio...`}
          </span>
        </div>
      )}

      {/* Side-by-Side PII Inspection View */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono">
          <span className="flex items-center gap-1">
            <AlertCircle className="w-3.5 h-3.5 text-amber-400" />
            Raw Transmission vs. Masked Sanitization
          </span>
          <span className="flex items-center gap-1 text-emerald-400">
            <ShieldCheck className="w-3.5 h-3.5" />
            Zero PII Leakage Enforced
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="bg-slate-950/90 border border-slate-800 rounded-lg p-3 flex flex-col justify-between">
            <div className="text-[10px] font-mono uppercase text-slate-400 mb-1 flex items-center justify-between">
              <span>Raw Audio Transcript</span>
              <span className="text-amber-400 font-bold">Unredacted</span>
            </div>
            <p className="text-xs font-mono text-slate-300 leading-relaxed min-h-[50px]">
              {rawTranscript || (
                <span className="text-slate-600 italic">
                  Pick any of 8 languages above and click Replay Call, or speak live into the mic.
                </span>
              )}
            </p>
          </div>

          <div className="bg-slate-950/90 border border-cyan-900/60 rounded-lg p-3 flex flex-col justify-between">
            <div className="text-[10px] font-mono uppercase text-cyan-400 mb-1 flex items-center justify-between">
              <span>Sanitized Payload (To Gemini)</span>
              <span className="bg-emerald-950 text-emerald-300 px-1.5 py-0.5 rounded text-[9px]">
                DPDP / HIPAA
              </span>
            </div>
            <div className="text-xs font-mono text-slate-200 leading-relaxed min-h-[50px]">
              {maskedPayload ? (
                maskedPayload.split(/(\[NAME_REDACTED\]|\[PHONE_REDACTED\])/g).map((part, idx) => {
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
                  return <span key={idx}>{part}</span>;
                })
              ) : (
                <span className="text-slate-600 italic">Awaiting call ingestion...</span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
