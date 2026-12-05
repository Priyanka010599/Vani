/**
 * AudioWorkletProcessor that captures browser microphone Float32 audio,
 * resamples to 16 kHz mono, optionally mixes a 16 kHz field-noise buffer
 * directly into the outgoing PCM stream at a selectable SNR (e.g. 10 dB / 5 dB),
 * and posts ~100 ms Int16 PCM chunks (1600 samples) + clean mic RMS for VAD latency.
 */
class PcmCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.targetSampleRate = 16000;
    this.chunkSamples = 1600; // 100 ms @ 16 kHz
    this.buffer = new Int16Array(this.chunkSamples);
    this.bufferIndex = 0;
    this.micEnergySum = 0;
    this.resampleOffset = 0;

    // Field-noise mixing state (mixed directly into outgoing 16 kHz stream)
    this.noiseSamples = null;
    this.noiseRms = 0.2;
    this.noisePos = 0;
    this.noiseEnabled = false;
    this.snrDb = 10;
    this.smoothedSpeechRms = 0.08;

    this.port.onmessage = (event) => {
      const msg = event.data;
      if (!msg) return;
      if (msg.type === 'noise-buffer' && msg.samples) {
        this.noiseSamples = msg.samples;
        this.noiseRms = msg.noiseRms || 0.2;
        this.noisePos = 0;
      } else if (msg.type === 'noise-config') {
        this.noiseEnabled = Boolean(msg.enabled);
        if (typeof msg.snrDb === 'number') {
          this.snrDb = msg.snrDb;
        }
      }
    };
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || !input[0] || input[0].length === 0) {
      return true;
    }

    const channelData = input[0];
    const ratio = sampleRate / this.targetSampleRate;

    // Compute noise gain for target SNR relative to smoothed speech RMS
    let noiseGain = 0;
    if (this.noiseEnabled && this.noiseSamples && this.noiseSamples.length > 0) {
      const targetNoiseRms = this.smoothedSpeechRms * Math.pow(10, -this.snrDb / 20);
      noiseGain = targetNoiseRms / (this.noiseRms || 0.2);
    }

    let srcPos = this.resampleOffset;
    while (srcPos < channelData.length) {
      const idx0 = Math.floor(srcPos);
      const idx1 = Math.min(idx0 + 1, channelData.length - 1);
      const frac = srcPos - idx0;
      const micSample = channelData[idx0] * (1 - frac) + channelData[idx1] * frac;
      const clampedMic = Math.max(-1, Math.min(1, micSample));

      this.micEnergySum += clampedMic * clampedMic;

      let outSample = clampedMic;
      if (noiseGain > 0 && this.noiseSamples) {
        const nSample = this.noiseSamples[this.noisePos];
        this.noisePos = (this.noisePos + 1) % this.noiseSamples.length;
        outSample = Math.max(-1, Math.min(1, clampedMic + nSample * noiseGain));
      }

      this.buffer[this.bufferIndex++] =
        outSample < 0 ? outSample * 0x8000 : outSample * 0x7fff;

      if (this.bufferIndex >= this.chunkSamples) {
        const rms = Math.sqrt(this.micEnergySum / this.chunkSamples);
        if (rms >= 0.02) {
          this.smoothedSpeechRms = Math.max(
            0.04,
            Math.min(0.25, this.smoothedSpeechRms * 0.85 + rms * 0.15)
          );
        }
        const out = this.buffer.slice(0);
        this.port.postMessage(
          { type: 'pcm', buffer: out.buffer, rms },
          [out.buffer]
        );
        this.buffer = new Int16Array(this.chunkSamples);
        this.bufferIndex = 0;
        this.micEnergySum = 0;
      }

      srcPos += ratio;
    }

    this.resampleOffset = srcPos - channelData.length;
    return true;
  }
}

registerProcessor('pcm-capture-processor', PcmCaptureProcessor);
