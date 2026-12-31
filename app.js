import { demarrer, construire, stl, zip, vectoriser, aplatir, octets, glyphe, lignesNom } from './moteur.js';
import FORMES from './formes.js';
import POLICES from './lib/polices.js';
import CATALOGUE from './catalogue.js';

const $ = i => document.getElementById(i), NS = 'http://www.w3.org/2000/svg';
const ech = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const CLE = 'atelier-lampes-1';

/* ---------- Réglages ---------- */
const DEFAUT = {
  v: 4, mode: 'texte', texte: 'Lucie', police: 'fredoka', mesPolices: [], catalogue: [], forme: 'cloche', style: 'lettres',
  dispo: 'ligne', tailles: 'meme', aligne: 'centre', inter: -4, interC: 5, liens: 3, tiret: false,
  haut: 110, prof: 40, gras: 0, marge: 7, chev: 4, esp: 0, barre: false, barreH: 14, pont: 10, pontBoite: true, pontRetrait: 0, boucher: false,
  boite: 'ensemble', paroi: 2, fond: 2, cloisons: false, passages: true,
  couvercle: 'ensemble', type: 'encastre', couv: 1.2, jeu: .2, decor: 'relief', relief: .8, trait: 1.6,
  delim: 'non', delimL: 2, delimTour: false, dessus: 'gauche',
  pose: 'tranche', rubanEp: 3, passForme: 'rect', passL: 7, passH: 12, guide: 'grave',
  puce: 'auto', espL: 22.5, espW: 18, espPcb: 1.6,
  cable: 'debut', cableFace: 'cote', cableZ: 0, cables: {}, cableD: 6, accroche: '0', ruban: 10, plateau: '330x320x325', plateauX: 330, plateauY: 320, plateauZ: 325,
  seuil: 128, inverse: false, trace: null, contour: [], decors: {},
  cBoite: '#f04a6b', cCouv: '#fff4d6', cDecor: '#c4164f', allumee: true,
  litho: false, lithoImg: null, lithoZoom: 100, lithoX: 0, lithoY: 0, lithoRot: 0, lithoLum: 0, lithoCont: 100, lithoInv: false, lithoMin: .6, lithoMax: 2.4, lithoBord: 1.5, lithoFace: 'dehors', lithoFin: 'fine', lithoImp: 'debout', lithoSocle: true,
  parMode: { forme: { haut: 150, gras: 0 }, dessin: { haut: 150, gras: 0 } }   // hauteur et épaississement propres à chaque mode
};
const SECTIONS = [
  ['Dimensions', true, [
    ['r', 'haut', 'Hauteur totale', 30, 300, 1, 'mm'], ['r', 'prof', 'Profondeur de la boîte', 12, 120, 1, 'mm'],
    ['r', 'gras', 'Épaissir les traits', 0, 15, .5, 'mm', S => S.mode !== 'texte' || S.style === 'lettres'],
    ['k', 'boucher', 'Boucher les trous du contour', S => S.mode !== 'texte']]],
  ['Assemblage des lettres', true, [
    ['c', 'style', 'Forme de la boîte', [['lettres', 'Suit les lettres'], ['contour', 'Entoure le prénom']]],
    ['r', 'chev', 'Chevauchement des lettres', 0, 20, .5, 'mm', S => S.style === 'lettres'],
    ['r', 'esp', 'Espacement', -10, 30, .5, 'mm'],
    ['r', 'marge', 'Marge autour du prénom', 3, 25, .5, 'mm', S => S.style === 'contour'],
    ['r', 'pont', 'Largeur des ponts (points, accents)', 4, 25, .5, 'mm'],
    ['k', 'pontBoite', 'Ponts intégrés à la boîte, points et accents imprimés à part'],
    ['r', 'pontRetrait', 'Retrait des ponts vers l\'arrière', 0, 60, 1, 'mm', S => S.pontBoite],
    ['k', 'barre', 'Ajouter une barre de base sous les lettres', S => S.style === 'lettres'],
    ['r', 'barreH', 'Hauteur de la barre', 6, 40, 1, 'mm', S => S.style === 'lettres' && S.barre]], S => S.mode === 'texte'],
  ['Séparation des lettres', true, [
    ['c', 'delim', 'Délimiter chaque lettre', [['non', 'Non'], ['trait', 'Trait sur le couvercle'], ['cloison', 'Cloison apparente']]],
    ['r', 'delimL', 'Largeur de la séparation', .8, 8, .1, 'mm', S => S.delim !== 'non'],
    ['k', 'delimTour', 'Souligner aussi tout le tour des lettres', S => S.delim === 'trait'],
    ['c', 'dessus', 'Quand deux lettres se chevauchent', [['gauche', 'Celle de gauche dessus'], ['droite', 'Celle de droite dessus']], S => S.delim !== 'non' || S.boite === 'lettre' || S.couvercle === 'lettre' || S.cloisons]], S => lettres(S) && S.boite === 'ensemble'],
  ['Boîte', true, [
    ['c', 'boite', 'Découpage de la boîte', [['ensemble', 'Une seule pièce'], ['lettre', 'Une par lettre']], S => lettres(S)],
    ['r', 'paroi', 'Épaisseur des parois', .8, 5, .1, 'mm'], ['r', 'fond', 'Épaisseur du fond', .8, 6, .2, 'mm'],
    ['k', 'cloisons', 'Cloison entre les lettres (une couleur par lettre)', S => lettres(S) && S.boite === 'ensemble' && S.delim !== 'cloison'] ]],
  ['Ruban LED', true, [
    ['c', 'ruban', 'Largeur du ruban', [[5, '5 mm'], [8, '8 mm'], [10, '10 mm'], [12, '12 mm']]],
    ['r', 'rubanEp', 'Épaisseur du ruban, adhésif compris', 1, 6, .1, 'mm'],
    ['c', 'pose', 'Pose du ruban', [['tranche', 'Sur la tranche, debout'], ['plat', 'À plat sur le fond']]],
    ['k', 'passages', 'Percer des passages entre les lettres, points et accents'],
    ['c', 'passForme', 'Forme des passages', [['rect', 'Rectangulaire'], ['carre', 'Carré'], ['rond', 'Rond']], S => S.passages],
    ['r', 'passL', 'Largeur, côté ou diamètre', 3, 30, .5, 'mm', S => S.passages],
    ['r', 'passH', 'Hauteur du passage', 3, 40, .5, 'mm', S => S.passages && S.passForme === 'rect'],
    ['c', 'guide', 'Repère de pose dans le fond', [['grave', 'Ligne gravée'], ['rails', 'Petits rails'], ['non', 'Aucun']]],
    ['b', 'voirLed', 'Voir le chemin du ruban']]],
  ['ESP32 (wifi)', true, [
    ['c', 'puce', "Emplacement de l'ESP32", [['auto', 'Première lettre, sinon à part'], ['dehors', 'Boîtier à part'], ['non', 'Aucun']]],
    ['r', 'espL', 'Longueur de la carte, sans la prise', 15, 60, .1, 'mm', S => S.puce !== 'non'],
    ['r', 'espW', 'Largeur de la carte', 10, 32, .1, 'mm', S => S.puce !== 'non'],
    ['r', 'espPcb', 'Épaisseur du circuit', .6, 2.4, .1, 'mm', S => S.puce !== 'non'],
    ['p', 'espAide', "Réglé pour un ESP32-C3 SuperMini sans broches soudées. Mesurez votre carte avant d'imprimer.", S => S.puce !== 'non']]],
  ['Couvercle', true, [
    ['c', 'couvercle', 'Découpage du couvercle', [['ensemble', "D'un seul tenant"], ['lettre', 'Un par lettre']], S => lettres(S) && S.boite === 'ensemble' && S.delim !== 'cloison'],
    ['c', 'type', 'Fixation', [['encastre', 'Encastré, affleurant'], ['pose', 'Emboîté par-dessus']]],
    ['r', 'couv', 'Épaisseur du couvercle', .6, 4, .1, 'mm', S => !S.litho], ['r', 'jeu', 'Jeu pour l\'emboîtement', 0, .8, .05, 'mm'],
    ['c', 'decor', 'Décor du couvercle', [['relief', 'En relief'], ['grave', 'Gravé'], ['couleur', '2e couleur'], ['non', 'Aucun']]],
    ['r', 'relief', 'Épaisseur du décor', .2, 4, .1, 'mm', S => S.decor !== 'non' && !S.litho],
    ['r', 'trait', 'Largeur des traits du décor', .6, 8, .1, 'mm', S => S.decor !== 'non']]],
  ['Lithophanie', true, [
    ['k', 'litho', 'Image en lithophanie sur le couvercle'],
    ['i', 'lithoApercu', '', S => S.litho && S.lithoImg],
    ['b', 'bLitho', 'Choisir une image', S => S.litho],
    ['b', 'lithoAjuster', 'Ajuster l\'image au couvercle', S => S.litho && S.lithoImg],
    ['r', 'lithoZoom', 'Zoom', 30, 400, 1, '%', S => S.litho && S.lithoImg],
    ['r', 'lithoX', 'Décalage horizontal', -200, 200, .5, 'mm', S => S.litho && S.lithoImg],
    ['r', 'lithoY', 'Décalage vertical', -200, 200, .5, 'mm', S => S.litho && S.lithoImg],
    ['r', 'lithoRot', 'Rotation', -180, 180, 1, '°', S => S.litho && S.lithoImg],
    ['r', 'lithoLum', 'Luminosité', -50, 50, 1, '%', S => S.litho && S.lithoImg],
    ['r', 'lithoCont', 'Contraste', 40, 250, 1, '%', S => S.litho && S.lithoImg],
    ['k', 'lithoInv', 'Négatif', S => S.litho && S.lithoImg],
    ['c', 'lithoFace', 'Côté du relief', [['dehors', 'Vers l\'extérieur, net vu de face'], ['dedans', 'Vers l\'intérieur, face avant lisse']], S => S.litho],
    ['c', 'lithoImp', 'Impression du couvercle', [['debout', 'Debout, plus fin'], ['plat', 'À plat']], S => S.litho],
    ['k', 'lithoSocle', 'Socle détachable pour tenir debout', S => S.litho && S.lithoImp === 'debout'],
    ['c', 'lithoFin', 'Finesse', [['fine', 'Fine (0,25 mm), calculée au téléchargement'], ['normal', 'Rapide (0,45 mm)']], S => S.litho],
    ['r', 'lithoMin', 'Épaisseur au plus clair', .4, 2.5, .1, 'mm', S => S.litho],
    ['r', 'lithoMax', 'Épaisseur au plus sombre', 1.2, 6, .1, 'mm', S => S.litho],
    ['r', 'lithoBord', 'Cadre plein au bord', 0, 6, .1, 'mm', S => S.litho],
    ['p', 'lithoNote', 'PLA blanc, remplissage 100 %, couches de 0,1 à 0,12 mm. Debout : ajoutez une bordure (brim) de 5 mm, puis détachez le socle et poncez les attaches. Gardez les LED à 2 cm au moins du couvercle. Les traits du décor deviennent des lignes sombres.', S => S.litho]]],
  ['Câble et fixation', true, [
    ['c', 'cable', 'Sortie du câble', [['debut', 'Au départ du ruban (1re lettre)'], ['bas', 'Au plus bas'], ['arriere', 'À l\'arrière'], ['gauche', 'À gauche'], ['droite', 'À droite'], ['manuel', 'Placer moi-même'], ['non', 'Aucune']]],
    ['c', 'cableFace', 'Le câble sort', [['cote', 'Par le côté'], ['dos', 'Par le dos']], S => S.cable === 'manuel'],
    ['b', 'placer', 'Placer le trou sur la lampe en 3D', S => S.cable === 'manuel'],
    ['r', 'cableD', 'Diamètre du trou', 2, 15, .5, 'mm', S => S.cable !== 'non'],
    ['r', 'cableZ', 'Hauteur du trou au-dessus du fond', 0, 100, .1, 'mm', S => !['non', 'arriere'].includes(S.cable) && !(S.cable === 'manuel' && S.cableFace === 'dos')],
    ['c', 'accroche', 'Accroches murales au dos', [['0', 'Aucune'], ['1', 'Une'], ['2', 'Deux']]]]],
  ['Imprimante', false, [
    ['c', 'plateau', 'Plateau', [['330x320x325', 'Bambu Lab A2L, 330 × 320'], ['180x180x180', '180 × 180'], ['220x220x250', '220 × 220'], ['235x235x250', '235 × 235'], ['250x210x210', '250 × 210'], ['256x256x256', '256 × 256'], ['300x300x300', '300 × 300'], ['350x350x350', '350 × 350']]],
    ['r', 'plateauX', 'Largeur utile', 80, 600, 1, 'mm'], ['r', 'plateauY', 'Profondeur utile', 80, 600, 1, 'mm'], ['r', 'plateauZ', 'Hauteur utile', 80, 600, 1, 'mm']]],
];
const lettres = S => S.mode === 'texte' && S.style === 'lettres';

