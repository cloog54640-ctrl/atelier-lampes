// Moteur géométrique : réglages -> pièces 3D étanches. Unités : mm, y vers le haut, z vers l'avant de la lampe.
import Module from './lib/manifold.js';
import wasm from './lib/manifold-wasm.js';
import { aplatir, courbe } from './formes.js';
import { cheminRuban, grille, profondeur } from './ruban.js';

let M, CS, sac = [];
const octets = b => Uint8Array.from(atob(b), c => c.charCodeAt(0));
export { octets };

export async function demarrer() {
  M = await Module({ wasmBinary: octets(wasm) });
  M.setup();
  CS = M.CrossSection;
  // Chaque objet créé est noté pour libérer la mémoire WebAssembly après le calcul.
  const cibles = [M.CrossSection, Object.getPrototypeOf(M.CrossSection.prototype), M.CrossSection.prototype, M.Manifold, M.Manifold.prototype, Object.getPrototypeOf(M.Manifold.prototype), M.Vector2_vec2.prototype];
  for (const cible of cibles.filter(c => c && c !== Object.prototype))
    for (const n of Object.getOwnPropertyNames(cible)) {
      const f = cible[n];
      if (typeof f !== 'function' || /^(constructor|prototype|_.*_|toString|valueOf|hasOwnProperty|isPrototypeOf|propertyIsEnumerable|toLocaleString|delete|clone|isDeleted|deleteLater|isAliasOf)$/.test(n)) continue;
      cible[n] = function (...a) { const r = f.apply(this, a); noter(r); return r; };
    }
  // La bibliothèque oublie de libérer ses listes de points intermédiaires : on les note aussi.
  for (const n of ['Vector_vec2', 'Vector2_vec2']) { const V = M[n]; M[n] = function () { const v = new V(); sac.push(v); return v; }; }
}
const noter = r => { if (Array.isArray(r)) r.forEach(noter); else if (r && typeof r === 'object' && typeof r.delete === 'function') sac.push(r); };
const vider = () => { for (const o of new Set(sac)) { try { if (!o.isDeleted || !o.isDeleted()) o.delete(); } catch { /* déjà libéré */ } } sac = []; };

/* ---------- 2D ---------- */
const plan = (p, regle = 'NonZero') => { const c = new CS(p.filter(q => q.length > 2), regle); sac.push(c); return c; };
const vide = () => plan([[[0, 0], [0, 0], [0, 0]]]);
const dec = (c, d) => d ? c.offset(d, 'Round', 2, 48).simplify(.01) : c;
const union = l => l.length ? l.length === 1 ? l[0] : CS.union(l) : vide();
const rien = c => c.isEmpty() || c.area() < .5;
const disque = (x, y, r, n = 24) => Array.from({ length: n }, (_, i) => [x + r * Math.cos(2 * Math.PI * i / n), y + r * Math.sin(2 * Math.PI * i / n)]);
const gelule = (p, q, r) => CS.hull([plan([disque(p[0], p[1], r, 32)]), plan([disque(q[0], q[1], r, 32)])]);
/** Supprime éclats et pincements plus fins que 2r : indispensable pour des maillages étanches une fois arrondis en STL. */
const lisser = (c, r = .15) => dec(dec(c, -r), r);
const garder = (c, aire) => { const g = c.decompose(); return g.every(x => x.area() >= aire) ? c : union(g.filter(x => x.area() >= aire)); };

export function dedans(polys, x, y) {
  let r = false;
  for (const p of polys) for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) r = !r;
  return r;
}

/** Plus court segment entre deux ensembles de polygones : [distance, point de A, point de B]. */
function proche(A, B, ok) {
  let best = [1e9];
  const essai = (S, T, inv) => {
    for (const p of S) for (const a of p) for (const q of T) for (let i = 0, j = q.length - 1; i < q.length; j = i++) {
      const ux = q[i][0] - q[j][0], uy = q[i][1] - q[j][1], l = ux * ux + uy * uy || 1e-9;
      const t = Math.max(0, Math.min(1, ((a[0] - q[j][0]) * ux + (a[1] - q[j][1]) * uy) / l));
      const b = [q[j][0] + t * ux, q[j][1] + t * uy], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (d < best[0] && (!ok || ok(a, b))) best = inv ? [d, b, a] : [d, a, b];
    }
  };
  essai(A, B, false); essai(B, A, true);
  return best;
}
const prolonge = ([d, p, q], e) => { const x = d > 1e-6 ? (q[0] - p[0]) / d : 0, y = d > 1e-6 ? (q[1] - p[1]) / d : 0; return [[p[0] - x * e, p[1] - y * e], [q[0] + x * e, q[1] + y * e]]; };

/** Relie les morceaux isolés (points, accents, mots) par des ponts. Renvoie [contour, nombre de ponts, ponts]. */
function relier(c, larg) {
  let n = 0; const G = [];
  for (; n < 40; n++) {
    const g = c.decompose().sort((a, b) => b.area() - a.area());
    if (g.length < 2) break;
    const T = g.map(x => x.toPolygons());
    let m = [1e9], k = 1;
    for (let i = 1; i < g.length; i++) { const r = proche(T[0], T[i]); if (r[0] < m[0]) { m = r; k = i; } }
    const b = g[k].bounds(), l = Math.min(larg, .85 * Math.min(b.max[0] - b.min[0], b.max[1] - b.min[1]));
    const [p, q] = prolonge(m, l * .55);
    G.push(gelule(p, q, l / 2)); c = c.add(G[G.length - 1]);
  }
  return [c, n, G];
}

/** Bords gauche et droit d'un contour, ligne par ligne. */
function profil(polys, ys) {
  const g = ys.map(() => 1e9), d = ys.map(() => -1e9), pas = ys[1] - ys[0];
  for (const p of polys) for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [a, b] = p[i][1] < p[j][1] ? [p[i], p[j]] : [p[j], p[i]];
    for (let k = Math.max(0, Math.ceil((a[1] - ys[0]) / pas)); k < ys.length && ys[k] <= b[1]; k++) {
      const x = a[0] + (b[0] - a[0]) * (b[1] > a[1] ? (ys[k] - a[1]) / (b[1] - a[1]) : 0);
      if (x < g[k]) g[k] = x; if (x > d[k]) d[k] = x;
    }
  }
  return [g, d];
}

/** Polygones d'un caractère, y vers le haut. */
export function glyphe(police, car, corps) {
  const out = []; let p, x = 0, y = 0;
  for (const c of police.charToGlyph(car).getPath(0, 0, corps).commands) {
    if (c.type === 'Z') continue;
    if (c.type === 'M') out.push(p = [[c.x, -c.y]]);
    else if (c.type === 'L') p.push([c.x, -c.y]);
    else courbe(p, x, y, c.type === 'Q' ? [c.x1, -c.y1, c.x, -c.y] : [c.x1, -c.y1, c.x2, -c.y2, c.x, -c.y]);
    x = c.x; y = -c.y;
  }
  return out;
}

function boite(pp) {
  let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
  for (const p of pp) for (const [x, y] of p) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y; }
  return [a, b, c, d];
}

/** Découpe un prénom composé en lignes, de haut en bas : « Jean-Pierre » -> ['Jean', 'Pierre']. */
export function lignesNom(S) {
  if (S.dispo !== 'dessus') return [S.texte];
  const l = S.texte.replace(/\s*[-\u2010-\u2015]\s*/g, S.tiret ? '- ' : ' ').split(/\s+/).filter(x => x && x !== '-');
  return l.length ? l : [S.texte];
}

/** Pose les lettres d'une ligne côte à côte, à l'échelle e. */
function poserLigne(S, police, cars, brut, e, corps, bord) {
  const [, y0, , y1] = boite(brut.flat()), h = (y1 - y0) * e + 2 * bord;
  const ys = Array.from({ length: 160 }, (_, i) => y0 * e - bord - 1 + i * (h + 2) / 159);
  const L = []; let plume = 0, prec = null, pg = null, colle = true;
  cars.forEach((ch, i) => {
    const g = police.charToGlyph(ch), av = (g.advanceWidth || 0) / police.unitsPerEm * corps * e;
    if (pg) plume += police.getKerningValue(pg, g) / police.unitsPerEm * corps * e;
    pg = g;
    if (!brut[i].length) { plume += av; colle = !!ch.trim(); return; }
    let c = dec(plan(brut[i].map(p => p.map(([x, y]) => [x * e, y * e]))), S.gras);
    const pf = profil(c.toPolygons(), ys);
    if (prec && colle && S.style !== 'contour') {
      let ecart = 1e9;
      ys.forEach((_, k) => { if (pf[0][k] < 1e8 && prec[k] > -1e8) ecart = Math.min(ecart, pf[0][k] + plume - prec[k]); });
      const b = c.bounds();
      if (ecart < 1e8 && ecart > -S.chev) plume -= Math.min(ecart + S.chev, .6 * (b.max[0] - b.min[0]));
    }
    const dx = plume;
    prec = pf[1].map(v => v + dx); colle = true;
    L.push({ nom: ch, c: c.translate([dx, 0]) });
    plume += av + S.esp;
  });
  return L;
}

