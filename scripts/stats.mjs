// Gera o card "Em números" com dados do GitHub.
// Uso: node scripts/stats.mjs [--out caminho.svg]
//
// Na GitHub Action, GITHUB_TOKEN permite ler as contribuições pela API GraphQL.
// Sem token (rodando no seu PC), lê o calendário público de contribuições do perfil.
// Se nada funcionar, copia assets/stats.svg (a última versão boa) para o destino.

import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { C, esc, font, measure, round, svg } from './lib/kit.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const USER = process.env.GITHUB_USER || 'GabrielLuizLupionVinhaes';
const TOKEN = process.env.GITHUB_TOKEN || '';
const outIdx = process.argv.indexOf('--out');
const OUT = outIdx > 0 ? resolve(process.argv[outIdx + 1]) : join(root, 'assets', 'stats.svg');
const BASELINE = join(root, 'assets', 'stats.svg');

const headers = {
  Accept: 'application/vnd.github+json',
  'User-Agent': 'perfil-stats',
  ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}),
};

async function rest(path) {
  const res = await fetch(`https://api.github.com${path}`, { headers });
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.json();
}

async function allRepos() {
  const repos = [];
  for (let page = 1; page < 10; page++) {
    const batch = await rest(`/users/${USER}/repos?per_page=100&type=owner&page=${page}`);
    repos.push(...batch);
    if (batch.length < 100) break;
  }
  return repos;
}

async function languages(repos) {
  const total = {};
  for (const r of repos) {
    if (r.fork || r.name === USER) continue;
    const langs = await rest(`/repos/${USER}/${r.name}/languages`);
    for (const [lang, bytes] of Object.entries(langs)) total[lang] = (total[lang] || 0) + bytes;
  }
  return total;
}

// ── contribuições: dia → quantidade ──
async function contribGraphQL(years) {
  const days = {};
  for (const y of years) {
    const query = `query($login:String!,$from:DateTime!,$to:DateTime!){user(login:$login){contributionsCollection(from:$from,to:$to){contributionCalendar{weeks{contributionDays{date contributionCount}}}}}}`;
    const res = await fetch('https://api.github.com/graphql', {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables: { login: USER, from: `${y}-01-01T00:00:00Z`, to: `${y}-12-31T23:59:59Z` } }),
    });
    const json = await res.json();
    if (!res.ok || json.errors) throw new Error(`GraphQL ${y}: ${res.status} ${JSON.stringify(json.errors ?? '')}`);
    for (const w of json.data.user.contributionsCollection.contributionCalendar.weeks)
      for (const d of w.contributionDays) days[d.date] = d.contributionCount;
  }
  return days;
}

async function contribHTML(years) {
  const days = {};
  for (const y of years) {
    const res = await fetch(`https://github.com/users/${USER}/contributions?from=${y}-01-01&to=${y}-12-31`, {
      headers: { 'User-Agent': 'perfil-stats' },
    });
    if (!res.ok) throw new Error(`calendário ${y}: HTTP ${res.status}`);
    const html = await res.text();
    const dateById = {};
    for (const [tag] of html.matchAll(/<td\b[^>]*data-date="[^"]+"[^>]*>/g)) {
      const date = tag.match(/data-date="([^"]+)"/)[1];
      const id = tag.match(/\bid="([^"]+)"/)?.[1];
      if (id) dateById[id] = date;
    }
    let found = 0;
    for (const [, id, text] of html.matchAll(/<tool-tip\b[^>]*\bfor="([^"]+)"[^>]*>([^<]*)<\/tool-tip>/g)) {
      if (!dateById[id]) continue;
      days[dateById[id]] = Number(text.match(/^(\d+) contribution/)?.[1] ?? 0);
      found++;
    }
    if (found < 300) throw new Error(`calendário ${y}: só ${found} dias lidos (o formato da página mudou?)`);
  }
  return days;
}