let S = { ...structuredClone(DEFAUT) };
const etatPage = window.claude?.hot;
function charger(d) {
  if (!d || typeof d !== 'object') return;
  if (!d.v && d.plateau === '220x220x250') { d = { ...d }; for (const k of ['plateau', 'plateauX', 'plateauY', 'plateauZ']) delete d[k]; }   // ancien plateau par défaut
  if ((d.v || 0) < 4 && d.lithoMin === .8 && d.lithoMax === 3) d = { ...d, lithoMin: .6, lithoMax: 2.4 };   // anciens réglages par défaut, trop épais
  if ((d.v || 0) < 3 && d.cable === 'bas') d = { ...d, cable: 'debut' };
  if (d.maPolice?.b64) d = { ...d, mesPolices: [{ id: 'perso-0', ...d.maPolice }], police: d.police === 'perso' ? 'perso-0' : d.police };
  for (const k in DEFAUT) if (k !== 'v' && k in d && (DEFAUT[k] === null || typeof d[k] === typeof DEFAUT[k])) S[k] = d[k];
}
try { charger(JSON.parse(localStorage.getItem(CLE))); const p = JSON.parse(localStorage.getItem(CLE + '-polices')); if (Array.isArray(p)) S.mesPolices = p; } catch { /* premier passage */ }
let tSauve;
const memoriserPolices = () => { try { localStorage.setItem(CLE + '-polices', JSON.stringify(S.mesPolices)); } catch { dire('Police utilisable maintenant, mais trop lourde pour être gardée : il faudra l\'ouvrir de nouveau la prochaine fois.'); } };
const memoriser = () => { clearTimeout(tSauve); tSauve = setTimeout(() => { try { localStorage.setItem(CLE, JSON.stringify({ ...S, mesPolices: [] })); } catch { /* stockage indisponible */ } }, 400); };
etatPage?.snapshot?.(() => S);

/* ---------- Panneau ---------- */
function dessinerReglages(hote, sections) {
  hote.innerHTML = sections.map(([t, o, L], i) => `<details id="sec${i}" ${o ? 'open' : ''}><summary>${t}</summary>${L.map(champ).join('')}</details>`).join('');
}
function champ([g, k, t, a, b, p, u]) {
  if (g === 'r') return `<div class="r" data-k="${k}"><label for="${k}">${t}</label><span class="n"><input type="number" id="${k}" min="${a}" max="${b}" step="${p}">${u}</span><input type="range" id="${k}R" min="${a}" max="${b}" step="${p}" aria-label="${t}"></div>`;
  if (g === 'i') return `<div class="ligne" data-k="${k}"><canvas id="${k}" width="300" height="120"></canvas></div>`;
  if (g === 'p') return `<p class="aide" data-k="${k}">${t}</p>`;
  if (g === 'b') return `<div class="ligne" data-k="${k}"><button id="${k}">${t}</button></div>`;
  if (g === 'k') return `<label class="k" data-k="${k}"><input type="checkbox" id="${k}">${t}</label>`;
  return `<div class="c" data-k="${k}" role="group" aria-label="${t}"><span>${t}</span><div>${a.map(([v, n]) => `<button data-c="${k}" data-v="${v}">${n}</button>`).join('')}</div></div>`;
}
dessinerReglages($('reglages'), SECTIONS);
$('regImage').innerHTML = champ(['r', 'seuil', 'Seuil noir / blanc', 10, 245, 1, '']) + champ(['k', 'inverse', 'Inverser clair et foncé']);

/* Prénoms composés : réglages sous le champ du prénom, dès qu'il y a deux mots. */
const compose = S => lignesNom({ ...S, dispo: 'dessus' }).length > 1, empile = S => S.mode === 'texte' && S.dispo === 'dessus' && compose(S);
const COMPOSE = [
  ['c', 'dispo', 'Prénom composé', [['ligne', 'Sur une ligne'], ['dessus', "L'un au-dessus de l'autre"]], compose],
  ['c', 'tailles', 'Taille des prénoms', [['meme', 'Même taille de lettres'], ['largeur', 'Même largeur']], empile],
  ['c', 'aligne', 'Alignement', [['gauche', 'Gauche'], ['centre', 'Centre'], ['droite', 'Droite']], S => empile(S) && S.tailles === 'meme'],
  ['r', 'inter', 'Écart entre les prénoms (négatif : ils se chevauchent)', -20, 30, .5, 'mm', S => empile(S) && S.style === 'lettres'],
  ['r', 'interC', 'Écart entre les prénoms', 0, 30, .5, 'mm', S => empile(S) && S.style === 'contour'],
  ['r', 'liens', 'Liaisons entre les prénoms', 1, 8, 1, '', S => empile(S) && S.style === 'lettres'],
  ['k', 'tiret', "Garder le trait d'union", S => empile(S) && /[-\u2010-\u2015]/.test(S.texte)]];
$('regNoms').innerHTML = COMPOSE.map(champ).join('');
/** Quand le nombre de lignes change, la hauteur totale suit pour garder la même taille de lettres. */
function suivreLignes(avant) {
  const n = lignesNom(S).length;
  if (n !== avant) { S.haut = Math.min(300, Math.max(30, Math.round(S.haut * n / avant))); recadrer = true; }
}

const cond = { seuil: () => !!image, inverse: () => !!image };
for (const [, , L] of [...SECTIONS, [0, 0, COMPOSE]]) for (const c of L) { const f = c.find((x, i) => i > 2 && typeof x === 'function'); if (f) cond[c[1]] = f; }
const NUM = [...document.querySelectorAll('.r')].map(e => e.dataset.k), COCHE = [...document.querySelectorAll('.k')].map(e => e.dataset.k);

function afficher() {
  for (const k of NUM) { if (document.activeElement !== $(k)) $(k).value = S[k]; $(k + 'R').value = S[k]; }
  for (const k of COCHE) $(k).checked = S[k];
  for (const b of document.querySelectorAll('[data-c]')) b.setAttribute('aria-pressed', String(S[b.dataset.c]) === b.dataset.v);
  for (const k in cond) { const e = document.querySelector(`[data-k="${k}"]`); if (e) e.hidden = !cond[k](S); }
  SECTIONS.forEach((s, i) => { if (s[3]) $('sec' + i).hidden = !s[3](S); });
  for (const b of $('modes').children) b.setAttribute('aria-pressed', b.dataset.v === S.mode);
  for (const e of document.querySelectorAll('[data-mode]')) e.hidden = e.dataset.mode !== S.mode;
  for (const b of document.querySelectorAll('[data-police]')) b.setAttribute('aria-pressed', b.dataset.police === S.police);
  for (const b of document.querySelectorAll('[data-forme]')) b.setAttribute('aria-pressed', b.dataset.forme === S.forme);
  if (document.activeElement !== $('texte')) $('texte').value = S.texte;
  for (const k of ['cBoite', 'cCouv', 'cDecor']) $(k).value = S[k];
  $('allumer').setAttribute('aria-pressed', S.allumee); $('allumer').textContent = S.allumee ? 'Allumée' : 'Éteinte';
}
function regler(k, v) {
  const nl = lignesNom(S).length;
  S[k] = v;
  if (k === 'dispo') suivreLignes(nl);
  if (k === 'plateau') [S.plateauX, S.plateauY, S.plateauZ] = v.split('x').map(Number);
  if (/^plateau[XYZ]$/.test(k)) S.plateau = [S.plateauX, S.plateauY, S.plateauZ].join('x');
  if (k === 'delim' && v === 'trait' && S.decor === 'non') S.decor = 'relief';
  if (k === 'pose' || k === 'ruban' || k === 'rubanEp') {       // passages à la bonne taille pour un aller et retour du ruban
    const t = S.pose === 'tranche', l = t ? 2 * S.rubanEp + 1 : S.ruban + 2, h = t ? S.ruban + 2 : 2 * S.rubanEp + 1;
    S.passL = S.passForme === 'rect' ? l : S.passForme === 'carre' ? Math.max(l, h) : Math.ceil(Math.hypot(l, h)); S.passH = h;
  }
  if (k === 'passForme') return regler('rubanEp', S.rubanEp);
  if (k === 'cable' && v === 'manuel') setTimeout(() => poser3d(true));
  if (k === 'litho' && v && !S.lithoImg) setTimeout(() => $('fLitho').click());
  if (k === 'seuil' || k === 'inverse') retracer();
  if (/^litho(Lum|Cont|Inv)$/.test(k)) { lithoCache = null; apercuLitho(); }
  afficher(); demander(); memoriser();
}
function changerMode(m) {
  if (m === S.mode) return;
  S.parMode = { ...S.parMode, [S.mode]: { haut: S.haut, gras: S.gras } };
  Object.assign(S, S.parMode[m] || { haut: 110, gras: grasConseille() });
  recadrer = true; histo = []; refaire = []; regler('mode', m);
}
const borne = (k, v) => { const e = $(k); return Math.min(+e.max, Math.max(+e.min, v)); };
$('panneau').addEventListener('input', e => {
  const k = e.target.id;
  if (k === 'texte') { const nl = lignesNom(S).length; S.texte = e.target.value; suivreLignes(nl); afficher(); tuilesPolices(); demander(); memoriser(); }
  else if (COCHE.includes(k)) regler(k, e.target.checked);
  else if (NUM.includes(k)) { const v = parseFloat(e.target.value.replace(',', '.')); if (v >= +e.target.min && v <= +e.target.max) regler(k, v); }
  else if (NUM.includes(k.slice(0, -1))) regler(k.slice(0, -1), +e.target.value);
});
$('panneau').addEventListener('change', e => { const k = e.target.id; if (NUM.includes(k)) { const v = parseFloat(e.target.value); const n = Number.isFinite(v) ? borne(k, v) : S[k]; e.target.value = n; if (n !== S[k]) regler(k, n); } });
$('panneau').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.c) regler(b.dataset.c, b.dataset.c === 'ruban' ? +b.dataset.v : b.dataset.v);
  else if (b.id === 'placer') poser3d(true);
  else if (b.id === 'bLitho') $('fLitho').click();
  else if (b.id === 'lithoAjuster') { Object.assign(S, { lithoZoom: 100, lithoX: 0, lithoY: 0, lithoRot: 0 }); afficher(); demander(); memoriser(); }
  else if (b.dataset.police) { choisirPolice(b.dataset.police); }
  else if (b.dataset.cat) ajouterCatalogue(b.dataset.cat);
  else if (b.dataset.genre) { genre = b.dataset.genre; listeCatalogue(); }
  else if (b.id === 'voirLed') vue('led');
  else if (b.dataset.forme) { S.forme = b.dataset.forme; recadrer = true; histo = []; refaire = []; regler('mode', 'forme'); vuePlan(); }
  else if (b.parentNode === $('modes')) { changerMode(b.dataset.v); vue(b.dataset.v === 'dessin' && !S.trace && !S.contour.length ? '2d' : plan2d ? '2d' : '3d'); }
});

