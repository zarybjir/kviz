// ---------- zvuky otázek (syntéza přes WebAudio, bez nahrávek) ----------
// Zápis v poli obrázku položky: 'snd:<druh>:<data>'
//   mel[@tempo]:E4 E4 F4 G4:2 R:1 …  – melodie, tón[:doba v dobách], R = pomlka, tempo v BPM (výchozí 110)
//   ch:C4,E4,G4                      – akord (zahraje se najednou, pak rozložený a znovu najednou)
//   iv:C4,G4                         – interval (dva tóny po sobě, pak spolu)
//   morse:SOS                        – morseovka
let ctx = null;
let stopAt = 0;
let nodes = [];

const NOTE = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2, H: 2 };
// 'C#4', 'Bb3', 'E5' → Hz (A4 = 440)
export function freq(n) {
  const m = /^([A-H])([#b]?)(-?\d)$/.exec(n);
  if (!m) throw new Error('tón ' + n);
  const semi = NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (+m[3] - 4) * 12;
  return 440 * 2 ** (semi / 12);
}

const MORSE = {
  A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---', K: '-.-', L: '.-..',
  M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-',
  Y: '-.--', Z: '--..', 1: '.----', 2: '..---', 3: '...--', 4: '....-', 5: '.....', 6: '-....', 7: '--...', 8: '---..', 9: '----.', 0: '-----',
};

// rozpis zvuku na tóny [{ f: Hz, t: začátek s, d: délka s, w: tvar vlny }]; bez DOM (testuje se v Node)
export function score(spec) {
  const m = /^snd:([a-z]+)(?:@(\d+))?:(.+)$/.exec(spec || '');
  if (!m) throw new Error('zvuk ' + spec);
  const [, kind, tempo, data] = m;
  const out = [];
  if (kind === 'mel') {
    const beat = 60 / (+tempo || 110);
    let t = 0;
    for (const tok of data.trim().split(/\s+/)) {
      const [n, d = '1'] = tok.split(':');
      const len = +d * beat;
      if (!(len > 0)) throw new Error('doba ' + tok);
      if (n !== 'R') out.push({ f: freq(n), t, d: len * 0.92, w: 'triangle' });
      t += len;
    }
  } else if (kind === 'ch' || kind === 'iv') {
    const ns = data.split(',').map(freq);
    if (kind === 'ch') {
      ns.forEach((f) => out.push({ f, t: 0, d: 1.2, w: 'triangle' }));
      ns.forEach((f, i) => out.push({ f, t: 1.5 + i * 0.4, d: 0.38, w: 'triangle' }));
      ns.forEach((f) => out.push({ f, t: 1.6 + ns.length * 0.4, d: 1.2, w: 'triangle' }));
    } else {
      ns.forEach((f, i) => out.push({ f, t: i * 0.7, d: 0.65, w: 'triangle' }));
      ns.forEach((f) => out.push({ f, t: ns.length * 0.7 + 0.2, d: 1.2, w: 'triangle' }));
    }
  } else if (kind === 'morse') {
    const u = 0.09;
    let t = 0;
    for (const ch of data.toUpperCase()) {
      if (ch === ' ') { t += 4 * u; continue; }
      const code = MORSE[ch];
      if (!code) throw new Error('morse ' + ch);
      for (const s of code) {
        const d = s === '.' ? u : 3 * u;
        out.push({ f: 650, t, d, w: 'sine' });
        t += d + u;
      }
      t += 2 * u;
    }
  } else throw new Error('druh zvuku ' + kind);
  return out;
}

export function stop() {
  nodes.forEach((n) => { try { n.stop(); } catch { /* už skončil */ } });
  nodes = [];
}

// přehraje zvuk (volat z klepnutí – prohlížeč jinak zvuk nepovolí); vrací délku v s
export function play(spec) {
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AC) return 0;
  ctx ??= new AC();
  if (ctx.state === 'suspended') ctx.resume();
  stop();
  const t0 = ctx.currentTime + 0.05;
  let end = 0;
  for (const n of score(spec)) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = n.w; o.frequency.value = n.f;
    const a = t0 + n.t, b = a + n.d;
    g.gain.setValueAtTime(0, a);
    g.gain.linearRampToValueAtTime(0.18, a + 0.015);
    g.gain.setValueAtTime(0.18, Math.max(a + 0.02, b - 0.05));
    g.gain.linearRampToValueAtTime(0, b);
    o.connect(g).connect(ctx.destination);
    o.start(a); o.stop(b + 0.02);
    nodes.push(o);
    end = Math.max(end, n.t + n.d);
  }
  stopAt = t0 + end;
  return end;
}

export const playing = () => !!ctx && ctx.currentTime < stopAt;
