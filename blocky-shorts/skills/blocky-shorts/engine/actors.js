// Characters: blocky humans, giant monsters, pets. All procedural, all original.
import * as T from 'three';
export const PI = Math.PI,
  clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)),
  lerp = (a, b, k) => a + (b - a) * k;
export const smooth = (x) => {
  x = clamp(x);
  return x * x * (3 - 2 * x);
};
export const hash = (s) => {
  let h = 2166136261;
  for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
};
export const rng = (seed) => {
  let a = hash(seed);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/** CPU rendering swaps physically based materials for a cheap lit one: ~4x faster, nearly the same look */
export const SOFT = new URLSearchParams(location.search).has('soft');
export function Std({ roughness, metalness, ...o }) {
  return SOFT
    ? new T.MeshLambertMaterial(o)
    : new T.MeshStandardMaterial({ ...o, roughness: roughness ?? 0.55, metalness: metalness ?? 0 });
}
const mats = new Map();
export function M(color, o = {}) {
  const k = color + JSON.stringify({ ...o, map: o.map && o.map.uuid });
  if (!mats.has(k)) mats.set(k, new Std({ color, roughness: 0.55, metalness: 0, ...o }));
  return mats.get(k);
}
export const glow = (c, i = 1.6) => M(c, { emissive: c, emissiveIntensity: i });
export function tex(w, h, draw, rep) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  if (rep) {
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.repeat.set(rep[0], rep[1]);
  }
  return t;
}
export const mesh = (g, m, x = 0, y = 0, z = 0, p) => {
  const o = new T.Mesh(g, typeof m === 'object' ? m : M(m));
  o.position.set(x, y, z);
  o.castShadow = o.receiveShadow = true;
  if (p) p.add(o);
  return o;
};
const geos = new Map(),
  G = (k, f) => {
    if (!geos.has(k)) geos.set(k, f());
    return geos.get(k);
  };
export const rbox = (w, h, d, r = 0.06, s = 3) =>
  G(`rb${w},${h},${d},${r}`, () => {
    r = Math.min(r, w / 2, h / 2, d / 2);
    const n = s * 2 + 1,
      g = new T.BoxGeometry(1, 1, 1, n, n, n).toNonIndexed(),
      p = g.attributes.position,
      N = g.attributes.normal,
      U = g.attributes.uv;
    const half = 0.5 / n,
      b = [w / 2 - r, h / 2 - r, d / 2 - r],
      v = new T.Vector3(),
      side = p.count / 6;
    for (let i = 0; i < p.count; i++) {
      const q = [p.getX(i), p.getY(i), p.getZ(i)],
        sg = q.map(Math.sign);
      v.set(...q.map((c, j) => c - sg[j] * half)).normalize();
      const P = [0, 1, 2].map((j) => b[j] * sg[j] + v.getComponent(j) * r);
      p.setXYZ(i, ...P);
      N.setXYZ(i, v.x, v.y, v.z);
      const f = Math.floor(i / side),
        u = P.map((c, j) => c / [w, h, d][j] + 0.5);
      U.setXY(i, f == 0 ? 1 - u[2] : f == 1 ? u[2] : f == 5 ? 1 - u[0] : u[0], f == 2 || f == 3 ? u[2] : u[1]);
    }
    return g;
  });
export const ball = (r = 0.5, a = 24, b = 16) => G(`s${r},${a}`, () => new T.SphereGeometry(r, a, b));
export const cyl = (r1, r2, h, s = 24) => G(`c${r1},${r2},${h},${s}`, () => new T.CylinderGeometry(r1, r2, h, s));
export const cone = (r, h, s = 16) => G(`k${r},${h},${s}`, () => new T.ConeGeometry(r, h, s));
export const cap = (r, h) => G(`p${r},${h}`, () => new T.CapsuleGeometry(r, h, 6, 16));
export const torus = (r, t, arc = PI * 2) => G(`t${r},${t},${arc}`, () => new T.TorusGeometry(r, t, 10, 36, arc));
export const lathe = (k, pts, s = 32) =>
  G(
    'l' + k,
    () =>
      new T.LatheGeometry(
        pts.map((p) => new T.Vector2(...p)),
        s,
      ),
  );
/** merge all static meshes in a group by material: large speed-up for sets */
export function merge(group) {
  group.updateMatrixWorld(true);
  const by = new Map(),
    inv = group.matrixWorld.clone().invert(),
    keep = [];
  group.traverse((o) => {
    if (o.isMesh && !o.userData.live && !o.isInstancedMesh) {
      const k = o.material.uuid + o.castShadow;
      if (!by.has(k)) by.set(k, []);
      by.get(k).push(o);
    }
  });
  for (const list of by.values()) {
    if (list.length < 2) continue;
    const P = [],
      N = [],
      U = [];
    for (const o of list) {
      let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      g.applyMatrix4(inv.clone().multiply(o.matrixWorld));
      P.push(g.attributes.position.array);
      N.push(g.attributes.normal.array);
      U.push(g.attributes.uv.array);
      keep.push(o);
    }
    const cat = (a, n) => {
      const r = new Float32Array(a.reduce((s, x) => s + x.length, 0));
      let i = 0;
      for (const x of a) {
        r.set(x, i);
        i += x.length;
      }
      return new T.BufferAttribute(r, n);
    };
    const g = new T.BufferGeometry();
    g.setAttribute('position', cat(P, 3));
    g.setAttribute('normal', cat(N, 3));
    g.setAttribute('uv', cat(U, 2));
    const m = new T.Mesh(g, list[0].material);
    m.castShadow = list[0].castShadow;
    m.receiveShadow = true;
    group.add(m);
  }
  keep.forEach((o) => o.removeFromParent());
  return group;
}
export const pattern = (kind, a, b, rep = [1, 1]) => {
  const k = `pt${kind}${a}${b}${rep}`;
  return G(k, () =>
    tex(
      256,
      256,
      (c, w, h) => {
        c.fillStyle = a;
        c.fillRect(0, 0, w, h);
        c.fillStyle = c.strokeStyle = b;
        const r = rng(k);
        if (kind == 'stripes') for (let i = 0; i < 4; i++) c.fillRect(i * 64, 0, 32, h);
        if (kind == 'hoops') for (let i = 0; i < 4; i++) c.fillRect(0, i * 64, w, 32);
        if (kind == 'dots')
          for (let i = 0; i < 4; i++)
            for (let j = 0; j < 4; j++) {
              c.beginPath();
              c.arc(32 + i * 64, 32 + j * 64, 13, 0, 7);
              c.fill();
            }
        if (kind == 'check') for (let i = 0; i < 4; i++) for (let j = i % 2; j < 4; j += 2) c.fillRect(i * 64, j * 64, 64, 64);
        if (kind == 'tiles') {
          c.lineWidth = 7;
          for (let i = 0; i <= 2; i++) {
            c.strokeRect(i * 128, -9, 0, 300);
            c.strokeRect(-9, i * 128, 300, 0);
          }
        }
        if (kind == 'brick') {
          c.lineWidth = 7;
          for (let j = 0; j < 4; j++) {
            c.strokeRect(-9, j * 64, 300, 64);
            for (let i = 0; i < 3; i++) c.strokeRect(i * 128 + (j % 2 ? 64 : 0), j * 64, 0, 64);
          }
        }
        if (kind == 'planks') {
          c.lineWidth = 5;
          for (let i = 0; i < 4; i++) {
            c.strokeRect(i * 64, -9, 0, 300);
            c.strokeRect(i * 64, (i * 97) % 256, 64, 0);
          }
          c.globalAlpha = 0.13;
          for (let i = 0; i < 60; i++) c.fillRect(r() * w, r() * h, 2, 30 + r() * 60);
        }
        if (kind == 'flowers')
          for (let i = 0; i < 5; i++) {
            const x = [50, 180, 110, 30, 215][i],
              y = [50, 90, 160, 220, 225][i];
            for (let k = 0; k < 6; k++) {
              c.beginPath();
              c.arc(x + Math.cos(k * 1.047) * 13, y + Math.sin(k * 1.047) * 13, 9, 0, 7);
              c.fill();
            }
            c.fillStyle = '#ffd24a';
            c.beginPath();
            c.arc(x, y, 8, 0, 7);
            c.fill();
            c.fillStyle = b;
          }
        if (kind == 'stars') for (let i = 0; i < 9; i++) star(c, 30 + r() * 200, 30 + r() * 200, 8 + r() * 14);
        if (kind == 'grain')
          for (let i = 0; i < 900; i++) {
            c.globalAlpha = r() * 0.35;
            const s = 2 + r() * 9;
            c.fillRect(r() * w, r() * h, s, s);
          }
      },
      rep,
    ),
  );
};
export function star(c, x, y, r, n = 5) {
  c.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = (i * PI) / n - PI / 2,
      q = i % 2 ? r * 0.45 : r;
    c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  c.closePath();
  c.fill();
}