/* ---------- Polices et formes ---------- */
const polices = {}, CAT = {};
const manquePolice = id => CATALOGUE.some(c => c.id === id) && !CAT[id];
/** Charge depuis la page les polices du catalogue déjà choisies. */
const chargerCatalogue = ids => Promise.all(ids.filter(manquePolice).map(async id => { try { Object.assign(CAT, (await import(`./lib/catalogue-${CATALOGUE.find(c => c.id === id).l}.js`)).default); } catch (e) { console.error(e); } }));
function police(id) {
  if (polices[id]) return polices[id];
  const p = S.mesPolices.find(p => p.id === id) || (CAT[id] && { id, b64: CAT[id] }) || POLICES.find(p => p.id === id) || POLICES[0];
  return polices[p.id] = opentype.parse(octets(p.b64).buffer);
}
/** Épaississement pour que la plupart des traits laissent passer le ruban : largeur moyenne = 2 × aire / périmètre. */
function grasConseille() {
  const f = police(S.police); let A = 0, P = 0, y0 = 1e9, y1 = -1e9;
  for (const c of S.texte.replace(/\s/g, '') || 'aeno') for (const q of glyphe(f, c, 100)) { let a = 0; q.forEach(([x, y], i) => { const [u, v] = q[(i || q.length) - 1]; a += u * y - x * v; P += Math.hypot(x - u, y - v); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }); A += a / 2; }
  const l = P ? 2 * Math.abs(A) / P * S.haut / lignesNom(S).length / (y1 - y0) : 20;
  return Math.max(0, Math.min(6, Math.round(2 * S.paroi + 9 - l) / 2));
}
function choisirPolice(id) { S.police = id; regler('gras', grasConseille()); }
function tuilesPolices() {
  const l = [...S.mesPolices, ...CATALOGUE.filter(c => S.catalogue.includes(c.id) && CAT[c.id]), ...POLICES], t = S.texte.trim().slice(0, 9) || 'Abc';
  $('polices').innerHTML = l.map(p => {
    let x = 0, d = ''; const f = police(p.id);
    let y0 = 0, y1 = 0;
    for (const c of t) { for (const q of glyphe(f, c, 30)) { d += 'M' + q.map(([a, b]) => { y0 = Math.min(y0, -b); y1 = Math.max(y1, -b); return (a + x).toFixed(1) + ' ' + (-b).toFixed(1); }).join('L') + 'Z'; } x += f.charToGlyph(c).advanceWidth / f.unitsPerEm * 30; }
    return `<button data-police="${p.id}" title="${ech(p.nom)}" aria-label="Police ${ech(p.nom)}" aria-pressed="${p.id === S.police}"><svg viewBox="-2 ${y0 - 1} ${x + 4} ${y1 - y0 + 2}"><path d="${d}" fill="currentColor"/></svg></button>`;
  }).join('');
  $('retirer').hidden = !(S.mesPolices.some(p => p.id === S.police) || S.catalogue.includes(S.police));
  apercus();
}
$('formes').innerHTML = FORMES.map(f => `<button data-forme="${f.id}"><svg viewBox="0 0 100 100"><g fill="currentColor">${f.o.map(d => `<path d="${d}"/>`).join('')}</g></svg>${f.nom}</button>`).join('');

const b64 = buf => { let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };

/* Catalogue : aperçus par Google Fonts, fichier chargé depuis la page au moment du choix */
let genre = 'toutes', tApercu;
const sansAccent = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function listeCatalogue() {
  const q = sansAccent($('cherche').value.trim()), l = CATALOGUE.filter(c => (genre === 'toutes' || c.g === genre) && sansAccent(c.nom).includes(q)), t = S.texte.trim().slice(0, 14) || 'Prénom';
  for (const b of document.querySelectorAll('[data-genre]')) b.setAttribute('aria-pressed', b.dataset.genre === genre);
  $('liste').innerHTML = l.map(c => `<button data-cat="${c.id}" aria-pressed="${S.police === c.id}"><span style="font:${c.w} 26px/1.25 '${c.nom}',Figtree,sans-serif">${ech(t)}</span><small>${ech(c.nom)}${S.catalogue.includes(c.id) ? ', ajoutée' : ''}</small></button>`).join('') || '<p class="aide">Aucune police de ce nom dans le catalogue.</p>';
}
function apercus() {
  if (!$('cat').open) return;
  listeCatalogue(); clearTimeout(tApercu);
  tApercu = setTimeout(() => {
    const t = encodeURIComponent([...new Set(S.texte.slice(0, 14) || 'Prénom')].join(''));
    document.querySelectorAll('link[data-apercu]').forEach(l => l.remove());
    for (let i = 0; i < CATALOGUE.length; i += 28) { const k = document.createElement('link'); k.rel = 'stylesheet'; k.dataset.apercu = 1; k.href = 'https://fonts.googleapis.com/css2?' + CATALOGUE.slice(i, i + 28).map(c => `family=${c.nom.replace(/ /g, '+')}${c.w === 400 ? '' : ':wght@' + c.w}`).join('&') + `&text=${t}&display=swap`; document.head.append(k); }
  }, 500);
}
$('cat').addEventListener('toggle', apercus);
$('cherche').addEventListener('input', listeCatalogue);
async function ajouterCatalogue(id) {
  const n = CATALOGUE.find(c => c.id === id).nom; dire(`Chargement de ${n}…`); await chargerCatalogue([id]);
  if (!CAT[id]) { dire(`${n} n'a pas pu être chargée. Vérifiez la connexion et réessayez.`); return; }
  if (!S.catalogue.includes(id)) S.catalogue = [id, ...S.catalogue];
  S.police = id; tuilesPolices(); choisirPolice(id); dire(`${n} ajoutée.`);
}
$('retirer').onclick = () => { const id = S.police; S.mesPolices = S.mesPolices.filter(p => p.id !== id); S.catalogue = S.catalogue.filter(c => c !== id); delete polices[id]; S.police = 'fredoka'; memoriserPolices(); tuilesPolices(); choisirPolice('fredoka'); };

/** Extrait les polices d'un fichier ZIP, tel que le donnent les sites de téléchargement. */
async function ouvrirZip(buf) {
  const d = new DataView(buf), out = []; let f = buf.byteLength - 22;
  while (f >= 0 && d.getUint32(f, true) !== 0x06054b50) f--;
  if (f < 0) throw new Error('zip');
  for (let n = d.getUint16(f + 10, true), p = d.getUint32(f + 16, true); n--;) {
    const m = d.getUint16(p + 10, true), t = d.getUint32(p + 20, true), l = d.getUint16(p + 28, true), nom = new TextDecoder().decode(new Uint8Array(buf, p + 46, l)), o = d.getUint32(p + 42, true);
    p += 46 + l + d.getUint16(p + 30, true) + d.getUint16(p + 32, true);
    if (!/\.(ttf|otf)$/i.test(nom) || /(^|\/)(\._|__MACOSX)/.test(nom)) continue;
    const z = o + 30 + d.getUint16(o + 26, true) + d.getUint16(o + 28, true), b = new Uint8Array(buf, z, t);
    out.push([nom.split('/').pop(), m === 0 ? b.slice().buffer : await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()]);
  }
  return out;
}
$('bPolice').onclick = () => $('fPolice').click();
$('fPolice').onchange = async e => {
  const F = [...e.target.files]; e.target.value = ''; let ok = 0, der = null, rate = 0;
  for (const f of F) {
    let l; try { const b = await f.arrayBuffer(); l = new Uint8Array(b, 0, 2).join() === '80,75' ? await ouvrirZip(b) : [[f.name, b]]; } catch { rate++; continue; }
    if (!l.length) rate++;
    for (const [nom, b] of l.slice(0, 8)) try {
      const p = opentype.parse(b), id = 'perso-' + Date.now().toString(36) + ok; if (!p.charToGlyph('a')) throw 0;
      polices[id] = p; S.mesPolices = [{ id, nom: p.names?.fullName?.fr || p.names?.fullName?.en || nom.replace(/\.\w+$/, ''), b64: b64(b) }, ...S.mesPolices]; der = id; ok++;
    } catch { rate++; }
  }
  if (ok) { S.police = der; tuilesPolices(); choisirPolice(der); dire(ok > 1 ? `${ok} polices ajoutées en tête de liste.` : 'Police ajoutée.'); memoriserPolices(); }
  else if (rate) dire('Aucune police lisible. Choisissez un fichier TTF, OTF ou WOFF, ou le ZIP du site (le format WOFF2 n\'est pas pris en charge).');
};

