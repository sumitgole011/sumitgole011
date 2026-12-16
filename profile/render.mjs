// Render animated SVG profile cards (light + dark) and write README.md.
// Everything is made of contribution-graph squares. Animation is CSS
// keyframes inside each SVG: build -> hold -> clear -> build again.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import * as simpleIcons from 'simple-icons';
import subsetFont from 'subset-font';

const root = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.dirname(root);
const config = JSON.parse(await readFile(path.join(root, 'config.json'), 'utf8'));

const THEMES = {
  light: {
    bg: '#FBF3EC', border: '#EAD3CC', text: '#1E0B0C', sub: '#7A5E5A',
    squares: ['#F1E2DD', '#F7C6BF', '#F08A80', '#E1141A', '#9A0B10'],
    face: ['#F9E9E2', '#F4C7BB', '#EE9A8B', '#E85A50', '#D81E26', '#A80E14', '#6E060B'],
  },
  dark: {
    bg: '#140A0B', border: '#2E1A1C', text: '#FBF3EC', sub: '#A98F8B',
    squares: ['#24100F', '#5A0D12', '#9A1218', '#E1141A', '#FF5A5E'],
    face: ['#FFE3DE', '#FFB3AB', '#F97A70', '#E8383E', '#B8121A', '#701016', '#3A0B10'],
  },
};

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const shortHash = (s) => createHash('sha1').update(s).digest('hex').slice(0, 7);
// Deterministic pseudo-random from a seed, for the header's starting graph.
const rng = (seed) => {
  let h = 2166136261;
  for (const c of seed) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h ^= h >>> 13; return ((h >>> 0) % 1000) / 1000; };
};

// ---- data (real if fetched, otherwise labelled sample) ----
let data;
const dataPath = path.join(root, 'data', 'github.json');
if (existsSync(dataPath)) {
  data = JSON.parse(await readFile(dataPath, 'utf8'));
} else {
  const rand = rng(config.username);
  const days = [];
  const today = new Date();
  for (let i = 364; i >= 0; i--) {
    const d = new Date(today - i * 864e5);
    days.push({ date: d.toISOString().slice(0, 10), count: rand() < 0.45 ? 0 : Math.floor(rand() * 8) });
  }
  data = {
    sample: true,
    stats: { commits: 208, pullRequests: 4, issues: 2, stars: 2, repos: 12, followers: 0 },
    languages: [
      { name: 'HTML', color: '#e34c26', size: 38 }, { name: 'TypeScript', color: '#3178c6', size: 26 },
      { name: 'Python', color: '#3572A5', size: 22 }, { name: 'CSS', color: '#663399', size: 10 },
      { name: 'JavaScript', color: '#f1e05a', size: 4 },
    ],
    contributions: { total: days.reduce((s, d) => s + d.count, 0), currentStreak: 3, longestStreak: 9, longestStreakEnd: days.at(-1).date, days },
  };
}

// ---- embedded subset font ----
const fontCache = new Map();
async function fontCss(text) {
  const chars = [...new Set(text)].sort().join('');
  if (!fontCache.has(chars)) {
    const faces = [];
    for (const weight of [400, 700]) {
      const file = path.join(repoRoot, 'node_modules', '@fontsource', 'jetbrains-mono', 'files',
        `jetbrains-mono-latin-${weight}-normal.woff2`);
      try {
        const subset = await subsetFont(await readFile(file), chars, { targetFormat: 'woff2' });
        faces.push(`@font-face{font-family:'JetBrains Mono';font-weight:${weight};src:url(data:font/woff2;base64,${subset.toString('base64')}) format('woff2')}`);
      } catch { /* fall back to system monospace */ }
    }
    fontCache.set(chars, faces.join(''));
  }
  return fontCache.get(chars);
}

