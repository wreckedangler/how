import { NODES, BY_ID, TYPES, inputsOf, USED_BY, FEATURED } from '../data/graph.js';

const $ = s => document.querySelector(s);
const col = id => TYPES[BY_ID[id].type].color;
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function closure(id, next) {
  const seen = new Set(), q = [id];
  while (q.length) for (const k of next(q.pop())) if (!seen.has(k)) { seen.add(k); q.push(k); }
  return seen;
}
const ancestors = id => closure(id, x => inputsOf(BY_ID[x]));
const descendants = id => closure(id, x => USED_BY[x] || []);

// ---------------------------------------------------------------- Startseite
function renderHome() {
  $('#featured').innerHTML = FEATURED.map((id, i) => {
    const n = BY_ID[id], a = ancestors(id).size;
    return `<button class="tile" data-id="${id}" style="--c:${col(id)};animation-delay:${i * 45}ms">
      <span class="ico">${n.icon}</span><b>${esc(n.name)}</b><small>${a} Bausteine bis zum Rohstoff</small><span class="bar1"></span></button>`;
  }).join('');
  $('#bytype').innerHTML = Object.entries(TYPES).map(([t, info]) => `
    <div class="tsec"><span class="tdot" style="--c:${info.color}"></span>${info.label}</div>
    <div class="chips">${NODES.filter(n => n.type === t).map(n => `<button class="chip ${t === 'tool' ? 'tool' : ''}" data-id="${n.id}"><i>${n.icon}</i>${esc(n.name)}</button>`).join('')}</div>`).join('');
  document.querySelectorAll('#home [data-id]').forEach(b => b.onclick = () => go(b.dataset.id, 'needs'));
  const q = $('#q');
  q.oninput = () => {
    const s = q.value.trim().toLowerCase();
    const hits = s ? NODES.filter(n => n.name.toLowerCase().includes(s)).slice(0, 6) : [];
    $('#results').innerHTML = hits.map(n => `<button class="res" data-id="${n.id}"><span style="font-size:22px">${n.icon}</span><b>${esc(n.name)}</b>
      <small style="color:var(--ink3)">${TYPES[n.type].label}</small><span class="tdot" style="--c:${col(n.id)}"></span></button>`).join('');
    document.querySelectorAll('#results [data-id]').forEach(b => b.onclick = () => go(b.dataset.id, 'needs'));
  };
}

// ---------------------------------------------------------------- Layout
const phone = () => innerWidth < 640;
const DIM = () => phone()
  ? { cw: 156, ch: 58, rw: 236, rh: 80, gx: 12, gy: 74, rowgap: 14, per: 4 }
  : { cw: 178, ch: 62, rw: 260, rh: 86, gx: 16, gy: 84, rowgap: 16, per: 6 };

function layout(root, mode) {
  const kids = id => (mode === 'needs' ? inputsOf(BY_ID[id]) : USED_BY[id] || []);
  // Längster Pfad = Ebene. Gemeinsam genutzte Dinge landen so auf ihrer tiefsten Ebene.
  const depth = new Map([[root, 0]]), q = [root];
  while (q.length) {
    const u = q.shift();
    for (const c of kids(u)) {
      const d = depth.get(u) + 1;
      if (!depth.has(c) || depth.get(c) < d) { depth.set(c, d); q.push(c); }
    }
  }
  const parents = new Map();
  const edges = [];
  for (const u of depth.keys()) for (const c of kids(u)) {
    (parents.get(c) || parents.set(c, []).get(c)).push(u);
    const isTool = mode === 'needs' ? (BY_ID[u].tools || []).includes(c) : (BY_ID[c].tools || []).includes(u);
    edges.push({ from: c, to: u, tool: isTool });
  }
  const layers = [];
  for (const [id, d] of depth) (layers[d] ||= []).push(id);

  const D = DIM(), pos = new Map();
  let y = 0;
  layers.forEach((ids, L) => {
    if (L === 0) { pos.set(root, { x: 0, y: 0, w: D.rw, h: D.rh, L }); y = D.rh + D.gy; return; }
    // Reihenfolge nach Schwerpunkt der Eltern (weniger Kreuzungen)
    const bary = id => { const ps = parents.get(id) || []; return ps.reduce((a, p) => a + (pos.get(p)?.x ?? 0), 0) / Math.max(1, ps.length); };
    ids.sort((a, b) => bary(a) - bary(b) || BY_ID[a].type.localeCompare(BY_ID[b].type));
    for (let r = 0; r * D.per < ids.length; r++) {
      const row = ids.slice(r * D.per, (r + 1) * D.per);
      row.forEach((id, j) => pos.set(id, { x: (j - (row.length - 1) / 2) * (D.cw + D.gx), y, w: D.cw, h: D.ch, L }));
      y += D.ch + ((r + 1) * D.per < ids.length ? D.rowgap : D.gy);
    }
  });
  // Normalisieren
  let minX = Infinity, maxX = -Infinity, maxY = 0;
  for (const p of pos.values()) { minX = Math.min(minX, p.x - p.w / 2); maxX = Math.max(maxX, p.x + p.w / 2); maxY = Math.max(maxY, p.y + p.h); }
  const pad = 40;
  for (const p of pos.values()) { p.x += -minX + pad; p.y += pad; }
  return { pos, edges, W: maxX - minX + pad * 2, H: maxY + pad * 2, layers: layers.length };
}