/* ---------- Lithophanie ---------- */
let lithoBase = null, lithoCache = null;
/** Décode l'image enregistrée en niveaux de gris (au plus 700 pixels de côté). */
function lithoCharger() {
  lithoBase = null; lithoCache = null; if (!S.lithoImg) return Promise.resolve();
  return new Promise(ok => {
    const i = new Image(); i.onload = () => {
      const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight;
      const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height).data, g = new Float32Array(c.width * c.height);
      for (let k = 0; k < g.length; k++) g[k] = (.2126 * d[4 * k] + .7152 * d[4 * k + 1] + .0722 * d[4 * k + 2]) / 255;
      lithoBase = { w: c.width, h: c.height, g }; apercuLitho(); ok();
    };
    i.onerror = () => ok(); i.src = S.lithoImg;
  });
}
function lithoDonnees() {
  if (!S.litho || !lithoBase) return null;
  const cle = [S.lithoLum, S.lithoCont, S.lithoInv].join();
  if (lithoCache?.cle === cle) return lithoCache.L;
  const { w, h, g } = lithoBase, c = S.lithoCont / 100, l = S.lithoLum / 100, lum = new Float32Array(g.length);
  for (let k = 0; k < g.length; k++) { let v = (g[k] - .5) * c + .5 + l; if (S.lithoInv) v = 1 - v; lum[k] = Math.min(1, Math.max(0, v)); }
  lithoCache = { cle, L: { w, h, lum } }; return lithoCache.L;
}
/** Petit aperçu de l'image telle qu'elle sera gravée. */
function apercuLitho() {
  const cv = $('lithoApercu'), L = lithoDonnees(); if (!cv || !L) return;
  const k = Math.min(300 / L.w, 120 / L.h); cv.width = Math.max(1, Math.round(L.w * k)); cv.height = Math.max(1, Math.round(L.h * k));
  const x = cv.getContext('2d'), d = x.createImageData(cv.width, cv.height);
  for (let j = 0; j < cv.height; j++) for (let i = 0; i < cv.width; i++) { const v = 255 * L.lum[Math.floor(j / k) * L.w + Math.floor(i / k)], o = 4 * (j * cv.width + i); d.data.set([v, v, v, 255], o); }
  x.putImageData(d, 0, 0);
}
$('fLitho').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const u = URL.createObjectURL(f), i = new Image();
    await new Promise((ok, non) => { i.onload = ok; i.onerror = non; i.src = u; });
    const k = Math.min(1, 700 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.max(8, Math.round(i.naturalWidth * k)); c.height = Math.max(8, Math.round(i.naturalHeight * k));
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
    S.lithoImg = c.toDataURL('image/jpeg', .9); S.litho = true; Object.assign(S, { lithoZoom: 100, lithoX: 0, lithoY: 0, lithoRot: 0 });
    await lithoCharger(); afficher(); demander(); memoriser(); dire('Image placée sur le couvercle. Ajustez-la avec le zoom et les décalages, ou faites-la glisser dans la vue Dessiner.');
  } catch { dire('Cette image ne peut pas être lue.'); }
};

/* ---------- Image ---------- */
let image = null;
$('bImage').onclick = () => $('fImage').click();
$('fImage').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (f) await importer(f); };
async function importer(f) {
  try {
    let src = f;
    if (/svg/.test(f.type) || /\.svg$/i.test(f.name)) {
      const d = new DOMParser().parseFromString(await f.text(), 'image/svg+xml').documentElement;
      const vb = (d.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number), w = vb[2] || parseFloat(d.getAttribute('width')) || 300, h = vb[3] || parseFloat(d.getAttribute('height')) || 300, k = 900 / Math.max(w, h);
      if (!vb[2]) d.setAttribute('viewBox', `0 0 ${w} ${h}`);
      d.setAttribute('width', w * k); d.setAttribute('height', h * k);
      src = new Blob([new XMLSerializer().serializeToString(d)], { type: 'image/svg+xml' });
    }
    const i = new Image(), u = URL.createObjectURL(src);
    await new Promise((ok, non) => { i.onload = ok; i.onerror = non; i.src = u; });
    const k = Math.min(1, 640 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.max(8, Math.round(i.naturalWidth * k)); c.height = Math.max(8, Math.round(i.naturalHeight * k));
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
    image = x.getImageData(0, 0, c.width, c.height); couche = 'decor'; S.contour = []; S.decors.dessin = []; recadrer = true; histo = [];
    if (retracer()) dire('Image convertie. Réglez le seuil si le contour n\'est pas bon.');
    afficher(); demander(); memoriser(); vue('2d');
  } catch { dire('Cette image ne peut pas être lue.'); }
}
function retracer() {
  if (!image) return false;
  const r = vectoriser(image, S.seuil, S.inverse);
  if (!r || !r.contour.length) { dire('Aucune forme trouvée : réglez le seuil ou inversez clair et foncé.'); return false; }
  S.trace = r.contour; S.decors.dessin = [...(r.details.length ? [{ g: r.details }] : []), ...(S.decors.dessin || []).filter(t => !t.g)];
  recadrer = true; return true;
}
$('bMain').onclick = () => { if (S.trace) { histo.push(photo()); S.trace = null; S.decors.dessin = []; image = null; recadrer = true; } couche = 'plus'; afficher(); demander(); memoriser(); vue('2d'); };

/* ---------- Décor ---------- */
const cleDecor = () => S.mode === 'texte' ? 'texte' : S.mode === 'dessin' ? 'dessin' : S.forme;
const formeLib = () => FORMES.find(f => f.id === S.forme) || FORMES[0];
function decorLib(f) { return [...f.d.map(c => ({ p: aplatir(c)[0] })), ...f.f.map(c => ({ f: 1, p: aplatir(c)[0] }))]; }
const decor = () => S.decors[cleDecor()] || (S.mode === 'forme' ? decorLib(formeLib()) : []);
function source() {
  if (S.mode === 'forme') return { o: formeLib().o.map(c => ({ p: aplatir(c) })) };
  return { o: [...(S.trace ? [{ p: S.trace, regle: 'EvenOdd' }] : []), ...S.contour.map(c => ({ p: [c.p], moins: c.moins }))] };
}

/* ---------- Calcul ---------- */
let R = null, pret = false, tCalc = 0, relance = false;
function demander() { if (!pret) return; clearTimeout(tCalc); tCalc = setTimeout(calculer, 120); }
const entrees = () => ({ police: S.mode === 'texte' ? police(S.police) : null, forme: source(), decor: decor(), cable: S.cables[cleDecor()], litho: lithoDonnees() });
/** Pièces à enregistrer : recalculées en finesse fine quand une lithophanie le demande. */
async function piecesFinales() {
  if (!(S.litho && lithoBase && S.lithoFin === 'fine')) return R.pieces;
  dire('Préparation de la lithophanie en finesse fine…'); await new Promise(ok => setTimeout(ok, 30));
  try { return construire({ ...S, accroche: +S.accroche }, entrees()).pieces; } catch (e) { console.error(e); return R.pieces; }
}
function calculer() {
  let r;
  // L'aperçu se calcule en finesse rapide ; la finesse fine est calculée au moment du téléchargement.
  try { r = construire({ ...S, accroche: +S.accroche, lithoFin: 'normal' }, entrees()); }
  catch (e) {
    console.error(e);
    // Moteur arrêté (mémoire épuisée) : on en démarre un neuf et on recommence une fois.
    if (/abort|memory|unreachable|out of bounds/i.test(String(e)) && !relance) { relance = true; demarrer().then(calculer); return; }
    r = { pieces: [], alertes: [['err', 'Cette combinaison de réglages ne donne pas de pièce valide. Modifiez le dernier réglage.']] };
  }
  relance = false; R = r; resultats(); scene3d(); plan(); bilanTrou(); recadrer = false;
}
const fr = (n, d = 0) => n.toLocaleString('fr-FR', { maximumFractionDigits: d });
function resultats() {
  const s = R.stats;
  $('mes').innerHTML = s ? `<b>${fr(s.l)} × ${fr(s.h)} × ${fr(s.p, 1)} mm</b>${fr(s.interieur, 1)} mm libres à l'intérieur, environ ${fr(s.masse)} g de PLA.${R.ruban ? ` Ruban LED : environ ${fr(R.ruban.longueur / 1000, 2)} m.` : ''}` : '';
  $('avis').innerHTML = R.alertes.map(([g, t]) => `<li class="${g}">${ech(t)}</li>`).join('');
  $('pieces').innerHTML = R.pieces.map((p, i) => `<button data-i="${i}" class="${p.tient ? '' : 'non'}" ${dl ? '' : 'disabled'}>${ech(p.nom)}<small>STL, ${p.dim.map(v => fr(v)).join(' × ')} mm${p.tient ? '' : ', dépasse'}</small></button>`).join('');
  $('zip').disabled = !dl || !R.pieces.length;
  $('ajuster').hidden = !R.pieces.some(p => !p.tient);
}
$('ajuster').onclick = () => {
  let h = S.haut;
  for (let i = 0; i < 12 && R.pieces.some(p => !p.tient); i++) {
    const p = R.pieces.filter(p => !p.tient).map(p => Math.min(Math.hypot(S.plateauX, S.plateauY) / Math.hypot(p.dim[0], p.dim[1] * .9), .97));
    h = Math.max(30, Math.floor(h * Math.max(.5, Math.min(...p)))); S.haut = h;
    if (S.prof > S.plateauZ) S.prof = S.plateauZ;
    calculer(); if (h === 30) break;
  }
  afficher(); memoriser(); dire(`Hauteur ramenée à ${h} mm.`);
};

/* ---------- Téléchargements ---------- */
let dl = null;
const dire = t => { $('etat').textContent = t; };
const propre = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, 'et').replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '') || 'lampe';
const base = () => propre(S.mode === 'texte' ? S.texte : S.mode === 'forme' ? S.forme : 'dessin');
async function enregistrer(filename, data) {
  try { await dl.save({ filename, data }); dire(`${filename} enregistré.`); }
  catch (e) { dire({ declined: 'Téléchargement annulé.', rate_limited: 'Une demande est déjà ouverte. Attendez un instant puis réessayez.', host_unavailable: 'Cette application ne peut pas enregistrer de fichier. Ouvrez la page dans un navigateur.' }[e?.code] || 'Le fichier n\'a pas pu être enregistré ici.'); }
}
const nomPiece = p => `${base()}_${propre(p.id)}.stl`;
$('pieces').onclick = async e => { const b = e.target.closest('button'); if (!b) return; const id = R.pieces[b.dataset.i].id, p = (await piecesFinales()).find(q => q.id === id) || R.pieces[b.dataset.i]; enregistrer(nomPiece(p), new Blob([stl(p.export)])); };
$('zip').onclick = async () => enregistrer(`lampe_${base()}.zip`, zip((await piecesFinales()).map(p => [nomPiece(p), stl(p.export)])));
$('bSauver').onclick = () => dl ? enregistrer(`projet_${base()}.json`, JSON.stringify({ ...S, mesPolices: S.mesPolices.filter(p => p.id === S.police) })) : dire('Enregistrement indisponible dans cet affichage.');
$('bOuvrir').onclick = () => $('fProjet').click();
$('fProjet').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const d = JSON.parse(await f.text()); if (!d.mode) throw 0; repartir(d); dire('Projet ouvert.'); } catch { dire('Ce fichier n\'est pas un projet de l\'atelier.'); } };
$('bReset').onclick = () => { const g = { texte: S.texte, mode: S.mode, forme: S.forme, trace: S.trace, contour: S.contour, decors: S.decors, mesPolices: S.mesPolices, catalogue: S.catalogue, v: 3 }; repartir(g); dire('Réglages d\'origine rétablis. Vos dessins sont conservés.'); };
async function repartir(d) { const mp = S.mesPolices; S = structuredClone(DEFAUT); charger(d); S.mesPolices = [...S.mesPolices, ...mp.filter(p => !S.mesPolices.some(q => q.id === p.id))]; for (const k in polices) delete polices[k]; await lithoCharger(); await chargerCatalogue([...S.catalogue, S.police]); image = null; histo = []; recadrer = true; tuilesPolices(); afficher(); demander(); memoriser(); }

