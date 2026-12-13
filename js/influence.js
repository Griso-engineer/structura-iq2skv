/* Lignes d'influence et enveloppes sous charges mobiles, pour le solveur RDM.
   Une charge verticale unité (1 kN, vers le bas) parcourt le « chemin de roulement » (barres qui portent les charges
   réparties du modèle, ou à défaut les barres peu inclinées) ; pour chaque position on résout le modèle complet et l'on
   relève les réactions et les efforts N, V, M aux sections de toutes les barres. La ligne d'influence d'une grandeur est
   la courbe de cette grandeur en fonction de la position de la charge ; l'enveloppe donne, en chaque section, l'effet
   maximal d'une charge concentrée P placée au pire endroit et d'une charge répartie q placée sur les zones défavorables. */
(function (S) {
  'use strict';
  const el = S.el, sv = S.svg;
  const f1 = v => (+v).toFixed(1);
  const NS = 8;                       // sections relevées par barre : ξ = 0, 1/8 … 1

  function pathOf(model) {
    const L = e => { const a = model.nodes[e.n1 - 1], b = model.nodes[e.n2 - 1]; return [a, b, Math.hypot(b.x - a.x, b.y - a.y)]; };
    let ids = new Set();
    (model.eloads || []).forEach(l => { if (l.type !== 'point' && l.dir !== 'gx') ids.add(l.elem); });
    (model.dispLoads || []).forEach(d => (d.elems || []).forEach(i => ids.add(i)));
    if (!ids.size) model.elems.forEach((e, i) => { const [a, b, l] = L(e); if (Math.abs(b.y - a.y) < 0.5 * l) ids.add(i + 1); });
    return [...ids].filter(i => model.elems[i - 1]).sort((i, j) => {
      const ei = model.elems[i - 1], ej = model.elems[j - 1];
      const xi = Math.min(model.nodes[ei.n1 - 1].x, model.nodes[ei.n2 - 1].x), xj = Math.min(model.nodes[ej.n1 - 1].x, model.nodes[ej.n2 - 1].x);
      return xi - xj;
    });
  }

  // valeur d'un diagramme d'une barre à l'abscisse x (interpolation linéaire, côté gauche aux discontinuités)
  function at(e, arr, x) {
    const xs = e.xs;
    let k = 0;
    while (k < xs.length - 2 && xs[k + 1] < x - 1e-9) k++;
    const t = xs[k + 1] > xs[k] ? (x - xs[k]) / (xs[k + 1] - xs[k]) : 0;
    return arr[k] + (arr[k + 1] - arr[k]) * S.clamp(t, 0, 1);
  }

  function compute(model) {
    const path = pathOf(model);
    if (!path.length) return { error: 'Aucune barre ne peut servir de chemin de roulement.' };
    const base = JSON.parse(JSON.stringify(model));
    base.nloads = []; base.eloads = []; base.dispLoads = []; base.selfWeight = false;
    const len = i => { const e = base.elems[i - 1], a = base.nodes[e.n1 - 1], b = base.nodes[e.n2 - 1]; return Math.hypot(b.x - a.x, b.y - a.y); };
    const Ltot = path.reduce((s, i) => s + len(i), 0);
    const pos = [];
    path.forEach((i, k) => {
      const e = base.elems[i - 1], a = base.nodes[e.n1 - 1], b = base.nodes[e.n2 - 1], L = len(i);
      const m = Math.max(4, Math.ceil(140 * L / Ltot));
      for (let j = (k > 0 && pos.length && Math.abs(pos[pos.length - 1].x - Math.min(a.x, b.x)) < 1e-9) ? 1 : 0; j <= m; j++) {
        const t = j / m;
        pos.push({ elem: i, a: t * L, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      }
    });
    pos.sort((p, q) => p.x - q.x);
    const nE = base.elems.length, rows = [];
    let reacts = null;
    for (const p of pos) {
      base.eloads = [{ elem: p.elem, type: 'point', dir: 'g', q: 1, a: p.a }];
      const res = S.fem.solve(base);
      if (!res.ok) return { error: res.error };
      if (!reacts) reacts = res.reactions.map(r => ({ node: r.node, dofs: r.dofs }));
      const R = res.reactions.map(r => [r.Rx, r.Ry, r.M]);
      const F = new Float64Array(nE * (NS + 1) * 3);
      res.elems.forEach((e, ei) => {
        for (let s = 0; s <= NS; s++) {
          const x = e.L * s / NS, o = (ei * (NS + 1) + s) * 3;
          F[o] = at(e, e.M, x); F[o + 1] = at(e, e.V, x); F[o + 2] = at(e, e.N, x);
        }
      });
      rows.push({ R, F });
    }
    return { path, pos, rows, reacts, nE };
  }

  // série η(x) pour la grandeur choisie
  function series(C, q) {
    if (q.kind === 'R') { const ri = C.reacts.findIndex(r => r.node === q.node); return C.rows.map(r => ri < 0 ? 0 : r.R[ri][q.comp]); }
    const c = { M: 0, V: 1, N: 2 }[q.kind], o = ((q.elem - 1) * (NS + 1) + q.s) * 3 + c;
    return C.rows.map(r => r.F[o]);
  }
  function areas(xs, ys) {
    let ap = 0, an = 0;
    for (let k = 1; k < xs.length; k++) {
      const h = xs[k] - xs[k - 1], y0 = ys[k - 1], y1 = ys[k];
      if (h <= 0) continue;
      if (y0 >= 0 && y1 >= 0) ap += (y0 + y1) / 2 * h;
      else if (y0 <= 0 && y1 <= 0) an += (y0 + y1) / 2 * h;
      else { const t = y0 / (y0 - y1); const a1 = y0 * t * h / 2, a2 = y1 * (1 - t) * h / 2; if (y0 > 0) { ap += a1; an += a2; } else { an += a1; ap += a2; } }
    }
    return [ap, an];
  }

  function chart(model, C, xs, ys, q, opt) {
    const W = 920, H = 330, ml = 56, mr = 24, top = 20, hS = 90;
    const nx = model.nodes.map(n => n.x), ny = model.nodes.map(n => n.y);
    const x0 = Math.min(...nx), x1 = Math.max(...nx), y0 = Math.min(...ny), y1 = Math.max(...ny);
    const kx = (W - ml - mr) / Math.max(x1 - x0, 1e-6), ks = Math.min(kx, (hS - 16) / Math.max(y1 - y0, 1e-6));
    const X = x => ml + (x - x0) * kx, Ys = y => top + hS - 8 - (y - y0) * ks;
    const g = sv('svg', { viewBox: `0 0 ${W} ${H}`, class: 'diag infl-svg' });
    // structure (échelle verticale propre) et chemin de roulement
    model.elems.forEach((e, i) => {
      const a = model.nodes[e.n1 - 1], b = model.nodes[e.n2 - 1];
      g.append(sv('line', { x1: f1(X(a.x)), y1: f1(Ys(a.y)), x2: f1(X(b.x)), y2: f1(Ys(b.y)), class: C.path.includes(i + 1) ? 'in-path' : 'in-el' }));
    });
    model.nodes.forEach(n => { if (n.sup && n.sup !== 'libre') g.append(sv('path', { d: `M${f1(X(n.x))} ${f1(Ys(n.y))} l-5 8 h10 z`, class: 'in-sup' })); });
    // repère de la grandeur étudiée
    let mx = null, my = null;
    if (q.kind === 'R') { const n = model.nodes[q.node - 1]; mx = X(n.x); my = Ys(n.y); }
    else { const e = model.elems[q.elem - 1], a = model.nodes[e.n1 - 1], b = model.nodes[e.n2 - 1], t = q.s / NS; mx = X(a.x + (b.x - a.x) * t); my = Ys(a.y + (b.y - a.y) * t); }
    g.append(sv('circle', { cx: f1(mx), cy: f1(my), r: 5, class: 'in-mark' }));
    // ligne d'influence
    const ymax = Math.max(1e-9, ...ys.map(Math.abs)), hL = H - top - hS - 60, yz = top + hS + 40 + hL * (Math.max(...ys, 0) / (Math.max(...ys, 0) - Math.min(...ys, 0) || 1));
    const ky = hL / (Math.max(...ys, 0) - Math.min(...ys, 0) || ymax);
    const Y = v => yz - v * ky;
    g.append(sv('line', { x1: f1(X(x0)), y1: f1(yz), x2: f1(X(x1)), y2: f1(yz), class: 'in-zero' }));
    g.append(sv('line', { x1: f1(mx), y1: f1(my + 8), x2: f1(mx), y2: f1(H - 6), class: 'in-guide' }));
    // aires positives et négatives
    const poly = sign => { let d = ''; for (let k = 0; k < xs.length; k++) { const v = sign > 0 ? Math.max(0, ys[k]) : Math.min(0, ys[k]); d += (k ? 'L' : 'M') + f1(X(xs[k])) + ' ' + f1(Y(v)); } return d + `L${f1(X(xs[xs.length - 1]))} ${f1(yz)} L${f1(X(xs[0]))} ${f1(yz)} Z`; };
    g.append(sv('path', { d: poly(1), class: 'in-pos' }), sv('path', { d: poly(-1), class: 'in-neg' }));
    g.append(sv('path', { d: 'M' + xs.map((x, k) => f1(X(x)) + ' ' + f1(Y(ys[k]))).join('L'), class: 'in-line' }));
    const kM = ys.indexOf(Math.max(...ys)), km = ys.indexOf(Math.min(...ys));
    const lab = (k, above) => { if (Math.abs(ys[k]) < 1e-9 * ymax) return; g.append(sv('text', { x: f1(X(xs[k])), y: f1(Y(ys[k]) + (above ? -6 : 13)), class: 'in-t', 'text-anchor': 'middle' }, S.fmt(ys[k], 3) + (opt.unit ? ' ' + opt.unit : ''))); };
    lab(kM, true); if (km !== kM) lab(km, false);
    g.append(sv('text', { x: 8, y: f1(yz + 4), class: 'in-ax' }, 'η = 0'));
    g.append(sv('text', { x: 8, y: top + 10, class: 'in-ax' }, 'structure'));
    return g;
  }

  function envChart(model, C, q, P, qd) {
    // enveloppe de M le long des barres du chemin de roulement
    const W = 920, H = 220, ml = 56, mr = 24;
    const nx = model.nodes.map(n => n.x), x0 = Math.min(...nx), x1 = Math.max(...nx), kx = (W - ml - mr) / Math.max(x1 - x0, 1e-6), X = x => ml + (x - x0) * kx;
    const xs = C.pos.map(p => p.x), pts = [];
    C.path.forEach(i => {
      const e = model.elems[i - 1], a = model.nodes[e.n1 - 1], b = model.nodes[e.n2 - 1];
      for (let s = 0; s <= NS; s++) {
        const ys = series(C, { kind: 'M', elem: i, s }), [ap, an] = areas(xs, ys);
        pts.push({ x: a.x + (b.x - a.x) * s / NS, max: P * Math.max(0, ...ys) + qd * ap, min: P * Math.min(0, ...ys) + qd * an });
      }
    });
    pts.sort((p, r) => p.x - r.x);
    const vmax = Math.max(1e-9, ...pts.map(p => Math.max(Math.abs(p.max), Math.abs(p.min))));
    const ky = (H / 2 - 26) / vmax, yz = H / 2, Y = v => yz + v * ky;           // M positif tracé vers le bas (fibre inférieure tendue)
    const g = sv('svg', { viewBox: `0 0 ${W} ${H}`, class: 'diag infl-svg' });
    // (ligne de zéro tracée après la bande)
    const band = 'M' + pts.map(p => f1(X(p.x)) + ' ' + f1(Y(p.max))).join('L') + 'L' + pts.slice().reverse().map(p => f1(X(p.x)) + ' ' + f1(Y(p.min))).join('L') + 'Z';
    g.append(sv('path', { d: band, class: 'in-band' }));
    g.append(sv('line', { x1: f1(X(x0)), y1: yz, x2: f1(X(x1)), y2: yz, class: 'in-zero' }));
    g.append(sv('path', { d: 'M' + pts.map(p => f1(X(p.x)) + ' ' + f1(Y(p.max))).join('L'), class: 'in-envp' }));
    g.append(sv('path', { d: 'M' + pts.map(p => f1(X(p.x)) + ' ' + f1(Y(p.min))).join('L'), class: 'in-envn' }));
    const pM = pts.reduce((a, b) => (b.max > a.max ? b : a)), pm = pts.reduce((a, b) => (b.min < a.min ? b : a));
    if (pM.max > 1e-9) g.append(sv('text', { x: f1(X(pM.x)), y: f1(Y(pM.max) + 14), class: 'in-t', 'text-anchor': 'middle' }, `M+max = ${S.fmt(pM.max, 1)} kN·m`));
    if (pm.min < -1e-9) g.append(sv('text', { x: f1(X(pm.x)), y: f1(Y(pm.min) - 6), class: 'in-t', 'text-anchor': 'middle' }, `M−max = ${S.fmt(pm.min, 1)} kN·m`));
    return g;
  }

  /* Panneau : box = conteneur, model = modèle calculé, ist = état persistant { kind, node, comp, elem, s, P, q } */
  let cache = { key: null, C: null };
  S.influence = {
    panel(box, model, ist, onState) {
      box.innerHTML = '';
      const key = JSON.stringify([model.nodes, model.elems, model.eloads, model.dispLoads]);
      if (cache.key !== key) { const t0 = performance.now(); cache = { key, C: compute(model) }; cache.ms = performance.now() - t0; }
      const C = cache.C;
      if (C.error) { box.append(el('p', { class: 'status err' }, C.error)); return; }
      // valeurs par défaut : moment au milieu de la barre centrale du chemin de roulement
      const sig = model.nodes.length + ':' + model.elems.length;
      if (ist.sig !== sig) { ist.sig = sig; ist.kind = null; }
      if (!ist.kind || (ist.kind === 'R' && !C.reacts.some(r => r.node === ist.node)) || (ist.kind !== 'R' && !model.elems[ist.elem - 1])) {
        // treillis (barres bi-articulées) : effort normal dans une membrure ; sinon moment à mi-portée
        const truss = model.elems.filter(e => e.rel1 && e.rel2).length > model.elems.length / 2;
        Object.assign(ist, { kind: truss ? 'N' : 'M', elem: C.path[Math.floor(C.path.length / 2)], s: NS / 2 });
      }
      ist.P = ist.P > 0 ? ist.P : 100; ist.q = ist.q >= 0 ? ist.q : 10;
      const opts = [];
      C.reacts.forEach(r => {
        if (r.dofs.includes(1)) opts.push([`R:${r.node}:1`, `Réaction verticale R_y — nœud ${r.node}`]);
        if (r.dofs.includes(0)) opts.push([`R:${r.node}:0`, `Réaction horizontale R_x — nœud ${r.node}`]);
        if (r.dofs.includes(2)) opts.push([`R:${r.node}:2`, `Moment d'encastrement — nœud ${r.node}`]);
      });
      opts.push(['M', 'Moment fléchissant M en une section'], ['V', 'Effort tranchant V en une section'], ['N', 'Effort normal N en une section']);
      const cur = ist.kind === 'R' ? `R:${ist.node}:${ist.comp}` : ist.kind;
      const re = () => { onState(); S.influence.panel(box, model, ist, onState); };
      const selQ = el('select', { onchange: e => { const v = e.target.value.split(':'); if (v[0] === 'R') Object.assign(ist, { kind: 'R', node: +v[1], comp: +v[2] }); else ist.kind = v[0]; re(); } },
        opts.map(([v, l]) => el('option', { value: v, selected: v === cur }, l)));
      const selE = el('select', { onchange: e => { ist.elem = +e.target.value; re(); } }, model.elems.map((_, i) => el('option', { value: i + 1, selected: i + 1 === ist.elem }, `Barre ${i + 1}`)));
      const sOut = el('output', {}, `x = ${S.fmt(ist.s / NS, 3)}·L`);
      const selS = el('input', { type: 'range', min: 0, max: NS, step: 1, value: ist.s, oninput: e => { ist.s = +e.target.value; sOut.textContent = `x = ${S.fmt(ist.s / NS, 3)}·L`; re(); } });
      const num = (label, k, unit) => el('label', { class: 'in' }, el('span', {}, `${label} (${unit})`), el('input', { type: 'number', min: 0, step: 'any', value: ist[k], onchange: e => { const v = parseFloat(e.target.value); if (isFinite(v) && v >= 0) { ist[k] = v; re(); } } }));

      const xs = C.pos.map(p => p.x), ys = series(C, ist), [ap, an] = areas(xs, ys);
      const unit = ist.kind === 'M' || (ist.kind === 'R' && ist.comp === 2) ? 'm' : '';
      const uEff = ist.kind === 'M' || (ist.kind === 'R' && ist.comp === 2) ? 'kN·m' : 'kN';
      const name = ist.kind === 'R' ? opts.find(o => o[0] === cur)[1] : `${ist.kind} — barre ${ist.elem}, x = ${S.fmt(ist.s / NS, 3)}·L`;
      const eMax = Math.max(0, ...ys), eMin = Math.min(0, ...ys);
      const k = (label, val, sub) => el('div', { class: 'kpi' }, el('b', {}, label), el('span', {}, val), el('small', {}, sub));
      box.append(
        el('div', { class: 'infl-ctrl' },
          el('label', { class: 'in' }, el('span', {}, 'Grandeur étudiée'), selQ),
          ist.kind !== 'R' ? el('label', { class: 'in' }, el('span', {}, 'Section'), selE) : null,
          ist.kind !== 'R' ? el('label', { class: 'param' }, el('span', { class: 'lab' }, 'Position dans la barre', sOut), selS) : null,
          num('Charge concentrée mobile P', 'P', 'kN'), num('Charge répartie mobile q', 'q', 'kN/m')),
        el('div', { class: 'vh' }, el('h3', {}, `Ligne d'influence de ${name}`), el('small', {}, `charge unité verticale de 1 kN sur le chemin de roulement (en bleu) · ${C.pos.length} positions`)),
        chart(model, C, xs, ys, ist, { unit }),
        el('div', { class: 'kpis' },
          k('Ordonnée max η+', `${S.fmt(eMax, 3)} ${unit}`, eMax > 0 ? `en x = ${S.fmt(xs[ys.indexOf(eMax)], 2)} m` : 'aucune zone positive'),
          k('Ordonnée min η−', `${S.fmt(eMin, 3)} ${unit}`, eMin < 0 ? `en x = ${S.fmt(xs[ys.indexOf(eMin)], 2)} m` : 'aucune zone négative'),
          k('Aires A+ / A−', `${S.fmt(ap, 2)} / ${S.fmt(an, 2)}`, `${unit ? 'm²' : 'm'} (aire sous la courbe)`),
          k('Effet de P', `${S.fmt(ist.P * eMax, 1)} / ${S.fmt(ist.P * eMin, 1)}`, `${uEff} : P placée en η+ / en η−`),
          k('Effet de q', `${S.fmt(ist.q * ap, 1)} / ${S.fmt(ist.q * an, 1)}`, `${uEff} : q sur les zones + / −`)),
        el('div', { class: 'vh', style: 'margin-top:18px' }, el('h3', {}, 'Enveloppe des moments sous charges mobiles'), el('small', {}, 'en chaque section du chemin de roulement : P au pire endroit + q sur les zones défavorables')),
        envChart(model, C, ist, ist.P, ist.q),
        el('div', { class: 'legend' }, el('span', {}, el('i', { style: 'background:var(--pos)' }), 'M maximal (fibre inférieure tendue)'), el('span', {}, el('i', { style: 'background:var(--neg)' }), 'M minimal'),
          el('span', {}, `Calcul : ${C.pos.length} résolutions en ${S.fmt(cache.ms, 0)} ms. Charges mobiles seules, à ajouter aux charges permanentes du modèle.`)));
    }
  };
})(window.S);