// ---- card shell ----
const CYCLE = 12; // seconds: build, hold, clear, rebuild
async function card(width, height, theme, body, plainText) {
  const css = `
    ${await fontCss(plainText)}
    text{font-family:'JetBrains Mono',ui-monospace,SFMono-Regular,Menlo,monospace;fill:${theme.text}}
    .sub{fill:${theme.sub}} .accent{fill:${theme.squares[3]}}
    .pop{transform-box:fill-box;transform-origin:center;animation:pop ${CYCLE}s ease-in-out infinite;animation-fill-mode:backwards}
    .fade{animation:fade ${CYCLE}s ease-in-out infinite;animation-fill-mode:backwards}
    .draw{stroke-dasharray:1200;animation:draw ${CYCLE}s ease-in-out infinite;animation-fill-mode:backwards}
    .sweep{animation:sweep ${CYCLE}s ease-in-out infinite;animation-fill-mode:backwards}
    @keyframes pop{0%{opacity:0;transform:scale(.2)}6%{opacity:1;transform:scale(1.15)}9%{transform:scale(1)}88%{opacity:1;transform:scale(1)}94%,100%{opacity:0;transform:scale(.2)}}
    @keyframes fade{0%{opacity:0}8%{opacity:1}88%{opacity:1}94%,100%{opacity:0}}
    @keyframes draw{0%{stroke-dashoffset:1200}30%{stroke-dashoffset:0}88%{stroke-dashoffset:0}94%,100%{stroke-dashoffset:1200}}
    @keyframes sweep{0%,16%{transform:translateX(0);opacity:0}22%{opacity:1}40%,100%{transform:translateX(820px);opacity:0}}
    @media (prefers-reduced-motion:reduce){.pop,.fade,.draw{animation:none;opacity:1;transform:none;stroke-dashoffset:0}.sweep{animation:none;opacity:0}}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img">
<style>${css}</style>
<rect x="1" y="1" width="${width - 2}" height="${height - 2}" rx="18" fill="${theme.bg}" stroke="${theme.border}" stroke-width="2"/>
${body}
</svg>
`;
}
const delay = (i, step = 0.035, cap = 2.4) => `style="animation-delay:${Math.min(i * step, cap).toFixed(2)}s"`;
const sq = (x, y, size, fill, i, rx = 2) =>
  `<rect class="pop" ${delay(i)} x="${x}" y="${y}" width="${size}" height="${size}" rx="${rx}" fill="${fill}"/>`;
const sampleLabel = (theme, x, y) => data.sample
  ? `<text class="sub fade" x="${x}" y="${y}" font-size="15" text-anchor="end">Sample data</text>` : '';
// Red square mark before card headings (instead of a $ prompt sign).
const headingMark = (theme, x, y) =>
  `<rect class="pop" x="${x}" y="${y}" width="20" height="20" rx="5" fill="${theme.squares[3]}"/>`;

// 5x7 pixel font for the header name (A-Z, space)
const PIXEL = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11100', '10010', '10001', '10001', '10001', '10010', '11100'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  J: ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '10101', '01010'],
  X: ['10001', '01010', '00100', '00100', '00100', '01010', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};

// Face: photo -> 56x56 brightness grid (0 = lightest .. 6 = darkest feature).
// Finer than the original 40x40 so facial features actually read at card size.
const FACE_N = 56;
async function faceGrid() {
  const avatar = path.join(root, 'avatar.jpg');
  if (!existsSync(avatar)) {
    const saved = path.join(root, 'face.json');
    return existsSync(saved) ? JSON.parse(await readFile(saved, 'utf8')) : null;
  }
  const meta = await sharp(avatar).metadata();
  const side = Math.floor(Math.min(meta.width, meta.height) * 0.87);
  const { data: px, info } = await sharp(avatar)
    .extract({ left: Math.floor((meta.width - side) / 2), top: 0, width: side, height: side })
    .resize(FACE_N, FACE_N, { fit: 'cover' }).greyscale().clahe({ width: 8, height: 8 }).linear(1.25, -30).raw()
    .toBuffer({ resolveWithObject: true });
  const grid = [];
  for (let y = 0; y < FACE_N; y++) {
    const row = [];
    for (let x = 0; x < FACE_N; x++) {
      const v = px[y * info.width + x]; // 0 dark .. 255 light
      row.push(Math.max(0, Math.min(6, Math.floor((255 - v) / 255 * 7.4))));
    }
    grid.push(row);
  }
  await writeFile(path.join(root, 'face.json'), JSON.stringify(grid));
  return grid;
}