/* ---------- Vue 3D ---------- */
const rendu = new THREE.WebGLRenderer({ canvas: $('vue3d'), antialias: true, alpha: true }), sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 1, 1, 8000);
rendu.setPixelRatio(Math.min(2, devicePixelRatio)); rendu.outputEncoding = THREE.sRGBEncoding;
const orb = new THREE.OrbitControls(cam, $('vue3d')), amb = new THREE.HemisphereLight(0xffffff, 0xc08090, .75), sol = new THREE.DirectionalLight(0xffffff, .75), groupe = new THREE.Group();
sol.position.set(-.5, .9, 1); cam.add(new THREE.PointLight(0xffffff, .15)); sc.add(amb, sol, cam, groupe);
let taille = 0, halo = null, led = null, texLitho = null;
const lumAvant = new THREE.PointLight(0xffd9a0, 0, 0, 2); sc.add(lumAvant);
/* ---------- Trou de câble posé en 3D ---------- */
let pose3d = false, cible = null, repere = null, prise = null, demande = null, trouReel = null;
const rayon = new THREE.Raycaster(), lampe = cam.children[0];
/** Volume plein et invisible de la boîte : on vise dessus, sans être gêné par les trous déjà percés. */
function volumePlein() {
  const A = p => p.reduce((s, q, i) => { const o = p[(i || p.length) - 1]; return s + o[0] * q[1] - q[0] * o[1]; }, 0), V = p => p.map(q => new THREE.Vector2(...q));
  const pleins = R.contour.filter(p => A(p) > 0).map(p => [p, new THREE.Shape(V(p))]);
  for (const t of R.contour.filter(p => A(p) < 0)) { const h = pleins.filter(([p]) => dansPoly(p, ...t[0])).sort((a, b) => A(a[0]) - A(b[0]))[0]; if (h) h[1].holes.push(new THREE.Path(V(t))); }
  return new THREE.Mesh(new THREE.ExtrudeGeometry(pleins.map(p => p[1]), { depth: S.prof, bevelEnabled: false }), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
}
function viser(e) {
  if (!cible) return null;
  const b = $('vue3d').getBoundingClientRect();
  rayon.setFromCamera(new THREE.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), cam);
  cible.position.copy(groupe.position); cible.updateMatrixWorld();
  const h = rayon.intersectObject(cible)[0]; if (!h) return null;
  const p = h.point.clone().sub(groupe.position), n = h.face.normal;
  return { p, n: n.clone(), face: n.z < -.7 ? 'dos' : n.z > .7 ? 'devant' : 'cote' };
}
function anneau(p, n) {
  if (!repere) { repere = new THREE.Group(); for (const [c, t, o] of [['#36091d', .2, 1], ['#ffe14d', .12, 2]]) { const m = new THREE.Mesh(new THREE.TorusGeometry(1, t, 10, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).convertSRGBToLinear(), depthTest: false, transparent: true })); m.renderOrder = o; repere.add(m); } sc.add(repere); }
  repere.visible = true; repere.position.copy(p).add(groupe.position); repere.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n.clone().normalize()); repere.scale.setScalar(S.cableD / 2 + 1);
}
/** Replace l'anneau sur le trou réellement percé. */
function montrerTrou() {
  if (repere) repere.visible = false; trouReel = null;
  if (!pose3d || !R?.fil || S.cable === 'non') return;
  const f = R.fil;
  if (f.q) anneau(new THREE.Vector3(f.p[0], f.p[1], f.z), new THREE.Vector3(f.p[0] - f.q[0], f.p[1] - f.q[1], 0)); else anneau(new THREE.Vector3(f.p[0], f.p[1], 0), new THREE.Vector3(0, 0, -1));
  trouReel = repere.position.clone();
}
function poserIci(v) {
  if (v.face === 'devant') { dire('Le câble ne peut pas sortir par la façade. Touchez un côté ou le dos.'); montrerTrou(); voir(); return; }
  const t = T(), r = S.cableD / 2;
  S.cables = { ...S.cables, [cleDecor()]: [(v.p.x - t.x) / t.e, -(v.p.y - t.y) / t.e].map(n => Math.round(n * 1000) / 1000) };
  S.cable = 'manuel'; S.cableFace = v.face;
  if (v.face === 'cote') S.cableZ = Math.round(Math.max(0, v.p.z - S.fond - r - .2) * 10) / 10;
  demande = v.p.clone(); afficher(); memoriser(); dire('Perçage…'); clearTimeout(tCalc); tCalc = setTimeout(calculer, 20);
}
function bilanTrou() {
  if (!demande || !R?.fil) { demande = null; return; }
  const f = R.fil, d = demande, e = Math.hypot(f.p[0] - d.x, f.p[1] - d.y), h = f.q ? f.z - d.z : 0; demande = null;
  if (f.q && Math.abs(h - 0) > .6) { S.cableZ = Math.max(0, Math.round((f.z - S.fond - S.cableD / 2 - .2) * 10) / 10); afficher(); memoriser(); }
  dire((f.q ? `Trou percé sur le côté, centre à ${fr(f.z, 1)} mm du dos.` : 'Trou percé au dos.') + (Math.abs(h) > .6 ? ` Je l'ai ${h > 0 ? 'remonté' : 'descendu'} de ${fr(Math.abs(h), 1)} mm pour ${h > 0 ? 'ne pas entamer le fond' : 'ne pas toucher le couvercle'}.` : e > 1 ? ` Je l'ai décalé de ${fr(e, 1)} mm pour qu'il débouche dans le creux.` : ''));
}
function poser3d(on) {
  if (on && plan2d || on && planLed) vue('3d');
  pose3d = on; $('poser').setAttribute('aria-pressed', on); $('aidePose').hidden = !on; $('pied').classList.toggle('pose', on); degager(); $('vue3d').style.cursor = on ? 'crosshair' : '';
  if (on) { $('eclate').value = 0; $('scene').scrollIntoView({ block: 'nearest' }); }
  lampe.intensity = on ? .7 : .15; apparence(); montrerTrou(); voir();
}
/** Pendant la pose, la lampe est recentrée dans la partie libre de l'image, au-dessus des boutons. */
function degager() {
  const w = $('scene').clientWidth, h = $('scene').clientHeight;
  if (pose3d) cam.setViewOffset(w, h, 0, ($('pied').offsetHeight + 10 - 60) / 2, w, h); else cam.clearViewOffset();
}
const VUES = { dessous: [0, -1, .14], dos: [.12, .08, -1], gauche: [-1, .1, .14], droite: [1, .1, .14], dessus: [0, 1, .14], face: [.32, .2, .93] };
function orienter(v) {
  const s = R?.stats; if (!s) return; const t = Math.tan(cam.fov * Math.PI / 360), d = Math.max(s.h / 2 / t, largeurVue() / 2 / t / cam.aspect) * 1.32 + S.prof, u = new THREE.Vector3(...VUES[v]).normalize();
  orb.target.set(0, 0, S.prof / 2); cam.position.copy(orb.target).addScaledVector(u, d); orb.update(); voir();
}
$('aidePose').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.vue) orienter(b.dataset.vue); else poser3d(false); });
$('poser').onclick = () => poser3d(!pose3d);
$('vue3d').addEventListener('pointerdown', e => {
  if (!pose3d || e.button) { prise = null; return; }
  const v = viser(e); prise = { x: e.clientX, y: e.clientY, bouge: false, tire: false };
  // Saisir le trou existant le fait glisser ; partout ailleurs, glisser fait tourner la lampe.
  if (v && trouReel && v.p.clone().add(groupe.position).distanceTo(trouReel) < S.cableD / 2 + 5) { prise.tire = true; $('vue3d').setPointerCapture(e.pointerId); e.stopImmediatePropagation(); }
}, true);
$('vue3d').addEventListener('pointermove', e => {
  if (!pose3d) return;
  if (prise && Math.hypot(e.clientX - prise.x, e.clientY - prise.y) > 5) prise.bouge = true;
  if (prise && !prise.tire) return;
  if (!prise && e.pointerType !== 'mouse') return;
  const v = viser(e); if (v && v.face !== 'devant') { anneau(v.p, v.n); prise && (prise.v = v); } else if (!prise) montrerTrou();
  voir();
});
$('vue3d').addEventListener('pointerup', e => {
  const p = prise; prise = null; if (!pose3d || !p) return;
  if (p.tire ? !p.bouge : p.bouge) return;
  const v = p.tire ? p.v : viser(e); if (v) poserIci(v);
});
$('vue3d').addEventListener('pointercancel', () => { prise = null; montrerTrou(); voir(); });
$('vue3d').addEventListener('pointerleave', () => { if (pose3d && !prise) { montrerTrou(); voir(); } });

