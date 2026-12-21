'use strict';
const $ = s => document.querySelector(s);
let repliques = [];
const distribution = {};

const PERSOS = [
 {
  "id": "heros",
  "nom": "Raïto",
  "categorie": "Héros masculins",
  "genre": "m",
  "ton": 1.08,
  "vitesse": 1.05,
  "description": "Héros ninja énergique"
 },
 {
  "id": "heros_calme",
  "nom": "Kaïden",
  "categorie": "Héros masculins",
  "genre": "m",
  "ton": 0.96,
  "vitesse": 0.95,
  "description": "Héros posé et froid"
 },
 {
  "id": "heroine",
  "nom": "Aïna",
  "categorie": "Héroïnes",
  "genre": "f",
  "ton": 1.06,
  "vitesse": 1.04,
  "description": "Héroïne vive"
 },
 {
  "id": "heroine_sage",
  "nom": "Sélia",
  "categorie": "Héroïnes",
  "genre": "f",
  "ton": 0.95,
  "vitesse": 0.94,
  "description": "Héroïne réfléchie"
 },
 {
  "id": "enfant",
  "nom": "Momo",
  "categorie": "Enfants",
  "genre": "f",
  "ton": 1.35,
  "vitesse": 1.05,
  "description": "Enfant curieux"
 },
 {
  "id": "ado",
  "nom": "Yanis",
  "categorie": "Adolescents",
  "genre": "m",
  "ton": 1.18,
  "vitesse": 1.06,
  "description": "Adolescent impulsif"
 },
 {
  "id": "mechant",
  "nom": "Zorvan",
  "categorie": "Méchants",
  "genre": "m",
  "ton": 0.78,
  "vitesse": 0.9,
  "description": "Seigneur des ombres",
  "echo": true
 },
 {
  "id": "mechante",
  "nom": "Nyxa",
  "categorie": "Méchants",
  "genre": "f",
  "ton": 0.86,
  "vitesse": 0.92,
  "description": "Sorcière calculatrice",
  "echo": true
 },
 {
  "id": "guerrier",
  "nom": "Goran",
  "categorie": "Guerriers",
  "genre": "m",
  "ton": 0.84,
  "vitesse": 1.0,
  "description": "Combattant puissant",
  "grave": true
 },
 {
  "id": "narrateur",
  "nom": "Maître Ilyas",
  "categorie": "Narrateurs",
  "genre": "m",
  "ton": 0.92,
  "vitesse": 0.92,
  "description": "Narrateur grave"
 },
 {
  "id": "narratrice",
  "nom": "Dame Awa",
  "categorie": "Narrateurs",
  "genre": "f",
  "ton": 0.97,
  "vitesse": 0.93,
  "description": "Narratrice de légendes"
 }
];
const EMOTIONS = {
  neutre: {nom: 'Neutre', v: 1, t: 1},
  colere: {nom: 'Colère', v: 1.10, t: .95, comp: 2},
  joie: {nom: 'Joie', v: 1.10, t: 1.08, vib: .015},
  tristesse: {nom: 'Tristesse', v: .82, t: .93, bas: 4500, gain: .6},
  peur: {nom: 'Peur', v: 1.15, t: 1.10, trem: .45, vib: .03},
  determination: {nom: 'Détermination', v: .95, t: .97, comp: 1.4},
  surprise: {nom: 'Surprise', v: 1.08, t: 1.15},
  chuchotement: {nom: 'Chuchotement', v: .90, t: 1, souffle: true, gain: .55},
  cri: {nom: 'Cri', v: 1.05, t: 1.15, comp: 3.5, haut: 180, gain: 1},
};
const cle = s => s.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const limite = (v, a, b) => Math.min(b, Math.max(a, v));

function lireScript(texte) {
  const res = [];
  texte.split('\n').forEach((ligne, n) => {
    if (!ligne.trim()) return;
    const m = ligne.match(/^\s*([^:\[\]]{1,40}?)\s*(?:\[([^\]]*)\])?\s*:\s*(.+?)\s*$/);
    if (!m) throw new Error(`Ligne ${n + 1} invalide. Format : NOM [émotion]: réplique`);
    const emotion = cle(m[2] || 'neutre');
    if (!Object.hasOwn(EMOTIONS, emotion)) throw new Error(`Ligne ${n + 1} : émotion inconnue.`);
    res.push({nom: m[1], emotion, texte: m[3]});
  });
  if (!res.length) throw new Error('Le script est vide.');
  if (res.length > 50) throw new Error('50 répliques maximum.');
  return res;
}