// ---- cards ----
async function headerCard(themeName) {
  const theme = THEMES[themeName];
  const grid = await faceGrid();
  let body = '';
  let i = 0;
  // Face grid, left
  const cell = 6.2, gap = 0.9, x0 = 48, y0 = 12;
  if (grid) {
    // Group squares by shade + animation band into single paths (keeps file small).
    const groups = new Map();
    const n = grid.length;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const level = grid[y][x]; // 0 = lightest in photo, 6 = darkest; palettes flip per theme
      // Elliptical mask: wall/shirt corners become empty squares so the face pops.
      const dx = (x - (n - 1) / 2) / (n * 0.44), dy = (y - n * 0.475) / (n * 0.5);
      const masked = dx * dx + dy * dy > 1;
      const band = Math.floor((x + y) / 11);
      const key = `${masked ? 'bg' : level}-${band}`;
      if (!groups.has(key)) groups.set(key, { fill: masked ? theme.squares[0] : theme.face[level], band, d: '' });
      const px = (x0 + x * (cell + gap)).toFixed(1), py = (y0 + y * (cell + gap)).toFixed(1);
      const r = 1.6, s2 = (cell - 2 * r).toFixed(1);
      groups.get(key).d += `M${(+px + r).toFixed(1)} ${py}h${s2}a${r} ${r} 0 0 1 ${r} ${r}v${s2}a${r} ${r} 0 0 1 -${r} ${r}h-${s2}a${r} ${r} 0 0 1 -${r} -${r}v-${s2}a${r} ${r} 0 0 1 ${r} -${r}Z`;
      i++;
    }
    for (const g of groups.values()) {
      body += `<path class="fade" style="animation-delay:${(g.band * 0.14).toFixed(2)}s" d="${g.d}" fill="${g.fill}"/>`;
    }
  }
  // Name in pixel squares over a random contribution graph, right
  const name = config.name.toUpperCase().slice(0, 8);
  const cols = name.length * 6 - 1, rows = 7;
  const nCell = Math.min(17, 700 / cols), nGap = 4;
  const nx = 500, ny = 92;
  const rand = rng(config.username + name);
  const lit = new Set();
  [...name].forEach((ch, li) => {
    (PIXEL[ch] || PIXEL[' ']).forEach((row, ry) => {
      [...row].forEach((bit, rx) => { if (bit === '1') lit.add(`${li * 6 + rx},${ry}`); });
    });
  });
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const isLit = lit.has(`${x},${y}`);
    const fill = isLit ? theme.squares[3] : theme.squares[Math.floor(rand() * 2)];
    body += sq(nx + x * (nCell + nGap), ny + y * (nCell + nGap), nCell, fill, x * 2 + (isLit ? 30 : 0), 3);
  }
  const nameW = cols * (nCell + nGap), nameH = rows * (nCell + nGap);
  body += `<defs><linearGradient id="sweepGrad" x1="0" x2="1"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0"/><stop offset="0.5" stop-color="#FFFFFF" stop-opacity="0.55"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></linearGradient><clipPath id="nameClip"><rect x="${nx}" y="${ny}" width="${nameW}" height="${nameH}" rx="12"/></clipPath></defs><g clip-path="url(#nameClip)"><rect class="sweep" x="${nx - 190}" y="${ny - 10}" width="170" height="${nameH + 20}" fill="url(#sweepGrad)"/></g>`;
  const textY = ny + rows * (nCell + nGap) + 58;
  body += `
<text class="fade" ${delay(50)} x="${nx}" y="${textY}" font-size="34" font-weight="700">${esc(config.fullName)}</text>
<text class="sub fade" ${delay(56)} x="${nx}" y="${textY + 42}" font-size="23">${esc(config.role)}</text>
<text class="sub fade" ${delay(62)} x="${nx}" y="${textY + 80}" font-size="21">${esc(config.tagline)} · ${esc(config.location)}</text>`;
  return card(1280, 420, theme, body, `${config.fullName} ${config.role} ${config.tagline} ${config.location} ${name}`);
}

