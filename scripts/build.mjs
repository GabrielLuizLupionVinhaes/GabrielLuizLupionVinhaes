// Gera os SVGs animados fixos do perfil em assets/.
// Uso: node scripts/build.mjs
//
// Os números (assets/stats.svg) saem de scripts/stats.mjs, que a GitHub Action roda todo dia.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { C, esc, font, measure, rng, round, svg, timeline, wrap } from './lib/kit.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = (name, content) => {
  const file = join(root, 'assets', name);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
  console.log(`assets/${name}`.padEnd(32), `${(Buffer.byteLength(content) / 1024).toFixed(1)} KB`);
};

const chevron = (x, y, s = 1) =>
  `<path d="M${x} ${y - 12 * s} l${7 * s} ${7 * s} l${-7 * s} ${7 * s}" stroke="${C.pink}" stroke-width="${2.6 * s}" stroke-linecap="round" stroke-linejoin="round"/>`;

const check = (x, y, s = 1, color = C.green) =>
  `<path d="M${x} ${y - 5 * s} l${4 * s} ${4 * s} l${8 * s} ${-9 * s}" stroke="${color}" stroke-width="${2.2 * s}" stroke-linecap="round" stroke-linejoin="round"/>`;

/** Texto que aparece letra por letra (e depois apaga), recortado por um retângulo. */
function typed({ id, x, y, size, segments, dur, start, perChar, hold = null, perDelete = 0, end }) {
  const cw = size * 0.6;
  const n = segments.reduce((a, s) => a + [...s.t].length, 0);
  const pts = [[start, 0]];
  for (let k = 1; k <= n; k++) pts.push([start + k * perChar, round(k * cw)]);
  const typedAt = start + n * perChar;
  let gone = end;
  if (hold !== null) {
    const delStart = typedAt + hold;
    for (let k = n - 1; k >= 0; k--) pts.push([delStart + (n - k) * perDelete, round(k * cw)]);
    gone = delStart + n * perDelete;
  } else pts.push([end, 0]);
  const spans = segments
    .map((s) => `<tspan fill="${s.c ?? C.text}"${s.w ? ` font-weight="${s.w}"` : ''}>${esc(s.t)}</tspan>`)
    .join('');
  return {
    n,
    cw,
    pts,
    typedAt,
    gone,
    clip: `<clipPath id="${id}"><rect x="${x}" y="${y - size * 1.1}" height="${size * 1.5}" width="0">${timeline('width', dur, pts, { discrete: true })}</rect></clipPath>`,
    text: `<text x="${x}" y="${y}" font-family="${font('mono')}" font-size="${size}" textLength="${round(n * cw)}" lengthAdjust="spacing" clip-path="url(#${id})">${spans}</text>`,
  };
}

