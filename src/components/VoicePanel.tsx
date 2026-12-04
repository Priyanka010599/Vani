'use client';

import React, { useState, useRef } from 'react';
import { Mic, MicOff, Play, ShieldCheck, AlertCircle, RefreshCw } from 'lucide-react';

interface VoicePanelProps {
  onAudioTriageResult: (data: {
    rawTranscript: string;
    maskedPayload: string;
    piiResult: unknown;
    orchestration: unknown;
  }) => void;
  isLoading: boolean;
  setIsLoading: (val: boolean) => void;
  rawTranscript: string;
  maskedPayload: string;
}

export default function VoicePanel({
  onAudioTriageResult,
  isLoading,
  setIsLoading,
  rawTranscript,
  maskedPayload,
}: VoicePanelProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  // 1-Click Demo Scenario Text
  const DEMO_TRANSCRIPT =
    'Hello, main Rajesh bol raha hoon, phone 9876543210. MG Road pe accident hua hai, patient ko chest pain aur heavy bleeding hai.';

  // Play synthesized Hinglish audio simulation
  const speakHinglishDemo = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'hi-IN'; // Prefer Hindi or Indian English voice
    utterance.rate = 1.05;
    utterance.pitch = 1.1;
    utterance.onstart = () => setIsPlayingAudio(true);
    utterance.onend = () => setIsPlayingAudio(false);
    utterance.onerror = () => setIsPlayingAudio(false);
    window.speechSynthesis.speak(utterance);
  };

  // Trigger 1-Click Demo Call
  const handleReplayDemo = async () => {
    setIsLoading(true);
    speakHinglishDemo(DEMO_TRANSCRIPT);

    try {
      const res = await fetch('/api/audio-triage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: DEMO_TRANSCRIPT }),
      });
      const data = await res.json();
      if (data.success) {
        onAudioTriageResult(data);
      }
    } catch (err) {
      console.error('Demo call triage failed:', err);
    } finally {
      setIsLoading(false);
    }
  };

  // Live Microphone Recording
  const startRecording = async () => {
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
        // Convert to base64
        const reader = new FileReader();
        reader.readAsDataURL(audioBlob);
        reader.onloadend = async () => {
          const base64Data = (reader.result as string).split(',')[1];
          setIsLoading(true);
          try {
            const res = await fetch('/api/audio-triage', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                audioBase64: base64Data,
                mimeType: 'audio/webm',
              }),
            });
            const data = await res.json();
            if (data.success) {
              onAudioTriageResult(data);
            }
          } catch (err) {
            console.error('Mic audio triage failed:', err);
          } finally {
            setIsLoading(false);
          }
        };

        // Stop all audio tracks
        stream.getTracks().forEach((track) => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
    } catch (err) {
      console.warn('Microphone permission denied or not available, falling back to demo mode:', err);
      alert('Microphone access unavailable or denied. Use the 1-Click "Replay Demo Call" button.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 bg-slate-900/80 border border-slate-800 rounded-xl p-4 shadow-xl">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <div className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-pulse"></div>
          <h2 className="text-sm font-bold tracking-wide uppercase text-slate-100 flex items-center gap-2">
            Voice & Multilingual Call Intake
          </h2>
        </div>
        <span className="text-[10px] font-mono bg-cyan-950 text-cyan-300 border border-cyan-800/80 px-2 py-0.5 rounded">
          gemini-2.5-flash audio
        </span>
      </div>

      {/* Action Buttons: Live Mic & 1-Click Replay */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {/* Live Mic Button */}
        <button
          onClick={isRecording ? stopRecording : startRecording}
          disabled={isLoading}
          className={`flex items-center justify-center gap-2 py-3 px-4 rounded-lg font-semibold text-xs tracking-wider transition-all cursor-pointer shadow-lg ${
            isRecording
              ? 'bg-rose-600 hover:bg-rose-700 text-white animate-pulse ring-4 ring-rose-500/30'
              : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
          }`}
        >
          {isRecording ? (
            <>
              <MicOff className="w-4 h-4 text-white" />
              <span>STOP RECORDING (LISTENING...)</span>
            </>
          ) : (
            <>
              <Mic className="w-4 h-4 text-rose-400" />
              <span>RECORD CALL (MIC)</span>
            </>
          )}
        </button>

        {/* 1-Click Demo Button */}
        <button
          onClick={handleReplayDemo}
          disabled={isLoading || isRecording}
          className={`flex items-center justify-center gap-2 py-3 px-4 rounded-lg font-bold text-xs tracking-wider transition-all cursor-pointer shadow-lg ${
            isPlayingAudio
              ? 'bg-amber-600 text-white ring-4 ring-amber-500/30'
              : 'bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white'
          }`}
        >
          {isLoading ? (
            <>
              <RefreshCw className="w-4 h-4 animate-spin" />
              <span>TRIAGING CALL...</span>
            </>
          ) : (
            <>
              <Play className="w-4 h-4 fill-white" />
              <span>REPLAY DEMO CALL (HINGLISH)</span>
            </>
          )}
        </button>
      </div>

      {/* Audio Waveform / Playing Indicator */}
      {(isRecording || isPlayingAudio) && (
        <div className="flex items-center justify-center gap-1.5 py-2 bg-slate-950/60 rounded-lg border border-slate-800">
          <div className="w-1 h-4 bg-cyan-400 animate-pulse"></div>
          <div className="w-1 h-6 bg-cyan-500 animate-pulse delay-75"></div>
          <div className="w-1 h-3 bg-cyan-400 animate-pulse delay-150"></div>
          <div className="w-1 h-7 bg-cyan-300 animate-pulse delay-100"></div>
          <div className="w-1 h-5 bg-cyan-500 animate-pulse delay-200"></div>
          <span className="text-[11px] font-mono text-cyan-300 ml-2">
            {isRecording ? 'Listening for Hinglish audio...' : 'Playing Hinglish scenario audio...'}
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
                  Press &ldquo;Record Call&rdquo; or click &ldquo;Replay Demo Call (Hinglish)&rdquo; to ingest emergency dispatch call.
                </span>
              )}
            </p>
          </div>

          {/* Masked Payload (Right) */}
          <div className="bg-slate-950/90 border border-cyan-900/60 rounded-lg p-3 flex flex-col justify-between">
            <div className="text-[10px] font-mono uppercase text-cyan-400 mb-1 flex items-center justify-between">
              <span>Sanitized Payload (Passed to Orchestrator)</span>
              <span className="bg-emerald-950 text-emerald-300 px-1.5 py-0.2 rounded text-[9px]">
                HIPAA / DPDP Compliant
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