// ---------- 2D faces for humans / pets ----------
export const EMO = [
  'neutral',
  'happy',
  'grin',
  'laugh',
  'scared',
  'shock',
  'worried',
  'sad',
  'cry',
  'angry',
  'squint',
  'sleep',
  'smug',
  'dizzy',
  'love',
  'evil',
  'blank',
  'pain',
];
function drawFace(c, W, H, emo, blink, talk, look, o) {
  c.clearRect(0, 0, W, H);
  c.lineCap = c.lineJoin = 'round';
  const K = '#17120f',
    ex = [218, 422],
    ey = 226,
    line = (pts, w = 13, col = K) => {
      c.lineWidth = w;
      c.strokeStyle = col;
      c.beginPath();
      pts.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p)));
      c.stroke();
    };
  const arc = (x, y, r, a, b, w = 13) => {
    c.lineWidth = w;
    c.strokeStyle = K;
    c.beginPath();
    c.arc(x, y, r, a, b);
    c.stroke();
  };
  const ell = (x, y, a, b, f, st) => {
    c.beginPath();
    c.ellipse(x, y, a, b, 0, 0, 7);
    if (f) {
      c.fillStyle = f;
      c.fill();
    }
    if (st) {
      c.lineWidth = st;
      c.strokeStyle = K;
      c.stroke();
    }
  };
  const wide = { scared: 1.22, shock: 1.36, worried: 1.05, cry: 1.1 }[emo] || 1,
    pup = { scared: 0.5, shock: 0.36, worried: 0.8 }[emo] || 1;
  if (['happy', 'grin', 'laugh', 'love'].includes(emo))
    for (const x of [150, 490]) {
      const g = c.createRadialGradient(x, 290, 2, x, 290, 42);
      g.addColorStop(0, 'rgba(255,90,90,.45)');
      g.addColorStop(1, 'rgba(255,90,90,0)');
      c.fillStyle = g;
      c.fillRect(x - 50, 240, 100, 100);
    }
  ex.forEach((x, i) => {
    const s = i ? 1 : -1;
    if (emo == 'squint' || emo == 'pain')
      return line(
        [
          [x - s * -34, ey - 30],
          [x - s * 30, ey],
          [x - s * -34, ey + 28],
        ],
        15,
      );
    if (emo == 'dizzy') {
      line(
        [
          [x - 28, ey - 28],
          [x + 28, ey + 28],
        ],
        14,
      );
      return line(
        [
          [x + 28, ey - 28],
          [x - 28, ey + 28],
        ],
        14,
      );
    }
    if (emo == 'laugh') return arc(x, ey + 22, 36, PI * 1.08, PI * 1.92, 15);
    if (emo == 'sleep' || blink) {
      arc(x, ey - 6, 36, PI * 0.12, PI * 0.88, 13);
      if (o.lash)
        for (const k of [-1, 0, 1])
          line(
            [
              [x + k * 22, ey + 26 - Math.abs(k) * 7],
              [x + k * 30, ey + 43 - Math.abs(k) * 8],
            ],
            8,
          );
      return;
    }
    if (emo == 'love') {
      c.fillStyle = '#ff2e55';
      c.beginPath();
      c.moveTo(x, ey + 38);
      c.bezierCurveTo(x - 75, ey - 14, x - 30, ey - 58, x, ey - 18);
      c.bezierCurveTo(x + 30, ey - 58, x + 75, ey - 14, x, ey + 38);
      return c.fill();
    }
    if (emo == 'evil') {
      c.save();
      c.shadowColor = '#ff1a00';
      c.shadowBlur = 30;
      ell(x, ey, 36, 38, '#0a0000');
      ell(x + look * 8, ey, 13, 15, '#ff2a12');
      c.restore();
      return line(
        [
          [x - s * 44, ey - 38],
          [x + s * 42, ey - 62],
        ].map((p) => [p[0], p[1]]),
        17,
      );
    }
    if (emo == 'blank') return ell(x, ey, 34, 44, '#050505');
    const a = 36 * wide,
      b = 46 * wide;
    ell(x, ey, a, b, '#fff', 9);
    c.save();
    c.beginPath();
    c.ellipse(x, ey, a - 3, b - 3, 0, 0, 7);
    c.clip();
    const px = x + look * 13;
    ell(px, ey + 5, 27 * pup, 35 * pup, o.eye);
    ell(px, ey + 6, 17 * pup, 24 * pup, K);
    ell(px - 9 * pup, ey - 9 * pup, 8 * pup, 10 * pup, '#fff');
    if (emo == 'smug' || emo == 'angry') {
      c.fillStyle = o.skin;
      c.fillRect(x - 60, ey - 70, 120, emo == 'smug' ? 62 : 44);
      line(
        [
          [x - 50, ey - (emo == 'smug' ? 8 : 26)],
          [x + 50, ey - (emo == 'smug' ? 8 : 26)],
        ],
        11,
      );
    }
    c.restore();
    c.lineWidth = 15;
    c.strokeStyle = K;
    c.beginPath();
    c.ellipse(x, ey, a, b, 0, PI * 1.12, PI * 1.88);
    c.stroke();
    if (o.lash) {
      line(
        [
          [x + s * a * 0.8, ey - b * 0.55],
          [x + s * (a + 20), ey - b * 0.85],
        ],
        9,
      );
      line(
        [
          [x + s * a * 0.95, ey - b * 0.3],
          [x + s * (a + 24), ey - b * 0.42],
        ],
        8,
      );
    }
    const by = ey - b - 24,
      t = { scared: 16, shock: 6, worried: 20, sad: 20, cry: 20, angry: -24, smug: i ? 8 : -16 }[emo] || 0; // + = inner end up
    line(
      [
        [x - s * 32, by - t],
        [x + s * 34, by + t * 0.6],
      ],
      12,
      o.brow,
    );
    if (emo == 'cry') {
      c.fillStyle = '#7fd4ff';
      c.globalAlpha = 0.9;
      c.fillRect(x - 13, ey + b - 4, 26, 190);
      c.globalAlpha = 1;
    }
  });
  const mx = 320,
    my = 382,
    open = talk;
  const teeth = (x, y, w, h) => {
    c.fillStyle = '#fff';
    c.fillRect(x - w, y - h, w * 2, h * 2);
    c.lineWidth = 6;
    c.strokeStyle = K;
    for (let k = -2; k <= 2; k++)
      line(
        [
          [x + k * w * 0.4, y - h],
          [x + k * w * 0.4, y + h],
        ],
        6,
      );
    line(
      [
        [x - w, y],
        [x + w, y],
      ],
      6,
    );
  };
  const mouth = (w, up, lo, f = '#5a0f16') => {
    c.beginPath();
    c.moveTo(mx - w, my);
    c.quadraticCurveTo(mx, my + up, mx + w, my);
    c.quadraticCurveTo(mx, my + lo, mx - w, my);
    c.closePath();
    c.fillStyle = f;
    c.fill();
    c.lineWidth = 11;
    c.strokeStyle = K;
    c.stroke();
  };
  if (emo == 'shock') return ell(mx, my + 14, 32 + open * 12, 44 + open * 22, '#5a0f16', 11);
  if (emo == 'squint' || emo == 'pain' || (emo == 'angry' && !open)) {
    c.save();
    c.beginPath();
    c.roundRect(mx - 72, my - 26, 144, 56, 24);
    c.fillStyle = '#fff';
    c.fill();
    c.clip();
    teeth(mx, my + 2, 72, 30);
    c.restore();
    c.beginPath();
    c.roundRect(mx - 72, my - 26, 144, 56, 24);
    c.lineWidth = 11;
    c.strokeStyle = K;
    return c.stroke();
  }
  if (emo == 'evil') {
    c.save();
    c.beginPath();
    c.moveTo(150, 320);
    c.quadraticCurveTo(320, 420, 490, 320);
    c.quadraticCurveTo(320, 520 + open * 40, 150, 320);
    c.fillStyle = '#300';
    c.fill();
    c.lineWidth = 9;
    c.strokeStyle = K;
    c.stroke();
    c.clip();
    c.fillStyle = '#fff';
    for (let k = 0; k < 9; k++) {
      const x = 168 + k * 34,
        y = 322 + 46 * (1 - ((k - 4) / 4.6) ** 2);
      c.beginPath();
      c.moveTo(x, y - 14);
      c.lineTo(x + 34, y - 14);
      c.lineTo(x + 17, y + 34);
      c.fill();
    }
    return c.restore();
  }
  if (['grin', 'laugh', 'love'].includes(emo) || (emo == 'happy' && open)) {
    mouth(74, 6, 100 + open * 40);
    c.save();
    c.clip();
    c.fillStyle = '#fff';
    c.fillRect(mx - 80, my - 12, 160, 30);
    c.fillStyle = '#ff6b7a';
    c.beginPath();
    c.ellipse(mx, my + 62, 40, 24, 0, 0, 7);
    c.fill();
    return c.restore();
  }
  if (open > 0.12)
    return ['sad', 'cry', 'scared', 'worried'].includes(emo) ? mouth(44, -40, 34 + open * 40) : mouth(40, -14, 30 + open * 62);
  if (emo == 'happy') return arc(mx, my - 40, 62, PI * 0.18, PI * 0.82, 14);
  if (emo == 'smug')
    return line(
      [
        [mx - 40, my + 8],
        [mx + 6, my + 12],
        [mx + 54, my - 16],
      ],
      14,
    );
  if (emo == 'scared' || emo == 'worried')
    return line(
      [0, 1, 2, 3, 4, 5, 6].map((k) => [mx - 54 + k * 18, my + (k % 2 ? -9 : 9)]),
      12,
    );
  if (emo == 'sad' || emo == 'cry') return arc(mx, my + 48, 48, PI * 1.2, PI * 1.8, 14);
  if (emo == 'sleep') return ell(mx, my, 13, 11, '#5a0f16', 8);
  line(
    [
      [mx - 32, my],
      [mx + 32, my],
    ],
    13,
  );
}
function faceMesh(geo, o) {
  const m = new Std({ transparent: true, roughness: 0.6, alphaTest: 0.02 }),
    cache = new Map(),
    me = new T.Mesh(geo, m);
  me.receiveShadow = true;
  const set = (emo, blink, talk, look) => {
    talk = Math.round(clamp(talk) * 3) / 3;
    look = Math.round(clamp(look, -1, 1) * 2) / 2;
    const k = [emo, blink, talk, look].join();
    if (!cache.has(k))
      cache.set(
        k,
        tex(640, 512, (c, w, h) => drawFace(c, w, h, emo, blink, talk, look, o)),
      );
    if (m.map !== cache.get(k)) {
      m.map = cache.get(k);
      m.emissiveMap = m.map;
      m.emissive.set(emo == 'evil' ? '#ffffff' : '#000000');
      m.needsUpdate = true;
    }
  };
  set('neutral', false, 0, 0);
  return { me, set };
}

