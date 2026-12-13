/* Onglet 09 « Cisaillement et torsion » :
   - contraintes de cisaillement dues à l'effort tranchant, τ(z) = V·S(z) / (I_y·b(z)), sur la section ;
   - torsion uniforme (Saint-Venant) des sections pleines, des tubes, des caissons minces (Bredt) et des sections ouvertes minces,
     avec la comparaison « même quantité de matière » qui montre l'avantage des sections fermées. */
(function (S) {
  'use strict';
  const el = S.el, sv = S.svg, G = () => S.secgeo;
  S.pages = S.pages || {};
  const f1 = v => (+v).toFixed(1);
  const NU = { acier: 0.3, beton: 0.2, alu: 0.33 };
  // module de cisaillement (MPa) : E/2(1+ν) pour les matériaux isotropes, E/16 environ pour le bois
  const Gmod = mat => { const m = S.MATERIALS[mat]; return /bois/.test(mat) ? m.E / 16 : m.E / (2 * (1 + (NU[mat] || 0.3))); };

  function inputRow(label, unit, val, max, onChange, step = 1) {
    const num = el('input', { type: 'number', step, value: val });
    const rng = el('input', { type: 'range', min: step, max, step, value: Math.min(val, max) });
    num.addEventListener('input', () => { const v = parseFloat(num.value); if (isFinite(v) && v > 0) { rng.value = v; onChange(v); } });
    rng.addEventListener('input', () => { num.value = rng.value; onChange(+rng.value); });
    return el('div', {}, el('label', { class: 'in' }, el('span', {}, `${label} (${unit})`), num), rng);
  }
  const arrowHead = (x, y, ang, s = 5) => `M${f1(x - s * Math.cos(ang - 0.45))} ${f1(y - s * Math.sin(ang - 0.45))} L${f1(x)} ${f1(y)} L${f1(x - s * Math.cos(ang + 0.45))} ${f1(y - s * Math.sin(ang + 0.45))}`;

  /* ================================================================ effort tranchant */
  const SHEAR_SHAPES = ['rect', 'I', 'T', 'Id', 'caisson', 'cercle', 'tube', 'triangle'];

  function shearProfile(polys, P, V) {
    // cotes d'échantillonnage : régulières + de part et d'autre de chaque sommet (sauts de largeur)
    const z0 = P.zg + P.zmin, z1 = P.zg + P.zmax, h = z1 - z0, set = new Set();
    for (let k = 1; k < 400; k++) set.add(z0 + h * k / 400);
    polys.forEach(p => p.pts.forEach(q => { set.add(q[1] - 1e-6 * h); set.add(q[1] + 1e-6 * h); }));
    const zs = [...set].filter(z => z > z0 && z < z1).sort((a, b) => a - b);
    const out = zs.map(z => {
      const b = G().widthAt(polys, z), Sz = G().staticAbove(polys, z, P.zg);
      return { z, b, S: Sz, tau: b > 1e-9 ? V * 1e3 * Sz / (P.Iy * b) : 0 };
    });
    return [{ z: z0, b: 0, S: 0, tau: 0 }, ...out, { z: z1, b: 0, S: 0, tau: 0 }];
  }

  /* Diagrammes de τ dessinés sur le contour de la section, perpendiculairement à chaque paroi (côté extérieur),
     avec hachures, valeurs extrêmes et sens du flux de cisaillement (V vers le bas).
     Âmes et sections pleines : τ(z) = V·S(z)/(I·b(z)) exact ; semelles minces : τ = V·z_f·s/I (s depuis le bord libre
     ou depuis l'axe de symétrie pour le caisson) ; tube mince : τ = V·Rₘ²·|sin θ|/I. */
  function drawShear(shape, d, polys, P, V, tmax) {
    const W = 640, H = 440, mx = 120, my = 82, D = 58;
    const all = polys.filter(p => p.sign > 0).flatMap(p => p.pts);
    const ys = all.map(p => p[0]), zs = all.map(p => p[1]);
    const y0 = Math.min(...ys), y1 = Math.max(...ys), z0 = Math.min(...zs), z1 = Math.max(...zs);
    const s = Math.min((W - 2 * mx) / (y1 - y0), (H - 2 * my) / (z1 - z0));
    const X = y => W / 2 + (y - (y0 + y1) / 2) * s, Y = z => H / 2 - (z - (z0 + z1) / 2) * s;
    const kt = D / (tmax || 1), Vn = V * 1e3, I = P.Iy;
    const tauAt = z => { const b = G().widthAt(polys, z); return b > 1e-9 ? Vn * G().staticAbove(polys, z, P.zg) / (I * b) : 0; };
    const g = sv('svg', { viewBox: `0 0 ${W} ${H}`, class: 'diag sec-draw' });
    const lay = { dia: sv('g'), sec: sv('g'), fl: sv('g'), lab: sv('g') };
    g.append(lay.dia, lay.sec, lay.fl, lay.lab);
    lay.sec.append(sv('path', { d: polys.map(p => 'M' + p.pts.map(q => f1(X(q[0])) + ' ' + f1(Y(q[1]))).join('L') + 'Z').join(' '), class: 'sh-sec', 'fill-rule': 'evenodd' }));
    // diagramme le long d'une paroi : pts = [[x, y, τ], …] sur le bord (écran), n = normale extérieure (écran)
    const labels = [];
    const wall = (pts, n, labelAt = 'max') => {
      if (pts.length < 2) return;
      const off = pts.map(([x, y, t]) => [x + n[0] * t * kt, y + n[1] * t * kt]);
      lay.dia.append(sv('path', { d: `M${f1(pts[0][0])} ${f1(pts[0][1])} ` + off.map(p => `L${f1(p[0])} ${f1(p[1])}`).join(' ') + ` L${f1(pts[pts.length - 1][0])} ${f1(pts[pts.length - 1][1])} Z`, class: 'sh-area' }));
      // hachures régulières, perpendiculaires à la paroi
      let acc = 0, d = '';
      for (let i = 1; i < pts.length; i++) {
        acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
        if (acc >= 9 || i === pts.length - 1) { acc = 0; if (pts[i][2] * kt > 1) d += `M${f1(pts[i][0])} ${f1(pts[i][1])} L${f1(off[i][0])} ${f1(off[i][1])} `; }
      }
      lay.dia.append(sv('path', { d, class: 'sh-hatch' }), sv('path', { d: 'M' + off.map(p => f1(p[0]) + ' ' + f1(p[1])).join('L'), class: 'sh-curve' }));
      const iM = pts.reduce((a, p, i) => (p[2] > pts[a][2] ? i : a), 0);
      if (labelAt && pts[iM][2] > 0.02 * tmax) labels.push([off[iM][0] + n[0] * 8, off[iM][1] + n[1] * 8, pts[iM][2], n]);
    };
    const lin = (a, b, n = 40) => [...Array(n + 1)].map((_, k) => a + (b - a) * k / n);
    // flèches de flux le long d'une ligne moyenne (écran)
    const flow = (xa, ya, xb, yb, nArr) => {
      let dd = '';
      const ang = Math.atan2(yb - ya, xb - xa), L = Math.hypot(xb - xa, yb - ya), m = Math.max(1, nArr || Math.round(L / 34));
      for (let k = 0; k < m; k++) {
        const t = (k + 0.5) / m, x = xa + (xb - xa) * t, y = ya + (yb - ya) * t, l = Math.min(14, L / m * 0.6);
        dd += `M${f1(x - l / 2 * Math.cos(ang))} ${f1(y - l / 2 * Math.sin(ang))} L${f1(x + l / 2 * Math.cos(ang))} ${f1(y + l / 2 * Math.sin(ang))} ${arrowHead(x + l / 2 * Math.cos(ang), y + l / 2 * Math.sin(ang), ang, 4)} `;
      }
      lay.fl.append(sv('path', { d: dd, class: 'sh-flow' }));
    };
    // semelle mince horizontale : bords y de ya à yb, face extérieure z = ze, z_f = cote du feuillet moyen, n = ±1 (haut/bas)
    // s mesuré depuis yFree (bord libre ou axe de symétrie), largeur de l'âme à la jonction : |y − yWeb| ≤ half
    const flange = (ya, yb, ze, zf, up, tauOf) => {
      const ptsF = lin(ya, yb, 60).map(y => [X(y), Y(ze), tauOf(y)]);
      wall(ptsF, [0, up ? -1 : 1]);
    };
    const web = (za, zb, ye, right, tauOf) => {
      const ptsW = lin(za, zb, 60).map(z => [X(ye), Y(z), tauOf(z)]);
      wall(ptsW, [right ? 1 : -1, 0]);
    };
    const zfOf = z => Math.abs(z - P.zg);
    if (shape === 'I' || shape === 'Id' || shape === 'T') {
      // géométrie commune : semelle sup. [bs, ts] en haut, semelle inf. [bi, ti] (absente pour le Té), âme tw
      const g0 = shape === 'I' ? { h: d.h, bs: d.b, ts: d.tf, bi: d.b, ti: d.tf, tw: d.tw, zb: -d.h / 2 }
        : shape === 'Id' ? { h: d.h, bs: d.bs, ts: d.tfs, bi: d.bi, ti: d.tfi, tw: d.tw, zb: 0 }
          : { h: d.h, bs: d.b, ts: d.tf, bi: 0, ti: 0, tw: d.tw, zb: 0 };
      const zt = g0.zb + g0.h, zwT = zt - g0.ts, zwB = g0.zb + g0.ti, hw = g0.tw / 2;
      const fl = (b, zf) => y => Vn * zfOf(zf) * Math.max(0, b / 2 - Math.max(Math.abs(y), hw)) / I;
      flange(-g0.bs / 2, g0.bs / 2, zt, zt - g0.ts / 2, true, fl(g0.bs, zt - g0.ts / 2));
      if (g0.bi > 0) flange(-g0.bi / 2, g0.bi / 2, g0.zb, g0.zb + g0.ti / 2, false, fl(g0.bi, g0.zb + g0.ti / 2));
      const eps = 1e-6 * g0.h;
      web(zwB + (g0.bi > 0 ? eps : 0), zwT - eps, hw, true, tauAt);
      // flux : semelle sup. des bords vers l'âme, âme vers le bas, semelle inf. de l'âme vers les bords
      const zmT = Y(zt - g0.ts / 2), zmB = Y(g0.zb + g0.ti / 2);
      flow(X(-g0.bs / 2) + 4, zmT, X(-hw) - 3, zmT, 2); flow(X(g0.bs / 2) - 4, zmT, X(hw) + 3, zmT, 2);
      flow(X(0), Y(zwT) + 4, X(0), Y(zwB) - 4, 4);
      if (g0.bi > 0) { flow(X(-hw) - 3, zmB, X(-g0.bi / 2) + 4, zmB, 2); flow(X(hw) + 3, zmB, X(g0.bi / 2) - 4, zmB, 2); }
    } else if (shape === 'caisson') {
      const bm = d.b - d.tw, ztf = d.h / 2 - d.tf / 2;
      // semelles : flux nul sur l'axe de symétrie, croissant vers les angles
      const fl = y => Vn * ztf * Math.min(Math.abs(y), bm / 2) / I;
      flange(-d.b / 2, d.b / 2, d.h / 2, ztf, true, fl);
      flange(-d.b / 2, d.b / 2, -d.h / 2, -ztf, false, fl);
      const zw = d.h / 2 - d.tf - 1e-6 * d.h, tw = z => tauAt(S.clamp(z, -zw, zw));
      web(-d.h / 2, d.h / 2, d.b / 2, true, tw);
      web(-d.h / 2, d.h / 2, -d.b / 2, false, tw);
      const yl = X(-d.b / 2 + d.tw / 2), yr = X(d.b / 2 - d.tw / 2), zT = Y(ztf), zB = Y(-ztf);
      flow(X(0) + 3, zT, yr - 4, zT, 3); flow(X(0) - 3, zT, yl + 4, zT, 3);
      flow(yr, zT + 4, yr, zB - 4, 5); flow(yl, zT + 4, yl, zB - 4, 5);
      flow(yr - 4, zB, X(0) + 3, zB, 3); flow(yl + 4, zB, X(0) - 3, zB, 3);
    } else if (shape === 'tube') {
      const Ro = d.d / 2, Rm = (d.d - d.t) / 2, cx = X(0), cy = Y(0);
      for (const side of [1, -1]) {
        const pts = lin(0, Math.PI, 90).map(th => [cx + side * Ro * s * Math.sin(th), cy - Ro * s * Math.cos(th), Vn * Rm * Rm * Math.sin(th) / I]);
        // normale radiale variable : tracé point par point
        const off = pts.map(([x, y, t], i) => { const th = Math.PI * i / 90, n = [side * Math.sin(th), -Math.cos(th)]; return [x + n[0] * t * kt, y + n[1] * t * kt]; });
        lay.dia.append(sv('path', { d: `M${f1(pts[0][0])} ${f1(pts[0][1])} ` + off.map(p => `L${f1(p[0])} ${f1(p[1])}`).join(' ') + ' ' + pts.slice().reverse().map(p => `L${f1(p[0])} ${f1(p[1])}`).join(' ') + 'Z', class: 'sh-area' }));
        lay.dia.append(sv('path', { d: pts.map((p, i) => i % 5 === 0 ? `M${f1(p[0])} ${f1(p[1])} L${f1(off[i][0])} ${f1(off[i][1])}` : '').join(' '), class: 'sh-hatch' }), sv('path', { d: 'M' + off.map(p => f1(p[0]) + ' ' + f1(p[1])).join('L'), class: 'sh-curve' }));
        labels.push([off[45][0] + side * 8, off[45][1], pts[45][2], [side, 0]]);
        // flux du haut vers le bas de chaque côté
        let dd = '';
        for (let k = 1; k < 6; k++) {
          const th = Math.PI * k / 6, x = cx + side * Rm * s * Math.sin(th), y = cy - Rm * s * Math.cos(th);
          const ang = Math.atan2(Math.sin(th), side * Math.cos(th));
          dd += `M${f1(x - 6 * Math.cos(ang))} ${f1(y - 6 * Math.sin(ang))} L${f1(x + 6 * Math.cos(ang))} ${f1(y + 6 * Math.sin(ang))} ${arrowHead(x + 6 * Math.cos(ang), y + 6 * Math.sin(ang), ang, 4)} `;
        }
        lay.fl.append(sv('path', { d: dd, class: 'sh-flow' }));
      }
    } else {
      // sections pleines symétriques : τ(z) reporté à partir des deux bords
      const eps = 1e-6 * (z1 - z0), zsS = lin(z0 + eps, z1 - eps, 80);
      for (const side of [1, -1]) {
        const pts = zsS.map(z => { const b = G().widthAt(polys, z); return [X(side * b / 2), Y(z), tauAt(z)]; });
        wall(pts, [side, 0], side > 0 ? 'max' : null);
      }
      flow(X(0), Y(z1) + 10, X(0), Y(z0) - 10, 4);
    }
    // valeurs
    labels.forEach(([x, y, t, n]) => lay.lab.append(sv('text', { x: f1(x), y: f1(y + (n[1] > 0 ? 10 : n[1] < 0 ? -2 : 4)), class: 'sh-val', 'text-anchor': n[0] > 0 ? 'start' : n[0] < 0 ? 'end' : 'middle' }, `${S.fmt(t, 1)} MPa`)));
    // axe neutre et effort tranchant
    lay.dia.prepend(sv('line', { x1: f1(X(y0) - 8), y1: f1(Y(P.zg)), x2: f1(X(y1) + 8), y2: f1(Y(P.zg)), class: 'sec-axis' }));
    const xv = 22;
    lay.lab.append(sv('path', { d: `M${xv} ${f1(H / 2 - 40)} V${f1(H / 2 + 40)} ${arrowHead(xv, H / 2 + 40, Math.PI / 2, 7)}`, class: 'sh-v' }));
    lay.lab.append(sv('text', { x: xv + 8, y: f1(H / 2 + 4), class: 'sh-vt' }, 'V'));
    return g;
  }

  /* ================================================================ torsion */
  // rectangle plein, côtés a ≥ b : solution exacte en série (Saint-Venant)
  function rectTorsion(a, b) {
    if (a < b) [a, b] = [b, a];
    let sJ = 0, sT = 0;
    for (let n = 1; n < 60; n += 2) {
      const x = n * Math.PI * a / (2 * b);
      sJ += Math.tanh(x) / n ** 5;
      sT += 1 / (n * n * Math.cosh(Math.min(x, 700)));
    }
    const J = a * b ** 3 / 3 * (1 - 192 / Math.PI ** 5 * (b / a) * sJ);
    const k = b * (1 - 8 / Math.PI ** 2 * sT);   // τmax = G·θ·k, au milieu des grands côtés
    return { J, tauPerT: k / J, a, b };
  }
  const TORSION = {
    rect: {
      name: 'Rectangle plein', dims: [['b', 'Largeur b', 200], ['h', 'Hauteur h', 400]],
      calc: d => { const r = rectTorsion(d.h, d.b); return { J: r.J, tauPerT: r.tauPerT, A: d.b * d.h, where: 'au milieu des grands côtés', formula: 'J = k₁·a·b³ (série de Saint-Venant), τmax = T/(k₂·a·b²)' }; }
    },
    cercle: {
      name: 'Cercle plein', dims: [['d', 'Diamètre d', 200]],
      calc: d => { const J = Math.PI * d.d ** 4 / 32; return { J, tauPerT: d.d / 2 / J, A: Math.PI * d.d ** 2 / 4, where: 'en périphérie', formula: 'J = πd⁴/32, τmax = 16T/(πd³)' }; }
    },
    tube: {
      name: 'Tube circulaire fermé', dims: [['d', 'Diamètre d', 219], ['t', 'Épaisseur t', 8]],
      calc: d => { const di = Math.max(0, d.d - 2 * d.t), J = Math.PI * (d.d ** 4 - di ** 4) / 32; return { J, tauPerT: d.d / 2 / J, A: Math.PI * (d.d ** 2 - di ** 2) / 4, where: 'en paroi extérieure', formula: 'J = π(d⁴ − dᵢ⁴)/32, τmax = T·d/(2J)' }; }
    },
    caisson: {
      name: 'Caisson mince fermé (Bredt)', dims: [['b', 'Largeur b', 200], ['h', 'Hauteur h', 300], ['tw', 'Âmes tw', 10], ['tf', 'Semelles tf', 12]],
      calc: d => {
        const bm = d.b - d.tw, hm = d.h - d.tf, Am = bm * hm, ds = 2 * bm / d.tf + 2 * hm / d.tw;
        const J = 4 * Am * Am / ds;
        return { J, tauPerT: 1 / (2 * Am * Math.min(d.tw, d.tf)), A: d.b * d.h - (d.b - 2 * d.tw) * (d.h - 2 * d.tf), Am, where: 'dans la paroi la plus mince', formula: 'J = 4Aₘ²/∮ds/t, τ = T/(2Aₘ·t) (flux q = T/2Aₘ constant)' };
      }
    },
    ouvertI: {
      name: 'Profil en I (section ouverte)', dims: [['h', 'Hauteur h', 300], ['b', 'Largeur b', 150], ['tw', 'Âme tw', 7.1], ['tf', 'Semelles tf', 10.7]],
      calc: d => {
        const J = (2 * d.b * d.tf ** 3 + (d.h - 2 * d.tf) * d.tw ** 3) / 3;
        return { J, tauPerT: Math.max(d.tw, d.tf) / J, A: 2 * d.b * d.tf + (d.h - 2 * d.tf) * d.tw, where: 'dans la paroi la plus épaisse', formula: 'J ≈ Σ bᵢ·tᵢ³/3, τmax = T·t_max/J' };
      }
    },
    fendu: {
      name: 'Tube fendu (section ouverte)', dims: [['d', 'Diamètre d', 219], ['t', 'Épaisseur t', 8]],
      calc: d => { const dm = d.d - d.t, J = Math.PI * dm * d.t ** 3 / 3; return { J, tauPerT: d.t / J, A: Math.PI * dm * d.t, where: 'sur les deux faces de la paroi', formula: 'J = π·dₘ·t³/3, τmax = T·t/J' }; }
    }
  };

  // schéma de la section avec le sens de circulation des contraintes
  function drawTorsion(kind, d) {
    const W = 360, H = 300, g = sv('svg', { viewBox: `0 0 ${W} ${H}`, class: 'diag sec-draw' }), cx = W / 2, cy = H / 2;
    const P = (dd, cls) => g.append(sv('path', { d: dd, class: cls }));
    const loopArrows = (pts, n, cls, rev) => {    // flèches le long d'un contour fermé
      const L = [];
      let tot = 0;
      for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]); L.push(l); tot += l; }
      let d = '';
      for (let k = 0; k < n; k++) {
        let s = tot * (k + 0.5) / n, i = 0;
        while (s > L[i]) { s -= L[i]; i++; }
        const a = pts[i], b = pts[(i + 1) % pts.length], t = s / L[i];
        const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
        let ang = Math.atan2(b[1] - a[1], b[0] - a[0]); if (rev) ang += Math.PI;
        d += `M${f1(x - 9 * Math.cos(ang))} ${f1(y - 9 * Math.sin(ang))} L${f1(x)} ${f1(y)} ${arrowHead(x, y, ang)} `;
      }
      P(d, cls);
    };
    const circlePts = (r, n = 72) => [...Array(n)].map((_, k) => [cx + r * Math.cos(-2 * Math.PI * k / n), cy + r * Math.sin(-2 * Math.PI * k / n)]);
    const rectPts = (w, h) => [[cx - w / 2, cy + h / 2], [cx + w / 2, cy + h / 2], [cx + w / 2, cy - h / 2], [cx - w / 2, cy - h / 2]];
    if (kind === 'rect') {
      const k = Math.min(220 / d.b, 220 / d.h), w = d.b * k, h = d.h * k;
      P(`M${f1(cx - w / 2)} ${f1(cy - h / 2)} h${f1(w)} v${f1(h)} h${f1(-w)} Z`, 'sec-fill sec-edge2');
      loopArrows(rectPts(w - 16, h - 16), 12, 'to-ar');
      const long = h >= w;
      const x = long ? cx + w / 2 : cx, y = long ? cy : cy - h / 2;
      g.append(sv('circle', { cx: f1(x), cy: f1(y), r: 4, class: 'sh-dot' }));
      g.append(sv('text', { x: f1(x + 8), y: f1(y - 6), class: 'sec-t' }, 'τmax'));
    } else if (kind === 'cercle' || kind === 'tube') {
      const r = 110, ri = kind === 'tube' ? r * Math.max(0, d.d - 2 * d.t) / d.d : 0;
      P(`M${cx + r} ${cy} A${r} ${r} 0 1 0 ${cx - r} ${cy} A${r} ${r} 0 1 0 ${cx + r} ${cy} Z` + (ri > 0 ? ` M${f1(cx + ri)} ${cy} A${f1(ri)} ${f1(ri)} 0 1 1 ${f1(cx - ri)} ${cy} A${f1(ri)} ${f1(ri)} 0 1 1 ${f1(cx + ri)} ${cy} Z` : ''), 'sec-fill sec-edge2');
      loopArrows(circlePts(r - 8), 14, 'to-ar');
      // répartition linéaire de τ le long d'un rayon
      P(`M${cx} ${cy} L${cx} ${cy - r} M${f1(cx + (ri / r) * 40)} ${f1(cy - ri)} L${cx + 40} ${cy - r} L${cx} ${cy - r}` + (ri > 0 ? ` M${cx} ${f1(cy - ri)} L${f1(cx + (ri / r) * 40)} ${f1(cy - ri)}` : ` M${cx} ${cy} L${cx + 40} ${cy - r}`), 'to-tau');
      g.append(sv('text', { x: cx + 44, y: f1(cy - r + 4), class: 'sec-t' }, 'τmax'));
    } else if (kind === 'caisson') {
      const k = Math.min(220 / d.b, 220 / d.h), w = d.b * k, h = d.h * k, tw = Math.max(3, d.tw * k), tf = Math.max(3, d.tf * k);
      P(`M${f1(cx - w / 2)} ${f1(cy - h / 2)} h${f1(w)} v${f1(h)} h${f1(-w)} Z M${f1(cx - w / 2 + tw)} ${f1(cy - h / 2 + tf)} v${f1(h - 2 * tf)} h${f1(w - 2 * tw)} v${f1(-(h - 2 * tf))} Z`, 'sec-fill sec-edge2');
      P(`M${f1(cx - w / 2 + tw / 2)} ${f1(cy - h / 2 + tf / 2)} h${f1(w - tw)} v${f1(h - tf)} h${f1(-(w - tw))} Z`, 'to-mid');
      loopArrows(rectPts(w - tw, h - tf), 10, 'to-ar');
      g.append(sv('text', { x: cx, y: cy + 4, class: 'sec-t', 'text-anchor': 'middle' }, 'q = T / 2Aₘ'));
    } else if (kind === 'ouvertI') {
      const k = Math.min(200 / d.b, 230 / d.h), w = d.b * k, h = d.h * k, tw = Math.max(5, d.tw * k), tf = Math.max(5, d.tf * k);
      P(`M${f1(cx - w / 2)} ${f1(cy - h / 2)} h${f1(w)} v${f1(tf)} h${f1(-(w - tw) / 2)} v${f1(h - 2 * tf)} h${f1((w - tw) / 2)} v${f1(tf)} h${f1(-w)} v${f1(-tf)} h${f1((w - tw) / 2)} v${f1(-(h - 2 * tf))} h${f1(-(w - tw) / 2)} Z`, 'sec-fill sec-edge2');
      // circulation dans l'épaisseur de chaque paroi
      const wall = (x0, y0, x1, y1, t) => { const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy), nx = -dy / l * t * 0.28, ny = dx / l * t * 0.28; loopArrows([[x0 + nx, y0 + ny], [x1 + nx, y1 + ny], [x1 - nx, y1 - ny], [x0 - nx, y0 - ny]], 6, 'to-ar2'); };
      wall(cx - w / 2 + 6, cy - h / 2 + tf / 2, cx + w / 2 - 6, cy - h / 2 + tf / 2, Math.max(tf, 14));
      wall(cx - w / 2 + 6, cy + h / 2 - tf / 2, cx + w / 2 - 6, cy + h / 2 - tf / 2, Math.max(tf, 14));
      wall(cx, cy - h / 2 + tf + 6, cx, cy + h / 2 - tf - 6, Math.max(tw, 14));
      g.append(sv('text', { x: cx + 14, y: cy + 4, class: 'sec-tq' }, 'circulation dans l’épaisseur'));
    } else {
      const r = 105, t = Math.max(6, 210 * d.t / d.d), a0 = -Math.PI / 2 + 0.08, a1 = 1.5 * Math.PI - 0.08;
      const arc = (rr, from, to) => { const n = 60, pts = []; for (let k = 0; k <= n; k++) { const a = from + (to - from) * k / n; pts.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]); } return pts; };
      const outer = arc(r + t / 2, a0, a1), inner = arc(r - t / 2, a1, a0);
      P('M' + [...outer, ...inner].map(p => f1(p[0]) + ' ' + f1(p[1])).join('L') + 'Z', 'sec-fill sec-edge2');
      loopArrows([...arc(r + t * 0.25, a0 + 0.05, a1 - 0.05), ...arc(r - t * 0.25, a1 - 0.05, a0 + 0.05)], 16, 'to-ar2');
      g.append(sv('text', { x: cx, y: cy - r - t - 6, class: 'sec-tq', 'text-anchor': 'middle' }, 'fente'));
      g.append(sv('text', { x: cx, y: cy + 4, class: 'sec-tq', 'text-anchor': 'middle' }, 'circulation dans l’épaisseur'));
    }
    return g;
  }

  // « même quantité de matière » : rigidité de torsion de sections d'aire égale, relative au cercle plein
  function compare(A) {
    const items = [];
    const dC = Math.sqrt(4 * A / Math.PI); items.push(['Cercle plein', Math.PI * dC ** 4 / 32]);
    { const b = Math.sqrt(A / 2); items.push(['Rectangle plein h = 2b', rectTorsion(2 * b, b).J]); }
    { const dt = Math.sqrt(A / (Math.PI * 0.05 * 0.95)), t = dt / 20, dm = dt - t; items.push(['Tube fermé d/t = 20', Math.PI * (dt ** 4 - (dt - 2 * t) ** 4) / 32]); items.push(['Même tube fendu', Math.PI * dm * t ** 3 / 3]); }
    { const b = Math.sqrt(A / (4 * 0.05 * 0.95)), t = b / 20, bm = b - t; items.push(['Caisson carré b/t = 20', 4 * bm ** 4 / (4 * bm / t)]); }
    { const tf = Math.sqrt(A / (2 * 12 + 1.9 * 12 * 0.6)), b = 12 * tf, h = 2 * b, tw = 0.6 * tf; items.push(['Profil en I (h = 2b)', (2 * b * tf ** 3 + (h - 2 * tf) * tw ** 3) / 3]); }
    const ref = items[0][1], max = Math.log10(Math.max(...items.map(i => i[1] / ref)) * 1.4), min = Math.log10(Math.min(...items.map(i => i[1] / ref)) / 1.4);
    return el('div', { class: 'to-cmp' }, items.map(([n, J]) => {
      const r = J / ref, w = 100 * (Math.log10(r) - min) / (max - min);
      return el('div', { class: 'to-row' }, el('span', { class: 'to-n' }, n), el('div', { class: 'to-bar' }, el('i', { style: `width:${w.toFixed(1)}%`, class: /fendu|I \(/.test(n) ? 'open' : '' })), el('span', { class: 'to-v' }, `× ${S.fmt(r, r < 1 ? 3 : r < 10 ? 2 : 0)}`));
    }), el('small', { class: 'muted' }, 'Rigidité de torsion G·J de sections de même aire (même poids), rapportée au cercle plein ; échelle logarithmique. Les sections fermées sont des dizaines à des centaines de fois plus raides que les sections ouvertes.'));
  }

  S.pages.cisaillement = function (root) {
    const st = Object.assign({ mode: 'V', shear: 'I', tors: 'caisson', V: 100, T: 10, mat: 'acier', dims: {} }, S.store.get('cisaillement', {}));
    const persist = () => S.store.set('cisaillement', st);
    const dom = { side: el('div'), main: el('div', { class: 'views' }) };
    let raf = 0;
    const later = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; render(); persist(); }); };
    const key = () => st.mode + ':' + (st.mode === 'V' ? st.shear : st.tors);
    const defs = () => st.mode === 'V' ? G().SHAPES[st.shear].dims : TORSION[st.tors].dims;
    const dimsOf = () => { const d = Object.assign({}, st.dims[key()] || {}); defs().forEach(([k, , v]) => { if (!(d[k] > 0)) d[k] = v; }); return (st.dims[key()] = d); };
    const step = (n, t) => el('h4', {}, el('span', { class: 'step' }, n), t);

    function renderSide() {
      dom.side.innerHTML = '';
      const modeSel = el('div', { class: 'seg' }, [['V', 'Effort tranchant'], ['T', 'Torsion']].map(([k, l]) =>
        el('button', { class: st.mode === k ? 'on' : '', onclick: () => { st.mode = k; persist(); renderSide(); render(); } }, l)));
      const items = st.mode === 'V' ? SHEAR_SHAPES.map(id => ({ id, label: G().SHAPES[id].name, svg: '' })) : Object.entries(TORSION).map(([id, t]) => ({ id, label: t.name, svg: '' }));
      const sel = el('select', { onchange: e => { if (st.mode === 'V') st.shear = e.target.value; else st.tors = e.target.value; persist(); renderSide(); render(); } },
        items.map(it => el('option', { value: it.id, selected: it.id === (st.mode === 'V' ? st.shear : st.tors) }, it.label)));
      const d = dimsOf(), dims = el('div');
      defs().forEach(([k, l]) => dims.append(inputRow(l, 'mm', d[k], /^t/.test(k) ? 60 : 1500, v => { d[k] = v; later(); }, /^t/.test(k) ? 0.5 : 1)));
      const load = st.mode === 'V' ? inputRow('Effort tranchant V', 'kN', st.V, 2000, v => { st.V = v; later(); }) : inputRow('Moment de torsion T', 'kN·m', st.T, 200, v => { st.T = v; later(); }, 0.5);
      const mat = el('select', { onchange: e => { st.mat = e.target.value; later(); } }, Object.entries(S.MATERIALS).map(([k, m]) => el('option', { value: k, selected: k === st.mat }, m.name)));
      dom.side.append(
        el('div', { class: 'side-sec' }, step(1, 'Sollicitation'), modeSel),
        el('div', { class: 'side-sec' }, step(2, 'Section'), el('label', { class: 'in full' }, el('span', {}, 'Forme'), sel), dims),
        el('div', { class: 'side-sec' }, step(3, 'Effort'), load,
          st.mode === 'T' ? el('label', { class: 'in full', style: 'margin-top:8px' }, el('span', {}, 'Matériau (module G)'), mat) : null));
    }

    function render() {
      dom.main.innerHTML = '';
      const d = dimsOf();
      const k = (label, val, sub) => el('div', { class: 'kpi' }, el('b', {}, label), el('span', {}, val), el('small', {}, sub));
      if (st.mode === 'V') {
        const polys = G().SHAPES[st.shear].build(d), P = G().props(polys);
        if (!(P.A > 0 && P.Iy > 0)) { dom.main.append(el('p', { class: 'note' }, 'Géométrie invalide.')); return; }
        const prof = shearProfile(polys, P, st.V);
        const pm = prof.reduce((a, b) => (b.tau > a.tau ? b : a), prof[0]);
        const tG = prof.reduce((a, b) => (Math.abs(b.z - P.zg) < Math.abs(a.z - P.zg) ? b : a), prof[0]);
        const tmoy = st.V * 1e3 / P.A;
        const rows = [];
        const isI = /^(I|Id|T|caisson)$/.test(st.shear);
        if (st.shear === 'I' || st.shear === 'Id' || st.shear === 'T' || st.shear === 'caisson') {
          const hw = st.shear === 'Id' ? d.h - d.tfs - d.tfi : st.shear === 'T' ? d.h - d.tf : d.h - 2 * d.tf;
          const tw = st.shear === 'caisson' ? 2 * d.tw : d.tw;
          rows.push(['Approximation « âme seule »', `V / (h_w·t_w) = ${S.fmt(st.V * 1e3 / (hw * tw), 1)} MPa`, `écart avec τmax : ${S.fmt(100 * (st.V * 1e3 / (hw * tw) / pm.tau - 1), 0)} %`]);
        }
        if (st.shear === 'I') {
          const qf = st.V * 1e3 * (d.b / 2) * d.tf * (d.h - d.tf) / 2 / P.Iy;
          rows.push(['Semelles (cisaillement horizontal)', `τ = ${S.fmt(qf / d.tf, 1)} MPa à la jonction âme-semelle`, 'flux q = V·S/I_y, nul aux extrémités des semelles']);
        }
        dom.main.append(
          el('div', { class: 'kpis' },
            k('τmax', `${S.fmt(pm.tau, 1)} MPa`, `à ${S.fmt(pm.z - P.zg, 0)} mm de G`),
            k('τ moyen V/A', `${S.fmt(tmoy, 1)} MPa`, 'répartition uniforme fictive'),
            k('τmax / τmoyen', S.fmt(pm.tau / tmoy, 2), st.shear === 'rect' ? 'rectangle : 3/2' : st.shear === 'cercle' ? 'cercle : 4/3' : st.shear === 'tube' ? 'tube mince : 2' : 'dépend de la forme'),
            k('τ au centre G', `${S.fmt(tG.tau, 1)} MPa`, 'sur l\'axe neutre'),
            k('Aire A / I_y', `${S.fmt(P.A / 100, 1)} cm²`, `I_y = ${S.fmtAuto(P.Iy / 1e4)} cm⁴`)),
          el("div", { class: "sh-box" }, drawShear(st.shear, d, polys, P, st.V, pm.tau)),
          rows.length ? el('table', { class: 'tbl' }, el('tbody', {}, rows.map(r => el('tr', {}, el('td', {}, r[0]), el('td', {}, r[1]), el('td', { class: 'muted' }, r[2]))))) : null,
          el('p', { class: 'muted', style: 'font-size:12.5px' },
            'τ(z) = V·S(z) / (I_y·b(z)) : S(z) est le moment statique, par rapport à l\'axe neutre, de la partie de section située au-dessus de la cote z, b(z) la largeur de matière à cette cote. ',
            isI ? 'Dans les sections à parois minces, l\'âme reprend presque tout l\'effort tranchant ; la formule donne la composante verticale moyenne sur la largeur, le cisaillement horizontal des semelles s\'obtient par le flux q = V·S/I_y.' : 'La formule suppose τ uniforme sur la largeur b(z) : approximation de la théorie des poutres, très bonne pour les sections pleines élancées.'));
      } else {
        const t = TORSION[st.tors], r = t.calc(d), Gm = Gmod(st.mat);
        const tau = st.T * 1e6 * r.tauPerT, theta = st.T * 1e6 / (Gm * r.J) * 1000 * 180 / Math.PI;
        dom.main.append(
          el('div', { class: 'kpis' },
            k('Inertie de torsion J', `${S.fmtAuto(r.J / 1e4)} cm⁴`, 'constante de Saint-Venant I_t'),
            k('τmax', `${S.fmt(tau, 1)} MPa`, r.where),
            k('Rotation θ', `${S.fmt(theta, 2)} °/m`, 'θ = T / (G·J)'),
            k('Rigidité G·J', `${S.fmtAuto(Gm * r.J / 1e9)} kN·m²`, `G = ${S.fmt(Gm, 0)} MPa`),
            k('Aire A', `${S.fmt(r.A / 100, 1)} cm²`, r.Am ? `aire du feuillet moyen Aₘ = ${S.fmt(r.Am / 100, 0)} cm²` : 'matière de la section')),
          el('div', { class: 'grid2 to-grid' },
            el('figure', { class: 'to-fig' }, drawTorsion(st.tors, d), el('figcaption', {}, t.formula)),
            el('div', {}, el('h3', { class: 'lc-h' }, 'Même quantité de matière'), compare(r.A))),
          el('p', { class: 'muted', style: 'font-size:12.5px' },
            'Torsion uniforme de Saint-Venant (gauchissement libre). Les sections fermées font circuler les contraintes autour du feuillet moyen avec un grand bras de levier ; les sections ouvertes ne les font circuler que dans l\'épaisseur des parois. ',
            st.tors === 'ouvertI' ? 'Un profil en I dont le gauchissement est empêché (encastrement) résiste aussi par flexion opposée des semelles (torsion non uniforme, inertie de gauchissement I_w) : non pris en compte ici.' : ''));
      }
    }

    root.append(el('div', { class: 'page' },
      S.blockHead('09', 'Cisaillement et torsion', 'Comment l\'effort tranchant se répartit dans la hauteur d\'une section, et pourquoi un tube ou un caisson résiste beaucoup mieux à la torsion qu\'un profil ouvert de même poids.'),
      el('div', { class: 'solver sec' }, el('aside', { class: 'side' }, dom.side), dom.main)));
    renderSide(); render();
  };
})(window.S);
