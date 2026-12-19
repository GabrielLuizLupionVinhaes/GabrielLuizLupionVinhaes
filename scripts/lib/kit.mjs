// Peças comuns a todos os SVGs do perfil: fontes embutidas, cores, medida de texto
// e linha do tempo das animações.
//
// O GitHub mostra os SVGs do README como <img>, então eles não podem carregar nada
// de fora: as fontes vão embutidas em base64 (subconjuntos pequenos em scripts/fonts).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const fontDir = join(here, '..', 'fonts');
const metrics = JSON.parse(readFileSync(join(fontDir, 'metrics.json'), 'utf8'));

export const C = {
  bg: '#07080f',
  card: '#0d1117',
  card2: '#161b22',
  border: '#30363d',
  text: '#e6edf3',
  soft: '#c9d1d9',
  muted: '#8b949e',
  dim: '#6e7681',
  cyan: '#22d3ee',
  violet: '#a855f7',
  pink: '#ec4899',
  green: '#3fb950',
  lime: '#a3e635',
  yellow: '#facc15',
  orange: '#f97316',
};

const FAMILY = {
  mono: "'GL Mono', 'JetBrains Mono', Consolas, Menlo, monospace",
  sans: "'GL Sans', 'Space Grotesk', 'Segoe UI', Ubuntu, sans-serif",
};

export const font = (kind) => FAMILY[kind];

/** @font-face para as fontes pedidas, ex.: fontFaces(['mono-400', 'sans-700']). */
export function fontFaces(keys) {
  return keys
    .map((key) => {
      const [kind, weight] = key.split('-');
      const b64 = readFileSync(join(fontDir, `${key}.woff`)).toString('base64');
      return `@font-face{font-family:'GL ${kind === 'mono' ? 'Mono' : 'Sans'}';font-weight:${weight};src:url(data:font/woff;base64,${b64}) format('woff');}`;
    })
    .join('\n');
}

/** Largura do texto em px, pelas larguras reais dos caracteres da fonte. */
export function measure(text, key, size) {
  const m = metrics[key];
  let units = 0;
  for (const ch of text) units += m.adv[ch] ?? m.adv['M'];
  return (units / m.upm) * size;
}

/** Quebra o texto em linhas que cabem em maxWidth. */
export function wrap(text, key, size, maxWidth) {
  const lines = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && measure(next, key, size) > maxWidth) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

export const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const r = (n) => +n.toFixed(4);

/**
 * Atributos SMIL de uma animação que repete a cada `dur` segundos.
 * points: [[segundo, valor], ...] em ordem. Completa o começo (0) e o fim (dur)
 * repetindo o primeiro e o último valor.
 */
export function timeline(attr, dur, points, { discrete = false, extra = '' } = {}) {
  const pts = [...points];
  if (pts[0][0] > 0) pts.unshift([0, pts[0][1]]);
  if (pts.at(-1)[0] < dur) pts.push([dur, pts.at(-1)[1]]);
  const keyTimes = [];
  const values = [];
  let last = -1;
  for (const [t, v] of pts) {
    let k = r(Math.min(Math.max(t / dur, 0), 1));
    if (k <= last) k = r(last + 0.0001); // keyTimes precisam crescer
    if (k > 1) continue;
    keyTimes.push(k);
    values.push(v);
    last = k;
  }
  keyTimes[keyTimes.length - 1] = 1;
  return `<animate attributeName="${attr}" dur="${dur}s" repeatCount="indefinite" ${
    discrete ? 'calcMode="discrete" ' : ''
  }keyTimes="${keyTimes.join(';')}" values="${values.join(';')}" ${extra}/>`;
}

/** Documento SVG completo. */
export function svg({ w, h, title, fonts = [], css = '', defs = '', body }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="none" role="img" aria-label="${esc(title)}">
<title>${esc(title)}</title>
<style>
${fontFaces(fonts)}
${css}
</style>
<defs>${defs}</defs>
${body}
</svg>
`;
}

/** Gerador pseudoaleatório com semente (o SVG sai igual a cada geração). */
export function rng(seed = 7) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

export const round = (n, d = 2) => +n.toFixed(d);