/** Empile les lignes, la dernière en bas : chacune descend jusqu'à l'écart voulu avec celle du dessous. */
function empiler(S, rangs) {
  const cadre = L => { const b = L.map(l => l.c.bounds()); return [Math.min(...b.map(q => q.min[0])), Math.min(...b.map(q => q.min[1])), Math.max(...b.map(q => q.max[0])), Math.max(...b.map(q => q.max[1]))]; };
  const B = rangs.map(cadre), W = Math.max(...B.map(b => b[2] - b[0])), n = rangs.length;
  const xs = Array.from({ length: 300 }, (_, i) => -1 + i * (W + 2) / 299), couche = L => profil(L.flatMap(l => l.c.toPolygons()).map(p => p.map(([x, y]) => [y, x])), xs);
  const ecart = S.style === 'contour' ? S.interC : S.inter; let bas = null, dessous;
  for (let k = n - 1; k >= 0; k--) {
    const b = B[k], jeu = W - (b[2] - b[0]), dx = -b[0] + (S.aligne === 'gauche' ? 0 : S.aligne === 'droite' ? jeu : jeu / 2);
    let L = rangs[k].map(l => ({ ...l, c: l.c.translate([dx, 0]) })), dy = 0;
    const pf = couche(L);
    if (bas) {
      let m = 1e9;
      xs.forEach((_, i) => { if (pf[0][i] < 1e8 && bas[i] > -1e8) m = Math.min(m, pf[0][i] - bas[i]); });
      // Les lettres s'imbriquent, mais jamais au point de mélanger les deux prénoms.
      dy = Math.max(ecart - m, dessous[3] - .35 * Math.min(dessous[3] - dessous[1], b[3] - b[1]) - b[1]);
      L = L.map(l => ({ ...l, c: l.c.translate([0, dy]) }));
    }
    bas = pf[1].map((v, i) => Math.max(v > -1e8 ? v + dy : -1e9, bas ? bas[i] : -1e9));
    dessous = [b[0] + dx, b[1] + dy, b[2] + dx, b[3] + dy];
    rangs[k] = L.map(l => ({ ...l, rang: n - 1 - k }));       // rang 0 : la ligne du bas
  }
  return rangs;
}

/** Liaisons réparties sur la largeur entre deux lignes, là où les lettres ne se touchent pas déjà. */
function lier(S, haut, bas, n) {
  const A = union(haut.map(l => l.c)), B = union(bas.map(l => l.c)), a = A.bounds(), b = B.bounds(), x0 = Math.max(a.min[0], b.min[0]), x1 = Math.min(a.max[0], b.max[0]), G = [], pas = (x1 - x0) / n;
  const y0 = Math.min(a.min[1], b.min[1]) - 1, y1 = Math.max(a.max[1], b.max[1]) + 1, max = .6 * Math.min(a.max[1] - a.min[1], b.max[1] - b.min[1]);
  for (let i = 0; i < n; i++) {
    const u = x0 + pas * (i + (i ? .12 : 0)), v = x0 + pas * (i + 1 - (i < n - 1 ? .12 : 0)), z = plan([[[u, y0], [v, y0], [v, y1], [u, y1]]]), p = A.intersect(z), q = B.intersect(z);
    if (rien(p) || rien(q) || p.intersect(q).area() > 6) continue;
    const m = proche(p.toPolygons(), q.toPolygons());
    if (m[0] > max) continue;
    const [s, t] = prolonge(m, S.pont * .55); G.push(gelule(s, t, S.pont / 2));
  }
  return G;
}

/** Prénom -> { O, lettres: [{nom, c}], ponts } */
function texte(S, police, al) {
  const noms = lignesNom(S), corps = 100, tous = [...noms.join('')];
  const manque = tous.filter(c => c.trim() && police.charToGlyphIndex(c) === 0);
  if (manque.length) al.push(['err', `Cette police ne contient pas : ${[...new Set(manque)].join(' ')}`]);
  const rangees = noms.map(t => { const cars = [...t]; return { cars, brut: cars.map(c => c.trim() && !manque.includes(c) ? glyphe(police, c, corps) : []) }; }).filter(r => r.brut.some(b => b.length));
  if (!rangees.length) return null;
  const [, y0, , y1] = boite(rangees[0].brut.flat());
  if (!(y1 > y0)) return null;
  const bord = S.style === 'contour' ? S.marge : S.gras, multi = rangees.length > 1;
  let e = Math.max(.05, (S.haut / rangees.length - 2 * bord) / (y1 - y0)), L;
  if (!multi) L = poserLigne(S, police, rangees[0].cars, rangees[0].brut, e, corps, bord);
  else {
    // Hauteur totale et largeurs égales : on ajuste l'échelle par essais successifs.
    const cible = S.style === 'contour' ? S.haut - 2 * S.marge : S.haut, k = rangees.map(() => 1); let rangs;
    for (let i = 0; i < 9; i++) {
      rangs = rangees.map((r, j) => poserLigne(S, police, r.cars, r.brut, e * k[j], corps, bord));
      const l = rangs.map(R => { const b = R.map(q => q.c.bounds()); return Math.max(...b.map(q => q.max[0])) - Math.min(...b.map(q => q.min[0])); }), W = Math.max(...l);
      rangs = empiler(S, rangs);
      const b = rangs.flat().map(q => q.c.bounds()), H = Math.max(...b.map(q => q.max[1])) - Math.min(...b.map(q => q.min[1]));
      const egal = S.tailles !== 'largeur' || l.every((v, j) => W - v < .5 || k[j] >= 3);
      if (egal && Math.abs(H - cible) < .1) break;
      if (S.tailles === 'largeur') l.forEach((v, j) => { k[j] = Math.min(3, k[j] * W / v); });
      if (S.tailles !== 'largeur' || i) e = Math.max(.05, e * cible / H);
    }
    L = rangs.flat();
  }
  if (!L.length) return null;
  const tout = union(L.map(l => l.c));
  if (S.style === 'contour') {
    // Une boîte qui suit le prénom à distance ; les lettres deviennent le décor du couvercle.
    const f = multi ? 14 : 6; let O = dec(dec(tout, S.marge + f), -f);   // deux lignes : on comble davantage l'intervalle
    O = union(O.decompose().map(g => plan([g.toPolygons().sort((a, b) => Math.abs(aire(b)) - Math.abs(aire(a)))[0]])));
    const [r, n, G] = relier(O, S.pont);
    return { O: r, lettres: null, ponts: n, decor: tout, P: G.length && union(G).subtract(O) };
  }
  let ponts = 0, plein = tout; const G = [], liens = [];
  for (const l of L) { const [r, n, g] = relier(l.c, S.pont); l.seul = l.c; l.c = r; ponts += n; G.push(...g); }
  if (multi) for (let k = 0, n = Math.max(...L.map(l => l.rang)); k < n; k++) { const g = lier(S, L.filter(l => l.rang === k + 1), L.filter(l => l.rang === k), S.liens); G.push(...g); liens.push(...g); }
  let O = union([...L.map(l => l.c), ...liens]), barre = null;
  if (S.barre) {
    const b = O.bounds(), r = Math.min(S.barreH / 2 - .1, 4), h = S.barreH, t = Math.min(6, S.haut * .08);
    barre = dec(plan([[[b.min[0] + r, t - h + r], [b.max[0] - r, t - h + r], [b.max[0] - r, t - r], [b.min[0] + r, t - r]]]), r);
    O = O.add(barre); plein = plein.add(barre);
  }
  const [r, n, g] = relier(O, S.pont); G.push(...g);
  return { O: r, lettres: L, ponts: ponts + n, liens: liens.length, barre, P: G.length && union(G).subtract(plein) };
}
const aire = p => { let s = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return s / 2; };

/** Partage le contour en une zone par lettre, sans miettes. */
function partager(O, L, barre, droite) {
  const z = []; let pris = null;
  const ordre = L.map((_, i) => i); if (droite) ordre.reverse();           // la première servie passe au-dessus
  for (const i of ordre) { const c = L[i].c; z[i] = pris ? c.subtract(pris) : c; pris = pris ? pris.add(c) : c; }
  let reste = O.subtract(pris);
  if (barre) {
    const rang = L.map((l, i) => i).filter(i => !L[i].rang), b = O.bounds(), bb = rang.map(i => L[i].c.bounds());   // la barre se partage entre les lettres du bas
    rang.forEach((iz, i) => {
      const a = i ? (bb[i - 1].max[0] + bb[i].min[0]) / 2 : b.min[0] - 1, c = i < rang.length - 1 ? (bb[i].max[0] + bb[i + 1].min[0]) / 2 : b.max[0] + 1;
      if (c > a) z[iz] = z[iz].add(reste.intersect(plan([[[a, b.min[1] - 1], [c, b.min[1] - 1], [c, b.max[1] + 1], [a, b.max[1] + 1]]])));
    });
    reste = O.subtract(union(z));
  }
  // Les fragments détachés rejoignent la zone voisine avec laquelle ils ont le plus de contact.
  const miettes = reste.decompose().map(c => [c, -1]);
  z.forEach((c, i) => { const g = c.decompose().sort((a, b) => b.area() - a.area()); if (g.length > 1) { z[i] = g[0]; g.slice(1).forEach(x => miettes.push([x, i])); } });
  for (const [m] of miettes.filter(m => m[0].area() > .01)) {
    const gros = m.offset(.3, 'Round', 2, 16); let best = 0, k = 0;
    z.forEach((c, i) => { const a = gros.intersect(c).area(); if (a > best) { best = a; k = i; } });
    if (best) z[k] = z[k].add(m.offset(.01, 'Miter').intersect(O));
  }
  return z;
}

/** Traits du décor (repère dessin) -> surface en mm. T convertit le repère dessin en mm. */
function encre(traits, T, S) {
  const pp = [];
  const mm = ([x, y]) => [x * T.e + T.x, -y * T.e + T.y];
  for (const t of traits) {
    if (t.g) { t.g.forEach(q => pp.push(q.map(mm).reverse())); continue; }      // zones à trous, issues d'une image
    const p = t.p.map(mm);
    if (t.f) { if (p.length > 2) pp.push(aire(p) < 0 ? p.reverse() : p); continue; }
    const r = (t.w || S.trait) / 2;
    p.forEach((a, i) => {
      pp.push(disque(a[0], a[1], r, 20));
      if (!i) return;
      const b = p[i - 1], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (d < 1e-6) return;
      const nx = -(a[1] - b[1]) / d * r, ny = (a[0] - b[0]) / d * r;
      pp.push([[b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny], [a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny]]);
    });
  }
  return pp.length ? plan(pp) : null;
}

