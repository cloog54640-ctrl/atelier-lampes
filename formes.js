// Bibliothèque de formes. Repère : boîte 100 × 100, y vers le bas.
// o : contours pleins (réunis entre eux) ; d : traits du couvercle ; f : zones pleines du couvercle.

/** Aplatit un chemin « M L Q C Z » en polygones. */
export function aplatir(chemin, ech = 1) {
  const t = chemin.match(/[MLQCZ]|-?[\d.]+/g), out = [];
  let p = null, x = 0, y = 0, i = 0, c = 'M';
  const n = () => +t[i++];
  while (i < t.length) {
    if (/[MLQCZ]/.test(t[i])) c = t[i++];
    if (c === 'Z') continue;
    if (c === 'M') { x = n(); y = n(); p = [[x, y]]; out.push(p); c = 'L'; continue; }
    if (c === 'L') { x = n(); y = n(); p.push([x, y]); continue; }
    const k = c === 'Q' ? [n(), n(), n(), n()] : [n(), n(), n(), n(), n(), n()];
    courbe(p, x, y, k, ech);
    x = k[k.length - 2]; y = k[k.length - 1];
  }
  return out;
}

/** Ajoute à p les points d'une courbe de Bézier quadratique (4 nombres) ou cubique (6). */
export function courbe(p, x, y, k, ech = 1) {
  let L = 0, a = x, b = y;
  for (let j = 0; j < k.length; j += 2) { L += Math.hypot(k[j] - a, k[j + 1] - b); a = k[j]; b = k[j + 1]; }
  const N = Math.max(3, Math.min(28, Math.ceil(Math.sqrt(L * ech) * 2)));
  for (let j = 1; j <= N; j++) {
    const t = j / N, u = 1 - t;
    p.push(k.length === 4
      ? [u*u*x + 2*u*t*k[0] + t*t*k[2], u*u*y + 2*u*t*k[1] + t*t*k[3]]
      : [u*u*u*x + 3*u*u*t*k[0] + 3*u*t*t*k[2] + t*t*t*k[4], u*u*u*y + 3*u*u*t*k[1] + 3*u*t*t*k[3] + t*t*t*k[5]]);
  }
}

const r1 = v => Math.round(v * 100) / 100;
const poly = pts => 'M' + pts.map(p => r1(p[0]) + ' ' + r1(p[1])).join('L') + 'Z';
const ell = (x, y, a, b = a) => poly(Array.from({ length: 56 }, (_, i) => [x + a * Math.cos(i * Math.PI / 28), y + b * Math.sin(i * Math.PI / 28)]));
const etoile = (x, y, R, r, n = 5) => poly(Array.from({ length: 2 * n }, (_, i) => {
  const a = -Math.PI / 2 + i * Math.PI / n, q = i % 2 ? r : R; return [x + q * Math.cos(a), y + q * Math.sin(a)];
}));
const ferme = s => s.replace(/^M([\d.-]+ [\d.-]+)(.*)Z$/, 'M$1$2L$1');   // contour à tracer, refermé
const rond = (x, y, a, b) => ferme(ell(x, y, a, b));

