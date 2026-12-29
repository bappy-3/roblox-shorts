// Everything audible is synthesised here with oscillators and noise: sound effects, a score that follows the story beats, mix.
const SR = 44100,
  mtof = (m) => 440 * 2 ** ((m - 69) / 12);
let C, sfxBus, musBus, verb, noiseBuf, brownBuf;
const G = (v, to) => {
  const g = C.createGain();
  g.gain.value = v;
  g.connect(to);
  return g;
};
const env = (p, t, a, pk, d, end = 0.0001) => {
  p.setValueAtTime(0.0001, t);
  p.linearRampToValueAtTime(pk, t + a);
  p.exponentialRampToValueAtTime(Math.max(end, 0.0001), t + a + d);
};
const flt = (type, f, q, to) => {
  const b = C.createBiquadFilter();
  b.type = type;
  b.frequency.value = f;
  b.Q.value = q;
  b.connect(to);
  return b;
};
function tone(t, f, d, { type = 'sine', v = 0.3, a = 0.004, to = sfxBus, f2, bend = d, lp, vib, det = 0 } = {}) {
  if (t < 0) t = 0;
  const o = C.createOscillator(),
    g = G(0, to);
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  o.detune.value = det;
  if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(1, f2), t + bend);
  env(g.gain, t, a, v, d);
  let n = g;
  if (lp) n = flt('lowpass', lp, 0.7, g);
  if (vib) {
    const l = C.createOscillator(),
      lg = C.createGain();
    l.frequency.value = vib[0];
    lg.gain.value = vib[1];
    l.connect(lg).connect(o.frequency);
    l.start(t);
    l.stop(t + a + d + 0.05);
  }
  o.connect(n);
  o.start(t);
  o.stop(t + a + d + 0.05);
}
function noise(t, d, { v = 0.3, a = 0.004, type = 'lowpass', f = 1000, f2, q = 1, to = sfxBus, brown } = {}) {
  if (t < 0) t = 0;
  const s = C.createBufferSource(),
    g = G(0, to),
    b = flt(type, f, q, g);
  s.buffer = brown ? brownBuf : noiseBuf;
  s.loop = true;
  if (f2) {
    b.frequency.setValueAtTime(f, t);
    b.frequency.exponentialRampToValueAtTime(f2, t + a + d);
  }
  env(g.gain, t, a, v, d);
  s.connect(b);
  s.start(t, (t * 7.3) % 3);
  s.stop(t + a + d + 0.05);
}
export const SFX = {
  boom: (t) => {
    tone(t, 120, 1.5, { f2: 28, bend: 0.5, v: 0.95 });
    noise(t, 0.9, { f: 900, f2: 60, v: 0.6 });
  },
  whoosh: (t) => noise(t, 0.26, { type: 'bandpass', f: 400, f2: 3800, a: 0.16, q: 1.4, v: 0.55 }),
  riser: (t) => {
    noise(t, 0.25, { type: 'bandpass', f: 300, f2: 6500, a: 1.7, v: 0.38 });
    tone(t, 110, 0.2, { f2: 880, bend: 1.8, a: 1.7, type: 'sawtooth', v: 0.12, lp: 2600 });
  },
  sting: (t) => {
    for (const [i, f] of [233, 247, 349, 370, 494, 523, 740].entries())
      tone(t, f, 1.5, { type: 'sawtooth', v: 0.15, lp: 3800, vib: [7 + i, 7] });
    tone(t, 70, 1.3, { f2: 30, v: 0.85 });
    noise(t, 0.35, { type: 'highpass', f: 2500, v: 0.4 });
  },
  heartbeat: (t) => {
    for (let i = 0; i < 3; i++) for (const d of [0, 0.2]) tone(t + i * 0.78 + d, 66, 0.17, { f2: 38, v: d ? 0.6 : 0.85 });
  },
  knock: (t) => {
    for (let i = 0; i < 3; i++) {
      tone(t + i * 0.24, 190, 0.1, { f2: 90, v: 0.75 });
      noise(t + i * 0.24, 0.05, { f: 1500, v: 0.45 });
    }
  },
  creak: (t) => {
    for (let i = 0; i < 26; i++)
      tone(t + i * 0.038 + Math.sin(i * 3) * 0.008, 300 + Math.sin(i * 0.4) * 120 + i * 5, 0.035, {
        type: 'sawtooth',
        v: 0.13,
        lp: 1700,
      });
  },
  step: (t) => {
    noise(t, 0.07, { f: 520, v: 0.3 });
    tone(t, 105, 0.06, { f2: 60, v: 0.25 });
  },
  pop: (t) => tone(t, 420, 0.09, { f2: 1100, v: 0.42 }),
  ding: (t) => {
    tone(t, 1568, 0.9, { v: 0.26 });
    tone(t, 2349, 0.7, { v: 0.15 });
    tone(t, 3136, 0.4, { v: 0.07 });
  },
  coin: (t) => {
    tone(t, 988, 0.09, { type: 'square', v: 0.13 });
    tone(t + 0.08, 1319, 0.4, { type: 'square', v: 0.13 });
  },
  magic: (t) => {
    for (let i = 0; i < 12; i++)
      tone(t + i * 0.055, mtof(76 + [0, 4, 7, 11, 12, 16, 19, 23, 24, 28, 31, 36][i]), 0.5, { v: 0.1 });
  },
  glitch: (t) => {
    for (let i = 0; i < 11; i++) tone(t + i * 0.034, 90 + ((i * 7919) % 1900), 0.028, { type: 'square', v: 0.17 });
  },
  tick: (t) => {
    for (let i = 0; i < 4; i++) noise(t + i * 0.5, 0.022, { type: 'bandpass', f: i % 2 ? 2300 : 3200, q: 7, v: 0.9 });
  },
  thunder: (t) => {
    noise(t, 2.3, { f: 1600, f2: 70, v: 0.95, a: 0.01, brown: 1 });
    noise(t + 0.22, 1.7, { f: 240, v: 0.7, brown: 1 });
  },
  growl: (t) => {
    tone(t, 58, 1.2, { type: 'sawtooth', v: 0.62, a: 0.14, lp: 460, vib: [24, 17] });
    tone(t, 87, 1.1, { type: 'sawtooth', v: 0.32, a: 0.14, lp: 700, vib: [31, 20] });
    noise(t, 1.1, { type: 'bandpass', f: 330, a: 0.14, v: 0.32 });
  },
  roar: (t) => {
    tone(t, 150, 1.6, { type: 'sawtooth', f2: 52, v: 0.7, a: 0.06, lp: 1500, vib: [29, 34] });
    tone(t, 212, 1.4, { type: 'square', f2: 70, v: 0.26, a: 0.06, lp: 1200, vib: [37, 40] });
    noise(t, 1.5, { type: 'bandpass', f: 900, f2: 260, a: 0.06, v: 0.75 });
  },
  laugh: (t) => {
    for (let i = 0; i < 6; i++)
      tone(t + i * 0.17, 190 - i * 13, 0.12, { type: 'sawtooth', f2: 110 - i * 7, v: 0.42, lp: 1000, a: 0.02 });
  },
  scream: (t) => {
    tone(t, 880, 0.75, { type: 'sawtooth', f2: 1250, v: 0.2, a: 0.04, lp: 3600, vib: [15, 70] });
  },
  splash: (t) => {
    noise(t, 0.7, { type: 'bandpass', f: 1700, f2: 500, v: 0.6 });
    for (let i = 0; i < 6; i++) tone(t + 0.1 + i * 0.06, 500 + i * 130, 0.06, { f2: 950 + i * 130, v: 0.1 });
  },
  crash: (t) => {
    noise(t, 0.9, { type: 'highpass', f: 1500, v: 0.55 });
    tone(t, 95, 0.4, { f2: 40, v: 0.75 });
    for (let i = 0; i < 8; i++) tone(t + i * 0.035, 1700 + ((i * 631) % 2700), 0.2, { v: 0.07 });
  },
  powerup: (t) => {
    for (let i = 0; i < 6; i++) tone(t + i * 0.07, mtof(60 + [0, 4, 7, 12, 16, 19][i]), 0.16, { type: 'square', v: 0.11 });
  },
  fail: (t) => {
    for (let i = 0; i < 3; i++)
      tone(t + i * 0.27, mtof(58 - i), i == 2 ? 0.8 : 0.22, { type: 'sawtooth', v: 0.22, lp: 1100, vib: [6, 5] });
  },
  boing: (t) => tone(t, 170, 0.5, { f2: 420, bend: 0.12, v: 0.42, vib: [19, 45] }),
  scratch: (t) => {
    noise(t, 0.12, { type: 'bandpass', f: 700, f2: 3300, q: 3, v: 0.75 });
    noise(t + 0.13, 0.2, { type: 'bandpass', f: 3000, f2: 330, q: 3, v: 0.75 });
  },
  whisper: (t) => {
    for (let i = 0; i < 9; i++)
      noise(t + i * 0.13, 0.1, { type: 'bandpass', f: 2300 + ((i * 977) % 2600), q: 3, a: 0.03, v: 0.22, to: verb });
  },
  alarm: (t) => {
    for (let i = 0; i < 4; i++) tone(t + i * 0.36, i % 2 ? 640 : 880, 0.28, { type: 'square', v: 0.12, lp: 2600 });
  },
  click: (t) => {
    noise(t, 0.02, { type: 'highpass', f: 2200, v: 0.7 });
    noise(t + 0.09, 0.02, { type: 'highpass', f: 1500, v: 0.5 });
  },
  bell: (t) => {
    for (const [m, v] of [
      [1, 0.4],
      [2.01, 0.22],
      [2.76, 0.16],
      [5.4, 0.07],
    ])
      tone(t, 196 * m, 2.6, { v });
  },
  wind: (t) => noise(t, 1.3, { type: 'bandpass', f: 380, f2: 720, a: 0.9, q: 2.4, v: 0.5 }),
  crunch: (t) => {
    for (let i = 0; i < 5; i++) noise(t + i * 0.055, 0.045, { type: 'bandpass', f: 1300 + ((i * 733) % 1500), v: 0.65 });
  },
  gulp: (t) => {
    tone(t, 230, 0.16, { f2: 75, v: 0.7 });
    tone(t + 0.17, 120, 0.1, { f2: 260, v: 0.35 });
  },
  silence: () => {},
};
export const MUSIC = ['creepy', 'tense', 'mystery', 'happy', 'funny', 'epic', 'sad', 'none'];
const ST = {
  // bpm, root, chords (semitones from root), lead timbre
  creepy: [
    84,
    45,
    [
      [0, 3, 7],
      [0, 3, 8],
      [1, 5, 8],
      [-1, 3, 7],
    ],
    'box',
  ],
  tense: [
    112,
    43,
    [
      [0, 3, 7],
      [0, 3, 7],
      [-4, 0, 3],
      [-2, 2, 5],
    ],
    'pulse',
  ],
  mystery: [
    92,
    47,
    [
      [0, 3, 7],
      [-4, 0, 3],
      [5, 8, 12],
      [-2, 2, 5],
    ],
    'box',
  ],
  happy: [
    118,
    48,
    [
      [0, 4, 7],
      [7, 11, 14],
      [9, 12, 16],
      [5, 9, 12],
    ],
    'pluck',
  ],
  funny: [
    124,
    48,
    [
      [0, 4, 7],
      [0, 4, 7],
      [5, 9, 12],
      [7, 11, 14],
    ],
    'pizz',
  ],
  epic: [
    104,
    43,
    [
      [0, 3, 7],
      [-4, 0, 3],
      [3, 7, 10],
      [-2, 2, 5],
    ],
    'brass',
  ],
  sad: [
    76,
    45,
    [
      [0, 3, 7],
      [-4, 0, 3],
      [3, 7, 10],
      [-2, 2, 5],
    ],
    'piano',
  ],
};
const PLAN = {
  hook: { bass: 1, pulse: 1, pad: 1 },
  hero: { pad: 0.8, lead: 1 },
  problem: { pad: 1, lead: 0.7, bass: 0.8, hat: 0.6 },
  suspense: { pad: 1, bass: 1, pulse: 1, tick: 1, hat: 0.5 },
  twist: { pad: 1.2, bass: 1.2, pulse: 1, drum: 1, lead: 0.6 },
  end: { pad: 0.9, lead: 1, bass: 0.5 },
};
function score(F, name) {
  if (name == 'none') return;
  const [bpm, root, ch, lead] = ST[name] || ST.creepy,
    q = 60 / bpm,
    dark = !['happy', 'funny'].includes(name),
    secs = [];
  for (const s of F.shots) {
    const l = secs.at(-1);
    if (l && l.b == s.b) l.e = s.t0 + s.d;
    else secs.push({ b: s.b, a: s.t0, e: s.t0 + s.d });
  }
  const at = (t) => secs.find((s) => t < s.e) || secs.at(-1),
    tw = secs.find((s) => s.b == 'twist');
  let seed = 7;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    scale = dark ? [0, 2, 3, 5, 7, 8, 11, 12] : [0, 2, 4, 5, 7, 9, 11, 12];
  const L = {
    box: (t, m, v) => {
      tone(t, mtof(m + 24), 1.1, { v: 0.13 * v, to: musBus, det: dark ? 9 : 0 });
      tone(t, mtof(m + 36.05), 0.5, { v: 0.05 * v, to: musBus });
    },
    pluck: (t, m, v) => tone(t, mtof(m + 12), 0.34, { type: 'triangle', v: 0.26 * v, to: musBus }),
    pizz: (t, m, v) => tone(t, mtof(m + 12), 0.15, { type: 'triangle', v: 0.34 * v, to: musBus }),
    pulse: (t, m, v) => tone(t, mtof(m + 12), 0.14, { type: 'sawtooth', v: 0.1 * v, lp: 1500, to: musBus }),
    brass: (t, m, v) => tone(t, mtof(m + 12), 0.5, { type: 'sawtooth', v: 0.12 * v, a: 0.05, lp: 1300, to: musBus }),
    piano: (t, m, v) => {
      tone(t, mtof(m + 12), 1.5, { type: 'triangle', v: 0.22 * v, to: musBus });
      tone(t, mtof(m + 24), 0.7, { v: 0.06 * v, to: musBus });
    },
  }[lead];
  for (let i = 0, t = 0; t < F.total; i++, t = (i * q) / 2) {
    // eighth notes
    const s = at(t),
      p = PLAN[s.b] || PLAN.problem,
      c = ch[(i >> 3) % 4],
      bar = i % 8;
    if (tw && t > tw.a - 0.55 && t < tw.a) continue;
    const into = (t - s.a) / Math.max(1, s.e - s.a),
      up = s.b == 'suspense' ? 0.55 + into * 0.6 : 1;
    if (!bar && p.pad)
      for (const n of c)
        for (const d of [-7, 7])
          tone(t, mtof(root + 12 + n), q * 4, {
            type: 'sawtooth',
            v: 0.034 * p.pad,
            a: q * 0.8,
            lp: dark ? 620 + up * 260 : 1300,
            det: d,
            to: musBus,
          });
    if (p.bass && (dark ? i % 2 == 0 : bar % 4 == 0 || bar == 3))
      tone(t, mtof(root - 12 + c[0]), q * 0.8, { type: 'triangle', v: 0.34 * p.bass * up, to: musBus });
    if (p.pulse && dark)
      tone(t, mtof(root + (i % 2 ? 12 : 0) + c[0]), 0.11, {
        type: 'sawtooth',
        v: 0.1 * p.pulse * up,
        lp: 500 + 900 * into,
        to: musBus,
      });
    if (p.lead && (dark ? [0, 3, 4, 6].includes(bar) && r() < 0.8 : [0, 2, 3, 5, 6].includes(bar)))
      L(t, root + 12 + (r() < 0.6 ? c[(r() * 3) | 0] : scale[(r() * 8) | 0]), p.lead);
    if (p.hat || (!dark && p.drum))
      noise(t, 0.03, { type: 'highpass', f: 7500, v: 0.085 * (p.hat || 1) * (i % 2 ? 1 : 0.5), to: musBus });
    if (p.tick && i % 2 == 0) noise(t, 0.02, { type: 'bandpass', f: i % 4 ? 2400 : 3300, q: 8, v: 0.42 * up, to: musBus });
    const kick = p.drum || (!dark && s.b != 'hero' && 0.7);
    if (kick) {
      if (bar % 4 == 0 || bar == 7) tone(t, 130, 0.24, { f2: 42, bend: 0.1, v: 0.6 * kick, to: musBus });
      if (bar == 2 || bar == 6) noise(t, 0.14, { type: 'bandpass', f: 1700, v: 0.3 * kick, to: musBus });
    }
  }
  if (dark) noise(0, 0.3, { a: F.total, f: 160, v: 0.22, brown: 1, to: musBus });
}
export async function renderAudio(F, actors) {
  C = new OfflineAudioContext(2, Math.ceil(F.total * SR), SR);
  const master = C.createDynamicsCompressor();
  master.threshold.value = -12;
  master.ratio.value = 5;
  master.attack.value = 0.004;
  master.release.value = 0.16;
  master.connect(C.destination);
  sfxBus = G(0.62, master);
  musBus = G(0.6, master);
  const mk = (brown) => {
    const b = C.createBuffer(1, SR * 5, SR),
      d = b.getChannelData(0);
    let s = 99,
      l = 0;
    for (let i = 0; i < d.length; i++) {
      s = (s * 16807) % 2147483647;
      const w = s / 1073741823.5 - 1;
      d[i] = brown ? (l = (l + 0.02 * w) / 1.02) * 3.5 : w;
    }
    return b;
  };
  noiseBuf = mk(0);
  brownBuf = mk(1);
  const ir = C.createBuffer(2, SR * 1.9, SR);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c),
      n = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = n[(i * (c ? 3 : 1) + c * 777) % n.length] * (1 - i / d.length) ** 3.2;
  }
  const cv = C.createConvolver();
  cv.buffer = ir;
  cv.connect(G(0.55, master));
  verb = G(1, cv);
  sfxBus.connect(G(0.16, cv));
  musBus.connect(G(0.18, cv));
  score(F, story(F));
  for (const s of F.shots) {
    for (const f of s.sfxs) if (SFX[f.n]) SFX[f.n](f.t);
    const has = (n) => s.sfxs.some((f) => f.n == n),
      quiet = has('silence');
    if (s.auto && !quiet) {
      if (s.b == 'hook' && !s.sfxs.length) SFX.boom(s.t0);
      if (s.b == 'twist') {
        if (!has('sting')) SFX.sting(s.t0);
        SFX.riser(Math.max(0, s.t0 - 2));
      }
      if (s.b == 'end' && !s.sfxs.length) SFX.whoosh(Math.max(0, s.t0 - 0.14));
    }
    s.cams.forEach((c, i) => {
      if ((c.mv.includes('whip') || c.mv.includes('crash')) && !quiet) SFX.whoosh(Math.max(0, s.t0 + c.at - 0.08));
    });
    for (const e of s.ents)
      for (const g of e.segs) {
        const t = s.t0 + g.at,
          A = actors[e.n],
          big = A && A.kind == 'monster';
        if (e.isA && g.to && ['walk', 'run', 'panic', 'sneak'].includes(g.act)) {
          const w = { walk: 7, run: 14, panic: 16, sneak: 4.2 }[g.act];
          for (let u = Math.PI / 2 / w; u < g.end - g.at; u += Math.PI / w) {
            if (big) tone(t + u, 72, 0.3, { f2: 32, v: 0.6 });
            else SFX.step(t + u);
          }
        }
        if (e.isA && g.act == 'roar' && !has('roar')) SFX.roar(t);
        if (g.open > (g.open0 || 0) && !has('creak') && ['door', 'chest', 'locker', 'gift'].includes(e.type))
          SFX[e.type == 'gift' ? 'pop' : 'creak'](t);
        if (g.fx.includes('pop')) SFX.pop(t);
      }
    for (const f of s.fxs) {
      const t = s.t0 + f.at;
      if (f.n == 'lightning' && !has('thunder')) SFX.thunder(t + 0.1);
      if (f.n == 'glitch' && !has('glitch')) SFX.glitch(t);
      if (f.n == 'text') SFX.boom(t);
      if (f.n == 'like') {
        SFX.whoosh(t);
        SFX.ding(t + 0.75);
      }
      if (f.n == 'count') {
        const n = +f.arg || 3,
          d = (s.d - f.at) / n;
        for (let i = 0; i < n; i++) tone(t + i * d, 880, 0.12, { type: 'square', v: 0.13 });
      }
      if (f.n == 'circle') SFX.whoosh(t);
      if (f.n == 'freeze') SFX.scratch(t);
      if (f.n == 'rain') noise(t, 0.2, { a: s.d - f.at, type: 'highpass', f: 2400, v: 0.07 });
    }
  }
  const mix = await C.startRendering();
  const left = mix.getChannelData(0),
    right = mix.getChannelData(1);
  for (let pass = 0; pass < 2; pass++) limit(left, right, 10 ** ((-14 - (await loudness(mix))) / 20));
  return wav(left, right);
}

