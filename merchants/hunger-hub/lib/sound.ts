/**
 * Lightweight Web Audio API service bell for the counter dashboard.
 * Zero external audio assets; gracefully no-ops when blocked or unavailable.
 */

let ctx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor) return null;
  if (!ctx) ctx = new AudioCtor();
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

export function playOrderBell(): void {
  try {
    const audio = getCtx();
    if (!audio) return;
    const now = audio.currentTime;

    const chime = (freq: number, start: number, dur: number, vol: number) => {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(vol, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    };

    // Crisp two-tone counter chime (E5 → A5)
    chime(659.25, now, 0.35, 0.25);
    chime(880.0, now + 0.14, 0.55, 0.3);
  } catch {
    // Autoplay blocked or unsupported
  }
}
