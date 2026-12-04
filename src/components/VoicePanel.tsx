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
} from 'lucide-react';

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
}

const SCENARIOS = {
  hinglish: {
    label: 'Hinglish (Trauma)',
    langCode: 'hi-IN',
    language: 'Hinglish',
    text: 'Hello, main Rajesh bol raha hoon, phone 9876543210. MG Road pe accident hua hai, patient ko chest pain aur heavy bleeding hai.',
  },
  tanglish: {
    label: 'Tanglish (Cardiac ICU)',
    langCode: 'ta-IN',
    language: 'Tanglish',
    text: 'Vanakkam, en peru Karthik, number 9840123456. Anna Salai bus stop kitta patient-ku severe breathing problem and sudden collapse aagiduchu, urgent ICU venum!',
  },
};

const BARGE_IN_TEXT =
  'Ruko! Patient abhi unconscious ho gaya hai aur cardiac arrest symptoms hain — urgent ICU aur ALS ambulance bhejo!';

export default function VoicePanel({
  onAudioTriageResult,
  isLoading,
  setIsLoading,
  rawTranscript,
  maskedPayload,
  lastLatencyMs,
  lastVoiceReply,
}: VoicePanelProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [activeSpeaker, setActiveSpeaker] = useState<'CALLER' | 'VANI' | null>(null);
  const [fieldNoiseOn, setFieldNoiseOn] = useState(false);
  const [bargeInTriggered, setBargeInTriggered] = useState(false);
  const [selectedLang, setSelectedLang] = useState<'hinglish' | 'tanglish'>('hinglish');

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const noiseSourceRef = useRef<AudioBufferSourceNode | null>(null);

  // Cleanup ambient noise on unmount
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

  // Toggle realistic low-volume ambient street noise (Web Audio API)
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
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = audioCtxRef.current || new AudioCtx();
      audioCtxRef.current = ctx;

      const bufferSize = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0.0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        // Brown/street rumble filter
        data[i] = (lastOut + 0.03 * white) / 1.03;
        lastOut = data[i];
      }

      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;

      const gain = ctx.createGain();
      gain.gain.value = 0.08; // Subtle realistic field background noise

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

  // Trigger 1-Click Multilingual Demo Call
  const handleReplayDemo = async (scenarioKey: 'hinglish' | 'tanglish') => {
    setSelectedLang(scenarioKey);
    setBargeInTriggered(false);
    setIsLoading(true);
    const sc = SCENARIOS[scenarioKey];
    speakText(sc.text, sc.langCode, 'CALLER');

    const t0 = performance.now();
    try {
      const res = await fetch('/api/audio-triage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: sc.text,
          language: sc.language,
          isBargeIn: false,
        }),
      });
      const data = await res.json();
      const clientLatency = Math.round(performance.now() - t0);
      if (data.success) {
        onAudioTriageResult({ ...data, latencyMs: data.latencyMs || clientLatency });
        // Turn-taking: Vani replies aloud after caller intake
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

  // Mid-Sentence Interruption (Barge-In)
  const handleBargeIn = async () => {
    // Immediately interrupt Vani's speech output
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
    setActiveSpeaker(null);
    setBargeInTriggered(true);
    setIsLoading(true);

    speakText(BARGE_IN_TEXT, 'hi-IN', 'CALLER');

    const t0 = performance.now();
    try {
      const res = await fetch('/api/audio-triage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: BARGE_IN_TEXT,
          language: 'Hinglish (Barge-In)',
          isBargeIn: true,
        }),
      });
      const data = await res.json();
      const clientLatency = Math.round(performance.now() - t0);
      if (data.success) {
        onAudioTriageResult({ ...data, latencyMs: data.latencyMs || clientLatency, isBargeIn: true });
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

  // Live Microphone Recording (with automatic barge-in cancellation)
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
                language: 'Live Mic',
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
      alert('Microphone access unavailable or denied. Use the Hinglish / Tanglish Demo Call buttons.');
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
            Voice &amp; Vernacular Call Intake
          </h2>
        </div>

        <div className="flex items-center gap-2">
          {/* Ambient Field Noise Toggle */}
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

      {/* Action Buttons: Live Mic + 2 Vernacular Scenarios */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {/* Live Mic Button */}
        <button
          onClick={isRecording ? stopRecording : startRecording}
          disabled={isLoading}
          className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg font-semibold text-[11px] tracking-wider transition-all cursor-pointer shadow-lg ${
            isRecording
              ? 'bg-rose-600 hover:bg-rose-700 text-white animate-pulse ring-4 ring-rose-500/30'
              : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
          }`}
        >
          {isRecording ? (
            <>
              <MicOff className="w-3.5 h-3.5 text-white" />
              <span>STOP MIC</span>
            </>
          ) : (
            <>
              <Mic className="w-3.5 h-3.5 text-rose-400" />
              <span>LIVE MIC</span>
            </>
          )}
        </button>

        {/* Scenario 1: Hinglish */}
        <button
          onClick={() => handleReplayDemo('hinglish')}
          disabled={isLoading || isRecording}
          className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg font-bold text-[11px] tracking-wider transition-all cursor-pointer shadow-lg ${
            selectedLang === 'hinglish' && isSpeaking && activeSpeaker === 'CALLER'
              ? 'bg-amber-600 text-white ring-2 ring-amber-400/50'
              : 'bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white'
          }`}
        >
          {isLoading ? (
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Play className="w-3.5 h-3.5 fill-white" />
          )}
          <span>HINGLISH CALL</span>
        </button>

        {/* Scenario 2: Tanglish */}
        <button
          onClick={() => handleReplayDemo('tanglish')}
          disabled={isLoading || isRecording}
          className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg font-bold text-[11px] tracking-wider transition-all cursor-pointer shadow-lg ${
            selectedLang === 'tanglish' && isSpeaking && activeSpeaker === 'CALLER'
              ? 'bg-amber-600 text-white ring-2 ring-amber-400/50'
              : 'bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white'
          }`}
        >
          {isLoading ? (
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Play className="w-3.5 h-3.5 fill-white" />
          )}
          <span>TANGLISH CALL</span>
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
              ? 'Listening (Live Mic — Hinglish / Tanglish / Hindi / English)...'
              : activeSpeaker === 'VANI'
              ? 'Vani responding aloud (click Interrupt Mid-Sentence to test barge-in)...'
              : 'Streaming caller vernacular audio...'}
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
          {/* Raw Transcript (Left) */}
          <div className="bg-slate-950/90 border border-slate-800 rounded-lg p-3 flex flex-col justify-between">
            <div className="text-[10px] font-mono uppercase text-slate-400 mb-1 flex items-center justify-between">
              <span>Raw Audio Transcript</span>
              <span className="text-amber-400 font-bold">Unredacted</span>
            </div>
            <p className="text-xs font-mono text-slate-300 leading-relaxed min-h-[50px]">
              {rawTranscript || (
                <span className="text-slate-600 italic">
                  Use Live Mic, Hinglish Call, or Tanglish Call to start real-time voice triage.
                </span>
              )}
            </p>
          </div>

          {/* Masked Payload (Right) */}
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