async function generer(texte, idPerso, idEmo, vitesse = 1, ton = 1) {
  texte = texte.trim();
  if (!texte) throw new Error('Écrivez un texte.');
  if (texte.length > 600) throw new Error('600 caractères maximum par réplique.');
  const p = PERSOS.find(x => x.id === idPerso), e = EMOTIONS[idEmo];
  const t = limite(ton * p.ton * e.t, .6, 1.7), v = limite(vitesse * p.vitesse * e.v, .5, 2.5);
  const brut = await TTS.synthese(texte, p.genre, t / v, progres);
  const sr = brut.sr;
  let x = DSP.reechantillonner(brut.pcm, t, e.vib || 0, sr);
  if (e.souffle) x = DSP.chuchoter(x, sr);
  if (p.grave) { const g = DSP.biquad(x, 'bas', 250, .7, sr); x = x.map((s, i) => s + g[i] * .8); }
  if (e.bas) x = DSP.biquad(x, 'bas', e.bas, .7, sr);
  if (e.haut) x = DSP.biquad(x, 'haut', e.haut, .7, sr);
  if (e.trem) x = DSP.tremolo(x, sr, 9, e.trem);
  x = DSP.normaliser(x, 1);
  if (e.comp) x = DSP.compresser(x, e.comp);
  if (p.echo) x = DSP.echo(x, sr, .06, .25);
  return {pcm: DSP.normaliser(x, .9 * (e.gain || 1)), sr};
}

function el(tag, attrs = {}, ...enfants) {
  const e = Object.assign(document.createElement(tag), attrs);
  e.append(...enfants);
  return e;
}
function alerte(msg) {
  const a = $('#alerte');
  a.textContent = msg; a.hidden = false;
  clearTimeout(alerte.t); alerte.t = setTimeout(() => a.hidden = true, 6000);
}
let file = Promise.resolve();
function progres(t) { $('#statut').textContent = t; }
async function occupe(bouton, fn) {
  if (occupe.actif) return alerte('Attendez la fin de la génération en cours.');
  const texte = bouton.textContent;
  occupe.actif = true; bouton.disabled = true; bouton.textContent = 'Traitement en cours…';
  try { await fn(); progres('Studio prêt'); }
  catch (e) { console.error(e); alerte(e.message || String(e)); progres('Erreur'); }
  finally { occupe.actif = false; bouton.disabled = false; bouton.textContent = texte; }
}
function lecteur(audio) {
  // URL "data:" : rien à libérer, le lecteur et le lien restent valides
  const octets = new Uint8Array(DSP.wav(audio.pcm, audio.sr));
  let s = '';
  for (let i = 0; i < octets.length; i += 32768) s += String.fromCharCode(...octets.subarray(i, i + 32768));
  const u = 'data:audio/wav;base64,' + btoa(s);
  return el('div', {}, el('audio', {controls: true, src: u}),
    el('a', {href: u, download: 'manga-voice.wav', textContent: '⬇ Télécharger (WAV)'}));
}
function aller(id) {
  document.querySelectorAll('section').forEach(s => s.hidden = s.id !== id);
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('actif', b.dataset.aller === id));
  window.scrollTo(0, 0);
}
document.querySelectorAll('[data-aller]').forEach(b => b.onclick = () => aller(b.dataset.aller));

const options = (liste, choisi) => liste.map(([v, t]) => el('option', {value: v, textContent: t, selected: v === choisi}));
const listePersos = () => PERSOS.map(p => [p.id, `${p.nom} — ${p.categorie}`]);

function demarrer() {
  $('#nbPerso').textContent = PERSOS.length;
  $('#nbEmo').textContent = Object.keys(EMOTIONS).length - 1;
  $('#statut').textContent = 'Studio prêt';
  $('#perso').replaceChildren(...options(listePersos(), 'heros'));
  $('#emotion').replaceChildren(...options(Object.entries(EMOTIONS).map(([k, v]) => [k, v.nom]), 'neutre'));
  $('#bibliotheque').replaceChildren(...PERSOS.map(p => {
    const b = el('button', {textContent: 'Utiliser cette voix'});
    b.onclick = () => { $('#perso').value = p.id; aller('studio'); };
    return el('div', {className: 'carte'}, el('h2', {textContent: p.nom}),
      el('p', {textContent: `${p.categorie} · ${p.description}`}), b);
  }));
}