async function aboutCard(themeName) {
  const theme = THEMES[themeName];
  let body = `${headingMark(theme, 56, 44)}<text class="fade" x="90" y="64" font-size="26" font-weight="700">git log --graph --oneline</text>`;
  const commits = config.about;
  const top = 118, step = 62;
  body += `<line class="draw" x1="84" y1="${top - 8}" x2="84" y2="${top + step * (commits.length - 1) + 8}" stroke="${theme.squares[3]}" stroke-width="4" stroke-linecap="round"/>`;
  commits.forEach((c, idx) => {
    const y = top + idx * step;
    body += sq(72, y - 12, 24, theme.squares[3], idx * 14, 6);
    body += `<text xml:space="preserve" class="fade" ${delay(idx * 14 + 4)} x="128" y="${y + 2}" font-size="22"><tspan class="accent">${shortHash(c.message)}</tspan>${idx === 0 ? `<tspan class="sub"> (HEAD -&gt; main)</tspan>` : ''}<tspan>  ${esc(c.message)}</tspan></text>`;
    body += `<text class="sub fade" ${delay(idx * 14 + 7)} x="1224" y="${y + 2}" font-size="19" text-anchor="end">${esc(c.date)}</text>`;
  });
  return card(1280, top + step * commits.length + 36, theme, body,
    `git log --graph --oneline (HEAD -> main) ${commits.map((c) => `${shortHash(c.message)} ${c.message} ${c.date}`).join(' ')}`);
}

const ICON_KEYS = {
  Python: 'siPython', Flask: 'siFlask', LangChain: 'siLangchain', LangGraph: 'siLanggraph',
  Django: 'siDjango', MySQL: 'siMysql', 'Scikit-Learn': 'siScikitlearn', React: 'siReact',
  TypeScript: 'siTypescript', JavaScript: 'siJavascript', PostgreSQL: 'siPostgresql',
  SQLite: 'siSqlite', Streamlit: 'siStreamlit', Cloudflare: 'siCloudflare',
  'Hugging Face': 'siHuggingface', Pandas: 'siPandas', NumPy: 'siNumpy',
  HTML5: 'siHtml5', CSS: 'siCss', Git: 'siGit', GitHub: 'siGithub',
  Instagram: 'siInstagram', Email: 'siGmail', Docker: 'siDocker',
  MongoDB: 'siMongodb', 'Node.js': 'siNodedotjs', Express: 'siExpress',
};
function iconSvg(label, x, y, size, theme) {
  const icon = simpleIcons[ICON_KEYS[label]];
  if (!icon) {
    // Simple line/text fallback (e.g. LinkedIn, not in simple-icons)
    const initials = { LinkedIn: 'in', ChromaDB: 'Ch', 'Power BI': 'PB', Azure: 'Az', AWS: 'AW' }[label] || label.slice(0, 2);
    return `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="8" fill="${theme.squares[3]}"/>
<text x="${x + size / 2}" y="${y + size / 2 + size * 0.24}" font-size="${size * 0.52}" font-weight="700" text-anchor="middle" fill="#FFFFFF">${esc(initials)}</text>`;
  }
  const scale = size / 24;
  const [r, g, b] = [0, 2, 4].map((o) => parseInt(icon.hex.slice(o, o + 2), 16));
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  const fill = lum < 0.22 ? theme.text : `#${icon.hex}`;
  return `<g transform="translate(${x} ${y}) scale(${scale})"><path d="${icon.path}" fill="${fill}"/></g>`;
}