const SKIN = {
  light: '#f3c49a',
  tan: '#e0a070',
  brown: '#a86b42',
  dark: '#6b4028',
  pale: '#f7dcc4',
  yellow: '#f5cd30',
  blue: '#7fb2e8',
  green: '#8fce7a',
  gray: '#9aa3ad',
  white: '#f1f1f4',
};
const shade = (c, k) => '#' + new T.Color(c).multiplyScalar(k).getHexString();
function hair(style, col, g, under) {
  if (under && ['spiky', 'messy', 'afro', 'mohawk'].includes(style)) style = 'short';
  const m = M(col, { roughness: 0.72 }),
    d = M(shade(col, 0.8), { roughness: 0.75 }),
    r = rng(style + col);
  const e = (x, y, z, a, b, c, rz = 0, rx = 0, mm = m) => {
    const o = mesh(ball(1, 14, 10), mm, x, y, z, g);
    o.scale.set(a, b, c);
    o.rotation.set(rx, 0, rz);
    return o;
  };
  const k = (x, y, z, rad, h, rz, rx, mm = m) => {
    const o = mesh(cone(rad, h, 7), mm, x, y, z, g);
    o.rotation.set(rx, 0, rz);
  };
  const shell = (len, w = 0.4, gap = 1.05) => {
    const o = mesh(
      new T.CylinderGeometry(w, w * 1.06, len, 24, 1, true, gap, PI * 2 - gap * 2),
      new Std({ color: col, roughness: 0.5, side: T.DoubleSide }),
      0,
      0.12 - len / 2,
      0,
      g,
    );
    return o;
  };
  const crown = () => {
    const o = mesh(new T.SphereGeometry(0.415, 26, 14, 0, PI * 2, 0, PI * 0.52), m, 0, 0.12, 0, g);
    o.scale.set(1, 0.78, 1);
  };
  if (style == 'bald') return;
  if (style != 'mohawk') crown();
  const fringe = (n = 6, l = 0.13) => {
    for (let i = 0; i < n; i++) {
      const a = lerp(-0.95, 0.95, i / (n - 1));
      const o = e(0, 0, 0, 0.125, l * 1.5, 0.055, 0, 0, i % 2 ? d : m);
      o.position.set(Math.sin(a) * 0.355, 0.285 - (i % 2) * 0.03 - Math.abs(a) * 0.04, Math.cos(a) * 0.35);
      o.rotation.set(-0.12, a, a * 0.22 + (i % 2 ? 0.16 : -0.1), 'YXZ');
    }
  };
  if (style == 'short') {
    shell(0.24);
    fringe(6, 0.1);
  } else if (style == 'spiky') {
    shell(0.26);
    fringe(6, 0.1);
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4,
        q = Math.sqrt(i / 26) * 0.34;
      k(Math.cos(a) * q, 0.43 - q * 0.55, Math.sin(a) * q, 0.13, 0.36, -Math.cos(a) * q * 3, Math.sin(a) * q * 3, i % 3 ? m : d);
    }
  } else if (style == 'messy') {
    shell(0.3);
    fringe(7, 0.15);
    for (let i = 0; i < 24; i++) {
      const a = i * 2.4,
        q = Math.sqrt(i / 24) * 0.36;
      e(Math.cos(a) * q, 0.4 - q * 0.5, Math.sin(a) * q, 0.17, 0.085, 0.1, r() * 2 - 1, r() - 0.5, i % 3 ? m : d);
    }
  } else if (style == 'afro') {
    for (let i = 0; i < 46; i++) {
      const y = 1 - i / 34,
        a = i * 2.4,
        q = Math.sqrt(Math.max(0, 1 - y * y)),
        z = Math.sin(a) * q;
      if (z > 0.55 && y < 0.45) continue;
      e(Math.cos(a) * q * 0.42, 0.18 + y * 0.36, z * 0.42, 0.2, 0.2, 0.2, 0, 0, i % 3 ? m : d);
    }
  } else if (style == 'mohawk') {
    for (let i = 0; i < 8; i++) k(0, 0.42 - Math.abs(i - 3) * 0.035, 0.28 - i * 0.09, 0.13, 0.5, 0, 0.5 - i * 0.2, i % 2 ? m : d);
  } else {
    // long families
    const L = style == 'bob' ? 0.52 : 1.05;
    if (['long', 'bob'].includes(style)) {
      shell(L * 0.86, 0.42, 0.92);
      for (const s of [-1, 1]) {
        const o = mesh(cap(0.085, L * 0.8), m, s * 0.36, 0.02 - L * 0.38, 0.2, g);
        o.rotation.z = s * 0.04;
        e(s * 0.3, -0.25 * L, -0.3, 0.16, L * 0.55, 0.14, 0, 0, d);
      }
      if (style == 'long') for (let i = -2; i <= 2; i++) e(i * 0.16, -0.72, -0.36, 0.13, 0.36, 0.1, i * 0.06, 0, i % 2 ? d : m);
    } else shell(0.36);
    const p = (x, y, z, s) => e(x, y, z, 0.15 * s, 0.2 * s, 0.15 * s);
    if (style == 'pigtails')
      for (const s of [-1, 1]) {
        mesh(torus(0.07, 0.035), '#ff4b6e', s * 0.43, 0.16, -0.05, g).rotation.y = PI / 2;
        p(s * 0.53, 0.06, -0.05, 1);
        p(s * 0.58, -0.18, -0.05, 1.05);
        p(s * 0.58, -0.42, -0.05, 0.75);
      }
    if (style == 'buns') for (const s of [-1, 1]) e(s * 0.3, 0.46, -0.02, 0.19, 0.19, 0.19);
    if (style == 'pony') {
      mesh(torus(0.08, 0.04), '#ff4b6e', 0, 0.3, -0.4, g);
      p(0, 0.24, -0.52, 1.1);
      p(0, -0.05, -0.6, 1.2);
      p(0, -0.38, -0.58, 0.95);
    }
    fringe(7, 0.13);
  }
}
function hat(kind, col, g, S = 1) {
  const h = new T.Group();
  g.add(h);
  h.scale.setScalar(S);
  const c = col || '#d62b2b',
    add = (geo, m, x, y, z) => mesh(geo, m, x, y, z, h);
  if (kind == 'cap') {
    const d = add(new T.SphereGeometry(0.44, 24, 12, 0, PI * 2, 0, PI / 2), c, 0, 0.14, 0);
    d.scale.y = 0.8;
    const b = add(cyl(0.3, 0.3, 0.04), c, 0, 0.16, 0.4);
    b.scale.z = 0.9;
  }
  if (kind == 'beanie') {
    const d = add(new T.SphereGeometry(0.45, 24, 12, 0, PI * 2, 0, PI / 2), c, 0, 0.1, 0);
    add(torus(0.42, 0.07), shade(c, 0.75), 0, 0.13, 0).rotation.x = PI / 2;
    add(ball(0.1), '#fff', 0, 0.58, 0);
  }
  if (kind == 'nightcap') {
    const m = M('#ffffff', { map: pattern('hoops', '#f6efe4', c, [1, 1]), roughness: 0.8 });
    add(torus(0.42, 0.1), shade(c, 0.7), 0, 0.16, 0).rotation.x = PI / 2;
    let x = 0,
      y = 0.2;
    for (let i = 0; i < 7; i++) {
      const q = add(cyl(0.42 - i * 0.058 - 0.05, 0.42 - i * 0.058, 0.2), m, x, y + 0.06, -i * 0.015);
      q.rotation.z = -i * 0.2;
      x += Math.sin(i * 0.24) * 0.19;
      y += Math.cos(i * 0.24) * 0.15;
    }
    add(ball(0.11), '#fff', x + 0.08, y - 0.02, -0.1);
  }
  if (kind == 'tophat') {
    add(cyl(0.62, 0.62, 0.05), '#17161c', 0, 0.3, 0);
    add(cyl(0.38, 0.36, 0.62), '#17161c', 0, 0.6, 0);
    add(cyl(0.385, 0.38, 0.12), c, 0, 0.38, 0);
  }
  if (kind == 'crown') {
    const m = M('#ffc928', { metalness: 0.7, roughness: 0.25 });
    add(
      new T.CylinderGeometry(0.38, 0.36, 0.16, 24, 1, true),
      new Std({ color: '#ffc928', metalness: 0.7, roughness: 0.25, side: 2 }),
      0,
      0.42,
      0,
    );
    for (let i = 0; i < 7; i++) {
      const a = i * 0.8976;
      add(cone(0.09, 0.22, 5), m, Math.sin(a) * 0.36, 0.58, Math.cos(a) * 0.36);
      add(ball(0.035), glow('#ff3b5c', 0.5), Math.sin(a) * 0.385, 0.43, Math.cos(a) * 0.385);
    }
  }
  if (kind == 'horns')
    for (const s of [-1, 1]) {
      const o = add(cone(0.1, 0.46), M('#2a1b1b'), s * 0.28, 0.5, 0);
      o.rotation.z = -s * 0.45;
    }
  if (kind == 'party') {
    add(cone(0.24, 0.55), M('#fff', { map: pattern('dots', c, '#ffffff', [2, 1]) }), 0, 0.62, 0);
    add(ball(0.07), '#ffe14a', 0, 0.92, 0);
  }
  if (kind == 'halo') {
    const o = add(torus(0.28, 0.035), glow('#ffe58a', 1.6), 0, 0.72, 0);
    o.rotation.x = PI / 2;
  }
  if (kind == 'santa') {
    add(torus(0.4, 0.09), '#fff', 0, 0.16, 0).rotation.x = PI / 2;
    add(cone(0.4, 0.75), '#d3202a', 0.06, 0.5, -0.04).rotation.z = -0.2;
    add(ball(0.11), '#fff', 0.16, 0.88, -0.04);
  }
  if (kind == 'antenna') {
    add(cyl(0.02, 0.02, 0.35), '#555', 0, 0.5, 0);
    add(ball(0.07), glow(col || '#ff3344', 2), 0, 0.7, 0);
  }
  if (kind == 'foam') {
    const r = rng('foam'),
      m = M('#fdfdff', { roughness: 0.35 });
    for (let i = 0; i < 60; i++) {
      const y = r(),
        a = r() * 7,
        q = Math.sqrt(1 - y * y) * 0.42;
      const s = 0.07 + r() * 0.13;
      if (Math.sin(a) * q > 0.3 && y < 0.3) continue;
      add(ball(1, 12, 8), m, Math.cos(a) * q, 0.1 + y * 0.52, Math.sin(a) * q).scale.setScalar(s);
    }
  }
  if (kind == 'bow')
    for (const s of [-1, 1]) {
      const o = add(cone(0.13, 0.22, 8), c, s * 0.12 + 0.2, 0.42, 0.16);
      o.rotation.z = (s * PI) / 2;
    }
  if (kind == 'hood') {
    const o = add(
      new T.SphereGeometry(0.53, 24, 16, PI * 0.82, PI * 1.36),
      new Std({ color: c, side: 2, roughness: 0.85 }),
      0,
      0.05,
      -0.03,
    );
    o.rotation.y = 0;
  }
}
const eyeCol = ['#3b6fd1', '#5a3a1e', '#2f8f4e', '#7a4bc4', '#1f8a93'];
const pick = (a, r) => a[Math.floor(r() * a.length)];

