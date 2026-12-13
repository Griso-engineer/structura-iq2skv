/* Onglet 08 « Caractéristiques des sections » : aire, centre de gravité, inerties, axes principaux, modules
   élastiques et plastiques, rayons de giration, noyau central, et effort normal excentré déplaçable à la souris. */
(function (S) {
  'use strict';
  const el = S.el, sv = S.svg, G = () => S.secgeo;
  S.pages = S.pages || {};
  const f1 = v => (+v).toFixed(1);

  // champ numérique + curseur (même présentation que le Formulaire)
  function inputRow(label, unit, val, max, onChange, step = 1) {
    const num = el('input', { type: 'number', step, min: 0, value: val });
    const rng = el('input', { type: 'range', min: step, max, step, value: Math.min(val, max) });
    num.addEventListener('input', () => { const v = parseFloat(num.value); if (isFinite(v) && v > 0) { rng.value = v; onChange(v); } });
    rng.addEventListener('input', () => { num.value = rng.value; onChange(+rng.value); });
    return el('div', {}, el('label', { class: 'in' }, el('span', {}, `${label} (${unit})`), num), rng);
  }

  // vignette 52 × 30 d'une forme
  function thumb(id) {
    const sh = G().SHAPES[id], d = {};
    sh.dims.forEach(([k, , v]) => (d[k] = v));
    if (sh.compo) d.rects = G().COMPO_DEFAULT;
    const polys = sh.build(d), all = polys.flatMap(p => p.pts);
    const ys = all.map(p => p[0]), zs = all.map(p => p[1]);
    const y0 = Math.min(...ys), y1 = Math.max(...ys), z0 = Math.min(...zs), z1 = Math.max(...zs);
    const s = Math.min(44 / (y1 - y0), 24 / (z1 - z0));
    const X = y => 26 + (y - (y0 + y1) / 2) * s, Y = z => 15 - (z - (z0 + z1) / 2) * s;
    return `<path fill-rule="evenodd" style="fill:var(--paper-2);stroke:var(--ink);stroke-width:1" d="${polys.map(p => 'M' + p.pts.map(q => f1(X(q[0])) + ' ' + f1(Y(q[1]))).join('L') + 'Z').join(' ')}"/>`;
  }

  /* Dessin de la section : contour, G, axes, axes principaux, noyau central, axe neutre plastique,
     cotes v et v′, et, si demandé, l'effort normal excentré avec l'axe neutre et la zone tendue. */
  function drawSection(polys, P, st, onMove) {
    const W = 560, H = 440, m = 64;
    const all = polys.filter(p => p.sign > 0).flatMap(p => p.pts);
    const ys = all.map(p => p[0]), zs = all.map(p => p[1]);
    const y0 = Math.min(...ys), y1 = Math.max(...ys), z0 = Math.min(...zs), z1 = Math.max(...zs);
    const s = Math.min((W - 2 * m) / (y1 - y0), (H - 2 * m) / (z1 - z0));
    const cy = W / 2 - ((y0 + y1) / 2 - P.yg) * s, cz = H / 2 + ((z0 + z1) / 2 - P.zg) * s;
    // coordonnées centrées sur G → écran
    const X = y => cy + y * s, Y = z => cz - z * s;
    const g = sv('svg', { viewBox: `0 0 ${W} ${H}`, class: 'diag sec-draw' });
    const pathOf = list => list.map(p => 'M' + p.pts.map(q => f1(X(q[0] - P.yg)) + ' ' + f1(Y(q[1] - P.zg))).join('L') + 'Z').join(' ');
    // matière (trous par la règle pair-impair : les trous sont intérieurs)
    g.append(sv('path', { d: pathOf(polys), class: 'sec-fill', 'fill-rule': 'evenodd' }));
    // effort normal excentré : zone tendue
    let ecc = null;
    if (st.ecc) {
      const e = [st.ey, st.ez], det = P.Iy * P.Iz - P.Iyz * P.Iyz;
      // J⁻¹·e avec J = [[Iz, Iyz], [Iyz, Iy]]
      const a = (P.Iy * e[0] - P.Iyz * e[1]) / det, b = (-P.Iyz * e[0] + P.Iz * e[1]) / det, c = 1 / P.A;
      // σ/(−N) ∝ c + a·y + b·z (en coordonnées centrées) ; zone tendue : c + a·y + b·z < 0
      const shifted = polys.map(p => ({ pts: p.pts.map(q => [q[0] - P.yg, q[1] - P.zg]), sign: p.sign }));
      const tens = G().clip(shifted, -a, -b, -c);
      if (tens.length) g.append(sv('path', { d: tens.map(p => 'M' + p.pts.map(q => f1(X(q[0])) + ' ' + f1(Y(q[1]))).join('L') + 'Z').join(' '), class: 'sec-tens', 'fill-rule': 'evenodd' }));
      const vals = P.hull.map(q => P.A * (c + a * q[0] + b * q[1]));
      ecc = { kmax: Math.max(...vals), kmin: Math.min(...vals), a, b, c };
      // axe neutre : c + a·y + b·z = 0, tracé dans le cadre
      const L = 2 * Math.max(W, H) / s;
      if (Math.hypot(a, b) > 1e-15) {
        const n2 = a * a + b * b, p0 = [-c * a / n2, -c * b / n2], d = [-b, a].map(v => v / Math.sqrt(n2));
        g.append(sv('line', { x1: f1(X(p0[0] - d[0] * L)), y1: f1(Y(p0[1] - d[1] * L)), x2: f1(X(p0[0] + d[0] * L)), y2: f1(Y(p0[1] + d[1] * L)), class: 'sec-na' }));
      }
    }
    // noyau central
    if (P.kern.length > 2) g.append(sv('path', { d: 'M' + P.kern.map(q => f1(X(q[0])) + ' ' + f1(Y(q[1]))).join('L') + 'Z', class: 'sec-kern' }));
    g.append(sv('path', { d: pathOf(polys), class: 'sec-edge' }));
    // axes centraux y (horizontal) et z (vertical)
    const ext = 18;
    g.append(sv('path', { d: `M${f1(X(y0 - P.yg) - ext)} ${f1(cz)} H${f1(X(y1 - P.yg) + ext)} M${f1(cy)} ${f1(Y(z1 - P.zg) - ext)} V${f1(Y(z0 - P.zg) + ext)}`, class: 'sec-axis' }));
    g.append(sv('text', { x: f1(X(y1 - P.yg) + ext + 4), y: f1(cz + 4), class: 'sec-t' }, 'y'));
    g.append(sv('text', { x: f1(cy + 5), y: f1(Y(z1 - P.zg) - ext - 2), class: 'sec-t' }, 'z'));
    // axes principaux s'ils diffèrent des axes y, z
    if (Math.abs(P.theta) > 0.005 && Math.abs(Math.abs(P.theta) - Math.PI / 2) > 0.005) {
      const r = 0.62 * Math.max(y1 - y0, z1 - z0), c = Math.cos(P.theta), si = Math.sin(P.theta);
      g.append(sv('path', { d: `M${f1(X(-r * c))} ${f1(Y(-r * si))} L${f1(X(r * c))} ${f1(Y(r * si))} M${f1(X(r * si))} ${f1(Y(-r * c))} L${f1(X(-r * si))} ${f1(Y(r * c))}`, class: 'sec-princ' }));
      g.append(sv('text', { x: f1(X(r * c) + 4), y: f1(Y(r * si)), class: 'sec-tp' }, 'u'));
      g.append(sv('text', { x: f1(X(-r * si) + 4), y: f1(Y(r * c)), class: 'sec-tp' }, 'v'));
    }
    // axe neutre plastique (flexion autour de y)
    if (Math.abs(P.zpl) > 1e-6 * (z1 - z0)) {
      g.append(sv('line', { x1: f1(X(y0 - P.yg) - 6), y1: f1(Y(P.zpl)), x2: f1(X(y1 - P.yg) + 6), y2: f1(Y(P.zpl)), class: 'sec-pl' }));
      g.append(sv('text', { x: f1(X(y0 - P.yg) - 8), y: f1(Y(P.zpl) + 3), class: 'sec-tq', 'text-anchor': 'end' }, 'ANP'));
    }
    // centre de gravité
    g.append(sv('circle', { cx: f1(cy), cy: f1(cz), r: 4, class: 'sec-g' }));
    g.append(sv('text', { x: f1(cy - 7), y: f1(cz - 7), class: 'sec-t', 'text-anchor': 'end' }, 'G'));
    // cotes v (fibre supérieure) et v′ (fibre inférieure), à droite
    const xd = X(y1 - P.yg) + 40;
    const dim = (za, zb, lab) => {
      g.append(sv('path', { d: `M${f1(xd)} ${f1(Y(za))} V${f1(Y(zb))} M${f1(xd - 4)} ${f1(Y(za))} h8 M${f1(xd - 4)} ${f1(Y(zb))} h8`, class: 'sec-dim' }));
      g.append(sv('text', { x: f1(xd + 6), y: f1((Y(za) + Y(zb)) / 2 + 4), class: 'sec-tq' }, lab));
    };
    g.append(sv('path', { d: `M${f1(X(y1 - P.yg) + 6)} ${f1(Y(P.zmax))} H${f1(xd + 4)} M${f1(X(y1 - P.yg) + 6)} ${f1(cz)} H${f1(xd + 4)} M${f1(X(y1 - P.yg) + 6)} ${f1(Y(P.zmin))} H${f1(xd + 4)}`, class: 'sec-ext' }));
    dim(P.zmax, 0, `v = ${S.fmt(P.v, 1)}`);
    dim(0, P.zmin, `v′ = ${S.fmt(P.vp, 1)}`);
    // point d'application de N
    if (st.ecc) {
      const px = X(st.ey), pz = Y(st.ez);
      g.append(sv('circle', { cx: f1(px), cy: f1(pz), r: 7, class: 'sec-n' }));
      g.append(sv('path', { d: `M${f1(px - 4)} ${f1(pz - 4)} l8 8 M${f1(px + 4)} ${f1(pz - 4)} l-8 8`, class: 'sec-nx' }));
      g.append(sv('text', { x: f1(px + 10), y: f1(pz - 8), class: 'sec-tn' }, 'N'));
      const toSec = ev => { const r = g.getBoundingClientRect(), k = W / r.width; return [((ev.clientX - r.left) * k - cy) / s, -((ev.clientY - r.top) * k - cz) / s]; };
      let drag = false;
      g.addEventListener('pointerdown', ev => { drag = true; g.setPointerCapture(ev.pointerId); onMove(toSec(ev)); });
      g.addEventListener('pointermove', ev => { if (drag) onMove(toSec(ev)); });
      g.addEventListener('pointerup', () => { drag = false; });
      g.style.cursor = 'crosshair';
      g.style.touchAction = 'none';
    }
    return { svg: g, ecc };
  }

  S.pages.sections = function (root) {
    const SH = G().SHAPES;
    const st = Object.assign({ shape: 'I', dims: {}, mat: 'acier', ecc: false, ey: 0, ez: 0 }, S.store.get('sections', {}));
    if (!SH[st.shape]) st.shape = 'I';
    const dimsOf = id => { const d = Object.assign({}, st.dims[id] || {}); SH[id].dims.forEach(([k, , v]) => { if (!(d[k] > 0)) d[k] = v; }); if (SH[id].compo && !d.rects) d.rects = JSON.parse(JSON.stringify(G().COMPO_DEFAULT)); return d; };
    const persist = () => S.store.set('sections', st);
    const dom = { dims: el('div'), draw: el('div', { class: 'sec-drawbox' }), kpis: el('div', { class: 'kpis' }), table: el('div'), ecc: el('div'), eccOut: el('div') };
    let raf = 0;
    const later = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; render(); persist(); }); };

    function renderDims() {
      const id = st.shape, d = st.dims[id] = dimsOf(id);
      dom.dims.innerHTML = '';
      SH[id].dims.forEach(([k, l]) => dom.dims.append(inputRow(l, 'mm', d[k], k.startsWith('t') ? 60 : 1500, v => { d[k] = v; later(); }, k.startsWith('t') ? 0.5 : 1)));
      if (SH[id].compo) {
        const tb = el('tbody');
        const row = (r, i) => el('tr', {},
          ...['b', 'h', 'y', 'z'].map(k => el('td', {}, el('input', { type: 'number', step: 1, value: r[k], oninput: e => { const v = parseFloat(e.target.value); if (isFinite(v)) { r[k] = v; later(); } } }))),
          el('td', {}, el('input', { type: 'checkbox', checked: !!r.vide, title: 'Vide (trou)', onchange: e => { r.vide = e.target.checked; later(); } })),
          el('td', {}, el('button', { class: 'btn sm', title: 'Supprimer', onclick: () => { d.rects.splice(i, 1); renderDims(); later(); } }, '×')));
        d.rects.forEach((r, i) => tb.append(row(r, i)));
        dom.dims.append(
          el('p', { class: 'muted', style: 'font-size:12px;margin:0 0 6px' }, 'Chaque rectangle : largeur b, hauteur h, axe vertical en y, base en z (mm). Cocher « vide » pour un trou ; les rectangles pleins ne doivent pas se chevaucher.'),
          el('div', { class: 'tbl-wrap' }, el('table', { class: 'tbl sec-rects' }, el('thead', {}, el('tr', {}, ...['b', 'h', 'y', 'z', 'vide', ''].map(t => el('th', {}, t)))), tb)),
          el('button', { class: 'btn sm', style: 'margin-top:6px', onclick: () => { d.rects.push({ b: 200, h: 100, y: 0, z: 0 }); renderDims(); later(); } }, '+ Ajouter un rectangle'));
      }
    }

    function render() {
      const id = st.shape, d = dimsOf(id), polys = SH[id].build(d);
      dom.draw.innerHTML = ''; dom.kpis.innerHTML = ''; dom.table.innerHTML = ''; dom.eccOut.innerHTML = '';
      if (!polys.length) { dom.draw.append(el('p', { class: 'note' }, 'Ajoutez au moins un rectangle plein.')); return; }
      const P = G().props(polys);
      if (!(P.A > 0) || !(P.Iy > 0) || !(P.Iz > 0)) { dom.draw.append(el('p', { class: 'note' }, 'Géométrie invalide : vérifiez les dimensions (les vides doivent rester intérieurs).')); return; }
      const out = drawSection(polys, P, st, ([y, z]) => { st.ey = y; st.ez = z; later(); });
      dom.draw.append(out.svg, el('div', { class: 'lc-legend sec-legend' },
        el('span', { class: 'k kern' }, 'noyau central'), el('span', { class: 'k pl' }, 'axe neutre plastique (ANP)'),
        Math.abs(P.theta) > 0.005 && Math.abs(Math.abs(P.theta) - Math.PI / 2) > 0.005 ? el('span', { class: 'k pr' }, 'axes principaux u, v') : null,
        st.ecc ? el('span', { class: 'k tn' }, 'zone tendue') : null));

      const cm2 = P.A / 100, cm4 = v => v / 1e4, cm3 = v => v / 1e3;
      const m = S.MATERIALS[st.mat], kgm = P.A * 1e-6 * m.rho * 1000 / 9.81;
      const k = (label, val, sub) => el('div', { class: 'kpi' }, el('b', {}, label), el('span', {}, val), el('small', {}, sub));
      dom.kpis.append(
        k('Aire A', `${S.fmt(cm2, 1)} cm²`, `${S.fmt(kgm, 1)} kg/m (${m.name.split(' ')[0].toLowerCase()})`),
        k('Inertie I_y', `${S.fmtAuto(cm4(P.Iy))} cm⁴`, 'flexion autour de l\'axe horizontal'),
        k('Module W_el,y', `${S.fmtAuto(cm3(P.Wely))} cm³`, 'I_y / max(v, v′)'),
        k('Module W_pl,y', `${S.fmtAuto(cm3(P.Wply))} cm³`, `facteur de forme ${S.fmt(P.Wply / P.Wely, 2)}`),
        k('Rayon i_y / i_z', `${S.fmt(P.iy / 10, 1)} / ${S.fmt(P.iz / 10, 1)}`, 'cm'));

      const F = SH[id].form || {};
      const rows = [
        ['Aire', 'A', F.A, S.fmt(cm2, 2), 'cm²'],
        ['Centre de gravité', 'v (fibre sup.) / v′ (fibre inf.)', null, `${S.fmt(P.v, 1)} / ${S.fmt(P.vp, 1)}`, 'mm'],
        ['', 'distance à la fibre droite / gauche', null, `${S.fmt(P.ymax, 1)} / ${S.fmt(-P.ymin, 1)}`, 'mm'],
        ['Inertie autour de y', 'I_y = ∫z² dA', F.Iy, S.fmtAuto(cm4(P.Iy)), 'cm⁴'],
        ['Inertie autour de z', 'I_z = ∫y² dA', F.Iz, S.fmtAuto(cm4(P.Iz)), 'cm⁴'],
        ['Produit d\'inertie', 'I_yz = ∫yz dA', null, S.fmtAuto(cm4(P.Iyz)), 'cm⁴'],
        ['Inertie polaire', 'I_p = I_y + I_z', null, S.fmtAuto(cm4(P.Ip)), 'cm⁴'],
        ['Inerties principales', 'I_u / I_v', null, `${S.fmtAuto(cm4(P.I1))} / ${S.fmtAuto(cm4(P.I2))}`, 'cm⁴'],
        ['', 'angle de l\'axe u avec y', null, S.fmt(P.theta * 180 / Math.PI, 1), '°'],
        ['Rayons de giration', 'i_y = √(I_y/A) ; i_z = √(I_z/A)', null, `${S.fmt(P.iy / 10, 2)} / ${S.fmt(P.iz / 10, 2)}`, 'cm'],
        ['', 'i_v (minimal, flambement)', null, S.fmt(Math.sqrt(P.I2 / P.A) / 10, 2), 'cm'],
        ['Modules élastiques', 'W_y = I_y/v (sup.) ; I_y/v′ (inf.)', F.Wely, `${S.fmtAuto(cm3(P.WyTop))} / ${S.fmtAuto(cm3(P.WyBot))}`, 'cm³'],
        ['', 'W_el,z (minimal)', null, S.fmtAuto(cm3(P.Welz)), 'cm³'],
        ['Modules plastiques', 'W_pl,y = ∫|z − z_pl| dA', F.Wply, S.fmtAuto(cm3(P.Wply)), 'cm³'],
        ['', 'W_pl,z', null, S.fmtAuto(cm3(P.Wplz)), 'cm³'],
        ['', 'axe neutre plastique : z_pl − z_G', null, S.fmt(P.zpl, 1), 'mm'],
        ['Facteurs de forme', 'W_pl / W_el (y ; z)', null, `${S.fmt(P.Wply / P.Wely, 3)} / ${S.fmt(P.Wplz / P.Welz, 3)}`, '—'],
        ['Noyau central', 'étendue verticale / horizontale', F.kern, (() => { const kz = P.kern.map(q => q[1]), ky = P.kern.map(q => q[0]); return `${S.fmt(Math.max(...kz), 1)} ; ${S.fmt(-Math.min(...kz), 1)} / ${S.fmt(Math.max(...ky), 1)} ; ${S.fmt(-Math.min(...ky), 1)}`; })(), 'mm'],
        ['Masse linéique', 'A·ρ', null, S.fmt(kgm, 2), 'kg/m']
      ];
      dom.table.append(el('div', { class: 'tbl-wrap' }, el('table', { class: 'tbl sec-tbl' },
        el('thead', {}, el('tr', {}, el('th', {}, 'Grandeur'), el('th', {}, 'Définition'), el('th', {}, 'Formule'), el('th', { class: 'num' }, 'Valeur'), el('th', {}, ''))),
        el('tbody', {}, rows.map(([a, b, f, v, u]) => el('tr', {}, el('td', {}, a), el('td', { class: 'muted' }, b), el('td', {}, f || ''), el('td', { class: 'num' }, v), el('td', { class: 'muted' }, u)))))));

      if (st.ecc && out.ecc) {
        const inK = out.ecc.kmin >= -1e-9;
        dom.eccOut.append(el('div', { class: 'status ' + (inK ? 'ok' : 'warn') },
          inK ? 'N est dans le noyau central : toute la section est comprimée.' : 'N est hors du noyau central : une partie de la section est tendue (en rouge).'),
          el('p', { class: 'muted', style: 'font-size:13px;margin:8px 0 0' },
            `Excentricité e_y = ${S.fmt(st.ey, 1)} mm, e_z = ${S.fmt(st.ez, 1)} mm. Contraintes extrêmes : σ = ${S.fmt(out.ecc.kmax, 2)} · N/A (compression maximale) et σ = ${S.fmt(out.ecc.kmin, 2)} · N/A ${out.ecc.kmin < 0 ? '(traction)' : '(compression minimale)'}. Calcul élastique, matériau résistant en traction.`));
      }
    }

    const picker = S.picker(Object.entries(SH).map(([id, s]) => ({ id, label: s.name, svg: thumb(id) })), st.shape,
      id => { st.shape = id; st.ey = 0; st.ez = 0; persist(); renderDims(); render(); }, { label: 'Forme' });
    const step = (n, t) => el('h4', {}, el('span', { class: 'step' }, n), t);
    const mat = el('select', { onchange: e => { st.mat = e.target.value; later(); } }, Object.entries(S.MATERIALS).map(([k, m]) => el('option', { value: k, selected: k === st.mat }, m.name)));
    const eccBox = el('label', { class: 'field-row', style: 'grid-template-columns:auto 1fr;margin-bottom:6px' },
      el('input', { type: 'checkbox', checked: st.ecc, onchange: e => { st.ecc = e.target.checked; later(); } }), 'Appliquer un effort normal de compression excentré');

    root.append(el('div', { class: 'page' },
      S.blockHead('08', 'Caractéristiques des sections', 'Aire, centre de gravité, inerties, axes principaux, modules élastiques et plastiques, rayons de giration et noyau central de sections courantes ou composées de rectangles. Les valeurs sont recalculées en direct à partir du contour.'),
      el('div', { class: 'solver sec' },
        el('aside', { class: 'side' },
          el('div', { class: 'side-sec' }, step(1, 'Forme'), picker.el),
          el('div', { class: 'side-sec' }, step(2, 'Dimensions'), dom.dims),
          el('div', { class: 'side-sec' }, step(3, 'Matériau'), el('label', { class: 'in full' }, el('span', {}, 'Pour la masse linéique'), mat)),
          el('div', { class: 'side-sec' }, step(4, 'Noyau central'), eccBox,
            el('p', { class: 'muted', style: 'font-size:12px;margin:0' }, 'Cliquez ou glissez sur le dessin pour déplacer le point d\'application de N. Tant qu\'il reste dans le noyau central, la section est entièrement comprimée : c\'est la règle du tiers central des maçonneries.'))),
        el('div', { class: 'views' }, dom.kpis, dom.draw, dom.eccOut, el('h3', { class: 'lc-h' }, 'Toutes les caractéristiques'), dom.table,
          el('p', { class: 'muted', style: 'font-size:12.5px' }, 'Axes de l\'Eurocode : y horizontal, z vertical, origine au centre de gravité G. Profilés en I, U, Té et cornières à angles vifs (sans congés de laminage) : les valeurs diffèrent de quelques pour cent de celles des catalogues. Contours courbes discrétisés (écart inférieur à 0,02 %).')))));
    renderDims(); render();
  };
})(window.S);
