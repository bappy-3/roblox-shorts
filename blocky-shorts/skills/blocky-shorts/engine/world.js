// Props, sets and lighting moods. Units: a kid is ~2.7 tall, floor y=0, camera side is +z.
import * as T from 'three';
import {
  M,
  Std,
  glow,
  tex,
  mesh,
  rbox,
  ball,
  cyl,
  cone,
  cap,
  torus,
  lathe,
  pattern,
  merge,
  rng,
  PI,
  star,
  lerp,
} from './actors.js';
const S = Math.sin,
  W = '#8a5a34',
  live = (o) => {
    o.userData.live = true;
    o.traverse((c) => (c.userData.live = true));
    return o;
  };
const metal = (c) => M(c, { metalness: 0.75, roughness: 0.28 }),
  glass = (c = '#bfe6ff', o = 0.35) => M(c, { transparent: true, opacity: o, roughness: 0.05 }),
  cloth = (c) => M(c, { roughness: 0.9 });
const text = (s, col = '#fff', bg = null, w = 512, h = 256) =>
  new Std({
    transparent: !bg,
    roughness: 0.7,
    map: tex(w, h, (c) => {
      if (bg) {
        c.fillStyle = bg;
        c.fillRect(0, 0, w, h);
      }
      const L = String(s).replace(/_/g, ' ').split('/');
      let z = (h / L.length) * 0.78;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      do {
        c.font = `900 ${z}px Montserrat,sans-serif`;
        z -= 4;
      } while (z > 14 && L.some((l) => c.measureText(l).width > w * 0.9));
      c.fillStyle = col;
      L.forEach((l, i) => c.fillText(l, w / 2, (h * (i + 0.53)) / L.length));
    }),
  });
const kit = (g) => ({
  g,
  add: (geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const o = mesh(geo, m, x, y, z, g);
    o.rotation.set(rx, ry, rz);
    return o;
  },
  sub: (x = 0, y = 0, z = 0) => {
    const s = new T.Group();
    s.position.set(x, y, z);
    g.add(s);
    return live(s);
  },
});
const dk = (c, k) => '#' + new T.Color(c).multiplyScalar(k).getHexString();