function human(kind, o, name) {
  const r = rng(name),
    girl = ['girl', 'woman', 'doll'].includes(kind),
    adult = ['man', 'woman'].includes(kind);
  const skin =
    SKIN[o.skin] ||
    o.skin ||
    (kind == 'robot'
      ? '#a9b8c6'
      : kind == 'zombie'
        ? '#7fa864'
        : kind == 'doll'
          ? '#f3e6dc'
          : pick([SKIN.light, SKIN.tan, SKIN.brown, SKIN.pale], r));
  const [hs, hc] = (o.hair || '').split('#'),
    hs2 =
      hs ||
      (kind == 'robot' ? 'bald' : girl ? pick(['long', 'pigtails', 'bob', 'pony'], r) : pick(['short', 'messy', 'spiky'], r));
  const hcol = hc ? '#' + hc : pick(['#3a2216', '#17130f', '#b5651d', '#e8b84a', '#7a2f16'], r),
    [sp, sc] = (o.shirt || '').includes('#') ? o.shirt.split('#') : [o.shirt || '', ''];
  const shirt = sc ? '#' + sc.split('+')[0] : pick(['#d63031', '#0984e3', '#00a878', '#f0932b', '#8e44ad'], r),
    pants = o.pants || pick(['#23304f', '#2b2b30', '#5b4636'], r);
  const root = new T.Group(),
    hips = new T.Group();
  root.add(hips);
  const sm = M(skin, { roughness: 0.5, ...(kind == 'robot' ? { metalness: 0.6, roughness: 0.3 } : {}) });
  const PT = ['stripes', 'hoops', 'dots', 'check', 'stars'].includes(sp),
    cl = PT
      ? M('#ffffff', { map: pattern(sp, shirt, sc.includes('+') ? '#' + sc.split('+')[1] : '#ffffff', [1, 1]), roughness: 0.8 })
      : M(shirt, { roughness: 0.78 }),
    pm = M(pants, { roughness: 0.8 });
  const spine = new T.Group();
  spine.position.y = 1;
  hips.add(spine);
  mesh(rbox(1, 1.02, 0.52, 0.09), cl, 0, 0.5, 0, spine);
  mesh(rbox(1.02, 0.13, 0.54, 0.05), M(shade(pants, 0.7)), 0, 0.03, 0, spine);
  if (sp == 'suit') {
    mesh(rbox(0.26, 0.8, 0.06, 0.02), '#f4f4f4', 0, 0.58, 0.25, spine);
    mesh(rbox(0.09, 0.5, 0.05, 0.02), '#c1121f', 0, 0.62, 0.285, spine);
  }
  if (sp == 'hoodie') {
    mesh(torus(0.27, 0.1), shade(shirt, 0.82), 0, 1.0, -0.04, spine).rotation.x = PI / 2;
    mesh(rbox(0.56, 0.28, 0.05, 0.03), shade(shirt, 0.82), 0, 0.26, 0.26, spine);
    for (const s of [-1, 1]) mesh(cap(0.014, 0.2), '#fff', s * 0.1, 0.82, 0.275, spine);
  }
  if (sp == 'overall') {
    mesh(rbox(0.62, 0.5, 0.05, 0.03), pm, 0, 0.32, 0.26, spine);
    for (const s of [-1, 1]) mesh(rbox(0.12, 0.55, 0.05, 0.02), pm, s * 0.24, 0.76, 0.26, spine);
  }
  if (o.logo || (!sp && !girl)) {
    const L = o.logo || pick(['★', '⚡', '♥'], r);
    mesh(
      new T.PlaneGeometry(0.5, 0.5),
      new Std({
        transparent: true,
        roughness: 0.8,
        map: tex(128, 128, (c) => {
          c.font = '900 92px Montserrat,sans-serif';
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.fillStyle = o.logo ? '#fff' : 'rgba(255,255,255,.92)';
          c.fillText(L, 64, 70);
        }),
      }),
      0,
      0.55,
      0.268,
      spine,
    ).castShadow = false;
  }
  if (girl && o.skirt != 'none') {
    mesh(
      lathe('skirt', [
        [0.4, 0.12],
        [0.52, 0],
        [0.74, -0.42],
        [0.72, -0.45],
        [0.5, -0.4],
      ]),
      new Std({ color: o.skirt || pants, roughness: 0.8, side: 2 }),
      0,
      0.02,
      0,
      spine,
    ).scale.z = 0.72;
  }
  if (o.bag) {
    mesh(rbox(0.72, 0.8, 0.3, 0.12), o.bag, 0, 0.52, -0.42, spine);
    mesh(rbox(0.5, 0.3, 0.1, 0.05), shade(o.bag, 0.8), 0, 0.35, -0.6, spine);
    for (const s of [-1, 1]) mesh(rbox(0.1, 0.9, 0.56, 0.04), shade(o.bag, 0.7), s * 0.3, 0.55, 0, spine);
  }
  if (o.cape) {
    const c = mesh(rbox(1.05, 1.5, 0.05, 0.02), o.cape, 0, 0.3, -0.36, spine);
    c.rotation.x = 0.12;
  }
  const head = new T.Group();
  head.position.y = 1.02;
  spine.add(head);
  const H = new T.Group();
  H.position.y = 0.34;
  head.add(H);
  mesh(
    lathe(
      'head',
      [
        [0, -0.34],
        [0.2, -0.34],
        [0.29, -0.31],
        [0.345, -0.25],
        [0.36, -0.17],
        [0.36, 0.17],
        [0.345, 0.25],
        [0.29, 0.31],
        [0.2, 0.34],
        [0, 0.34],
      ],
      36,
    ),
    sm,
    0,
    0,
    0,
    H,
  );
  mesh(cyl(0.16, 0.18, 0.12), sm, 0, -0.36, 0, H);
  const face = faceMesh(
    G('face', () => new T.CylinderGeometry(0.364, 0.364, 0.54, 28, 1, true, -1.02, 2.04)),
    { skin, eye: o.eyes || pick(eyeCol, r), brow: shade(hcol, 0.7), lash: girl },
  );
  H.add(face.me);
  hair(hs2, hcol, H, /^(cap|beanie|hood|santa|foam|nightcap|tophat)/.test(o.hat || ''));
  if (o.hat) {
    const [hk, hc2] = o.hat.split('#');
    hat(hk, hc2 && '#' + hc2, H);
  }
  if (kind == 'robot' && !o.hat) hat('antenna', '#ff3344', H);
  if (o.glasses) for (const s of [-1, 1]) mesh(torus(0.105, 0.02), '#15151a', s * 0.125, 0.04, 0.365, H).rotation.y = s * 0.33;
  const limb = (x, y, w, h, m, foot) => {
    const p = new T.Group();
    p.position.set(x, y, 0);
    mesh(rbox(w, h * 0.56, 0.47, 0.08), m, 0, -h * 0.26, 0, p);
    if (foot) {
      mesh(rbox(w, h * 0.3, 0.47, 0.06), m, 0, -h * 0.66, 0, p);
      mesh(rbox(w + 0.04, h * 0.22, 0.56, 0.07), foot, 0, -h * 0.89, 0.04, p);
    } else mesh(rbox(w * 0.99, h * 0.52, 0.465, 0.1), sm, 0, -h * 0.74, 0, p);
    const hand = new T.Group();
    hand.position.set(0, -h * 0.93, 0.1);
    p.add(hand);
    return [p, hand];
  };
  const [aA, hA] = limb(-0.755, 0.93, 0.47, 1.02, cl),
    [aB, hB] = limb(0.755, 0.93, 0.47, 1.02, cl),
    [lA] = limb(-0.255, 1, 0.475, 1, girl && !o.pants ? sm : pm, o.shoes || '#e9e9ee'),
    [lB] = limb(0.255, 1, 0.475, 1, girl && !o.pants ? sm : pm, o.shoes || '#e9e9ee');
  spine.add(aA, aB);
  hips.add(lA, lB);
  const base = adult ? 1.18 : 1;
  root.userData.base = base;
  return {
    root,
    hips,
    spine,
    head,
    aA,
    aB,
    lA,
    lB,
    hand: hB,
    face: (s) => face.set(s.emo, s.blink, s.talk, s.look),
    hc: 0.34,
    headY: 2.36,
    headR: 0.5,
    width: 2,
    base,
    kind: 'human',
  };
}

