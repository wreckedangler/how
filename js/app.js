import { NODES, BY_ID, TYPES, inputsOf, USED_BY, FEATURED, SYM, PLURAL, load } from './store.js';

await load();

const $ = s => document.querySelector(s);
const SVGNS = 'http://www.w3.org/2000/svg';
const col = id => TYPES[BY_ID[id].type].color;
const sym = id => SYM[id] || BY_ID[id].name.slice(0, 2);
const isLong = id => sym(id).replace(/[₀-₉()]/g, '').length > 3 || sym(id).length > 4;
const FUGEN = ['pfeife','tiegel','pumpe','pulver','schwert','faser','draht','faden','stoff','flasche','kalk','ofen','birne','säule','asche','erz','stein','hammer','wolle','sieb','eisen','stuhl','haut','kohle','sand','lauge','fett','form','balg','teig','zange'];
const hy = name => name.split(' ').map(w => {
  if (w.length < 10) return w;
  const f = FUGEN.find(f => w.toLowerCase().endsWith(f) && w.length - f.length >= 4);
  return f ? w.slice(0, w.length - f.length) + '\u00ad' + w.slice(w.length - f.length) : w;
}).join(' ');
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function closure(id, next) {
  const seen = new Set(), q = [id];
  while (q.length) for (const k of next(q.pop())) if (!seen.has(k)) { seen.add(k); q.push(k); }
  return seen;
}
const ancestors = id => closure(id, x => inputsOf(BY_ID[x]));
const descendants = id => closure(id, x => USED_BY[x] || []);
const TIER = {};
const tier = id => id in TIER ? TIER[id] : (TIER[id] = inputsOf(BY_ID[id]).length ? 1 + Math.max(...inputsOf(BY_ID[id]).map(tier)) : 0);

const med = (id, cls = '') => `<span class="med ${cls} ${isLong(id) ? 'long' : ''} ${sym(id).length >= 3 ? 'mid' : ''}" style="--c:${col(id)}"><i>${tier(id)}</i><em>${sym(id)}</em></span>`;
const LOCK = '<svg class="lock" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';


// ---------------------------------------------------------------- Passform: nichts darf überstehen
// Misst jedes Kürzel und jeden Namen in seiner Kachel und verkleinert die Schrift, bis es passt.
const FIT = [
  ['.med em', el => el.parentElement.clientWidth * 0.8, 6],
  ['.el em', el => el.parentElement.clientWidth - 12, 9],
  ['.el span', el => el.clientWidth, 9, true],
  ['.feat .fsym', el => el.parentElement.clientWidth - 28, 18],
  ['.card b', el => el.clientWidth, 12, true],
  ['.card small', el => el.clientWidth, 9, true],
  ['.heroviz .node', () => 200, 10],
  ['.res b', el => el.parentElement.clientWidth - 150, 12, true],
];
const textW = el => {
  const r = document.createRange(); r.selectNodeContents(el);
  const k = el.offsetWidth ? el.getBoundingClientRect().width / el.offsetWidth : 1; // Zoom des Baums herausrechnen
  return r.getBoundingClientRect().width / (k || 1);
};
function fitText(scope = document) {
  for (const [sel, max, min, wrap] of FIT) for (const el of scope.querySelectorAll(sel)) {
    if (!el.offsetParent && el.offsetWidth === 0) continue;
    el.style.fontSize = ''; el.classList.remove('wrap');
    let fs = parseFloat(getComputedStyle(el).fontSize), lim = max(el), guard = 40;
    while (textW(el) > lim - 1 && fs > min && guard--) { fs -= 0.5; el.style.fontSize = fs + 'px'; }
    // Passt es selbst klein nicht einzeilig: zweizeilig an der Wortfuge trennen statt abschneiden
    if (wrap && textW(el) > lim - 1) { el.style.fontSize = ''; el.classList.add('wrap'); }
  }
}
window.__fitText = fitText;