// ───────────────────────────── banner ─────────────────────────────
function header() {
  const W = 900, H = 300, HZ = 232; // HZ = linha do horizonte
  const rand = rng(42);

  // nome
  const nameSize = 74, nameX = 46, nameY = 156;
  const nameW = measure('Gabriel Luiz', 'sans-700', nameSize);

  // frases que se revezam na linha digitada
  const phrases = [
    [{ t: 'VibeCoder', c: C.pink, w: 800 }, { t: ': do prompt ao deploy' }],
    [{ t: 'vivendo de ' }, { t: 'automações', c: C.cyan }],
    [{ t: 'criando apps em parceria com ' }, { t: 'IA', c: C.violet, w: 800 }],
    [{ t: 'se repete? ' }, { t: 'vira automação', c: C.lime }],
  ];
  const size = 22, cw = size * 0.6, tx = nameX + 2 * cw, ty = 204;
  const perChar = 0.075, perDelete = 0.03, hold = 2.2, gap = 0.45;
  const len = (p) => p.reduce((a, s) => a + [...s.t].length, 0);
  const dur = round(phrases.reduce((a, p) => a + gap + len(p) * (perChar + perDelete) + hold, 0) + 0.2);
  let t = 0;
  const lines = phrases.map((p, i) => {
    const line = typed({ id: `ph${i}`, x: tx, y: ty, size, segments: p, dur, start: t + gap, perChar, hold, perDelete });
    t = line.gone;
    return line;
  });
  // cursor: segue a ponta da frase que está sendo digitada
  const cursorPts = lines.flatMap((l) => l.pts.map(([s, wd]) => [s, round(tx + wd + 2)]));
  const cursor = `<rect y="${ty - 19}" width="3" height="24" rx="1" fill="${C.cyan}" class="blink">${timeline('x', dur, cursorPts, { discrete: true })}</rect>`;

  // estrelas
  const stars = Array.from({ length: 46 }, () => {
    const x = round(10 + rand() * 880), y = round(8 + rand() * 210), r = round(0.5 + rand() * 1.1);
    return `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" class="tw" style="animation-duration:${round(2 + rand() * 4)}s;animation-delay:-${round(rand() * 5)}s"/>`;
  }).join('');

  // chão quadriculado em perspectiva, andando na direção de quem olha
  const vx = 450, vy = 150;
  const vlines = Array.from({ length: 31 }, (_, i) => {
    const bx = vx + (i - 15) * 70;
    return `<line x1="${vx}" y1="${vy}" x2="${bx}" y2="${H}"/>`;
  }).join('');
  const hlines = Array.from({ length: 8 }, (_, i) => `<line x1="0" x2="${W}" y1="${HZ}" y2="${HZ}" class="hl" style="animation-delay:-${round(i * 0.5)}s"/>`).join('');

  // equalizador em cima do horizonte, com reflexo no chão
  const nb = 20, bw = 8, bg = 5, ex = 590;
  const bars = Array.from({ length: nb }, (_, i) => {
    const hmax = round(18 + 40 * Math.sin((Math.PI * (i + 0.5)) / nb) * (0.75 + rand() * 0.25));
    return `<rect x="${ex + i * (bw + bg)}" y="${HZ - hmax}" width="${bw}" height="${hmax}" rx="2" class="eq" style="animation-duration:${round(0.7 + rand() * 0.9)}s;animation-delay:-${round(rand() * 2)}s"/>`;
  }).join('');
  const eqCenter = ex + (nb * (bw + bg) - bg) / 2;

  // letreiro neon
  const sign = '<VibeCoder/>';
  const signSize = 30, signW = measure(sign, 'mono-800', signSize);
  const boxW = round(signW + 52), boxH = 70, boxX = round(eqCenter - boxW / 2), boxY = 80;

  const css = `
.blink{animation:blink 1s steps(1) infinite}
@keyframes blink{50%{opacity:0}}
.tw{animation:tw 3s ease-in-out infinite;opacity:.25}
@keyframes tw{50%{opacity:.9}}
.hl{animation:floor 4s cubic-bezier(.55,0,1,.45) infinite}
@keyframes floor{from{transform:translateY(0)}to{transform:translateY(${H - HZ}px)}}
.eq{fill:url(#eqg);transform-box:fill-box;transform-origin:50% 100%;animation:eq 1s ease-in-out infinite alternate}
@keyframes eq{from{transform:scaleY(.22)}to{transform:scaleY(1)}}
.neon{animation:flicker 7s linear infinite}
@keyframes flicker{0%,17%,19.5%,21%,62%,100%{opacity:1}18%{opacity:.35}20.5%{opacity:.55}61%{opacity:.8}}
.drift1{animation:drift1 18s ease-in-out infinite alternate}
.drift2{animation:drift2 23s ease-in-out infinite alternate}
.drift3{animation:drift3 27s ease-in-out infinite alternate}
@keyframes drift1{to{transform:translate(90px,40px)}}
@keyframes drift2{to{transform:translate(-110px,30px)}}
@keyframes drift3{to{transform:translate(60px,-50px)}}
`;

  const defs = `
<clipPath id="frame"><rect width="${W}" height="${H}" rx="18"/></clipPath>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d0b1f"/><stop offset="1" stop-color="${C.bg}"/></linearGradient>
<radialGradient id="bv"><stop offset="0" stop-color="${C.violet}" stop-opacity=".45"/><stop offset="1" stop-color="${C.violet}" stop-opacity="0"/></radialGradient>
<radialGradient id="bp"><stop offset="0" stop-color="${C.pink}" stop-opacity=".35"/><stop offset="1" stop-color="${C.pink}" stop-opacity="0"/></radialGradient>
<radialGradient id="bc"><stop offset="0" stop-color="${C.cyan}" stop-opacity=".28"/><stop offset="1" stop-color="${C.cyan}" stop-opacity="0"/></radialGradient>
<linearGradient id="name" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${round(nameW)}" y2="0" spreadMethod="repeat">
  <stop offset="0" stop-color="${C.cyan}"/><stop offset=".33" stop-color="${C.violet}"/><stop offset=".66" stop-color="${C.pink}"/><stop offset="1" stop-color="${C.cyan}"/>
  <animateTransform attributeName="gradientTransform" type="translate" from="0 0" to="${round(nameW)} 0" dur="7s" repeatCount="indefinite"/>
</linearGradient>
<linearGradient id="eqg" gradientUnits="userSpaceOnUse" x1="0" y1="${HZ - 60}" x2="0" y2="${HZ}"><stop offset="0" stop-color="${C.pink}"/><stop offset=".5" stop-color="${C.violet}"/><stop offset="1" stop-color="${C.cyan}"/></linearGradient>
<linearGradient id="hz" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${C.violet}" stop-opacity="0"/><stop offset=".5" stop-color="${C.pink}"/><stop offset="1" stop-color="${C.violet}" stop-opacity="0"/></linearGradient>
<linearGradient id="fade" gradientUnits="userSpaceOnUse" x1="0" y1="${HZ}" x2="0" y2="${H}"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity="1"/></linearGradient>
<mask id="floorMask"><rect y="${HZ}" width="${W}" height="${H - HZ}" fill="url(#fade)"/></mask>
<linearGradient id="reflFade" gradientUnits="userSpaceOnUse" x1="0" y1="${HZ}" x2="0" y2="${HZ + 50}"><stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<mask id="reflMask"><rect y="${HZ}" width="${W}" height="60" fill="url(#reflFade)"/></mask>
<filter id="glow" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
${lines.map((l) => l.clip).join('\n')}
`;

  const body = `
<g clip-path="url(#frame)">
  <rect width="${W}" height="${H}" fill="url(#sky)"/>
  <circle cx="160" cy="70" r="230" fill="url(#bv)" class="drift1"/>
  <circle cx="770" cy="60" r="210" fill="url(#bp)" class="drift2"/>
  <circle cx="480" cy="290" r="260" fill="url(#bc)" class="drift3"/>
  ${stars}
  <g mask="url(#floorMask)" stroke="${C.violet}" stroke-opacity=".55" stroke-width="1">
    <rect y="${HZ}" width="${W}" height="${H - HZ}" fill="#120a24" stroke="none"/>
    <g clip-path="url(#floorClip)">${vlines}</g>
    ${hlines}
  </g>
  <clipPath id="floorClip"><rect y="${HZ}" width="${W}" height="${H - HZ}"/></clipPath>
  <g mask="url(#reflMask)"><g transform="matrix(1 0 0 -1 0 ${2 * HZ})">${bars}</g></g>
  ${bars}
  <rect y="${HZ - 1}" width="${W}" height="2" fill="url(#hz)"/>

  <g class="neon">
    <rect x="${boxX}" y="${boxY}" width="${boxW}" height="${boxH}" rx="16" stroke="${C.cyan}" stroke-width="2.5" filter="url(#glow)"/>
    <text x="${eqCenter}" y="${boxY + 46}" text-anchor="middle" font-family="${font('mono')}" font-weight="800" font-size="${signSize}" fill="${C.pink}" filter="url(#glow)">${esc(sign)}</text>
  </g>

  <text x="${nameX + 3}" y="86" font-family="${font('sans')}" font-weight="500" font-size="24" fill="${C.soft}">Olá, eu sou o</text>
  <text x="${nameX}" y="${nameY}" font-family="${font('sans')}" font-weight="700" font-size="${nameSize}" fill="url(#name)" letter-spacing="-1">Gabriel Luiz</text>
  ${chevron(nameX + 3, ty - 2, 1.15)}
  ${lines.map((l) => l.text).join('\n  ')}
  ${cursor}
</g>
<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="18" stroke="#ffffff" stroke-opacity=".08"/>
`;
  if (nameX + nameW > boxX - 20) console.warn('! nome encostando no letreiro', nameX + nameW, boxX);
  return svg({ w: W, h: H, title: 'Olá, eu sou o Gabriel Luiz, VibeCoder', fonts: ['mono-400', 'mono-800', 'sans-500', 'sans-700'], css, defs, body });
}

