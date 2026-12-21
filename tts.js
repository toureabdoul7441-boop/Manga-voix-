'use strict';
// Synthèse Piper dans le navigateur (onnxruntime-web + phonémiseur espeak en WebAssembly).
const TTS = (() => {
  const ORT = 'https://cdnjs.cloudflare.com/ajax/libs/onnxruntime-web/1.18.0/';
  const PHON = 'https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/piper_phonemize';
  const HF = 'https://huggingface.co/rhasspy/piper-voices/resolve/main/fr/fr_FR/';
  const VOIX = {
    f: {modele: 'siwis/medium/fr_FR-siwis-medium.onnx', locuteur: null},
    m: {modele: 'upmc/medium/fr_FR-upmc-medium.onnx', locuteur: 'pierre'},
  };
  const sessions = {};

  function script(url) {
    return new Promise((ok, ko) => {
      const s = document.createElement('script');
      s.src = url; s.onload = ok;
      s.onerror = () => { s.remove(); ko(new Error('Téléchargement impossible. Vérifiez Internet.')); };
      document.head.append(s);
    });
  }
  async function fichier(url, progres) {
    let cache = null;
    try { cache = await caches.open('manga-voix-v1'); } catch {}
    const deja = cache && await cache.match(url);
    if (deja) return deja.arrayBuffer();
    const r = await fetch(url);
    if (!r.ok) throw new Error(`Voix introuvable (erreur ${r.status}).`);
    const total = Number(r.headers.get('content-length')) || 0;
    const lecteur = r.body.getReader(), blocs = [];
    let recu = 0;
    for (;;) {
      const {done, value} = await lecteur.read();
      if (done) break;
      blocs.push(value); recu += value.length;
      progres(total ? `Téléchargement de la voix : ${Math.min(99, Math.round(recu / total * 100))} %`
        : `Téléchargement de la voix : ${Math.round(recu / 1e6)} Mo`);
    }
    const blob = new Blob(blocs);
    try { if (cache) await cache.put(url, new Response(blob)); } catch {}
    return blob.arrayBuffer();
  }
  async function session(genre, progres) {
    if (sessions[genre]) return sessions[genre];
    if (!window.ort) await script(ORT + 'ort.min.js');
    ort.env.wasm.wasmPaths = ORT;
    ort.env.wasm.numThreads = 1;
    const url = HF + VOIX[genre].modele;
    const config = JSON.parse(new TextDecoder().decode(await fichier(url + '.json', progres)));
    const modele = await fichier(url, progres);
    progres('Préparation de la voix…');
    return sessions[genre] = {config, onnx: await ort.InferenceSession.create(modele)};
  }
  async function phonemes(texte, langue) {
    if (!window.createPiperPhonemize) await script(PHON + '.js');
    return new Promise(async (ok, ko) => {
      const delai = setTimeout(() => ko(new Error('Le phonémiseur ne répond pas.')), 60000);
      try {
        const m = await createPiperPhonemize({
          print: l => { clearTimeout(delai); ok(JSON.parse(l).phoneme_ids); },
          printErr: l => console.warn(l),
          locateFile: u => u.endsWith('.wasm') ? PHON + '.wasm' : u.endsWith('.data') ? PHON + '.data' : u,
        });
        m.callMain(['-l', langue, '--input', JSON.stringify([{text: texte}]), '--espeak_data', '/espeak-ng-data']);
      } catch (e) { clearTimeout(delai); ko(e); }
    });
  }
  // echelle > 1 : débit plus lent
  async function synthese(texte, genre, echelle, progres) {
    const {config, onnx} = await session(genre, progres);
    progres('Génération en cours…');
    const ids = await phonemes(texte.trim(), config.espeak.voice);
    const i = config.inference, entier = v => BigInt64Array.from(v, BigInt);
    const feeds = {
      input: new ort.Tensor('int64', entier(ids), [1, ids.length]),
      input_lengths: new ort.Tensor('int64', entier([ids.length]), [1]),
      scales: new ort.Tensor('float32', Float32Array.from([i.noise_scale, i.length_scale * echelle, i.noise_w]), [3]),
    };
    const table = config.speaker_id_map || {};
    if (Object.keys(table).length) {
      const id = table[VOIX[genre].locuteur] ?? 0;
      feeds.sid = new ort.Tensor('int64', entier([id]), [1]);
    }
    const {output} = await onnx.run(feeds);
    return {pcm: output.data, sr: config.audio.sample_rate};
  }
  return {synthese};
})();