async function stackCard(themeName) {
  const theme = THEMES[themeName];
  const tools = config.stack.slice(0, 16);
  let body = `${headingMark(theme, 56, 44)}<text class="fade" x="90" y="64" font-size="26" font-weight="700">ls ~/stack</text>`;
  const tileW = 135.5, tileH = 135.5, gapX = 12, gapY = 14, x0 = 56, y0 = 96;
  tools.forEach((tool, idx) => {
    const x = x0 + (idx % 8) * (tileW + gapX);
    const y = y0 + Math.floor(idx / 8) * (tileH + gapY);
    body += `<g class="pop" ${delay(idx * 6)}>
<rect x="${x}" y="${y}" width="${tileW}" height="${tileH}" rx="14" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1.5"/>
${iconSvg(tool, x + tileW / 2 - 24, y + 24, 48, theme)}
<text x="${x + tileW / 2}" y="${y + tileH - 20}" font-size="17" text-anchor="middle">${esc(tool)}</text></g>`;
  });
  const rows = Math.ceil(tools.length / 8);
  return card(1280, y0 + rows * (tileH + gapY) + 34, theme, body, `ls ~/stack ${tools.join(' ')}`);
}

async function statsCard(themeName) {
  const theme = THEMES[themeName];
  const items = [
    ['Commits', data.stats.commits], ['Pull requests', data.stats.pullRequests],
    ['Issues', data.stats.issues], ['Stars', data.stats.stars], ['Repos', data.stats.repos],
  ];
  let body = `${headingMark(theme, 44, 40)}<text class="fade" x="78" y="60" font-size="25" font-weight="700">Stats</text>${sampleLabel(theme, 586, 60)}`;
  const base = 348, maxH = 168;
  const maxLog = Math.log10(Math.max(...items.map(([, v]) => v), 10) + 1);
  items.forEach(([label, value], idx) => {
    const x = 64 + idx * 112;
    const blocks = Math.max(1, Math.round(Math.log10(value + 1) / maxLog * 8));
    for (let b = 0; b < blocks; b++) {
      body += `<rect class="pop" ${delay(idx * 8 + b * 3)} x="${x}" y="${base - (b + 1) * 26 + 2}" width="54" height="22" rx="4" fill="${theme.squares[Math.min(4, 1 + Math.floor(b / 2))]}"/>`;
    }
    body += `<text class="fade" ${delay(idx * 8 + 20)} x="${x + 27}" y="${base - blocks * 26 - 14}" font-size="25" font-weight="700" text-anchor="middle">${value}</text>`;
    body += `<text class="sub fade" ${delay(idx * 8 + 24)} x="${x + 27}" y="${base + 34}" font-size="16" text-anchor="middle">${esc(label)}</text>`;
  });
  body += `<line x1="44" y1="${base + 8}" x2="586" y2="${base + 8}" stroke="${theme.border}" stroke-width="2"/>`;
  body += `<text class="sub fade" ${delay(70)} x="44" y="404" font-size="15">Commits: last year · PRs &amp; issues: all time</text>`;
  return card(630, 420, theme, body, `Stats Sample data Commits last year PRs and issues all time ${items.map(([l, v]) => `${l} ${v}`).join(' ')}`);
}