// ──────────────────────── terminal "vibe coding" ────────────────────────
function terminal() {
  const W = 900, H = 392, T = 17;
  const size = 15, cw = size * 0.6, x0 = 28;
  const fadeOut = [T - 1.1, T - 0.6];

  const cmd = typed({
    id: 'cmd', x: x0 + 2 * cw, y: 90, size, dur: T, start: 0.6, perChar: 0.042, end: fadeOut[1],
    segments: [{ t: 'claude ', c: C.cyan }, { t: '"cria um bloco de notas que sincroniza o PC e os celulares"', c: C.yellow }],
  });
  const cmdCursor = `<rect x="0" y="${90 - 13}" width="${cw}" height="18" fill="${C.text}" opacity="0">${timeline('opacity', T, [[0, 0], [0.6, 0.8], [cmd.typedAt + 0.3, 0]], { discrete: true })}${timeline('x', T, cmd.pts.map(([s, wd]) => [s, round(x0 + 2 * cw + wd)]), { discrete: true })}</rect>`;

  // passos que aparecem um depois do outro
  const ix = x0 + 18, tx = ix + 22;
  const t0 = cmd.typedAt + 0.6;
  const steps = [
    { y: 132, at: t0, seg: [{ t: 'Lendo o projeto e entendendo a ideia' }] },
    { y: 164, at: t0 + 0.9, seg: [{ t: 'Planejando a arquitetura: ' }, { t: 'Tauri + React + Rust', c: C.cyan }] },
    { y: 196, at: t0 + 1.8, seg: [{ t: 'Escrevendo o código' }], progress: true },
    { y: 228, at: t0 + 5.0, seg: [{ t: '78 testes passando', c: C.green }], done: true },
    { y: 260, at: t0 + 5.7, seg: [{ t: 'Instalado no PC e nos celulares' }, { t: '  (Windows + Android)', c: C.dim }], done: true },
  ];
  const promptAt = t0 + 6.5;
  const show = (at) => timeline('opacity', T, [[0, 0], [at, 0], [at + 0.25, 1], [fadeOut[0], 1], [fadeOut[1], 0]]);
  const spans = (seg) => seg.map((s) => `<tspan fill="${s.c ?? C.soft}">${esc(s.t)}</tspan>`).join('');

  const barX = tx + measure('Escrevendo o código', 'mono-400', size) + 18, barW = 300, barY = 196 - 9;
  const pStart = steps[2].at + 0.3, pEnd = steps[3].at - 0.4;
  const pcts = [0, 9, 23, 31, 48, 56, 67, 81, 94, 100];
  const pctTexts = pcts
    .map((p, i) => {
      const a = pStart + ((pEnd - pStart) * i) / (pcts.length - 1);
      const b = i < pcts.length - 1 ? pStart + ((pEnd - pStart) * (i + 1)) / (pcts.length - 1) : fadeOut[1];
      return `<text x="${barX + barW + 14}" y="196" font-family="${font('mono')}" font-size="${size}" fill="${p === 100 ? C.green : C.muted}" opacity="0">${p}%${timeline('opacity', T, [[0, 0], [a, 1], [b, 0]], { discrete: true })}</text>`;
    })
    .join('');

  const stepEls = steps
    .map((s, i) => {
      const next = steps[i + 1]?.at ?? promptAt;
      const marker = s.done
        ? check(ix + 1, s.y - 1, 1)
        : `<circle cx="${ix + 6}" cy="${s.y - 5}" r="4.5" fill="${C.violet}" opacity="0">${timeline('opacity', T, [[0, 0], [s.at, 1], [next, 0]], { discrete: true })}</circle>
         <g opacity="0">${check(ix + 1, s.y - 1, 1)}${timeline('opacity', T, [[0, 0], [next, 1], [fadeOut[1], 0]], { discrete: true })}</g>`;
      const prog = s.progress
        ? `<rect x="${barX}" y="${barY}" width="${barW}" height="10" rx="5" fill="${C.card2}" stroke="${C.border}"/>
           <rect x="${barX}" y="${barY}" width="0" height="10" rx="5" fill="url(#prog)">${timeline('width', T, [[0, 0], [pStart, 0], [pEnd, barW], [fadeOut[1], barW], [fadeOut[1] + 0.05, 0]])}</rect>
           ${pctTexts}`
        : '';
      return `<g opacity="0">${show(s.at)}
        ${marker}
        <text x="${tx}" y="${s.y}" font-family="${font('mono')}" font-size="${size}">${spans(s.seg)}</text>
        ${prog}
      </g>`;
    })
    .join('\n');

  const promptY = 304;
  const eqBars = Array.from({ length: 5 }, (_, i) => `<rect x="${i * 5}" y="0" width="3" height="12" rx="1" class="mini" style="animation-duration:${[0.6, 0.9, 0.7, 1.1, 0.8][i]}s"/>`).join('');
  const sbY = H - 36;
  const pillW = measure('VIBE MODE', 'mono-800', 11) + 22;
  const lofiX = 16 + pillW + 14;

  const css = `
.blink{animation:blink 1s steps(1) infinite}
@keyframes blink{50%{opacity:0}}
.mini{fill:${C.pink};transform-box:fill-box;transform-origin:50% 100%;animation:mini .8s ease-in-out infinite alternate}
@keyframes mini{from{transform:scaleY(.25)}to{transform:scaleY(1)}}
.pulse{animation:pulse 2s ease-in-out infinite}
@keyframes pulse{50%{opacity:.35}}
`;
  const defs = `
<clipPath id="win"><rect width="${W}" height="${H}" rx="14"/></clipPath>
<linearGradient id="border" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${W}" y2="${H}">
  <stop offset="0" stop-color="${C.violet}"/><stop offset=".5" stop-color="${C.pink}" stop-opacity=".12"/><stop offset="1" stop-color="${C.cyan}"/>
  <animateTransform attributeName="gradientTransform" type="rotate" from="0 ${W / 2} ${H / 2}" to="360 ${W / 2} ${H / 2}" dur="9s" repeatCount="indefinite"/>
</linearGradient>
<linearGradient id="prog" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${C.cyan}"/><stop offset=".5" stop-color="${C.violet}"/><stop offset="1" stop-color="${C.pink}"/></linearGradient>
${cmd.clip}
`;
  const body = `
<g clip-path="url(#win)">
  <rect width="${W}" height="${H}" fill="${C.card}"/>
  <rect width="${W}" height="42" fill="${C.card2}"/>
  <circle cx="24" cy="21" r="6" fill="#ff5f57"/><circle cx="44" cy="21" r="6" fill="#febc2e"/><circle cx="64" cy="21" r="6" fill="#28c840"/>
  <text x="${W / 2}" y="26" text-anchor="middle" font-family="${font('mono')}" font-size="13" fill="${C.muted}">gabriel@vibe: ~/nosso-bloco</text>
  <rect y="42" width="${W}" height="1" fill="${C.border}"/>

  ${chevron(x0 + 1, 88, 0.85)}
  ${cmd.text}
  ${cmdCursor}
  ${stepEls}
  <g opacity="0">${show(promptAt)}
    ${chevron(x0 + 1, promptY - 2, 0.85)}
    <rect x="${x0 + 2 * cw}" y="${promptY - 13}" width="${cw}" height="18" fill="${C.text}" class="blink"/>
    <text x="${x0 + 4 * cw}" y="${promptY}" font-family="${font('mono')}" font-size="${size}" fill="${C.dim}"># próxima ideia?</text>
  </g>

  <rect y="${sbY}" width="${W}" height="36" fill="${C.card2}"/>
  <rect y="${sbY}" width="${W}" height="1" fill="${C.border}"/>
  <rect x="16" y="${sbY + 8}" width="${pillW}" height="20" rx="10" fill="${C.pink}"/>
  <text x="${16 + pillW / 2}" y="${sbY + 22}" text-anchor="middle" font-family="${font('mono')}" font-weight="800" font-size="11" fill="${C.bg}">VIBE MODE</text>
  <text x="${lofiX}" y="${sbY + 23}" font-family="${font('mono')}" font-size="12" fill="${C.muted}">♪ lo-fi tocando</text>
  <g transform="translate(${lofiX + measure('♪ lo-fi tocando', 'mono-400', 12) + 10} ${sbY + 12})">${eqBars}</g>
  <circle cx="${W - 16 - measure('a IA escreve · eu dirijo, testo e publico', 'mono-400', 12) - 14}" cy="${sbY + 18}" r="4" fill="${C.green}" class="pulse"/>
  <text x="${W - 16}" y="${sbY + 23}" text-anchor="end" font-family="${font('mono')}" font-size="12" fill="${C.muted}">a IA escreve · eu dirijo, testo e publico</text>
</g>
<rect x=".75" y=".75" width="${W - 1.5}" height="${H - 1.5}" rx="14" stroke="url(#border)" stroke-width="1.5"/>
`;
  return svg({ w: W, h: H, title: 'Terminal mostrando uma sessão de vibe coding: um pedido para a IA, os passos e o app pronto', fonts: ['mono-400', 'mono-800'], css, defs, body });
}