function summarize(days, today) {
  const dates = Object.keys(days).filter((d) => d <= today).sort();
  const total = dates.reduce((a, d) => a + days[d], 0);
  const cut = new Date(`${today}T00:00:00Z`);
  cut.setUTCDate(cut.getUTCDate() - 364);
  const cutIso = cut.toISOString().slice(0, 10);
  const last12 = dates.filter((d) => d >= cutIso).reduce((a, d) => a + days[d], 0);

  // semanas começando no domingo, como no calendário do GitHub
  const weeks = new Map();
  for (const d of dates) {
    const dt = new Date(`${d}T00:00:00Z`);
    dt.setUTCDate(dt.getUTCDate() - dt.getUTCDay());
    const key = dt.toISOString().slice(0, 10);
    weeks.set(key, (weeks.get(key) || 0) + days[d]);
  }
  const keys = [...weeks.keys()].sort();
  let longest = 0, run = 0;
  for (const k of keys) {
    run = weeks.get(k) > 0 ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  return { total, last12, longestWeeks: longest };
}

// ── desenho ──
const LANG_COLORS = {
  TypeScript: '#3178c6', JavaScript: '#f1e05a', Java: '#b07219', HTML: '#e34c26', CSS: '#663399', 'C#': '#178600',
  Python: '#3572a5', Rust: '#dea584', Kotlin: '#a97bff', Shell: '#89e051', PowerShell: '#5391fe', Dockerfile: '#384d54',
  Go: '#00add8', PHP: '#4f5d95', Ruby: '#701516', Swift: '#f05138', Dart: '#00b4ab', Vue: '#41b883', SCSS: '#c6538c',
};
const FALLBACK = [C.cyan, C.violet, C.pink, C.lime, C.orange, C.yellow];
const fmt = (n) => n.toLocaleString('pt-BR');

function countUp(x, y, value, dur = 1.6, steps = 16) {
  const vals = Array.from({ length: steps + 1 }, (_, k) => Math.round(value * (1 - (1 - k / steps) ** 3)));
  return vals
    .map((v, k) => {
      const a = round((dur * k) / steps), b = round((dur * (k + 1)) / steps);
      const sets = `${k > 0 ? `<set attributeName="opacity" to="1" begin="${a}s"/>` : ''}${k < steps ? `<set attributeName="opacity" to="0" begin="${b}s"/>` : ''}`;
      return `<text x="${x}" y="${y}" font-family="${font('sans')}" font-weight="700" font-size="36" fill="url(#num)" opacity="${k === 0 ? 1 : 0}">${fmt(v)}${sets}</text>`;
    })
    .join('');
}

function render({ kpis, langs, updated, source }) {
  const W = 900, H = 292, pad = 24, gap = 16;
  const tileW = (W - 2 * pad - 3 * gap) / 4, tileH = 100;
  const tiles = kpis
    .map(([value, label, badge], i) => {
      const x = round(pad + i * (tileW + gap));
      const bw = badge ? round(measure(badge, 'mono-800', 10) + 14) : 0;
      const bx = round(x + 20 + measure(fmt(value), 'sans-700', 36) + 10);
      const badgeEl = badge
        ? `<g class="li" style="animation-delay:1.7s"><rect x="${bx}" y="${pad + 28}" width="${bw}" height="18" rx="9" fill="${C.pink}" fill-opacity=".16" stroke="${C.pink}" stroke-opacity=".6"/><text x="${round(bx + bw / 2)}" y="${pad + 40.5}" text-anchor="middle" font-family="${font('mono')}" font-weight="800" font-size="10" fill="${C.pink}">${esc(badge)}</text></g>`
        : '';
      return `<g>
  <rect x="${x}" y="${pad}" width="${round(tileW)}" height="${tileH}" rx="12" fill="${C.card2}" stroke="${C.border}"/>
  ${countUp(x + 20, pad + 54, value)}
  ${badgeEl}
  <text x="${x + 20}" y="${pad + 80}" font-family="${font('mono')}" font-size="12" fill="${C.muted}">${esc(label)}</text>
</g>`;
    })
    .join('\n');

  const barY = 172, barW = W - 2 * pad;
  const sum = langs.reduce((a, l) => a + l.bytes, 0) || 1;
  let bx = pad;
  const segs = langs
    .map((l) => {
      const w = (l.bytes / sum) * barW;
      const el = `<rect x="${round(bx)}" y="${barY}" width="${round(w)}" height="12" fill="${l.color}"/>`;
      bx += w;
      return el;
    })
    .join('');
  const colW = barW / 3;
  const legend = langs
    .map((l, i) => {
      const x = round(pad + (i % 3) * colW), y = 214 + Math.floor(i / 3) * 26;
      const pct = `${((l.bytes / sum) * 100).toFixed(1).replace('.', ',')}%`;
      return `<g class="li" style="animation-delay:${round(0.6 + i * 0.12)}s"><circle cx="${x + 5}" cy="${y - 5}" r="5" fill="${l.color}"/><text x="${x + 18}" y="${y}" font-family="${font('sans')}" font-weight="500" font-size="14" fill="${C.soft}">${esc(l.name)}</text><text x="${round(x + 26 + measure(l.name, 'sans-500', 14))}" y="${y}" font-family="${font('mono')}" font-size="12" fill="${C.muted}">${pct}</text></g>`;
    })
    .join('');

  const css = `
.grow{transform-box:fill-box;transform-origin:0 50%;animation:grow 1.4s cubic-bezier(.2,.8,.2,1) both}
@keyframes grow{from{transform:scaleX(0)}to{transform:scaleX(1)}}
.li{opacity:0;animation:in .5s ease-out both}
@keyframes in{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}
.shine{animation:shine 5s ease-in-out 1.6s infinite}
@keyframes shine{from{transform:translateX(-120px)}40%,to{transform:translateX(${barW + 120}px)}}
`;
  const defs = `
<linearGradient id="num" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${C.cyan}"/><stop offset=".5" stop-color="${C.violet}"/><stop offset="1" stop-color="${C.pink}"/></linearGradient>
<linearGradient id="edge" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${C.cyan}" stop-opacity=".5"/><stop offset=".5" stop-color="${C.violet}" stop-opacity=".1"/><stop offset="1" stop-color="${C.pink}" stop-opacity=".5"/></linearGradient>
<linearGradient id="spark" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<clipPath id="bar"><rect x="${pad}" y="${barY}" width="${barW}" height="12" rx="6"/></clipPath>
`;
  const body = `<!-- fonte das contribuições: ${source} -->
<rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="14" fill="${C.card}"/>
<rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="14" stroke="url(#edge)" stroke-width="1.4"/>
${tiles}
<text x="${pad}" y="${barY - 14}" font-family="${font('mono')}" font-size="12" fill="${C.muted}">linguagens mais usadas nos repositórios</text>
<g clip-path="url(#bar)"><rect x="${pad}" y="${barY}" width="${barW}" height="12" fill="${C.card2}"/><g class="grow">${segs}</g><rect class="shine" x="${pad - 100}" y="${barY}" width="100" height="12" fill="url(#spark)"/></g>
${legend}
<text x="${pad}" y="${H - 16}" font-family="${font('mono')}" font-size="11" fill="${C.dim}">atualizado em ${esc(updated)}</text>
<text x="${W - pad}" y="${H - 16}" text-anchor="end" font-family="${font('mono')}" font-size="11" fill="${C.dim}">gerado sozinho por uma GitHub Action</text>
`;
  return svg({ w: W, h: H, title: `Números do perfil: ${kpis.map(([v, l]) => `${fmt(v)} ${l}`).join(', ')}`, fonts: ['mono-400', 'mono-800', 'sans-500', 'sans-700'], css, defs, body });
}

async function fetchAll() {
  const user = await rest(`/users/${USER}`);
  const repos = (await allRepos()).map(({ name, fork, stargazers_count }) => ({ name, fork, stargazers_count }));
  const langTotals = await languages(repos);
  const today = new Date().toISOString().slice(0, 10);
  const firstYear = Number(user.created_at.slice(0, 4));
  const years = Array.from({ length: Number(today.slice(0, 4)) - firstYear + 1 }, (_, i) => firstYear + i);

  let days = null, source = 'nenhuma';
  if (TOKEN) {
    try { days = await contribGraphQL(years); source = 'graphql'; } catch (e) { console.warn('GraphQL falhou:', e.message); }
  }
  if (!days) {
    try { days = await contribHTML(years); source = 'calendario'; } catch (e) { console.warn('Calendário falhou:', e.message); }
  }
  return { user: { public_repos: user.public_repos, followers: user.followers, created_at: user.created_at }, repos, langTotals, days, source };
}

async function main() {
  // STATS_CACHE=arquivo.json: guarda (ou reaproveita) os dados, para mexer no visual sem gastar a cota da API
  const cache = process.env.STATS_CACHE;
  let data;
  if (cache && existsSync(cache)) data = JSON.parse(readFileSync(cache, 'utf8'));
  else {
    data = await fetchAll();
    if (cache) writeFileSync(cache, JSON.stringify(data));
  }
  const { user, repos, langTotals, days, source } = data;
  const today = new Date().toISOString().slice(0, 10);
  const firstYear = Number(user.created_at.slice(0, 4));

  const stars = repos.reduce((a, r) => a + (r.fork ? 0 : r.stargazers_count), 0);
  let kpis;
  if (days) {
    const s = summarize(days, today);
    console.log('contribuições:', s);
    kpis = [
      [s.total, 'contribuições no total'],
      [s.last12, 'nos últimos 12 meses'],
      [s.longestWeeks, 'semanas seguidas', 'RECORDE'],
      [user.public_repos, 'repositórios públicos'],
    ];
  } else {
    kpis = [
      [user.public_repos, 'repositórios públicos'],
      [stars, 'estrelas recebidas'],
      [user.followers, 'seguidores'],
      [Number(today.slice(0, 4)) - firstYear, 'anos no GitHub'],
    ];
  }

  const sorted = Object.entries(langTotals).sort((a, b) => b[1] - a[1]);
  const top = sorted.slice(0, 5).map(([name, bytes], i) => ({ name, bytes, color: LANG_COLORS[name] ?? FALLBACK[i] }));
  const rest_ = sorted.slice(5).reduce((a, [, b]) => a + b, 0);
  if (rest_ > 0) top.push({ name: 'Outras', bytes: rest_, color: C.dim });

  const updated = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })
    .format(new Date())
    .replace(', ', ' às ');
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, render({ kpis, langs: top, updated, source }));
  console.log(`ok: ${OUT} (contribuições via ${source})`);
}

main().catch((e) => {
  console.error('Não deu para gerar os números:', e.message);
  if (resolve(OUT) !== resolve(BASELINE)) {
    mkdirSync(dirname(OUT), { recursive: true });
    copyFileSync(BASELINE, OUT);
    console.error('Usei a última versão boa (assets/stats.svg).');
  } else process.exitCode = 1;
});
