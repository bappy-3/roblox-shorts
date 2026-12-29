// Timeline, camera, effects, captions, frame loop. Every frame is a pure function of time.
import * as T from 'three';
import { makeActor, pose, applyPose, ACT, EMO, PI, clamp, lerp, smooth, rng, hash } from './actors.js';
import { PROPS, customProp, makeProp, SETS, MOODS, OUTDOOR, skyDome, buildSet } from './world.js';
import { renderAudio, SFX, MUSIC } from './audio.js';
import { encodeVideo } from './video.js';
const Q = new URLSearchParams(location.search),
  post = (u, b) => fetch(u, { method: 'POST', body: b });
const warned = new Set(),
  warn = (m) => {
    if (!warned.has(m)) {
      warned.add(m);
      post('/warn', m);
    }
  };
addEventListener('error', (e) => post('/fail', `${e.message} ${e.filename}:${e.lineno}`));
addEventListener('unhandledrejection', (e) => post('/fail', String((e.reason && e.reason.stack) || e.reason)));
const F = await (await fetch('/film.json')).json(),
  { story, shots, W, H, fps, total } = F,
  cast = story.cast || {},
  soft = Q.has('soft');
await document.fonts.load('900 60px Montserrat').catch(() => {});

// ---------- parse the shot strings ----------
const PACT = ['open', 'close', 'spin', 'bounce', 'hover', 'rattle', 'tip'],
  BOTH = ['grow', 'shrink', 'pop', 'gone', 'rise', 'sink'];
const SIZES = ['xclose', 'close', 'mid', 'full', 'wide', 'epic'],
  ANG = ['low', 'high', 'top', 'side', 'behind', 'front', 'dutch', 'pov', 'ots'],
  MOVES = ['push', 'pull', 'orbit', 'crane', 'drop', 'whip', 'crash', 'vertigo', 'static', 'shake'];