// ---------- 3D monsters ----------
const MON = {
  grin: {
    skin: '#e9e4d4',
    outfit: 'suit',
    c1: '#4a2a7a',
    hat: 'tophat#19c2a0',
    a: 0.56,
    b: 0.8,
    c: 0.54,
    eyes: 'ring',
    mw: 0.46,
    teeth: 9,
  },
  stalker: { skin: '#cfc9b4', a: 0.4, b: 0.62, c: 0.42, eyes: 'yellow', mw: 0.3, teeth: 10, thin: 0.62, long: 1.35 },
  shadow: { skin: '#0b0a10', a: 0.5, b: 0.66, c: 0.48, eyes: 'glow', mw: 0.4, teeth: 9, thin: 0.75, long: 1.2 },
  teddy: { skin: '#8a5a34', a: 0.74, b: 0.66, c: 0.62, eyes: 'button', mw: 0.5, teeth: 9, ears: 1, fat: 1.7, long: 0.72 },
  blob: {
    skin: '#ff6f61',
    c1: '#ffd166',
    hat: 'horns',
    a: 1.12,
    b: 0.9,
    c: 0.95,
    eyes: 'ring',
    mw: 0.75,
    teeth: 9,
    blob: 1,
    long: 0.6,
  },
  clown: {
    skin: '#f6f1ee',
    outfit: 'dots',
    c1: '#f4b400',
    a: 0.56,
    b: 0.72,
    c: 0.54,
    eyes: 'ring',
    mw: 0.48,
    teeth: 9,
    nose: '#e01e37',
    tufts: '#e8541e',
  },
};
const MEMO = {
  // open, curve, lid(0 wide..1 shut), brow tilt, pupil
  neutral: [0.0, 0.25, 0.25, 0, 1],
  happy: [0.12, 1, 0.15, 0.1, 1.1],
  grin: [0.32, 1.1, 0.1, -0.25, 0.8],
  laugh: [0.8, 1, 0.55, 0.1, 1],
  evil: [0.42, 1.25, 0.28, -0.6, 0.6],
  angry: [0.5, -0.35, 0.3, -0.7, 0.6],
  roar: [1.35, 0.15, 0.05, -0.6, 0.4],
  shock: [0.75, -0.2, 0, 0.5, 0.4],
  scared: [0.3, -0.5, 0, 0.6, 0.4],
  sad: [0.05, -0.8, 0.4, 0.6, 1.1],
  cry: [0.3, -0.9, 0.45, 0.7, 1.1],
  smug: [0.05, 0.8, 0.5, -0.1, 0.9],
  sleep: [0.12, 0.1, 1, 0, 1],
  blank: [0, 0, 0, 0, 0.25],
  worried: [0.1, -0.5, 0.1, 0.5, 0.8],
  squint: [0.2, 0.4, 0.8, -0.3, 0.8],
  love: [0.3, 1, 0.1, 0.2, 1.7],
  dizzy: [0.4, -0.2, 0.5, 0.3, 0.5],
  pain: [0.4, -0.6, 0.8, 0.4, 0.5],
};
function monster(type, o) {
  const P = { ...MON.grin, ...(type == 'grin' ? {} : { outfit: 0, hat: 0 }), ...(MON[type] || {}) },
    skin = o.skin || P.skin,
    thin = P.thin || 1,
    L = P.long || 1,
    fat = P.fat || 1,
    glowy = P.eyes == 'glow';
  const [ok, oc] = o.outfit ? o.outfit.split('#') : [P.outfit, ''],
    c1 = oc ? '#' + oc : P.c1 || '#7a1020',
    sm = M(skin, { roughness: glowy ? 0.95 : 0.45 });
  const cl =
    ok == 'stripes'
      ? M('#ffffff', { map: pattern('stripes', '#f3ece0', c1, [2, 1]), roughness: 0.8 })
      : ok == 'dots'
        ? M('#ffffff', { map: pattern('dots', c1, '#d1263a', [2, 2]), roughness: 0.8 })
        : ok == 'suit'
          ? M(c1, { roughness: 0.7 })
          : ok == 'plain'
            ? M(c1, { roughness: 0.8 })
            : sm;
  const root = new T.Group(),
    hips = new T.Group(),
    spine = new T.Group();
  root.add(hips);
  hips.add(spine);
  const legH = P.blob ? 0.5 : 1.9 * L;
  spine.position.y = legH;
  const torsoH = P.blob ? 0 : 1.6 * (L > 1 ? 1.1 : 1);
  if (!P.blob) {
    mesh(
      lathe('mt' + fat, [
        [0, -0.1],
        [0.36 * fat, -0.06],
        [0.44 * fat, 0.3],
        [0.46 * fat, 0.9],
        [0.38 * fat, 1.4],
        [0.16, 1.62],
        [0, 1.64],
      ]),
      cl,
      0,
      0,
      0,
      spine,
    ).scale.set(thin, torsoH / 1.6, thin * 0.78);
    mesh(cyl(0.13, 0.17, 0.34), sm, 0, torsoH + 0.06, 0, spine);
    if (ok == 'stripes' || ok == 'suit' || ok == 'dots') {
      for (let i = 0; i < 4; i++) mesh(ball(0.05), '#ffcf3d', 0, 0.35 + i * 0.3, 0.36 * (i == 0 ? 0.95 : 1), spine);
      mesh(torus(0.24, 0.1), ok == 'suit' ? shade(c1, 0.6) : c1, 0, torsoH - 0.04, 0, spine).rotation.x = PI / 2;
      if (ok == 'suit')
        for (const s of [-1, 1])
          mesh(cone(0.13, 0.3, 8), M('#19c2a0'), s * 0.16, torsoH - 0.12, 0.3, spine).rotation.z = (s * PI) / 2;
    }
    if (P.ears) {
      const t = mesh(ball(0.5), shade(skin, 1.45), 0, 0.7, 0.3 * fat, spine);
      t.scale.set(1, 1.1, 0.5);
    }
  }
  const head = new T.Group();
  head.position.set(0, P.blob ? 0.15 : torsoH + 0.16, 0.04);
  spine.add(head);
  const H = new T.Group(),
    { a, b, c } = P;
  H.position.y = b * 0.92;
  head.add(H);
  const Z = (x, y) => c * Math.sqrt(Math.max(0.02, 1 - (x / a) ** 2 - (y / b) ** 2));
  const sk = mesh(ball(1, 40, 28), sm, 0, 0, 0, H);
  sk.scale.set(a, b, c);
  if (P.ears)
    for (const s of [-1, 1]) {
      mesh(ball(0.26), sm, s * a * 0.78, b * 0.78, 0, H).scale.z = 0.55;
      mesh(ball(0.16), shade(skin, 1.45), s * a * 0.78, b * 0.78, 0.1, H).scale.z = 0.5;
    }
  else if (!P.blob && !glowy) for (const s of [-1, 1]) mesh(ball(0.13), sm, s * a * 0.98, -0.02, 0, H).scale.set(0.5, 1.2, 0.8);
  if (P.nose) mesh(ball(0.13), M(P.nose, { roughness: 0.2 }), 0, -0.02, c + 0.04, H);
  else if (!glowy && !P.blob) {
    const n = mesh(cap(0.05, 0.13), sm, 0, -0.03, c + 0.02, H);
    n.rotation.x = -0.25;
  }
  if (P.tufts)
    for (const s of [-1, 1])
      for (let i = 0; i < 7; i++)
        mesh(ball(0.16), P.tufts, s * (a + 0.02 + (i % 3) * 0.07), 0.18 + (i % 4) * 0.13, -0.1 + (i % 2) * 0.12, H);
  const hk = o.hat || P.hat;
  if (hk && hk != 'none') {
    const g = new T.Group();
    g.position.y = b * 0.42;
    H.add(g);
    hat(hk.split('#')[0], hk.includes('#') ? '#' + hk.split('#')[1] : c1, g, a / 0.42);
  }
  const eyes = [],
    list =
      P.eyes == 'one'
        ? [[0, 0.36, 0.3]]
        : [
            [-a * 0.42, b * 0.2, a * 0.34],
            [a * 0.42, b * 0.2, a * 0.34],
          ];
  for (const [x, y, R] of list) {
    const g = new T.Group();
    g.position.set(x, y, Z(x, y) - R * 0.32);
    g.rotation.y = Math.atan2(x, c) * 0.55;
    H.add(g);
    const ec = o.eyes;
    if (P.eyes == 'button') {
      mesh(cyl(R * 0.8, R * 0.8, 0.09), M('#0c0a0a', { roughness: 0.15 }), 0, 0, R * 0.7, g).rotation.x = PI / 2;
      mesh(ball(R * 0.16), glow('#ff2200', 1.2), 0, 0, R * 0.7 + 0.05, g);
      eyes.push({ g, x });
      continue;
    }
    const gl = P.eyes == 'glow',
      w = mesh(
        ball(R),
        gl ? glow(ec || '#ffffff', 2.2) : P.eyes == 'yellow' ? glow(ec || '#ffd21f', 0.55) : M('#ffffff', { roughness: 0.18 }),
        0,
        0,
        0,
        g,
      );
    w.scale.z = 0.72;
    if (gl) w.castShadow = false;
    const piv = new T.Group();
    g.add(piv);
    const pu = mesh(ball(R * 0.36), M('#050505', { roughness: 0.1 }), 0, 0, R * 0.64, piv);
    pu.scale.z = 0.3;
    if (!gl) mesh(ball(R * 0.09), glow('#ffffff', 0.8), -R * 0.12, R * 0.14, R * 0.76, piv);
    if (P.eyes == 'ring' || P.eyes == 'one') {
      mesh(torus(R * 0.99, R * 0.1), M('#1a1218'), 0, 0, R * 0.1, g);
      mesh(torus(R * 1.02, R * 0.06, PI * 0.8), M('#5a4a66'), 0, -R * 0.22, R * 0.1, g).rotation.z = PI * 1.1;
    }
    if (P.eyes == 'yellow') {
      const d = mesh(torus(R * 1.0, R * 0.28), M('#5b4148', { roughness: 0.8 }), 0, 0, -R * 0.06, g);
    }
    const lid = mesh(
      new T.SphereGeometry(R * 1.06, 24, 10, 0, PI * 2, 0, PI / 2),
      gl ? sm : M(shade(skin, 0.82), { roughness: 0.5 }),
      0,
      0,
      0,
      g,
    );
    lid.scale.z = 0.8;
    const br = gl ? null : mesh(cap(R * 0.13, R * 1.35), M('#1a1218'), 0, R * 1.42, R * 0.32, g);
    eyes.push({ g, piv, pu, lid, br, s: Math.sign(x) || 1, x });
  }
  // mouth: strips projected onto the head, re-shaped every frame
  const N = 26,
    strip = (m, eps) => {
      const g = new T.BufferGeometry(),
        p = new Float32Array(N * 5 * 3),
        id = [];
      for (let i = 0; i < N - 1; i++)
        for (let j = 0; j < 4; j++) {
          const q = i * 5 + j;
          id.push(q, q + 5, q + 1, q + 1, q + 5, q + 6);
        }
      g.setIndex(id.map((v, i) => id[i - (i % 3) + [0, 2, 1][i % 3]]));
      g.setAttribute('position', new T.BufferAttribute(p, 3));
      const o = new T.Mesh(g, m);
      o.frustumCulled = false;
      H.add(o);
      return { p, g, eps };
    };
  const lip = strip(new Std({ color: glowy ? skin : '#1a1016', roughness: 0.6, side: 2 }), 0.008),
    inn = strip(
      glowy
        ? new T.MeshBasicMaterial({ color: o.eyes || '#ffffff', side: 2 })
        : new Std({ color: '#2a0208', emissive: '#4a0410', emissiveIntensity: 0.5, roughness: 0.9, side: 2 }),
      0.018,
    );
  const tn = P.teeth,
    tm = new T.InstancedMesh(
      lathe(
        'tooth',
        [
          [0, 0],
          [0.44, 0],
          [0.52, 0.1],
          [0.52, 0.74],
          [0.42, 0.93],
          [0, 1],
        ],
        10,
      ),
      glowy ? M('#050308') : M('#fffdf0', { roughness: 0.22 }),
      tn * 2,
    );
  tm.frustumCulled = false;
  H.add(tm);
  const tongue = glowy ? null : mesh(ball(1, 16, 10), M('#d8415c', { roughness: 0.35 }), 0, 0, 0, H),
    my = -b * (P.blob ? 0.12 : 0.34),
    mw = P.mw,
    D = new T.Object3D();
  const setMouth = (open, curve) => {
    const up = (u) => my + curve * 0.2 * b * u * u - 0.04,
      dep = open * b * 0.52,
      lo = (u) => up(u) - (dep + 0.018) * Math.sqrt(Math.max(0, 1 - u * u)),
      wd = mw * (1 - Math.max(0, open - 0.6) * 0.18),
      jz = (x, y) => Z(x * 0.96, Math.max(y, -b * 0.86)) + (y < my ? dep * 0.12 : 0);
    for (const [s, e] of [
      [lip, 0.035],
      [inn, 0],
    ]) {
      for (let i = 0; i < N; i++) {
        const u = (i / (N - 1)) * 2 - 1,
          x = u * (wd + e),
          A = up(u) + e,
          B = lo(u) - e;
        for (let j = 0; j < 5; j++) {
          const y = lerp(A, B, j / 4),
            k = (i * 5 + j) * 3;
          s.p[k] = x;
          s.p[k + 1] = y;
          s.p[k + 2] = jz(x, y) + s.eps;
        }
      }
      s.g.attributes.position.needsUpdate = true;
      s.g.computeVertexNormals();
    }
    for (let i = 0; i < tn * 2; i++) {
      const top = i < tn,
        u = (((i % tn) + 0.5) / tn) * 1.86 - 0.93,
        x = u * wd,
        gap = up(u) - lo(u),
        h = Math.min(gap * 0.56, 0.3 * b * (top ? 1 : 0.8)) * (0.8 + 0.2 * Math.cos(u * 9)),
        y = top ? up(u) : lo(u);
      D.position.set(x, y, jz(x, y) + 0.012);
      D.rotation.set(top ? PI : 0, 0, 0);
      D.scale.set((wd * 1.95) / tn, Math.max(0.001, h), 0.09);
      if (gap < 0.03) D.scale.setScalar(0.0001);
      D.updateMatrix();
      tm.setMatrixAt(i, D.matrix);
    }
    tm.instanceMatrix.needsUpdate = true;
    if (tongue) {
      tongue.visible = open > 0.35;
      tongue.position.set(0, lo(0) + dep * 0.2, jz(0, lo(0)) - 0.05);
      tongue.scale.set(wd * 0.5, dep * 0.2, 0.09);
    }
  };
  const seg = (r1, r2, h, m) => mesh(cap(1, 1), m),
    limb = (x, y, l, r, m, hand) => {
      const p = new T.Group();
      p.position.set(x, y, 0);
      const l1 = l * 0.5,
        u = mesh(cap(r, l1 - r), m, 0, -l1 / 2, 0, p),
        e = new T.Group();
      e.position.y = -l1;
      p.add(e);
      mesh(cap(r * 0.86, l1 - r), hand ? m : m, 0, -l1 / 2, 0, e);
      const h = new T.Group();
      h.position.y = -l1;
      e.add(h);
      const fs = [];
      if (hand) {
        if (m !== sm) mesh(torus(r * 0.95, r * 0.4), c1, 0, 0.06, 0, h).rotation.x = PI / 2;
        const pm = mesh(ball(r * 1.5), sm, 0, -r * 1.3, 0, h);
        pm.scale.set(1, 1.2, 0.6);
        for (let i = 0; i < 4; i++) {
          const f = new T.Group();
          f.position.set((i - 1.5) * r * 0.75, -r * 2.6, 0);
          f.rotation.z = (i - 1.5) * 0.17;
          h.add(f);
          const len = r * (L > 1.3 ? 6 : 3.6);
          mesh(cap(r * 0.3, len * 0.5), sm, 0, -len * 0.25, 0, f);
          const k = new T.Group();
          k.position.y = -len * 0.52;
          f.add(k);
          mesh(cone(r * 0.3, len * 0.6, 10), sm, 0, -len * 0.26, 0, k).rotation.x = PI;
          fs.push(f, k);
        }
        const th = mesh(cap(r * 0.32, r * 1.8), sm, r * 1.7 * -Math.sign(x), -r * 1.5, 0.05, h);
        th.rotation.z = -Math.sign(x) * 0.9;
      } else {
        const f = mesh(ball(r * 1.6), P.outfit ? sm : m, 0, -0.02, r * 1.1, h);
        f.scale.set(1, 0.62, 1.75);
      }
      return { p, e, h, fs };
    };
  const R = 0.15 * thin * (fat > 1 ? 1.5 : 1) * (P.blob ? 1.1 : 1),
    sy = P.blob ? 0.85 : torsoH - 0.22,
    sx = P.blob ? a * 0.92 : 0.42 * fat * thin + R * 0.6;
  const A = limb(-sx, sy, 2.2 * L * (P.blob ? 0.8 : 1), R, cl, 1),
    B = limb(sx, sy, 2.2 * L * (P.blob ? 0.8 : 1), R, cl, 1),
    C = limb(-0.24 * fat - (P.blob ? 0.2 : 0), legH, legH - 0.1, R * 1.12, cl),
    E = limb(0.24 * fat + (P.blob ? 0.2 : 0), legH, legH - 0.1, R * 1.12, cl);
  spine.add(A.p, B.p);
  hips.add(C.p, E.p);
  const headY = legH + spineTop();
  function spineTop() {
    return (P.blob ? 0.15 : torsoH + 0.16) + b * 0.92;
  }
  return {
    root,
    hips,
    spine,
    head,
    aA: A.p,
    aB: B.p,
    eA: A.e,
    eB: B.e,
    lA: C.p,
    lB: E.p,
    kA: C.e,
    kB: E.e,
    hand: B.h,
    fingers: [...A.fs, ...B.fs],
    hc: b * 0.92,
    headY,
    headR: b * 1.15,
    width: 2.4,
    base: 1,
    kind: 'monster',
    face(s) {
      const e = MEMO[s.act == 'roar' ? 'roar' : s.emo] || MEMO.neutral;
      setMouth(Math.max(e[0] * (s.talk ? 0.5 : 1), s.talk * 0.75) + (s.jaw || 0), e[1]);
      for (const q of eyes) {
        if (!q.lid) continue;
        const l = s.blink ? 1 : e[2];
        q.lid.rotation.x = lerp(-1.25, 0.75, l);
        q.lid.rotation.z = q.s * e[3] * -0.5;
        q.pu.scale.set(e[4], e[4], 0.3);
        q.piv.rotation.set((s.lookY || 0) * 0.5, s.look * 0.55, 0);
        if (q.br) {
          q.br.rotation.z = PI / 2 + q.s * -e[3] * 0.7;
          q.br.position.y = list[0][2] * (1.42 - l * 0.3 + (e[0] > 0.6 ? 0.15 : 0));
        }
      }
    },
  };
}
function pet(type, o, name) {
  const r = rng(name),
    col = o.skin || o.fur || pick(type == 'cat' ? ['#f29b3c', '#4a4a55', '#f3f0ea'] : ['#c98a4b', '#f0dcc0', '#5b3b28'], r),
    m = M(col, { roughness: 0.8 }),
    root = new T.Group(),
    hips = new T.Group(),
    spine = new T.Group();
  root.add(hips);
  hips.add(spine);
  spine.position.y = 0.42;
  mesh(rbox(0.46, 0.44, 0.85, 0.12), m, 0, 0.12, -0.1, spine);
  const head = new T.Group();
  head.position.set(0, 0.3, 0.36);
  spine.add(head);
  const H = new T.Group();
  H.position.y = 0.12;
  head.add(H);
  mesh(rbox(0.62, 0.54, 0.5, 0.14), m, 0, 0, 0, H);
  for (const s of [-1, 1])
    if (type == 'cat') {
      const e = mesh(cone(0.13, 0.24, 4), m, s * 0.2, 0.34, 0, H);
      e.rotation.z = -s * 0.15;
    } else mesh(rbox(0.14, 0.34, 0.16, 0.06), shade(col, 0.65), s * 0.33, 0.06, 0, H);
  const f = faceMesh(new T.PlaneGeometry(0.56, 0.46), { skin: col, eye: '#2f8f4e', brow: 'rgba(0,0,0,0)' });
  f.me.position.set(0, 0.01, 0.256);
  H.add(f.me);
  const t = new T.Group();
  t.position.set(0, 0.25, -0.5);
  spine.add(t);
  mesh(cap(0.06, 0.45), m, 0, 0.2, -0.08, t).rotation.x = -0.4;
  const leg = (x, z) => {
    const p = new T.Group();
    p.position.set(x, 0.42, z);
    mesh(rbox(0.15, 0.42, 0.16, 0.05), m, 0, -0.21, 0, p);
    hips.add(p);
    return p;
  };
  return {
    root,
    hips,
    spine,
    head,
    quad: [leg(-0.15, 0.22), leg(0.15, 0.22), leg(-0.15, -0.42), leg(0.15, -0.42)],
    tail: t,
    hc: 0.12,
    headY: 0.84,
    headR: 0.42,
    width: 1,
    base: 1,
    kind: 'pet',
    face: (s) => f.set(s.emo, s.blink, s.talk, s.look),
  };
}
function ghost(o) {
  const root = new T.Group(),
    hips = new T.Group(),
    spine = new T.Group();
  root.add(hips);
  hips.add(spine);
  const col = o.skin || '#eef4ff',
    m = new Std({
      color: col,
      transparent: true,
      opacity: 0.86,
      emissive: col,
      emissiveIntensity: 0.22,
      roughness: 0.6,
      side: 2,
    });
  const pts = [
    [0.02, 1.75],
    [0.25, 1.7],
    [0.42, 1.5],
    [0.48, 1.2],
    [0.52, 0.7],
    [0.66, 0.1],
  ];
  const b = mesh(lathe('ghost', pts), m, 0, 0.35, 0, spine);
  const head = new T.Group();
  head.position.y = 1.35;
  spine.add(head);
  const f = faceMesh(new T.CylinderGeometry(0.5, 0.5, 0.56, 24, 1, true, -0.75, 1.5), {
    skin: col,
    eye: '#111',
    brow: 'rgba(0,0,0,0)',
  });
  f.me.position.y = 0.25;
  head.add(f.me);
  return {
    root,
    hips,
    spine,
    head,
    hc: 0.25,
    headY: 1.65,
    headR: 0.55,
    width: 1.4,
    base: 1,
    kind: 'ghost',
    hover: 0.35,
    face: (s) => f.set(s.emo, s.blink, s.talk, s.look),
  };
}
export const KINDS = ['boy', 'girl', 'kid', 'man', 'woman', 'robot', 'zombie', 'doll', 'ghost', 'monster', 'pet'];
/** "boy hair:spiky#d22 shirt:hoodie#c22 ..." -> rig */
export function makeActor(spec, name, warn) {
  const [k0, ...rest] = spec.trim().split(/\s+/),
    [kind, sub] = k0.split(':'),
    o = {};
  let s = 1;
  for (const t of rest) {
    const i = t.indexOf(':');
    if (/^s[\d.]+$/.test(t)) s = +t.slice(1);
    else if (i < 0) o[t] = t == 'bag' ? '#3d6bd6' : t == 'cape' ? '#c1121f' : true;
    else o[t.slice(0, i)] = t.slice(i + 1);
  }
  if (!KINDS.includes(kind)) warn(`cast ${name}: unknown kind "${kind}" (use ${KINDS.join(' ')})`);
  if (kind == 'monster' && sub && !MON[sub]) warn(`cast ${name}: unknown monster "${sub}" (use ${Object.keys(MON).join(' ')})`);
  const known = [
    'skin',
    'hair',
    'shirt',
    'pants',
    'hat',
    'eyes',
    'logo',
    'bag',
    'cape',
    'glasses',
    'skirt',
    'shoes',
    'outfit',
    'fur',
  ];
  for (const q in o) if (!known.includes(q)) warn(`cast ${name}: unknown option "${q}"`);
  const a =
    kind == 'monster'
      ? monster(sub || 'grin', o)
      : kind == 'pet'
        ? pet(sub || 'cat', o, name)
        : kind == 'ghost'
          ? ghost(o)
          : human(kind == 'kid' ? 'boy' : kind, o, name);
  a.base *= s;
  a.name = name;
  a.seed = (hash(name) % 1000) / 100;
  a.root.scale.setScalar(a.base);
  return a;
}

