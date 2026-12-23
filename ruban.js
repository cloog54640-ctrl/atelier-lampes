// Chemin du ruban LED : ligne médiane du creux, puis parcours continu le plus court qui passe partout.
// Entrées et sorties en mm. Aucune dépendance au moteur 3D.

const D8 = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const longueur = p => { let s = 0; for (let i = 1; i < p.length; i++) s += dist(p[i], p[i - 1]); return s; };

/** Remplit une grille à partir de plusieurs groupes de polygones (réunis). */
export function grille(groupes) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const g of groupes) for (const p of g) for (const [x, y] of p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const c = Math.max(.7, Math.sqrt((x1 - x0) * (y1 - y0) / 140000)), W = Math.ceil((x1 - x0) / c) + 5, H = Math.ceil((y1 - y0) / c) + 5, g = new Uint8Array(W * H);
  const X = i => x0 + (i - 2) * c, Y = j => y0 + (j - 2) * c;
  for (const pp of groupes) for (let j = 0; j < H; j++) {
    const y = Y(j) + 1e-5, xs = [];
    for (const p of pp) for (let i = 0, k = p.length - 1; i < p.length; k = i++) if ((p[i][1] > y) !== (p[k][1] > y)) xs.push((p[k][0] - p[i][0]) * (y - p[i][1]) / (p[k][1] - p[i][1]) + p[i][0]);
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) for (let i = Math.max(0, Math.ceil((xs[k] - x0) / c + 2)); i < W && X(i) <= xs[k + 1]; i++) g[j * W + i] = 1;
  }
  return { g, W, H, c, X, Y };
}

/** Distance approchée au bord, en cellules. */
export function profondeur(g, W, H) {
  const d = new Float32Array(W * H), R = Math.SQRT2;
  for (let i = 0; i < d.length; i++) d[i] = g[i] ? 1e6 : 0;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; if (d[i]) d[i] = Math.min(d[i], d[i - 1] + 1, d[i - W] + 1, d[i - W - 1] + R, d[i - W + 1] + R); }
  for (let y = H - 2; y > 0; y--) for (let x = W - 2; x > 0; x--) { const i = y * W + x; if (d[i]) d[i] = Math.min(d[i], d[i + 1] + 1, d[i + W] + 1, d[i + W + 1] + R, d[i + W - 1] + R); }
  return d;
}

/** Amincissement de Zhang et Suen : réduit les zones à une ligne d'un pixel. */
function amincir(src, W) {
  const g = src.slice(), o = [-W, -W + 1, 1, W + 1, W, W - 1, -1, -W - 1];
  let vifs = []; for (let i = 0; i < g.length; i++) if (g[i]) vifs.push(i);
  for (let change = true; change;) {
    change = false;
    for (let pas = 0; pas < 2; pas++) {
      const suppr = [];
      for (const i of vifs) {
        const v = o.map(k => g[i + k]); let B = 0, A = 0;
        for (let k = 0; k < 8; k++) { B += v[k]; if (!v[k] && v[(k + 1) % 8]) A++; }
        if (B < 2 || B > 6 || A !== 1) continue;
        if (pas ? v[0] * v[2] * v[6] || v[0] * v[4] * v[6] : v[0] * v[2] * v[4] || v[2] * v[4] * v[6]) continue;
        suppr.push(i);
      }
      if (suppr.length) { change = true; for (const i of suppr) g[i] = 0; vifs = vifs.filter(i => g[i]); }
    }
  }
  return g;
}

/**
 * Zones larges : une ligne médiane unique laisserait les bords sombres. On découpe la zone en couronnes d'environ
 * 18 mm, avec une ouverture de l'une à l'autre : le ruban suit alors le contour, puis rentre vers le centre.
 */