// ───────────────────────────── projetos ─────────────────────────────
const ICONS = {
  notes: `<rect x="15" y="11" width="18" height="26" rx="3" stroke="#fff" stroke-width="2.4"/><path d="M19.5 18.5h9M19.5 23.5h9M19.5 28.5h6" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>`,
  robot: `<rect x="12" y="16" width="24" height="18" rx="4" stroke="#fff" stroke-width="2.4"/><path d="M24 10v6M8.5 23v5M39.5 23v5" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/><rect x="17.5" y="21.5" width="4" height="4" rx="1" fill="#fff"/><rect x="26.5" y="21.5" width="4" height="4" rx="1" fill="#fff"/><path d="M20 30h8" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>`,
  play: `<rect x="10" y="13" width="28" height="22" rx="5" stroke="#fff" stroke-width="2.4"/><path d="M21 19.5v9l7.5-4.5z" fill="#fff"/>`,
  mask: `<text x="24" y="33" text-anchor="middle" font-family="${font('sans')}" font-weight="700" font-size="26" fill="#fff">?</text>`,
};

function projectCard({ title, repo, desc, tech, accent, icon }) {
  const W = 440, H = 212, CH = 200; // CH: altura do cartão; o resto é respiro entre as linhas da grade
  const lines = wrap(desc, 'sans-500', 15, W - 48);
  if (lines.length > 3) console.warn(`! descrição de ${title} passou de 3 linhas`);
  let cx = 24;
  const chips = tech
    .map(([name, color]) => {
      const w = round(measure(name, 'mono-400', 12) + 34);
      const el = `<g transform="translate(${cx} ${CH - 42})"><rect width="${w}" height="24" rx="12" fill="${C.card2}" stroke="${C.border}"/><circle cx="13" cy="12" r="4" fill="${color}"/><text x="23" y="16.5" font-family="${font('mono')}" font-size="12" fill="${C.soft}">${esc(name)}</text></g>`;
      cx += w + 8;
      return el;
    })
    .join('');
  const css = `.float{animation:float 4s ease-in-out infinite}@keyframes float{50%{transform:translateY(-3px)}}`;
  const defs = `
<linearGradient id="tile" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${accent[0]}"/><stop offset="1" stop-color="${accent[1]}"/></linearGradient>
<linearGradient id="edge" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${W}" y2="${H}">
  <stop offset="0" stop-color="${accent[0]}"/><stop offset=".45" stop-color="${accent[1]}" stop-opacity="0"/><stop offset=".55" stop-color="${accent[1]}" stop-opacity="0"/><stop offset="1" stop-color="${accent[1]}"/>
  <animateTransform attributeName="gradientTransform" type="rotate" from="0 ${W / 2} ${CH / 2}" to="360 ${W / 2} ${CH / 2}" dur="7s" repeatCount="indefinite"/>
</linearGradient>
<radialGradient id="halo" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(48 48) scale(220 160)"><stop offset="0" stop-color="${accent[0]}" stop-opacity=".16"/><stop offset="1" stop-color="${accent[0]}" stop-opacity="0"/></radialGradient>
`;
  const body = `
<rect x="1" y="1" width="${W - 2}" height="${CH - 2}" rx="14" fill="${C.card}"/>
<rect x="1" y="1" width="${W - 2}" height="${CH - 2}" rx="14" fill="url(#halo)"/>
<rect x="1" y="1" width="${W - 2}" height="${CH - 2}" rx="14" stroke="${C.border}"/>
<rect x="1" y="1" width="${W - 2}" height="${CH - 2}" rx="14" stroke="url(#edge)" stroke-width="1.6"/>
<g class="float"><g transform="translate(24 22)"><rect width="48" height="48" rx="13" fill="url(#tile)"/>${ICONS[icon]}</g></g>
<text x="88" y="45" font-family="${font('sans')}" font-weight="700" font-size="22" fill="${C.text}">${esc(title)}</text>
<text x="88" y="66" font-family="${font('mono')}" font-size="12" fill="${C.muted}">${esc(repo)}</text>
<path d="M${W - 36} 42 l10 -10 M${W - 33} 32 h7 v7" stroke="${C.muted}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
${lines.map((l, i) => `<text x="24" y="${104 + i * 22}" font-family="${font('sans')}" font-weight="500" font-size="15" fill="#9da7b3">${esc(l)}</text>`).join('\n')}
${chips}
`;
  return svg({ w: W, h: H, title: `${title}: ${desc}`, fonts: ['mono-400', 'sans-500', 'sans-700'], css, defs, body });
}

