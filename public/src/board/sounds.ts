let ctx: AudioContext | null = null;

function getCtx(): AudioContext {
  if (!ctx) ctx = new AudioContext();
  return ctx;
}

function playTone(freq: number, duration: number, volume: number = 0.08) {
  try {
    const c = getCtx();
    const osc = c.createOscillator();
    const gain = c.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, c.currentTime);
    gain.gain.setValueAtTime(volume, c.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + duration);

    osc.connect(gain);
    gain.connect(c.destination);
    osc.start();
    osc.stop(c.currentTime + duration);
  } catch {
    // Audio not available
  }
}

export function playCardAdded() {
  playTone(880, 0.12, 0.06);
  setTimeout(() => playTone(1100, 0.1, 0.04), 80);
}

export function playReaction() {
  playTone(1200, 0.08, 0.04);
}

export function playJoined() {
  playTone(660, 0.15, 0.05);
  setTimeout(() => playTone(880, 0.12, 0.04), 100);
}

export function playLeft() {
  playTone(440, 0.15, 0.04);
  setTimeout(() => playTone(330, 0.12, 0.03), 100);
}
