'use strict';
// Traitements audio en JavaScript pur (Float32Array mono).
const DSP = (() => {
  function reechantillonner(x, ratio, vibrato = 0, sr = 22050) {
    const y = new Float32Array(Math.max(1, Math.floor(x.length / ratio)));
    let p = 0, n = 0;
    for (; n < y.length && p < x.length - 1; n++) {
      const i = p | 0, f = p - i;
      y[n] = x[i] * (1 - f) + x[i + 1] * f;
      p += ratio * (1 + vibrato * Math.sin(2 * Math.PI * 6 * n / sr));
    }
    return y.subarray(0, n);
  }
  function biquad(x, type, freq, q, sr) {
    const w = 2 * Math.PI * freq / sr, c = Math.cos(w), al = Math.sin(w) / (2 * q);
    const [b0, b1, b2] = type === 'bas' ? [(1 - c) / 2, 1 - c, (1 - c) / 2]
      : type === 'haut' ? [(1 + c) / 2, -(1 + c), (1 + c) / 2] : [al, 0, -al];
    const a0 = 1 + al, a1 = -2 * c, a2 = 1 - al, y = new Float32Array(x.length);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < x.length; i++) {
      const v = (b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
      x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v;
    }
    return y;
  }
  // Chuchotement : la voix est reconstruite avec du souffle, bande par bande.
  function chuchoter(x, sr) {
    const bruit = new Float32Array(x.length);
    for (let i = 0; i < x.length; i++) bruit[i] = Math.random() * 2 - 1;
    const y = new Float32Array(x.length);
    for (let f = 250; f < Math.min(8000, sr * 0.45); f *= 1.35) {
      const v = biquad(x, 'bande', f, 4, sr), b = biquad(bruit, 'bande', f, 4, sr);
      let env = 0;
      const k = 1 - Math.exp(-1 / (0.008 * sr));
      for (let i = 0; i < x.length; i++) { env += k * (Math.abs(v[i]) - env); y[i] += env * b[i] * 4; }
    }
    return y;
  }
  function compresser(x, force) {
    let max = 1e-6;
    for (const v of x) max = Math.max(max, Math.abs(v));
    return x.map(v => Math.sign(v) * Math.pow(Math.abs(v) / max, 1 / force));
  }
  function echo(x, sr, retard, gain) {
    const d = Math.round(retard * sr), y = new Float32Array(x.length + d * 3);
    y.set(x);
    for (let i = d; i < y.length; i++) y[i] += y[i - d] * gain;
    return y;
  }
  function tremolo(x, sr, f, prof) {
    return x.map((v, i) => v * (1 - prof * 0.5 * (1 + Math.sin(2 * Math.PI * f * i / sr))));
  }
  function normaliser(x, niveau) {
    let max = 1e-6;
    for (const v of x) max = Math.max(max, Math.abs(v));
    return x.map(v => v * niveau / max);
  }
  function assembler(morceaux, sr) {
    const silences = morceaux.map(m => Math.round(m.pause * sr));
    const y = new Float32Array(morceaux.reduce((t, m, i) => t + silences[i] + m.pcm.length, 0));
    let p = 0;
    morceaux.forEach((m, i) => { p += silences[i]; y.set(m.pcm, p); p += m.pcm.length; });
    return y;
  }
  function wav(x, sr) {
    const d = new DataView(new ArrayBuffer(44 + x.length * 2));
    const t = (o, s) => [...s].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0)));
    t(0, 'RIFF'); d.setUint32(4, 36 + x.length * 2, true); t(8, 'WAVEfmt ');
    d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
    d.setUint32(24, sr, true); d.setUint32(28, sr * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true);
    t(36, 'data'); d.setUint32(40, x.length * 2, true);
    x.forEach((v, i) => d.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 32767, true));
    return d.buffer;
  }
  return {reechantillonner, biquad, chuchoter, compresser, echo, tremolo, normaliser, assembler, wav};
})();