const PROJECTS = [
  {
    file: 'nosso-bloco', title: 'Nosso Bloco', repo: 'Shared_notepad', icon: 'notes', accent: [C.cyan, C.violet],
    desc: 'Bloco de notas da família que sincroniza o PC e os celulares na hora. Sem nuvem e sem conta.',
    tech: [['Tauri', '#24c8db'], ['React', '#61dafb'], ['Rust', '#dea584']],
  },
  {
    file: 'escritorio-ia', title: 'Escritório IA', repo: 'AI-office', icon: 'robot', accent: [C.violet, C.pink],
    desc: 'Um escritório em pixel art onde os agentes de IA aparecem trabalhando ao vivo.',
    tech: [['Electron', '#9feaf9'], ['TypeScript', '#3178c6']],
  },
  {
    file: 'canal-dark', title: 'Canal Dark', repo: 'Estruturador-de-video-para-canal-Dark', icon: 'play', accent: [C.pink, C.orange],
    desc: 'Do tema ao vídeo pronto: roteiro com IA, narração, clipes e montagem automática para o YouTube.',
    tech: [['Python', '#3572a5'], ['FastAPI', '#009688'], ['FFmpeg', '#5cb85c']],
  },
  {
    file: 'impostor', title: 'Impostor', repo: 'Jogo-Impostor', icon: 'mask', accent: [C.lime, C.cyan],
    desc: 'Jogo de festa para jogar com os amigos usando um celular só. Quem está blefando?',
    tech: [['JavaScript', '#f1e05a'], ['Node.js', '#5fa04e']],
  },
];

