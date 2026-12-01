// Synthesised Web Audio sound: no audio files, no network. Short oscillator blips for
// shots, parries, grazes and hits, plus a quiet metronome tick on every beat so the
// rhythm the parry window is judged against can be heard as well as seen.

export function createAudio() {
  let context = null;
  let master = null;

  function ensure() {
    if (context) {
      if (context.state === 'suspended') context.resume();
      return true;
    }
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return false;
      context = new Ctor();
      master = context.createGain();
      master.gain.value = 0.16;
      master.connect(context.destination);
      return true;
    } catch {
      return false;
    }
  }

  function tone(freqStart, freqEnd, seconds, type, gain, delay = 0) {
    if (!context) return;
    const t0 = context.currentTime + delay;
    const osc = context.createOscillator();
    const amp = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + seconds);
    amp.gain.setValueAtTime(gain, t0);
    amp.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
    osc.connect(amp).connect(master);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  }

  return {
    unlock() {
      ensure();
    },
    shoot() {
      tone(880, 420, 0.07, 'square', 0.18);
    },
    parry() {
      tone(520, 980, 0.12, 'triangle', 0.5);
    },
    perfectParry() {
      tone(660, 660, 0.09, 'sine', 0.55);
      tone(990, 990, 0.12, 'sine', 0.5, 0.05);
      tone(1320, 1320, 0.16, 'sine', 0.45, 0.1);
    },
    graze() {
      tone(1500, 2100, 0.05, 'sine', 0.22);
    },
    hit() {
      tone(180, 55, 0.28, 'sawtooth', 0.7);
    },
    kill() {
      tone(300, 60, 0.16, 'square', 0.32);
    },
    pickup() {
      tone(740, 1180, 0.1, 'triangle', 0.4);
    },
    beat(accent) {
      tone(accent ? 1180 : 880, accent ? 1180 : 880, 0.035, 'sine', accent ? 0.2 : 0.1);
    },
    waveClear() {
      tone(523, 523, 0.1, 'triangle', 0.4);
      tone(659, 659, 0.1, 'triangle', 0.4, 0.09);
      tone(784, 784, 0.16, 'triangle', 0.45, 0.18);
    },
    gameOver() {
      tone(392, 392, 0.18, 'triangle', 0.45);
      tone(311, 311, 0.18, 'triangle', 0.45, 0.16);
      tone(233, 110, 0.4, 'triangle', 0.5, 0.32);
    },
  };
}