const voir = () => { if (!$('vue3d').hidden) rendu.render(sc, cam); };
orb.addEventListener('change', voir);
/** Largeur affichée : la lampe, plus le boîtier de l'ESP32 posé à sa droite. */
const largeurVue = () => { const p = R.pieces.find(p => p.genre === 'boitier'); return R.stats.l + (p ? 12 + p.dim[0] : 0); };
function cadrer() {
  const s = R?.stats; if (!s) return;
  const t = Math.tan(cam.fov * Math.PI / 360), d = Math.max(s.h / 2 / t, largeurVue() / 2 / t / cam.aspect) * 1.32 + S.prof;
  cam.position.set(d * .32, d * .2, d * .93); orb.target.set(0, -s.h * .04, S.prof / 2); orb.update(); voir();
}
function scene3d() {
  for (const m of [...groupe.children]) { groupe.remove(m); m.geometry.dispose(); m.material.map?.dispose(); m.material.dispose(); }
  halo = led = null; texLitho?.dispose(); texLitho = null;
  if (!R.stats) { voir(); return; }
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const p of R.contour) for (const [x, y] of p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  groupe.position.set(-(x0 + x0 + largeurVue()) / 2, -(y0 + y1) / 2, 0);
  for (const p of R.pieces) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p.apercu, 3)); g.computeVertexNormals();
    if (p.genre === 'couvercle') g.setAttribute('color', new THREE.BufferAttribute(ombres(p.apercu), 3));
    if (p.genre === 'couvercle' && R.litho) { const a = p.apercu, uv = new Float32Array(a.length / 3 * 2); for (let i = 0, j = 0; i < a.length; i += 3, j += 2) { uv[j] = (a[i] - x0) / (x1 - x0); uv[j + 1] = (a[i + 1] - y0) / (y1 - y0); } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); }
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ roughness: .62, metalness: 0, vertexColors: p.genre === 'couvercle' })); m.userData = p; groupe.add(m);
  }
  if (R.ruban) {
    const P = R.ruban.pts, v = [], z0 = R.ruban.z + .4, t = S.pose === 'tranche';
    const bord = i => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, x = -(b[1] - a[1]) / l * S.ruban / 2, y = (b[0] - a[0]) / l * S.ruban / 2; return t ? [[...P[i], z0], [...P[i], z0 + S.ruban]] : [[P[i][0] - x, P[i][1] - y, z0], [P[i][0] + x, P[i][1] + y, z0]]; };
    for (let i = 1; i < P.length; i++) { const [a, b] = bord(i - 1), [c, d] = bord(i); v.push(...a, ...c, ...b, ...b, ...c, ...d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v), 3));
    led = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); groupe.add(led);
  }
  if (R.esp) {
    // La carte, telle qu'elle se pose : circuit, prise USB et antenne
    const q = R.esp, debout = q.mode === 'debout', L = S.espL, W = S.espW, h = S.espPcb;
    for (const [c, x, y, z, l, w, e] of [['#23262b', 0, 0, 0, L, W, h], ['#c9ced6', L / 2 - 2.4, 0, h, 7.4, 9, 3.2], ['#3b4048', -1.5, 0, h, 5, 5, .9], ['#e0312b', -L / 2 + 1.6, 0, h, 1.8, 6, 1]]) {
      const g = new THREE.BoxGeometry(l, w, e); g.translate(x, y, z + e / 2);
      if (debout) { g.rotateX(-Math.PI / 2); g.translate(0, -2.35, W / 2 + .3); }
      g.rotateZ(q.a * Math.PI / 180); g.translate(q.x, q.y, q.z);
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: new THREE.Color(c).convertSRGBToLinear(), roughness: .5 })); m.userData = { carte: 1 }; groupe.add(m);
    }
  }
  if (R.litho) {
    // Ce que l'on voit au travers du couvercle allumé : la lumière traverse moins là où il est épais.
    const L = R.litho, k = Math.min(1, 1024 / Math.max(x1 - x0, y1 - y0)), c = document.createElement('canvas'); c.width = Math.ceil((x1 - x0) * k * 2); c.height = Math.ceil((y1 - y0) * k * 2);
    const x = c.getContext('2d'), d = x.createImageData(c.width, c.height);
    for (let j = 0; j < c.height; j++) for (let i = 0; i < c.width; i++) {
      const e = (L.ep(x0 + (i + .5) / c.width * (x1 - x0), y1 - (j + .5) / c.height * (y1 - y0)) - L.min) / (L.max - L.min || 1), t = .05 + .95 * Math.exp(-2.6 * e) * (1 - .08 * e);
      d.data.set([255 * t, 232 * t, 190 * t, 255], 4 * (j * c.width + i));
    }
    x.putImageData(d, 0, 0); texLitho = new THREE.CanvasTexture(c); texLitho.encoding = THREE.sRGBEncoding;
  }
  // Lueur devant la lampe : la lumière sort du couvercle et part vers l'avant
  const W = x1 - x0, H = y1 - y0, b = Math.max(W, H) * .45, k = 420 / (Math.max(W, H) + 2 * b), c = document.createElement('canvas');
  c.width = (W + 2 * b) * k; c.height = (H + 2 * b) * k;
  const x = c.getContext('2d'); x.shadowColor = '#ffe2b0'; x.shadowBlur = b * k * .5; x.shadowOffsetX = 3000; x.beginPath();
  for (const p of R.contour) p.forEach(([u, v], i) => x[i ? 'lineTo' : 'moveTo']((u - x0 + b) * k - 3000, (y1 - v + b) * k));
  x.fill('evenodd'); x.fill('evenodd');
  halo = new THREE.Mesh(new THREE.PlaneGeometry(W + 2 * b, H + 2 * b), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, opacity: .55, blending: THREE.AdditiveBlending }));
  halo.position.set((x0 + x1) / 2, (y0 + y1) / 2, 0); halo.renderOrder = 5; groupe.add(halo);
  if (cible) cible.geometry.dispose(); cible = volumePlein();
  apparence(); montrerTrou();
  const t = Math.hypot(largeurVue(), H); if (Math.abs(t - taille) > taille * .12) { taille = t; cadrer(); } else voir();
}
// Le décor en relief laisse passer moins de lumière, la gravure davantage : on teinte les faces avant selon leur hauteur.
function ombres(t) {
  const c = new Float32Array(t.length).fill(1);
  for (let i = 0; i < t.length; i += 9) { const h = (t[i + 2] + t[i + 5] + t[i + 8]) / 3; if (h > S.couv + .01) c.fill(.42, i, i + 9); else if (S.decor !== 'relief' && S.decor !== 'non' && h < S.couv - .01 && h > .01) c.fill(.62, i, i + 9); }
  return c;
}
function apparence() {
  const on = S.allumee && !pose3d, e = +$('eclate').value / 100;
  // Allumée : la pièce s'assombrit, la boîte n'est éclairée que par la lumière qui sort à l'avant.
  amb.intensity = on ? .22 : .75; sol.intensity = on ? .18 : .8; $('scene').classList.toggle('nuit', on);
  const zc = Math.max(...R?.pieces?.filter(p => p.genre === 'couvercle' || p.genre === 'decor').map(p => p.z + p.dim[2]) || [S.prof]) + e * (S.prof + 15);
  lumAvant.intensity = on ? 1.3 : 0; lumAvant.distance = (taille || 200) * 2.2; lumAvant.position.set(0, 0, zc + (taille || 200) * .35);
  for (const m of groupe.children) {
    if (m === halo) { m.visible = on; m.position.z = zc + .6; continue; }
    if (m === led) { m.visible = e > 0; m.material.color.set(on ? '#ffe14d' : '#fff4d6').convertSRGBToLinear(); continue; }
    if (m.userData.carte) { m.visible = e > 0; continue; }
    const p = m.userData, fixe = p.genre === 'boite' || p.genre === 'boitier' || p.genre === 'capot', c = { boitier: S.cBoite, capot: S.cBoite, boite: S.cBoite, couvercle: S.cCouv, decor: S.cDecor }[p.genre];
    m.material.color.set(c).convertSRGBToLinear(); m.position.z = p.z + (p.genre === 'boite' || p.genre === 'boitier' ? 0 : e * (S.prof + 15));
    if (!fixe && (m.material.isMeshBasicMaterial || false) !== on) {       // éclairé par l'intérieur : couleur franche, sans ombrage
      m.material.dispose(); m.material = new THREE[on ? 'MeshBasicMaterial' : 'MeshStandardMaterial']({ vertexColors: p.genre === 'couvercle' && !texLitho, ...(on ? {} : { roughness: .62, metalness: 0 }) });
    }
    if (p.genre === 'couvercle' && on && m.material.map !== texLitho) { m.material.map = texLitho; m.material.vertexColors = !texLitho; m.material.needsUpdate = true; }
    m.material.color.set(p.genre === 'couvercle' && on && texLitho ? '#ffffff' : c).convertSRGBToLinear();
  }
  voir();
}
$('eclate').oninput = apparence;
$('allumer').onclick = () => { S.allumee = !S.allumee; afficher(); apparence(); memoriser(); };
for (const k of ['cBoite', 'cCouv', 'cDecor']) $(k).oninput = e => { S[k] = e.target.value; apparence(); plan(); memoriser(); };
const ro = new ResizeObserver(() => { const w = $('scene').clientWidth, h = $('scene').clientHeight; if (!w || !h) return; rendu.setSize(w, h, false); const a = cam.aspect; cam.aspect = w / h; degager(); cam.updateProjectionMatrix(); if (Math.abs(a - cam.aspect) > .02) cadrer(); else voir(); recadrer = true; plan(); });
ro.observe($('scene'));

/* ---------- Plan de dessin ---------- */
let plan2d = false, planLed = false, recadrer = true, outil = 'crayon', couche = 'decor', plein = false, miroir = false, histo = [], refaire = [], cours = null, glisse = false, deplace = null, cadre = [0, 0, 100, 100];
const photo = () => JSON.stringify([cleDecor(), S.decors[cleDecor()] || null, S.contour, S.trace]);
function restaurer(t) { const [k, d, c, r] = JSON.parse(t); if (d) S.decors[k] = d; else delete S.decors[k]; S.contour = c; S.trace = r; plan(); demander(); memoriser(); }
function outilsHtml() {
  const b = (v, n) => `<button data-o="${v}" aria-pressed="${outil === v}">${n}</button>`;
  $('outils').innerHTML = (outil === 'image' ? '<p>Faites glisser l\'image ; la molette ou le curseur Zoom l\'agrandissent.</p>' : '') + (outil === 'cable' ? '<p>Touchez ou glissez à l\'endroit où le câble doit sortir.</p>' : '') + (S.mode === 'dessin' ? `<label>Je dessine <select id="couche"><option value="plus">le contour (ajouter)</option><option value="moins">le contour (retirer)</option><option value="decor">le décor</option></select></label>` : '')
    + b('crayon', 'Crayon') + b('ligne', 'Ligne') + b('rond', 'Rond') + b('rect', 'Rectangle') + b('gomme', 'Gomme') + b('cable', 'Câble') + (S.litho && S.lithoImg ? b('image', 'Déplacer l\'image') : '')
    + `<label><input type="checkbox" id="plein" ${plein ? 'checked' : ''} ${couche !== 'decor' && S.mode === 'dessin' ? 'disabled checked' : ''}>Rempli</label><label><input type="checkbox" id="miroir" ${miroir ? 'checked' : ''}>Symétrie</label>`
    + `<button data-a="annuler" ${histo.length ? '' : 'disabled'}>Annuler</button><button data-a="refaire" ${refaire.length ? '' : 'disabled'}>Rétablir</button><button data-a="effacer">Tout effacer</button>`
    + (S.mode === 'forme' && S.decors[S.forme] ? '<button data-a="origine">Décor d\'origine</button>' : '');
  if ($('couche')) $('couche').value = couche;
}
$('outils').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.o) { outil = b.dataset.o; plan(); }
  const a = b.dataset.a;
  if (a === 'annuler' && histo.length) { refaire.push(photo()); restaurer(histo.pop()); }
  if (a === 'refaire' && refaire.length) { histo.push(photo()); restaurer(refaire.pop()); }
  if (a === 'effacer') { avant(); if (S.mode === 'dessin' && couche !== 'decor') { S.contour = []; S.trace = null; image = null; recadrer = true; afficher(); } else S.decors[cleDecor()] = []; apres(); }
  if (a === 'origine') { avant(); delete S.decors[S.forme]; apres(); }
  outilsHtml();
});
$('outils').addEventListener('change', e => { if (e.target.id === 'couche') couche = e.target.value; if (e.target.id === 'plein') plein = e.target.checked; if (e.target.id === 'miroir') miroir = e.target.checked; outilsHtml(); plan(); });
const avant = () => { histo.push(photo()); if (histo.length > 60) histo.shift(); refaire = []; };
const apres = () => { plan(); demander(); memoriser(); outilsHtml(); };

