'use client';

import { GoogleGenAI, type LiveServerMessage, type Session } from '@google/genai';
import { buildBaseLiveConfig } from './liveConfig';

export type LiveConnectionState =
  | 'idle'
  | 'connecting'
  | 'reconnecting'
  | 'listening'
  | 'speaking'
  | 'interrupted'
  | 'error';

export type FieldNoiseSnr = 'off' | '10db' | '5db';

export interface LiveConnectOptions {
  fieldNoiseSnr?: FieldNoiseSnr;
}

export interface LiveToolCallRecord {
  id: string;
  tool: string;
  input: unknown;
  output: unknown;
  durationMs: number;
}

export interface LiveSessionCallbacks {
  onStateChange?: (state: LiveConnectionState) => void;
  onInputTranscription?: (text: string, isFinal: boolean) => void;
  onOutputTranscription?: (text: string) => void;
  onLatencyMeasured?: (latencyMs: number) => void;
  onInterrupted?: (flushMs: number) => void;
  onTurnComplete?: () => void;
  onToolCallExecuted?: (record: LiveToolCallRecord) => void;
  onAudioUsageUpdate?: (usage: { inputSeconds: number; outputSeconds: number }) => void;
  onStatusNotice?: (notice: string | null) => void;
  onError?: (message: string) => void;
  onAuditEvent?: () => void;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}

function base64ToInt16Array(base64: string): Int16Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
}

export class GeminiLiveClient {
  private session: Session | null = null;
  private captureCtx: AudioContext | null = null;
  private playbackCtx: AudioContext | null = null;
  private micStream: MediaStream | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;

  private activeSources: Set<AudioBufferSourceNode> = new Set();
  private cancelledToolIds: Set<string> = new Set();
  private nextPlayTime = 0;
  private state: LiveConnectionState = 'idle';
  private callbacks: LiveSessionCallbacks;

  // Latency & usage tracking
  private lastSpeechFrameTs: number | null = null;
  private consecutiveSpeechFrames = 0;
  private inCallerUtterance = false;
  private awaitingFirstAudioByte = false;
  private modelHasStartedTurn = false;
  private inputSamplesSent = 0;
  private outputSamplesReceived = 0;
  private modelName = '';
  private lastConnectOptions: LiveConnectOptions = {};
  private reconnectAttempts = 0;
  private manualDisconnect = false;

  constructor(callbacks: LiveSessionCallbacks = {}) {
    this.callbacks = callbacks;
  }

  public getModelName(): string {
    return this.modelName;
  }

  private setState(next: LiveConnectionState) {
    this.state = next;
    this.callbacks.onStateChange?.(next);
  }