// ---------- poses ----------
// order: y,lean,turn,roll, aAx,aAz,aBx,aBz, eA,eB, lAx,lBx, kA,kB, hx,hy,hz, jitter, curl
const S = Math.sin,
  base = (s, q) => {
    const b = S(s * 2.1 + q);
    return [
      b * 0.015,
      0,
      0,
      0,
      b * 0.04,
      -0.07 - b * 0.02,
      -b * 0.04,
      0.07 + b * 0.02,
      -0.18,
      -0.18,
      0,
      0,
      0,
      0,
      b * 0.02,
      S(s * 0.7 + q) * 0.06,
      0,
      0,
      0.2,
    ];
  };
const P = (b, o) => {
  const k = [
    'y',
    'lean',
    'turn',
    'roll',
    'aAx',
    'aAz',
    'aBx',
    'aBz',
    'eA',
    'eB',
    'lAx',
    'lBx',
    'kA',
    'kB',
    'hx',
    'hy',
    'hz',
    'jit',
    'curl',
  ];
  for (const n in o) b[k.indexOf(n)] = o[n];
  return b;
};
const gait =
  (s, f, amp, o = {}) =>
  (b, q) => {
    const w = S(s * f + q),
      c = Math.abs(Math.cos(s * f + q));
    return P(b, {
      y: c * 0.07 * amp,
      lAx: w * amp,
      lBx: -w * amp,
      aAx: -w * amp,
      aBx: w * amp,
      kA: Math.max(0, -w) * amp,
      kB: Math.max(0, w) * amp,
      roll: S(s * f + q) * 0.03,
      ...o,
    });
  };