// each prop: (kit, colour, label) => optional animator (t, state) ; state = {open 0..1}
export const PROPS = {
  door({ add, sub, g }, c = '#a3552f') {
    const f = M(dk(c, 0.55));
    add(rbox(0.2, 3.3, 0.35), f, -0.95, 1.65);
    add(rbox(0.2, 3.3, 0.35), f, 0.95, 1.65);
    add(rbox(2.1, 0.2, 0.35), f, 0, 3.3);
    add(rbox(1.7, 3.2, 0.04), M('#050308', { roughness: 1 }), 0, 1.6, -0.12);
    const h = sub(-0.85, 0, 0),
      k = kit(h);
    k.add(rbox(1.7, 3.2, 0.14, 0.04), c, 0.85, 1.6);
    for (const y of [0.85, 2.3]) k.add(rbox(1.2, 1.15, 0.05, 0.04), dk(c, 0.82), 0.85, y, 0.07);
    k.add(ball(0.1), metal('#ffcf4a'), 1.5, 1.5, 0.14);
    live(h);
    return (t, s) => (h.rotation.y = -s.open * 1.9);
  },
  bed({ add }, c = '#3f7fd6') {
    add(rbox(2, 0.5, 3.4), W, 0, 0.3);
    add(rbox(2.1, 1.5, 0.2), dk(W, 0.8), 0, 0.75, -1.7);
    add(rbox(1.85, 0.35, 3.2, 0.14), '#f6f2ea', 0, 0.68);
    add(rbox(1.95, 0.4, 2.2, 0.16), cloth(c), 0, 0.74, 0.55);
    add(rbox(1.2, 0.28, 0.6, 0.13), '#fff', 0, 0.95, -1.2);
  },
  table({ add }, c = W) {
    add(rbox(2.2, 0.14, 1.2, 0.05), c, 0, 1.1);
    for (const x of [-0.95, 0.95]) for (const z of [-0.45, 0.45]) add(rbox(0.14, 1.05, 0.14, 0.03), dk(c, 0.75), x, 0.52, z);
  },
  chair({ add }, c = W) {
    add(rbox(0.95, 0.12, 0.9, 0.04), c, 0, 0.42);
    add(rbox(0.95, 1.1, 0.12, 0.04), c, 0, 0.98, -0.42);
    for (const x of [-0.38, 0.38]) for (const z of [-0.36, 0.36]) add(rbox(0.1, 0.4, 0.1, 0.02), dk(c, 0.75), x, 0.2, z);
  },
  desk({ add }, c = '#d9a867') {
    add(rbox(1.5, 0.1, 0.95, 0.04), c, 0, 0.95);
    for (const x of [-0.62, 0.62]) add(rbox(0.08, 0.9, 0.8, 0.02), metal('#8d99a6'), x, 0.45);
    add(rbox(0.5, 0.05, 0.36, 0.02), '#3d6bd6', 0.2, 1.02);
  },
  sofa({ add }, c = '#d9534f') {
    const m = cloth(c);
    add(rbox(3, 0.5, 1.2, 0.14), m, 0, 0.35);
    add(rbox(3, 1.1, 0.4, 0.16), m, 0, 0.85, -0.5);
    for (const x of [-1.45, 1.45]) add(rbox(0.4, 0.8, 1.25, 0.15), m, x, 0.5);
    for (const x of [-0.65, 0.65]) add(rbox(1.2, 0.25, 0.95, 0.1), cloth(dk(c, 1.15)), x, 0.62, 0.08);
  },
  shelf({ add }, c = W) {
    add(rbox(1.8, 3, 0.1), dk(c, 0.7), 0, 1.5, -0.25);
    for (const x of [-0.9, 0.9]) add(rbox(0.1, 3, 0.6), c, x, 1.5);
    const r = rng('sh' + c);
    for (let i = 0; i < 4; i++) {
      add(rbox(1.8, 0.1, 0.6), c, 0, 0.05 + i * 0.95);
      let x = -0.78;
      while (i < 3 && x < 0.7) {
        const w = 0.1 + r() * 0.12,
          h = 0.5 + r() * 0.28;
        add(
          rbox(w, h, 0.4, 0.02),
          ['#e74c3c', '#3498db', '#f1c40f', '#2ecc71', '#9b59b6'][(r() * 5) | 0],
          x + w / 2,
          0.1 + i * 0.95 + h / 2,
        );
        x += w + 0.02 + (r() > 0.8 ? 0.15 : 0);
      }
    }
  },
  lamp({ add }, c = '#ffd98a') {
    add(cyl(0.2, 0.26, 0.08), metal('#c9a25a'), 0, 0.04);
    add(cyl(0.04, 0.04, 0.6), metal('#c9a25a'), 0, 0.35);
    add(cyl(0.2, 0.38, 0.42), glow(c, 0.9), 0, 0.8);
  },
  lantern({ add }, c = '#ffb347') {
    add(cyl(0.17, 0.2, 0.08), '#2b2320', 0, 0.05);
    add(cyl(0.13, 0.13, 0.3), glow(c, 2.2), 0, 0.24);
    add(cone(0.2, 0.16, 8), '#2b2320', 0, 0.47);
    add(torus(0.12, 0.015), '#2b2320', 0, 0.6);
  },
  candle({ add }) {
    add(cyl(0.09, 0.1, 0.35), '#f4ead2', 0, 0.17);
    add(cone(0.045, 0.16), glow('#ffa62b', 3), 0, 0.44);
  },
  tree({ add }, c = '#3f9b45') {
    add(cyl(0.2, 0.34, 1.9), '#7a4d2b', 0, 0.95);
    for (const [x, y, z, r] of [
      [0, 2.7, 0, 1.15],
      [0.7, 2.3, 0.2, 0.75],
      [-0.7, 2.35, -0.1, 0.8],
      [0.1, 3.4, 0, 0.75],
      [0, 2.3, 0.6, 0.7],
    ])
      add(ball(1, 14, 10), M(c, { roughness: 0.9 }), x, y, z).scale.setScalar(r);
  },
  pine({ add }, c = '#23603f') {
    add(cyl(0.16, 0.24, 1), '#5e3b22', 0, 0.5);
    for (let i = 0; i < 4; i++) add(cone(1.25 - i * 0.27, 1.35, 10), M(c, { roughness: 0.95 }), 0, 1.35 + i * 0.8, 0, 0, i);
  },
  deadtree({ add }, c = '#2c2430') {
    add(cyl(0.12, 0.32, 3), c, 0, 1.5);
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4,
        l = 1.5 - i * 0.13;
      add(cyl(0.02, 0.09, l, 7), c, S(a) * l * 0.35, 1.7 + i * 0.26, Math.cos(a) * l * 0.35, Math.cos(a) * 0.9, 0, -S(a) * 0.9);
    }
  },
  bush({ add }, c = '#3d8a40') {
    for (const [x, y, r] of [
      [0, 0.4, 0.55],
      [0.5, 0.3, 0.4],
      [-0.5, 0.32, 0.42],
    ])
      add(ball(1, 14, 10), M(c, { roughness: 0.95 }), x, y).scale.setScalar(r);
  },
  house({ add }, c = '#4aa3df') {
    add(rbox(4, 3, 3.4, 0.06), c, 0, 1.5);
    for (const s of [-1, 1]) add(rbox(2.9, 0.2, 4, 0.05), M('#b5382e', { roughness: 0.9 }), s * 1.12, 3.75, 0, 0, 0, -s * 0.72);
    add(new T.CylinderGeometry(0, 2.3, 1.5, 4, 1), c, 0, 3.55, 0, 0, PI / 4).scale.set(1, 1, 0.9);
    add(rbox(0.9, 1.8, 0.1, 0.03), '#6b3b22', 0, 0.9, 1.71);
    add(ball(0.06), metal('#ffd24a'), 0.3, 0.9, 1.8);
    for (const x of [-1.3, 1.3]) {
      add(rbox(0.95, 0.95, 0.08, 0.03), '#fff', x, 1.8, 1.7);
      add(rbox(0.78, 0.78, 0.08, 0.02), glow('#ffd777', 1.1), x, 1.8, 1.72);
      add(rbox(0.78, 0.06, 0.1, 0.01), '#fff', x, 1.8, 1.73);
      add(rbox(0.06, 0.78, 0.1, 0.01), '#fff', x, 1.8, 1.73);
    }
    add(rbox(0.5, 1.1, 0.5, 0.03), '#8d4a3c', 1.2, 4.2, -0.4);
  },
  building({ add }, c = '#5b6b8c') {
    add(rbox(3.4, 9, 3.4, 0.05), c, 0, 4.5);
    for (let i = 0; i < 6; i++)
      for (const x of [-1, 0, 1])
        add(rbox(0.6, 0.8, 0.06, 0.01), (i * 7 + x * 5) % 3 ? glow('#ffdf8a', 0.9) : '#1c2436', x, 1.4 + i * 1.3, 1.71);
  },
  gift({ add, sub }, c = '#e0263c') {
    add(rbox(1.1, 0.95, 1.1, 0.05), c, 0, 0.48);
    const m = M('#ffe066', { roughness: 0.35 });
    add(rbox(0.2, 0.97, 1.13, 0.03), m, 0, 0.48);
    add(rbox(1.13, 0.97, 0.2, 0.03), m, 0, 0.48);
    const l = sub(0, 0.95, -0.55),
      k = kit(l);
    k.add(rbox(1.2, 0.22, 1.2, 0.05), dk(c, 1.1), 0, 0.06, 0.55);
    k.add(rbox(0.2, 0.24, 1.22, 0.03), m, 0, 0.06, 0.55);
    for (const s of [-1, 1]) k.add(torus(0.17, 0.05), m, s * 0.17, 0.3, 0.55, 0, 0, s * 0.5);
    live(l);
    const li = add(rbox(0.9, 0.05, 0.9, 0.02), glow('#fff3b0', 3), 0, 0.94);
    live(li);
    return (t, s) => {
      l.rotation.x = -s.open * 1.9;
      li.visible = s.open > 0.05;
    };
  },
  box({ add, sub }, c = '#b98a55') {
    add(rbox(1.2, 1, 1.2, 0.03), c, 0, 0.5);
    add(rbox(0.22, 1.01, 1.21, 0.01), dk(c, 1.2), 0, 0.5);
    const a = sub(-0.6, 1, 0),
      b = sub(0.6, 1, 0);
    kit(a).add(rbox(0.6, 0.04, 1.2, 0.01), dk(c, 0.9), 0.3, 0.02);
    kit(b).add(rbox(0.6, 0.04, 1.2, 0.01), dk(c, 0.9), -0.3, 0.02);
    live(a);
    live(b);
    const li = add(rbox(1, 0.04, 1, 0.01), M('#050308'), 0, 0.985);
    live(li);
    return (t, s) => {
      a.rotation.z = s.open * 2.3;
      b.rotation.z = -s.open * 2.3;
    };
  },
  crate({ add }, c = '#b07a42') {
    add(rbox(1.2, 1.2, 1.2, 0.03), c, 0, 0.6);
    for (const y of [0.12, 1.08]) for (const z of [-0.6, 0.6]) add(rbox(1.24, 0.18, 0.08, 0.02), dk(c, 0.7), 0, y, z);
    add(rbox(0.16, 1.4, 0.08, 0.02), dk(c, 0.7), 0, 0.6, 0.61, 0, 0, 0.78);
  },
  chest({ add, sub }, c = '#8a4b22') {
    const m = metal('#ffc93c');
    add(rbox(1.5, 0.75, 1, 0.05), c, 0, 0.38);
    for (const x of [-0.62, 0.62]) add(rbox(0.14, 0.78, 1.04, 0.03), m, x, 0.38);
    const li = add(rbox(1.3, 0.1, 0.8, 0.02), glow('#ffd54a', 2.6), 0, 0.72);
    live(li);
    const l = sub(0, 0.75, -0.5),
      k = kit(l);
    k.add(rbox(1.5, 0.42, 1, 0.18), c, 0, 0.16, 0.5);
    for (const x of [-0.62, 0.62]) k.add(rbox(0.14, 0.45, 1.04, 0.18), m, x, 0.16, 0.5);
    k.add(rbox(0.24, 0.28, 0.1, 0.03), m, 0, 0.02, 1.02);
    live(l);
    return (t, s) => {
      l.rotation.x = -s.open * 1.8;
      li.visible = s.open > 0.04;
    };
  },
  key({ add }, c = '#ffcb3a') {
    const m = metal(c);
    add(torus(0.2, 0.06), m, 0, 0.95);
    add(cyl(0.05, 0.05, 0.7), m, 0, 0.42);
    add(rbox(0.22, 0.08, 0.08, 0.02), m, 0.12, 0.12);
    add(rbox(0.16, 0.08, 0.08, 0.02), m, 0.1, 0.28);
  },
  coin({ add }) {
    const m = metal('#ffc52e');
    add(cyl(0.4, 0.4, 0.1), m, 0, 0.45, 0, PI / 2);
    add(torus(0.36, 0.05), metal('#ffdf70'), 0, 0.45, 0.04);
    add(rbox(0.12, 0.4, 0.13, 0.03), metal('#ffdf70'), 0, 0.45);
  },
  gem({ add }, c = '#36e0ff') {
    const m = M(c, { roughness: 0.08, metalness: 0.1, emissive: c, emissiveIntensity: 0.55 });
    add(new T.OctahedronGeometry(0.45), m, 0, 0.55);
  },
  star({ add }, c = '#ffd52e') {
    const s = new T.Shape();
    for (let i = 0; i < 10; i++) {
      const a = (i * PI) / 5 + PI / 2,
        r = i % 2 ? 0.22 : 0.5;
      s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, S(a) * r);
    }
    add(new T.ExtrudeGeometry(s, { depth: 0.14, bevelSize: 0.04, bevelThickness: 0.04 }), glow(c, 0.9), 0, 0.55, -0.07);
  },
  heart({ add }, c = '#ff2e55') {
    const s = new T.Shape();
    s.moveTo(0, -0.4);
    s.bezierCurveTo(-0.75, 0.1, -0.35, 0.6, 0, 0.25);
    s.bezierCurveTo(0.35, 0.6, 0.75, 0.1, 0, -0.4);
    add(
      new T.ExtrudeGeometry(s, { depth: 0.16, bevelSize: 0.05, bevelThickness: 0.05 }),
      M(c, { roughness: 0.2, emissive: c, emissiveIntensity: 0.35 }),
      0,
      0.55,
      -0.08,
    );
  },
  phone({ add }, c = '#4a5be8', l = 'LIKE') {
    add(rbox(1.5, 3, 0.14, 0.1), M('#0b0b10', { roughness: 0.15 }), 0, 1.5);
    add(
      new T.PlaneGeometry(1.38, 2.86),
      new Std({
        roughness: 0.3,
        emissive: '#fff',
        emissiveIntensity: 0.75,
        ...((m) => ({ map: m, emissiveMap: m }))(
          tex(360, 746, (x, w, h) => {
            const g = x.createLinearGradient(0, 0, 0, h);
            g.addColorStop(0, c);
            g.addColorStop(1, '#9b4dff');
            x.fillStyle = g;
            x.fillRect(0, 0, w, h);
            x.fillStyle = '#000';
            x.beginPath();
            x.roundRect(125, 16, 110, 30, 15);
            x.fill();
            x.fillStyle = '#22c55e';
            x.beginPath();
            x.roundRect(40, 330, 280, 100, 50);
            x.fill();
            x.fillStyle = '#fff';
            x.textAlign = 'center';
            x.textBaseline = 'middle';
            let z = 62;
            do {
              x.font = `900 ${z}px Montserrat,sans-serif`;
              z -= 3;
            } while (x.measureText(l).width > 230);
            x.fillText(l.replace(/_/g, ' '), 180, 383);
          }),
        ),
      }),
      0,
      1.5,
      0.075,
    );
  },
  tv({ add }, c = '#7fd0ff') {
    add(rbox(2.4, 1.5, 0.16, 0.05), '#111116', 0, 1.35);
    add(rbox(2.2, 1.3, 0.05, 0.02), glow(c, 1.1), 0, 1.35, 0.07);
    add(rbox(0.9, 0.5, 0.4, 0.04), '#1a1a20', 0, 0.3);
  },
  computer({ add }, c = '#38e07b') {
    add(rbox(1.2, 0.85, 0.1, 0.04), '#15151b', 0, 0.75);
    add(rbox(1.08, 0.72, 0.05, 0.01), glow(c, 1), 0, 0.75, 0.04);
    add(rbox(0.12, 0.35, 0.1, 0.02), '#222', 0, 0.2);
    add(rbox(0.9, 0.05, 0.3, 0.02), '#2c2c35', 0, 0.03, 0.5);
  },
  mirror({ add }, c = '#c9973f') {
    add(rbox(1.7, 2.9, 0.14, 0.1), metal(c), 0, 1.6);
    add(rbox(1.45, 2.65, 0.06, 0.05), M('#b9d8e8', { metalness: 0.95, roughness: 0.06 }), 0, 1.6, 0.06);
  },
  window({ add }, c = '#1b2a6b') {
    add(rbox(2.2, 2.4, 0.14, 0.03), '#f4f1ea', 0, 1.2);
    add(rbox(1.95, 2.15, 0.06, 0.01), glow(c, 0.8), 0, 1.2, 0.05);
    add(rbox(1.95, 0.09, 0.12, 0.01), '#f4f1ea', 0, 1.2, 0.06);
    add(rbox(0.09, 2.15, 0.12, 0.01), '#f4f1ea', 0, 1.2, 0.06);
  },
  clock({ add, sub }) {
    add(cyl(0.75, 0.75, 0.14, 32), '#d23b3b', 0, 0.8, 0, PI / 2);
    add(cyl(0.65, 0.65, 0.15, 32), '#fffaf0', 0, 0.8, 0.01, PI / 2);
    for (let i = 0; i < 12; i++)
      add(
        rbox(0.05, 0.12, 0.04, 0.01),
        '#222',
        S((i * PI) / 6) * 0.54,
        0.8 + Math.cos((i * PI) / 6) * 0.54,
        0.1,
        0,
        0,
        (-i * PI) / 6,
      );
    const h = sub(0, 0.8, 0.13),
      m = sub(0, 0.8, 0.15);
    kit(h).add(rbox(0.07, 0.34, 0.03, 0.01), '#111', 0, 0.15);
    kit(m).add(rbox(0.05, 0.5, 0.03, 0.01), '#c00', 0, 0.23);
    live(h);
    live(m);
    return (t) => {
      m.rotation.z = 0.16 - ((t * 0.05) % 0.16);
      h.rotation.z = 0.03;
    };
  },
  book({ add }, c = '#7b2cbf') {
    add(rbox(0.8, 0.18, 1.05, 0.03), c, 0, 0.1);
    add(rbox(0.74, 0.13, 1, 0.02), '#fbf3df', 0.03, 0.1);
    add(rbox(0.4, 0.02, 0.4, 0.01), metal('#ffd24a'), 0, 0.2);
  },
  note({ add }, c = '#fff7d6', l = 'RUN') {
    add(rbox(1, 1.2, 0.03, 0.01), text(l, '#c1121f', c, 256, 300), 0, 0.62);
  },
  sign({ add }, c = '#ffcf33', l = 'DANGER') {
    add(cyl(0.06, 0.06, 1.6), metal('#8d99a6'), 0, 0.8);
    add(rbox(2, 1, 0.1, 0.04), dk(c, 0.6), 0, 2);
    add(rbox(1.9, 0.9, 0.06, 0.02), text(l, '#17120f', c), 0, 2, 0.05);
  },
  balloon({ add }, c = '#ff3b4e') {
    const b = add(ball(0.42), M(c, { roughness: 0.12 }), 0, 2.1);
    b.scale.y = 1.2;
    add(cone(0.07, 0.1), c, 0, 1.57);
    add(cyl(0.008, 0.008, 1.5, 5), '#eee', 0, 0.8);
  },
  cake({ add }, c = '#ff8fb8') {
    add(cyl(0.75, 0.75, 0.5), '#fff3e2', 0, 0.25);
    add(cyl(0.77, 0.77, 0.16), c, 0, 0.48);
    add(cyl(0.48, 0.48, 0.4), '#fff3e2', 0, 0.75);
    add(cyl(0.5, 0.5, 0.14), c, 0, 0.92);
    for (let i = 0; i < 5; i++) {
      const a = i * 1.257;
      add(cyl(0.03, 0.03, 0.22, 8), '#6fc3ff', S(a) * 0.3, 1.08, Math.cos(a) * 0.3);
      add(cone(0.03, 0.09, 8), glow('#ffb02e', 3), S(a) * 0.3, 1.24, Math.cos(a) * 0.3);
    }
  },
  duck({ add }, c = '#ffc31f') {
    const m = M(c, { roughness: 0.2 });
    add(ball(0.35), m, 0, 0.3).scale.set(0.9, 0.75, 1.15);
    add(ball(0.22), m, 0, 0.66, 0.18);
    add(rbox(0.2, 0.07, 0.16, 0.03), '#ff7a1a', 0, 0.62, 0.42);
    for (const s of [-1, 1]) add(ball(0.035), '#111', s * 0.1, 0.72, 0.36);
    add(cone(0.12, 0.22, 8), m, 0, 0.42, -0.42, -1);
  },
  teddy({ add }, c = '#b07a48') {
    const m = cloth(c),
      n = cloth('#f0d9b5');
    add(ball(0.35), m, 0, 0.38);
    add(ball(0.24), n, 0, 0.36, 0.17).scale.z = 0.8;
    add(ball(0.29), m, 0, 0.9);
    add(ball(0.13), n, 0, 0.84, 0.22);
    add(ball(0.05), '#1a1010', 0, 0.89, 0.34);
    for (const s of [-1, 1]) {
      add(ball(0.11), m, s * 0.22, 1.14);
      add(ball(0.13), m, s * 0.36, 0.5, 0.1);
      add(ball(0.15), m, s * 0.2, 0.12, 0.25);
      add(ball(0.035), '#111', s * 0.11, 0.98, 0.25);
    }
  },
  spider({ add }, c = '#1b1420') {
    add(ball(0.3), c, 0, 0.42, -0.2);
    add(ball(0.18), c, 0, 0.4, 0.16);
    for (const s of [-1, 1]) {
      add(ball(0.05), glow('#ff2a2a', 2), s * 0.07, 0.46, 0.31);
      for (let i = 0; i < 4; i++) {
        add(cyl(0.02, 0.025, 0.5, 6), c, s * 0.32, 0.55, 0.2 - i * 0.13, 0, 0, s * -0.9);
        add(cyl(0.012, 0.02, 0.6, 6), c, s * 0.6, 0.38, 0.2 - i * 0.13, 0, 0, s * 0.45);
      }
    }
  },
  rock({ add }, c = '#7c8088') {
    add(new T.DodecahedronGeometry(0.6), M(c, { roughness: 0.95, flatShading: true }), 0, 0.35).scale.set(1.2, 0.8, 1);
  },
  mushroom({ add }, c = '#e02f2f') {
    add(cyl(0.22, 0.3, 0.9), '#fbf0dc', 0, 0.45);
    add(new T.SphereGeometry(0.75, 24, 12, 0, PI * 2, 0, PI / 2), c, 0, 0.8).scale.y = 0.8;
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4,
        q = 0.25 + (i % 3) * 0.19;
      add(ball(0.1), '#fff', S(a) * q, 0.8 + Math.sqrt(0.5625 - q * q) * 0.8, Math.cos(a) * q).scale.y = 0.5;
    }
  },
  car({ add }, c = '#e63946') {
    const m = M(c, { roughness: 0.2, metalness: 0.3 });
    add(rbox(1.9, 0.7, 4, 0.2), m, 0, 0.7);
    add(rbox(1.65, 0.7, 2, 0.22), M('#22303f', { roughness: 0.08 }), 0, 1.3, -0.2);
    add(rbox(1.6, 0.12, 1.7, 0.05), m, 0, 1.66, -0.2);
    for (const x of [-0.92, 0.92])
      for (const z of [-1.25, 1.25]) {
        add(cyl(0.4, 0.4, 0.28), M('#15151a', { roughness: 0.9 }), x, 0.4, z, 0, 0, PI / 2);
        add(cyl(0.2, 0.2, 0.3), metal('#cfd6dd'), x, 0.4, z, 0, 0, PI / 2);
      }
    for (const x of [-0.65, 0.65]) {
      add(rbox(0.36, 0.2, 0.08, 0.04), glow('#fff3c4', 2), x, 0.8, 2);
      add(rbox(0.36, 0.16, 0.08, 0.04), glow('#ff2020', 1.2), x, 0.8, -2);
    }
  },
  bus({ add }, c = '#ffb703') {
    add(rbox(2.3, 2.3, 6, 0.16), c, 0, 1.6);
    add(rbox(2.34, 0.12, 6.02, 0.03), '#222', 0, 1.2);
    for (let i = 0; i < 5; i++) add(rbox(2.36, 0.75, 0.8, 0.05), M('#1f2d3d', { roughness: 0.08 }), 0, 2.0, 2 - i * 1.05);
    add(rbox(2, 0.95, 0.1, 0.04), M('#1f2d3d', { roughness: 0.08 }), 0, 1.95, 3);
    for (const x of [-1, 1]) {
      for (const z of [-1.9, 1.9]) add(cyl(0.48, 0.48, 0.35), '#15151a', x, 0.48, z, 0, 0, PI / 2);
      add(rbox(0.36, 0.26, 0.08, 0.04), glow('#fff3c4', 2), x * 0.75, 0.9, 3.02);
    }
  },
  toilet({ add }) {
    const m = M('#fbfbfd', { roughness: 0.12 });
    add(cyl(0.3, 0.24, 0.5), m, 0, 0.25, 0.1);
    add(cyl(0.46, 0.32, 0.28), m, 0, 0.55, 0.12);
    add(torus(0.33, 0.09), m, 0, 0.72, 0.14, PI / 2);
    add(rbox(0.95, 0.75, 0.36, 0.08), m, 0, 1.02, -0.4);
    add(rbox(1, 0.1, 0.42, 0.04), m, 0, 1.44, -0.4);
  },
  bathtub({ add }, c = '#fdfdff') {
    const m = M('#fbf7ee', { roughness: 0.15 });
    add(rbox(2.2, 0.16, 3.6, 0.08), m, 0, 0.12);
    for (const s of [-1, 1]) {
      add(rbox(0.2, 1, 3.7, 0.1), m, s * 1.1, 0.6);
      add(rbox(2.3, 1, 0.2, 0.1), m, 0, 0.6, s * 1.8);
    }
    const r = rng('foam'),
      f = M(c, { roughness: 0.4 });
    add(rbox(2.05, 0.2, 3.45, 0.06), f, 0, 0.8);
    for (let i = 0; i < 70; i++)
      add(ball(1, 12, 8), f, (r() - 0.5) * 1.9, 0.88, (r() - 0.5) * 3.3).scale.setScalar(0.06 + r() * 0.17);
  },
  shower({ add }, c = '#1e7a4c') {
    add(torus(1.2, 0.04), metal('#d9a441'), 0, 4, 0, PI / 2);
    const m = M('#ffffff', { map: pattern('stripes', '#f3eee0', c, [3, 1]), roughness: 0.85 });
    for (let i = 0; i < 14; i++)
      add(
        cyl(0.13, 0.13, 3.3, 10),
        m,
        -1.1 + i * 0.17,
        2.3,
        -Math.sqrt(Math.max(0, 1.44 - (-1.1 + i * 0.17) ** 2)) + (i % 2) * 0.08,
      );
  },
  portal({ add, g }, c = '#a24bff') {
    add(torus(1.35, 0.16), glow(c, 1.8), 0, 1.7);
    const s = add(
      new T.CircleGeometry(1.32, 40),
      new T.MeshBasicMaterial({
        side: 2,
        map: tex(256, 256, (x, w) => {
          const q = x.createRadialGradient(128, 128, 5, 128, 128, 128);
          q.addColorStop(0, '#fff');
          q.addColorStop(0.35, c);
          q.addColorStop(1, '#0a0118');
          x.fillStyle = q;
          x.fillRect(0, 0, w, w);
          x.strokeStyle = 'rgba(255,255,255,.4)';
          x.lineWidth = 5;
          for (let k = 0; k < 5; k++) {
            x.beginPath();
            for (let i = 0; i < 50; i++) {
              const a = k * 1.257 + i * 0.11,
                r = i * 2.6;
              x.lineTo(128 + Math.cos(a) * r, 128 + S(a) * r);
            }
            x.stroke();
          }
        }),
      }),
      0,
      1.7,
    );
    live(s);
    s.castShadow = false;
    return (t) => (s.rotation.z = -t * 2);
  },
  moon({ add }, c = '#fff4cf') {
    add(ball(1.6, 32, 20), glow(c, 1.1), 0, 0).castShadow = false;
  },
  eyes({ add, g }, c = '#ffffff') {
    for (const s of [-1, 1]) {
      const e = add(ball(0.13), glow(c, 3), s * 0.24, 0);
      e.scale.set(1, 1.15, 0.5);
      add(ball(0.05), '#000', s * 0.24, 0, 0.06);
    }
    g.children.forEach((o) => {
      o.castShadow = false;
    });
    live(g);
    return (t) => g.children.forEach((o) => (o.scale.y = (t * 0.37) % 1 < 0.04 ? 0.05 : o.scale.x));
  },
  button({ add, sub }, c = '#ff2222') {
    add(cyl(0.75, 0.85, 0.45), metal('#9aa4ae'), 0, 0.22);
    const b = sub(0, 0.45, 0);
    kit(b).add(cyl(0.52, 0.55, 0.3), M(c, { emissive: c, emissiveIntensity: 0.5, roughness: 0.2 }), 0, 0.1);
    live(b);
    return (t, s) => (b.position.y = 0.45 - s.open * 0.16);
  },
  lever({ add, sub }) {
    add(rbox(0.6, 0.25, 0.9, 0.05), metal('#7d8790'), 0, 0.12);
    const b = sub(0, 0.2, 0);
    kit(b).add(cyl(0.05, 0.05, 0.9), metal('#ccc'), 0, 0.45);
    kit(b).add(ball(0.13), '#ff2222', 0, 0.95);
    live(b);
    return (t, s) => (b.rotation.x = -0.6 + s.open * 1.2);
  },
  cage({ add }, c = '#39414b') {
    const m = metal(c);
    for (const y of [0.06, 3.2]) add(rbox(2.6, 0.12, 2.6, 0.04), m, 0, y);
    for (let i = 0; i < 7; i++)
      for (const s of [-1, 1]) {
        add(cyl(0.045, 0.045, 3.1, 8), m, -1.2 + i * 0.4, 1.6, s * 1.2);
        add(cyl(0.045, 0.045, 3.1, 8), m, s * 1.2, 1.6, -1.2 + i * 0.4);
      }
  },
  locker({ add, sub }, c = '#3f7fb5') {
    add(rbox(1, 3, 0.9, 0.03), dk(c, 0.8), 0, 1.5);
    add(rbox(0.86, 2.86, 0.06, 0.01), '#0a0a12', 0, 1.5, 0.44);
    const d = sub(-0.45, 0, 0.47),
      k = kit(d);
    k.add(rbox(0.9, 2.9, 0.07, 0.02), c, 0.45, 1.5);
    for (let i = 0; i < 4; i++) k.add(rbox(0.5, 0.05, 0.03, 0.01), dk(c, 0.5), 0.45, 2.3 + i * 0.12, 0.04);
    k.add(rbox(0.07, 0.25, 0.07, 0.02), metal('#ddd'), 0.8, 1.4, 0.05);
    live(d);
    return (t, s) => (d.rotation.y = -s.open * 2);
  },
  fence({ add }, c = '#f2ede2') {
    for (let i = 0; i < 7; i++) {
      add(rbox(0.2, 1.1, 0.08, 0.03), c, -1.5 + i * 0.5, 0.55);
      add(cone(0.14, 0.18, 4), c, -1.5 + i * 0.5, 1.18, 0, 0, PI / 4);
    }
    for (const y of [0.35, 0.8]) add(rbox(3.4, 0.12, 0.06, 0.02), c, 0, y, -0.05);
  },
  streetlight({ add }, c = '#ffe2a0') {
    add(cyl(0.07, 0.1, 4.2), '#2d333b', 0, 2.1);
    add(rbox(1, 0.1, 0.1, 0.03), '#2d333b', 0.4, 4.2);
    add(ball(0.2), glow(c, 2.6), 0.82, 4.08);
  },
  tomb({ add }, c = '#7f858f', l = 'R.I.P') {
    add(rbox(1.2, 1.5, 0.3, 0.14), M(c, { roughness: 0.95 }), 0, 0.7);
    add(new T.PlaneGeometry(0.9, 0.5), text(l, '#2b2d33'), 0, 0.95, 0.16);
    add(rbox(1.5, 0.16, 0.7, 0.05), dk(c, 0.8), 0, 0.08);
  },
  campfire({ add, g }) {
    for (let i = 0; i < 4; i++) add(cyl(0.09, 0.1, 1.1, 8), '#5e3b22', 0, 0.12, 0, PI / 2, i * 0.785);
    const f = [0, 1, 2, 3].map((i) =>
      live(
        add(
          cone(0.26 - i * 0.04, 0.8 - i * 0.1, 8),
          glow(['#ff5a1f', '#ff8a1f', '#ffc22e', '#fff0a0'][i], 2.4),
          ((i % 2) - 0.5) * 0.14,
          0.45,
          i > 1 ? 0.08 : -0.08,
        ),
      ),
    );
    return (t) =>
      f.forEach((o, i) => {
        o.scale.set(1, 1 + S(t * 13 + i * 2) * 0.22, 1);
        o.castShadow = false;
      });
  },
  well({ add }) {
    add(cyl(1, 1.05, 1, 20), M('#ffffff', { map: pattern('brick', '#8a8f99', '#5d626b', [4, 1]) }), 0, 0.5);
    add(cyl(0.8, 0.8, 0.04, 20), '#030306', 0, 1);
    for (const s of [-1, 1]) add(rbox(0.13, 1.8, 0.13), W, s * 0.9, 1.8);
    for (const s of [-1, 1]) add(rbox(1.35, 0.1, 1.7), '#a33a2c', s * 0.55, 2.9, 0, 0, 0, -s * 0.6);
  },
  castle({ add }, c = '#9a8fb5') {
    const m = M(c, { roughness: 0.9 });
    add(rbox(6, 4, 3), m, 0, 2);
    for (const x of [-3, 3]) {
      add(cyl(1, 1.1, 6), m, x, 3);
      add(cone(1.4, 2.2), '#6b2fa0', x, 7);
    }
    for (let i = 0; i < 6; i++) add(rbox(0.6, 0.5, 0.5), m, -2.2 + i * 0.9, 4.2, 1.3);
    add(rbox(1.8, 2.6, 0.2, 0.1), '#3a2216', 0, 1.3, 1.5);
    for (const x of [-1.8, 1.8]) add(rbox(0.5, 0.9, 0.1, 0.1), glow('#ffd777', 1.3), x, 2.6, 1.5);
  },
  boat({ add }, c = '#b5652b') {
    const h = add(new T.SphereGeometry(1, 24, 12, 0, PI * 2, PI / 2, PI / 2), c, 0, 0.75);
    h.scale.set(0.9, 0.75, 2);
    add(rbox(1.5, 0.1, 0.4, 0.03), dk(c, 1.2), 0, 0.6);
  },
  rocket({ add }, c = '#e63946') {
    add(
      lathe('rk', [
        [0, 3.6],
        [0.35, 3],
        [0.55, 2.2],
        [0.55, 1],
        [0.4, 0.5],
        [0, 0.5],
      ]),
      '#f5f5f8',
      0,
      0,
    );
    add(cone(0.42, 1), c, 0, 3.4);
    add(ball(0.25), glow('#7fd0ff', 0.7), 0, 2.1, 0.4);
    for (let i = 0; i < 3; i++) add(rbox(0.1, 0.9, 0.6, 0.04), c, S(i * 2.09) * 0.6, 0.6, Math.cos(i * 2.09) * 0.6, 0, i * 2.09);
  },
  ball({ add }, c = '#ff6b35') {
    add(ball(0.45), M(c, { roughness: 0.35 }), 0, 0.45);
    add(torus(0.45, 0.015), '#1a1010', 0, 0.45);
  },
  sword({ add }, c = '#cfe3ff') {
    add(rbox(0.14, 1.5, 0.05, 0.02), metal(c), 0, 1.1);
    add(rbox(0.5, 0.1, 0.14, 0.03), metal('#ffc93c'), 0, 0.36);
    add(cyl(0.05, 0.05, 0.3), '#5a2d14', 0, 0.18);
  },
  flashlight({ add }) {
    add(cyl(0.08, 0.08, 0.5), '#22262d', 0, 0.3);
    add(cyl(0.14, 0.08, 0.16), '#22262d', 0, 0.6);
    add(cyl(0.12, 0.12, 0.03), glow('#fff6cf', 4), 0, 0.69);
  },
  bottle({ add }, c = '#4bd3a5') {
    add(cyl(0.18, 0.2, 0.55), M(c, { roughness: 0.1 }), 0, 0.28);
    add(cyl(0.07, 0.07, 0.14), '#fff', 0, 0.62);
    add(rbox(0.26, 0.24, 0.02, 0.01), '#fff', 0, 0.3, 0.19);
  },
  egg({ add }, c = '#fff1d8') {
    const e = add(ball(0.5, 28, 20), M(c, { map: pattern('dots', '#ffffff', '#b8b8ff', [2, 1]), roughness: 0.3 }), 0, 0.62);
    e.scale.y = 1.25;
  },
  hole({ add }) {
    add(cyl(1.2, 1.2, 0.02, 32), M('#020104', { roughness: 1 }), 0, 0.02).castShadow = false;
    add(torus(1.2, 0.09), '#4a3524', 0, 0.02, 0, PI / 2);
  },
  cloud({ add }, c = '#ffffff') {
    for (const [x, y, r] of [
      [0, 0, 0.8],
      [0.8, -0.1, 0.6],
      [-0.8, -0.1, 0.62],
      [0.35, 0.35, 0.6],
      [-0.35, 0.3, 0.55],
    ])
      add(ball(1, 16, 12), M(c, { roughness: 1 }), x, y).scale.setScalar(r);
  },
  web({ add }) {
    const m = M('#e8e8f0', { roughness: 0.4 });
    for (let i = 0; i < 8; i++)
      add(cyl(0.012, 0.012, 1.5, 4), m, S((i * PI) / 4) * 0.75, 1.5 + Math.cos((i * PI) / 4) * 0.75, 0, 0, 0, (-i * PI) / 4);
    for (let j = 1; j < 5; j++)
      for (let i = 0; i < 8; i++) {
        const r = j * 0.33,
          a = ((i + 0.5) * PI) / 4;
        add(cyl(0.009, 0.009, r * 0.77, 4), m, S(a) * r * 0.93, 1.5 + Math.cos(a) * r * 0.93, 0, 0, 0, -a + PI / 2);
      }
  },
};
/** "box 0,1,0 1,1,1 #888 glow; ball 0,2,0 .5 #f00" -> custom prop */
export function customProp(def, warn) {
  return ({ add }) =>
    def
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean)
      .forEach((s) => {
        const p = s.split(/\s+/),
          n = (v) => (v || '').split(',').map(Number),
          pos = n(p[1]),
          d = n(p[2]),
          c = p.find((x) => /^#/.test(x)) || '#ccc',
          rt = p.find((x) => /^r-?[\d.]/.test(x)),
          rr = rt ? n(rt.slice(1)).map((a) => (a * PI) / 180) : [0, 0, 0];
        const g = {
          box: () => rbox(d[0], d[1] ?? d[0], d[2] ?? d[0], Math.min(0.08, d[0] / 4)),
          ball: () => ball(d[0]),
          cyl: () => cyl(d[0], d[2] ?? d[0], d[1]),
          cone: () => cone(d[0], d[1]),
          ring: () => torus(d[0], d[1] ?? 0.06),
        }[p[0]];
        if (!g) return warn(`make: unknown shape "${p[0]}" (box ball cyl cone ring)`);
        add(
          g(),
          p.includes('glow') ? glow(c) : p.includes('metal') ? metal(c) : p.includes('glass') ? glass(c) : c,
          pos[0] || 0,
          pos[1] || 0,
          pos[2] || 0,
          rr[0] || 0,
          rr[1] || 0,
          rr[2] || 0,
        );
      });
}
export function makeProp(type, col, label, custom, warn) {
  const g = new T.Group(),
    f = custom || PROPS[type];
  if (!f) {
    warn(`unknown prop "${type}" (use: ${Object.keys(PROPS).join(' ')}, or define it in "make")`);
    return { root: g, prop: 1, anim: null, headY: 1, headR: 0.5 };
  }
  const anim = f({ ...kit(g), g }, col, label);
  const keep = [];
  merge(g);
  const b = new T.Box3().setFromObject(g),
    h = b.max.y;
  return {
    root: g,
    prop: 1,
    anim,
    headY: Math.max(0.3, (b.max.y + b.min.y) / 2),
    headR: Math.max(0.35, (b.max.y - b.min.y) * 0.42),
    width: b.max.x - b.min.x,
  };
}