function couronnes(g, prof, { W, H, c, X, Y }, depart, pas = 18) {
  for (let k = 1; k < 12; k++) {
    const s = k * pas / c, sep = Math.max(2, 2.2 / c), vu = new Uint8Array(W * H); let coupe = false;
    for (let i = 0; i < prof.length; i++) {
      if (vu[i] || prof[i] < s) continue;
      const zone = [i]; vu[i] = 1; let max = 0;
      for (let q = 0; q < zone.length; q++) { const j = zone[q]; max = Math.max(max, prof[j]); for (const n of [j - 1, j + 1, j - W, j + W]) if (!vu[n] && prof[n] >= s) { vu[n] = 1; zone.push(n); } }
      if (max < s + 6 / c) continue;
      // Une ouverture par noyau intérieur, au plus près du départ
      const d = j => dist([X(j % W), Y(Math.floor(j / W))], depart), portes = [], vus = new Set();
      for (const j of zone) {
        if (prof[j] < s + sep || vus.has(j)) continue;
        const n = [j]; vus.add(j); let p = j;
        for (let q = 0; q < n.length; q++) { if (d(n[q]) < d(p)) p = n[q]; for (const m of [n[q] - 1, n[q] + 1, n[q] - W, n[q] + W]) if (!vus.has(m) && prof[m] >= s + sep) { vus.add(m); n.push(m); } }
        if (n.length * c * c > 25) portes.push([X(p % W), Y(Math.floor(p / W))]); else for (const m of n) prof[m] = s;   // miette : on la laisse au ruban voisin
      }
      if (!portes.length) continue;
      for (const j of zone) if (prof[j] < s + sep && !portes.some(p => dist([X(j % W), Y(Math.floor(j / W))], p) < 2 * sep * c + 1)) g[j] = 0;
      coupe = true;
    }
    if (!coupe) return;
  }
}

/** Squelette -> graphe { N: Map id -> [x, y, rayon], E: [{a, b, p}] }. */
function graphe(sk, prof, { W, c, X, Y }) {
  const vois = i => { const r = []; for (const [dx, dy] of D8) { const k = i + dx + dy * W; if (!sk[k]) continue; if (dx && dy && (sk[i + dx] || sk[i + dy * W])) continue; r.push(k); } return r; };
  const pt = i => [X(i % W), Y(Math.floor(i / W))], N = new Map(), E = [], vu = new Set();
  const noeud = i => { if (!N.has(i)) N.set(i, [...pt(i), prof[i] * c]); };
  const px = []; for (let i = 0; i < sk.length; i++) if (sk[i]) px.push(i);
  for (const i of px) if (vois(i).length !== 2) noeud(i);
  const suivre = (dep, pr) => {
    const p = [pt(dep)]; let a = dep, b = pr;
    for (;;) { p.push(pt(b)); vu.add(b); if (N.has(b)) break; const n = vois(b).find(k => k !== a); if (n === undefined) { noeud(b); break; } a = b; b = n; }
    return { a: dep, b, p, fin: a };
  };
  const faits = new Set();
  for (const i of [...N.keys()]) for (const k of vois(i)) { if (faits.has(i + ',' + k)) continue; const e = suivre(i, k); faits.add(i + ',' + k); faits.add(e.b + ',' + e.fin); E.push(e); vu.add(i); }
  for (const i of px) if (!vu.has(i) && !N.has(i)) { noeud(i); const e = suivre(i, vois(i)[0]); E.push(e); vu.add(i); }   // boucles isolées
  return { N, E };
}

const degre = (E, n) => E.reduce((s, e) => s + (e.a === n) + (e.b === n), 0);
const retourne = e => ({ ...e, a: e.b, b: e.a, p: e.p.slice().reverse() });