/** Forme de la bibliothèque, image vectorisée ou dessin à la main -> contour et repère. */
function forme(S, F) {
  let c = null;
  for (const o of F.o) {                                   // o : [{p: polygones, moins}]
    const q = plan(o.p.map(p => p.map(([x, y]) => [x, -y])), o.regle || 'NonZero');
    c = !c ? (o.moins ? null : q) : o.moins ? c.subtract(q) : c.add(q);
  }
  if (!c || c.isEmpty()) return null;
  if (S.boucher) c = plan(c.toPolygons().filter(p => aire(p) > 0));
  const b = c.bounds(), e = (S.haut - 2 * S.gras) / (b.max[1] - b.min[1]);
  const T = { e, x: -b.min[0] * e, y: -b.min[1] * e };
  c = garder(dec(c.scale(e).translate([T.x, T.y]).simplify(.03), S.gras), 8);
  if (c.isEmpty()) return null;
  const [O, ponts, G] = relier(c, S.pont);
  return { O, ponts, T, lettres: null, P: G.length && union(G).subtract(c) };
}

/* ---------- Accroches et câble ---------- */
function accroches(cav, n) {
  const R = 4.6, l = 9, K = dec(cav, -R - .4), pp = K.toPolygons(), out = [];
  if (K.isEmpty()) return out;
  const b = K.bounds(), bon = (x, y) => dedans(pp, x, y) && dedans(pp, x, y + l), N = 60, lignes = [];
  for (let j = 1; j < N; j++) {
    const y = b.max[1] - l - (b.max[1] - l - b.min[1]) * j / N, xs = [];
    for (let i = 1; i < 2 * N; i++) { const x = b.min[0] + (b.max[0] - b.min[0]) * i / (2 * N); if (bon(x, y)) xs.push(x); }
    if (xs.length) lignes.push([y, xs]);
  }
  if (!lignes.length) return out;
  const mx = cav.toPolygons().flat().reduce((s, p, _, a) => s + p[0] / a.length, 0), H = b.max[1] - b.min[1] || 1, W = b.max[0] - b.min[0] || 1;
  let best = -1e9, choix;
  for (const [y, xs] of lignes) {
    const h = (y - b.min[1]) / H;
    if (n === 2) { const a = xs[0], c = xs[xs.length - 1], s = (c - a) / W + .8 * h; if (c - a > 2 * R + 4 && s > best) { best = s; choix = [[a, y], [c, y]]; } }
    else for (const x of xs) { const s = h - 2 * Math.abs(x - mx) / W; if (s > best) { best = s; choix = [[x, y]]; } }
  }
  if (!choix) return accroches(cav, 1);
  return choix.map(([x, y]) => union([plan([disque(x, y, R, 40)]), gelule([x, y], [x, y + l], 2.3)]));
}

/** Point de départ du ruban : en bas de la première lettre, un peu à l'écart de l'angle. */
function depart(cav, X, r) {
  let c = cav;
  if (X.lettres) {
    const l = X.lettres.find(l => !l.rang).seul, b = l.bounds(), g = cav.bounds();
    const z = cav.intersect(X.barre ? plan([[[g.min[0] - 1, g.min[1] - 1], [b.max[0], g.min[1] - 1], [b.max[0], g.max[1] + 1], [g.min[0] - 1, g.max[1] + 1]]]) : l);
    if (!rien(z)) c = z;
  }
  const p = c.toPolygons().flat(), y = Math.min(...p.map(q => q[1])), bas = p.filter(q => q[1] < y + .4).map(q => q[0]), a = Math.min(...bas), z = Math.max(...bas);
  return [Math.min(a + r + 2, (a + z) / 2), y];
}

/** Choisit où percer entre deux compartiments : court, et le plus loin possible des bords extérieurs. */
function meilleurPassage(A, B, m, ok, OP, large) {
  const bord = p => { let d = 1e9; for (const q of OP) for (let i = 0, j = q.length - 1; i < q.length; j = i++) { const ux = q[i][0] - q[j][0], uy = q[i][1] - q[j][1], t = Math.max(0, Math.min(1, ((p[0] - q[j][0]) * ux + (p[1] - q[j][1]) * uy) / (ux * ux + uy * uy || 1e-9))); d = Math.min(d, Math.hypot(p[0] - q[j][0] - t * ux, p[1] - q[j][1] - t * uy)); } return d; };
  let C = [m], best = m, note = -1e9;
  for (const p of A) for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const n = Math.max(1, Math.ceil(Math.hypot(p[i][0] - p[j][0], p[i][1] - p[j][1]) / 1.5));
    for (let k = 0; k < n; k++) { const a = [p[j][0] + (p[i][0] - p[j][0]) * k / n, p[j][1] + (p[i][1] - p[j][1]) * k / n]; if (Math.hypot(a[0] - m[1][0], a[1] - m[1][1]) > 80) continue; let d = 1e9, z; for (const q of B) for (let u = 0, v = q.length - 1; u < q.length; v = u++) { const x = q[u][0] - q[v][0], y = q[u][1] - q[v][1], t = Math.max(0, Math.min(1, ((a[0] - q[v][0]) * x + (a[1] - q[v][1]) * y) / (x * x + y * y || 1e-9))), b = [q[v][0] + t * x, q[v][1] + t * y], e = Math.hypot(a[0] - b[0], a[1] - b[1]); if (e < d) { d = e; z = b; } } if (d < m[0] + .8) C.push([d, a, z]); }
  }
  if (C.length > 60) { const pas = C.length / 60; C = Array.from({ length: 60 }, (_, i) => C[Math.floor(i * pas)]); }
  for (const c of C) { if (c !== m && !ok(c[1], c[2])) continue; const v = Math.min(bord([(c[1][0] + c[2][0]) / 2, (c[1][1] + c[2][1]) / 2]), large * 1.5) - c[0] * .5; if (v > note) { note = v; best = c; } }
  return best;
}

/** Ligne épaisse (bouts ronds) de largeur l. */
const lignes = (L, l) => plan(L.flatMap(p => p.flatMap((a, i) => {
  const o = [disque(a[0], a[1], l / 2, 16)]; if (!i) return o;
  const b = p[i - 1], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d < 1e-6) return o;
  const x = -(a[1] - b[1]) / d * l / 2, y = (a[0] - b[0]) / d * l / 2;
  o.push([[b[0] - x, b[1] - y], [a[0] - x, a[1] - y], [a[0] + x, a[1] + y], [b[0] + x, b[1] + y]]); return o;
})));

/** Perce la sortie de câble. P : point choisi à la main (mm) ou null. Renvoie { m, serre, p, q } ; q absent = trou au dos. */
function cable(S, cav, O, b, zmax, P, dep) {
  const r = S.cableD / 2, manuel = S.cable === 'manuel' && P, CP = cav.toPolygons();
  if (S.cable === 'arriere' || (manuel && S.cableFace === 'dos')) {
    let x, y, serre;
    if (manuel) {
      const zone = dec(cav, -(r + .1)), Q = (zone.isEmpty() ? cav : zone).toPolygons();
      [x, y] = dedans(Q, ...P) ? P : proche(Q, [[P]])[1];
      serre = zone.isEmpty();
    } else {
      let k = cav, d = 0;
      for (let p = 8; p > .2; p /= 2) for (;;) { const s = dec(cav, -(d + p)); if (s.isEmpty()) break; k = s; d += p; }
      const q = k.decompose().map(c => c.bounds()).sort((a, c) => a.min[1] - c.min[1])[0];
      x = (q.min[0] + q.max[0]) / 2; y = (q.min[1] + q.max[1]) / 2; serre = d < r;
    }
    return { m: M.Manifold.extrude([disque(x, y, r, 40)], b + 2).translate([0, 0, -1]), serre, p: [x, y] };
  }
  const z0 = b + r + .2 + S.cableZ, z = Math.max(b + r + .2, Math.min(z0, zmax - r - .6));
  const ext = O.toPolygons().filter(p => manuel || aire(p) > 0);             // à la main, l'intérieur d'un « o » est permis aussi
  let p, q;                                                                  // p : sur la face extérieure, q : dans le creux
  if (manuel) {
    // Exactement à l'endroit choisi sur la paroi, puis tout droit vers l'intérieur
    let a, b2, d = 1e9;
    for (const c of ext) for (let i = 0, j = c.length - 1; i < c.length; j = i++) {
      const x = c[i][0] - c[j][0], y = c[i][1] - c[j][1], t = Math.max(0, Math.min(1, ((P[0] - c[j][0]) * x + (P[1] - c[j][1]) * y) / (x * x + y * y || 1e-9))), h = [c[j][0] + t * x, c[j][1] + t * y], e = Math.hypot(P[0] - h[0], P[1] - h[1]);
      if (e < d) { d = e; p = h; a = c[j]; b2 = c[i]; }
    }
    const L = Math.hypot(b2[0] - a[0], b2[1] - a[1]) || 1, nx = -(b2[1] - a[1]) / L, ny = (b2[0] - a[0]) / L; let m = 30;
    for (const c of CP) for (let i = 0, j = c.length - 1; i < c.length; j = i++) {
      const x = c[i][0] - c[j][0], y = c[i][1] - c[j][1], D = nx * y - ny * x; if (Math.abs(D) < 1e-9) continue;
      const u = ((c[j][0] - p[0]) * y - (c[j][1] - p[1]) * x) / D, v = ((c[j][0] - p[0]) * ny - (c[j][1] - p[1]) * nx) / D;
      if (u > 0 && u < m && v >= 0 && v <= 1) m = u;
    }
    q = m < 30 ? [p[0] + nx * m, p[1] + ny * m] : proche(CP, [[p]])[1];
  }
  else if (S.cable === 'debut' || S.cable === 'manuel') { q = dep; p = proche(ext, [[q]])[1]; }
  else {
    const ax = S.cable === 'gauche' || S.cable === 'droite' ? 0 : 1, sg = S.cable === 'droite' ? 1 : -1;
    q = CP.flat().reduce((a, c) => sg * c[ax] > sg * a[ax] ? c : a);
    const ob = O.bounds(); p = q.slice(); p[ax] = sg > 0 ? ob.max[0] : ob.min[ax];
  }
  const l = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, ux = (p[0] - q[0]) / l, uy = (p[1] - q[1]) / l;
  const m = M.Manifold.cylinder(l + 2 * r + 4, r, r, 40).rotate([0, 90, 0]).rotate([0, 0, Math.atan2(uy, ux) * 180 / Math.PI]).translate([q[0] - ux * (r + 2), q[1] - uy * (r + 2), z]);
  return { m, serre: z + r > zmax, p, q, z, loin: manuel && l > 3 * S.paroi + 2 };
}