export default [
  { id: 'cloche', nom: 'Cloche',
    o: ['M50 13 C33 13 26 28 25 46 C24 62 20 71 11 78 Q8 87 16 87 L84 87 Q92 87 89 78 C80 71 76 62 75 46 C74 28 67 13 50 13 Z', ell(50, 10, 8), ell(50, 88, 11)],
    d: ['M25 66 Q50 74 75 66', 'M20 74 Q50 83 80 74', 'M36 27 Q32 36 32 49', 'M40 87 Q50 91 60 87'], f: [etoile(51, 47, 12, 5)] },
  { id: 'etoile', nom: 'Étoile',
    o: ['M50 4 Q54 4 57 11 L65 30 Q67 34 71 34 L91 36 Q102 38 94 46 L79 60 Q76 63 77 67 L82 87 Q83 98 73 93 L55 82 Q50 79 45 82 L27 93 Q17 98 18 87 L23 67 Q24 63 21 60 L6 46 Q-2 38 9 36 L29 34 Q33 34 35 30 L43 11 Q46 4 50 4 Z'],
    d: ['M39 63 Q50 73 61 63', 'M50 13 L50 24', 'M84 43 L74 47', 'M16 43 L26 47', 'M28 83 L34 74', 'M72 83 L66 74'], f: [ell(40, 49, 3.6, 5), ell(60, 49, 3.6, 5)] },
  { id: 'sapin', nom: 'Sapin',
    o: ['M50 8 L72 36 Q74 40 69 40 L66 40 L82 60 Q84 64 79 64 L75 64 L91 83 Q93 88 87 88 L13 88 Q7 88 9 83 L25 64 L21 64 Q16 64 18 60 L34 40 L31 40 Q26 40 28 36 Z', 'M40 84 L60 84 L60 98 L40 98 Z', etoile(50, 10, 10, 5)],
    d: ['M36 38 Q50 47 65 36', 'M26 62 Q52 73 76 58', 'M17 84 Q52 92 82 78'], f: [ell(43, 54, 3.5), ell(60, 55, 3.5), ell(35, 76, 3.5), ell(53, 80, 3.5), ell(70, 72, 3.5), ell(50, 30, 3.5), etoile(50, 11, 6, 2.8)] },
  { id: 'boule', nom: 'Boule de Noël',
    o: [ell(50, 60, 38), 'M38 12 L62 12 L64 28 L36 28 Z', ell(50, 9, 8)],
    d: ['M14 48 Q50 60 86 48', 'M14 72 Q50 84 86 72', 'M15 60 L24 67 L33 61 L42 69 L50 63 L58 69 L67 61 L76 67 L85 60', 'M37 27 L63 27', rond(50, 9, 3.5, 3.5)], f: [etoile(50, 40, 8, 3.5), ell(32, 37, 2.5), ell(68, 37, 2.5)] },
  { id: 'bonhomme', nom: 'Bonhomme',
    o: [ell(50, 73, 27, 26), ell(50, 37, 19), 'M31 22 L69 22 Q72 22 72 25 L72 27 Q72 29 69 29 L31 29 Q28 29 28 27 L28 25 Q28 22 31 22 Z', 'M36 2 L64 2 L64 25 L36 25 Z'],
    d: ['M34 50 Q50 57 66 50', 'M60 52 L64 64', 'M43 45 Q50 49 57 45', 'M36 17 L64 17', 'M31 28 L69 28'], f: [ell(43, 35, 2.6), ell(57, 35, 2.6), 'M49 38 L62 41 L49 43 Z', ell(50, 66, 2.8), ell(50, 76, 2.8), ell(50, 86, 2.8)] },
  { id: 'coeur', nom: 'Cœur',
    o: ['M50 92 C20 70 4 52 4 32 C4 16 16 8 28 8 C38 8 46 13 50 22 C54 13 62 8 72 8 C84 8 96 16 96 32 C96 52 80 70 50 92 Z'],
    d: ['M16 36 C15 26 21 20 29 19', 'M50 80 C28 64 18 52 16 44'], f: [] },
  { id: 'lune', nom: 'Lune',
    o: ['M64 4 C34 2 10 22 10 50 C10 78 34 98 64 96 C70 95 72 91 66 88 C50 80 43 66 43 50 C43 34 50 20 66 12 C72 9 70 5 64 4 Z'],
    d: ['M24 47 Q29 52 34 46', 'M25 64 Q33 70 39 63'], f: [ell(31, 26, 3.6), ell(40, 84, 4), etoile(44, 18, 4.5, 2)] },
  { id: 'nuage', nom: 'Nuage',
    o: [ell(27, 58, 21), ell(48, 40, 25), ell(74, 54, 21), 'M27 50 L76 50 L76 75 L27 79 Z', ell(50, 62, 20, 17)],
    d: ['M30 37 Q35 23 48 23', 'M43 65 Q50 71 57 65', 'M72 41 Q83 42 85 52'], f: [ell(40, 54, 2.8, 3.8), ell(60, 54, 2.8, 3.8), ell(32, 62, 3.4, 2.2), ell(68, 62, 3.4, 2.2)] },
  { id: 'chat', nom: 'Chat',
    o: ['M14 8 Q16 3 21 7 L38 21 Q50 18 62 21 L79 7 Q84 3 86 8 L90 46 Q94 70 78 83 Q66 92 50 92 Q34 92 22 83 Q6 70 10 46 Z'],
    d: ['M50 64 L50 70', 'M38 72 Q46 79 50 70 Q54 79 62 72', 'M14 58 L30 61', 'M15 70 L30 67', 'M86 58 L70 61', 'M85 70 L70 67', 'M20 17 L23 34', 'M80 17 L77 34', 'M50 23 L50 33', 'M42 24 L43 31', 'M58 24 L57 31'], f: [ell(34, 48, 5, 7), ell(66, 48, 5, 7), 'M44 59 L56 59 L50 65 Z'] },
  { id: 'fusee', nom: 'Fusée',
    o: ['M50 2 C68 14 74 34 72 58 L70 78 L30 78 L28 58 C26 34 32 14 50 2 Z', 'M29 48 L12 66 Q9 70 10 76 L12 88 L33 74 Z', 'M71 48 L88 66 Q91 70 90 76 L88 88 L67 74 Z', 'M36 74 L64 74 Q64 88 50 99 Q36 88 36 74 Z'],
    d: [rond(50, 37, 10, 10), 'M34 21 Q50 27 66 21', 'M31 68 L69 68', 'M30 77 L70 77', 'M50 52 L50 64', 'M44 82 Q46 88 50 91 Q54 88 56 82'], f: [] },
  { id: 'fantome', nom: 'Fantôme',
    o: ['M50 4 C74 4 86 22 86 46 L86 90 Q84 99 77 92 Q70 85 63 92 Q57 99 50 92 Q43 85 37 92 Q30 99 23 92 Q16 85 14 88 L14 46 C14 22 26 4 50 4 Z'],
    d: ['M25 40 Q26 22 40 15'], f: [ell(38, 40, 5.5, 8), ell(62, 40, 5.5, 8), ell(50, 60, 6, 8)] },
  { id: 'champignon', nom: 'Champignon',
    o: ['M4 50 C4 22 24 6 50 6 C76 6 96 22 96 50 Q96 60 84 60 L16 60 Q4 60 4 50 Z', 'M30 52 L70 52 Q68 72 74 88 Q75 96 66 96 L34 96 Q25 96 26 88 Q32 72 30 52 Z'],
    d: ['M9 53 Q50 63 91 53', 'M44 84 Q50 89 56 84', rond(50, 28, 11, 10), rond(22, 38, 7, 8), rond(78, 38, 7, 8)], f: [ell(42, 74, 2.5, 4), ell(58, 74, 2.5, 4)] },
  { id: 'fleur', nom: 'Fleur',
    o: [...Array.from({ length: 6 }, (_, i) => ell(50 + 27 * Math.cos(i * Math.PI / 3 + .52), 50 + 27 * Math.sin(i * Math.PI / 3 + .52), 19)), ell(50, 50, 27)],
    d: [rond(50, 50, 15, 15), ...Array.from({ length: 6 }, (_, i) => { const a = i * Math.PI / 3 + .52, c = Math.cos(a), s = Math.sin(a); return `M${r1(50 + 23 * c)} ${r1(50 + 23 * s)} L${r1(50 + 35 * c)} ${r1(50 + 35 * s)}`; }), 'M43 53 Q50 60 57 53'], f: [ell(45, 47, 2), ell(55, 47, 2)] },
  { id: 'maison', nom: 'Maison',
    o: ['M50 6 L96 46 Q98 51 92 51 L86 51 L86 94 L14 94 L14 51 L8 51 Q2 51 4 46 Z', 'M68 8 L80 8 L80 36 L68 30 Z'],
    d: ['M12 49 L50 16 L88 49', 'M41 92 L41 66 L59 66 L59 92', 'M21 58 L35 58 L35 72 L21 72 L21 58', 'M28 58 L28 72', 'M21 65 L35 65', 'M65 58 L79 58 L79 72 L65 72 L65 58', 'M72 58 L72 72', 'M65 65 L79 65', rond(50, 39, 7, 7)], f: [ell(55, 80, 1.4)] },
  { id: 'poisson', nom: 'Poisson',
    o: ['M3 52 C14 28 44 22 66 44 L88 26 Q97 21 95 31 Q88 50 95 71 Q97 81 88 76 L66 60 C44 82 14 76 3 52 Z', 'M28 36 Q40 14 58 22 Q52 32 56 42 Z'],
    d: ['M27 37 Q36 52 27 67', 'M40 42 Q47 46 40 51', 'M40 54 Q47 58 40 63', 'M51 43 Q58 47 51 52', 'M51 54 Q58 58 51 62', 'M76 46 L88 36', 'M76 52 L89 52', 'M76 57 L88 67', 'M40 32 L46 24'], f: [ell(17, 47, 3)] },
  { id: 'papillon', nom: 'Papillon',
    o: ['M50 36 C40 6 6 4 5 24 C4 40 14 50 24 52 C10 60 12 84 26 88 C40 91 48 76 50 64 C52 76 60 91 74 88 C88 84 90 60 76 52 C86 50 96 40 95 24 C94 4 60 6 50 36 Z', ell(50, 52, 8, 30)],
    d: [rond(50, 52, 5, 25), 'M41 42 C34 22 16 16 14 27 C14 38 26 44 40 47', 'M59 42 C66 22 84 16 86 27 C86 38 74 44 60 47', 'M40 60 C26 58 20 76 29 79 C37 80 42 70 42 64', 'M60 60 C74 58 80 76 71 79 C63 80 58 70 58 64'], f: [ell(24, 30, 3.5), ell(76, 30, 3.5)] },
];