// ---------------------------------------------------------------- Startseite
function renderHero() {
  // Kleine Live-Szene: Sand + Pottasche + Feuer → Glas
  const ins = [['sand', 14], ['pottasche', 62], ['feuer', 110]];
  const gx = 250, gy = 50;
  const paths = ins.map(([id, y]) => {
    const x1 = 128, y1 = y + 22, x2 = gx - 4, y2 = gy + 31;
    return { id, d: `M${x1},${y1} C${x1 + 60},${y1} ${x2 - 60},${y2} ${x2},${y2}` };
  });
  $('#heroviz').innerHTML = `<div class="stage">
    <svg viewBox="0 0 340 168" width="340" height="168"><defs>${paths.map((p, i) => `<linearGradient id="hg${i}" x1="0" x2="1"><stop offset="0" stop-color="${col(p.id)}"/><stop offset="1" stop-color="${col('glas')}"/></linearGradient>`).join('')}</defs>
      ${paths.map((p, i) => `<path d="${p.d}" stroke="url(#hg${i})" opacity=".55"/>
        <circle r="2.6" fill="${col(p.id)}"><animateMotion dur="2.4s" begin="${i * .5}s" repeatCount="indefinite" path="${p.d}"/></circle>
        <circle r="2" fill="${col(p.id)}" opacity=".6"><animateMotion dur="2.4s" begin="${i * .5 + 1.2}s" repeatCount="indefinite" path="${p.d}"/></circle>`).join('')}
    </svg>
    ${ins.map(([id, y], i) => `<div class="node" style="left:24px;top:${y}px;animation-delay:${i * 90}ms">${med(id)}${esc(BY_ID[id].name)}</div>`).join('')}
    <div class="node goal" style="left:${gx}px;top:${gy - 12}px;animation-delay:320ms">${med('glas', 'big')}Glas</div>
  </div><span class="cap">Live · tippen</span>`;
  $('#heroviz').onclick = () => go('glas', 'needs');
}

// Periodensystem: nach Kategorie gruppiert (oder nach Art, falls keine Kategorien vorhanden)
const CAT_ORDER = ['Lebensmittel','Elektronik','Energie','Transport','Bau','Metall','Chemie','Kunststoff','Textil','Medizin','Kommunikation','Werkstatt','Landwirtschaft','Urtechnik','Alltag'];
let CAT = 'Alle';
const tile = (n, k) => `<button class="el ${n.type === 'tool' ? 'tool' : ''}" data-id="${n.id}" style="--c:${col(n.id)};animation-delay:${Math.min(500, k * 10)}ms">
  <i>${tier(n.id)}</i><em class="${isLong(n.id) ? 'long' : ''}">${sym(n.id)}</em><span>${esc(hy(n.name))}</span></button>`;
function renderTable(cat) {
  CAT = cat;
  const hasCat = NODES.some(n => n.category);
  const sortT = (a, b) => tier(a.id) - tier(b.id) || a.name.localeCompare(b.name);
  let groups;
  if (!hasCat) groups = Object.entries(TYPES).map(([t, info]) => [PLURAL[t], info.color, NODES.filter(n => n.type === t)]);
  else if (cat === 'Alle') groups = CAT_ORDER.map(c => [c, null, NODES.filter(n => n.category === c)]);
  else groups = Object.entries(TYPES).map(([t, info]) => [PLURAL[t], info.color, NODES.filter(n => n.category === cat && n.type === t)]);
  const cats = hasCat ? CAT_ORDER.filter(c => NODES.some(n => n.category === c)) : [];
  $('#cats').innerHTML = cats.length ? ['Alle', ...cats].map(c => `<button class="cat ${c === cat ? 'on' : ''}" data-cat="${c}">${c}<span>${c === 'Alle' ? NODES.length : NODES.filter(n => n.category === c).length}</span></button>`).join('') : '';
  $('#cats').querySelectorAll('[data-cat]').forEach(b => b.onclick = () => { renderTable(b.dataset.cat); b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); });
  let k = 0;
  $('#bytype').innerHTML = groups.filter(g => g[2].length).map(([label, color, list]) => `
    <div class="tsec">${color ? `<span class="tdot" style="--c:${color}"></span>` : ''}${label}<span class="n">${list.length}</span></div>
    <div class="ptable">${list.sort(sortT).map(n => tile(n, k++)).join('')}</div>`).join('');
  $('#bytype').querySelectorAll('[data-id]').forEach(b => b.onclick = () => go(b.dataset.id, 'needs'));
  fitText($('#bytype'));
}