/* ---------- Lithophanie ---------- */
/**
 * Épaisseur (mm) en tout point : fine là où l'image est claire, épaisse là où elle est sombre.
 * L : { lum: Float32Array 0..1, w, h } ; zoom 1 = l'image couvre juste le contour.
 */
function lithoEpaisseur(L, S, B) {
  const tmin = S.lithoMin, tmax = S.lithoMax, cx = (B.min[0] + B.max[0]) / 2 + S.lithoX, cy = (B.min[1] + B.max[1]) / 2 + S.lithoY;
  const W = B.max[0] - B.min[0], H = B.max[1] - B.min[1], a = S.lithoRot * Math.PI / 180, co = Math.cos(a), si = Math.sin(a);
  const mmPx = Math.max((Math.abs(W * co) + Math.abs(H * si)) / L.w, (Math.abs(W * si) + Math.abs(H * co)) / L.h) / (S.lithoZoom / 100);
  return (x, y) => {
    const dx = x - cx, dy = cy - y, u = (dx * co + dy * si) / mmPx + L.w / 2 - .5, v = (-dx * si + dy * co) / mmPx + L.h / 2 - .5;
    if (u < 0 || v < 0 || u > L.w - 1 || v > L.h - 1) return tmin;                 // hors de l'image : clair
    const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j, k = j * L.w + i, i2 = i + 1 < L.w ? 1 : 0, j2 = j + 1 < L.h ? L.w : 0;
    const l = (L.lum[k] * (1 - fu) + L.lum[k + i2] * fu) * (1 - fv) + (L.lum[k + j2] * (1 - fu) + L.lum[k + j2 + i2] * fu) * fv;
    return tmin + (1 - l) * (tmax - tmin);
  };
}

/** Plaque en relief sur la face intérieure (z de f - épaisseur à f), face extérieure plate, découpée à la forme du couvercle. */
function lithoPlaque(plat, ep, f, S) {
  const b = plat.bounds(), x0 = b.min[0] - .5, y0 = b.min[1] - .5, W = b.max[0] - x0 + .5, H = b.max[1] - y0 + .5;
  const c = Math.max(S.lithoFin === 'fine' ? .25 : .45, Math.sqrt(W * H / (S.lithoFin === 'fine' ? 320000 : 110000))), nx = Math.ceil(W / c) + 1, ny = Math.ceil(H / c) + 1, n = nx * ny;
  const v = new Float32Array((n + 1 + 2 * (nx + ny)) * 3), t = [], dehors = S.lithoFace === 'dehors', zp = dehors ? 0 : f;   // zp : face plate
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i, x = x0 + i * c, y = y0 + j * c; v.set([x, y, dehors ? ep(x, y) : f - ep(x, y)], 3 * k); }
  // Dessous : grille en relief, normales vers le bas
  for (let j = 0; j + 1 < ny; j++) for (let i = 0; i + 1 < nx; i++) { const a = j * nx + i, b2 = a + 1, d = a + nx, e = d + 1; t.push(a, d, b2, b2, d, e); }
  // Tour du bord, dans le sens direct vu du dessus
  const tour = [];
  for (let i = 0; i < nx - 1; i++) tour.push(i);
  for (let j = 0; j < ny - 1; j++) tour.push(j * nx + nx - 1);
  for (let i = nx - 1; i > 0; i--) tour.push((ny - 1) * nx + i);
  for (let j = ny - 1; j > 0; j--) tour.push(j * nx);
  const haut = tour.map((k, q) => { v.set([v[3 * k], v[3 * k + 1], zp], 3 * (n + 1 + q)); return n + 1 + q; });
  v.set([x0 + (nx - 1) * c / 2, y0 + (ny - 1) * c / 2, zp], 3 * n);
  tour.forEach((k, q) => {
    const k2 = tour[(q + 1) % tour.length], h = haut[q], h2 = haut[(q + 1) % tour.length];
    t.push(k, k2, h2, k, h2, h);                                                          // flancs
    t.push(n, h, h2);                                                                     // dessus, en éventail
  });
  if (dehors) for (let i = 0; i < t.length; i += 3) [t[i + 1], t[i + 2]] = [t[i + 2], t[i + 1]];   // relief au-dessus : tout s'inverse
  const m = new M.Manifold(new M.Mesh({ numProp: 3, vertProperties: v, triVerts: new Uint32Array(t) }));
  sac.push(m);
  return m.intersect(M.Manifold.extrude(plat, f));
}

/* ---------- ESP32 ---------- */
const rect = (x0, y0, x1, y1) => plan([[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]]);
const tourne = (c, e) => c.rotate(e.a).translate([e.x, e.y]);
/** Encombrement au sol du support, centré sur l'origine. Prise USB vers +x ; debout, le dos de la carte est vers -y. */
function piedEsp(S, mode) {
  const l = S.espL / 2 + .3;
  if (mode === 'plat') { const h = S.espW / 2 + 1.7; return [-l - 1.4, -h, l + 2, h]; }
  return [-l - 1.4, -3.9, l + 2, 3.9];
}
/** Support posé à z = 0. À plat : deux joues, une butée et deux traverses. Debout : une fente avec un grand dossier. */
function supportEsp(S, mode) {
  const Ex = M.Manifold.extrude, l = S.espL / 2 + .3, bloc = (x0, y0, x1, y1, h) => Ex(rect(x0, y0, x1, y1), h);
  if (mode === 'plat') {
    const w = S.espW / 2 + .3, k = S.espW / 2 - 3.2;
    let s = bloc(-l - 1.4, w, l, w + 1.4, 5).add(bloc(-l - 1.4, -w - 1.4, l, -w, 5)).add(bloc(-l - 1.4, -w - .1, -l, -w + 4, 5)).add(bloc(-l - 1.4, w - 4, -l, w + .1, 5));
    for (const x of [-l * .5, l * .5]) s = s.add(bloc(x - 1, -k, x + 1, k, 2));
    return s;
  }
  const f = S.espPcb + .3, y = -3.9;
  return bloc(-l - 1.4, y, l, y + 1.4, 11).add(bloc(-l - 1.4, y + 1.4 + f, l, y + 2.8 + f, 2.6)).add(bloc(-l - 1.4, y, -l, y + 2.8 + f, 2.6));
}
/**
 * Cherche une place dans le creux : d'abord la première lettre, puis les abords du départ du ruban.
 * Le ruban doit encore pouvoir passer à côté, aller et retour. Renvoie { mode, x, y, a, sol, reste } ou null.
 */