// ───────────────────────────── stack ─────────────────────────────
const STACK = [
  ['TypeScript', 'TypeScript'], ['JavaScript', 'JavaScript'], ['React-Dark', 'React'], ['NodeJS-Dark', 'Node.js'],
  ['NestJS-Dark', 'NestJS'], ['Electron', 'Electron'], ['Tauri-Dark', 'Tauri'], ['Rust', 'Rust'],
  ['Python-Dark', 'Python'], ['FastAPI', 'FastAPI'], ['Java-Dark', 'Java'], ['Spring-Dark', 'Spring'],
  ['CS', 'C#'], ['Docker', 'Docker'], ['MongoDB', 'MongoDB'], ['Git', 'Git'],
];

function stack() {
  const W = 900, cols = 8, icon = 54, padX = 34, rowH = 100, top = 26;
  const H = top + 2 * rowH + 6;
  const cell = (W - 2 * padX) / cols;
  const items = STACK.map(([file, label], i) => {
    let inner = readFileSync(join(root, 'scripts', 'icons', `${file}.svg`), 'utf8');
    // ids únicos por ícone, para os gradientes de um não pegarem no outro
    inner = inner.replace(/id="([^"]+)"/g, `id="i${i}-$1"`).replace(/url\(#([^)]+)\)/g, `url(#i${i}-$1)`).replace(/href="#([^"]+)"/g, `href="#i${i}-$1"`);
    inner = inner.replace(/<svg\b[^>]*>/, '').replace(/<\/svg>\s*$/, '');
    const col = i % cols, row = Math.floor(i / cols);
    const cx = padX + cell * col + cell / 2, y = top + row * rowH;
    return `<g class="ic" style="animation-delay:-${round((i % cols) * 0.22 + row * 0.6)}s">
  <svg x="${round(cx - icon / 2)}" y="${y}" width="${icon}" height="${icon}" viewBox="0 0 256 256">${inner}</svg>
  <text x="${round(cx)}" y="${y + icon + 20}" text-anchor="middle" font-family="${font('mono')}" font-size="12" fill="${C.muted}">${esc(label)}</text>
</g>`;
  }).join('\n');
  const css = `.ic{animation:bob 3.2s ease-in-out infinite}@keyframes bob{50%{transform:translateY(-6px)}}`;
  const defs = `<linearGradient id="edge" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${C.cyan}" stop-opacity=".5"/><stop offset=".5" stop-color="${C.violet}" stop-opacity=".1"/><stop offset="1" stop-color="${C.pink}" stop-opacity=".5"/></linearGradient>`;
  const body = `
<rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="14" fill="${C.card}"/>
<rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="14" stroke="url(#edge)" stroke-width="1.4"/>
${items}
`;
  return svg({ w: W, h: H, title: `Tecnologias: ${STACK.map((s) => s[1]).join(', ')}`, fonts: ['mono-400'], css, defs, body });
}