function nettoyer(G) {
  const { N } = G; let { E } = G;
  const fusionDeg2 = () => {
    for (let ok = true; ok;) {
      ok = false;
      for (const n of N.keys()) {
        const l = E.filter(e => e.a === n || e.b === n);
        if (l.length !== 2 || l[0] === l[1] || l.some(e => e.a === e.b)) continue;
        const u = l[0].b === n ? l[0] : retourne(l[0]), v = l[1].a === n ? l[1] : retourne(l[1]);
        E = E.filter(e => !l.includes(e)); E.push({ a: u.a, b: v.b, p: [...u.p, ...v.p.slice(1)] }); N.delete(n); ok = true;
      }
    }
  };
  const contracter = () => {
    for (;;) {
      const e = E.find(e => e.a !== e.b && longueur(e.p) < 2.5 && degre(E, e.a) > 1 && degre(E, e.b) > 1) || E.find(e => e.a === e.b && longueur(e.p) < 4);
      if (!e) break;
      E = E.filter(x => x !== e); if (e.a === e.b) continue;
      const P = N.get(e.a).slice(0, 2);
      for (const x of E) { if (x.b === e.b) { x.b = e.a; x.p = [...x.p, P]; } if (x.a === e.b) { x.a = e.a; x.p = [P, ...x.p]; } }
      N.delete(e.b);
    }
  };
  contracter(); fusionDeg2();
  // Barbules vers les coins : le ruban voisin les éclaire déjà. Un bout large (boule, tête de trait) est conservé.
  for (;;) {
    const l = E.filter(e => e.a !== e.b && (degre(E, e.a) === 1) !== (degre(E, e.b) === 1)).map(e => { const [z, j] = degre(E, e.a) === 1 ? [e.a, e.b] : [e.b, e.a]; return [longueur(e.p) + N.get(z)[2] - 1.5 * N.get(j)[2] - 1, e, j]; }).filter(x => x[0] < 0).sort((a, b) => longueur(a[1].p) - longueur(b[1].p));
    if (!l.length) break;
    const [, e, j] = l[0]; E = E.filter(x => x !== e); N.delete(e.a === j ? e.b : e.a); fusionDeg2();
  }
  contracter(); fusionDeg2();
  return { N, E };
}

const lisser = (p, n = 4) => { for (let k = 0; k < n; k++) p = p.map((q, i) => i && i < p.length - 1 ? [(p[i - 1][0] + 2 * q[0] + p[i + 1][0]) / 4, (p[i - 1][1] + 2 * q[1] + p[i + 1][1]) / 4] : q); return p; };
function simplifier(p, t) {
  if (p.length < 3) return p;
  let m = 0, k = 0; const a = p[0], b = p[p.length - 1], l = dist(a, b);
  for (let i = 1; i < p.length - 1; i++) { const d = l > 1e-6 ? Math.abs((p[i][0] - a[0]) * (b[1] - a[1]) - (p[i][1] - a[1]) * (b[0] - a[0])) / l : dist(p[i], a); if (d > m) { m = d; k = i; } }
  return m > t ? [...simplifier(p.slice(0, k + 1), t).slice(0, -1), ...simplifier(p.slice(k), t)] : [a, b];
}