  private postAudit(category: 'BARGE_IN' | 'VOICE_INPUT' | 'PII_MASK', message: string, details?: Record<string, unknown>) {
    fetch('/api/audit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ category, message, details }),
    })
      .then(() => this.callbacks.onAuditEvent?.())
      .catch((err) => console.warn('Audit log post failed:', err));
  }

  public async connect(options: LiveConnectOptions = {}, isReconnect = false): Promise<void> {
    if (
      !isReconnect &&
      (this.state === 'connecting' ||
        this.state === 'reconnecting' ||
        this.state === 'listening' ||
        this.state === 'speaking')
    ) {
      return;
    }

    const noiseSnr: FieldNoiseSnr = options.fieldNoiseSnr || 'off';
    const fieldNoiseActive = noiseSnr !== 'off';
    this.lastConnectOptions = { fieldNoiseSnr: noiseSnr };
    this.manualDisconnect = false;

    if (!isReconnect) {
      this.reconnectAttempts = 0;
      this.inputSamplesSent = 0;
      this.outputSamplesReceived = 0;
      this.callbacks.onStatusNotice?.(null);
    }

    this.setState(isReconnect ? 'reconnecting' : 'connecting');
    this.lastSpeechFrameTs = null;
    this.consecutiveSpeechFrames = 0;
    this.inCallerUtterance = false;
    this.awaitingFirstAudioByte = false;
    this.modelHasStartedTurn = false;

    try {
      // 1. Mint single-use ephemeral token server-side
      const tokenRes = await fetch('/api/live-token', {
        method: 'POST',
        cache: 'no-store',
      });
      const tokenData = await tokenRes.json();
      if (!tokenRes.ok || !tokenData.success || !tokenData.token) {
        throw new Error(tokenData.error || 'Unable to mint Gemini Live ephemeral token.');
      }

      const ephemeralToken: string = tokenData.token;
      const model: string = tokenData.model;
      this.modelName = model;

      // 2. Request microphone access (disable browser DSP when Field Noise mode is ON)
      this.micStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: !fieldNoiseActive,
          noiseSuppression: !fieldNoiseActive,
          autoGainControl: !fieldNoiseActive,
        },
      });

      this.captureCtx = new AudioContext();
      await this.captureCtx.audioWorklet.addModule('/worklets/pcm-capture-processor.js');

      this.playbackCtx = new AudioContext({ sampleRate: 24000 });
      if (this.playbackCtx.state === 'suspended') {
        await this.playbackCtx.resume();
      }

      // 3. Connect directly to Gemini Live API using the ephemeral token
      const ai = new GoogleGenAI({
        apiKey: ephemeralToken,
        httpOptions: { apiVersion: 'v1alpha' },
      });

      this.session = await ai.live.connect({
        model,
        config: buildBaseLiveConfig(),
        callbacks: {
          onopen: () => {
            if (isReconnect) {
              this.callbacks.onStatusNotice?.(
                'Reconnected automatically after WebSocket 1011 — call resumed.'
              );
              this.postAudit(
                'VOICE_INPUT',
                'LIVE RECONNECT SUCCEEDED: Fresh ephemeral token connected; audio call resumed.',
                { attempt: this.reconnectAttempts }
              );
            }
            this.setState('listening');
          },
          onmessage: (msg: LiveServerMessage) => {
            this.handleServerMessage(msg);
          },
          onerror: (err: ErrorEvent) => {
            const msg = err?.message || 'Gemini Live WebSocket error';
            this.postAudit('VOICE_INPUT', `LIVE WS ERROR: ${msg}`, { error: msg });
            this.setState('error');
            this.callbacks.onError?.(msg);
          },
          onclose: (event: CloseEvent) => {
            const code = event?.code ?? 0;
            const reason = event?.reason || 'No reason provided';

            // Log every close code and reason to the audit log
            this.postAudit(
              'VOICE_INPUT',
              `LIVE WS CLOSED: code=${code} reason="${reason}" (manual=${this.manualDisconnect})`,
              { code, reason, manual: this.manualDisconnect }
            );

            if (this.manualDisconnect) {
              this.cleanupAudio();
              this.session = null;
              this.setState('idle');
              return;
            }

            // One visible automatic reconnect for 1011 Internal Error
            if (code === 1011 && this.reconnectAttempts < 1) {
              this.reconnectAttempts += 1;
              const notice = `Live WebSocket closed with 1011 ("${reason}") — auto-reconnecting (attempt 1/1)...`;
              this.callbacks.onStatusNotice?.(notice);
              this.postAudit('VOICE_INPUT', `LIVE AUTO-RECONNECT (1/1): ${notice}`, {
                code,
                reason,
                attempt: 1,
              });
              this.cleanupAudio();
              this.session = null;
              this.setState('reconnecting');
              setTimeout(() => {
                if (!this.manualDisconnect) {
                  void this.connect(this.lastConnectOptions, true).catch(() => {});
                }
              }, 350);
              return;
            }

            this.cleanupAudio();
            this.session = null;
            if (code !== 1000) {
              const closeMsg = `Live session closed (code ${code}): ${reason}`;
              this.setState('error');
              this.callbacks.onError?.(closeMsg);
            } else {
              this.callbacks.onStatusNotice?.(`Call ended cleanly (code 1000).`);
              this.setState('idle');
            }
          },
        },
      });

      // 4. Wire microphone -> AudioWorklet -> sendRealtimeInput (16 kHz PCM16)
      this.sourceNode = this.captureCtx.createMediaStreamSource(this.micStream);
      this.workletNode = new AudioWorkletNode(this.captureCtx, 'pcm-capture-processor');

      // Load bundled 16 kHz CC0 field noise WAV into the AudioWorklet for honest SNR mixing
      void this.loadFieldNoiseIntoWorklet(noiseSnr);

      const SPEECH_RMS_THRESHOLD = 0.025;
      const MIN_SPEECH_FRAMES = 2; // 200 ms sustained speech prevents single-frame click/bleed resets
      this.workletNode.port.onmessage = (event: MessageEvent) => {
        if (!this.session || event.data?.type !== 'pcm') return;
        const pcmBuffer: ArrayBuffer = event.data.buffer;
        const rms: number = event.data.rms ?? 0;

        // Only track caller speech end while the model is NOT actively speaking
        if (!this.modelHasStartedTurn && this.state !== 'speaking') {
          if (rms >= SPEECH_RMS_THRESHOLD) {
            this.consecutiveSpeechFrames += 1;
            if (this.consecutiveSpeechFrames >= MIN_SPEECH_FRAMES) {
              this.inCallerUtterance = true;
              this.lastSpeechFrameTs = performance.now();
              this.awaitingFirstAudioByte = true;
            }
          } else {
            this.consecutiveSpeechFrames = 0;
            if (this.inCallerUtterance) {
              this.inCallerUtterance = false;
            }
          }
        }

        const base64Pcm = arrayBufferToBase64(pcmBuffer);
        this.inputSamplesSent += pcmBuffer.byteLength / 2;
        this.emitUsage();

        try {
          this.session.sendRealtimeInput({
            audio: {
              data: base64Pcm,
              mimeType: 'audio/pcm;rate=16000',
            },
          });
        } catch (sendErr) {
          console.warn('sendRealtimeInput error:', sendErr);
        }
      };

      this.sourceNode.connect(this.workletNode);
      // Keep worklet graph active without routing mic to speakers
      const silentGain = this.captureCtx.createGain();
      silentGain.gain.value = 0;
      this.workletNode.connect(silentGain);
      silentGain.connect(this.captureCtx.destination);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to start Gemini Live session';
      this.cleanupAudio();
      this.session = null;
      this.setState('error');
      this.callbacks.onError?.(msg);
      throw err;
    }
  }

  private handleServerMessage(msg: LiveServerMessage) {
    // 0a. Tool call cancellation (barge-in cancelled pending tool execution)
    if (msg.toolCallCancellation?.ids && msg.toolCallCancellation.ids.length > 0) {
      for (const id of msg.toolCallCancellation.ids) {
        this.cancelledToolIds.add(id);
      }
    }

    // 0b. Model-initiated tool calls -> execute server-side via /api/tools/[name]
    if (msg.toolCall?.functionCalls && msg.toolCall.functionCalls.length > 0) {
      void this.executeToolCalls(msg.toolCall.functionCalls);
    }

    const content = msg.serverContent;
    if (!content) return;

    // 1. Server-side barge-in interruption: flush playback queue immediately
    if (content.interrupted) {
      const flushStart = performance.now();
      this.flushPlayback();
      const flushMs = Math.round(performance.now() - flushStart);
      this.modelHasStartedTurn = false;
      this.consecutiveSpeechFrames = 0;
      this.lastSpeechFrameTs = performance.now();
      this.awaitingFirstAudioByte = true;
      this.setState('interrupted');
      this.callbacks.onInterrupted?.(flushMs);
      this.postAudit(
        'BARGE_IN',
        `LIVE BARGE-IN: Gemini server signalled interrupted=true. Playback queue flushed in ${flushMs} ms.`,
        { flushMs }
      );
      setTimeout(() => {
        if (this.state === 'interrupted') {
          this.setState('listening');
        }
      }, 600);
      return;
    }

    // 2. Input audio transcription (caller speech)
    if (content.interimInputTranscription?.text) {
      this.callbacks.onInputTranscription?.(content.interimInputTranscription.text, false);
    }
    if (content.inputTranscription?.text) {
      this.callbacks.onInputTranscription?.(content.inputTranscription.text, true);
    }

    // 3. Output audio transcription (Vani spoken reply)
    if (content.outputTranscription?.text) {
      this.callbacks.onOutputTranscription?.(content.outputTranscription.text);
    }

    // 4. Native 24 kHz PCM audio chunks from Gemini
    const parts = content.modelTurn?.parts;
    if (parts && parts.length > 0) {
      for (const part of parts) {
        const inlineData = part.inlineData;
        if (inlineData?.data && inlineData.mimeType?.startsWith('audio/pcm')) {
          if (!this.modelHasStartedTurn) {
            this.modelHasStartedTurn = true;
            if (this.awaitingFirstAudioByte && this.lastSpeechFrameTs !== null) {
              const firstModelAudioByteTs = performance.now();
              const latencyMs = Math.max(0, Math.round(firstModelAudioByteTs - this.lastSpeechFrameTs));
              this.awaitingFirstAudioByte = false;
              console.info('[Vani Latency]', {
                lastSpeechFrameTs: Math.round(this.lastSpeechFrameTs),
                firstModelAudioByteTs: Math.round(firstModelAudioByteTs),
                latencyMs,
              });
              this.callbacks.onLatencyMeasured?.(latencyMs);
            }
          }
          this.enqueuePcm24k(inlineData.data);
        }
      }
    }

    if (content.turnComplete) {
      this.modelHasStartedTurn = false;
      this.consecutiveSpeechFrames = 0;
      this.inCallerUtterance = false;
      this.callbacks.onTurnComplete?.();
      if (this.activeSources.size === 0 && this.state === 'speaking') {
        this.setState('listening');
      }
    }
  }

  private enqueuePcm24k(base64Data: string) {
    if (!this.playbackCtx) return;
    if (this.playbackCtx.state === 'suspended') {
      this.playbackCtx.resume().catch(() => {});
    }

    const pcm16 = base64ToInt16Array(base64Data);
    if (pcm16.length === 0) return;

    this.outputSamplesReceived += pcm16.length;
    this.emitUsage();

    const float32 = new Float32Array(pcm16.length);
    for (let i = 0; i < pcm16.length; i++) {
      float32[i] = pcm16[i] / 32768;
    }

    const audioBuffer = this.playbackCtx.createBuffer(1, float32.length, 24000);
    audioBuffer.copyToChannel(float32, 0);

    const source = this.playbackCtx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(this.playbackCtx.destination);

    const now = this.playbackCtx.currentTime;
    const startAt = Math.max(now + 0.015, this.nextPlayTime);
    this.nextPlayTime = startAt + audioBuffer.duration;

    this.activeSources.add(source);
    if (this.state !== 'speaking') {
      this.setState('speaking');
    }

    source.onended = () => {
      this.activeSources.delete(source);
      if (this.activeSources.size === 0 && this.state === 'speaking') {
        this.setState('listening');
      }
    };

    source.start(startAt);
  }

  public flushPlayback() {
    for (const src of this.activeSources) {
      try {
        src.onended = null;
        src.stop();
        src.disconnect();
      } catch {
        // already stopped
      }
    }
    this.activeSources.clear();
    this.nextPlayTime = 0;
  }

  private async executeToolCalls(
    functionCalls: Array<{ id?: string; name?: string; args?: Record<string, unknown> }>
  ) {
    const responses: Array<{ id?: string; name?: string; response: Record<string, unknown> }> = [];

    for (const fc of functionCalls) {
      const callId = fc.id || `call-${Date.now()}`;
      const toolName = fc.name || '';
      const toolArgs = fc.args || {};

      if (this.cancelledToolIds.has(callId)) {
        this.cancelledToolIds.delete(callId);
        continue;
      }

      const t0 = performance.now();
      let payload: Record<string, unknown>;
      try {
        const res = await fetch(`/api/tools/${encodeURIComponent(toolName)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ args: toolArgs }),
        });
        const data = await res.json();
        payload = data.success
          ? (data.result as Record<string, unknown>)
          : { error: data.error || `Tool ${toolName} failed` };
      } catch (err) {
        payload = {
          error: err instanceof Error ? err.message : `Network error calling ${toolName}`,
        };
      }

      const durationMs = Math.round(performance.now() - t0);

      // Re-check cancellation after async round-trip
      if (this.cancelledToolIds.has(callId)) {
        this.cancelledToolIds.delete(callId);
        continue;
      }

      this.callbacks.onToolCallExecuted?.({
        id: callId,
        tool: toolName,
        input: toolArgs,
        output: payload,
        durationMs,
      });
      this.callbacks.onAuditEvent?.();

      responses.push({
        id: callId,
        name: toolName,
        response: payload,
      });
    }

    if (responses.length > 0 && this.session) {
      try {
        this.session.sendToolResponse({ functionResponses: responses });
      } catch (err) {
        console.warn('sendToolResponse failed:', err);
      }
    }
  }

  private async loadFieldNoiseIntoWorklet(snr: FieldNoiseSnr) {
    if (!this.workletNode) return;
    try {
      const res = await fetch('/audio/field-noise-traffic-siren.wav');
      if (!res.ok) return;
      const arrayBuf = await res.arrayBuffer();
      // Bundled file is 16 kHz mono 16-bit PCM WAV (44-byte header)
      const pcmView = new Int16Array(arrayBuf, 44);
      const samples = new Float32Array(pcmView.length);
      let sumSq = 0;
      for (let i = 0; i < pcmView.length; i++) {
        const s = pcmView[i] / 32768;
        samples[i] = s;
        sumSq += s * s;
      }
      const noiseRms = Math.sqrt(sumSq / (samples.length || 1));
      this.workletNode.port.postMessage(
        { type: 'noise-buffer', samples, noiseRms },
        [samples.buffer]
      );
      this.setFieldNoiseSnr(snr);
    } catch (err) {
      console.warn('Could not load field-noise WAV:', err);
    }
  }

  public setFieldNoiseSnr(snr: FieldNoiseSnr) {
    if (!this.workletNode) return;
    this.workletNode.port.postMessage({
      type: 'noise-config',
      enabled: snr !== 'off',
      snrDb: snr === '5db' ? 5 : 10,
    });
  }

  private emitUsage() {
    this.callbacks.onAudioUsageUpdate?.({
      inputSeconds: this.inputSamplesSent / 16000,
      outputSeconds: this.outputSamplesReceived / 24000,
    });
  }

  private cleanupAudio() {
    this.flushPlayback();

    if (this.workletNode) {
      try {
        this.workletNode.port.onmessage = null;
        this.workletNode.disconnect();
      } catch {
        // ignore
      }
      this.workletNode = null;
    }

    if (this.sourceNode) {
      try {
        this.sourceNode.disconnect();
      } catch {
        // ignore
      }
      this.sourceNode = null;
    }

    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => t.stop());
      this.micStream = null;
    }

    if (this.captureCtx) {
      this.captureCtx.close().catch(() => {});
      this.captureCtx = null;
    }

    if (this.playbackCtx) {
      this.playbackCtx.close().catch(() => {});
      this.playbackCtx = null;
    }
  }

  public disconnect() {
    this.manualDisconnect = true;
    const sess = this.session;
    this.session = null;
    this.setState('idle');
    this.cleanupAudio();
    if (sess) {
      try {
        sess.close();
      } catch {
        // ignore
      }
    }
  }
}