$('#vitesse').oninput = e => $('#vVitesse').textContent = Number(e.target.value).toFixed(2);
$('#ton').oninput = e => $('#vTon').textContent = Number(e.target.value).toFixed(2);

$('#btnGenerer').onclick = e => occupe(e.target, async () => {
  const a = await generer($('#texte').value, $('#perso').value, $('#emotion').value,
    Number($('#vitesse').value), Number($('#ton').value));
  $('#resultat').replaceChildren(lecteur(a));
});

$('#fichierScript').onchange = async e => {
  const f = e.target.files[0];
  if (f) $('#script').value = await f.text();
};
$('#btnImporter').onclick = e => occupe(e.target, async () => {
  repliques = lireScript($('#script').value).map(r => ({...r, pause: 0.3, audio: null}));
  const noms = [...new Set(repliques.map(r => r.nom))];
  noms.forEach((n, i) => {
    const connu = PERSOS.find(p => p.nom.toLowerCase() === n.toLowerCase());
    distribution[n] = connu ? connu.id : distribution[n] || PERSOS[i % PERSOS.length].id;
  });
  $('#distribution').replaceChildren(el('div', {className: 'carte'}, el('h2', {textContent: 'Distribution des voix'}),
    ...noms.flatMap(n => {
      const s = el('select', {}, ...options(listePersos(), distribution[n]));
      s.onchange = () => {
        distribution[n] = s.value;
        repliques.filter(r => r.nom === n).forEach(r => r.audio = null);
        dessiner();
      };
      return [el('label', {textContent: n}), s];
    })));
  dessiner();
});

async function genererReplique(r) {
  r.audio = await generer(r.texte, distribution[r.nom], r.emotion);
  r.duree = Math.round(r.audio.pcm.length / r.audio.sr * 100) / 100;
}
function dessiner() {
  $('#actions').hidden = !repliques.length;
  $('#mixage').replaceChildren();
  $('#timeline').replaceChildren(...repliques.map((r, i) => {
    const gen = el('button', {textContent: r.audio ? 'Régénérer' : 'Générer'});
    gen.onclick = () => occupe(gen, async () => { await genererReplique(r); dessiner(); });
    const deplacer = (texte, pas) => {
      const b = el('button', {textContent: texte, disabled: !repliques[i + pas]});
      b.onclick = () => { [repliques[i], repliques[i + pas]] = [repliques[i + pas], repliques[i]]; dessiner(); };
      return b;
    };
    const pause = el('select', {}, ...[0, 0.3, 0.6, 1, 2].map(v =>
      el('option', {value: v, textContent: `Pause avant : ${v} s`, selected: v === r.pause})));
    pause.onchange = () => { r.pause = Number(pause.value); $('#mixage').replaceChildren(); };
    const li = el('li', {className: 'carte'},
      el('h2', {textContent: `${i + 1}. ${r.nom} · ${EMOTIONS[r.emotion].nom}`}),
      el('p', {textContent: r.texte}), pause,
      el('div', {className: 'petits'}, deplacer('↑', -1), deplacer('↓', 1), gen));
    if (r.audio) {
      const barre = el('div', {className: 'barre'});
      barre.style.width = Math.min(100, r.duree * 10) + '%';
      li.append(barre, el('small', {textContent: `${r.duree} s`}), lecteur(r.audio));
    }
    return li;
  }));
}
$('#btnTout').onclick = e => occupe(e.target, async () => {
  for (const r of repliques) if (!r.audio) await genererReplique(r);
  dessiner();
});
$('#btnMixer').onclick = e => occupe(e.target, async () => {
  if (repliques.some(r => !r.audio)) throw new Error("Générez d'abord toutes les répliques.");
  const sr = repliques[0].audio.sr;
  const pcm = DSP.assembler(repliques.map(r => ({pause: r.pause,
    pcm: r.audio.sr === sr ? r.audio.pcm : DSP.reechantillonner(r.audio.pcm, r.audio.sr / sr)})), sr);
  $('#mixage').replaceChildren(el('p', {textContent: `Épisode : ${(pcm.length / sr).toFixed(1)} s`}), lecteur({pcm, sr}));
});
demarrer();