export const ACT = {
  idle: (b) => b,
  walk: (b, s, q) => gait(s, 7, 0.6)(b, q),
  sneak: (b, s, q) =>
    gait(s, 4.2, 0.5, { lean: 0.3, aAx: -1.1 + S(s * 4) * 0.15, aBx: -1.1 - S(s * 4) * 0.15, eA: -0.9, eB: -0.9, hx: -0.2 })(
      b,
      q,
    ),
  run: (b, s, q) => gait(s, 14, 1.05, { lean: 0.22 })(b, q),
  panic: (b, s, q) =>
    gait(s, 16, 1.1, { lean: 0.12, aAx: -2.9 + S(s * 22) * 0.3, aBx: -2.9 - S(s * 22) * 0.3, aAz: -0.25, aBz: 0.25 })(b, q),
  jump: (b, s) => {
    const u = (s * 1.5) % 1,
      h = Math.max(0, S(u * PI));
    return P(b, { y: h * 1.0, aAz: -0.4 - h * 2, aBz: 0.4 + h * 2, lAx: -h * 0.4, lBx: h * 0.4 });
  },
  scared: (b, s, q) => P(b, { aAx: -1.2, aBx: -1.2, aAz: 0.3, aBz: -0.3, eA: -1.0, eB: -1.0, lean: -0.1, hx: 0.06, jit: 1 }),
  tremble: (b) => P(b, { aAx: -0.7, aBx: -0.7, aAz: 0.25, aBz: -0.25, lean: 0.08, jit: 1.2, hx: 0.1 }),
  hide: (b, s) =>
    P(b, {
      y: -0.55,
      lean: 0.5,
      lAx: -1.25,
      lBx: -1.25,
      kA: 1.9,
      kB: 1.9,
      aAx: -2.2,
      aBx: -2.2,
      aAz: 0.3,
      aBz: -0.3,
      hx: 0.25,
      jit: 0.7,
    }),
  point: (b, s) => P(b, { aBx: -1.55 + S(s * 9) * 0.05 * Math.exp(-s * 2), aBz: 0, eB: 0, lean: 0.05, curl: 0.1 }),
  wave: (b, s) => P(b, { aBz: 2.6 + S(s * 11) * 0.3, eB: -0.1, hz: 0.08, curl: 0 }),
  sit: (b) => P(b, { y: -0.35, lAx: -1.5, lBx: -1.5, kA: 1.5, kB: 1.5, aAx: -0.45, aBx: -0.45 }),
  lie: (b, s) => P(b, { roll: 0, lean: -1.52, y: -0.78, aAz: -0.12, aBz: 0.12, hy: 0 }),
  fall: (b, s) => {
    const k = smooth(s * 2.6);
    return P(b, {
      lean: -1.5 * k,
      y: -0.76 * k + S(clamp(s * 2.6) * PI) * 0.3,
      aAz: -1.2 * k,
      aBz: 1.2 * k,
      lAx: -0.35 * k,
      lBx: -0.1 * k,
    });
  },
  float: (b, s, q) =>
    P(b, {
      y: 0.8 + S(s * 1.6 + q) * 0.15,
      aAz: -0.6 - S(s * 1.6) * 0.12,
      aBz: 0.6 + S(s * 1.6) * 0.12,
      lAx: 0.15,
      lBx: -0.1,
      lean: -0.08,
    }),
  fly: (b, s) => P(b, { y: 1.6 + S(s * 2) * 0.1, lean: 1.25, aAx: -3, aBx: -3, hx: -0.9 }),
  dance: (b, s) => {
    const w = S(s * 8.2),
      d = S(s * 4.1);
    return P(b, {
      y: Math.abs(w) * 0.12,
      turn: d * 0.5,
      roll: w * 0.1,
      aAz: -1.4 - w * 0.9,
      aBz: 1.4 - w * 0.9,
      lAx: w * 0.3,
      lBx: -w * 0.3,
      hz: w * 0.16,
    });
  },
  reach: (b, s) => {
    const k = smooth(s * 1.6);
    return P(b, { aAx: -1.45 * k, aBx: -1.6 * k, eA: -0.12, eB: -0.1, lean: 0.3 * k, hx: -0.1, curl: 0.25 + S(s * 7) * 0.2 });
  },
  lunge: (b, s) => {
    const k = smooth(s * 4.5);
    return P(b, {
      aAx: -2.3 * k,
      aBx: -2.3 * k,
      aAz: -0.5 * k,
      aBz: 0.5 * k,
      eA: -0.3,
      eB: -0.3,
      lean: 0.55 * k,
      lAx: -0.7 * k,
      lBx: 0.6 * k,
      curl: 0.75,
      hx: -0.35 * k,
    });
  },
  loom: (b, s) =>
    P(b, {
      lean: 0.42 + S(s * 1.2) * 0.04,
      aAx: -0.75,
      aBx: -0.75,
      aAz: -0.65,
      aBz: 0.65,
      eA: -0.8,
      eB: -0.8,
      hx: 0.2,
      hz: S(s * 1.1) * 0.14,
      curl: 0.7,
    }),
  peek: (b, s) => P(b, { roll: -0.38 * smooth(s * 2), hz: 0.22, aBx: -1.1, aBz: 0.3, eB: -1.2, curl: 0.6 }),
  grab: (b, s) => P(b, { aAx: -1.35, aBx: -1.35, aAz: 0.35, aBz: -0.35, eA: -0.35, eB: -0.35, lean: 0.2, curl: 1 }),
  hold: (b) => P(b, { aBx: -1.75, aBz: -0.42, eB: -0.2, hy: 0.12 }),
  carry: (b) => P(b, { aAx: -1.4, aBx: -1.4, aAz: 0.1, aBz: -0.1 }),
  look: (b, s) => P(b, { hy: S(s * 2.6) * 0.85, hx: -0.04 }),
  up: (b) => P(b, { hx: -0.5, lean: -0.06 }),
  down: (b) => P(b, { hx: 0.5, lean: 0.06 }),
  shush: (b) => P(b, { aBx: -2.25, aBz: -0.42, eB: -0.7, lean: 0.1 }),
  cheer: (b, s) => {
    const w = Math.abs(S(s * 8));
    return P(b, { y: w * 0.28, aAz: -2.7 + w * 0.2, aBz: 2.7 - w * 0.2 });
  },
  clap: (b, s) => {
    const w = Math.abs(S(s * 11));
    return P(b, { aAx: -1.4, aBx: -1.4, aAz: 0.1 + w * 0.4, aBz: -0.1 - w * 0.4 });
  },
  cry: (b, s) =>
    P(b, { aAx: -2.3, aBx: -2.3, aAz: 0.42, aBz: -0.42, eA: -0.8, eB: -0.8, hx: 0.35, lean: 0.12, y: S(s * 9) * 0.015 }),
  roar: (b, s) =>
    P(b, { aAz: -1.2, aBz: 1.2, aAx: -0.5, aBx: -0.5, eA: -0.9, eB: -0.9, lean: -0.12, hx: -0.22, jit: 1.1, curl: 0.8 }),
  stomp: (b, s) => {
    const u = (s * 1.4) % 1,
      k = u < 0.6 ? S(((u / 0.6) * PI) / 2) : 1 - (u - 0.6) / 0.1;
    return P(b, { lAx: -1.2 * clamp(k), kA: 1.2 * clamp(k), aAz: -0.6, aBz: 0.6 });
  },
  shrug: (b) => P(b, { aAx: -0.7, aBx: -0.7, aAz: -0.75, aBz: 0.75, eA: -1, eB: -1, hz: 0.18 }),
  knock: (b, s) => P(b, { aBx: -1.75 + Math.max(0, S(s * 16)) * 0.3 * (s < 1.2), eB: -0.4 }),
  think: (b) => P(b, { aBx: -2.1, aBz: -0.35, eB: -0.9, hz: 0.14, hx: -0.12 }),
  cover: (b) => P(b, { aAx: -2.35, aBx: -2.35, aAz: 0.4, aBz: -0.4, eA: -1.0, eB: -1.0, hx: 0.08, curl: 0.1 }),
  spin: (b, s) => P(b, { turn: s * 9, aAz: -1.4, aBz: 1.4 }),
  freeze: (b) => P(b, { aAz: -0.5, aBz: 0.5, hy: 0, hx: 0, y: 0 }),
  dead: (b, s) => ACT.fall(b, s + 9),
  climb: (b, s) =>
    P(b, {
      aAx: -2.7 + S(s * 7) * 0.45,
      aBx: -2.7 - S(s * 7) * 0.45,
      lAx: -0.5 - S(s * 7) * 0.5,
      lBx: -0.5 + S(s * 7) * 0.5,
      y: 0,
    }),
};
export const pose = (act, s, seed) => (ACT[act] || ACT.idle)(base(s, seed), s, seed);
export function applyPose(r, p, t) {
  const [y, lean, turn, roll, aAx, aAz, aBx, aBz, eA, eB, lAx, lBx, kA, kB, hx, hy, hz, jit, curl] = p,
    j = jit * 0.022,
    J = (n) => S(t * (47 + n * 7) + n) * j,
    k = r.kind == 'monster' ? 1.7 : r.kind == 'pet' ? 0.4 : 1;
  r.hips.position.set(J(1), y * k + (r.hover || 0) + (r.hover ? S(t * 2 + r.seed) * 0.08 : 0), J(2));
  r.hips.rotation.set(0, turn, roll);
  if (Math.abs(lean) > 0.9) {
    r.hips.rotation.x = lean;
    r.spine.rotation.x = 0;
    r.hips.position.y += lean > 0 ? 0.4 : 1.02 * (r.kind == 'pet' ? 0.3 : 1);
  } else r.spine.rotation.x = r.quad ? lean * 0.3 : lean;
  r.head.rotation.set(hx + J(3) * 2, hy, hz + J(4) * 2);
  if (r.quad) {
    r.quad.forEach((l, i) => (l.rotation.x = i % 3 ? lAx : lBx));
    r.tail.rotation.z = S(t * 6) * 0.4;
    return;
  }
  if (!r.aA) return;
  const hs = r.kind == 'human' ? 1 : 1;
  r.aA.rotation.set(aAx + J(5), 0, aAz * hs);
  r.aB.rotation.set(aBx + J(6), 0, aBz * hs);
  r.lA.rotation.x = lAx;
  r.lB.rotation.x = lBx;
  if (r.eA) {
    r.eA.rotation.x = eA;
    r.eB.rotation.x = eB;
    r.kA.rotation.x = kA;
    r.kB.rotation.x = kB;
    r.fingers.forEach((f, i) => (f.rotation.x = -curl * (i % 2 ? 1.1 : 0.6) - S(t * 3 + i) * 0.06));
  } else {
    r.lA.rotation.x = lAx;
  }
}