// ---------- sets ----------
const put = (g, type, x, z, s = 1, ry = 0, col, y = 0, label) => {
  const p = makeProp(type, col, label, null, console.warn);
  p.root.position.set(x, y, z);
  p.root.rotation.y = ry;
  p.root.scale.setScalar(s);
  g.add(p.root);
  return p;
};
function room(
  g,
  {
    w = 9,
    d = 9,
    h = 5.2,
    wall = '#5aa9a0',
    pat,
    pc,
    floor = 'planks',
    f1 = '#b57a45',
    f2 = '#6e4424',
    trim = '#f3ecdc',
    wains,
    ceil = '#efe8da',
    rep = [4, 2],
  },
) {
  g.userData.room = { w, d, h };
  const pl = (W, H, m, x, y, z, rx, ry) => {
    const o = mesh(new T.PlaneGeometry(W, H), m, x, y, z, g);
    o.rotation.set(rx, ry, 0);
    o.castShadow = false;
    return o;
  };
  const wm = pat ? M('#ffffff', { map: pattern(pat, wall, pc, rep), roughness: 0.9 }) : M(wall, { roughness: 0.92 }),
    z0 = -d / 2;
  pl(
    w,
    d + 6,
    M('#ffffff', { map: pattern(floor, f1, f2, [w / 2.2, (d + 6) / 2.2]), roughness: floor == 'tiles' ? 0.25 : 0.6 }),
    0,
    0,
    3,
    -PI / 2,
    0,
  );
  pl(w, d + 6, M(ceil, { roughness: 1 }), 0, h, 3, PI / 2, 0);
  pl(w, h, wm, 0, h / 2, z0, 0, 0);
  pl(d + 6, h, wm, -w / 2, h / 2, 3, 0, PI / 2);
  pl(d + 6, h, wm, w / 2, h / 2, 3, 0, -PI / 2);
  const t = M(trim, { roughness: 0.5 });
  for (const [y, s] of [
    [0.14, 0.28],
    [h - 0.12, 0.24],
  ]) {
    mesh(rbox(w, s, 0.12, 0.03), t, 0, y, z0 + 0.05, g);
    for (const x of [-1, 1]) mesh(rbox(0.12, s, d + 6, 0.03), t, x * (w / 2 - 0.05), y, 3, g);
  }
  if (wains) {
    const m =
      typeof wains == 'string'
        ? M('#ffffff', { map: pattern('tiles', wains, dk(wains, 0.6), [w / 1.4, 1.2]), roughness: 0.2 })
        : wains;
    pl(w, 1.7, m, 0, 0.98, z0 + 0.02, 0, 0);
    for (const x of [-1, 1]) pl(d + 6, 1.7, m, x * (w / 2 - 0.02), 0.98, 3, 0, (-x * PI) / 2);
    mesh(rbox(w, 0.12, 0.12, 0.03), t, 0, 1.86, z0 + 0.05, g);
    for (const x of [-1, 1]) mesh(rbox(0.12, 0.12, d + 6, 0.03), t, x * (w / 2 - 0.05), 1.86, 3, g);
  }
}
const ground = (g, c1, c2, pat = 'grain', r = 60, rep = 26) => {
  const o = mesh(
    new T.CircleGeometry(r, 48),
    M('#ffffff', { map: pattern(pat, c1, c2, [rep, rep]), roughness: 0.95 }),
    0,
    0,
    0,
    g,
  );
  o.rotation.x = -PI / 2;
  o.castShadow = false;
};
const scatter = (g, type, n, r0, r1, seed, cols, smin = 0.8, smax = 1.4, keep = () => true) => {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const a = r() * PI * 2,
      q = lerp(r0, r1, r()),
      x = Math.cos(a) * q,
      z = S(a) * q;
    if ((z > 3.5 && Math.abs(x) < 6) || !keep(x, z)) continue;
    put(g, type, x, z, lerp(smin, smax, r()), r() * 6, cols ? cols[(r() * cols.length) | 0] : undefined);
  }
};
const curtain = (g, x, z, h, c) => {
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++)
      mesh(cyl(0.13, 0.15, h, 10), cloth(c), x + s * (1.15 + i * 0.2), h / 2 + 1, z + (i % 2) * 0.08, g);
  mesh(cyl(0.05, 0.05, 4), metal('#d9a441'), x, h + 1.05, z, g).rotation.z = PI / 2;
};
// L = practical point lights [x,y,z,colour,intensity]
export const SETS = {
  bedroom(g) {
    room(g, { wall: '#2f6f8f', pat: 'stars', pc: '#5fa3bd' });
    put(g, 'bed', -2.9, -2.4, 1.1);
    put(g, 'window', 0.3, -4.42, 1.05, 0, '#1b2a8b', 1.55);
    curtain(g, 0.3, -4.3, 3.3, '#f4e9d8');
    put(g, 'shelf', 3.4, -4.1);
    put(g, 'crate', -1.2, -3.9, 0.75, 0, '#d9a867');
    put(g, 'lamp', -1.2, -3.9, 1, 0, '#ffd98a', 0.9);
    put(g, 'teddy', 2.1, -3.7, 0.9, -0.3);
    put(g, 'ball', 3.6, -1.6);
    const r = mesh(cyl(2, 2, 0.05, 40), cloth('#e8604c'), 0.6, 0.03, -0.6, g);
    mesh(cyl(1.4, 1.4, 0.06, 40), cloth('#ffd9a0'), 0.6, 0.035, -0.6, g);
    return [
      [-1.2, 1.9, -3.6, '#ffb765', 9],
      [0.3, 3, -3.6, '#5b7bff', 6],
    ];
  },
  bathroom(g) {
    room(g, { w: 8, d: 7.4, wall: '#d8cba8', wains: '#0f5a4a', floor: 'tiles', f1: '#e4d3b2', f2: '#b39a72' });
    put(g, 'bathtub', 0, -1.9, 1, PI / 2);
    put(g, 'shower', -1.2, -2.4, 1.05);
    put(g, 'toilet', 3, -2.9);
    put(g, 'window', 2.2, -3.62, 0.7, 0, '#1a2cc0', 2.5);
    put(g, 'mirror', -3.94, 0.8, 0.8, PI / 2, undefined, 1.6);
    put(g, 'duck', 0.9, -1.5, 0.5, 0.4, undefined, 0.85);
    mesh(rbox(1.3, 0.5, 0.8, 0.15), M('#fbfbfd', { roughness: 0.1 }), -3.4, 1.4, 0.8, g);
    return [
      [0, 4.4, 0, '#ffe2b0', 14],
      [2.2, 3.2, -2.8, '#4a62ff', 5],
    ];
  },
  classroom(g) {
    room(g, {
      w: 11,
      d: 10,
      wall: '#8fc1a9',
      floor: 'planks',
      f1: '#c99a62',
      f2: '#8b6235',
      wains: M('#c98f55', { roughness: 0.6 }),
    });
    mesh(rbox(5.4, 2.5, 0.12, 0.04), W, 0, 3.0, -4.93, g);
    mesh(rbox(5.1, 2.2, 0.1, 0.02), M('#1f4d3a', { roughness: 0.95 }), 0, 3.0, -4.88, g);
    for (let i = -1; i < 2; i++)
      for (let j = 0; j < 2; j++) {
        put(g, 'desk', i * 2.9, -2.3 - j * 1.9, 1);
        put(g, 'chair', i * 2.9, -1.4 - j * 1.9, 0.95, PI, '#3f7fb5');
      }
    put(g, 'clock', 4, -4.8, 0.7, 0, undefined, 3.2);
    put(g, 'shelf', -4.7, -4.6, 0.95);
    return [
      [0, 4.6, -1, '#fff0cf', 16],
      [0, 4, -4, '#cfe6ff', 6],
    ];
  },
  hallway(g) {
    room(g, { w: 6, d: 26, wall: '#7d93ad', floor: 'check', f1: '#d9dee4', f2: '#8c98a6', trim: '#46566b' });
    for (let i = 0; i < 9; i++)
      for (const s of [-1, 1])
        if (i % 3 != 2)
          put(g, 'locker', s * 2.55, 1 - i * 1.05 - Math.floor(i / 3) * 0.4, 1, (-s * PI) / 2, s > 0 ? '#b5483f' : '#3f7fb5');
    put(g, 'door', 0, -12.9, 1.15, 0, '#5a3a5e');
    for (let i = 0; i < 4; i++) mesh(rbox(2, 0.08, 0.4, 0.02), glow('#eaf6ff', 1.6), 0, 5.12, 2 - i * 4.4, g).castShadow = false;
    return [
      [0, 4.6, 1, '#dff1ff', 12],
      [0, 4, -7, '#a9c8ff', 9],
    ];
  },
  kitchen(g) {
    room(g, { wall: '#f0b45b', pat: 'tiles', pc: '#e09f3e', floor: 'check', f1: '#f7f1e3', f2: '#c8553d', rep: [6, 4] });
    for (let i = 0; i < 5; i++) {
      mesh(rbox(1.5, 1.3, 1, 0.05), '#3d7a78', -3.2 + i * 1.55, 0.65, -3.9, g);
      mesh(rbox(0.6, 0.07, 0.08, 0.02), metal('#eee'), -3.2 + i * 1.55, 1.05, -3.37, g);
      mesh(rbox(1.5, 1.1, 0.7, 0.05), '#4d918e', -3.2 + i * 1.55, 3.6, -4.1, g);
    }
    mesh(rbox(7.8, 0.14, 1.15, 0.04), '#f4eee4', -0.1, 1.36, -3.88, g);
    mesh(rbox(1.5, 3.6, 1.2, 0.12), M('#dfe7ec', { metalness: 0.5, roughness: 0.25 }), 3.6, 1.8, -0.8, g);
    put(g, 'table', -2.4, -0.8, 1.05);
    put(g, 'cake', -2.4, -0.8, 0.55, 0, undefined, 1.2);
    return [
      [0, 4.4, -1, '#ffe0a6', 16],
      [-2, 2.7, -3.2, '#ffcf87', 5],
    ];
  },
  living(g) {
    room(g, { wall: '#b8574c', pat: 'flowers', pc: '#d98573', wains: M('#f0e4cf', { roughness: 0.6 }) });
    put(g, 'sofa', -1.6, -3.2, 1.1, 0, '#3a7ca5');
    put(g, 'tv', 3, -3.7, 1.1, -0.35);
    put(g, 'window', -1.6, -4.42, 0.95, 0, '#24358f', 1.9);
    curtain(g, -1.6, -4.3, 3.1, '#f6e7c1');
    put(g, 'crate', 1, -3.8, 0.7, 0, W);
    put(g, 'lamp', 1, -3.8, 1.2, 0, '#ffcf80', 0.85);
    mesh(cyl(2.3, 2.3, 0.05, 40), cloth('#e9c46a'), 0, 0.03, -0.6, g);
    return [
      [1, 2.1, -3.4, '#ffb765', 9],
      [3, 1.6, -2.6, '#7fd0ff', 6],
    ];
  },
  street(g) {
    ground(g, '#5da24b', '#4a8a3c');
    const rd = mesh(rbox(5.5, 0.06, 60, 0.02), M('#4b5160', { roughness: 0.95 }), 0, 0.02, 0, g);
    for (let i = 0; i < 12; i++) mesh(rbox(0.2, 0.02, 1.4, 0.01), '#f7e9b0', 0, 0.06, 6 - i * 2.8, g);
    for (const s of [-1, 1]) {
      mesh(rbox(1.4, 0.16, 60, 0.04), '#b9bec8', s * 3.5, 0.06, 0, g);
      for (let i = 0; i < 4; i++) {
        put(
          g,
          'house',
          s * 7.6,
          -1 - i * 6.2,
          1.1,
          -s * 0.9,
          ['#4aa3df', '#f2c14e', '#e07a5f', '#81b29a', '#b983d6'][(i * 2 + (s > 0 ? 1 : 0)) % 5],
        );
        put(g, 'tree', s * 5.3, -4 - i * 6.2, 0.9);
        if (i < 3) put(g, 'streetlight', s * 3.9, -1.5 - i * 7, 1, s > 0 ? PI : 0);
      }
      put(g, 'fence', s * 5.6, 1.6, 1, PI / 2);
    }
    return [
      [3.1, 4, -1.5, '#ffd58a', 14],
      [-3.1, 4, -8.5, '#ffd58a', 12],
    ];
  },
  forest(g) {
    ground(g, '#2f5d3a', '#24492e');
    scatter(g, 'pine', 46, 5.5, 24, 'f1', ['#23603f', '#1d5236', '#2c7048'], 1, 1.9);
    scatter(g, 'bush', 14, 4, 11, 'f2', ['#2f7a45', '#3a8a4d']);
    scatter(g, 'mushroom', 8, 2.8, 7, 'f3', null, 0.4, 0.8);
    scatter(g, 'rock', 8, 3, 9, 'f4', null, 0.5, 1.1);
    return [
      [-3, 1.5, -3, '#58ffc2', 5],
      [3, 2, -6, '#7a8bff', 6],
    ];
  },
  graveyard(g) {
    ground(g, '#3b4a45', '#2d3936');
    scatter(g, 'deadtree', 12, 6, 18, 'g1', null, 1, 1.6);
    for (let i = 0; i < 12; i++)
      put(g, 'tomb', -5.5 + (i % 4) * 3.6 + (i % 3) * 0.3, -2.5 - Math.floor(i / 4) * 3, 0.9, ((i % 5) - 2) * 0.08);
    put(g, 'castle', 0, -22, 1.6, 0, '#4c4566');
    scatter(g, 'pine', 16, 14, 24, 'g3', ['#1a2f2c'], 1.2, 1.9);
    return [
      [-3, 1.4, -3, '#7dffb0', 6],
      [3, 2, -7, '#8a7bff', 7],
    ];
  },
  playground(g) {
    ground(g, '#6cc04a', '#58a63a');
    const m = ['#ef476f', '#ffd166', '#118ab2'].map((c) => M(c, { roughness: 0.35 }));
    for (const x of [-1, 1]) for (const z of [-1, 1]) mesh(cyl(0.1, 0.1, 3.4), m[1], -3.8 + x, 1.7, -4 + z, g);
    mesh(rbox(2.4, 0.15, 2.4), m[0], -3.8, 1.9, -4, g);
    mesh(cone(2, 1.3, 4), m[2], -3.8, 4, -4, g).rotation.y = PI / 4;
    const sl = mesh(rbox(1.1, 0.1, 3.4, 0.04), m[1], -3.8, 0.98, -1.5, g);
    sl.rotation.x = 0.58;
    for (const x of [2, 5.4])
      for (const s of [-1, 1]) mesh(cyl(0.09, 0.09, 3.9), m[2], x, 1.8, -4.5 + s * 0.7, g).rotation.x = -s * 0.36;
    mesh(cyl(0.09, 0.09, 3.6), m[2], 3.7, 3.6, -4.5, g).rotation.z = PI / 2;
    for (const x of [3, 4.4]) {
      mesh(rbox(0.8, 0.08, 0.4, 0.03), m[0], x, 0.9, -4.5, g);
      for (const s of [-0.35, 0.35]) mesh(cyl(0.015, 0.015, 2.7, 5), '#555', x + s, 2.25, -4.5, g);
    }
    scatter(g, 'tree', 20, 11, 22, 'p1', ['#3f9b45', '#58b04b', '#f2a541']);
    put(g, 'fence', 0, -9, 1.2);
    put(g, 'fence', 4, -9, 1.2);
    put(g, 'fence', -4, -9, 1.2);
    return [
      [0, 4, 2, '#fff2cf', 4],
      [-4, 3, -3, '#ffd9a0', 3],
    ];
  },
  city(g) {
    ground(g, '#4b5160', '#434957');
    const r = rng('c');
    for (let i = 0; i < 22; i++) {
      const s = i % 2 ? 1 : -1;
      put(
        g,
        'building',
        s * (7 + (i % 3) * 4.4),
        1 - Math.floor(i / 2) * 4,
        0.8 + r() * 0.9,
        s > 0 ? -PI / 2 : PI / 2,
        ['#5b6b8c', '#7a5c7e', '#3f5d73', '#87705c'][i % 4],
      );
    }
    for (const s of [-1, 1]) {
      mesh(rbox(1.6, 0.16, 60, 0.04), '#aab0bb', s * 4, 0.06, 0, g);
      put(g, 'streetlight', s * 4, -2, 1, s > 0 ? PI : 0);
    }
    put(g, 'building', 0, -34, 2.2, 0, '#2c3350');
    for (let i = 0; i < 10; i++) mesh(rbox(0.2, 0.02, 1.6, 0.01), '#f7e9b0', 0, 0.02, 5 - i * 3.4, g);
    return [
      [3.2, 4, -2, '#ffd58a', 13],
      [-3.2, 4, -6, '#ff5fa8', 9],
    ];
  },
  snow(g) {
    ground(g, '#eef4ff', '#d8e4f7');
    scatter(g, 'pine', 30, 8, 24, 's1', ['#2f6b58', '#dfeaf5', '#3b7a66'], 1, 1.7);
    put(g, 'house', -6, -7, 1.1, 0.5, '#b5483f');
    put(g, 'house', 6.4, -9, 1.2, -0.5, '#3f7fb5');
    for (const [x, z] of [[2.9, -3.5]]) {
      const m = '#fdfeff';
      for (const [y, r] of [
        [0.6, 0.75],
        [1.6, 0.55],
        [2.35, 0.4],
      ])
        mesh(ball(1), m, x, y, z, g).scale.setScalar(r);
      mesh(cone(0.07, 0.4, 8), '#ff8a1f', x, 2.35, z + 0.5, g).rotation.x = PI / 2;
      for (const s of [-1, 1]) mesh(ball(0.05), '#111', x + s * 0.14, 2.48, z + 0.36, g);
    }
    put(g, 'streetlight', -2.9, -3);
    return [
      [-2.1, 3.9, -3, '#ffcf87', 13],
      [0, 3, -9, '#8fb8ff', 7],
    ];
  },
  beach(g) {
    ground(g, '#f2d59b', '#e6c27e');
    const w = mesh(new T.PlaneGeometry(90, 40), M('#1fa6c9', { roughness: 0.12, metalness: 0.1 }), 0, 0.05, -27, g);
    w.rotation.x = -PI / 2;
    mesh(rbox(90, 0.05, 0.7, 0.02), '#fff', 0, 0.06, -7, g);
    for (const [x, z] of [
      [-4.5, -4],
      [5, -5],
      [7.5, -2],
    ]) {
      for (let i = 0; i < 7; i++) mesh(cyl(0.17, 0.21, 0.75, 10), '#a8743f', x + i * i * 0.025, 0.35 + i * 0.68, z, g);
      for (let i = 0; i < 7; i++) {
        const l = mesh(ball(1, 14, 8), '#3aa655', x + 1.2 + S(i * 0.9) * 0.95, 4.7, z + Math.cos(i * 0.9) * 0.95, g);
        l.scale.set(0.3, 0.07, 1.25);
        l.rotation.set(0.42, i * 0.9, 0, 'YXZ');
      }
    }
    put(g, 'rock', -3, -6.5, 1.5);
    return [
      [0, 4, 2, '#fff2cf', 3],
      [3, 2, -5, '#7fe9ff', 3],
    ];
  },
  cave(g) {
    ground(g, '#4a3f55', '#3a3045');
    const r = rng('cave');
    for (let i = 0; i < 60; i++) {
      const a = r() * PI * 1.25 - PI * 1.125,
        q = 6 + r() * 5,
        x = Math.cos(a) * q,
        z = S(a) * q;
      const o = mesh(
        new T.DodecahedronGeometry(1),
        M(['#54475f', '#463a52', '#3a2f47'][i % 3], { roughness: 0.95, flatShading: true }),
        x,
        r() * 5.5,
        z,
        g,
      );
      o.scale.set(1.4 + r() * 1.6, 1.4 + r() * 2, 1.4 + r() * 1.4);
      o.rotation.set(r() * 6, r() * 6, 0);
    }
    for (let i = 0; i < 18; i++)
      mesh(
        cone(0.3 + r() * 0.3, 1.4 + r() * 2, 7),
        M('#463a52', { flatShading: true, roughness: 0.95 }),
        (r() - 0.5) * 11,
        6.3 - r(),
        -r() * 7,
        g,
      ).rotation.x = PI;
    for (let i = 0; i < 9; i++) {
      const c = ['#36e0ff', '#b06bff', '#4dffb0'][i % 3],
        x = (i % 2 ? 1 : -1) * (3.2 + r() * 2),
        z = -1 - r() * 5;
      for (let k = 0; k < 3; k++) {
        const o = mesh(
          cone(0.18, 0.9 + r() * 0.7, 5),
          M(c, { emissive: c, emissiveIntensity: 1.2, roughness: 0.1 }),
          x + k * 0.22 - 0.2,
          0.4,
          z,
          g,
        );
        o.rotation.z = (k - 1) * -0.35;
      }
    }
    return [
      [-3.6, 1.3, -2.5, '#36e0ff', 11],
      [3.8, 1.3, -3, '#b06bff', 11],
    ];
  },
  basement(g) {
    room(g, {
      w: 9,
      d: 10,
      h: 4.6,
      wall: '#6d6a72',
      pat: 'brick',
      pc: '#4d4a53',
      floor: 'tiles',
      f1: '#5d5a60',
      f2: '#454248',
      trim: '#3a373e',
      ceil: '#2f2c33',
      rep: [5, 3],
    });
    for (let i = 0; i < 4; i++) mesh(rbox(0.35, 0.35, 12, 0.03), '#4a3322', -3.4 + i * 2.3, 4.45, 0, g);
    put(g, 'crate', -3.5, -3.8, 1.1);
    put(g, 'crate', -3.3, -3.8, 0.8, 0.3, undefined, 1.33);
    put(g, 'crate', 3.4, -4, 1);
    put(g, 'web', 3.6, -4.8, 1.1, 0, undefined, 2);
    mesh(cyl(0.14, 0.14, 9), metal('#8c5a3c'), 0, 4, -4.7, g).rotation.z = PI / 2;
    mesh(cyl(0.012, 0.012, 0.9, 5), '#111', 0, 4.1, -0.6, g);
    mesh(ball(0.13), glow('#ffe29a', 4), 0, 3.6, -0.6, g).castShadow = false;
    return [
      [0, 3.4, -0.6, '#ffc873', 15],
      [-3, 1, -3, '#5d7bff', 3],
    ];
  },
  lab(g) {
    room(g, {
      w: 10,
      d: 10,
      wall: '#c9d6e2',
      pat: 'tiles',
      pc: '#a9bccd',
      floor: 'tiles',
      f1: '#e8eef3',
      f2: '#b4c2cf',
      trim: '#5c7a94',
    });
    for (const [x, c] of [
      [-3.6, '#4dff9a'],
      [3.6, '#c04dff'],
      [-1.8, '#38c8ff'],
    ]) {
      mesh(cyl(0.75, 0.85, 0.4), metal('#6d7c8a'), x, 0.2, -4, g);
      mesh(
        cyl(0.65, 0.65, 2.6),
        M(c, { emissive: c, emissiveIntensity: 0.8, transparent: true, opacity: 0.55, roughness: 0.05 }),
        x,
        1.7,
        -4,
        g,
      );
      mesh(cyl(0.85, 0.75, 0.35), metal('#6d7c8a'), x, 3.15, -4, g);
    }
    put(g, 'table', 1.2, -3.6, 1.1, 0, '#dfe7ee');
    put(g, 'computer', 1.2, -3.7, 0.9, 0, undefined, 1.25);
    for (const x of [-2.5, 2.5]) mesh(rbox(2.4, 0.08, 0.5, 0.02), glow('#f2fbff', 1.6), x, 5.12, -1, g).castShadow = false;
    return [
      [-3, 2, -3, '#4dff9a', 8],
      [3.2, 2, -3, '#c04dff', 9],
    ];
  },
  castle(g) {
    room(g, {
      w: 11,
      d: 14,
      h: 7,
      wall: '#7c738f',
      pat: 'brick',
      pc: '#5f5773',
      floor: 'check',
      f1: '#8f86a3',
      f2: '#6b6280',
      trim: '#4d4560',
      ceil: '#3d3650',
      rep: [6, 4],
    });
    for (const s of [-1, 1])
      for (let i = 0; i < 3; i++) {
        mesh(cyl(0.45, 0.5, 7), '#9a90b0', s * 4.4, 3.5, 1 - i * 3.4, g);
        put(g, 'candle', s * 3.85, 1 - i * 3.4, 1.4, 0, undefined, 2.6);
        mesh(rbox(1.2, 3.4, 0.06, 0.02), cloth('#a3152c'), s * 2.4, 4.2, -6.9, g);
      }
    mesh(rbox(2.4, 0.05, 14, 0.02), cloth('#b0182f'), 0, 0.03, 0, g);
    mesh(rbox(3.6, 0.5, 2, 0.05), '#5f5773', 0, 0.25, -5.6, g);
    mesh(rbox(1.8, 3.4, 0.4, 0.12), metal('#ffc93c'), 0, 2.2, -6.2, g);
    mesh(rbox(1.5, 0.5, 1.1, 0.1), cloth('#c1121f'), 0, 0.9, -5.6, g);
    return [
      [-3.6, 3.2, -2, '#ff9a3c', 13],
      [3.6, 3.2, -4, '#ff9a3c', 13],
    ];
  },
  sky(g) {
    const isl = (x, y, z, r) => {
      mesh(cyl(r, r * 0.92, 0.5, 24), M('#6cc04a', { roughness: 0.95 }), x, y - 0.25, z, g);
      mesh(
        cone(r * 0.95, r * 1.5, 9),
        M('#8a6242', { flatShading: true, roughness: 1 }),
        x,
        y - 0.5 - r * 0.75,
        z,
        g,
      ).rotation.x = PI;
    };
    isl(0, 0, -0.5, 4.6);
    isl(-8, 1.5, -9, 2.2);
    isl(8, 3, -12, 2.6);
    isl(3, -3, -16, 2);
    put(g, 'tree', -2.8, -2.8, 0.8);
    put(g, 'tree', 8, -12, 0.9, 0, '#f2a5c8', 3);
    put(g, 'bush', 2.8, -2.6, 0.8);
    const r = rng('sk');
    for (let i = 0; i < 18; i++) put(g, 'cloud', (r() - 0.5) * 36, -20 * r() - 4, 1 + r() * 1.6, 0, undefined, -7 + r() * 13);
    return [
      [0, 4, 3, '#fff2cf', 3],
      [0, -2, -4, '#ffd0ea', 4],
    ];
  },
  store(g) {
    room(g, { w: 11, d: 11, wall: '#e8eef5', floor: 'tiles', f1: '#f4f6f8', f2: '#cdd5de', trim: '#e63946' });
    const r = rng('st');
    for (let k = 0; k < 3; k++)
      for (const x of [-3.4, 3.4]) {
        const z = -4.2 + k * 2.4;
        mesh(rbox(3.2, 2.6, 0.16, 0.03), '#cfd8e2', x, 1.3, z, g);
        for (let j = 0; j < 3; j++) {
          mesh(rbox(3.2, 0.08, 0.9, 0.02), '#aab6c4', x, 0.2 + j * 0.8, z + 0.3, g);
          for (let i = 0; i < 8; i++)
            mesh(
              rbox(0.28, 0.35 + r() * 0.25, 0.28, 0.04),
              ['#ef476f', '#ffd166', '#06d6a0', '#118ab2', '#f78c6b'][(r() * 5) | 0],
              x - 1.35 + i * 0.385,
              0.48 + j * 0.8,
              z + 0.4,
              g,
            );
        }
      }
    for (const x of [-2.5, 2.5]) mesh(rbox(0.4, 0.08, 7, 0.02), glow('#ffffff', 1.6), x, 5.1, -1, g).castShadow = false;
    return [
      [0, 4.5, 0, '#f2faff', 16],
      [0, 3.5, -4, '#cfe9ff', 7],
    ];
  },
  space(g) {
    ground(g, '#b9b6c9', '#a09cb5', 'grain', 40, 18);
    scatter(g, 'rock', 22, 4, 20, 'sp', ['#8f8ba6', '#a5a1ba'], 0.5, 1.8);
    mesh(
      ball(1, 40, 28),
      M('#3b82f6', { map: pattern('grain', '#2f6fe0', '#4fc36b', [3, 2]), roughness: 0.6 }),
      -9,
      11,
      -30,
      g,
    ).scale.setScalar(5);
    put(g, 'rocket', 4.6, -6, 1.5);
    return [
      [-3, 2, -3, '#7fa8ff', 6],
      [3, 2, -5, '#ff9ad5', 5],
    ];
  },
  void(g) {
    const o = mesh(new T.CircleGeometry(40, 48), M('#16131f', { roughness: 0.35 }), 0, 0, 0, g);
    o.rotation.x = -PI / 2;
    o.castShadow = false;
    return [
      [-3.5, 2.5, -2.5, '#7a5cff', 13],
      [3.5, 2.5, -2.5, '#ff3d7f', 13],
    ];
  },
};
export const OUTDOOR = ['street', 'forest', 'graveyard', 'playground', 'city', 'snow', 'beach', 'sky', 'space', 'void'];
// moods: key, hemi(sky, ground), rim, sky gradient (top, bottom), fog density, practical-light gain, grade
export const MOODS = {
  day: {
    key: ['#fff1d6', 2.35],
    hemi: ['#cfe8ff', '#b99a78', 0.95],
    rim: ['#ffffff', 0.9],
    sky: ['#3f9df0', '#cfeeff'],
    fog: 0.008,
    prac: 0.25,
    sat: 1.12,
    tint: null,
    amb: '#cfdcec',
  },
  warm: {
    key: ['#ffdcae', 1.55],
    hemi: ['#ffeed6', '#8a5a3a', 0.72],
    rim: ['#ffb37a', 1.1],
    sky: ['#ff9e5e', '#ffe2b0'],
    fog: 0.01,
    prac: 1,
    sat: 1.12,
    tint: null,
    amb: '#d9b48c',
  },
  sunset: {
    key: ['#ff9a56', 2.9],
    hemi: ['#ffb38a', '#5a3a66', 0.9],
    rim: ['#ff5f8f', 1.6],
    sky: ['#4b2a7b', '#ff9a56'],
    fog: 0.014,
    prac: 0.8,
    sat: 1.15,
    tint: ['#ff6a3c', 0.06],
    amb: '#c98a86',
  },
  night: {
    key: ['#b3c3ff', 1.75],
    hemi: ['#6878cc', '#332c48', 0.8],
    rim: ['#7f9bff', 2],
    sky: ['#0a1040', '#2b3f94'],
    fog: 0.02,
    prac: 1.35,
    sat: 1.18,
    tint: ['#2338a8', 0.07],
    amb: '#4a5494',
    stars: 1,
  },
  horror: {
    key: ['#a9b8ff', 1.15],
    hemi: ['#3d4a86', '#1c1420', 0.5],
    rim: ['#ff3a2a', 2.2],
    sky: ['#04040c', '#1e1838'],
    fog: 0.035,
    prac: 0.8,
    sat: 1.05,
    tint: ['#141a50', 0.1],
    amb: '#30345e',
    stars: 1,
  },
  blood: {
    key: ['#ff6a50', 1.7],
    hemi: ['#8a1f28', '#200810', 0.75],
    rim: ['#ff1f1f', 2.6],
    sky: ['#1a0206', '#8a1420'],
    fog: 0.03,
    prac: 0.7,
    sat: 1.15,
    tint: ['#7a0010', 0.12],
    amb: '#6a2028',
  },
  toxic: {
    key: ['#c8ff9a', 1.6],
    hemi: ['#4f9a5a', '#14201a', 0.75],
    rim: ['#5cff7a', 2.2],
    sky: ['#03140c', '#2f7a4a'],
    fog: 0.03,
    prac: 0.9,
    sat: 1.1,
    tint: ['#0a5a2a', 0.08],
    amb: '#3a6a4a',
  },
  cold: {
    key: ['#dbeaff', 2.3],
    hemi: ['#a9cdf5', '#5c6f8f', 1],
    rim: ['#bfe3ff', 1.4],
    sky: ['#6fa5dc', '#dfeefb'],
    fog: 0.018,
    prac: 0.8,
    sat: 1.0,
    tint: ['#5a8fd0', 0.06],
    amb: '#a0b4cc',
  },
  dream: {
    key: ['#ffd3f0', 2.3],
    hemi: ['#ffc2ee', '#8a7bd6', 1.1],
    rim: ['#8ff0ff', 1.8],
    sky: ['#8a6bff', '#ffc4e6'],
    fog: 0.014,
    prac: 1,
    sat: 1.15,
    tint: ['#ff8ad8', 0.05],
    amb: '#c8a0d0',
  },
  dark: {
    key: ['#8896d8', 0.5],
    hemi: ['#2c3568', '#0c0a14', 0.32],
    rim: ['#6a86ff', 1.7],
    sky: ['#010105', '#0a0c1e'],
    fog: 0.05,
    prac: 0.45,
    sat: 1.0,
    tint: ['#060a30', 0.1],
    amb: '#1c2040',
    stars: 1,
    torch: 1,
  },
};
export function skyDome(m) {
  const g = new T.Group(),
    t = tex(512, 512, (c, w, h) => {
      const q = c.createLinearGradient(0, 0, 0, h * 0.56);
      q.addColorStop(0, m.sky[0]);
      q.addColorStop(1, m.sky[1]);
      c.fillStyle = q;
      c.fillRect(0, 0, w, h);
      if (m.stars) {
        const r = rng('stars');
        for (let i = 0; i < 260; i++) {
          c.globalAlpha = 0.3 + r() * 0.7;
          c.fillStyle = '#fff';
          const s = r() < 0.08 ? 2.4 : 1.1;
          c.fillRect(r() * w, r() * h * 0.5, s, s * 0.7);
        }
      }
    });
  const d = new T.Mesh(
    new T.SphereGeometry(90, 32, 20),
    new T.MeshBasicMaterial({ map: t, side: T.BackSide, fog: false, depthWrite: false }),
  );
  g.add(d);
  if (m.stars) {
    const o = new T.Mesh(ball(1, 32, 20), new T.MeshBasicMaterial({ color: '#fff6d8', fog: false }));
    o.position.set(-13, 25, -66);
    o.scale.setScalar(6);
    g.add(o);
  }
  return g;
}
export const buildSet = (name) => {
  const g = new T.Group(),
    lights = SETS[name](g);
  return { g: merge(g), lights };
};
