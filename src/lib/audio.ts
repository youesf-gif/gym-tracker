let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedCtx) {
    sharedCtx = new AudioCtx();
  }
  return sharedCtx;
}

export function unlockAudio(): void {
  try {
    const ctx = getAudioContext();
    if (ctx && ctx.state === "suspended") {
      void ctx.resume();
    }
  } catch {
    // Ignore audio context restriction errors
  }
}

export function playRestCompleteBeep(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === "suspended") {
      void ctx.resume();
    }

    const now = ctx.currentTime;
    const pulses = [
      { start: 0, freq: 880, dur: 0.11 },
      { start: 0.14, freq: 1174.66, dur: 0.18 },
    ];

    for (const pulse of pulses) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(pulse.freq, now + pulse.start);

      gain.gain.setValueAtTime(0.0001, now + pulse.start);
      gain.gain.exponentialRampToValueAtTime(0.18, now + pulse.start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + pulse.start + pulse.dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + pulse.start);
      osc.stop(now + pulse.start + pulse.dur + 0.01);
    }
  } catch {
    // Ignore audio errors on headless/restricted environments
  }
}
