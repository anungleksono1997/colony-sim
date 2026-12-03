// Sound, from WebAudio alone: no audio files, no network, nothing to load.
// A soft pluck for a click, a little chord for a harvest, a low alarm when
// the valley is in danger. Everything is created on first user gesture.
export function createAudio() {
  let ctx = null;
  let enabled = true;

  function context() {
    if (!ctx) {
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
      } catch {
        ctx = null;
      }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function tone(freq, dur, type, gain, when = 0) {
    if (!enabled) return;
    const ac = context();
    if (!ac) return;
    const t0 = ac.currentTime + when;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  return {
    click() { tone(660, 0.08, 'triangle', 0.08); },
    build() { tone(392, 0.12, 'triangle', 0.1); tone(523, 0.16, 'triangle', 0.1, 0.07); },
    coin() { tone(880, 0.1, 'sine', 0.08); tone(1174, 0.14, 'sine', 0.08, 0.06); },
    alarm() { tone(220, 0.25, 'sawtooth', 0.06); tone(185, 0.3, 'sawtooth', 0.06, 0.14); },
    day() { tone(523, 0.09, 'sine', 0.05); tone(659, 0.12, 'sine', 0.05, 0.05); },
    toggle() {
      enabled = !enabled;
      return enabled;
    },
    get enabled() { return enabled; },
  };
}