function renderHome() {
  renderHero();
  $('#featured').innerHTML = FEATURED.map((id, i) => {
    const n = BY_ID[id], a = ancestors(id).size;
    return `<button class="feat" data-id="${id}" style="--c:${col(id)};animation-delay:${i * 50}ms">
      <span class="top"><span>${String(tier(id)).padStart(2, '0')}</span><span>${TYPES[n.type].label}</span></span>
      <span class="fsym ${isLong(id) ? 'long' : ''}">${sym(id)}</span><b>${esc(n.name)}</b><small>${a} Bausteine · Stufe ${tier(id)}</small></button>`;
  }).join('');
  $('#total').textContent = `${NODES.length} Dinge`;
  renderTable('Alle');
  document.querySelectorAll('#home [data-id]').forEach(b => b.onclick = () => go(b.dataset.id, 'needs'));
  const q = $('#q');
  q.oninput = () => {
    const s = q.value.trim().toLowerCase();
    const hits = s ? NODES.filter(n => n.name.toLowerCase().includes(s) || sym(n.id).toLowerCase() === s).slice(0, 8) : [];
    $('#results').innerHTML = hits.map((n, i) => `<button class="res" data-id="${n.id}" style="animation-delay:${i * 30}ms">${med(n.id)}<b>${esc(hy(n.name))}</b><small>${TYPES[n.type].label} · Stufe ${tier(n.id)}</small></button>`).join('');
    document.querySelectorAll('#results [data-id]').forEach(b => b.onclick = () => go(b.dataset.id, 'needs'));
    fitText($('#results'));
  };
}

// ---------------------------------------------------------------- Layout
const phone = () => innerWidth < 640;
const DIM = () => phone()
  ? { cw: 146, ch: 58, rw: 250, rh: 90, bw: 116, bh: 42, gx: 10, gy: 76, rowgap: 12, per: 3, bper: 3 }
  : { cw: 184, ch: 64, rw: 280, rh: 96, bw: 128, bh: 44, gx: 18, gy: 90, rowgap: 18, per: 6, bper: 6 };

function layout(root, mode) {
  const kids = id => (mode === 'needs' ? inputsOf(BY_ID[id]) : USED_BY[id] || []);
  // Grundstoffe, die fast überall gebraucht werden, kommen in eine eigene Leiste statt in Dutzende Linien
  const all = closure(root, kids);
  const pc = new Map();
  for (const u of [root, ...all]) for (const c of kids(u)) pc.set(c, (pc.get(c) || 0) + 1);
  const basis = new Set();
  if (mode === 'needs' && all.size > 14)
    for (const id of all) if (['raw', 'energy'].includes(BY_ID[id].type) && pc.get(id) >= 3) basis.add(id);
  const kidsB = id => kids(id).filter(c => !basis.has(c));

  const depth = new Map([[root, 0]]), q = [root];
  while (q.length) {
    const u = q.shift();
    for (const c of kidsB(u)) {
      const d = depth.get(u) + 1;
      if (!depth.has(c) || depth.get(c) < d) { depth.set(c, d); q.push(c); }
    }
  }
  const parents = new Map(), edges = [], basisUsers = new Map([...basis].map(b => [b, new Set()]));
  for (const u of depth.keys()) {
    for (const c of kids(u)) if (basis.has(c)) basisUsers.get(c).add(u);
    for (const c of kidsB(u)) {
      (parents.get(c) || parents.set(c, []).get(c)).push(u);
      const isTool = mode === 'needs' ? (BY_ID[u].tools || []).includes(c) : (BY_ID[c].tools || []).includes(u);
      edges.push({ from: c, to: u, tool: isTool });
    }
  }
  const layers = [];
  for (const [id, d] of depth) (layers[d] ||= []).push(id);

  const D = DIM(), pos = new Map();
  let y = 0;
  layers.forEach((ids, L) => {
    if (L === 0) { pos.set(root, { x: 0, y: 0, w: D.rw, h: D.rh, L }); y = D.rh + D.gy; return; }
    const bary = id => { const ps = parents.get(id) || []; return ps.reduce((a, p) => a + (pos.get(p)?.x ?? 0), 0) / Math.max(1, ps.length); };
    ids.sort((a, b) => bary(a) - bary(b) || BY_ID[a].type.localeCompare(BY_ID[b].type));
    for (let r = 0; r * D.per < ids.length; r++) {
      const row = ids.slice(r * D.per, (r + 1) * D.per);
      row.forEach((id, j) => pos.set(id, { x: (j - (row.length - 1) / 2) * (D.cw + D.gx), y, w: D.cw, h: D.ch, L }));
      y += D.ch + ((r + 1) * D.per < ids.length ? D.rowgap : D.gy);
    }
  });
  let dockY = null;
  if (basis.size) {
    dockY = y - D.gy + 46;
    y = dockY + 30;
    const ids = [...basis].sort((a, b) => basisUsers.get(b).size - basisUsers.get(a).size);
    for (let r = 0; r * D.bper < ids.length; r++) {
      const row = ids.slice(r * D.bper, (r + 1) * D.bper);
      row.forEach((id, j) => pos.set(id, { x: (j - (row.length - 1) / 2) * (D.bw + 10), y, w: D.bw, h: D.bh, L: layers.length, basis: true }));
      y += D.bh + 10;
    }
  }
  let minX = Infinity, maxX = -Infinity, maxY = 0;
  for (const p of pos.values()) { minX = Math.min(minX, p.x - p.w / 2); maxX = Math.max(maxX, p.x + p.w / 2); maxY = Math.max(maxY, p.y + p.h); }
  const pad = 40, top = phone() ? 128 : 140;
  for (const p of pos.values()) { p.x += -minX + pad; p.y += top; }
  return { pos, edges, basis, basisUsers, dockY: dockY === null ? null : dockY + top, W: maxX - minX + pad * 2, H: maxY + top + 90 };
}