function placerEsp(S, cav, zones, interdit, dep, libre) {
  const modes = [['plat', 11], ['debout', S.espW + 2.5]].filter(q => libre >= q[1]).map(q => q[0]), rr = S.pose === 'plat' ? S.ruban / 2 : S.rubanEp + .4;
  for (const [zone, portee] of zones) {
    let ici = zone.intersect(cav); if (rien(ici)) continue;
    if (portee < 1e6) ici = ici.intersect(plan([disque(...dep, portee + 40, 48)]));
    ici = dec(interdit ? ici.subtract(interdit) : ici, -.3); if (rien(ici)) continue;
    // Contrôle local : seules les pièces du creux voisines de la zone comptent.
    const autour = dec(CS.hull([ici]), 30), local = cav.intersect(autour), large = dec(local, -rr), nb = large.isEmpty() ? 0 : garder(large, 1).decompose().length;
    const G = grille([ici.toPolygons()]), D = profondeur(G.g, G.W, G.H), pas = Math.max(1, Math.round(1.5 / G.c));
    // D'abord une place qui laisse le ruban longer la carte ; à défaut, au bout d'un trait, un peu moins éclairé.
    for (const [mode, sombre] of [...modes.map(q => [q, false]), ...modes.map(q => [q, true])]) {
      const [x0, y0, x1, y1] = piedEsp(S, mode), bord = [], C = [];
      for (let k = 0; k <= 12; k++) { const x = x0 + (x1 - x0) * k / 12; bord.push([x, y0], [x, y1], [x, 0]); }
      for (let k = 1; k < 8; k++) { const y = y0 + (y1 - y0) * k / 8; bord.push([x0, y], [x1, y]); }
      bord.sort((p, q) => Math.hypot(...q) - Math.hypot(...p));
      const mini = Math.min(-y0, y1) / G.c * .85;
      const plein = (x, y) => { const i = Math.round((x - G.X(0)) / G.c), j = Math.round((y - G.Y(0)) / G.c); return i > 0 && j > 0 && i < G.W && j < G.H ? D[j * G.W + i] : 0; };
      for (let j = 0; j < G.H; j += pas) for (let i = 0; i < G.W; i += pas) {
        const d = D[j * G.W + i]; if (d < mini) continue;
        const x = G.X(i), y = G.Y(j), e = Math.hypot(x - dep[0], y - dep[1]); if (e > portee) continue;
        for (let t = 0; t < 360; t += 15) {
          const c = Math.cos(t * Math.PI / 180), s = Math.sin(t * Math.PI / 180);
          if (!bord.every(([p, q]) => plein(x + p * c - q * s, y + p * s + q * c))) continue;
          // Près du départ, contre une paroi, dossier côté paroi.
          C.push([e * .25 + d * G.c * 1.5 + (mode === 'debout' ? plein(x - y0 * s, y + y0 * c) * G.c * .5 : 0), x, y, t]);
        }
      }
      C.sort((p, q) => p[0] - q[0]);
      for (let k = 0, n = 0; k < C.length && n < 120; k += Math.max(1, Math.floor(C.length / 120)), n++) {
        const [, x, y, t] = C[k], sol = tourne(rect(x0, y0, x1, y1), { x, y, a: t });
        if (sol.subtract(ici).area() > .5) continue;
        const r = dec(local.subtract(sol), -rr);
        if (nb && (r.isEmpty() || garder(r, 1).decompose().length !== nb)) continue;
        if (!sombre && nb && !rien(large.intersect(dec(sol, 12)).subtract(dec(r, 16)))) continue;
        // Le ruban ne doit pas se glisser entre la carte et la paroi.
        const net = cav.subtract(sol), fentes = net.subtract(dec(dec(net, -rr), rr + .05)).intersect(dec(sol, 6));
        const reste = garder(lisser(rien(fentes) ? net : net.subtract(dec(fentes, .05)), .1), 6);
        if (reste.decompose().length !== cav.decompose().length || !dedans(dec(reste, 1.5).toPolygons(), ...dep)) continue;
        return { mode, sombre, x, y, a: t, sol, reste };
      }
    }
  }
  return null;
}
/** Boîtier à part : prise USB d'un côté, deux encoches de câble de l'autre, capot emboîté. */
function boitierEsp(S, x, y) {
  const Ex = M.Manifold.extrude, p = 1.8, D = S.cableD + .3, l = S.espL + .6, W = Math.max(S.espW + .6 + 2.2, 2 * D + 6), L = l + 1.6 + 20, h = Math.max(13, D + 5), H = p + h, cy = W / 2;
  const rond = (d, r) => dec(rect(r - d, r - d, L + d - r, W + d - r), r), ext = rond(p, 3), int = rond(0, 1.2);
  const zc = p + 1.5 + D / 2, trous = [cy - D / 2 - 1.5, cy + D / 2 + 1.5];
  const carte = supportEsp(S, 'plat').rotate([0, 0, 180]).translate([l / 2 + .2, cy, p - .3]);
  let b = Ex(ext, H).subtract(Ex(int, h + 1).translate([0, 0, p])).add(carte.intersect(Ex(dec(int, .2), H)));
  b = b.subtract(Ex(rect(-p - 1, cy - 6.3, .5, cy + 6.3), 7).translate([0, 0, p + 1.8]));
  const cyl = (yy, d) => M.Manifold.cylinder(p + 4, d / 2, d / 2, 40).rotate([0, 90, 0]).translate([L - 2, yy, zc]);
  for (const yy of trous) b = b.subtract(Ex(plan([disque(yy, zc, D / 2, 40)]).add(rect(yy - D / 2, zc, yy + D / 2, H + 1)), p + 2).rotate([90, 0, 90]).translate([L - 1, 0, 0]));
  const lev = dec(int, -S.jeu - .05);
  let c = Ex(ext, p).add(Ex(lev.subtract(dec(lev, -1.4)).subtract(rect(L - 4, 0, L + 1, W)), 3.2).translate([0, 0, -3]));
  for (const yy of trous) c = c.add(Ex(rect(L + .1, yy - D / 2 + .2, L + p, yy + D / 2 - .2), H - zc + .1).translate([0, 0, zc - H]).subtract(cyl(yy, D).translate([0, 0, -H])));
  for (let k = 0; k < 4; k++) c = c.subtract(Ex(rect(l * .2 + k * 5, cy - 6, l * .2 + k * 5 + 1.8, cy + 6), p + 2).translate([0, 0, -1]));
  const o = [x + p, y + p, 0];
  return {
    pieces: [{ id: 'boitier_esp32', nom: 'Boîtier ESP32', genre: 'boitier', m: b.translate(o), z: 0 },
      { id: 'capot_esp32', nom: 'Capot ESP32', genre: 'capot', m: c.translate(o), z: H, imp: q => q.rotate([180, 0, 0]).translate([0, 0, p]) }],
    esp: { mode: 'boitier', x: x + p + l / 2 + .2, y: y + p + cy, a: 180, z: p - .3 + 2 }
  };
}

/**
 * Socle pour imprimer un couvercle debout : une bande de 5 mm sous la pièce, qui remplit aussi les creux du bas,
 * séparée de 0,3 mm et tenue par de fines attaches tous les 12 mm. Posé sur la face plate, plus mince que le couvercle.
 */
function socle(plat, z0) {
  const b = plat.bounds(), y0 = b.min[1], h = 4, g = .3, e = .6;
  const cadre = plan([[[b.min[0] - 2, y0 - 5], [b.max[0] + 2, y0 - 5], [b.max[0] + 2, y0 + h], [b.min[0] - 2, y0 + h]]]);
  let pied = cadre.subtract(dec(plat, g));
  pied = union(pied.decompose().filter(c => c.bounds().min[1] < y0 - 4.5));                // pas de morceaux coincés dans les lettres
  if (rien(pied)) return null;
  const n = Math.max(2, Math.ceil((b.max[0] - b.min[0]) / 12)), pas = (b.max[0] - b.min[0]) / n, bandes = [];
  for (let i = 0; i <= n; i++) { const x = b.min[0] + i * pas; bandes.push([[x - .6, y0 - 5], [x + .6, y0 - 5], [x + .6, y0 + h], [x - .6, y0 + h]]); }
  const attaches = plan(bandes).intersect(dec(plat, g + .5)).subtract(dec(plat, -e)).intersect(dec(pied, .5)).intersect(cadre);
  return M.Manifold.extrude(pied.add(attaches), e).translate([0, 0, z0]);
}

/* ---------- Assemblage ---------- */
/**
 * S : réglages ; R : { police, forme: {o}, decor: [traits], cable: [x, y] en repère dessin }.
 * Renvoie { pieces, contour, cavite, T, alertes, stats } ; chaque pièce porte ses maillages d'aperçu et d'export.
 */