async function languagesCard(themeName) {
  const theme = THEMES[themeName];
  const langs = data.languages.slice(0, 5);
  const total = langs.reduce((s, l) => s + l.size, 0) || 1;
  const shares = langs.map((l) => ({ ...l, pct: Math.round(l.size / total * 100) }));
  // Adjust rounding so the 100 squares add up.
  shares[0].pct += 100 - shares.reduce((s, l) => s + l.pct, 0);
  let body = `${headingMark(theme, 44, 40)}<text class="fade" x="78" y="60" font-size="25" font-weight="700">Languages</text>${sampleLabel(theme, 586, 60)}`;
  const cell = 25, gap = 5, x0 = 52, y0 = 88;
  let n = 0;
  for (const lang of shares) {
    for (let k = 0; k < lang.pct && n < 100; k++, n++) {
      body += sq(x0 + (n % 10) * (cell + gap), y0 + Math.floor(n / 10) * (cell + gap), cell, lang.color || theme.squares[3], n, 5);
    }
  }
  shares.forEach((lang, idx) => {
    const y = 112 + idx * 40;
    body += sq(392, y - 17, 20, lang.color || theme.squares[3], 60 + idx * 4, 4);
    body += `<text class="fade" ${delay(64 + idx * 4)} x="424" y="${y}" font-size="19">${esc(lang.name)} <tspan class="sub">${lang.pct}%</tspan></text>`;
  });
  return card(630, 420, theme, body, `Languages Sample data ${shares.map((l) => `${l.name} ${l.pct}%`).join(' ')}`);
}

async function streakCard(themeName) {
  const theme = THEMES[themeName];
  const days = data.contributions.days.slice(-371);
  let body = `${headingMark(theme, 56, 44)}<text class="fade" x="90" y="64" font-size="26" font-weight="700">Contributions</text>${sampleLabel(theme, 1224, 64)}`;
  const cell = 16, gap = 4, x0 = 56, y0 = 96;
  // Align so each column is a week (Sunday first), like GitHub.
  const first = new Date(days[0].date + 'T00:00:00Z');
  const offset = first.getUTCDay();
  // Longest streak window, to light up last.
  let bestStart = 0, bestLen = 0, run = 0, runStart = 0;
  days.forEach((d, idx) => {
    if (d.count > 0) { if (!run) runStart = idx; run++; if (run > bestLen) { bestLen = run; bestStart = runStart; } }
    else run = 0;
  });
  days.forEach((d, idx) => {
    const pos = idx + offset;
    const x = x0 + Math.floor(pos / 7) * (cell + gap);
    const y = y0 + (pos % 7) * (cell + gap);
    const level = d.count === 0 ? 0 : d.count <= 2 ? 1 : d.count <= 5 ? 2 : d.count <= 9 ? 3 : 4;
    const inStreak = idx >= bestStart && idx < bestStart + bestLen;
    body += sq(x, y, cell, theme.squares[level], inStreak ? 90 + (idx - bestStart) * 2 : idx / 6, 3);
  });
  const statsY = y0 + 7 * (cell + gap) + 56;
  const c = data.contributions;
  const fmt = (iso) => { const [yy, mm, dd] = iso.split('-').map(Number);
    return `${dd} ${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][mm - 1]} ${yy}`; };
  const range = `${fmt(days[0].date)} – ${fmt(days.at(-1).date)}`;
  let curEnd = days.length - 1;
  if (days[curEnd].count === 0) curEnd--; // today may simply have none yet
  const curRange = c.currentStreak > 0 && curEnd >= 0
    ? `${fmt(days[Math.max(0, curEnd - c.currentStreak + 1)].date)} – ${fmt(days[curEnd].date)}` : '—';
  const longRange = bestLen > 0
    ? `${fmt(days[bestStart].date)} – ${fmt(days[bestStart + bestLen - 1].date)}` : '—';
  body += `<text xml:space="preserve" class="fade" ${delay(80)} x="56" y="${statsY}" font-size="23"><tspan font-weight="700">${c.total}</tspan><tspan class="sub"> contributions</tspan></text>`;
  body += `<text class="sub fade" ${delay(83)} x="56" y="${statsY + 30}" font-size="16">${range}</text>`;
  body += `<text xml:space="preserve" class="fade" ${delay(86)} x="470" y="${statsY}" font-size="23"><tspan font-weight="700">${c.currentStreak} day</tspan><tspan class="sub"> current streak</tspan></text>`;
  body += `<text class="sub fade" ${delay(89)} x="470" y="${statsY + 30}" font-size="16">${curRange}</text>`;
  body += `<text xml:space="preserve" class="fade" ${delay(92)} x="860" y="${statsY}" font-size="23"><tspan font-weight="700">${c.longestStreak} day</tspan><tspan class="sub"> longest streak</tspan></text>`;
  body += `<text class="sub fade" ${delay(95)} x="860" y="${statsY + 30}" font-size="16">${longRange}</text>`;
  return card(1280, statsY + 76, theme, body,
    `Contributions Sample data ${c.total} contributions ${range} ${c.currentStreak} day current streak ${curRange} ${c.longestStreak} day longest streak ${longRange}`);
}