// ---------------------------------------------------------------- Baum zeichnen
const S = { root: null, mode: 'needs', L: null, scale: 1, tx: 0, ty: 0, sel: null };
const world = $('#world'), vp = $('#viewport');
const apply = () => { world.style.transform = `translate(${S.tx}px,${S.ty}px) scale(${S.scale})`; };
let partTimer = 0;

function edgeGeom(e) {
  const a = S.L.pos.get(e.from), b = S.L.pos.get(e.to);
  const x1 = a.x, y1 = a.y, x2 = b.x, y2 = b.y + b.h;
  const k = Math.max(30, (y1 - y2) * 0.5);
  return { x1, y1, x2, y2, d: `M${x1},${y1} C${x1},${y1 - k} ${x2},${y2 + k} ${x2},${y2}` };
}

function renderTree() {
  const { root, mode } = S;
  const L = S.L = layout(root, mode);
  const n = BY_ID[root];
  $('#tname').textContent = n.name;
  $('#ttype').textContent = mode === 'needs' ? `${ancestors(root).size} Bausteine · Stufe ${tier(root)}` : `führt zu ${descendants(root).size} Dingen`;
  $('#mode').dataset.m = mode;
  world.style.width = L.W + 'px'; world.style.height = L.H + 'px';
  const svg = $('#edges');
  svg.setAttribute('width', L.W); svg.setAttribute('height', L.H);
  svg.classList.remove('focus');

  const grads = [], halos = [], lines = [], nubs = [];
  L.edges.forEach((e, i) => {
    const g = edgeGeom(e), a = L.pos.get(e.from);
    const ca = col(e.from), cb = col(e.to);
    grads.push(`<linearGradient id="g${i}" gradientUnits="userSpaceOnUse" x1="${g.x1}" y1="${g.y1}" x2="${g.x2}" y2="${g.y2}"><stop offset="0" stop-color="${ca}"/><stop offset="1" stop-color="${cb}"/></linearGradient>`);
    const delay = a.L * 85 + 140;
    halos.push(`<path class="halo" data-i="${i}" d="${g.d}" stroke="url(#g${i})"/>`);
    lines.push(`<path class="e draw ${e.tool ? 'tool' : ''}" data-i="${i}" d="${g.d}" stroke="url(#g${i})" style="animation-delay:${delay}ms"/>`);
    nubs.push(`<circle class="nub" data-i="${i}" cx="${g.x1}" cy="${g.y1}" r="2.8" stroke="${ca}" style="animation-delay:${delay}ms"/>
      <circle class="nub" data-i="${i}" cx="${g.x2}" cy="${g.y2}" r="2.8" stroke="${cb}" style="animation-delay:${delay + 700}ms"/>`);
  });
  svg.innerHTML = `<defs>${grads.join('')}</defs><g>${halos.join('')}</g><g>${lines.join('')}</g><g>${nubs.join('')}</g><g id="parts"></g>`;
  svg.querySelectorAll('path.e.draw').forEach(p => {
    p.style.setProperty('--len', Math.ceil(p.getTotalLength()) + 1);
    p.addEventListener('animationend', () => p.classList.remove('draw'), { once: true });
  });

  const cards = [...L.pos.entries()].map(([id, p], i) => {
    const m = BY_ID[id], isRoot = id === root;
    let sub;
    if (isRoot) sub = `${TYPES[m.type].label}${m.era ? ' · ' + m.era : ''}`;
    else if (p.basis) sub = `in ${L.basisUsers.get(id).size} Schritten`;
    else {
      const cnt = mode === 'needs' ? inputsOf(m).length : (USED_BY[id] || []).length;
      sub = `${TYPES[m.type].label}${cnt ? ` · ${mode === 'needs' ? 'aus' : 'für'} ${cnt}` : ''}`;
    }
    const cls = ['card', m.type === 'tool' ? 'tool' : '', isRoot ? 'root' : '', p.basis ? 'basis' : ''].join(' ');
    return `<button class="${cls}" data-id="${id}" style="left:${p.x - p.w / 2}px;top:${p.y}px;--w:${p.w}px;--h:${p.h}px;--c:${col(id)};animation-delay:${p.L * 85 + (i % 6) * 22}ms">
      ${med(id)}<span class="txt"><b>${esc(hy(m.name))}</b><small>${esc(sub)}</small></span>${m.safety ? LOCK : ''}</button>`;
  });
  if (L.dockY !== null) {
    const w = Math.min(L.W - 80, phone() ? 360 : 520);
    cards.push(`<div class="docklabel" style="left:${(L.W - w) / 2}px;top:${L.dockY}px;width:${w}px;animation-delay:${L.pos.size * 10 + 300}ms">Grundstoffe · fast überall dabei</div>`);
  }
  $('#cards').innerHTML = cards.join('');
  document.querySelectorAll('#cards .card').forEach(c => c.addEventListener('click', () => { if (!moved) select(c.dataset.id); }));
  fitText($('#cards'));

  // Lichtpunkte auf den Verbindungen zum Ziel, sobald die Linien gezeichnet sind
  clearTimeout(partTimer);
  partTimer = setTimeout(() => particles(rootEdges()), 1100);
  home();
}
const rootEdges = () => S.L.edges.map((e, i) => (S.mode === 'needs' ? e.to : e.from) === S.root ? i : -1).filter(i => i >= 0);