const FX = [
  'none',
  'flash',
  'red',
  'black',
  'fadein',
  'fadeout',
  'glitch',
  'vhs',
  'speed',
  'lightning',
  'confetti',
  'rain',
  'snow',
  'embers',
  'dust',
  'fireflies',
  'bubbles',
  'hearts',
  'shake',
  'freeze',
  'slowmo',
  'circle',
  'text',
  'count',
  'like',
  'smoke',
];
const norm = (w) => w.toLowerCase().replace(/[^\p{L}\p{N}']/gu, '');
function cue(sh, v) {
  if (v === undefined) return 0;
  if (/^[\d.]+$/.test(v)) return clamp(+v) * sh.d;
  const w = sh.words.find((w) => norm(w[0]) == norm(v));
  if (!w) {
    warn(`shot ${sh.i}: cue @${v} is not a word in that shot's text`);
    return sh.d * 0.5;
  }
  return Math.max(0, w[1] - sh.t0 - 0.04);
}
const splitSegs = (sh, str) =>
  String(str)
    .split('|')
    .map((s, i) => {
      let tk = s.trim().split(/\s+/).filter(Boolean),
        at = 0;
      if (/^@/.test(tk[0] || '') || (i && /^[\d.]+$/.test(tk[0] || ''))) at = cue(sh, tk.shift().replace('@', ''));
      return { at, tk };
    });
const actors = {},
  custom = {};
for (const k in story.make || {}) custom[k] = customProp(story.make[k], warn);
for (const n in cast) actors[n] = makeActor(cast[n], n, warn);
const mem = {},
  vec = (a) => (a.length > 2 ? [a[0], a[1], a[2]] : [a[0], 0, a[1]]);
let set = story.set || 'bedroom',
  mood = story.mood || 'night',
  lastWho = null;
for (const sh of shots) {
  set = sh.set || set;
  mood = sh.mood || mood;
  if (!SETS[set]) {
    warn(`shot ${sh.i}: unknown set "${set}" (use ${Object.keys(SETS).join(' ')})`);
    set = 'void';
  }
  if (!MOODS[mood]) {
    warn(`shot ${sh.i}: unknown mood "${mood}" (use ${Object.keys(MOODS).join(' ')})`);
    mood = 'night';
  }
  sh.set = set;
  sh.mood = mood;
  const inherit = !sh.who,
    who = sh.who || Object.fromEntries((lastWho || Object.keys(cast).slice(0, 1)).map((n) => [n, '']));
  sh.ents = [];
  lastWho = Object.keys(who);
  for (const n in who) {
    const isA = !!cast[n],
      type = n.split('#')[0],
      m = (mem[n] ||= {
        pos: isA ? [0, 0, actors[n].kind == 'monster' ? -3 : 0] : [1.6, 0, -1],
        s: 1,
        emo: 'neutral',
        act: 'idle',
        look: 'cam',
        hold: null,
        open: 0,
        col: undefined,
        label: undefined,
      });
    if (!inherit) {
      m.act = 'idle';
      m.look = 'cam';
      m.gone = 0;
      if (isA && !/\S/.test(who[n])) m.emo = 'neutral';
    }
    m.to = null;
    const segs = [];
    for (const { at, tk } of splitSegs(sh, who[n])) {
      const s = { ...m, at, did: 0, fx: [], from: m.pos, to: null, open0: m.open };
      if (segs.length) s.gone = 0;
      for (const k of tk) {
        if (/^-?[\d.]+,/.test(k) || /^>/.test(k)) {
          const [a, b] = k.split('>').map((v) => (v ? vec(v.split(',').map(Number)) : null));
          if (a) s.from = a;
          if (b) s.to = b;
        } else if (/^s[\d.]+$/.test(k)) s.s = +k.slice(1);
        else if (/^#/.test(k)) s.col = k;
        else if (/^text:/.test(k)) s.label = k.slice(5);
        else if (/^(look|face):/.test(k)) s.look = k.split(':')[1];
        else if (k == 'away') s.look = 'away';
        else if (/^yaw:/.test(k)) s.look = '=' + k.slice(4);
        else if (/^\+/.test(k)) s.hold = k.slice(1);
        else if (k == '-') s.hold = null;
        else if (k == 'open') s.open = 1;
        else if (k == 'close') s.open = 0;
        else if (BOTH.includes(k) || (PACT.includes(k) && !isA)) s.fx.push(k);
        else if (isA && EMO.includes(k)) {
          s.emo = k;
          if (ACT[k] && !s.did) s.act = k;
        } else if (isA && ACT[k]) {
          s.act = k;
          s.did = 1;
        } else warn(`shot ${sh.i}: "${n}" does not understand "${k}"`);
      }
      if (s.to && isA && s.act == 'idle') s.act = 'walk';
      if (s.fx.includes('gone')) s.gone = 1;
      segs.push(s);
      Object.assign(m, {
        pos: s.to || s.from,
        s: s.s,
        emo: s.emo,
        act: s.act,
        look: s.look,
        hold: s.hold,
        open: s.open,
        col: s.col,
        label: s.label,
        gone: s.gone,
      });
    }
    segs.forEach((s, i) => (s.end = segs[i + 1] ? segs[i + 1].at : sh.d));
    if (m.act == 'walk' || m.act == 'run' || m.act == 'sneak') m.act = 'idle';
    sh.ents.push({ n, isA, type, segs, key: isA ? n : [n, m.col, m.label].join() });
  }
  const names = sh.ents.map((e) => e.n),
    def =
      sh.words[0] && cast[sh.words[0][3]] && names.includes(sh.words[0][3])
        ? sh.words[0][3]
        : names.find((n) => cast[n]) || names[0];
  sh.cams = splitSegs(sh, sh.cam || 'mid').map(({ at, tk }, j) => {
    const c = { at, size: null, ang: [], mv: [], tg: [] };
    for (const k of tk) {
      if (SIZES.includes(k)) c.size = k;
      else if (ANG.includes(k)) c.ang.push(k);
      else if (MOVES.includes(k)) c.mv.push(k);
      else if (names.includes(k)) c.tg.push(k);
      else warn(`shot ${sh.i}: camera does not understand "${k}"${cast[k] ? ' (not in this shot\'s "who")' : ''}`);
    }
    if (!c.tg.length && def) c.tg = [def];
    c.size ||= 'mid';
    c.seed = sh.i * 7 + j;
    return c;
  });
  sh.cams.forEach((c, i) => (c.end = sh.cams[i + 1] ? sh.cams[i + 1].at : sh.d));
  sh.fxs = String(sh.fx || '')
    .split(/\s+/)
    .filter(Boolean)
    .map((k) => {
      const [a, at] = k.split('@'),
        [n, ...arg] = a.split(':');
      if (!FX.includes(n)) warn(`shot ${sh.i}: unknown fx "${n}" (use ${FX.join(' ')})`);
      return { n, arg: arg.join(':'), at: cue(sh, at) };
    });
  sh.sfxs = String(sh.sfx || '')
    .split(/\s+/)
    .filter(Boolean)
    .map((k) => {
      const [n, at] = k.split('@');
      if (!SFX[n]) warn(`shot ${sh.i}: unknown sfx "${n}" (use ${Object.keys(SFX).join(' ')})`);
      return { n, t: sh.t0 + cue(sh, at) };
    });
  const first = shots.findIndex((s) => s.b == sh.b) == sh.i - 1;
  sh.auto = first && !sh.fxs.some((f) => f.n == 'none');
  if (sh.auto && sh.b == 'twist') {
    if (!sh.fxs.some((f) => f.n == 'flash')) sh.fxs.push({ n: 'flash', at: 0 });
    sh.fxs.push({ n: 'shake', at: 0, auto: 1 });
  }
}
if (story.music && !MUSIC.includes(story.music)) warn(`unknown music "${story.music}" (use ${MUSIC.join(' ')})`);

// ---------- captions ----------
const chunks = [];
for (const sh of shots) {
  let c = null;
  for (const w of sh.words) {
    const txt = w[0].replace(/[*_]/g, ''),
      len = c ? c.w.reduce((s, x) => s + x.t.length + 1, 0) + txt.length : 0;
    if (!c || c.brk || c.w.length >= 3 || len > 15 || c.who != w[3] || (w[4] != c.em && c.w.length > 1)) {
      c = { w: [], a: w[1], who: w[3], em: w[4] };
      chunks.push(c);
    }
    c.w.push({ t: txt.replace(/[,;:]$|(?<!\.)\.$/, ''), em: w[4], a: w[1] });
    c.b = w[2];
    c.em = w[4];
    c.brk = /[.,!?;:…]$/.test(txt);
  }
}
chunks.forEach((c, i) => (c.end = Math.min(c.b + 0.35, chunks[i + 1] ? chunks[i + 1].a : 1e9)));

if (Q.get('mode') == 'audio') {
  await post('/audio', await renderAudio(F, actors));
  await post('/done?audio', '');
} else if (Q.get('mode') == 'encode') {
  const video = await encodeVideo({
    width: F.OW,
    height: F.OH,
    fps,
    count: F.count,
    seconds: total,
    frameUrl: (i) => `/work/f/${String(i).padStart(6, '0')}.jpg`,
    audioUrl: '/work/mix.wav',
    onProgress: () => post('/beat', ''),
  });
  await post('/video', video);
  await post('/done?encode', '');
} else {
  // ---------- renderer ----------
  const gl = new T.WebGLRenderer({ antialias: !Q.has('noaa'), preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  gl.setPixelRatio(1);
  const gs = +(Q.get('gs') || (soft ? 0.7 : 1)),
    gw = Math.round((W * gs) / 2) * 2,
    gh = Math.round((H * gs) / 2) * 2;
  gl.setSize(gw, gh, false);
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = soft ? T.PCFShadowMap : T.PCFSoftShadowMap;
  gl.toneMapping = T.NeutralToneMapping;
  gl.toneMappingExposure = soft ? 1.22 : 1.05;
  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  const x = out.getContext('2d', { willReadFrequently: false }),
    bl = document.createElement('canvas');
  bl.width = W >> 3;
  bl.height = H >> 3;
  const bx = bl.getContext('2d');
  document.body.append(out);
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(45, W / H, 0.08, 200),
    hemi = new T.HemisphereLight(),
    key = new T.DirectionalLight(),
    rim = new T.DirectionalLight(),
    fill = new T.DirectionalLight('#fff', 0.4),
    torch = new T.SpotLight('#fff3d6', 0, 30, 0.42, 0.6, 1.1),
    pts = [0, 1].map(() => new T.PointLight('#fff', 0, 18, 1.6));
  key.castShadow = true;
  key.shadow.mapSize.set(soft ? 1024 : 2048, soft ? 1024 : 2048);
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.035;
  key.shadow.radius = 4;
  scene.add(hemi, key, key.target, rim, rim.target, fill, fill.target, torch, torch.target, ...pts);
  const pm = new T.PMREMGenerator(gl),
    envs = {},
    skies = {},
    sets = {},
    props = {};
  const env = (n) =>
    (envs[n] ||= (() => {
      const m = MOODS[n],
        s = new T.Scene(),
        b = (c, i, w, h, px, py, pz) => {
          const o = new T.Mesh(new T.BoxGeometry(w, h, 1), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(i) }));
          o.position.set(px, py, pz);
          o.lookAt(0, 0, 0);
          s.add(o);
        };
      s.background = new T.Color(m.amb).multiplyScalar(0.55);
      b(m.key[0], 5, 6, 6, 6, 8, 6);
      b(m.rim[0], 3.5, 3, 8, -8, 3, -5);
      b(m.hemi[0], 2, 10, 10, 0, 12, 0);
      return pm.fromScene(s, 0.04).texture;
    })());
  const getProp = (e, s) => {
    const k = [e.type, s.col, s.label].join();
    const id = e.n + k;
    return (props[id] ||= (() => {
      const p = makeProp(e.type, s.col, s.label, custom[e.type], warn);
      p.seed = hash(id) % 100;
      return p;
    })());
  };
  const live = new T.Group();
  scene.add(live);
  let curSet, curMood;

  const ease = (s, a) => (['run', 'panic', 'walk', 'sneak', 'fly', 'climb'].includes(s.act) || !a ? clamp : smooth);
  function stateAt(e, t) {
    let i = 0;
    while (i < e.segs.length - 1 && t >= e.segs[i + 1].at) i++;
    const s = e.segs[i],
      p = (t - s.at) / Math.max(0.05, s.end - s.at),
      k = s.to ? ease(s, e.isA)(p) : 0,
      pos = s.from.map((v, j) => lerp(v, s.to ? s.to[j] : v, k));
    return { s, prev: e.segs[i - 1], ts: t - s.at, p: clamp(p), pos };
  }
  const actScale = (s, ts) => {
    let k = s.s;
    for (const f of s.fx) {
      if (f == 'grow') k *= lerp(0.35, 1, smooth(ts * 1.5));
      if (f == 'shrink') k *= lerp(1, 0.15, smooth(ts * 1.5));
      if (f == 'pop') k *= ts < 0.35 ? 1.18 * Math.sin((clamp(ts / 0.22) * PI) / 2) - 0.18 * clamp((ts - 0.15) / 0.2) : 1;
    }
    return Math.max(0.001, k);
  };
  const wordAt = (t) => {
    for (const sh of shots) if (t >= sh.t0 && t < sh.t0 + sh.d) return sh.words.find((w) => t >= w[1] && t < w[2]);
  };
  function yawTo(a, b) {
    return Math.atan2(b[0] - a[0], b[2] - a[2]);
  }
  function place(sh, t, T0) {
    // t: local animation time; T0: global time
    const st = {};
    for (const e of sh.ents) st[e.n] = stateAt(e, t);
    live.clear();
    for (const e of sh.ents) {
      const q = st[e.n],
        { s, ts, pos } = q,
        r = e.isA ? actors[e.n] : getProp(e, s);
      q.r = r;
      live.add(r.root);
      r.root.visible = !s.gone;
      const k = actScale(s, ts),
        b = (r.base || 1) * k;
      q.b = b;
      r.root.scale.setScalar(b);
      let y = pos[1],
        yaw = 0;
      if (s.fx.includes('rise')) y -= (1 - smooth(ts * 1.1)) * (r.headY + r.headR) * b * 1.1;
      if (s.fx.includes('sink')) y -= smooth(ts * 0.9) * (r.headY + r.headR) * b * 1.1;
      const moving = s.to && (s.to[0] != s.from[0] || s.to[2] != s.from[2]),
        L = s.look;
      const tgt = L[0] == '=' ? null : st[L];
      q.yawBody = 0;
      if (L[0] == '=') yaw = (+L.slice(1) * PI) / 180;
      else if (L == 'away') yaw = PI;
      else if (tgt) {
        yaw = yawTo(pos, tgt.pos);
        if (Math.abs(yaw) < 1.75) yaw *= 0.7;
      } else if (moving && e.isA && s.act != 'float') yaw = yawTo(s.from, s.to);
      else if (L != 'cam') warn(`shot ${sh.i}: "${e.n}" looks at "${L}" which is not in this shot`);
      if (tgt && moving && ['run', 'walk', 'panic'].includes(s.act)) {
        yaw = yawTo(s.from, s.to);
      }
      r.root.position.set(pos[0], y, pos[2]);
      r.root.rotation.set(0, yaw, 0);
      q.yaw = yaw;
      if (e.isA) {
        let P = pose(s.act, ts, r.seed);
        if (q.prev && ts < 0.2) {
          const a = pose(q.prev.act, ts + 1, r.seed),
            k = smooth(ts / 0.2);
          P = P.map((v, i) => lerp(a[i], v, k));
        }
        if (s.act == 'freeze' || s.emo == 'blank') P[15] = 0;
        if (r.kind == 'monster' && s.act == 'idle') {
          P[7] += 0.12;
          P[5] -= 0.12;
        }
        applyPose(r, P, T0);
        const w = wordAt(T0),
          talk = w && w[3] == e.n ? 0.3 + 0.7 * Math.abs(Math.sin(T0 * 15)) : 0,
          bk = (T0 * 0.31 + r.seed) % 1 < 0.035 && !['shock', 'scared', 'evil', 'blank'].includes(s.emo);
        let look = 0,
          lookY = 0;
        if (tgt) lookY = clamp((r.headY * b + y - (tgt.pos[1] + 1)) / 8, -0.8, 1);
        else if (L == 'cam') look = Math.sin(T0 * 0.9 + r.seed) * 0.25;
        r.face({ emo: s.emo, blink: bk, talk, look, lookY, act: s.act, jaw: s.act == 'roar' ? Math.sin(T0 * 30) * 0.05 : 0 });
        if (r.hand) {
          const h = s.hold;
          if (r.held && r.heldK != h) {
            r.held.removeFromParent();
            r.held = null;
          }
          if (h && !r.held) {
            const [ty, c] = h.split('#'),
              p = makeProp(ty, c && '#' + c, undefined, custom[ty], warn);
            p.root.scale.setScalar(
              ({ cake: 0.6, book: 0.6, teddy: 0.8, balloon: 1, phone: 0.26, sword: 1, lantern: 0.9, gift: 0.6 }[ty] || 0.55) *
                (r.kind == 'monster' ? 1.6 : 1),
            );
            p.root.rotation.x = PI / 2;
            p.root.position.set(0, 0, 0.1);
            r.hand.add(p.root);
            r.held = p.root;
            r.heldK = h;
          }
        }
      } else {
        const op = lerp(s.open0 ?? 0, s.open, smooth(ts * 1.4));
        if (r.anim) r.anim(T0 + r.seed, { open: op });
        const f = s.fx;
        if (f.includes('spin')) r.root.rotation.y += T0 * 2.6;
        if (f.includes('hover')) r.root.position.y += 0.35 + Math.sin(T0 * 2.2 + r.seed) * 0.14;
        if (f.includes('bounce')) r.root.position.y += Math.abs(Math.sin(T0 * 5)) * 0.5;
        if (f.includes('rattle')) {
          r.root.rotation.z = Math.sin(T0 * 55) * 0.05;
          r.root.position.x += Math.sin(T0 * 71) * 0.03;
        }
        if (f.includes('tip')) r.root.rotation.z = smooth(ts * 2.2) * 1.5;
      }
      q.R = r.headR * b;
      q.top = (r.headY + r.headR) * b;
      q.head = [pos[0], y + r.headY * b, pos[2]];
      if (e.isA && !STEADY.has(s.act)) {
        r.root.updateMatrixWorld(true);
        const h = r.head.localToWorld(new T.Vector3(0, r.hc, 0));
        q.head = [h.x, h.y, h.z];
      } else if (e.isA && r.hover) q.head[1] += r.hover * b;
      if (r.root.position.y > -50 && !r.blob && e.isA) {
        r.blob = new T.Mesh(
          new T.CircleGeometry(1, 24),
          new T.MeshBasicMaterial({
            color: 0,
            transparent: true,
            opacity: 0.28,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -2,
          }),
        );
        r.blob.rotation.x = -PI / 2;
        r.blob.position.y = 0.035;
        r.root.add(r.blob);
        r.blob.scale.setScalar(r.width * 0.36);
      }
    }
    return st;
  }
  const STEADY = new Set(['idle', 'walk', 'run', 'panic', 'jump', 'dance', 'cheer', 'spin', 'stomp', 'clap', 'look', 'climb']);
  const ray = new T.Raycaster(),
    V3 = (a) => new T.Vector3(...a),
    n1 = (t, s) => Math.sin(t * 1.7 + s) * 0.5 + Math.sin(t * 2.9 + s * 2.3) * 0.3 + Math.sin(t * 5.3 + s * 4) * 0.2;
  function aim(sh, t, st, T0) {
    let i = 0;
    while (i < sh.cams.length - 1 && t >= sh.cams[i + 1].at) i++;
    const c = sh.cams[i],
      ts = t - c.at,
      p = clamp(ts / Math.max(0.1, c.end - c.at)),
      has = (...k) => k.some((v) => c.ang.includes(v) || c.mv.includes(v)),
      tg = c.tg.map((n) => st[n]).filter(Boolean);
    if (!tg.length) {
      cam.position.set(0, 2, 8);
      cam.lookAt(0, 1.5, 0);
      return { c, tg };
    }
    const A = tg[0],
      B = tg[1],
      side = c.seed % 2 ? 1 : -1;
    let fov = { xclose: 32, close: 36, mid: 42, full: 48, wide: 54, epic: 60 }[c.size],
      roll = has('dutch') ? 0.17 * side : 0,
      pos,
      look;
    if (has('pov', 'ots') && B) {
      const a = V3(A.head),
        b = V3(B.head),
        d = b.clone().sub(a);
      d.y = 0;
      d.normalize();
      const rt = new T.Vector3(-d.z, 0, d.x);
      fov = 52;
      look = b.clone();
      look.y -= B.R * 0.4;
      if (has('pov')) {
        A.r.root.visible = false;
        pos = a.clone().addScaledVector(d, 0.3);
      } else
        pos = a
          .clone()
          .addScaledVector(d, -A.R * 5)
          .addScaledVector(rt, A.R * (2.3 + Math.max(0, a.y - b.y) * 0.5) * side)
          .add(new T.Vector3(0, A.R * 1.2 + Math.max(0, a.y - b.y) * 0.35, 0));
      if (has('push')) pos.addScaledVector(d, smooth(p) * 0.8);
    } else {
      let V, foc, az;
      const s = c.size;
      if (B) {
        const xs = tg.flatMap((q) => [q.head[0] - q.R * 2, q.head[0] + q.R * 2]),
          top = Math.max(...tg.map((q) => q.pos[1] + q.top)),
          low = Math.min(...tg.map((q) => (s == 'close' || s == 'xclose' ? q.head[1] - q.R * 2.2 : q.pos[1]))),
          w = Math.max(...xs) - Math.min(...xs);
        V = Math.max((w / (W / H)) * 1.06, (top - low) * 1.3) * ({ wide: 1.35, epic: 2 }[s] || 1);
        foc = [
          (Math.max(...xs) + Math.min(...xs)) / 2,
          (top + low) / 2 - V * 0.05,
          tg.reduce((a, q) => a + q.pos[2], 0) / tg.length,
        ];
        az = side * 0.22;
      } else {
        const R = A.R,
          small = !A.r.aA && !A.r.quad && A.r.kind != 'ghost';
        V = {
          xclose: R * 2.7,
          close: R * 4.7,
          mid: small ? R * 7 : Math.max(R * 7.4, A.top * 1.12),
          full: A.top * 1.55,
          wide: Math.max(A.top * 2.3, 6.5),
          epic: Math.max(A.top * 3.6, 13),
        }[s];
        V = Math.max(V, 0.9);
        const yOff = { xclose: 0.08, close: 0.1, mid: 0.14, full: 0, wide: 0, epic: 0 }[s];
        foc = [
          A.head[0],
          s == 'full' || s == 'wide' || s == 'epic' ? A.pos[1] + Math.min(A.top * 0.5, V * 0.5) - V * 0.02 : A.head[1] - V * yOff,
          A.head[2],
        ];
        const y = Math.atan2(Math.sin(A.yaw), Math.cos(A.yaw)),
          f = s == 'xclose' || s == 'close' ? 0.8 : s == 'mid' ? 0.55 : 0.15;
        az = Math.abs(y) > 2.4 ? side * 0.3 : clamp(y * f, -1.15, 1.15) + side * (s == 'xclose' ? 0.16 : 0.3);
      }
      let el = has('high') ? 0.62 : has('top') ? 1.25 : has('low') ? -0.22 : s == 'epic' ? 0.2 : s == 'wide' ? 0.13 : 0.06;
      if (has('side')) az = side * 1.35;
      if (has('behind')) az = (B ? 0 : A.yaw) + PI + side * 0.35;
      if (has('front')) az = B ? 0 : A.yaw;
      const e = smooth(p);
      if (has('push') || !c.mv.length) V *= lerp(1.05, has('push') ? 0.74 : 0.95, e);
      if (has('pull')) V *= lerp(0.8, 1.28, e);
      if (has('orbit')) az += lerp(-0.42, 0.42, e);
      if (has('crash')) V *= lerp(2.1, 0.82, 1 - Math.pow(1 - clamp(ts / 0.38), 3));
      if (has('vertigo')) fov = lerp(26, 82, e);
      if (has('whip')) az += Math.pow(1 - clamp(ts / 0.26), 2) * 1.5 * -side;
      V *= 1 + 0.05 * Math.exp(-ts * 13);
      if (sh.card) foc[1] += V * 0.1;
      let D = V / 2 / Math.tan((fov * PI) / 360);
      foc = V3(foc);
      let ey = el * D;
      if (has('crane')) {
        ey += lerp(-0.05, 0.4, e) * V;
      }
      if (has('drop')) ey += lerp(0.6, 0.02, e) * V;
      const at = (d) => {
        const q = new T.Vector3(
          foc.x + Math.sin(az) * Math.cos(el) * d,
          foc.y + ey * (d / D),
          foc.z + Math.cos(az) * Math.cos(el) * d,
        );
        q.y = Math.max(q.y, 0.4);
        return q;
      };
      pos = at(D);
      const rm = sets[sh.set].g.userData.room;
      if (rm) {
        pos.y = Math.min(pos.y, rm.h - 0.25);
        pos.x = clamp(pos.x, -rm.w / 2 + 0.3, rm.w / 2 - 0.3);
        if (pos.z < -rm.d / 2 + 0.3) pos.z = -rm.d / 2 + 0.3;
      }
      if (c.D === undefined) {
        const dir = pos.clone().sub(foc),
          L = dir.length();
        ray.set(foc, dir.normalize());
        ray.far = L;
        ray.near = A.R;
        const hit = ray.intersectObject(sets[sh.set].g, true)[0];
        c.D = hit ? Math.max(0.35, (hit.distance - 0.25) / L) : 1;
      }
      const d2 = pos.distanceTo(foc) * c.D;
      pos = foc.clone().add(pos.clone().sub(foc).multiplyScalar(c.D));
      if (c.D < 1 || rm) fov = clamp((2 * Math.atan(V / 2 / d2) * 180) / PI, 15, 86);
      look = foc;
    }
    const hh = 0.011 * pos.distanceTo(look);
    pos.x += n1(T0, 1) * hh;
    pos.y += n1(T0, 5) * hh;
    let sk = has('shake') ? 0.6 : 0;
    for (const f of sh.fxs)
      if (f.n == 'shake' && t >= f.at) sk = Math.max(sk, f.auto || f.at ? Math.exp(-(t - f.at) * 3.2) * 1.4 : 0.75);
    cam.fov = fov;
    cam.position.copy(pos);
    cam.lookAt(look);
    cam.rotation.x += Math.sin(T0 * 61) * 0.011 * sk;
    cam.rotation.y += Math.sin(T0 * 73 + 1) * 0.011 * sk;
    cam.rotateZ(roll + Math.sin(T0 * 47) * 0.012 * sk + n1(T0, 9) * 0.004);
    cam.updateProjectionMatrix();
    return { c, tg, look, ts, V: pos.distanceTo(look) * Math.tan((fov * PI) / 360) * 2 };
  }
  function lights(sh, a) {
    const m = MOODS[sh.mood],
      I = !OUTDOOR.includes(sh.set),
      S = sets[sh.set];
    if (curSet != sh.set) {
      if (curSet) scene.remove(sets[curSet].g);
      scene.add(S.g);
      curSet = sh.set;
      curMood = 0;
    }
    if (curMood != sh.mood) {
      for (const k in skies) skies[k].visible = false;
      const sk = (skies[sh.mood] ||= skyDome(m));
      scene.add(sk);
      sk.visible = true;
      scene.environment = env(sh.mood);
      scene.environmentIntensity = 0.5;
      const f = new T.Color(m.sky[1]).lerp(new T.Color(m.sky[0]), 0.45);
      scene.fog = new T.FogExp2(f, m.fog * (I ? 0.5 : 1));
      hemi.color.set(m.hemi[0]);
      hemi.groundColor.set(m.hemi[1]);
      hemi.intensity = m.hemi[2] * 1.25;
      key.color.set(m.key[0]);
      key.intensity = m.key[1];
      rim.color.set(m.rim[0]);
      rim.intensity = m.rim[1];
      S.lights.forEach((l, i) => {
        pts[i].position.set(l[0], l[1], l[2]);
        pts[i].color.set(l[3]);
        pts[i].intensity = l[4] * m.prac * 1.3;
      });
      curMood = sh.mood;
    }
    const c = a.look || new T.Vector3(),
      r = clamp(a.V * 0.75 || 6, 3.5, 17),
      rm = S.g.userData.room,
      hy = rm ? Math.min(rm.h - 0.4, 6) : 9;
    key.target.position.copy(c).setY(1);
    key.position.set(c.x + 3.2, rm ? Math.max(c.y + 2.2, hy) : c.y + 9, c.z + 5.2);
    const sc = key.shadow.camera;
    sc.left = sc.bottom = -r;
    sc.right = sc.top = r;
    sc.near = 0.1;
    sc.far = 40;
    sc.updateProjectionMatrix();
    key.shadow.needsUpdate = true;
    rim.target.position.copy(c);
    rim.position.set(c.x - 4, c.y + 4, c.z - 5);
    fill.position.copy(cam.position);
    fill.target.position.copy(c);
    fill.intensity = m.torch ? 0.12 : 0.42;
    torch.position.copy(cam.position).add(new T.Vector3(0.3, -0.3, 0));
    torch.target.position.copy(c);
    torch.intensity = m.torch ? 16 * Math.max(1, cam.position.distanceTo(c) / 3) : 0;
  }

  // ---------- 2D: grade, particles, overlays, captions ----------
  const LAND = W > H,
    U = Math.min(W, H) / 1080,
    RR = LAND ? W * 0.62 : H,
    fxOn = (sh, n, t) => sh.fxs.find((f) => f.n == n && t >= f.at),
    sr = {},
    part = (n, k) => {
      const id = n + k;
      return (sr[id] ||= Array.from({ length: k }, ((r) => () => [r(), r(), r(), r()])(rng(id))));
    };
  function txt(s, X, Y, z, col, o = {}) {
    x.save();
    x.translate(X, Y);
    x.rotate(o.r || 0);
    x.scale(o.s || 1, o.s || 1);
    x.font = `900 ${z * U}px Montserrat,"Noto Sans Bengali","Noto Sans",sans-serif`;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.lineJoin = 'round';
    x.shadowColor = 'rgba(0,0,0,.55)';
    x.shadowBlur = 14 * U;
    x.shadowOffsetY = 6 * U;
    x.lineWidth = z * 0.24 * U;
    x.strokeStyle = '#000';
    x.strokeText(s, 0, 0);
    x.shadowColor = 'transparent';
    x.fillStyle = col;
    x.fillText(s, 0, 0);
    x.restore();
  }
  function overlay(sh, t, T0, a) {
    const m = MOODS[sh.mood],
      L = (n) => fxOn(sh, n, t);
    let dx = 0;
    x.globalCompositeOperation = 'source-over';
    x.filter = `saturate(${m.sat}) contrast(1.07)`;
    x.drawImage(gl.domElement, 0, 0, W, H);
    x.filter = 'none';
    bx.filter = 'brightness(.72) contrast(2.3) blur(3px)';
    bx.drawImage(gl.domElement, 0, 0, bl.width, bl.height);
    bx.filter = 'none';
    x.globalCompositeOperation = 'screen';
    x.globalAlpha = 0.34;
    x.drawImage(bl, 0, 0, W, H);
    x.globalAlpha = 1;
    x.globalCompositeOperation = 'source-over';
    if (a.c && a.c.mv.includes('whip') && a.ts < 0.22) {
      x.globalAlpha = 0.35;
      for (let i = 1; i < 6; i++) x.drawImage(out, i * 26 * U, 0);
      x.globalAlpha = 1;
    }
    if (m.tint) {
      x.globalAlpha = m.tint[1];
      x.fillStyle = m.tint[0];
      x.fillRect(0, 0, W, H);
      x.globalAlpha = 1;
    }
    const P = (n, k, f) => {
        if (L(n))
          part(n, k).forEach((q, i) => {
            x.globalAlpha = 1;
            f(q, i);
          });
        x.globalAlpha = 1;
      },
      fr = (v) => v - Math.floor(v),
      dot = (X, Y, r, c) => {
        x.fillStyle = c;
        x.beginPath();
        x.arc(X, Y, r * U, 0, 7);
        x.fill();
      };
    P('rain', 170, (q) => {
      x.strokeStyle = 'rgba(190,215,255,.42)';
      x.lineWidth = (1 + q[2] * 2.4) * U;
      const X = q[0] * W * 1.2,
        Y = fr(q[1] + T0 * (1.5 + q[2])) * H * 1.2 - H * 0.1;
      x.beginPath();
      x.moveTo(X, Y);
      x.lineTo(X - 14 * U, Y + (60 + q[2] * 70) * U);
      x.stroke();
    });
    P('snow', 120, (q) => {
      x.globalAlpha = 0.5 + q[2] * 0.5;
      dot(fr(q[0] + Math.sin(T0 * 0.8 + q[3] * 9) * 0.03) * W, fr(q[1] + T0 * (0.07 + q[2] * 0.12)) * H, 3 + q[2] * 9, '#fff');
    });
    P('embers', 60, (q) => {
      x.globalAlpha = 0.9 * Math.abs(Math.sin(T0 * 3 + q[3] * 9));
      dot(fr(q[0] + Math.sin(T0 + q[3] * 9) * 0.05) * W, H - fr(q[1] + T0 * (0.12 + q[2] * 0.2)) * H, 2 + q[2] * 5, '#ff9a3c');
    });
    P('dust', 55, (q) => {
      x.globalAlpha = 0.28 * Math.abs(Math.sin(T0 * 0.8 + q[3] * 9));
      dot(fr(q[0] + T0 * 0.012) * W, fr(q[1] - T0 * 0.015) * H, 2 + q[2] * 5, '#fff3d6');
    });
    P('fireflies', 28, (q) => {
      x.globalAlpha = Math.max(0, Math.sin(T0 * 2 + q[3] * 20));
      x.shadowColor = '#d9ff5c';
      x.shadowBlur = 24 * U;
      dot(
        (q[0] + Math.sin(T0 * 0.7 + q[3] * 9) * 0.06) * W,
        (q[1] * 0.8 + Math.cos(T0 * 0.6 + q[2] * 9) * 0.05) * H,
        5,
        '#eaff9a',
      );
      x.shadowBlur = 0;
    });
    P('bubbles', 30, (q) => {
      x.strokeStyle = 'rgba(255,255,255,.75)';
      x.lineWidth = 3 * U;
      x.beginPath();
      x.arc((q[0] + Math.sin(T0 + q[3] * 9) * 0.03) * W, H - fr(q[1] + T0 * 0.14) * H * 1.1, (8 + q[2] * 26) * U, 0, 7);
      x.stroke();
    });
    P('hearts', 22, (q) => {
      x.globalAlpha = 0.9;
      x.font = `${(40 + q[2] * 60) * U}px Montserrat,sans-serif`;
      x.fillStyle = '#ff3b6b';
      x.fillText('♥', q[0] * W, H - fr(q[1] + T0 * 0.22) * H * 1.1);
    });
    const cf = L('confetti');
    if (cf)
      part('confetti', 130).forEach((q, i) => {
        const s = t - cf.at;
        x.save();
        x.translate((q[0] + Math.sin(s * 3 + q[3] * 9) * 0.03) * W, (-0.15 - q[1] * 0.9 + s * (0.55 + q[2] * 0.4)) * H);
        x.rotate(s * 5 + i);
        x.fillStyle = ['#ff3b5c', '#ffd52e', '#36d399', '#3da9fc', '#b86bff'][i % 5];
        x.fillRect(-11 * U, -6 * U, 22 * U, 12 * U);
        x.restore();
      });
    if (L('smoke'))
      part('smoke', 14).forEach((q) => {
        const X = fr(q[0] + T0 * 0.03 * (q[3] - 0.3)) * W * 1.4 - W * 0.2,
          Y = H * (0.72 + q[1] * 0.3),
          R = (260 + q[2] * 260) * U,
          g = x.createRadialGradient(X, Y, 0, X, Y, R);
        g.addColorStop(0, 'rgba(200,205,225,.2)');
        g.addColorStop(1, 'rgba(200,205,225,0)');
        x.fillStyle = g;
        x.fillRect(X - R, Y - R, R * 2, R * 2);
      });
    if (L('speed')) {
      x.strokeStyle = 'rgba(255,255,255,.55)';
      part('speed' + Math.floor(T0 * 15), 42).forEach((q) => {
        const an = q[0] * PI * 2,
          r0 = RR * (0.36 + q[1] * 0.15);
        x.lineWidth = (2 + q[2] * 7) * U;
        x.beginPath();
        x.moveTo(W / 2 + Math.cos(an) * r0 * 0.7, H * 0.45 + Math.sin(an) * r0);
        x.lineTo(W / 2 + Math.cos(an) * RR * 1.2, H * 0.45 + Math.sin(an) * RR * 1.2);
        x.stroke();
      });
    }
    const vg = x.createRadialGradient(W / 2, H * 0.46, RR * 0.3, W / 2, H * 0.5, RR * (LAND ? 0.98 : 0.68));
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, `rgba(0,0,0,${m.stars || m.torch ? 0.5 : 0.24})`);
    x.fillStyle = vg;
    x.fillRect(0, 0, W, H);
    if (L('red')) {
      const g = x.createRadialGradient(W / 2, H / 2, RR * 0.18, W / 2, H / 2, RR * (LAND ? 0.85 : 0.6)),
        k = 0.35 + 0.25 * Math.sin(T0 * 7.5);
      g.addColorStop(0, 'rgba(255,0,0,0)');
      g.addColorStop(1, `rgba(220,0,10,${k})`);
      x.fillStyle = g;
      x.fillRect(0, 0, W, H);
    }
    if (L('glitch') && Math.sin(T0 * 23) + Math.sin(T0 * 37) > 0.3) {
      const r = part('gl' + Math.floor(T0 * 18), 9);
      for (const q of r) {
        const y = q[0] * H,
          h = 12 + q[1] * 90 * U;
        x.drawImage(out, 0, y, W, h, (q[2] - 0.5) * 130 * U, y, W, h);
      }
      x.globalCompositeOperation = 'screen';
      x.globalAlpha = 0.3;
      x.fillStyle = '#00ffe0';
      x.fillRect(0, r[0][1] * H, W, 26 * U);
      x.fillStyle = '#ff0055';
      x.fillRect(0, r[1][1] * H, W, 18 * U);
      x.globalAlpha = 1;
      x.globalCompositeOperation = 'source-over';
    }
    if (L('vhs')) {
      x.fillStyle = 'rgba(0,0,0,.17)';
      for (let y = 0; y < H; y += 6 * U) x.fillRect(0, y, W, 2 * U);
      txt('● REC', W * 0.2, H * 0.11, 44, '#ff3b3b');
    }
    const li = L('lightning');
    if (li) {
      const s = t - li.at,
        k = s < 0.07 || (s > 0.14 && s < 0.24) ? 0.75 : Math.max(0, 0.4 - (s - 0.24)) * (s > 0.24);
      if (k > 0) {
        x.fillStyle = `rgba(215,228,255,${k})`;
        x.fillRect(0, 0, W, H);
      }
    }
    const ci = L('circle');
    if (ci) {
      const q = a.st[ci.arg] || a.tg[0];
      if (q) {
        const v = V3(q.head).project(cam),
          R = (((q.R * 1.5) / Math.max(0.3, V3(q.head).distanceTo(cam.position)) / Math.tan((cam.fov * PI) / 360)) * H) / 2;
        x.lineWidth = 15 * U;
        x.strokeStyle = '#ff1f2d';
        x.shadowColor = '#000';
        x.shadowBlur = 10 * U;
        x.beginPath();
        x.ellipse(((v.x + 1) / 2) * W, ((1 - v.y) / 2) * H, R * 1.1, R, -0.1, -1.6, -1.6 + clamp((t - ci.at) / 0.3) * 6.5);
        x.stroke();
        x.shadowBlur = 0;
      }
    }
    if (sh.card) {
      const k = clamp(t / 0.16),
        L = sh.card.split('/'),
        z = Math.min(108, 1250 / Math.max(...L.map((s) => s.length)));
      L.forEach((s, i) =>
        txt(s, W / 2, H * 0.13 + i * z * 1.18 * U, z, i % 2 ? '#ffe23d' : '#fff', { s: 1.5 - 0.5 * smooth(k), r: -0.03 }),
      );
    }
    const tx = L('text');
    if (tx) {
      const s = t - tx.at,
        w = tx.arg.replace(/_/g, ' ');
      txt(w, W / 2, H * 0.3, Math.min(190, 1300 / w.length), '#ff2d3d', {
        s: 1 + Math.exp(-s * 12) * 1.5,
        r: -0.05 + Math.sin(T0 * 40) * 0.008,
      });
    }
    const cn = L('count');
    if (cn) {
      const n = +cn.arg || 3,
        d = (sh.d - cn.at) / n,
        s = t - cn.at,
        k = n - Math.floor(s / d);
      if (k > 0) txt(k, W / 2, H * 0.27, 260, '#ffe23d', { s: 1.6 - 0.6 * smooth((s % d) / 0.18) });
    }
    const lk = L('like');
    if (lk) {
      const s = t - lk.at,
        k = smooth(s / 0.25),
        on = s > 0.75,
        y = H * (LAND ? 0.62 : 0.8) + (1 - k) * 300 * U,
        w = 560 * U,
        h = 128 * U;
      x.save();
      x.translate(W / 2, y);
      x.scale(on ? 1 + 0.12 * Math.exp(-(s - 0.75) * 9) : 1, on ? 1 + 0.12 * Math.exp(-(s - 0.75) * 9) : 1);
      x.shadowColor = 'rgba(0,0,0,.5)';
      x.shadowBlur = 20 * U;
      x.fillStyle = on ? '#22c55e' : '#e11d2e';
      x.beginPath();
      x.roundRect(-w / 2, -h / 2, w, h, h / 2);
      x.fill();
      x.restore();
      txt(on ? 'SUBSCRIBED!' : 'SUBSCRIBE', W / 2, y, 58, '#fff');
    }
    const c = chunks.find((c) => T0 >= c.a - 0.03 && T0 < c.end);
    if (c && story.captions !== false) {
      const z = 88,
        s = 1 + 0.22 * Math.exp(-(T0 - c.a + 0.03) * 20),
        lines = [[]];
      for (const w of c.w) {
        if (w.em && lines.at(-1).length) lines.push([]);
        lines.at(-1).push(w);
        if (w.em) lines.push([]);
      }
      const Ls = lines.filter((l) => l.length),
        tint =
          c.who != 'narrator'
            ? { monster: '#ff6b6b', ghost: '#bfe3ff', pet: '#ffd9a0' }[(actors[c.who] || {}).kind] || '#8fe3ff'
            : '#fff';
      Ls.forEach((l, i) => {
        const em = l[0].em,
          str = l.map((w) => (em ? w.t.toUpperCase() : w.t)).join(' '),
          z2 = Math.min(em ? z * 1.22 : z, 1450 / str.length);
        txt(str, W / 2, H * (LAND ? 0.85 : 0.665) + (i - (Ls.length - 1) / 2) * z * 1.22 * U, z2, em ? '#ffe11f' : tint, {
          s: em ? s * 1.04 : s,
          r: em ? -0.02 : 0,
        });
      });
    }
    for (const f of sh.fxs) {
      const s = t - f.at;
      if (s < 0) continue;
      if (f.n == 'flash' && s < 0.4) {
        x.fillStyle = `rgba(255,255,255,${0.95 * Math.exp(-s * 11)})`;
        x.fillRect(0, 0, W, H);
      }
      const k = f.n == 'black' ? 1 : f.n == 'fadein' ? 1 - s / 0.5 : f.n == 'fadeout' ? s / Math.max(0.2, sh.d - f.at - 0.05) : 0;
      if (k > 0) {
        x.fillStyle = `rgba(0,0,0,${clamp(k)})`;
        x.fillRect(0, 0, W, H);
      }
    }
  }
  function frame(T0) {
    let sh = shots[0];
    for (const s of shots) if (T0 >= s.t0 - 1e-6) sh = s;
    const t = T0 - sh.t0;
    let ta = t;
    for (const f of sh.fxs) {
      if (f.n == 'freeze' && t > f.at) ta = Math.min(ta, f.at);
      if (f.n == 'slowmo' && t > f.at) ta = f.at + (t - f.at) * 0.35;
    }
    sets[sh.set] ||= buildSet(sh.set);
    const TA = sh.t0 + ta,
      st = place(sh, ta, TA),
      a = aim(sh, t, st, T0);
    a.st = st;
    lights(sh, a);
    gl.render(scene, cam);
    overlay(sh, t, T0, a);
    return { sh, a, st };
  }
  const blob = (c, q = 0.93) => new Promise((r) => c.toBlob(r, 'image/jpeg', q));
  function inspect(id, { sh, a }) {
    // automatic shot review, so nobody has to eyeball every frame
    const ots = a.c.ang.includes('ots') && a.tg[1] ? 1 : 0,
      tn = a.c.tg[ots],
      q = a.tg && a.tg[ots];
    if (!q || !q.r.root.visible || a.c.ang.includes('pov')) return;
    const h = V3(q.head),
      v = h.clone().project(cam);
    if (Math.abs(v.x) > 0.98 || Math.abs(v.y) > 0.98 || v.z > 1) warn(`shot ${id}: camera target "${tn}" is out of frame`);
    const d = h.sub(cam.position),
      L = d.length();
    ray.set(cam.position, d.normalize());
    ray.near = 0.05;
    ray.far = L - q.R * 1.2;
    if (ray.far > 0) {
      const o = ray.intersectObject(sets[sh.set].g, true)[0];
      if (o) warn(`shot ${id}: "${tn}" is hidden behind scenery; move it or change the camera angle`);
      for (const n in a.st) {
        const e = a.st[n];
        if (n == tn || !e.r.root.visible || (a.c.tg.includes(n) && !ots)) continue;
        const rt = new T.Vector3().crossVectors(d, cam.up).normalize();
        let hit = 0;
        for (const k of [-0.55, 0, 0.55]) {
          ray.set(
            cam.position,
            V3(q.head)
              .addScaledVector(rt, q.R * k)
              .sub(cam.position)
              .normalize(),
          );
          hit += !!ray.intersectObject(e.r.root, true)[0];
        }
        if (hit > 1 - ots * 0) warn(`shot ${id}: "${n}" blocks the view of "${tn}"`);
      }
    }
  }
  if (Q.get('mode') == 'sheet') {
    const list = shots.flatMap((s) => s.cams.map((c, j) => [s, c, s.i + (s.cams.length > 1 ? 'abcdefgh'[j] : '')])),
      per = LAND ? 35 : 32,
      C = LAND ? 5 : 8,
      w = LAND ? 352 : 216,
      h = LAND ? 198 : 384;
    for (let p = 0; p * per < list.length; p++) {
      const L = list.slice(p * per, p * per + per),
        cv = document.createElement('canvas');
      cv.width = C * w;
      cv.height = Math.ceil(L.length / C) * h;
      const g = cv.getContext('2d');
      for (const [i, [s, c, id]] of L.entries()) {
        let tt = lerp(c.at, c.end, 0.62);
        const bk = s.fxs.find((f) => f.n == 'black' && f.at < tt);
        if (bk) tt = Math.max(c.at, bk.at - 0.06);
        const r = frame(s.t0 + tt);
        inspect(id, r);
        const X = (i % C) * w,
          Y = Math.floor(i / C) * h;
        g.drawImage(out, X, Y, w, h);
        const px = g.getImageData(X, Y, w, h).data;
        let sum = 0;
        for (let k = 0; k < px.length; k += 64) sum += px[k] + px[k + 1] + px[k + 2];
        if (sum / (px.length / 64) / 3 < 13 && !s.fxs.some((f) => f.n == 'black'))
          warn(`shot ${id}: nearly black; use a brighter mood`);
        g.fillStyle = '#000';
        g.fillRect(X, Y, 50, 26);
        g.fillStyle = '#ffe11f';
        g.font = '900 18px Montserrat';
        g.fillText(id, X + 6, Y + 19);
      }
      await post('/sheet?' + p, await blob(cv, 0.85));
    }
    await post('/done?sheet', '');
  } else if (Q.get('mode') == 'stills') {
    for (const t of Q.get('t').split(',')) {
      frame(+t);
      out.getContext('2d').getImageData(0, 0, 1, 1);
      await post('/still?' + t, await blob(out));
    }
    await post('/done?stills', '');
  } else {
    const todo = await (await fetch('/todo?' + Q.get('w'))).json();
    for (const i of todo) {
      frame(i / fps);
      await post('/frame?' + i, await blob(out));
    }
    await post('/done?' + Q.get('w'), '');
  }
}