const LANG_COLORS = { Python: '#3572A5', TypeScript: '#3178c6', JavaScript: '#f1e05a', HTML: '#e34c26', CSS: '#663399' };

async function projectsHeadingCard(themeName) {
  const theme = THEMES[themeName];
  let body = `${headingMark(theme, 56, 42)}<text class="fade" x="90" y="62" font-size="27" font-weight="700">ls ~/projects</text>`;
  for (let i = 0; i < 12; i++) body += sq(430 + i * 30, 40, 20, theme.squares[i % 5], i * 3, 4);
  return card(1280, 96, theme, body, 'ls ~/projects');
}

async function projectCard(themeName, project, idx) {
  const theme = THEMES[themeName];
  // Wrap the one-sentence description to the card width.
  const words = project.description.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    if ((line + ' ' + w).trim().length > 44 && line) { lines.push(line); line = w; }
    else line = (line + ' ' + w).trim();
  }
  if (line) lines.push(line);
  let body = '';
  for (let i = 0; i < 6; i++) body += sq(44 + i * 26, 40, 18, theme.squares[(i + idx) % 5], i * 3, 4);
  body += `<text class="fade" ${delay(10)} x="44" y="112" font-size="27" font-weight="700">${esc(project.name)}</text>`;
  lines.slice(0, 3).forEach((l, li) => {
    body += `<text class="sub fade" ${delay(16 + li * 4)} x="44" y="${152 + li * 32}" font-size="20">${esc(l)}</text>`;
  });
  const metaY = 152 + 3 * 32 + 26; // fixed, so paired cards align
  body += `<circle class="pop" ${delay(34)} cx="54" cy="${metaY - 7}" r="9" fill="${LANG_COLORS[project.language] || theme.squares[3]}"/>`;
  body += `<text class="fade" ${delay(38)} x="74" y="${metaY}" font-size="19">${esc(project.language)}</text>`;
  let tagX = 210;
  for (const tag of project.tags) {
    const w = tag.length * 11 + 26;
    body += `<g class="pop" ${delay(42)}><rect x="${tagX}" y="${metaY - 24}" width="${w}" height="34" rx="17" fill="${theme.squares[0]}" stroke="${theme.border}"/><text x="${tagX + w / 2}" y="${metaY}" font-size="16" text-anchor="middle">${esc(tag)}</text></g>`;
    tagX += w + 12;
  }
  return card(630, 318, theme, body, `${project.name} ${project.description} ${project.language} ${project.tags.join(' ')}`);
}

async function linkCard(themeName, link, idx) {
  const theme = THEMES[themeName];
  const handle = link.url.replace(/\/$/, '').split('/').at(-1);
  const sub = link.label === 'Email' ? link.url.replace('mailto:', '')
    : link.label === 'LinkedIn' ? `in/${handle}` : `@${handle}`;
  const body = `<g class="pop" ${delay(idx * 6)}>
${iconSvg(link.label, 34, 28, 44, theme)}
<text x="96" y="58" font-size="25" font-weight="700">${esc(link.label)}</text>
<text class="sub" x="96" y="88" font-size="19">${esc(sub)}</text></g>`;
  return card(420, 112, theme, body, `${link.label} ${link.url}`);
}