/** Perceived loudness in LUFS (ITU-R BS.1770, gated). Social platforms aim for about -14. */
async function loudness(buffer) {
  const ctx = new OfflineAudioContext(2, buffer.length, SR),
    src = ctx.createBufferSource(),
    shelf = ctx.createBiquadFilter(),
    cut = ctx.createBiquadFilter();
  src.buffer = buffer;
  shelf.type = 'highshelf';
  shelf.frequency.value = 1682;
  shelf.gain.value = 4;
  cut.type = 'highpass';
  cut.frequency.value = 38;
  cut.Q.value = -6;
  src.connect(shelf).connect(cut).connect(ctx.destination);
  src.start();
  const out = await ctx.startRendering(),
    L = out.getChannelData(0),
    R = out.getChannelData(1),
    size = Math.round(SR * 0.4),
    blocks = [];
  for (let at = 0; at + size <= L.length; at += size >> 2) {
    let sum = 0;
    for (let i = at; i < at + size; i++) sum += L[i] * L[i] + R[i] * R[i];
    blocks.push(sum / size);
  }
  const lufs = (power) => -0.691 + 10 * Math.log10(power + 1e-12),
    mean = (list) => list.reduce((x, y) => x + y, 0) / Math.max(1, list.length);
  const loud = blocks.filter((p) => lufs(p) > -70),
    gate = lufs(mean(loud)) - 10;
  const kept = loud.filter((p) => lufs(p) > gate);
  return kept.length ? lufs(mean(kept)) : -14;
}