/** Doublages de longueur minimale pour pouvoir tout parcourir d'un seul trait depuis s ; l'arrivée est libre. */
function doubler(N, E, s) {
  const id = [...N.keys()], ix = new Map(id.map((n, i) => [n, i])), n = id.length, d = new Float64Array(n * n).fill(1e9), via = new Int32Array(n * n).fill(-1);
  for (let i = 0; i < n; i++) d[i * n + i] = 0;
  E.forEach((e, k) => { const a = ix.get(e.a), b = ix.get(e.b); if (a !== b && e.l < d[a * n + b]) { d[a * n + b] = d[b * n + a] = e.l; via[a * n + b] = via[b * n + a] = k; } });
  const suiv = new Int32Array(n * n).fill(-1);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (via[i * n + j] >= 0) suiv[i * n + j] = j;
  for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) { const a = d[i * n + k]; if (a < 1e8) for (let j = 0; j < n; j++) if (a + d[k * n + j] < d[i * n + j] - 1e-9) { d[i * n + j] = a + d[k * n + j]; suiv[i * n + j] = suiv[i * n + k]; } }
  const T = id.map((_, i) => i).filter(i => (degre(E, id[i]) % 2 === 1) !== (id[i] === s));       // nombre impair : un nœud reste libre, c'est l'arrivée
  const D = (a, b) => a < 0 || b < 0 ? 0 : d[a * n + b], reste = [...T, -1], paires = [];
  while (reste.length) {
    let m = [1e18, 0, 1];
    for (let i = 0; i < reste.length; i++) for (let j = i + 1; j < reste.length; j++) { const v = reste[i] < 0 || reste[j] < 0 ? (reste.length === 2 ? 0 : 1e12) : D(reste[i], reste[j]); if (v < m[0]) m = [v, i, j]; }
    paires.push([reste[m[1]], reste[m[2]]]); reste.splice(m[2], 1); reste.splice(m[1], 1);
  }
  for (let ok = true, t = 0; ok && t < 60; t++) {
    ok = false;
    for (let i = 0; i < paires.length; i++) for (let j = i + 1; j < paires.length; j++) {
      const [a, b] = paires[i], [c, e] = paires[j], v = D(a, b) + D(c, e);
      if (D(a, c) + D(b, e) < v - 1e-6) { paires[i] = [a, c]; paires[j] = [b, e]; ok = true; }
      else if (D(a, e) + D(b, c) < v - 1e-6) { paires[i] = [a, e]; paires[j] = [b, c]; ok = true; }
    }
  }
  const double = new Set();
  for (const [a, b] of paires) if (a >= 0 && b >= 0) for (let i = a; i !== b;) { const j = suiv[i * n + b]; if (j < 0) break; const k = via[i * n + j]; double.has(k) ? double.delete(k) : double.add(k); i = j; }
  return double;
}

/** Parcours eulérien (Fleury) : on ne franchit un passage sans retour qu'une fois le reste éclairé, et on va au plus droit. */
function parcourir(E, double, s) {
  const reste = E.flatMap((e, k) => double.has(k) ? [{ ...e, k }, { ...e, k }] : [{ ...e, k }]), out = []; let n = s, dir = null;
  const tout = (dep, sauf) => { const vus = new Set([dep]), pile = [dep]; let c = 0; const pris = new Set([sauf]); while (pile.length) { const x = pile.pop(); for (const e of reste) if (!pris.has(e) && (e.a === x || e.b === x)) { pris.add(e); c++; const y = e.a === x ? e.b : e.a; if (!vus.has(y)) { vus.add(y); pile.push(y); } } } return c === reste.length - 1; };
  const cap = (p, fin) => { const q = fin ? p.slice().reverse() : p; let i = 1; while (i < q.length - 1 && dist(q[0], q[i]) < 4) i++; const l = dist(q[0], q[i]) || 1; return [(q[i][0] - q[0][0]) / l, (q[i][1] - q[0][1]) / l]; };
  while (reste.length) {
    const c = reste.filter(e => e.a === n || e.b === n).map(e => [e, e.a === n ? e : retourne(e)]); if (!c.length) break;
    const dern = out[out.length - 1];
    c.forEach(x => { const v = cap(x[1].p); x[2] = (dir ? v[0] * dir[0] + v[1] * dir[1] : 0) - (dern && dern.k === x[0].k ? 3 : 0) - (reste.length > 1 && !tout(x[1].b, x[0]) ? 100 : 0); });
    c.sort((a, b) => b[2] - a[2]);
    const [brut, e] = c[0]; reste.splice(reste.indexOf(brut), 1); out.push(e); n = e.b; const q = cap(e.p, true); dir = [-q[0], -q[1]];
  }
  return out;
}

/**
 * creux, passages : groupes de polygones ; depart : [x, y] ; ep : épaisseur du ruban.
 * Renvoie { pts, longueur, plis, aretes: [{p, n}] } ou null.
 */
