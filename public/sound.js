// All sounds are made live in the browser. Tunes are traditional carols.
const Snd = (() => {
  let ctx, out, track = null;
  const TUNES = {
    jingle: [170, 'E5:1 E5:1 E5:2 E5:1 E5:1 E5:2 E5:1 G5:1 C5:1.5 D5:.5 E5:4 F5:1 F5:1 F5:1.5 F5:.5 F5:1 E5:1 E5:1 E5:.5 E5:.5 E5:1 D5:1 D5:1 E5:1 D5:2 G5:2'],
    silent: [92, 'G4:1.5 A4:.5 G4:1 E4:3 G4:1.5 A4:.5 G4:1 E4:3 D5:2 D5:1 B4:3 C5:2 C5:1 G4:3'],
    joy: [112, 'C5:1 B4:.75 A4:.25 G4:1.5 F4:.5 E4:1 D4:1 C4:1.5 G4:.5 A4:1.5 A4:.5 B4:1.5 B4:.5 C5:3'],
    tree: [104, 'G4:.5 C5:.75 C5:.25 C5:1 D5:1 E5:.75 E5:.25 E5:1.5 E5:.5 D5:.5 E5:.5 F5:1 B4:1 D5:1 C5:1.5'],
    godrest: [150, 'E4:1 E4:1 B4:1 B4:1 A4:1 G4:1 F#4:1 E4:1 D4:1 E4:1 F#4:1 G4:1 A4:1 B4:3 E4:1 E4:1 B4:1 B4:1 A4:1 G4:1 F#4:1 E4:1 D4:1 E4:1 F#4:1 G4:1 A4:1 B4:3'],
    deck: [176, 'G5:1.5 F5:.5 E5:1 D5:1 C5:1 D5:1 E5:1 C5:1 D5:.5 E5:.5 F5:.5 D5:.5 E5:1.5 D5:.5 C5:1 B4:1 C5:2 G5:1.5 F5:.5 E5:1 D5:1 C5:1 D5:1 E5:1 C5:1 D5:.5 E5:.5 F5:.5 D5:.5 E5:1.5 D5:.5 C5:1 B4:1 C5:2 D5:1.5 E5:.5 F5:1 D5:1 E5:1.5 F5:.5 G5:1 D5:1 E5:.5 F#5:.5 G5:1 A5:.5 B5:.5 C6:1 B5:1 A5:1 G5:2 G5:1.5 F5:.5 E5:1 D5:1 C5:1 D5:1 E5:1 C5:1 A5:.5 A5:.5 A5:.5 A5:.5 G5:1.5 F5:.5 E5:1 D5:1 C5:2', 'C C G C C C G C G C D G C C F C', 4],
    wish: [160, 'G4:1 C5:1 C5:.5 D5:.5 C5:.5 B4:.5 A4:1 A4:1 A4:1 D5:1 D5:.5 E5:.5 D5:.5 C5:.5 B4:1 G4:1 G4:1 E5:1 E5:.5 F5:.5 E5:.5 D5:.5 C5:1 A4:1 G4:.5 G4:.5 A4:1 D5:1 B4:1 C5:2', '- C F D G E A F C', 3],
    hark: [132, 'G4:1 C5:1 C5:1.5 B4:.5 C5:1 E5:1 E5:1 D5:1 G5:1 G5:1 G5:1.5 F5:.5 E5:1 D5:1 E5:2 G4:1 C5:1 C5:1.5 B4:.5 C5:1 E5:1 E5:1 D5:1 G5:1 D5:1 D5:1.5 B4:.5 B4:1 A4:1 G4:2'],
    noel: [120, 'B4:.5 A4:.5 G4:1.5 A4:.5 B4:.5 C5:.5 D5:2 E5:.5 F#5:.5 G5:1 F#5:1 E5:1 D5:2 E5:.5 F#5:.5 G5:1 F#5:1 E5:1 D5:1 E5:1 F#5:1 G5:1 D5:1 C5:1 B4:2'],
    angels: [136, 'B4:1 B4:1 B4:1 D5:1 D5:1.5 C5:.5 B4:2 B4:1 A4:1 B4:1 D5:1 B4:1.5 A4:.5 G4:2 D5:1 E5:.5 D5:.5 C5:.5 B4:.5 C5:1 D5:.5 C5:.5 B4:.5 A4:.5 B4:1 C5:.5 B4:.5 A4:.5 G4:.5 A4:1.5 D4:.5 D4:2'],
    kings: [152, 'B4:2 A4:1 G4:2 E4:1 F#4:1 G4:1 F#4:1 E4:3 B4:2 A4:1 G4:2 E4:1 F#4:1 G4:1 F#4:1 E4:3 G4:2 G4:1 A4:2 A4:1 B4:2 B4:1 D5:1 C5:1 B4:1 A4:1 B4:1 A4:1 G4:2 F#4:1 E4:3'],
    twinkle: [118, 'C5:1 C5:1 G5:1 G5:1 A5:1 A5:1 G5:2 F5:1 F5:1 E5:1 E5:1 D5:1 D5:1 C5:2'],
  };
  const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const hz = n => { const m = /([A-G])(#?)(\d)/.exec(n); return 440 * 2 ** ((SEMI[m[1]] + (m[2] ? 1 : 0) + (m[3] - 4) * 12 - 9) / 12); };
  function init() { if (!ctx) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return false; ctx = new A(); const c = ctx.createDynamicsCompressor(); out = ctx.createGain(); out.gain.value = .8; out.connect(c); c.connect(ctx.destination); } if (ctx.state !== 'running') ctx.resume().catch(() => { }); return true; }
  const on = () => ctx && ctx.state === 'running';
  function tone(f, t, d, v = .2, type = 'sine', to = out, f2) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .008); g.gain.exponentialRampToValueAtTime(.0008, t + d); o.connect(g); g.connect(to); o.start(t); o.stop(t + d + .03); }
  const bell = (f, t, d, v = .2, to = out) => { tone(f, t, d + .5, v, 'triangle', to); tone(f * 2, t, d * .6 + .2, v * .35, 'sine', to); tone(f * 4.02, t, .16, v * .18, 'sine', to); };
  let nb; function noise(t, d, v, fq, to = out, type = 'highpass') { if (!nb) { nb = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const x = nb.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1; } const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = nb; s.loop = true; f.type = type; f.frequency.value = fq; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0008, t + d); s.connect(f); f.connect(g); g.connect(to); s.start(t); s.stop(t + d + .02); }
  function stop(fade = .25) { if (!track) return; const k = track; track = null; clearTimeout(k.t); k.g.gain.cancelScheduledValues(ctx.currentTime); k.g.gain.setValueAtTime(k.g.gain.value, ctx.currentTime); k.g.gain.linearRampToValueAtTime(0, ctx.currentTime + fade); setTimeout(() => k.g.disconnect(), fade * 1000 + 60); }
  function tune(name, { loop = false, band = false, slow = 1, vol = .5, tick = false } = {}) {
    stop(.1); if (!on() || !TUNES[name]) return; const [bpm, str, ch, bar] = TUNES[name], b = 60 / bpm * slow, me = track = { g: ctx.createGain() }; me.g.gain.value = vol; me.g.connect(out);
    const lay = t0 => {
      let t = t0; for (const n of str.split(' ')) { const [p, l] = n.split(':'); bell(hz(p), t, l * b * .9, .3, me.g); t += l * b; }
      if (band && ch) { let q = t0; ch.split(' ').forEach((c, i) => { if (c === '-') { q += b; return; } const r = hz(c + '3'); tone(r / 2, q, b * 1.6, .5, 'triangle', me.g); if (bar === 4) tone(r * .75, q + 2 * b, b * 1.4, .4, 'triangle', me.g); for (let k = 0; k < bar; k++) { noise(q + k * b, .05, .1, 7000, me.g); noise(q + (k + .5) * b, .03, .05, 8000, me.g); if (k % 2) { noise(q + k * b, .13, .22, 1800, me.g); for (const m of [1, 1.26, 1.5]) tone(r * m, q + k * b, .16, .08, 'square', me.g); } else tone(120, q + k * b, .16, .7, 'sine', me.g, 42); } q += bar * b; }); }
      if (tick) for (let q = t0; q < t; q += b) tone(1900, q, .04, .08, 'square', me.g);
      if (loop) me.t = setTimeout(() => track === me && lay(Math.max(t, ctx.currentTime + .02)), Math.max(0, (t - ctx.currentTime - .35) * 1000));
    }; lay(ctx.currentTime + .06);
  }
  const clips = {}; let man = null, talk = null;
  fetch('/voice/lines.json').then(r => r.ok ? r.json() : {}).then(x => { man = x; }).catch(() => { man = {}; });
  const clip = t => { const f = man && man[t]; if (!f || !ctx) return null; return clips[f] = clips[f] || fetch('/voice/' + f).then(r => r.arrayBuffer()).then(b => new Promise((ok, no) => ctx.decodeAudioData(b, ok, no))).catch(() => { delete clips[f]; return null; }); };
  function duck(v, s) { if (track) { const g = track.g.gain, n = ctx.currentTime; if (!track.v) track.v = g.value; g.cancelScheduledValues(n); g.setTargetAtTime(track.v * v, n, s); } }
  function hush() { if (talk) { try { talk.stop(); } catch { } talk = null; } try { speechSynthesis.cancel(); } catch { } if (ctx) duck(1, .2); }
  // Says a line and resolves when it is over. Lines without a recording use the browser's own voice.
  async function say(text, fallback = true) {
    const c = on() && clip(text), b = c && await c; if (b) { if (talk) try { talk.stop(); } catch { } const s = talk = ctx.createBufferSource(), g = ctx.createGain(); g.gain.value = 1.15; s.buffer = b; s.connect(g); g.connect(ctx.destination); duck(.28, .05); s.start(); await new Promise(r => { s.onended = r; setTimeout(r, b.duration * 1000 + 300); }); if (talk === s) { talk = null; duck(1, .25); } return; }
    if (!fallback) return; await new Promise(r => { try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.rate = 1; u.pitch = .85; u.lang = 'en-US'; u.onend = u.onerror = r; speechSynthesis.speak(u); setTimeout(r, 1200 + text.length * 75); } catch { r(); } });
  }
  const FX = {
    fall: t => tone(1500, t, .34, .1, 'sine', out, 180), bellring: t => { for (const d of [0, .22]) { bell(1180, t + d, .7, .3); tone(1770, t + d, .8, .1, 'sine'); tone(2960, t + d, .4, .05, 'sine'); } }, crowd: t => { noise(t, 1.5, .16, 900, out, 'bandpass'); noise(t + .1, 1.2, .1, 1700, out, 'bandpass'); }, snore: t => { for (const d of [0, 1.3]) { tone(74, t + d, .6, .3, 'sawtooth', out, 58); tone(520, t + d + .75, .35, .04, 'sine', out, 330); } }, plop: t => tone(520, t, .1, .22, 'sine', out, 190),
    join: t => { bell(784, t, .15); bell(1175, t + .09, .25); }, whoosh: t => noise(t, .4, .22, 900, out, 'bandpass'), pop: t => tone(300, t, .12, .35, 'sine', out, 900),
    gift: t => { for (let i = 0; i < 5; i++) noise(t + i * .09, .06, .18, 2500); [523, 659, 784, 1047].forEach((f, i) => bell(f, t + .62 + i * .06, .3, .2)); },
    open: t => { bell(1047, t, .1, .22); bell(1568, t + .1, .2, .22); }, buzz: t => { tone(392, t, .14, .3, 'square'); tone(523, t + .1, .34, .3, 'square'); },
    right: t => { [523, 659, 784, 1047, 1319].forEach((f, i) => bell(f, t + i * .07, .5, .26)); noise(t + .3, .7, .1, 5000); }, wrong: t => { tone(196, t, .28, .32, 'sawtooth', out, 150); tone(147, t + .25, .5, .32, 'sawtooth', out, 90); },
    none: t => { [392, 330, 262].forEach((f, i) => tone(f, t + i * .17, .3, .24, 'triangle')); }, timeup: t => { for (let i = 0; i < 3; i++) tone(330, t + i * .2, .15, .28, 'square'); },
    double: t => { for (let i = 0; i < 14; i++) bell([1047, 1319, 1568, 2093][i % 4], t + i * .075, .2, .2); tone(110, t, 1.1, .4, 'sawtooth', out, 440); noise(t + 1.05, .9, .25, 3000); },
    boing: t => { tone(170, t, .22, .4, 'sine', out, 420); tone(340, t + .03, .16, .12, 'triangle', out, 760); }, honk: t => { for (const f of [349, 440]) { tone(f, t, .16, .16, 'square'); tone(f, t + .22, .3, .16, 'square'); } }, slam: t => { tone(150, t, .5, .8, 'sine', out, 35); noise(t, .35, .35, 700, out, 'lowpass'); noise(t, .8, .1, 5000); },
    scream: t => { for (let i = 0; i < 3; i++) tone(880 + i * 13, t, .9, .07, 'sawtooth', out, 1250); }, splash: t => { noise(t, .7, .28, 1400, out, 'bandpass'); noise(t + .15, .6, .15, 4000); }, tick: t => tone(1500, t, .05, .12, 'square'),
    drum: t => { for (let i = 0; i < 24; i++) noise(t + i * .055, .06, .07 + i * .009, 1500); noise(t + 1.35, .8, .3, 4000); },
  };
  let muted = false;
  function mute(v) { muted = !!v; if (out && ctx) out.gain.setValueAtTime(muted ? 0 : .8, ctx.currentTime); if (muted) hush(); }
  return { init, on, tune, stop, mute, tunes: Object.keys(TUNES), fx: k => { if (!muted && on() && Object.prototype.hasOwnProperty.call(FX, k)) FX[k](ctx.currentTime + .01); },
    say: (t, fb) => muted ? Promise.resolve() : say(t, fb), hush, ready: l => Promise.all(l.map(t => clip(t))) };
})();