export function construire(S, R) {
  const al = [];
  // Passages entre compartiments : rond (diamètre), carré (côté) ou rectangulaire
  // Lithophanie : le couvercle prend l'épaisseur la plus forte
  const litho = S.litho && R.litho ? R.litho : null;
  if (litho) S = { ...S, couv: S.lithoMax, decor: S.decor === 'non' ? 'non' : 'opaque' };
  const pw = S.passL, phV = S.passForme === 'rect' ? S.passH : S.passL;
  if (S.passages && S.pontBoite) S = { ...S, pont: Math.max(S.pont, pw + 1.6 * S.paroi) };
  try {
    const X = S.mode === 'texte' ? texte(S, R.police, al) : forme(S, R.forme);
    if (!X) return { pieces: [], alertes: al.length ? al : [['info', S.mode === 'texte' ? 'Tapez un prénom pour commencer.' : 'Dessinez un contour ou importez une image pour commencer.']] };
    const T = X.T || { e: S.haut / 100, x: 0, y: 0 };
    // Ponts confiés à la boîte : le creux et le couvercle s'arrêtent au bord des lettres, des points et des accents.
    let O = lisser(X.O).simplify(.015), P = S.pontBoite && X.P && !rien(X.P) ? dec(garder(X.P, .5), .05) : null, coeur = O, PL = null;
    // PL mord de 0,15 mm dans les lettres : la soudure est franche et les maillages restent propres.
    if (P) { coeur = garder(lisser(O.subtract(P)), 2); PL = dec(P, .15); O = coeur.add(PL); }
    const iles = P ? coeur.decompose().sort((x, y) => y.area() - x.area()) : [O];
    const w = S.paroi, b = S.fond, f = S.couv, H = S.prof, jeu = S.jeu;
    const multi = X.lettres && X.lettres.length > 1, parBoite = multi && S.boite === 'lettre', delim = multi && !parBoite ? S.delim : 'non', apparente = delim === 'cloison', parCouv = multi && (parBoite || apparente || S.couvercle === 'lettre');
    const Z = multi && (parCouv || S.cloisons || delim !== 'non') ? partager(O, X.lettres, X.barre, S.dessus === 'droite') : null;
    const noms = X.lettres ? X.lettres.map(l => l.nom) : [];
    const ecartees = Z && Z.map((z, i) => garder(lisser(z.subtract(dec(union(Z.filter((_, j) => j !== i)), .3))), 4));
    if (X.ponts) al.push(['info', `${X.ponts} pont${X.ponts > 1 ? 's ajoutés' : ' ajouté'} pour relier les parties détachées (points, accents, mots séparés)${P ? ', de la couleur de la boîte' : ''}.`]);

    if (X.liens) al.push(['info', `${X.liens} liaison${X.liens > 1 ? 's' : ''} entre les prénoms superposés${P ? ', de la couleur de la boîte' : ''}.`]);
    const noyaux = ecartees && (P ? ecartees.map(z => garder(lisser(z.subtract(P)), 4)) : ecartees);
    // Chaque pont va à la boîte de la lettre qu'il touche le plus
    const pontsDe = noyaux && noyaux.map(() => []);
    if (P && parBoite) for (const g of PL.decompose()) {
      const a = ecartees.map(z => z.intersect(g).area()), k = a.indexOf(Math.max(...a)), autres = noyaux.filter((_, j) => j !== k);
      pontsDe[k].push(autres.length ? lisser(g.subtract(dec(union(autres), .3))) : g);
    }
    // Ligne de séparation entre lettres voisines, centrée sur leur frontière
    const pose = S.type === 'pose', LD = S.delimL;
    let joints = null, brut = null;                                       // brut : non rogné au contour, pour les découpes
    if (delim !== 'non') {
      // Cloison qui dépasse entre des couvercles emboîtés : un peu plus mince que la cloison qui la porte.
      const G = Z.map(z => dec(z, LD / 2 - (apparente && pose ? .15 : 0)));
      brut = lisser(union(G.slice(0, -1).map((g, i) => g.intersect(union(G.slice(i + 1))))), .1);
      joints = lisser(brut.intersect(O), .1);
      if (joints.isEmpty()) joints = brut = null;
    }

    // Creux intérieur
    let cav = parBoite ? union(noyaux.map(k => dec(k, -w))) : dec(coeur, -w);
    if (!parBoite && Z && (S.cloisons || apparente)) { const ep = (apparente ? LD + (pose ? 0 : w) : w) / 2; cav = union(Z.map(z => cav.intersect(dec(z, -ep)))); }
    cav = cav.isEmpty() ? cav : garder(dec(dec(cav, -.4), .4), 6);
    if (rien(cav)) return { pieces: [], contour: O.toPolygons(), T, alertes: [...al, ['err', 'Trop fin pour être creusé : augmentez la hauteur, épaississez la forme ou réduisez les parois.']] };
    const trouHaut = S.type === 'encastre' ? H - f - .1 : H;
    if (trouHaut - b < 8) al.push(['err', 'La boîte est trop peu profonde pour loger des LED.']);

    // Passages de fil entre les compartiments
    const comp = cav.decompose(), OP = O.toPolygons(); let canaux = null;
    const ph = Math.min(phV, trouHaut - b - 1.3), can = [], empreintes = [];
    if (comp.length > 1) {
      const cp = comp.map(c => c.toPolygons()), bb = comp.map(c => c.bounds()), gros = comp.map(c => c.simplify(.4).toPolygons()), ar = [];
      const ok = (p, q) => { for (let k = 1; k < 6; k++) if (!dedans(OP, p[0] + (q[0] - p[0]) * k / 6, p[1] + (q[1] - p[1]) * k / 6)) return false; return true; };
      for (let i = 0; i < comp.length; i++) for (let j = i + 1; j < comp.length; j++) {
        if (Math.max(bb[i].min[0] - bb[j].max[0], bb[j].min[0] - bb[i].max[0], bb[i].min[1] - bb[j].max[1], bb[j].min[1] - bb[i].max[1]) > 120) continue;
        let m = proche(cp[i], cp[j]);
        if (m[0] > 120) continue;
        if (!ok(m[1], m[2])) m = proche(gros[i], gros[j], ok);
        if (m[0] < 150) ar.push([m, i, j]);
      }
      ar.sort((a, c) => a[0][0] - c[0][0]);
      const tete = comp.map((_, i) => i), rac = i => tete[i] === i ? i : rac(tete[i]);
      for (const [m, i, j] of ar) if (rac(i) !== rac(j)) { tete[rac(i)] = rac(j); const [p, q] = prolonge(S.passages ? meilleurPassage(cp[i], cp[j], m, ok, OP, pw) : m, 1.5 + pw * .3); can.push([p, q]); }
      const groupes = new Set(comp.map((_, i) => rac(i))).size;
      if (S.passages && can.length) {
        const limite = dec(O, -.75 * w);
        for (const [p, q] of can) {
          const l = Math.hypot(q[0] - p[0], q[1] - p[1]), lc = S.passForme === 'rond' ? pw / 2 + .6 : pw / 2, nx = -(q[1] - p[1]) / l * lc, ny = (q[0] - p[0]) / l * lc;   // rond : empreinte plus large que le cylindre, qui seul fait la paroi
          const c = plan([[[p[0] - nx, p[1] - ny], [q[0] - nx, q[1] - ny], [q[0] + nx, q[1] + ny], [p[0] + nx, p[1] + ny]]]).intersect(limite);
          if (c.isEmpty()) continue;
          empreintes.push(c.toPolygons());
          let t = M.Manifold.extrude(c, ph).translate([0, 0, b]);
          if (S.passForme === 'rond') t = t.translate([0, 0, .3]).intersect(M.Manifold.cylinder(l, ph / 2, ph / 2, 48).rotate([0, 90, 0]).rotate([0, 0, Math.atan2(q[1] - p[1], q[0] - p[0]) * 180 / Math.PI]).translate([p[0], p[1], b + ph / 2 + .3]));
          canaux = canaux ? canaux.add(t) : t;
        }
        const tr = S.pose === 'tranche', nl = tr ? 2 * S.rubanEp : S.ruban, nh = tr ? S.ruban : 2 * S.rubanEp;
        if (S.passForme === 'rond' ? ph < Math.hypot(nl, nh) : pw < nl || ph < nh) al.push(['info', `Les passages sont trop petits pour le ruban aller et retour : il faut au moins ${S.passForme === 'rond' ? Math.ceil(Math.hypot(nl, nh)) + ' mm de diamètre' : S.passForme === 'carre' ? Math.ceil(Math.max(nl, nh)) + ' mm de côté' : `${Math.ceil(nl)} × ${Math.ceil(nh)} mm`}. Sinon, prévoyez deux fils soudés.`]);
      }
      if (!S.passages || groupes > 1) al.push(['err', `L'intérieur est coupé en ${S.passages ? groupes : comp.length} compartiments sans passage pour le ruban. Épaississez les traits${S.passages ? '' : ' ou activez les passages'}.`]);
      else if (!Z && comp.length > iles.length) al.push(['info', `Traits fins : l'intérieur forme ${comp.length - iles.length + 1} compartiments reliés par des passages. Épaississez pour un ruban continu.`]);
    }

    // Boîte(s)
    const Ex = M.Manifold.extrude, feuil = S.type === 'encastre' ? dec(cav, w / 2).intersect(O) : null;
    let creux = Ex(cav, H).translate([0, 0, b]);
    if (canaux) creux = creux.add(canaux);
    if (feuil) creux = creux.add(Ex(feuil, f + 5).translate([0, 0, trouHaut]));
    const corps = parBoite ? ecartees : [O]; let fil = null;
    const dep = depart(cav, X, S.cableD / 2);
    if (S.cable !== 'non') {
      fil = cable(S, cav, O, b, trouHaut, R.cable && [R.cable[0] * T.e + T.x, -R.cable[1] * T.e + T.y], dep); creux = creux.add(fil.m); delete fil.m;
      if (fil.loin) al.push(['info', 'À cet endroit la lettre est pleine : le trou du câble est prolongé jusqu\'au creux le plus proche.']);
      if (fil.serre) al.push(['info', 'La sortie de câble est à l\'étroit : réduisez son diamètre ou changez de place.']);
    }
    // Place de l'ESP32 : le ruban contourne ensuite la carte
    let esp = null, cavR = cav, debut = fil ? fil.q || fil.p : dep; const but = X.lettres && X.lettres.find(l => !l.rang), CP = cav.toPolygons();
    if (S.puce === 'auto') {
      const non = [...empreintes.map(g => dec(plan(g), 1)), ...(fil ? [fil.q ? gelule(fil.p, fil.q, S.cableD / 2 + 2) : plan([disque(...fil.p, S.cableD / 2 + 2)])] : []), plan([disque(...debut, 3)])];
      esp = placerEsp(S, cav, but ? [[but.seul, 1e9], [O, 90]] : [[O, 1e9]], union(non), debut, trouHaut - b);
      if (esp) {
        cavR = esp.reste;
        if (Math.hypot(esp.x - debut[0], esp.y - debut[1]) > 60) debut = proche([[[esp.x, esp.y]]], cavR.toPolygons())[2];
        const l = X.lettres && X.lettres.map(q => [q.seul.intersect(esp.sol).area(), q.nom]).sort((p, q) => q[0] - p[0])[0];
        al.push(['info', `ESP32 logé ${esp.mode === 'plat' ? 'à plat' : 'debout'} dans ${l ? `le « ${l[1]} »` : 'la boîte'}. ${esp.sombre ? 'Il occupe le bout du trait, qui sera un peu moins éclairé.' : 'Le ruban passe à côté.'}`]);
      } else al.push(['info', `Pas assez de place pour l'ESP32 dans ${but ? `la première lettre (« ${but.nom} »)` : 'la boîte'} : un boîtier à part est ajouté. Pour le loger dedans, agrandissez ou épaississez les traits${trouHaut - b < S.espW + 2.5 ? `, ou passez la profondeur à ${Math.ceil(S.prof + S.espW + 2.5 - trouHaut + b)} mm` : ''}.`]);
    }
    // Chemin du ruban, et guide dans le fond
    const ruban = cheminRuban(cavR.toPolygons(), empreintes, debut, S.rubanEp); let rails = null;
    if (ruban) {
      const oublies = comp.filter(c => { const q = c.toPolygons(); return !ruban.pts.some(p => dedans(q, ...p)); }).length;
      if (oublies) al.push(['err', `${oublies} compartiment${oublies > 1 ? 's ne sont pas desservis' : " n'est pas desservi"} par le ruban.`]);
      ruban.z = b; delete ruban.k;
      const A = ruban.aretes.map(a => a.p);
      if (A.length && S.guide === 'grave') {
        const pr = Math.min(.6, b * .4);
        creux = creux.add(Ex(lisser(lignes(A, 1.2).add(plan([disque(...ruban.pts[0], 2.5, 32)])).intersect(dec(cav, -.3)), .1), pr + 1).translate([0, 0, b - pr]));
      } else if (A.length && S.guide === 'rails') {
        const jour = n => S.pose === 'plat' ? S.ruban + .8 : n * S.rubanEp + .5, par = n => ruban.aretes.filter(a => a.n === n).map(a => a.p);
        const trace = plus => union([1, 2].filter(n => par(n).length).map(n => lignes(par(n), jour(n) + plus)));
        rails = trace(2.4).subtract(trace(0)).intersect(dec(cav, .2));
        if (fil) rails = rails.subtract(plan([disque(...(fil.q || fil.p), S.cableD / 2 + 3)]));
        if (esp) rails = rails.subtract(dec(esp.sol, .6));
        rails = garder(lisser(rails, .2), 4); if (rien(rails)) rails = null;
      }
    }
    if (S.accroche > 0) {
      const tr = corps.flatMap(c => accroches((esp ? cav.subtract(dec(esp.sol, .6)) : cav).intersect(c), parBoite ? 1 : +S.accroche));
      if (tr.length && fil && !fil.q && !union(tr).intersect(plan([disque(...fil.p, S.cableD / 2 + 1)])).isEmpty()) al.push(['info', 'Le trou du câble touche une accroche murale : déplacez-le un peu.']);
      if (tr.length) creux = creux.add(Ex(union(tr), b + 2).translate([0, 0, -1]));
      if (tr.length < (parBoite ? corps.length : +S.accroche)) al.push(['info', tr.length ? 'Pas assez de largeur pour toutes les accroches murales : certaines sont omises.' : 'Pas assez de place à l\'intérieur pour une accroche murale.']);
    }
    // Hauteur des ponts : en retrait si demandé, sans jamais découvrir le passage de fil.
    const hp = P ? Math.max(Math.min(b + ph + 1.8, H), H - S.pontRetrait) : H;
    const solide = (i, h) => {
      if (!P) return Ex(corps[i], h);
      const k = parBoite ? noyaux[i] : coeur, p = parBoite ? union(pontsDe[i]) : PL;
      return p.isEmpty() ? Ex(k, h) : hp < H ? Ex(k, h).add(Ex(p, hp)) : Ex(k.add(p), h);
    };
    const pieces = [], suf = i => parBoite || parCouv ? `_${i + 1}_${noms[i]}` : '';
    corps.forEach((c, i) => pieces.push({ id: 'boite' + (parBoite ? suf(i) : ''), nom: parBoite ? `Boîte ${noms[i]}` : 'Boîte', genre: 'boite', rails: rails && (parBoite ? rails.intersect(dec(noyaux[i], -.3)) : rails), m: apparente && pose && joints ? solide(i, H + f).subtract(creux).subtract(Ex(dec(c, 2).subtract(brut), f + 1).translate([0, 0, H])) : solide(i, H).subtract(creux), z: 0 }));

    for (const p of pieces) { if (p.rails && !rien(p.rails)) p.m = p.m.add(Ex(p.rails, 4.5).translate([0, 0, b - .5])); delete p.rails; }

    if (esp) {
      const i = parBoite ? noyaux.map(k => k.intersect(esp.sol).area()).reduce((k, v, j, t) => v > t[k] ? j : k, 0) : 0;
      pieces[i].m = pieces[i].m.add(supportEsp(S, esp.mode).rotate([0, 0, esp.a]).translate([esp.x, esp.y, b - .3]));
      esp = { mode: esp.mode, x: esp.x, y: esp.y, a: esp.a, z: b - .3 + (esp.mode === 'plat' ? 2 : 0), sol: esp.sol.toPolygons() };
    }

    // Couvercle(s)
    let decor = encre(R.decor, T, S);
    if (X.decor) decor = decor ? decor.add(X.decor) : X.decor;
    const entieres = apparente && pose && joints ? ecartees.map(z => garder(lisser(z.subtract(dec(joints, jeu))), 4)) : parCouv ? ecartees : [O];
    const trait = delim === 'trait';
    // Chaque île (point, accent, mot) devient un couvercle à part, nommé d'après sa lettre.
    const plaques = [], vus = {};
    entieres.forEach((pl, i) => {
      if (!P) { plaques.push([pl, i, '', '']); return; }
      const parts = iles.map(k => garder(lisser(pl.intersect(k)), 4)).filter(k => !rien(k)).sort((x, y) => y.area() - x.area());
      if (!parts.length) { plaques.push([pl, i, '', '']); return; }
      parts.forEach((k, j) => {
        if (!j) { plaques.push([k, i, '', '']); return; }
        let t = 'Partie', best = 0;
        if (X.lettres) for (const l of X.lettres) {
          const a = l.seul.intersect(k).area();
          if (a > best) { best = a; const mot = l.seul.decompose().length < 2 || k.area() > .6 * l.seul.area(); t = mot ? 'Partie' : /[ij]/.test(l.nom) ? `Point ${l.nom}` : l.nom.normalize('NFD').length > 1 ? `Accent ${l.nom}` : `Partie ${l.nom}`; }
        }
        const n = vus[t] = (vus[t] || 0) + 1, nom = n > 1 || t === 'Partie' ? `${t} ${t === 'Partie' ? n + 1 : n}` : t;
        plaques.push([k, i, '_' + nom.replace(/ /g, '_'), nom]);
      });
    });
    const ep = litho && lithoEpaisseur(litho, S, O.bounds());
    let morceaux = 0;
    plaques.forEach(([pl, i, sufIle, nomIle]) => {
      const base = pose ? pl : dec(feuil, -jeu).intersect(pl);
      if (rien(base)) { al.push(['info', `« ${nomIle || noms[i] || 'Cette forme'} » est trop fin pour recevoir un couvercle.`]); return; }
      const plat = garder(lisser(base), 4); morceaux += plat.decompose().length;
      let m = litho ? lithoPlaque(plat, ep, f, S) : Ex(plat, f), m2 = null;
      if (litho && S.lithoBord > 0) { const k = plat.subtract(dec(plat, -S.lithoBord)); if (!rien(k)) m = m.add(Ex(k, f)); }
      if (pose) {
        const ext = dec(cav.intersect(pl), -jeu), lev = ext.subtract(dec(ext, -1.6));
        if (!rien(lev)) m = m.add(Ex(garder(lev, .5), litho ? 4 + f : 4.2).translate([0, 0, -4]));   // en lithophanie, la lèvre monte jusqu'à la face avant
      }
      let zh = f;
      const lignes = [decor, trait && joints, trait && S.delimTour && plat.subtract(dec(plat, -LD))].filter(Boolean);
      if (lignes.length && S.decor !== 'non') {
        const d = lisser(union(lignes).intersect(S.decor === 'relief' ? dec(plat, -.3) : plat), .08);
        if (!rien(d)) {
          if (S.decor === 'opaque') m = m.add(Ex(d, f));                    // traits du décor : pleine épaisseur, donc sombres
          else if (S.decor === 'relief') { m = m.add(Ex(d, S.relief + .1).translate([0, 0, f - .1])); zh += S.relief; }
          else {
            // La découpe déborde du couvercle, pour ne jamais frôler son bord.
            const large = [decor, trait && brut, trait && S.delimTour && dec(plat, 1).subtract(dec(plat, -LD))].filter(Boolean);
            const pr = Math.min(S.relief, f - .4), o = Ex(lisser(union(large), .08), pr + 1).translate([0, 0, f - pr]);
            m = m.subtract(o);
            if (S.decor === 'couleur') m2 = Ex(d, pr).translate([0, 0, f - pr]);
          }
        }
      }
      // À l'impression, un couvercle à lèvre se pose face visible sur le plateau.
      const retour = (pose || (litho && S.lithoFace !== 'dehors')) && zh === f, z = pose ? H : trouHaut + .1, n = (parCouv ? suf(i) : '') + sufIle;
      let imp = retour ? x => x.rotate([180, 0, 0]).translate([0, 0, f]) : x => x.translate([0, 0, pose ? 4 : 0]);
      if (litho && S.lithoImp === 'debout') {
        // Debout : le bas du couvercle sur le plateau, et un socle détachable qui le tient droit.
        const pd = S.lithoSocle ? socle(plat, S.lithoFace === 'dehors' ? 0 : f - Math.min(.6, S.lithoMin)) : null, bas = plat.bounds().min[1] - (pd ? 5 : 0);
        imp = x => (pd ? x.add(pd) : x).rotate([90, 0, 0]).translate([0, 0, -bas]);
      }
      pieces.push({ id: 'couvercle' + n, nom: nomIle ? `Couvercle ${nomIle}` : parCouv ? `Couvercle ${noms[i]}` : 'Couvercle', genre: 'couvercle', m, z, imp, support: pose && !retour });
      if (m2) pieces.push({ id: 'decor' + n, nom: nomIle ? `Décor ${nomIle}` : parCouv ? `Décor ${noms[i]}` : 'Décor', genre: 'decor', m: m2, z, imp });
    });
    if (litho && pose && S.lithoFace === 'dehors') al.push(['info', 'Couvercle emboîté avec relief à l\'extérieur : la lèvre et le relief sont sur deux faces opposées, il faudra des supports. Le couvercle encastré s\'imprime sans.']);
    if (pieces.some(p => p.support)) al.push(['info', 'Un couvercle à lèvre avec décor en relief demande des supports. Le couvercle encastré, ou un décor gravé, s\'imprime sans.']);
    if (!pose && morceaux > plaques.length && !parCouv) al.push(['info', `Le couvercle encastré sort en ${morceaux - plaques.length + 1} morceaux, car certains traits sont trop fins. Épaississez, ou choisissez le couvercle emboîté.`]);

    if (S.puce === 'dehors' || (S.puce === 'auto' && !esp)) { const q = O.bounds(), e = boitierEsp(S, q.max[0] + 12, q.min[1]); pieces.push(...e.pieces); esp = e.esp; }

    // Maillages et mesures
    const [px, py] = [S.plateauX, S.plateauY];
    for (const p of pieces) {
      p.m = p.m.simplify(p.genre === 'couvercle' ? .012 : .004);                     // fusionne les sommets quasi confondus avant l'arrondi des STL
      p.apercu = maille(p.m); p.volume = p.m.volume() / 1000;
      const e = p.imp ? p.imp(p.m) : p.m;
      p.export = p.imp ? maille(e) : p.apercu;
      const q = e.boundingBox(); p.dim = [0, 1, 2].map(k => q.max[k] - q.min[k]);
      p.tient = tient(CS.hull([e.project()]).toPolygons().flat(), px, py) && p.dim[2] <= S.plateauZ;
      p.morceaux = p.m.decompose().length;
      delete p.m; delete p.imp;
    }
    const trop = pieces.filter(p => !p.tient);
    if (trop.length) al.unshift(['err', `${trop.length > 1 ? 'Des pièces dépassent' : 'Une pièce dépasse'} du plateau de ${px} × ${py} mm.${multi && !parBoite ? ' Réduisez la hauteur ou découpez la boîte par lettre.' : ' Réduisez la hauteur.'}`]);
    const q = O.bounds(), rr = S.ruban / 2 + .2, ouv = dec(cav, -rr);
    return {
      pieces, alertes: al, T, fil, litho: ep ? { ep, min: S.lithoMin, max: S.lithoMax } : null, contour: OP, ponts: P ? P.toPolygons() : [], delim: joints ? joints.toPolygons() : [], cavite: CP, passages: empreintes, ruban, esp,
      stats: { l: q.max[0] - q.min[0], h: q.max[1] - q.min[1], p: H + (pose ? f : 0), interieur: trouHaut - b, ruban: ouv.isEmpty() ? 0 : dec(ouv, rr).area() / cav.area(), masse: pieces.reduce((s, p) => s + p.volume, 0) * 1.24 }
    };
  } finally { vider(); }
}