function particles(idx) {
  const g = $('#parts'); if (!g) return;
  g.innerHTML = '';
  idx.forEach((i, k) => {
    const e = S.L.edges[i], { d } = edgeGeom(e);
    const reverse = S.mode === 'leads';
    for (let j = 0; j < 2; j++) {
      const c = document.createElementNS(SVGNS, 'circle');
      c.setAttribute('r', j ? 1.9 : 2.7); c.setAttribute('fill', col(reverse ? e.to : e.from)); c.setAttribute('class', 'p');
      const am = document.createElementNS(SVGNS, 'animateMotion');
      am.setAttribute('dur', '2.6s'); am.setAttribute('repeatCount', 'indefinite'); am.setAttribute('path', d);
      am.setAttribute('begin', `${((k * 0.37 + j * 1.3) % 2.6).toFixed(2)}s`);
      if (reverse) { am.setAttribute('keyPoints', '1;0'); am.setAttribute('keyTimes', '0;1'); am.setAttribute('calcMode', 'linear'); }
      c.appendChild(am); g.appendChild(c);
    }
  });
}

function home() {
  const r = vp.getBoundingClientRect(), p = S.L.pos.get(S.root);
  S.scale = phone() ? Math.min(0.9, (innerWidth - 8) / (3 * 156)) : 1;
  S.tx = r.width / 2 - p.x * S.scale;
  S.ty = (phone() ? 120 : 132) - p.y * S.scale;
  apply();
}
function fit() {
  const r = vp.getBoundingClientRect();
  const topPad = 120, botPad = 60;
  S.scale = Math.min(1, (r.width - 16) / S.L.W, (r.height - topPad - botPad) / (S.L.H - 100));
  S.tx = (r.width - S.L.W * S.scale) / 2;
  S.ty = topPad - (S.L.pos.get(S.root).y - 10) * S.scale;
  world.style.transition = 'transform .6s cubic-bezier(.2,.9,.25,1)'; apply();
  setTimeout(() => (world.style.transition = ''), 620);
}