// ---------------------------------------------------------------- Baum zeichnen
const S = { root: null, mode: 'needs', L: null, scale: 1, tx: 0, ty: 0, sel: null };
const world = $('#world'), vp = $('#viewport');
const apply = () => { world.style.transform = `translate(${S.tx}px,${S.ty}px) scale(${S.scale})`; };

function renderTree() {
  const { root, mode } = S;
  const L = S.L = layout(root, mode);
  const n = BY_ID[root];
  $('#tname').textContent = n.name;
  $('#ttype').textContent = mode === 'needs' ? `${ancestors(root).size} Dinge nötig` : `${descendants(root).size} Dinge entstehen daraus`;
  document.querySelectorAll('#mode button').forEach(b => b.classList.toggle('on', b.dataset.m === mode));
  world.style.width = L.W + 'px'; world.style.height = L.H + 'px';
  const svg = $('#edges');
  svg.setAttribute('width', L.W); svg.setAttribute('height', L.H);
  svg.classList.remove('focus');

  // Verbindungen: vom Bestandteil (unten) zum Ergebnis (oben)
  svg.innerHTML = L.edges.map((e, i) => {
    const a = L.pos.get(e.from), b = L.pos.get(e.to);
    const x1 = a.x, y1 = a.y, x2 = b.x, y2 = b.y + b.h;
    const k = Math.max(30, (y1 - y2) * 0.5);
    const d = `M${x1},${y1} C${x1},${y1 - k} ${x2},${y2 + k} ${x2},${y2}`;
    const c = col(mode === 'needs' ? e.from : e.to);
    const delay = (a.L * 90 + 120) + 'ms';
    const rootEdge = e.to === root;
    return `<path class="base draw ${e.tool ? 'tool' : ''}" data-i="${i}" d="${d}" stroke="${c}" style="animation-delay:${delay}"></path>
      <path class="flow ${rootEdge ? 'on' : ''}" data-i="${i}" d="${d}" stroke="${c}"></path>`;
  }).join('');
  svg.querySelectorAll('path.draw').forEach(p => {
    const len = p.getTotalLength(); p.style.setProperty('--len', len);
    if (p.classList.contains('tool')) { p.addEventListener('animationend', () => { p.classList.remove('draw'); p.style.strokeDasharray = ''; }, { once: true }); }
  });

  // Karten
  $('#cards').innerHTML = [...L.pos.entries()].map(([id, p], i) => {
    const m = BY_ID[id], isRoot = id === root;
    const cnt = mode === 'needs' ? inputsOf(m).length : (USED_BY[id] || []).length;
    const sub = isRoot ? (m.era || TYPES[m.type].label)
      : `${TYPES[m.type].label}${cnt ? ` · ${mode === 'needs' ? 'braucht' : 'für'} ${cnt}` : ''}`;
    return `<button class="card ${m.type === 'tool' ? 'tool' : ''} ${isRoot ? 'root' : ''} ${m.safety ? 'safe1' : ''}" data-id="${id}"
      style="left:${p.x - p.w / 2}px;top:${p.y}px;--w:${p.w}px;--h:${p.h}px;--c:${col(id)};animation-delay:${p.L * 90 + (i % 6) * 25}ms">
      <span class="ico">${m.icon}</span><span class="txt"><b>${esc(m.name)}</b><small>${esc(sub)}</small></span>${m.safety ? '<span class="lock">🔒</span>' : ''}</button>`;
  }).join('');
  document.querySelectorAll('#cards .card').forEach(c => {
    c.addEventListener('click', () => { if (!moved) select(c.dataset.id); });
  });
  home();
}

// Startansicht: Ziel oben zentriert, gut lesbar
function home() {
  const r = vp.getBoundingClientRect(), p = S.L.pos.get(S.root);
  S.scale = phone() ? 0.86 : 1;
  S.tx = r.width / 2 - p.x * S.scale; S.ty = 18 - (p.y - 40) * S.scale;
  apply();
}
function fit() {
  const r = vp.getBoundingClientRect();
  S.scale = Math.min(1, (r.width - 16) / S.L.W, (r.height - 16) / S.L.H);
  S.tx = (r.width - S.L.W * S.scale) / 2; S.ty = Math.max(8, (r.height - S.L.H * S.scale) / 2);
  world.style.transition = 'transform .45s cubic-bezier(.2,.9,.3,1)'; apply();
  setTimeout(() => (world.style.transition = ''), 460);
}

