/* Schémas de synthèse de la page Typologies, d'après J. et M. Schlaich, « Lightweight Structures » :
   - S.schOrder()     : un ordre des structures (compression / flexion / traction ; linéaire, translation, rotation)
   - S.schEvolution() : évolution des ponts et évolution des structures spatiales, côte à côte.
   Tous les pictogrammes sont dessinés ici (élévations 2D et vues 3D en projection axonométrique). */
(function (S) {
  'use strict';
  const sv = S.svg, el = S.el;
  const f1 = v => (+v).toFixed(1);
  const path = a => a.map((p, i) => (i ? 'L' : 'M') + f1(p[0]) + ' ' + f1(p[1])).join(' ');
  const P = (g, d, cls) => g.append(sv('path', { d, class: cls }));
  const T = (g, x, y, s, cls, anchor) => g.append(sv('text', { x: f1(x), y: f1(y), class: cls || 'sch-lab', 'text-anchor': anchor || 'middle' }, s));
  const sup = (g, x, y) => P(g, `M${f1(x)} ${f1(y)} l-3.5 6 h7 z`, 'sch-s');
  const sub = (g, dy) => { const gg = sv('g', { transform: `translate(0 ${f1(dy)})` }); g.append(gg); return gg; };

  /* ---------- projection 3D (axonométrie : rotation BETA autour de z, plongée ALPHA) */
  const BETA = 0.6, ALPHA = 0.5, K3 = 19;
  const cb = Math.cos(BETA), sb = Math.sin(BETA), ca = Math.cos(ALPHA), sa = Math.sin(ALPHA);
  const pr = p => { const xr = p[0] * cb - p[1] * sb, yr = p[0] * sb + p[1] * cb; return [K3 * xr, -K3 * (p[2] * ca + yr * sa)]; };
  // composante vers l'observateur : sert au tri des facettes et à la visibilité des normales
  const near = p => -(p[0] * sb + p[1] * cb) * ca + p[2] * sa;
  const L3 = (g, pts, cls) => P(g, path(pts.map(pr)), cls);
  const poly3 = (g, pts, cls) => P(g, path(pts.map(pr)) + ' Z', cls);
  const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  // surface paramétrée remplie de facettes opaques triées de l'arrière vers l'avant (algorithme du peintre)
  function mesh(g, F, nu, nv, cls) {
    const q = [];
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const a = F(i / nu, j / nv), b = F((i + 1) / nu, j / nv), c = F((i + 1) / nu, (j + 1) / nv), d = F(i / nu, (j + 1) / nv);
      q.push([near(lerp(a, c, 0.5)), [a, b, c, d]]);
    }
    q.sort((x, y) => x[0] - y[0]).forEach(([, pp]) => poly3(g, pp, cls || 'sch-mf'));
  }
  // courbe F(t), t ∈ [0,1] ; les points pour lesquels F rend null ou vis() est faux ne sont pas tracés
  function curve(g, F, n, cls, vis) {
    let run = [];
    const flush = () => { if (run.length > 1) L3(g, run, cls); run = []; };
    for (let k = 0; k <= n; k++) {
      const p = F(k / n);
      if (p && (!vis || vis(p, k / n))) run.push(p); else flush();
    }
    flush();
  }
  const facing = n => near(n) > 0.02;

  /* ---------- pictogrammes : environ 60 × 40 px, centrés sur l'origine */
  const I = {};

  // Élévations 2D
  I.caisson = g => { P(g, 'M-28 -6 H28 V6 H-28 Z', 'sch-b'); sup(g, -24, 6); sup(g, 24, 6); };
  I.poutre = g => { P(g, 'M-28 -2.5 H28 V2.5 H-28 Z', 'sch-b'); sup(g, -24, 2.5); sup(g, 24, 2.5); };
  I.poutreQ = g => {
    for (let x = -24; x <= 24; x += 8) P(g, `M${x} -15 V-5 M${x - 2.5} -8.5 L${x} -5 L${x + 2.5} -8.5`, 'sch-q');
    P(g, 'M-24 -15 H24', 'sch-q');
    I.poutre(g);
  };
  I.treillis = g => {
    const n = 6, x0 = -28, w = 56, yb = 5, yt = -5;
    const b = [...Array(n + 1)].map((_, i) => [x0 + i * w / n, yb]), t = [...Array(n)].map((_, i) => [x0 + (i + 0.5) * w / n, yt]);
    const zz = []; for (let i = 0; i < n; i++) zz.push(b[i], t[i]); zz.push(b[n]);
    P(g, path([b[0], b[n]]) + ' ' + path([t[0], t[n - 1]]), 'sch-k');
    P(g, path(zz), 'sch-k1');
    sup(g, x0, yb); sup(g, x0 + w, yb);
  };
  I.sousTendue = g => {
    P(g, 'M-28 -6 H28 V-3 H-28 Z', 'sch-b');
    P(g, 'M-9 -3 V7 M9 -3 V7', 'sch-k1');
    P(g, 'M-26 -3 L-9 7 L9 7 L26 -3', 'sch-t');
    sup(g, -26, -3); sup(g, 26, -3);
  };
  I.bequilles = g => {
    P(g, 'M-29 -6 H29 V-3 H-29 Z', 'sch-b');
    P(g, 'M-9 9 L-19 -3 M9 9 L19 -3', 'sch-k');
    sup(g, -9, 9); sup(g, 9, 9); sup(g, -29, -3); sup(g, 29, -3);
  };
  I.arcSup = g => {
    const y = x => 9 - 15 * (1 - (x / 22) ** 2);
    P(g, 'M-29 -9 H29 V-6.5 H-29 Z', 'sch-b');
    P(g, path([...Array(23)].map((_, i) => { const x = -22 + i * 2; return [x, y(x)]; })), 'sch-k');
    P(g, [-15, -7.5, 7.5, 15].map(x => `M${x} ${f1(y(x))} V-6.5`).join(' '), 'sch-k1');
    sup(g, -22, 9); sup(g, 22, 9);
  };
  I.arcInf = g => {
    const y = x => 5 - 17 * (1 - (x / 24) ** 2);
    P(g, 'M-28 5 H28 V7.5 H-28 Z', 'sch-b');
    P(g, path([...Array(25)].map((_, i) => { const x = -24 + i * 2; return [x, y(x)]; })), 'sch-k');
    P(g, [-16, -8, 0, 8, 16].map(x => `M${x} ${f1(y(x))} V5`).join(' '), 'sch-t');
    sup(g, -24, 7.5); sup(g, 24, 7.5);
  };
  I.haubans = g => {
    P(g, 'M-30 3 H30 V5.5 H-30 Z', 'sch-b');
    const d = [];
    [-13, 13].forEach(tx => [-16, -12, -8, -4, 4, 8, 12, 16].forEach(o => { const x = tx + o; if (Math.abs(x) <= 29) d.push(`M${tx} -14 L${x} 3`); }));
    P(g, d.join(' '), 'sch-t');
    P(g, 'M-13 11 V-15 M13 11 V-15', 'sch-k');
    sup(g, -30, 5.5); sup(g, 30, 5.5);
  };
  I.suspendu = g => {
    const y = x => -14 + 15 * (1 - (x / 16) ** 2);
    P(g, 'M-30 3 H30 V5 H-30 Z', 'sch-b');
    P(g, path([...Array(17)].map((_, i) => { const x = -16 + i * 2; return [x, y(x)]; })) + ' M-16 -14 L-30 9 M16 -14 L30 9', 'sch-t2');
    P(g, [-12, -8, -4, 0, 4, 8, 12].map(x => `M${x} ${f1(y(x))} V3`).join(' '), 'sch-t');
    P(g, 'M-16 11 V-15 M16 11 V-15', 'sch-k');
  };
  I.ruban = g => {
    P(g, 'M-31 -3 H-24 V9 H-31 Z M31 -3 H24 V9 H31 Z', 'sch-rock');
    P(g, 'M-24 -3 Q0 13 24 -3', 'sch-t2');
  };
  I.lentille = g => {
    const yt = x => { const t = (x + 24) / 48; return -30 * t * (1 - t); };
    P(g, 'M-24 0 Q0 -15 24 0 M-24 0 Q0 15 24 0', 'sch-t');
    P(g, [-16, -8, 0, 8, 16].map(x => `M${x} ${f1(yt(x))} V${f1(-yt(x))}`).join(' '), 'sch-k1');
    P(g, 'M-24 0 V9 M24 0 V9', 'sch-k');
    sup(g, -24, 9); sup(g, 24, 9);
  };
  I.arcPur = g => {
    P(g, 'M-33 11 V0 L-27 1 L-22 5 L-20 11 Z M33 11 V0 L27 1 L22 5 L20 11 Z', 'sch-rock');
    P(g, 'M-23 4 Q0 -22 23 4', 'sch-k2');
  };
  I.cablePur = g => {
    P(g, 'M-33 11 V-13 L-26 -11 L-23 -1 L-21 11 Z M33 11 V-13 L26 -11 L23 -1 L21 11 Z', 'sch-rock');
    P(g, 'M-24 -9 Q0 17 24 -9', 'sch-t2');
  };

  // Vues 3D
  I.dalle = g0 => {
    const g = sub(g0, -2), a = 1.05, b = 0.8, h = 0.16;
    poly3(g, [[-a, -b, h], [a, -b, h], [a, b, h], [-a, b, h]], 'sch-f');
    poly3(g, [[-a, -b, 0], [a, -b, 0], [a, -b, h], [-a, -b, h]], 'sch-f2');
    poly3(g, [[-a, -b, 0], [-a, b, 0], [-a, b, h], [-a, -b, h]], 'sch-f2');
    [[-a, -b], [a, -b], [-a, b]].forEach(([x, y]) => { const p = pr([x * 0.9, y * 0.9, 0]); sup(g, p[0], p[1]); });
  };
  I.disque = g0 => {
    const g = sub(g0, 0), rx = K3 * 1.05, ry = rx * sa, h = K3 * 0.2 * ca;
    P(g, `M${-rx} ${-h} L${-rx} 0 A${f1(rx)} ${f1(ry)} 0 0 0 ${rx} 0 L${rx} ${-h} Z`, 'sch-f2');
    P(g, `M${-rx} ${-h} A${f1(rx)} ${f1(ry)} 0 0 1 ${rx} ${-h} A${f1(rx)} ${f1(ry)} 0 0 1 ${-rx} ${-h} Z`, 'sch-f');
  };
  I.treillisSpatial = g0 => {
    const g = sub(g0, 2), zt = 0.34, top = [], bot = [];
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 3; j++) top.push([-1 + i * 0.5, -0.75 + j * 0.5, zt]);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) bot.push([-0.75 + i * 0.5, -0.5 + j * 0.5, 0]);
    const d = [];
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const b = bot[i * 3 + j]; [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(([di, dj]) => d.push(path([b, top[(i + di) * 4 + j + dj]].map(pr)))); }
    P(g, d.join(' '), 'sch-g2');
    const lines = [];
    for (let j = 0; j < 3; j++) lines.push(path([bot[j], bot[9 + j]].map(pr)));
    for (let i = 0; i < 4; i++) lines.push(path([bot[i * 3], bot[i * 3 + 2]].map(pr)));
    P(g, lines.join(' '), 'sch-k1');
    const tl = [];
    for (let j = 0; j <= 3; j++) tl.push(path([top[j], top[16 + j]].map(pr)));
    for (let i = 0; i <= 4; i++) tl.push(path([top[i * 4], top[i * 4 + 3]].map(pr)));
    P(g, tl.join(' '), 'sch-k');
  };
  I.grille = g0 => {
    const g = sub(g0, 0), a = 1.05, b = 0.8, h = 0.16;
    poly3(g, [[-a, -b, 0], [a, -b, 0], [a, -b, h], [-a, -b, h]], 'sch-f2');
    poly3(g, [[-a, -b, 0], [-a, b, 0], [-a, b, h], [-a, -b, h]], 'sch-f2');
    poly3(g, [[-a, -b, h], [a, -b, h], [a, b, h], [-a, b, h]], 'sch-f');
    const d = [];
    for (let k = 1; k < 5; k++) { const x = -a + k * 2 * a / 5; d.push(path([[x, -b, h], [x, b, h]].map(pr))); }
    for (let k = 1; k < 4; k++) { const y = -b + k * 2 * b / 4; d.push(path([[-a, y, h], [a, y, h]].map(pr))); }
    P(g, d.join(' '), 'sch-k2');
  };
  // voûte cylindrique : 'coque' (voile mince) ou 'treillis' (résille en losanges)
  const vault = kind => g0 => {
    const g = sub(g0, 6), F = (u, v) => [Math.cos(Math.PI * u), -0.95 + 1.9 * v, 0.8 * Math.sin(Math.PI * u)];
    const vis = (p, u) => facing([Math.cos(Math.PI * u), 0, Math.sin(Math.PI * u)]);
    mesh(g, F, 16, 4, 'sch-mf');
    if (kind === 'treillis') {
      for (let c = -1; c <= 1.001; c += 1 / 6) [1, -1].forEach(s => curve(g, v => { const u = c + s * 0.95 * v; return u < -1e-6 || u > 1 + 1e-6 ? null : F(u, v); }, 30, 'sch-k1'));
    } else {
      [0.25, 0.5, 0.75].forEach(u => curve(g, v => F(u, v), 2, 'sch-k1', (p) => vis(p, u)));
    }
    curve(g, u => F(u, 0), 32, 'sch-k');
    curve(g, u => F(u, 1), 32, 'sch-k', (p, u) => vis(p, u));
  };
  I.vouteCoque = vault('coque');
  I.vouteTreillis = vault('treillis');
  // toiture suspendue : câbles porteurs parallèles entre deux poutres de rive
  I.suspendue = g0 => {
    const g = sub(g0, 2), zr = 0.6, F = (u, v) => { const x = -1 + 2 * u; return [x, -0.95 + 1.9 * v, zr - 0.5 * (1 - x * x)]; };
    const cols = front => [-1, 1].forEach(x => [-0.95, 0.95].forEach(y => { if ((near([x, y, 0]) > 0) === front) L3(g, [[x, y, -0.35], [x, y, zr]], "sch-k"); }));
    cols(false);
    mesh(g, F, 12, 4, "sch-mft");
    for (let k = 0; k <= 5; k++) curve(g, u => F(u, k / 5), 20, 'sch-t');
    [-1, 1].forEach(x => L3(g, [[x, -0.95, zr], [x, 0.95, zr]], 'sch-k2'));
    cols(true);
  };
  // coupoles : 'coque' (voile lisse), 'nervuree' (méridiens et parallèles), 'geodesique' (triangulée)
  const dome = kind => g0 => {
    const g = sub(g0, 9), R = 1.05;
    const sp = (e, a) => [R * Math.cos(e) * Math.cos(a), R * Math.cos(e) * Math.sin(a), R * Math.sin(e)];
    const vis = p => facing(p);
    mesh(g, (u, v) => sp(v * Math.PI / 2, u * 2 * Math.PI), 24, 6, 'sch-mf');
    if (kind === 'geodesique') {
      const N = 10, rings = [0, 1, 2, 3].map(k => [...Array(N)].map((_, i) => sp(k * Math.PI / 8, (i + (k % 2) / 2) * 2 * Math.PI / N))), apex = [0, 0, R];
      const seg = (a, b) => { const m = lerp(a, b, 0.5); if (vis(m)) L3(g, [a, b], 'sch-k1'); };
      rings.forEach((r, k) => r.forEach((p, i) => {
        if (k > 0) seg(p, r[(i + 1) % N]);
        if (k < 3) { const up = rings[k + 1]; seg(p, up[i]); seg(p, up[(i + (k % 2 ? 1 : N - 1)) % N]); } else seg(p, apex);
      }));
    } else if (kind === 'nervuree') {
      for (let k = 0; k < 12; k++) curve(g, t => sp(t * Math.PI / 2, k * Math.PI / 6), 12, 'sch-k1', vis);
      [Math.PI / 8, Math.PI / 4, 3 * Math.PI / 8].forEach(e => curve(g, t => sp(e, t * 2 * Math.PI), 48, 'sch-k1', vis));
    } else {
      [Math.PI / 6, Math.PI / 3].forEach(e => curve(g, t => sp(e, t * 2 * Math.PI), 48, 'sch-g', vis));
    }
    curve(g, t => sp(0, t * 2 * Math.PI), 48, 'sch-k', vis);
  };
  I.coque = dome('coque');
  I.nervuree = dome('nervuree');
  I.geodesique = dome('geodesique');
  // tours hyperboloïdes : coque (réfrigérant) ou résille de barres droites
  const RB = 0.8, RT = 0.55, HT = 1.7;
  I.refrigerant = g0 => {
    const g = sub(g0, 16), zw = 1.15, rw = 0.45, c = zw / Math.sqrt((RB / rw) ** 2 - 1);
    const r = z => rw * Math.sqrt(1 + ((z - zw) / c) ** 2);
    const F = (u, v) => { const z = HT * v, a = 2 * Math.PI * u; return [r(z) * Math.cos(a), r(z) * Math.sin(a), z]; };
    mesh(g, F, 24, 8, 'sch-mf');
    for (let k = 0; k < 10; k++) curve(g, v => F(k / 10, v), 10, 'sch-g', p => facing([p[0], p[1], 0]));
    curve(g, u => F(u, 1), 48, 'sch-k');
    curve(g, u => F(u, 0), 48, 'sch-k', p => facing([p[0], p[1], 0]));
  };
  I.resille = g0 => {
    const g = sub(g0, 16), N = 16, D = 1.7, back = [], front = [];
    for (let k = 0; k < N; k++) [D, -D].forEach(s => {
      const a = 2 * Math.PI * k / N, b = a + s, m = (a + b) / 2;
      (facing([Math.cos(m), Math.sin(m), 0]) ? front : back).push(path([[RB * Math.cos(a), RB * Math.sin(a), 0], [RT * Math.cos(b), RT * Math.sin(b), HT]].map(pr)));
    });
    P(g, back.join(' '), 'sch-tb');
    P(g, front.join(' '), 'sch-t');
    curve(g, t => [RT * Math.cos(2 * Math.PI * t), RT * Math.sin(2 * Math.PI * t), HT], 40, 'sch-k');
    curve(g, t => [RB * Math.cos(2 * Math.PI * t), RB * Math.sin(2 * Math.PI * t), 0], 40, 'sch-k');
  };
  // paraboloïde hyperbolique (deux points hauts, deux points bas)
  // carré tourné pour être vu presque de face (azimut apparent 0,3 rad) : points hauts devant à gauche et derrière à droite
  const HP = 1.4, rz = ([x, y, z]) => { const t = 0.3 - BETA, c = Math.cos(t), s = Math.sin(t); return [x * c - y * s, x * s + y * c, z]; };
  const A = rz([-1, -1, HP]), B = rz([1, -1, 0]), C = rz([1, 1, HP]), D = rz([-1, 1, 0]);
  const hp = (u, v) => [0, 1, 2].map(i => A[i] * (1 - u) * (1 - v) + B[i] * u * (1 - v) + C[i] * u * v + D[i] * (1 - u) * v);
  I.hypar = g0 => {
    const g = sub(g0, 15);
    mesh(g, hp, 8, 8, 'sch-mf');
    for (let k = 1; k < 8; k++) { curve(g, t => hp(k / 8, t), 1, 'sch-k1'); curve(g, t => hp(t, k / 8), 1, 'sch-k1'); }
    poly3(g, [A, B, C, D], 'sch-k');
    [B, D].forEach(p => { const q = pr(p); sup(g, q[0], q[1]); });
  };
  // voile tendu à quatre points : rives en câbles courbes, mâts aux points hauts
  I.voile = g0 => {
    const g = sub(g0, 15), cc = hp(0.5, 0.5);
    const F = (u, v) => lerp(hp(u, v), cc, 0.2 * (Math.sin(Math.PI * u) + Math.sin(Math.PI * v)) - 0.2 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v));
    mesh(g, F, 10, 10, 'sch-mft');
    for (let k = 1; k < 6; k++) { curve(g, t => F(k / 6, t), 16, 'sch-tb2'); curve(g, t => F(t, k / 6), 16, 'sch-tb2'); }
    [0, 1].forEach(k => { curve(g, t => F(t, k), 20, 'sch-t2'); curve(g, t => F(k, t), 20, 'sch-t2'); });
    [A, C].forEach(p => { L3(g, [[p[0], p[1], 0], p], 'sch-k'); L3(g, [p, [p[0] * 1.35, p[1] * 1.35, 0]], 'sch-t'); });
    [B, D].forEach(p => { const q = pr(p); sup(g, q[0], q[1]); });
  };
  // réseau de câbles en selle sur poutres de rive
  I.reseau = g0 => {
    const g = sub(g0, 15);
    mesh(g, hp, 8, 8, 'sch-mft');
    for (let c = -1; c <= 1.001; c += 0.2) [1, -1].forEach(s => curve(g, t => { const u = s > 0 ? c + t : c + 1 - t, v = t; return u < -1e-6 || u > 1 + 1e-6 ? null : hp(u, v); }, 20, 'sch-t'));
    poly3(g, [A, B, C, D], 'sch-k2');
    [B, D].forEach(p => { const q = pr(p); sup(g, q[0], q[1]); });
  };
  // coussin gonflable (surface synclastique en traction)
  I.coussin = g0 => {
    const g = sub(g0, 3), F = (u, v) => [1.1 * v * Math.cos(2 * Math.PI * u), 0.8 * v * Math.sin(2 * Math.PI * u), 0.42 * (1 - v * v)];
    mesh(g, F, 32, 6, 'sch-mft');
    [-0.4, 0, 0.4].forEach(y => curve(g, t => { const x = -1.1 + 2.2 * t, w = 1 - (x / 1.1) ** 2 - (y / 0.8) ** 2; return w < 0 ? null : [x, y, 0.42 * w]; }, 30, 'sch-t'));
    curve(g, t => F(t, 1), 48, 'sch-k');
  };
  // roue à rayons : anneau comprimé, moyeux tendus, deux nappes de câbles
  I.roue = g0 => {
    const g = sub(g0, 4), R = 1.1, zr = 0.25, N = 16, d = [];
    for (let k = 0; k < N; k++) {
      const a = 2 * Math.PI * k / N, p = [R * Math.cos(a), R * Math.sin(a), zr];
      d.push(path([p, [0.14 * Math.cos(a), 0.14 * Math.sin(a), 0.7]].map(pr)), path([p, [0.14 * Math.cos(a), 0.14 * Math.sin(a), -0.15]].map(pr)));
    }
    P(g, d.join(' '), 'sch-t');
    curve(g, t => [R * Math.cos(2 * Math.PI * t), R * Math.sin(2 * Math.PI * t), zr], 48, 'sch-k2');
    L3(g, [[0, 0, -0.15], [0, 0, 0.7]], 'sch-k');
  };
  // cuvette suspendue de révolution (câbles radiaux sur anneau de rive)
  I.cuvette = g0 => {
    const g = sub(g0, 2), R = 1.1, zr = 0.5, F = (u, v) => { const a = 2 * Math.PI * u, r = R * v; return [r * Math.cos(a), r * Math.sin(a), zr - 0.55 * (1 - v * v)]; };
    const cols = front => [0.6, 2.2, 3.8, 5.4].forEach(a => { const p = [R * Math.cos(a), R * Math.sin(a), zr]; if ((near(p) > near([0, 0, zr])) === front) L3(g, [[p[0], p[1], -0.3], p], 'sch-k'); });
    cols(false);
    mesh(g, F, 32, 6, 'sch-mft');
    for (let k = 0; k < 16; k++) curve(g, v => F(k / 16, v), 12, 'sch-t');
    curve(g, t => F(t, 1), 48, 'sch-k2');
    cols(true);
  };

  const NAMES = {
    caisson: 'Poutre-caisson', poutre: 'Poutre', poutreQ: 'Poutre fléchie', treillis: 'Poutre en treillis', sousTendue: 'Poutre sous-tendue',
    bequilles: 'Pont à béquilles', arcSup: 'Arc à tablier supérieur', arcInf: 'Arc à tablier inférieur (bow-string)',
    haubans: 'Pont à haubans', suspendu: 'Pont suspendu', ruban: 'Ruban tendu', lentille: 'Poutre-câble précontrainte',
    arcPur: 'Arc seul', cablePur: 'Câble seul', dalle: 'Dalle', disque: 'Plaque circulaire', treillisSpatial: 'Treillis spatial',
    grille: 'Grillage de poutres', vouteCoque: 'Voûte, coque cylindrique', vouteTreillis: 'Voûte en résille', suspendue: 'Toiture suspendue',
    coque: 'Coupole, coque de révolution', nervuree: 'Coupole nervurée', geodesique: 'Coupole géodésique', refrigerant: 'Tour hyperboloïde (coque)',
    resille: 'Tour en résille hyperboloïde', hypar: 'Paraboloïde hyperbolique (coque)', voile: 'Voile tendu à quatre points',
    reseau: 'Réseau de câbles en selle', coussin: 'Coussin gonflable', roue: 'Roue à rayons (câbles)', cuvette: 'Cuvette suspendue'
  };
  function place(g, id, x, y, k, halo) {
    const gg = sv('g', { transform: `translate(${f1(x)} ${f1(y)})${k && k !== 1 ? ` scale(${k})` : ''}` }, sv('title', {}, NAMES[id] || id));
    if (halo) gg.append(sv('circle', { r: 27, class: 'sch-halo' }));
    I[id](gg);
    g.append(gg);
    return gg;
  }

  /* ---------- 1. Un ordre des structures */
  S.schOrder = function () {
    const W = 840, H = 700, cx = 420, cy = 350, R0 = 64, RL = 134, RT = 214, RR = 290, RE = 322;
    const g = sv('svg', { viewBox: `0 0 ${W} ${H}`, class: 'diag sch sch-order', role: 'img', 'aria-label': 'Un ordre des structures : compression, flexion, traction ; systèmes linéaires, surfaces de translation, surfaces de révolution' });
    const at = (r, deg) => { const t = deg * Math.PI / 180; return [cx + r * Math.sin(t), cy - r * Math.cos(t)]; };
    // cercles des trois niveaux et séparation des quatre secteurs
    [RL, RT, RR].forEach(r => g.append(sv('circle', { cx, cy, r, class: 'sch-ring' })));
    [45, 135, 225, 315].forEach(d => { const a = at(R0, d), b = at(RE, d); P(g, path([a, b]), 'sch-sep'); });
    P(g, `M${cx - RE - 70} ${cy} H${cx - RE + 8} M${cx + RE - 8} ${cy} H${cx + RE + 70}`, 'sch-sep');
    T(g, cx - RE - 70, cy - 6, 'AXE MIROIR', 'sch-ringlab', 'start');
    // pictogrammes : [identifiant, rayon, angle depuis le haut, sens horaire]
    const ITEMS = [
      // compression (haut)
      ['arcSup', RL, -24], ['arcInf', RL, 24],
      ['vouteTreillis', RT, -20], ['vouteCoque', RT, 20],
      ['nervuree', RR, -27], ['geodesique', RR, 0], ['coque', RR, 27],
      // flexion (gauche)
      ['treillis', RL, -68], ['poutre', RL, -90], ['sousTendue', RL, -112],
      ['treillisSpatial', RT, -68], ['dalle', RT, -90], ['grille', RT, -112],
      ['disque', RR, -90],
      // traction (bas)
      ['haubans', RL, 200], ['suspendu', RL, 160],
      ['suspendue', RT, 180],
      ['cuvette', RR, 200], ['roue', RR, 160],
      // compression et traction associées (droite)
      ['lentille', RL, 90],
      ['hypar', RT, 66], ['voile', RT, 90], ['reseau', RT, 114],
      ['refrigerant', RR, 64], ['coussin', RR, 90], ['resille', RR, 116]
    ];
    ITEMS.forEach(([id, r, d]) => { const [x, y] = at(r, d); g.append(sv('line', { x1: cx, y1: cy, x2: f1(x), y2: f1(y), class: 'sch-ray' })); });
    ITEMS.forEach(([id, r, d]) => { const [x, y] = at(r, d); place(g, id, x, y, 1.35, true); });
    // noms des niveaux sur l'axe vertical
    [[RL, 'LINÉAIRE'], [RT, 'TRANSLATION']].forEach(([r, s]) => T(g, cx, cy - r + 3, s, 'sch-ringlab'));
    T(g, cx, cy - RR - 44, 'ROTATION', 'sch-ringlab');
    // noyau : les trois modes
    g.append(sv('circle', { cx, cy, r: R0, class: 'sch-core' }));
    P(g, `M${cx - 16} ${cy - 18} Q${cx} ${cy - 34} ${cx + 16} ${cy - 18}`, 'sch-k');
    P(g, `M${cx - 16} ${cy + 18} Q${cx} ${cy + 34} ${cx + 16} ${cy + 18}`, 'sch-t2');
    P(g, `M${cx - R0} ${cy} H${cx - 30} M${cx + 30} ${cy} H${cx + R0}`, 'sch-sep');
    T(g, cx, cy - 38, 'COMPRESSION', 'sch-core-l');
    T(g, cx, cy + 3.5, 'FLEXION', 'sch-core-l');
    T(g, cx, cy + 47, 'TRACTION', 'sch-core-l sch-core-t');
    // titres des secteurs
    T(g, W - 6, 26, 'compression + traction', 'sch-sect', 'end');
    T(g, W - 6, 40, 'surfaces anticlastiques, précontrainte', 'sch-sect2', 'end');
    return g;
  };

  /* ---------- 2. Évolutions : ponts et structures spatiales */
  function fork(g, x0, y, xs, txt) {
    xs.forEach(x => P(g, x === x0 ? `M${x0} ${y} V${y + 26}` : `M${x0} ${y} Q${x0} ${y + 12} ${f1((x0 + x) / 2)} ${y + 12} T${x} ${y + 26}`, 'sch-fork'));
    xs.forEach(x => P(g, `M${x - 3.5} ${y + 21} L${x} ${y + 27} L${x + 3.5} ${y + 21}`, 'sch-fork'));
    T(g, x0, y + 16, txt, 'sch-forkl');
  }
  const cell = (g, id, x, y, k, off) => { place(g, id, x, y, k); T(g, x, y + (off || 25) * k + 4, NAMES[id], 'sch-lab'); };
  function bridges() {
    const W = 380, H = 612, g = sv('svg', { viewBox: `0 0 ${W} ${H}`, class: 'diag sch sch-evo', role: 'img', 'aria-label': 'Évolution des ponts' });
    const K = 1.75, xc = 190, xl = 98, xr = 282;
    cell(g, 'caisson', xc, 34, K);
    cell(g, 'treillis', xc, 112, K);
    fork(g, xc, 172, [xl, xr], 'compression ← → traction');
    const rows = [['bequilles', 'haubans'], ['arcSup', 'suspendu'], ['arcInf', 'ruban']];
    rows.forEach(([a, b], i) => { const y = 236 + i * 92; cell(g, a, xl, y, K); cell(g, b, xr, y, K); });
    const yb = 236 + 3 * 92 + 8;
    cell(g, 'arcPur', xl, yb, K); cell(g, 'cablePur', xr, yb, K);
    T(g, xc, yb + 62, 'seuls, trop déformables sous charge dissymétrique', 'sch-sect2');
    P(g, `M${xc} 214 V${yb + 16} M${xc - 4} ${yb + 9} L${xc} ${yb + 16} L${xc + 4} ${yb + 9}`, 'sch-axis');
    const tg = sv('g', { transform: `translate(${xc - 6} ${(214 + yb) / 2}) rotate(-90)` });
    T(tg, 0, 0, 'plus léger · plus sensible au vent', 'sch-sect2');
    g.append(tg);
    return g;
  }
  function spatial() {
    const W = 380, H = 612, g = sv('svg', { viewBox: `0 0 ${W} ${H}`, class: 'diag sch sch-evo', role: 'img', 'aria-label': 'Évolution des structures spatiales' });
    const K = 1.75, KS = 1.45, xc = 190, xs = [66, 190, 314];
    cell(g, 'poutreQ', xc, 40, K);
    cell(g, 'treillis', xc, 112, K);
    fork(g, xc, 172, xs, 'compression ← plan → traction');
    const rows = [['coque', 'dalle', 'voile'], ['geodesique', 'treillisSpatial', 'reseau'], ['nervuree', 'grille', 'suspendue']];
    rows.forEach((r, i) => r.forEach((id, j) => cell(g, id, xs[j], 244 + i * 100, KS, 32)));
    const yb = 244 + 3 * 100 - 8;
    cell(g, 'arcPur', xs[0], yb, K); cell(g, 'cablePur', xs[2], yb, K);
    T(g, xc, yb + 62, 'à la limite : l’arc et le câble funiculaires', 'sch-sect2');
    return g;
  }
  S.schEvolution = function () {
    return el('div', { class: 'sch-pair' },
      el('figure', {}, bridges(), el('figcaption', {}, 'Évolution des ponts : de la poutre pleine au treillis, puis vers l’arc (compression) ou le câble (traction).')),
      el('figure', {}, spatial(), el('figcaption', {}, 'Évolution des structures spatiales : coques et coupoles, structures planes, réseaux et membranes.')));
  };
})(window.S);
