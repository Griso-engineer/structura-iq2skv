/* Géométrie des sections planes, partagée par les onglets « Sections » et « Cisaillement et torsion ».
   Une section est une liste de contours polygonaux signés { pts: [[y, z], …], sign: +1 | −1 } (trous : −1),
   en mm, y horizontal et z vertical (axes de l'Eurocode : I_y = ∫z² dA, flexion autour de l'axe horizontal).
   Les contours courbes sont discrétisés finement (360 côtés pour un cercle : écart < 0,02 %). */
(function (S) {
  'use strict';
  const G = {};

  // intégrales d'un contour fermé (formules de Green), orientation quelconque, ramenées au sens positif
  function raw(pts) {
    let A = 0, Sy = 0, Sz = 0, Iyy = 0, Izz = 0, Iyz = 0;
    for (let i = 0, n = pts.length; i < n; i++) {
      const [y1, z1] = pts[i], [y2, z2] = pts[(i + 1) % n];
      const c = y1 * z2 - y2 * z1;
      A += c / 2;
      Sy += (y1 + y2) * c / 6;                         // ∫y dA
      Sz += (z1 + z2) * c / 6;                         // ∫z dA
      Iyy += (y1 * y1 + y1 * y2 + y2 * y2) * c / 12;  // ∫y² dA
      Izz += (z1 * z1 + z1 * z2 + z2 * z2) * c / 12;  // ∫z² dA
      Iyz += (y1 * z2 + 2 * y1 * z1 + 2 * y2 * z2 + y2 * z1) * c / 24;
    }
    const s = A < 0 ? -1 : 1;
    return { A: s * A, Sy: s * Sy, Sz: s * Sz, Iyy: s * Iyy, Izz: s * Izz, Iyz: s * Iyz };
  }
  function sum(polys) {
    const t = { A: 0, Sy: 0, Sz: 0, Iyy: 0, Izz: 0, Iyz: 0 };
    polys.forEach(p => { const r = raw(p.pts); for (const k in t) t[k] += p.sign * r[k]; });
    return t;
  }
  // garde la partie du contour où a·y + b·z + c ≥ 0 (Sutherland–Hodgman)
  function clip(pts, a, b, c) {
    const out = [], f = p => a * p[0] + b * p[1] + c;
    for (let i = 0, n = pts.length; i < n; i++) {
      const P = pts[i], Q = pts[(i + 1) % n], fp = f(P), fq = f(Q);
      if (fp >= 0) out.push(P);
      if ((fp >= 0) !== (fq >= 0)) { const t = fp / (fp - fq); out.push([P[0] + (Q[0] - P[0]) * t, P[1] + (Q[1] - P[1]) * t]); }
    }
    return out;
  }
  G.clip = (polys, a, b, c) => polys.map(p => ({ pts: clip(p.pts, a, b, c), sign: p.sign })).filter(p => p.pts.length >= 3);
  G.sum = sum;

  // enveloppe convexe (chaîne monotone d'Andrew), sens trigonométrique
  function hull(pts) {
    const P = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], up = [];
    for (const p of P) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 1e-9) lo.pop(); lo.push(p); }
    for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 1e-9) up.pop(); up.push(p); }
    return lo.slice(0, -1).concat(up.slice(0, -1));
  }

  /* Caractéristiques complètes. Renvoie (mm, mm², mm³, mm⁴) :
     A, yg, zg, Iy (axe horizontal), Iz, Iyz, I1 ≥ I2 et angle des axes principaux, iy, iz,
     zmax/zmin et ymax/ymin depuis G, Wel, Wpl, noyau central (polygone en coordonnées centrées). */
  G.props = function (polys) {
    const t = sum(polys);
    const A = t.A, yg = t.Sy / A, zg = t.Sz / A;
    const Iy = t.Izz - A * zg * zg, Iz = t.Iyy - A * yg * yg, Iyz = t.Iyz - A * yg * zg;
    const all = polys.filter(p => p.sign > 0).flatMap(p => p.pts);
    const zs = all.map(p => p[1] - zg), ys = all.map(p => p[0] - yg);
    const zmax = Math.max(...zs), zmin = Math.min(...zs), ymax = Math.max(...ys), ymin = Math.min(...ys);
    // axes principaux : valeurs propres de J = [[Iz, Iyz], [Iyz, Iy]] ; l'inertie autour d'un axe vaut ∫(n·p)² avec n normale à l'axe
    const m = (Iy + Iz) / 2, r = Math.hypot((Iy - Iz) / 2, Iyz);
    const I1 = m + r, I2 = m - r;
    // angle (depuis l'horizontale) de l'axe principal fort u : sa normale n est le vecteur propre de J pour I1
    let nU = Math.abs(Iyz) < 1e-9 * (I1 || 1) ? (Iy >= Iz ? [0, 1] : [1, 0]) : [Iyz, I1 - Iz];
    const ln = Math.hypot(nU[0], nU[1]); nU = [nU[0] / ln, nU[1] / ln];
    let theta = Math.atan2(-nU[0], nU[1]);            // axe u ⟂ n
    if (theta > Math.PI / 2) theta -= Math.PI; if (theta <= -Math.PI / 2) theta += Math.PI;
    // module plastique : axe neutre plastique partageant l'aire en deux (bissection), puis ∫|d| dA
    const plastic = (dir) => {
      // dir 'y' : axe horizontal z = cte ; 'z' : axe vertical y = cte
      const lo0 = dir === 'y' ? zmin + zg : ymin + yg, hi0 = dir === 'y' ? zmax + zg : ymax + yg;
      const part = c => dir === 'y' ? G.clip(polys, 0, 1, -c) : G.clip(polys, 1, 0, -c);
      let lo = lo0, hi = hi0;
      for (let k = 0; k < 60; k++) { const c = (lo + hi) / 2; if (sum(part(c)).A > A / 2) lo = c; else hi = c; }
      const c = (lo + hi) / 2, up = sum(part(c)), dn = { A: A - up.A, Sy: t.Sy - up.Sy, Sz: t.Sz - up.Sz };
      const W = dir === 'y' ? (up.Sz - c * up.A) + (c * dn.A - dn.Sz) : (up.Sy - c * up.A) + (c * dn.A - dn.Sy);
      return { W, c };
    };
    const py = plastic('y'), pz = plastic('z');
    // noyau central : antipôles des côtés de l'enveloppe convexe, e = −J·n / A avec n·p = 1 sur le côté
    const H = hull(all.map(p => [p[0] - yg, p[1] - zg]));
    const kern = [];
    for (let i = 0; i < H.length; i++) {
      const [y1, z1] = H[i], [y2, z2] = H[(i + 1) % H.length];
      const det = y1 * z2 - y2 * z1;
      if (Math.abs(det) < 1e-12) continue;
      const n = [(z2 - z1) / det, (y1 - y2) / det];
      kern.push([-(Iz * n[0] + Iyz * n[1]) / A, -(Iyz * n[0] + Iy * n[1]) / A]);
    }
    return {
      A, yg, zg, Iy, Iz, Iyz, I1, I2, theta, Ip: Iy + Iz,
      iy: Math.sqrt(Iy / A), iz: Math.sqrt(Iz / A),
      zmax, zmin, ymax, ymin, v: zmax, vp: -zmin,
      WyTop: Iy / zmax, WyBot: Iy / -zmin, WzR: Iz / ymax, WzL: Iz / -ymin,
      Wely: Iy / Math.max(zmax, -zmin), Welz: Iz / Math.max(ymax, -ymin),
      Wply: py.W, Wplz: pz.W, zpl: py.c - zg, ypl: pz.c - yg, kern, hull: H
    };
  };

  // largeur cumulée de matière à la cote z (intersections d'une horizontale avec les contours)
  G.widthAt = function (polys, z) {
    let w = 0;
    polys.forEach(p => {
      const xs = [], n = p.pts.length;
      for (let i = 0; i < n; i++) {
        const [y1, z1] = p.pts[i], [y2, z2] = p.pts[(i + 1) % n];
        if ((z1 > z) !== (z2 > z)) xs.push(y1 + (y2 - y1) * (z - z1) / (z2 - z1));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) w += p.sign * (xs[k + 1] - xs[k]);
    });
    return w;
  };
  // moment statique, par rapport à l'axe neutre zg, de la partie située au-dessus de la cote z
  G.staticAbove = function (polys, z, zg) { const s = sum(G.clip(polys, 0, 1, -z)); return s.Sz - zg * s.A; };

  /* ---------- formes paramétrées (mm) */
  const R = (y0, z0, b, h, sign = 1) => ({ pts: [[y0, z0], [y0 + b, z0], [y0 + b, z0 + h], [y0, z0 + h]], sign });
  const circ = (yc, zc, r, sign = 1, n = 360, a0 = 0, a1 = 2 * Math.PI) => {
    const pts = [], full = Math.abs(a1 - a0 - 2 * Math.PI) < 1e-9, m = full ? n : n + 1;
    for (let k = 0; k < m; k++) { const a = a0 + (a1 - a0) * k / n; pts.push([yc + r * Math.cos(a), zc + r * Math.sin(a)]); }
    return { pts, sign };
  };
  G.R = R; G.circ = circ;
  const pos = v => Math.max(0.1, +v || 0);

  G.SHAPES = {
    rect: {
      name: 'Rectangle plein', dims: [['b', 'Largeur b', 200], ['h', 'Hauteur h', 400]],
      build: d => [R(-d.b / 2, -d.h / 2, d.b, d.h)],
      form: { A: 'bh', Iy: 'bh³/12', Iz: 'hb³/12', Wely: 'bh²/6', Wply: 'bh²/4', kern: 'noyau : losange de demi-diagonales h/6 et b/6' }
    },
    caisson: {
      name: 'Rectangle creux, caisson', dims: [['b', 'Largeur b', 200], ['h', 'Hauteur h', 300], ['tw', 'Âmes tw', 10], ['tf', 'Semelles tf', 12]],
      build: d => { const tw = Math.min(pos(d.tw), d.b / 2 - 0.5), tf = Math.min(pos(d.tf), d.h / 2 - 0.5); return [R(-d.b / 2, -d.h / 2, d.b, d.h), R(-d.b / 2 + tw, -d.h / 2 + tf, d.b - 2 * tw, d.h - 2 * tf, -1)]; },
      form: { A: 'bh − b′h′', Iy: '(bh³ − b′h′³)/12' }
    },
    cercle: {
      name: 'Cercle plein', dims: [['d', 'Diamètre d', 200]],
      build: d => [circ(0, 0, d.d / 2)],
      form: { A: 'πd²/4', Iy: 'πd⁴/64', Wely: 'πd³/32', Wply: 'd³/6', kern: 'noyau : cercle de rayon d/8' }
    },
    tube: {
      name: 'Tube circulaire', dims: [['d', 'Diamètre d', 219], ['t', 'Épaisseur t', 8]],
      build: d => [circ(0, 0, d.d / 2), circ(0, 0, Math.max(0, d.d / 2 - pos(d.t)), -1)],
      form: { A: 'π(d² − dᵢ²)/4', Iy: 'π(d⁴ − dᵢ⁴)/64', kern: 'noyau : cercle de rayon (d² + dᵢ²)/(8d)' }
    },
    I: {
      name: 'Profil en I symétrique', dims: [['h', 'Hauteur h', 300], ['b', 'Largeur b', 150], ['tw', 'Âme tw', 7.1], ['tf', 'Semelles tf', 10.7]],
      build: d => { const tf = Math.min(pos(d.tf), d.h / 2 - 0.5), tw = Math.min(pos(d.tw), d.b); return [R(-d.b / 2, d.h / 2 - tf, d.b, tf), R(-tw / 2, -d.h / 2 + tf, tw, d.h - 2 * tf), R(-d.b / 2, -d.h / 2, d.b, tf)]; },
      form: { A: '2b·tf + (h − 2tf)·tw', Iy: '[bh³ − (b − tw)(h − 2tf)³]/12' }
    },
    Id: {
      name: 'Profil en I dissymétrique', dims: [['h', 'Hauteur h', 600], ['bs', 'Semelle sup. b', 300], ['tfs', 'Épaisseur sup.', 20], ['bi', 'Semelle inf. b', 450], ['tfi', 'Épaisseur inf.', 30], ['tw', 'Âme tw', 12]],
      build: d => { const ts = pos(d.tfs), ti = pos(d.tfi), tw = pos(d.tw), hw = Math.max(1, d.h - ts - ti); return [R(-d.bs / 2, d.h - ts, d.bs, ts), R(-tw / 2, ti, tw, hw), R(-d.bi / 2, 0, d.bi, ti)]; }
    },
    T: {
      name: 'Té', dims: [['h', 'Hauteur h', 200], ['b', 'Largeur b', 200], ['tw', 'Âme tw', 12], ['tf', 'Table tf', 16]],
      build: d => { const tf = Math.min(pos(d.tf), d.h - 0.5); return [R(-d.b / 2, d.h - tf, d.b, tf), R(-pos(d.tw) / 2, 0, pos(d.tw), d.h - tf)]; }
    },
    U: {
      name: 'Profil en U', dims: [['h', 'Hauteur h', 200], ['b', 'Largeur b', 75], ['tw', 'Âme tw', 8.5], ['tf', 'Ailes tf', 11.5]],
      build: d => { const tf = Math.min(pos(d.tf), d.h / 2 - 0.5), tw = Math.min(pos(d.tw), d.b - 0.5); return [R(0, d.h - tf, d.b, tf), R(0, tf, tw, d.h - 2 * tf), R(0, 0, d.b, tf)]; }
    },
    L: {
      name: 'Cornière', dims: [['h', 'Aile verticale h', 150], ['b', 'Aile horizontale b', 100], ['t', 'Épaisseur t', 12]],
      build: d => { const t = Math.min(pos(d.t), d.b - 0.5, d.h - 0.5); return [{ pts: [[0, 0], [d.b, 0], [d.b, t], [t, t], [t, d.h], [0, d.h]], sign: 1 }]; }
    },
    triangle: {
      name: 'Triangle isocèle', dims: [['b', 'Base b', 300], ['h', 'Hauteur h', 300]],
      build: d => [{ pts: [[-d.b / 2, 0], [d.b / 2, 0], [0, d.h]], sign: 1 }],
      form: { A: 'bh/2', Iy: 'bh³/36', Iz: 'hb³/48', kern: 'G à h/3 de la base' }
    },
    trapeze: {
      name: 'Trapèze', dims: [['B', 'Grande base B', 400], ['b', 'Petite base b', 200], ['h', 'Hauteur h', 300]],
      build: d => [{ pts: [[-d.B / 2, 0], [d.B / 2, 0], [d.b / 2, d.h], [-d.b / 2, d.h]], sign: 1 }],
      form: { A: 'h(B + b)/2', Iy: 'h³(B² + 4Bb + b²)/[36(B + b)]' }
    },
    hexagone: {
      name: 'Hexagone régulier', dims: [['a', 'Côté a', 120]],
      build: d => [{ pts: [...Array(6)].map((_, k) => [d.a * Math.cos(k * Math.PI / 3), d.a * Math.sin(k * Math.PI / 3)]), sign: 1 }],
      form: { A: '3√3·a²/2', Iy: '5√3·a⁴/16' }
    },
    demicercle: {
      name: 'Demi-cercle', dims: [['d', 'Diamètre d', 300]],
      build: d => [circ(0, 0, d.d / 2, 1, 360, 0, Math.PI)],
      form: { A: 'πd²/8', kern: 'G à 2d/(3π) de la base' }
    },
    compo: {
      name: 'Rectangles assemblés', dims: [], compo: true,
      build: d => (d.rects || []).filter(r => r.b > 0 && r.h > 0).map(r => R(r.y - r.b / 2, r.z, r.b, r.h, r.vide ? -1 : 1))
    }
  };
  // section composée par défaut : poutre en Té en béton armé (table de compression + nervure)
  G.COMPO_DEFAULT = [{ b: 1200, h: 150, y: 0, z: 550 }, { b: 300, h: 550, y: 0, z: 0 }];

  S.secgeo = G;
})(window.S);