async function footerCard(themeName) {
  const theme = THEMES[themeName];
  let body = `${headingMark(theme, 56, 42)}<text class="fade" x="90" y="62" font-size="24">git push origin main</text>`;
  for (let i = 0; i < 36; i++) {
    body += sq(56 + i * 30, 88, 22, theme.squares[Math.min(4, Math.floor(i / 9) + 1)], i * 2, 5);
  }
  body += `<text class="sub fade" ${delay(80)} x="56" y="156" font-size="21">Everything up-to-date</text>`;
  body += `<text class="sub fade" ${delay(86)} x="1224" y="156" font-size="18" text-anchor="end">@${esc(config.username)}</text>`;
  return card(1280, 190, theme, body, `git push origin main Everything up-to-date @${config.username}`);
}

// ---- render all + README ----
const cardsDir = path.join(root, 'cards');
await mkdir(cardsDir, { recursive: true });

const builders = [
  ['header', headerCard], ['about', aboutCard], ['stack', stackCard],
  ['stats', statsCard], ['languages', languagesCard], ['streak', streakCard],
  ['projects-heading', projectsHeadingCard], ['footer', footerCard],
];
for (const [name, build] of builders) {
  for (const themeName of ['light', 'dark']) {
    await writeFile(path.join(cardsDir, `${name}-${themeName}.svg`), await build(themeName));
  }
}
for (const [idx, project] of config.projects.entries()) {
  for (const themeName of ['light', 'dark']) {
    await writeFile(path.join(cardsDir, `project-${idx + 1}-${themeName}.svg`), await projectCard(themeName, project, idx));
  }
}
for (const [idx, link] of config.links.entries()) {
  for (const themeName of ['light', 'dark']) {
    await writeFile(path.join(cardsDir, `link-${idx + 1}-${themeName}.svg`), await linkCard(themeName, link, idx));
  }
}

const picture = (name, alt, width) =>
  `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg"><source media="(prefers-color-scheme: light)" srcset="profile/cards/${name}-light.svg"><img alt="${esc(alt)}" src="profile/cards/${name}-light.svg" width="${width}"></picture>`;

const projectImgs = config.projects.map((p, i) =>
  `<a href="${p.url}">${picture(`project-${i + 1}`, `${p.name}: ${p.description}`, '49%')}</a>`);
const linkImgs = config.links.map((l, i) =>
  `<a href="${l.url}">${picture(`link-${i + 1}`, l.label, '23%')}</a>`);

const readme = `<!-- Animated profile cards, generated by profile/render.mjs. Edit profile/config.json, not this file. -->
<div align="center">

${picture('header', `${config.fullName} — ${config.role}, ${config.location}`, '100%')}

${picture('about', `About ${config.fullName}`, '100%')}

${picture('stack', `${config.fullName}'s stack: ${config.stack.join(', ')}`, '100%')}

${picture('stats', 'GitHub stats', '49%')}
${picture('languages', 'Top languages', '49%')}

${picture('streak', 'Contribution streak', '100%')}

${picture('projects-heading', 'Projects', '100%')}

${projectImgs[0]}
${projectImgs[1]}

${projectImgs[2]}
${projectImgs[3]}

${linkImgs.join('\n')}

${picture('footer', 'git push origin main — everything up-to-date', '100%')}

</div>
`;
await writeFile(path.join(repoRoot, 'README.md'), readme);
console.log(`Rendered ${builders.length + config.projects.length + config.links.length} cards x2 themes${data.sample ? ' (sample data)' : ''} and wrote README.md`);