// ───────────────────────────── divisor ─────────────────────────────
function divider() {
  const W = 900, H = 24, y = 12;
  const defs = `
<linearGradient id="line" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${C.cyan}" stop-opacity="0"/><stop offset=".2" stop-color="${C.cyan}" stop-opacity=".6"/><stop offset=".5" stop-color="${C.violet}" stop-opacity=".8"/><stop offset=".8" stop-color="${C.pink}" stop-opacity=".6"/><stop offset="1" stop-color="${C.pink}" stop-opacity="0"/></linearGradient>
<linearGradient id="spark" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<linearGradient id="gem" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${C.cyan}"/><stop offset=".5" stop-color="${C.violet}"/><stop offset="1" stop-color="${C.pink}"/></linearGradient>
<clipPath id="lc"><rect x="0" y="${y - 2}" width="${W}" height="4"/></clipPath>`;
  const css = `.sp{animation:sp 4.5s cubic-bezier(.6,0,.4,1) infinite}@keyframes sp{from{transform:translateX(-160px)}to{transform:translateX(${W + 160}px)}}
.gem{transform-box:fill-box;transform-origin:center;animation:gem 6s linear infinite}@keyframes gem{to{transform:rotate(360deg)}}`;
  const body = `
<rect x="0" y="${y - 0.75}" width="${W}" height="1.5" fill="url(#line)"/>
<g clip-path="url(#lc)"><rect class="sp" x="0" y="${y - 1}" width="140" height="2" fill="url(#spark)"/></g>
<rect class="gem" x="${W / 2 - 5}" y="${y - 5}" width="10" height="10" rx="2" fill="url(#gem)" transform="rotate(45 ${W / 2} ${y})"/>
`;
  return svg({ w: W, h: H, title: 'divisor', css, defs, body });
}