function select(id) {
  S.sel = id;
  const svg = $('#edges');
  svg.classList.add('focus');
  const linked = new Set([id]), hlIdx = [];
  if (S.L.basis.has(id)) for (const u of S.L.basisUsers.get(id)) linked.add(u);
  S.L.edges.forEach((e, i) => {
    const on = e.from === id || e.to === id;
    if (on) { linked.add(e.from); linked.add(e.to); hlIdx.push(i); }
    svg.querySelectorAll(`[data-i="${i}"]`).forEach(p => p.classList.toggle('hl', on));
  });
  document.querySelectorAll('#cards .card').forEach(c => { c.classList.toggle('dim', !linked.has(c.dataset.id)); c.classList.toggle('hl', c.dataset.id === id); });
  particles(hlIdx);
  openSheet(id);
}
function clearSel() {
  if (!S.sel) return;
  S.sel = null;
  $('#edges').classList.remove('focus');
  document.querySelectorAll('#edges .hl').forEach(p => p.classList.remove('hl'));
  document.querySelectorAll('#cards .card').forEach(c => c.classList.remove('dim', 'hl'));
  if (S.L) particles(rootEdges());
}

// ---------------------------------------------------------------- Verschieben & Zoomen
const ptrs = new Map();
let moved = false, startDist = 0, startScale = 1, startMid = null, startT = null;
vp.addEventListener('pointerdown', e => {
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY });
  moved = false;
  if (ptrs.size === 2) {
    const [a, b] = [...ptrs.values()];
    startDist = Math.hypot(a.x - b.x, a.y - b.y); startScale = S.scale;
    startMid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; startT = { tx: S.tx, ty: S.ty };
  }
});
vp.addEventListener('pointermove', e => {
  const p = ptrs.get(e.pointerId); if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y;
  p.x = e.clientX; p.y = e.clientY;
  if (Math.hypot(p.x - p.sx, p.y - p.sy) > 6) { moved = true; if (!vp.hasPointerCapture(e.pointerId)) vp.setPointerCapture(e.pointerId); }
  if (ptrs.size === 1 && moved) { S.tx += dx; S.ty += dy; apply(); }
  else if (ptrs.size === 2) {
    const [a, b] = [...ptrs.values()];
    const r = vp.getBoundingClientRect();
    const ns = Math.min(2.2, Math.max(0.2, startScale * Math.hypot(a.x - b.x, a.y - b.y) / startDist));
    const mx = startMid.x - r.left, my = startMid.y - r.top;
    S.tx = mx - (mx - startT.tx) * ns / startScale; S.ty = my - (my - startT.ty) * ns / startScale; S.scale = ns; apply();
  }
});
const up = e => { ptrs.delete(e.pointerId); };
vp.addEventListener('pointerup', up); vp.addEventListener('pointercancel', up);
vp.addEventListener('wheel', e => {
  e.preventDefault();
  const r = vp.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
  const ns = Math.min(2.2, Math.max(0.2, S.scale * Math.exp(-e.deltaY * 0.0015)));
  S.tx = mx - (mx - S.tx) * ns / S.scale; S.ty = my - (my - S.ty) * ns / S.scale; S.scale = ns; apply();
}, { passive: false });