const T = () => R?.T || { e: S.haut / 100, x: 0, y: 0 };
const surContour = () => S.mode === 'dessin' && couche !== 'decor';
const chemin = (pp, f = p => p) => pp.map(p => 'M' + p.map(q => { const [x, y] = f(q); return x.toFixed(2) + ' ' + y.toFixed(2); }).join('L') + 'Z').join('');
/** Image de la lithophanie, à sa place sur le plan. Reprend la mise à l'échelle du moteur. */
function placeLitho() {
  if (!S.litho || !lithoBase || !R?.contour) return null;
  let a = [1e9, 1e9, -1e9, -1e9]; for (const [x, y] of R.contour.flat()) a = [Math.min(a[0], x), Math.min(a[1], y), Math.max(a[2], x), Math.max(a[3], y)];
  const W = a[2] - a[0], H = a[3] - a[1], r = S.lithoRot * Math.PI / 180, co = Math.cos(r), si = Math.sin(r), L = lithoBase;
  const px = Math.max((Math.abs(W * co) + Math.abs(H * si)) / L.w, (Math.abs(W * si) + Math.abs(H * co)) / L.h) / (S.lithoZoom / 100);
  return { cx: (a[0] + a[2]) / 2 + S.lithoX, cy: (a[1] + a[3]) / 2 + S.lithoY, px };
}
function imageLitho(u, mm, C) {
  const p = placeLitho(); if (!p) return '';
  const [x, y] = u([p.cx, p.cy]), L = lithoBase, f = S.lithoInv ? 'invert(1) ' : '';
  return `<clipPath id="decoupe"><path d="${chemin(C)}" clip-rule="evenodd"/></clipPath><g clip-path="url(#decoupe)"><image id="imgLitho" href="${S.lithoImg}" x="${-L.w / 2}" y="${-L.h / 2}" width="${L.w}" height="${L.h}" transform="translate(${x} ${y}) rotate(${S.lithoRot}) scale(${p.px * mm})" opacity=".85" style="filter:${f}grayscale(1) brightness(${1 + S.lithoLum / 100}) contrast(${S.lithoCont / 100})" preserveAspectRatio="none"/></g>`;
}
function plan() {
  const v = $('vue2d'); if (planLed) { dessinLed(); return; } if (!plan2d) return;
  const t = T(), u = ([x, y]) => [(x - t.x) / t.e, -(y - t.y) / t.e];
  const C = R?.contour ? R.contour.map(p => p.map(u)) : [];
  if (recadrer && !cours) {
    const q = C.flat(); let a = [0, 0, 100, 100];
    if (q.length) { a = [1e9, 1e9, -1e9, -1e9]; for (const [x, y] of q) { a[0] = Math.min(a[0], x); a[1] = Math.min(a[1], y); a[2] = Math.max(a[2], x); a[3] = Math.max(a[3], y); } }
    if (S.mode === 'dessin' && !S.trace) a = [Math.min(0, a[0]), Math.min(0, a[1]), Math.max(100, a[2]), Math.max(100, a[3])];
    cadre = a;
  }
  const W = v.clientWidth || 600, H = v.clientHeight || 400, ht = 66, bas = $('outils').offsetHeight + 22, l = cadre[2] - cadre[0], h = cadre[3] - cadre[1];
  const k = Math.min((W - 40) / l, Math.max(60, H - ht - bas) / h), vx = cadre[0] - (W / k - l) / 2, vy = cadre[1] - ht / k - (Math.max(60, H - ht - bas) / k - h) / 2;
  v.setAttribute('viewBox', `${vx} ${vy} ${W / k} ${H / k}`);
  const mm = 1 / t.e, ln = s => `<path d="M${s.p.map(p => p.map(n => n.toFixed(2)).join(' ')).join('L')}" fill="none" stroke="currentColor" stroke-width="${(s.w || S.trait) * mm}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const tr = s => s.g ? `<path d="${chemin(s.g)}" fill="currentColor" fill-rule="evenodd"/>` : s.f ? `<path d="${chemin([s.p])}" fill="currentColor"/>` : ln(s);
  const ax = (cadre[0] + cadre[2]) / 2, libre = S.mode === 'dessin' && !S.trace;
  v.innerHTML = (libre ? `<rect x="0" y="0" width="100" height="100" rx="2" fill="#fff" fill-opacity=".08" stroke="#fff" stroke-opacity=".5" stroke-dasharray="2 2" stroke-width=".4"/>` : '')
    + `<path d="${chemin(C)}" fill-rule="evenodd" fill="${S.cCouv}" stroke="${S.cBoite}" stroke-width="${S.paroi * mm}"/>`
    + imageLitho(u, mm, C)
    + `<g color="${S.decor === 'couleur' ? S.cDecor : '#36091d'}">${decor().map(tr).join('')}</g>`
    + (R?.delim?.length && S.delim !== 'non' ? `<path d="${chemin(R.delim.map(p => p.map(u)))}" fill-rule="evenodd" fill="${S.delim === 'cloison' ? S.cBoite : S.decor === 'couleur' ? S.cDecor : '#36091d'}"/>` : '')
    + (R?.ponts?.length ? `<path d="${chemin(R.ponts.map(p => p.map(u)))}" fill="${S.cBoite}"/>` : '')
    + marque(mm, u)
    + (miroir ? `<path d="M${ax} ${cadre[1] - 5}V${cadre[3] + 5}" stroke="#ffe14d" stroke-width=".5" stroke-dasharray="2 1.5"/>` : '')
    + `<g id="cours" color="${surContour() ? (couche === 'plus' ? '#ffe14d' : '#36091d') : '#c4164f'}"></g>`;
}
/** Repère du trou de câble : jaune, avec un cerne sombre pour rester lisible partout. */
function marque(mm, u) {
  if (!R?.fil || S.cable === 'non') return '';
  const d = S.cableD * mm, p = u(R.fil.p), g = (c, w) => { if (!R.fil.q) return `<circle cx="${p[0]}" cy="${p[1]}" r="${d / 2 + w * mm}" fill="${c}"/>`; const q = u(R.fil.q), l = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, k = 6 * mm / l; return `<path d="M${q[0]} ${q[1]}L${p[0] + (p[0] - q[0]) * k} ${p[1] + (p[1] - q[1]) * k}" stroke="${c}" stroke-width="${d + 2 * w * mm}"/>`; };
  return `<g id="marque">${g('#36091d', 1)}${g('#ffe14d', 0)}</g>`;
}
function placer() { outil = 'cable'; miroir = false; vue('2d'); outilsHtml(); plan(); $('scene').scrollIntoView({ block: 'nearest' }); }
function poserCable(q) {
  S.cables = { ...S.cables, [cleDecor()]: q.map(n => Math.round(n * 100) / 100) };
  if (S.cable !== 'manuel') { S.cableFace = S.cable === 'arriere' ? 'dos' : 'cote'; S.cable = 'manuel'; afficher(); }
  demander(); memoriser();
}
const pos = e => { const v = $('vue2d'), p = new DOMPoint(e.clientX, e.clientY).matrixTransform(v.getScreenCTM().inverse()); return [p.x, p.y]; };
function tracer(a, b) {
  if (outil === 'ligne') return [a, b];
  if (outil === 'rect') return [a, [b[0], a[1]], b, [a[0], b[1]], a];
  const r = Math.hypot(b[0] - a[0], b[1] - a[1]); return Array.from({ length: 49 }, (_, i) => [a[0] + r * Math.cos(i * Math.PI / 24), a[1] + r * Math.sin(i * Math.PI / 24)]);
}
function lisse(p) {
  for (let k = 0; k < 2; k++) p = p.map((q, i) => i && i < p.length - 1 ? [(p[i - 1][0] + 2 * q[0] + p[i + 1][0]) / 4, (p[i - 1][1] + 2 * q[1] + p[i + 1][1]) / 4] : q);
  const g = (a, b) => { let m = 0, k = 0; const dx = p[b][0] - p[a][0], dy = p[b][1] - p[a][1], l = Math.hypot(dx, dy); for (let i = a + 1; i < b; i++) { const d = l > 1e-6 ? Math.abs((p[i][0] - p[a][0]) * dy - (p[i][1] - p[a][1]) * dx) / l : Math.hypot(p[i][0] - p[a][0], p[i][1] - p[a][1]); if (d > m) { m = d; k = i; } } return m > .12 ? [...g(a, k), ...g(k, b).slice(1)] : [p[a], p[b]]; };
  return p.length > 2 ? g(0, p.length - 1) : p;
}
const dansPoly = (p, x, y) => { let r = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) r = !r; return r; };
function distance(p, [x, y]) { let m = 1e9; for (let i = 1; i < p.length; i++) { const dx = p[i][0] - p[i - 1][0], dy = p[i][1] - p[i - 1][1], l = dx * dx + dy * dy || 1e-9, t = Math.max(0, Math.min(1, ((x - p[i - 1][0]) * dx + (y - p[i - 1][1]) * dy) / l)); m = Math.min(m, Math.hypot(x - p[i - 1][0] - t * dx, y - p[i - 1][1] - t * dy)); } return m; }
function gommer(q) {
  const tol = Math.max(1.5, S.trait / T().e), touche = p => distance(p, q) < tol;
  if (surContour()) { for (let i = S.contour.length - 1; i >= 0; i--) if (touche(S.contour[i].p) || dansPoly(S.contour[i].p, ...q)) { avant(); S.contour = S.contour.filter((_, j) => j !== i); apres(); return; } return; }
  const d = decor();
  for (let i = d.length - 1; i >= 0; i--) {
    const t = d[i];
    if (t.g) { // zones issues d'une image : on retire la zone extérieure touchée et ses trous
      const k = t.g.findIndex(p => touche([...p, p[0]]) || (dansPoly(p, ...q) && t.g.filter(o => dansPoly(o, ...q)).length % 2));
      if (k < 0) continue;
      const ext = t.g.filter(p => dansPoly(p, ...t.g[k][0]) || p === t.g[k]).sort((a, b) => b.length - a.length)[0];
      avant(); const g = t.g.filter(p => p !== ext && !dansPoly(ext, ...p[0])); const n = d.slice(); if (g.length) n[i] = { g }; else n.splice(i, 1); S.decors[cleDecor()] = n; apres(); return;
    }
    if (touche(t.p) || (t.f && dansPoly(t.p, ...q))) { avant(); S.decors[cleDecor()] = d.filter((_, j) => j !== i); apres(); return; }
  }
}
$('vue2d').addEventListener('pointerdown', e => {
  if (e.button || planLed) return; e.preventDefault(); const p = pos(e);
  if (outil === 'gomme') { gommer(p); return; }
  if (outil === 'image') { $('vue2d').setPointerCapture(e.pointerId); deplace = { p, x: S.lithoX, y: S.lithoY }; return; }
  $('vue2d').setPointerCapture(e.pointerId);
  if (outil === 'cable') { glisse = true; poserCable(p); return; }
  cours = { a: p, p: [p] };
});
$('vue2d').addEventListener('pointermove', e => {
  if (deplace) {
    const q = pos(e), t = T(); S.lithoX = Math.round((deplace.x + (q[0] - deplace.p[0]) * t.e) * 2) / 2; S.lithoY = Math.round((deplace.y - (q[1] - deplace.p[1]) * t.e) * 2) / 2;
    const i = $('imgLitho'), p = placeLitho(), [x, y] = [(p.cx - t.x) / t.e, -(p.cy - t.y) / t.e];
    if (i) i.setAttribute('transform', `translate(${x} ${y}) rotate(${S.lithoRot}) scale(${p.px / t.e})`); return;
  }
  if (glisse) { const q = pos(e), m = $('marque'), k = (S.cableD / 2 + 1) / T().e; if (m) m.innerHTML = `<circle cx="${q[0]}" cy="${q[1]}" r="${k}" fill="#ffe14d" stroke="#36091d" stroke-width="${1 / T().e}"/>`; poserCable(q); return; }
  if (!cours) return;
  if (outil === 'crayon') for (const c of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) { const q = pos(c), d = cours.p[cours.p.length - 1]; if (Math.hypot(q[0] - d[0], q[1] - d[1]) > .25) cours.p.push(q); }
  else cours.p = tracer(cours.a, pos(e));
  const f = surContour() || (plein && outil !== 'ligne'), w = surContour() ? 1 : S.trait / T().e, ax = cadre[0] + cadre[2];
  $('cours').innerHTML = [cours.p, ...(miroir ? [cours.p.map(([x, y]) => [ax - x, y])] : [])].map(p => `<path d="M${p.map(q => q.map(n => n.toFixed(2)).join(' ')).join('L')}" fill="${f ? 'currentColor' : 'none'}" fill-opacity=".45" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`).join('');
});
function finir() {
  glisse = false;
  if (deplace) { deplace = null; afficher(); demander(); memoriser(); return; }
  if (!cours) return;
  let p = cours.p; cours = null;
  if (outil === 'crayon') p = lisse(p);
  if (outil !== 'crayon' && distance(p, p[0]) === 1e9) { plan(); return; }
  p = p.map(q => q.map(n => Math.round(n * 100) / 100));
  const ax = cadre[0] + cadre[2], M = q => q.map(([x, y]) => [ax - x, y]);
  if (surContour()) {
    if (p.length < 3) { plan(); dire('Pour le contour, tracez une forme fermée.'); return; }
    avant();
    // Avec la symétrie, un trait ouvert et son reflet forment ensemble un seul contour.
    const joint = miroir && outil === 'crayon' && Math.abs(p[0][0] - ax / 2) < 12 && Math.abs(p[p.length - 1][0] - ax / 2) < 12;
    const l = joint ? [[...p, ...M(p).reverse()]] : miroir ? [p, M(p)] : [p];
    S.contour = [...S.contour, ...l.map(q => ({ p: q, moins: couche === 'moins' }))];
  } else {
    if (p.length === 1) p = [p[0], [p[0][0] + .01, p[0][1]]];
    avant(); const t = q => plein && outil !== 'ligne' && q.length > 2 ? { f: 1, p: q } : { p: q };
    S.decors[cleDecor()] = [...decor(), t(p), ...(miroir ? [t(M(p))] : [])];
    if (S.decor === 'non') { S.decor = 'relief'; afficher(); }
  }
  apres();
}
$('vue2d').addEventListener('pointerup', finir);
$('vue2d').addEventListener('wheel', e => { if (outil !== 'image' || !lithoBase) return; e.preventDefault(); S.lithoZoom = Math.round(Math.min(400, Math.max(30, S.lithoZoom * (e.deltaY < 0 ? 1.06 : 1 / 1.06)))); afficher(); plan(); demander(); memoriser(); }, { passive: false });
$('vue2d').addEventListener('pointercancel', () => { glisse = false; cours = null; plan(); });
addEventListener('keydown', e => { if (plan2d && (e.ctrlKey || e.metaKey) && !/input|select/i.test(e.target.tagName) && /^[zy]$/i.test(e.key)) { e.preventDefault(); $('outils').querySelector(`[data-a="${e.key.toLowerCase() === 'y' || e.shiftKey ? 'refaire' : 'annuler'}"]`).click(); } });

function vuePlan() { if (S.mode !== 'dessin') couche = 'decor'; else if (!S.trace && !S.contour.length) couche = 'plus'; outilsHtml(); }
function vue(v) {
  plan2d = v === '2d'; planLed = v === 'led'; const plat = plan2d || planLed;
  $('vue2d').toggleAttribute('hidden', !plat); $('vue2d').style.cursor = planLed ? 'default' : ''; $('vue3d').hidden = plat; $('pied').hidden = plat; if (plat && pose3d) poser3d(false); $('outils').hidden = !plan2d; $('infoLed').hidden = !planLed;
  $('v2').setAttribute('aria-pressed', plan2d); $('v3').setAttribute('aria-pressed', !plat); $('vl').setAttribute('aria-pressed', planLed);
  if (plan2d) { vuePlan(); recadrer = true; plan(); } else if (planLed) { plan(); $('scene').scrollIntoView({ block: 'nearest' }); } else voir();
}
/* Chemin du ruban : vu de face, boîte ouverte. k = taille d'un millimètre de texte et de flèches. */
function svgLed(k, part, repere) {
  const n = ([x, y]) => [x, -y], L = R.ruban, P = L.pts.map(n), pas = 34 * k, marq = []; let s = 0, ici = P[0], fait = [P[0]], prochain = pas / 2, dm = 100;
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), en = d => [a[0] + (b[0] - a[0]) * (d - s) / l, a[1] + (b[1] - a[1]) * (d - s) / l], ang = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
    while (prochain <= s + l) { const q = en(prochain); marq.push(`<path d="M-1.5 -2.2L2.6 0L-1.5 2.2Z" transform="translate(${q[0].toFixed(2)} ${q[1].toFixed(2)}) rotate(${ang.toFixed(1)}) scale(${k * 1.5})" fill="#36091d"/>`); prochain += pas; }
    if (repere) while (dm <= s + l) { const q = en(dm); marq.push(`<circle cx="${q[0].toFixed(2)}" cy="${q[1].toFixed(2)}" r="1.1" fill="#fff" stroke="#36091d" stroke-width=".4"/><text x="${(q[0] + 2).toFixed(2)}" y="${(q[1] - 1.5).toFixed(2)}" font-size="4">${dm / 10}</text>`); dm += 100; }
    const but = L.longueur * part; if (s < but) { if (s + l <= but) { fait.push(b); ici = b; } else { ici = en(but); fait.push(ici); } }
    s += l;
  }
  const t = p => 'M' + p.map(q => q.map(v => v.toFixed(2)).join(' ')).join('L'), e = Math.max(S.rubanEp, 1.6 * k), bulle = (q, c, txt) => { const g = Math.max(4.4, txt.length * 2.6) * k; return `<g transform="translate(${q[0].toFixed(2)} ${q[1].toFixed(2)})"><rect x="${-g - k}" y="${-3.6 * k}" width="${2 * g + 2 * k}" height="${7.2 * k}" rx="${3.6 * k}" fill="${c}" stroke="#36091d" stroke-width="${.6 * k}"/><text text-anchor="middle" y="${1.8 * k}" font-size="${5 * k}" font-weight="700" fill="#36091d">${txt}</text></g>`; };
  let fil = '';
  if (R.fil && S.cable !== 'non') { const p = n(R.fil.p), q = R.fil.q ? n(R.fil.q) : p, l = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, u = [p[0] + (p[0] - q[0]) / l * 7, p[1] + (p[1] - q[1]) / l * 7]; fil = `<path d="M${P[0]}L${q}${R.fil.q ? 'L' + u : ''}" fill="none" stroke="#e0218a" stroke-width="${Math.min(S.cableD, 4)}" stroke-dasharray="3 1.5"/>${R.fil.q ? '' : `<circle cx="${p[0]}" cy="${p[1]}" r="${S.cableD / 2}" fill="#e0218a"/>`}`; }
  return `<path d="${chemin(R.contour, n)}" fill-rule="evenodd" fill="${S.cBoite}"/><path d="${chemin(R.cavite, n)}" fill-rule="evenodd" fill="#fff"/>${R.passages.map(g => `<path d="${chemin(g, n)}" fill="#ffc9d6"/>`).join('')}${R.esp?.sol ? `<path d="${chemin(R.esp.sol, n)}" fill="#23262b"/><text x="${R.esp.x}" y="${-R.esp.y}" transform="rotate(${-(((R.esp.a + 90) % 180 + 180) % 180 - 90)} ${R.esp.x} ${-R.esp.y})" text-anchor="middle" dominant-baseline="central" font-size="5" font-weight="700" fill="#fff">ESP32</text>` : ''}${fil}`
    + `<path d="${t(P)}" fill="none" stroke="#e7c9cf" stroke-width="${e}" stroke-linejoin="round"/><path d="${t(fait)}" fill="none" stroke="#ffc400" stroke-width="${e}" stroke-linejoin="round"/>${marq.join('')}${bulle(P[0], '#9be7a8', 'Début')}${part >= 1 ? bulle(P[P.length - 1], '#ffb3a1', 'Fin') : `<circle cx="${ici[0]}" cy="${ici[1]}" r="${3 * k}" fill="#e0218a" stroke="#fff" stroke-width="${k * .8}"/>`}`;
}
function bornesLed() { let a = [1e9, 1e9, -1e9, -1e9]; for (const [x, y] of R.contour.flat()) a = [Math.min(a[0], x), Math.min(a[1], -y), Math.max(a[2], x), Math.max(a[3], -y)]; return a; }
function dessinLed() {
  const v = $('vue2d');
  if (!R?.ruban) { v.innerHTML = ''; $('txtLed').textContent = 'Pas encore de chemin : créez d\'abord une lampe.'; return; }
  const a = bornesLed(), W = v.clientWidth || 600, H = v.clientHeight || 400, bas = $('infoLed').offsetHeight + 20, l = a[2] - a[0], h = a[3] - a[1] + 8, k = Math.min((W - 36) / l, Math.max(60, H - 66 - bas) / h), part = $('suivi').value / 1000;
  v.setAttribute('viewBox', `${a[0] - (W / k - l) / 2} ${a[1] - 66 / k - (Math.max(60, H - 66 - bas) / k - h) / 2} ${W / k} ${H / k}`);
  v.innerHTML = svgLed(Math.min(1, 2.6 / k), part, false);
  const L = R.ruban;
  $('txtLed').textContent = (part < 1 ? `Vous êtes à ${fr(L.longueur * part / 10)} cm sur ${fr(L.longueur / 10)}. ` : `Ruban d'un seul tenant : environ ${fr(L.longueur / 10)} cm. `)
    + (S.pose === 'tranche' ? 'Ruban debout : un ruban ordinaire suit toutes les courbes.' : `Ruban à plat : ${L.plis} changements de direction. Prenez un ruban en zigzag (type S), ou coupez et soudez à chaque angle.`);
}
$('suivi').oninput = dessinLed;
$('planPose').onclick = () => {
  if (!R?.ruban) return; const a = bornesLed(), m = 14, w = a[2] - a[0] + 2 * m, h = a[3] - a[1] + 2 * m + 8;
  const t = `<svg xmlns="http://www.w3.org/2000/svg" width="${w.toFixed(1)}mm" height="${h.toFixed(1)}mm" viewBox="${(a[0] - m).toFixed(1)} ${(a[1] - m - 8).toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}" font-family="Arial,sans-serif"><rect x="-9999" y="-9999" width="19999" height="19999" fill="#fff"/><text x="${a[0]}" y="${a[1] - 11}" font-size="5">${ech(S.mode === 'texte' ? S.texte : base())} : ruban LED ${fr(R.ruban.longueur / 10)} cm, échelle 1:1, repères en cm</text>${svgLed(.7, 1, true)}</svg>`;
  dl ? enregistrer(`plan-ruban_${base()}.svg`, t) : dire('Enregistrement indisponible dans cet affichage.');
};
$('v3').onclick = () => vue('3d'); $('v2').onclick = () => vue('2d'); $('vl').onclick = () => vue('led');

/* ---------- Démarrage ---------- */
async function lancer(d) {
  charger(d); await lithoCharger(); await chargerCatalogue([...S.catalogue, S.police]); tuilesPolices(); afficher();
  try { await demarrer(); } catch (e) { console.error(e); $('attente').textContent = 'Le moteur 3D n\'a pas pu démarrer dans ce navigateur. Essayez une version récente de Firefox, Edge ou Chrome.'; return; }
  $('attente').hidden = true; pret = true; calculer(); cadrer();
  if (S.mode === 'dessin' && !R.pieces.length) vue('2d');
}
if (etatPage?.ready) etatPage.ready(lancer); else lancer(etatPage?.data);
(async () => {
  dl = window.claude?.use ? await window.claude.use('downloads') : { save: async ({ filename, data }) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data])); a.download = filename; a.click(); } };
  if (R) resultats();
  if (!dl) dire('Le téléchargement n\'est pas disponible dans cet affichage : ouvrez la page dans Claude, sur ordinateur.');
})();