/** Applies gain in place and turns down short peaks so nothing clips. */
function limit(L, R, gain) {
  const step = 64,
    n = Math.ceil(L.length / step) + 1,
    need = new Float32Array(n).fill(1),
    ceiling = 0.72;
  for (let i = 0; i < L.length; i++) {
    const peak = Math.max(Math.abs(L[i]), Math.abs(R[i])) * gain,
      k = Math.floor(i / step);
    if (peak * need[k] > ceiling) need[k] = ceiling / peak;
  }
  const smooth = need.slice();
  for (let k = 0; k < n; k++) for (let d = -6; d <= 6; d++) if (need[k + d] < smooth[k]) smooth[k] = need[k + d];
  for (let k = 1; k < n; k++) smooth[k] = Math.min(smooth[k], smooth[k - 1] + 0.012); // let go slowly
  for (let k = n - 2; k >= 0; k--) smooth[k] = Math.min(smooth[k], smooth[k + 1] + 0.25);
  for (let i = 0; i < L.length; i++) {
    const k = Math.floor(i / step),
      f = (i % step) / step,
      g = gain * (smooth[k] * (1 - f) + smooth[Math.min(n - 1, k + 1)] * f);
    L[i] *= g;
    R[i] *= g;
  }
}

function wav(L, R) {
  const n = L.length,
    view = new DataView(new ArrayBuffer(44 + n * 4)),
    word = (at, s) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  word(0, 'RIFF');
  view.setUint32(4, 36 + n * 4, true);
  word(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 2, true);
  view.setUint32(24, SR, true);
  view.setUint32(28, SR * 4, true);
  view.setUint16(32, 4, true);
  view.setUint16(34, 16, true);
  word(36, 'data');
  view.setUint32(40, n * 4, true);
  for (let i = 0; i < n; i++) {
    view.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * 32700, true);
    view.setInt16(46 + i * 4, Math.max(-1, Math.min(1, R[i])) * 32700, true);
  }
  return new Blob([view.buffer]);
}

const story = (F) => F.story.music || 'creepy';