export function cheminRuban(creux, passages, depart, ep) {
  const G = grille([creux, ...passages]);
  couronnes(G.g, profondeur(G.g, G.W, G.H), G, depart);
  const prof = profondeur(G.g, G.W, G.H);
  const { N, E } = nettoyer(graphe(amincir(G.g, G.W), prof, G));
  if (!N.size) return null;
  if (!E.length) { const p = [...N.values()][0]; return { pts: [[p[0] - p[2] / 2, p[1]], [p[0] + p[2] / 2, p[1]]], longueur: p[2], plis: 0, aretes: [] }; }
  for (const e of E) {
    e.p[0] = N.get(e.a).slice(0, 2); e.p[e.p.length - 1] = N.get(e.b).slice(0, 2); e.p = lisser(e.p, 6);
    // Au bout d'un trait ou dans un point, on pousse un peu plus loin pour bien éclairer l'extrémité.
    for (const fin of [false, true]) {
      const n = fin ? e.b : e.a; if (e.a === e.b || degre(E, n) !== 1) continue;
      const q = fin ? e.p : e.p.slice().reverse(), z = q[q.length - 1]; let i = q.length - 2; while (i > 0 && dist(q[i], z) < 4) i--;
      const l = dist(q[i], z) || 1, r = Math.max(0, N.get(n)[2] - 4) * .6, P = [z[0] + (z[0] - q[i][0]) / l * r, z[1] + (z[1] - q[i][1]) / l * r];
      q.push(P); e.p = fin ? q : q.reverse(); N.set(n, [...P, N.get(n)[2]]);
    }
  }
  // Départ : point de la ligne médiane le plus proche de l'arrivée du câble
  let m = [1e9]; E.forEach(e => e.p.forEach((q, i) => { const d = dist(q, depart); if (d < m[0]) m = [d, e, i]; }));
  let s; const [, e0, i0] = m;
  if (longueur(e0.p.slice(0, i0 + 1)) < 3) s = e0.a; else if (longueur(e0.p.slice(i0)) < 3) s = e0.b;
  else { s = 'depart'; N.set(s, [...e0.p[i0], 0]); E.splice(E.indexOf(e0), 1, { a: e0.a, b: s, p: e0.p.slice(0, i0 + 1) }, { a: s, b: e0.b, p: e0.p.slice(i0) }); }
  // Seul le réseau relié au départ est parcouru
  const lies = new Set([s]); for (let ok = true; ok;) { ok = false; for (const e of E) if (lies.has(e.a) !== lies.has(e.b)) { lies.add(e.a); lies.add(e.b); ok = true; } }
  const F = E.filter(e => lies.has(e.a)).map(e => ({ ...e, l: longueur(e.p) })), M = new Map([...N].filter(([n]) => lies.has(n)));
  const double = doubler(M, F, s), suite = parcourir(F, double, s), ec = ep / 2 + .3, rayon = q => prof[Math.round((q[1] - G.Y(0)) / G.c) * G.W + Math.round((q[0] - G.X(0)) / G.c)] * G.c || 0;
  let pts = [];
  for (const e of suite) {
    const p = double.has(e.k) ? e.p.map((q, i) => { const a = e.p[Math.max(0, i - 1)], b = e.p[Math.min(e.p.length - 1, i + 1)], l = dist(a, b) || 1, w = Math.min(ec, Math.max(.4, rayon(q) * .5)); return [q[0] + (b[1] - a[1]) / l * w, q[1] - (b[0] - a[0]) / l * w]; }) : e.p;
    pts.push(...p);
  }
  const net = []; for (const q of pts) if (!net.length || dist(q, net[net.length - 1]) > .4) net.push(q);
  pts = simplifier(lisser(net, 3), .08);
  const g = simplifier(pts, 2), plis = g.reduce((n, q, i) => { if (!i || i === g.length - 1) return n; const a = Math.atan2(q[1] - g[i - 1][1], q[0] - g[i - 1][0]), b = Math.atan2(g[i + 1][1] - q[1], g[i + 1][0] - q[0]); return n + (Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))) > .5); }, 0);
  return { pts, longueur: longueur(pts), plis, aretes: F.map((e, k) => ({ p: simplifier(e.p, .1), n: double.has(k) ? 2 : 1 })) };
}
