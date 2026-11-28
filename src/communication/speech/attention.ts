/**
 * Three rising beeps that draw attention before "I need help" is spoken.
 * Resolves at once where Web Audio is unavailable, so speech never waits on it.
 */
export async function playAttentionTone(): Promise<void> {
  const AudioContextClass =
    typeof window === "undefined"
      ? undefined
      : (window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext);
  if (!AudioContextClass) return;
  let context: AudioContext | undefined;
  try {
    context = new AudioContextClass();
    const start = context.currentTime + 0.05;
    const beep = 0.22;
    const gap = 0.1;
    [880, 1046.5, 1318.5].forEach((frequency, index) => {
      const at = start + index * (beep + gap);
      const oscillator = context!.createOscillator();
      const gain = context!.createGain();
      oscillator.type = "square";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.4, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + beep);
      oscillator.connect(gain).connect(context!.destination);
      oscillator.start(at);
      oscillator.stop(at + beep);
    });
    const total = 3 * (beep + gap) + 0.05;
    await new Promise((resolve) => setTimeout(resolve, total * 1000));
  } catch {
    // Autoplay policy or audio hardware errors must never block speech.
  } finally {
    void context?.close().catch(() => {});
  }
}