function tient(pts, X, Y) {
  for (let a = 0; a < 180; a += 3) {
    const c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const [x, y] of pts) { const u = x * c - y * s, v = x * s + y * c; if (u < x0) x0 = u; if (u > x1) x1 = u; if (v < y0) y0 = v; if (v > y1) y1 = v; }
    if (x1 - x0 <= X && y1 - y0 <= Y) return true;
  }
  return false;
}

/** Triangles non indexés, 9 nombres par triangle. */
function maille(m) {
  const g = m.getMesh(), n = g.numProp, v = g.vertProperties, t = g.triVerts, o = new Float32Array(t.length * 3);
  // Sommets dédoublés par la bibliothèque : on les recolle, sinon le STL a des arêtes ouvertes.
  const recolle = new Map(), de = g.mergeFromVert || [], vers = g.mergeToVert || [];
  for (let i = 0; i < de.length; i++) recolle.set(de[i], vers[i]);
  for (let i = 0; i < t.length; i++) { const k = (recolle.get(t[i]) ?? t[i]) * n; o[3 * i] = v[k]; o[3 * i + 1] = v[k + 1]; o[3 * i + 2] = v[k + 2]; }
  return o;
}

/* ---------- Fichiers ---------- */
export function stl(tri) {
  const n = tri.length / 9, b = new ArrayBuffer(84 + 50 * n), d = new DataView(b);
  new Uint8Array(b).set(new TextEncoder().encode('Atelier lampes - unites mm'));
  d.setUint32(80, n, true);
  for (let i = 0, o = 84; i < n; i++, o += 50) {
    const p = tri.subarray(9 * i, 9 * i + 9), ux = p[3] - p[0], uy = p[4] - p[1], uz = p[5] - p[2], vx = p[6] - p[0], vy = p[7] - p[1], vz = p[8] - p[2];
    const N = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], l = Math.hypot(...N) || 1;
    for (let k = 0; k < 3; k++) d.setFloat32(o + 4 * k, N[k] / l, true);
    for (let k = 0; k < 9; k++) d.setFloat32(o + 12 + 4 * k, p[k], true);
  }
  return new Uint8Array(b);
}