// ───────────────────────────── rodapé ─────────────────────────────
function footer() {
  const W = 900, H = 160;
  const wave = (y0, amp, period) => {
    let d = `M0 ${H} L0 ${y0}`;
    for (let x = 0; x <= W + period; x += 10) d += ` L${x} ${round(y0 + amp * Math.sin((2 * Math.PI * x) / period))}`;
    return `${d} L${W + period} ${H} Z`;
  };
  const anim = (period, dur, dir = 1) =>
    `<animateTransform attributeName="transform" type="translate" from="${dir > 0 ? 0 : -period} 0" to="${dir > 0 ? -period : 0} 0" dur="${dur}s" repeatCount="indefinite"/>`;
  const defs = `
<linearGradient id="fw" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${C.cyan}"/><stop offset=".5" stop-color="${C.violet}"/><stop offset="1" stop-color="${C.pink}"/></linearGradient>
<clipPath id="front"><path d="${wave(84, 8, 450)}">${anim(450, 12)}</path></clipPath>`;
  const body = `
<path d="${wave(52, 12, 450)}" fill="${C.violet}" fill-opacity=".3">${anim(450, 9, -1)}</path>
<path d="${wave(66, 10, 300)}" fill="${C.pink}" fill-opacity=".4">${anim(300, 6)}</path>
<rect width="${W}" height="${H}" fill="url(#fw)" clip-path="url(#front)"/>
<text x="${W / 2}" y="122" text-anchor="middle" font-family="${font('sans')}" font-weight="700" font-size="26" fill="#fff">Valeu pela visita!</text>
<text x="${W / 2}" y="145" text-anchor="middle" font-family="${font('mono')}" font-size="13" fill="#fff" fill-opacity=".85">feito com IA, café e boas vibes</text>
`;
  return svg({ w: W, h: H, title: 'Valeu pela visita! Feito com IA, café e boas vibes', fonts: ['mono-400', 'sans-700'], defs, body });
}

out('header.svg', header());
out('vibecoder.svg', terminal());
for (const p of PROJECTS) out(`projetos/${p.file}.svg`, projectCard(p));
out('stack.svg', stack());
out('divisor.svg', divider());
out('rodape.svg', footer());