// ---------------------------------------------------------------- Detailblatt
const chip = id => `<button class="chip" data-go="${id}">${med(id, 'xs')}${esc(BY_ID[id].name)}</button>`;
function openSheet(id) {
  const n = BY_ID[id], t = TYPES[n.type], used = USED_BY[id] || [];
  const locked = n.safety === 1;
  $('#sheetbody').innerHTML = `
    <div class="dhead">${med(id, 'big')}
      <div><span class="pill" style="--c:${t.color}"><span class="tdot"></span>${t.label}${n.era ? ` <span class="era">${esc(n.era)}</span>` : ''}</span><h3>${esc(n.name)}</h3></div></div>
    <div class="stats"><div><b>${tier(id)}</b><span>Stufe</span></div><div><b>${ancestors(id).size}</b><span>Bausteine</span></div><div><b>${descendants(id).size}</b><span>führt zu</span></div></div>
    <p class="desc">${esc(n.desc || '')}</p>
    ${n.auto ? `<span class="autonote">${n.checked ? 'Automatisch erstellt · unabhängig nachgeprüft' : 'Automatisch erstellt · Nachprüfung ausstehend'}</span>` : ''}
    ${n.warn ? `<span class="warn">⚠︎ ${esc(n.warn)}</span>` : ''}
    ${locked ? `<div class="safe"><svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg><span>Die Herstellung zeigen wir bewusst nur in der Übersicht: welche Stoffe beteiligt sind, aber keine Mengen und keine Arbeitsschritte.</span></div>` : ''}
    ${n.needs?.length ? `<div class="dsec">Braucht</div><div class="chips">${n.needs.map(chip).join('')}</div>`
      : (n.type === 'raw' ? '<div class="dsec">Herkunft</div><p class="desc" style="margin:0">Rohstoff aus der Natur: gefunden, abgebaut oder geerntet. Hier beginnt jede Kette.</p>' : '')}
    ${n.tools?.length ? `<div class="dsec">Mit Werkzeug</div><div class="chips">${n.tools.map(chip).join('')}</div>` : ''}
    ${!locked && n.cond?.length ? `<div class="dsec">Bedingungen</div><div class="conds">${n.cond.map(c => `<span class="cond">${esc(c)}</span>`).join('')}</div>` : ''}
    ${!locked && n.steps?.length ? `<div class="dsec">So entsteht es</div><ol class="steps">${n.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}
    ${used.length ? `<div class="dsec">Wird gebraucht für</div><div class="chips">${used.map(chip).join('')}</div>` : ''}
    <div class="actions">
      <button class="btn primary" data-tree="needs">Was es braucht</button>
      <button class="btn" data-tree="leads">Was daraus entsteht</button>
    </div>`;
  $('#sheetbody').querySelectorAll('[data-go]').forEach(b => b.onclick = () => { closeSheet(); go(b.dataset.go, S.mode || 'needs'); });
  $('#sheetbody').querySelectorAll('[data-tree]').forEach(b => b.onclick = () => { closeSheet(); go(id, b.dataset.tree); });
  $('#scrim').classList.remove('hidden');
  fitText($('#sheetbody'));
  $('#sheet').scrollTop = 0;
  requestAnimationFrame(() => $('#sheet').classList.add('open'));
}
function closeSheet() { $('#sheet').classList.remove('open'); $('#scrim').classList.add('hidden'); clearSel(); }
$('#scrim').onclick = closeSheet;
let sy0 = null;
$('#sheet').addEventListener('touchstart', e => { sy0 = $('#sheet').scrollTop <= 0 ? e.touches[0].clientY : null; }, { passive: true });
$('#sheet').addEventListener('touchmove', e => { if (sy0 !== null && e.touches[0].clientY - sy0 > 70) { sy0 = null; closeSheet(); } }, { passive: true });

// ---------------------------------------------------------------- Navigation
function go(id, mode) { location.hash = `#/${id}/${mode}`; }
function route() {
  if ($('#sheet').classList.contains('open')) closeSheet();
  const [, id, mode] = location.hash.split('/');
  if (id && BY_ID[id]) {
    $('#home').classList.add('hidden'); $('#tree').classList.remove('hidden');
    S.root = id; S.mode = mode === 'leads' ? 'leads' : 'needs';
    renderTree();
  } else {
    clearTimeout(partTimer);
    $('#tree').classList.add('hidden'); $('#home').classList.remove('hidden');
    fitText($('#home'));
  }
}
$('#back').onclick = () => { closeSheet(); location.hash = ''; };
$('#fit').onclick = fit;
document.querySelectorAll('#mode button').forEach(b => b.onclick = () => go(S.root, b.dataset.m));
$('#legend').innerHTML = Object.values(TYPES).map(t => `<span><span class="tdot" style="--c:${t.color}"></span>${t.label}</span>`).join('') + '<span><span class="dash"></span>Werkzeug</span>';
window.addEventListener('hashchange', route);
let lastW = innerWidth;
window.addEventListener('resize', () => {
  if (Math.abs(innerWidth - lastW) < 40) return;
  lastW = innerWidth;
  if (S.root && !$('#tree').classList.contains('hidden')) renderTree();
});

renderHome();
route();
document.fonts?.ready.then(() => fitText());