const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
export function zip(fichiers) {
  const enc = new TextEncoder(), corps = [], index = []; let pos = 0;
  for (const [nom, data] of fichiers) {
    const n = enc.encode(nom); let c = ~0;
    for (const x of data) c = CRC[(c ^ x) & 255] ^ (c >>> 8);
    c = ~c >>> 0;
    const h = (centre) => {
      const L = centre ? 46 : 30, b = new Uint8Array(L + n.length), d = new DataView(b.buffer), k = centre ? 2 : 0;
      d.setUint32(0, centre ? 0x02014b50 : 0x04034b50, true); if (centre) d.setUint16(4, 20, true);
      d.setUint16(4 + k, 20, true); d.setUint16(6 + k, 0x800, true); d.setUint16(12 + k, 0x21, true);
      d.setUint32(14 + k, c, true); d.setUint32(18 + k, data.length, true); d.setUint32(22 + k, data.length, true); d.setUint16(26 + k, n.length, true);
      if (centre) d.setUint32(42, pos, true);
      b.set(n, L); return b;
    };
    const l = h(false); index.push(h(true)); corps.push(l, data); pos += l.length + data.length;
  }
  const t = index.reduce((s, x) => s + x.length, 0), fin = new Uint8Array(22), d = new DataView(fin.buffer);
  d.setUint32(0, 0x06054b50, true); d.setUint16(8, index.length, true); d.setUint16(10, index.length, true); d.setUint32(12, t, true); d.setUint32(16, pos, true);
  return new Blob([...corps, ...index, fin]);
}

/* ---------- Vectorisation d'image ---------- */
/** Contours (marching squares) d'une grille de 0 et 1 légèrement adoucie. */
function contours(g, W, H) {
  const w = W + 4, h = H + 4, A = new Float32Array(w * h), B = new Float32Array(w * h);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) A[(y + 2) * w + x + 2] = g[y * W + x];
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; B[i] = (4 * A[i] + 2 * (A[i - 1] + A[i + 1] + A[i - w] + A[i + w]) + A[i - w - 1] + A[i - w + 1] + A[i + w - 1] + A[i + w + 1]) / 16; }
  const suite = new Map(), pt = new Map(), s = .499;
  const croise = (i, j) => { const [a, b] = i < j ? [i, j] : [j, i], k = a * 2 + (b - a === 1 ? 0 : 1); if (!pt.has(k)) { const t = (s - B[a]) / (B[b] - B[a]), x = a % w, y = (a - x) / w; pt.set(k, b - a === 1 ? [x + t - 2, y - 2] : [x - 2, y + t - 2]); } return k; };
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
    const c = [y * w + x, y * w + x + 1, (y + 1) * w + x + 1, (y + 1) * w + x], v = c.map(i => B[i] > s), e = [], q = [];
    for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; if (v[k] && !v[n]) e.push(k); if (!v[k] && v[n]) q.push(k); }
    e.forEach((k, i) => { const z = q[(e.length === 2 && q[0] < e[0] ? i + 1 : i) % q.length]; suite.set(croise(c[k], c[(k + 1) % 4]), croise(c[z], c[(z + 1) % 4])); });
  }
  const out = [];
  while (suite.size) { const p = []; let k = suite.keys().next().value; while (suite.has(k)) { p.push(pt.get(k)); const n = suite.get(k); suite.delete(k); k = n; } if (p.length > 5) out.push(p); }
  return out;
}

/** Image -> { contour, details } en repère dessin (hauteur 100). L'extérieur est ce qui touche le bord de l'image. */
export function vectoriser(img, seuil, inverse) {
  const { width: W, height: H, data } = img, n = W * H, noir = new Uint8Array(n), dehors = new Uint8Array(n); let transp = 0;
  for (let i = 0; i < n; i++) if (data[4 * i + 3] < 128) transp++;
  const alpha = transp > n * .03;
  for (let i = 0; i < n; i++) {
    const a = data[4 * i + 3] / 255, l = a * (.3 * data[4 * i] + .59 * data[4 * i + 1] + .11 * data[4 * i + 2]) + 255 * (1 - a);
    noir[i] = (l < seuil) !== (inverse && (!alpha || a > .5)) ? 1 : 0;
  }
  if (alpha) for (let i = 0; i < n; i++) dehors[i] = data[4 * i + 3] < 128 ? 1 : 0;
  else {
    const pile = [], voir = i => { if (!noir[i] && !dehors[i]) { dehors[i] = 1; pile.push(i); } };
    for (let x = 0; x < W; x++) { voir(x); voir(n - 1 - x); }
    for (let y = 0; y < H; y++) { voir(y * W); voir(y * W + W - 1); }
    while (pile.length) { const i = pile.pop(), x = i % W; if (x) voir(i - 1); if (x < W - 1) voir(i + 1); if (i >= W) voir(i - W); if (i < n - W) voir(i + W); }
  }
  let in_ = 0, nb = 0;
  for (let i = 0; i < n; i++) if (!dehors[i]) { in_++; nb += noir[i]; }
  if (in_ < 50) return null;
  const clair = nb > in_ * .6;                                      // silhouette pleine : le décor est la partie claire
  const sil = contours(dehors.map(v => 1 - v), W, H), det = contours(noir.map((v, i) => !dehors[i] && v !== (clair ? 1 : 0) ? 1 : 0), W, H);
  try {
    const e = 100 / H, net = (c, min) => { const s = plan(c, 'EvenOdd').simplify(.35); return garder(s, min).toPolygons().map(p => p.map(q => [Math.round(q[0] * e * 100) / 100, Math.round(q[1] * e * 100) / 100])); };
    return { contour: net(sil, in_ * .004), details: det.length ? net(det, 6) : [] };
  } finally { vider(); }
}

export { aplatir };
