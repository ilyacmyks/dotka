let context: AudioContext | undefined;
let masterVolume = 0.7;

export function setMasterVolume(vol: number) {
  masterVolume = Math.max(0, Math.min(1, vol));
}

function getAudio() {
  context ??= new AudioContext();
  void context.resume().catch(() => {});
  return context;
}

export function playBlockHit(step = 0) {
  if (masterVolume <= 0.001) return;
  try {
    const audio = getAudio();
    const now = audio.currentTime;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    const base = 95 + Math.min(step, 24) * 5.5;
    const peak = Math.max(0.0002, 0.11 * masterVolume);
    osc.type = "triangle";
    osc.frequency.setValueAtTime(base * 1.35, now);
    osc.frequency.exponentialRampToValueAtTime(base * 0.55, now + 0.085);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peak, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
    osc.connect(gain).connect(audio.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  } catch {
    // Audio remains optional.
  }
}

export function playCue(kind: "correct" | "wrong" | "reset" | "tier" | "tick", level = 1) {
  if (masterVolume <= 0.001) return;
  try {
    const audio = getAudio();
    const time = audio.currentTime;
    if (kind === "tick") {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(520, time);
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, 0.045 * masterVolume), time + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.06);
      osc.connect(gain).connect(audio.destination);
      osc.start(time);
      osc.stop(time + 0.065);
      return;
    }
    const frequencies =
      kind === "correct"
        ? [130.81, 196, 261.63, 329.63 + level * 24]
        : kind === "tier"
          ? [220 + level * 45, 330 + level * 55]
          : kind === "wrong"
            ? [87.31, 65.41]
            : [110, 164.81];
    frequencies.forEach((frequency, i) => {
      const start = time + i * (kind === "correct" ? 0.045 : 0.032);
      const oscillator = audio.createOscillator();
      const envelope = audio.createGain();
      oscillator.type = i === 0 ? "sine" : "triangle";
      oscillator.frequency.setValueAtTime(frequency, start);
      if (kind === "wrong")
        oscillator.frequency.exponentialRampToValueAtTime(frequency * 0.65, start + 0.24);
      envelope.gain.setValueAtTime(0.0001, start);
      envelope.gain.exponentialRampToValueAtTime(
        Math.max(0.0002, (i === 0 ? 0.12 : 0.06) * masterVolume),
        start + 0.016,
      );
      envelope.gain.exponentialRampToValueAtTime(0.0001, start + 0.55);
      oscillator.connect(envelope).connect(audio.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.58);
    });
  } catch {
    // The game remains playable on browsers without Web Audio.
  }
}