function select(id) {
  S.sel = id;
  const svg = $('#edges');
  svg.classList.add('focus');
  const linked = new Set([id]);
  S.L.edges.forEach((e, i) => {
    const on = e.from === id || e.to === id;
    if (on) { linked.add(e.from); linked.add(e.to); }
    svg.querySelectorAll(`[data-i="${i}"]`).forEach(p => p.classList.toggle('hl', on));
  });
  document.querySelectorAll('#cards .card').forEach(c => { c.classList.toggle('dim', !linked.has(c.dataset.id)); c.classList.toggle('hl', c.dataset.id === id); });
  openSheet(id);
}
function clearSel() {
  S.sel = null;
  $('#edges').classList.remove('focus');
  document.querySelectorAll('#edges .hl').forEach(p => p.classList.remove('hl'));
  document.querySelectorAll('#cards .card').forEach(c => c.classList.remove('dim', 'hl'));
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
const chip = id => { const m = BY_ID[id]; return `<button class="chip ${m.type === 'tool' ? 'tool' : ''}" data-go="${id}"><span class="tdot" style="--c:${col(id)}"></span><i>${m.icon}</i>${esc(m.name)}</button>`; };
function openSheet(id) {
  const n = BY_ID[id], t = TYPES[n.type], used = USED_BY[id] || [];
  const locked = n.safety === 1;
  $('#sheetbody').innerHTML = `
    <div class="dhead" style="--c:${t.color}"><span class="ico">${n.icon}</span>
      <div><h3>${esc(n.name)}</h3><span class="pill"><span class="tdot"></span>${t.label}${n.era ? ` <span class="era">· ${esc(n.era)}</span>` : ''}</span></div></div>
    <p class="desc">${esc(n.desc || '')}</p>
    ${n.warn ? `<span class="warn">⚠︎ ${esc(n.warn)}</span>` : ''}
    ${locked ? `<div class="safe">🔒 Die Herstellung zeigen wir bewusst nur in der Übersicht: welche Stoffe beteiligt sind, aber keine Mengen und keine Arbeitsschritte.</div>` : ''}
    ${n.needs?.length ? `<div class="dsec">Braucht</div><div class="chips">${n.needs.map(chip).join('')}</div>` : (n.type === 'raw' ? '<div class="dsec">Herkunft</div><p class="desc" style="margin:0">Rohstoff aus der Natur, er wird gefunden, abgebaut oder geerntet.</p>' : '')}
    ${n.tools?.length ? `<div class="dsec">Mit Werkzeug</div><div class="chips">${n.tools.map(chip).join('')}</div>` : ''}
    ${!locked && n.cond?.length ? `<div class="dsec">Bedingungen</div><div class="conds">${n.cond.map(c => `<span class="cond">🌡 ${esc(c)}</span>`).join('')}</div>` : ''}
    ${!locked && n.steps?.length ? `<div class="dsec">So entsteht es</div><ol class="steps">${n.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}
    ${used.length ? `<div class="dsec">Wird gebraucht für</div><div class="chips">${used.map(chip).join('')}</div>` : ''}
    <div class="actions">
      <button class="btn primary" data-tree="needs">Was es braucht</button>
      <button class="btn" data-tree="leads">Was daraus entsteht</button>
    </div>`;
  $('#sheetbody').querySelectorAll('[data-go]').forEach(b => b.onclick = () => { closeSheet(); go(b.dataset.go, S.mode || 'needs'); });
  $('#sheetbody').querySelectorAll('[data-tree]').forEach(b => b.onclick = () => { closeSheet(); go(id, b.dataset.tree); });
  $('#scrim').classList.remove('hidden');
  $('#sheet').scrollTop = 0;
  requestAnimationFrame(() => $('#sheet').classList.add('open'));
}
function closeSheet() { $('#sheet').classList.remove('open'); $('#scrim').classList.add('hidden'); clearSel(); }
$('#scrim').onclick = closeSheet;
// Blatt nach unten wischen schliesst es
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
    $('#tree').classList.add('hidden'); $('#home').classList.remove('hidden');
  }
}
$('#back').onclick = () => { closeSheet(); location.hash = ''; };
$('#fit').onclick = fit;
document.querySelectorAll('#mode button').forEach(b => b.onclick = () => go(S.root, b.dataset.m));
$('#legend').innerHTML = Object.values(TYPES).map(t => `<span><span class="tdot" style="--c:${t.color}"></span>${t.label}</span>`).join('') + '<span><span class="dash"></span>Werkzeug</span>';
window.addEventListener('hashchange', route);
let lastW = innerWidth;
window.addEventListener('resize', () => {
  if (Math.abs(innerWidth - lastW) < 40) return; // Adressleiste etc. ignorieren
  lastW = innerWidth;
  if (S.root && !$('#tree').classList.contains('hidden')) renderTree();
});

renderHome();
route();
