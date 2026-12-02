import { NODES, BY_ID, TYPES, inputsOf, USED_BY, FEATURED, SYM, PLURAL, load } from './store.js';

// Mit Zwischenspeicher sofort starten, sonst Platzhalter zeigen, bis die Daten da sind
const BOOT = load();
if (!BOOT.cached) await BOOT.refresh;

const $ = s => document.querySelector(s);
const SVGNS = 'http://www.w3.org/2000/svg';
const col = id => TYPES[BY_ID[id].type].color;
const sym = id => SYM[id] || BY_ID[id].name.slice(0, 2);
// Formeln: tiefgestellte Ziffern mit den Ziffern der Schrift setzen (Fraunces hat keine ₂-Zeichen)
const SUBS = '₀₁₂₃₄₅₆₇₈₉';
const symHTML = id => esc(sym(id)).replace(/[₀-₉]+/g, m => `<sub>${[...m].map(c => SUBS.indexOf(c)).join('')}</sub>`).replace(/⁻/g, '<sup>−</sup>');
const isLong = id => sym(id).replace(/[₀-₉()]/g, '').length > 3 || sym(id).length > 4;
// Deutsche Silbentrennung (vereinfacht): weiche Trennstellen an Silbengrenzen, damit lange Wörter
// wie «Verbrennungsmotor» sauber umbrechen statt abgeschnitten zu werden.
const VOW = 'aeiouäöüyAEIOUÄÖÜY';
const DIGRAPH = ['sch', 'ch', 'ck', 'ph', 'th', 'qu', 'ie', 'ei', 'ai', 'au', 'eu', 'äu'];
const ONSET = new Set(['bl', 'br', 'dr', 'fl', 'fr', 'gl', 'gr', 'kl', 'kr', 'pl', 'pr', 'tr', 'pf', 'zw', 'schl', 'schr', 'schw', 'schm', 'schn', 'str', 'spr', 'st']);
function sylWord(w) {
  if (w.length < 6 || /[^A-Za-zÄÖÜäöüß]/.test(w)) return w;
  const t = [];
  for (let i = 0; i < w.length;) {
    const d = DIGRAPH.find(g => w.slice(i, i + g.length).toLowerCase() === g);
    t.push(w.slice(i, i + (d ? d.length : 1))); i += d ? d.length : 1;
  }
  const v = x => VOW.includes(x[0]);
  const cut = new Set();
  for (let k = 1; k < t.length - 1; k++) {
    if (v(t[k]) || !v(t[k + 1])) continue;           // Konsonant vor Vokal = Silbenanfang
    let at = k;
    if (k >= 2 && !v(t[k - 1]) && ONSET.has((t[k - 1] + t[k]).toLowerCase())) at = k - 1; // «bren», «pfei»
    if (!t.slice(0, at).some(v)) continue;            // vorne braucht es einen Vokal
    const pre = t.slice(0, at).join('').length, post = w.length - pre;
    if (pre >= 3 && post >= 3) cut.add(at);
  }
  return t.map((x, i) => (cut.has(i) ? '­' : '') + x).join('');
}
// Zusammengesetzte Wörter zuerst in ihre Teile zerlegen (Dampf|lokomotive), dann Silben je Teil
const PARTS = ['lokomotive','anlage','maschine','apparat','gestein','stein','stoff','farb','ofen','eisen','säure','pfeife','tiegel','motor','zelle','faser',
  'draht','faden','flasche','pulver','pumpe','reaktor','platte','schirm','kessel','turbine','sprecher','bohnen','blätter','pflanzen','fass','presse','brett',
  'rübe','garn','nadel','pfanne','topf','bürste','tüte','schiff','wolle','kohle','erz','lauge','beton','glas','silizium','kalk','asche','haut','sieb','stuhl',
  'form','balg','teig','zange','hammer','birne','säule','schwert','sand','fett','öl','wachs','harz','schimmel','kautschuk','russ','gummi','salz','zucker',
  'milch','mehl','brot','wasser','luft','gas','dampf','strom','licht','bogen','grafie','leiter','kunst','dünger','wafer','chip','akku','zeug','werk','rad',
  'bank','stahl','blech','guss','druck','presse','schmelz','spritz','giess','dreh','rohr','glanz','gold','silber','kupfer','zinn','zink','blei','papier','leder','cracker'];
function splitCompound(w) {
  const lw = w.toLowerCase();
  for (const p of [...PARTS].sort((a, b) => b.length - a.length)) {
    if (lw.endsWith(p) && w.length - p.length >= 3) {
      const head = w.slice(0, w.length - p.length), tail = w.slice(w.length - p.length);
      return [...splitCompound(head), tail];
    }
  }
  return [w];
}
const hyWord = w => (w.length < 8 ? w : splitCompound(w).map(sylWord).join('­'));
const hy = name => name.split(/(\s|-)/).map(hyWord).join('');
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function closure(id, next) {
  const seen = new Set(), q = [id];
  while (q.length) for (const k of next(q.pop())) if (!seen.has(k)) { seen.add(k); q.push(k); }
  return seen;
}
// Werkzeuge und Anlagen sind Endpunkte: Man braucht sie, aber woraus sie selbst bestehen, ist ein eigener Baum.
const isTool = id => BY_ID[id].type === 'tool';
const ancestors = id => closure(id, x => (x === id || !isTool(x) ? inputsOf(BY_ID[x]) : []));
const descendants = id => closure(id, x => USED_BY[x] || []);
const TIER = {};
// Stufe = Verarbeitungsschritte entlang der Bestandteile (Werkzeuge verlängern die Kette nicht)
const tier = id => {
  if (id in TIER) return TIER[id];
  const n = BY_ID[id], needs = n.needs || [];
  return (TIER[id] = needs.length ? 1 + Math.max(...needs.map(tier)) : (n.tools || []).length ? 1 : 0);
};

const med = (id, cls = '') => `<span class="med ${cls} ${isLong(id) ? 'long' : ''} ${sym(id).length >= 3 ? 'mid' : ''}" style="--c:${col(id)}"><i>${tier(id)}</i><em>${symHTML(id)}</em></span>`;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// Medaillon fängt kurz Licht wie eine Metallplakette
function glint(el, delay = 0) {
  if (!el || calm()) return;
  setTimeout(() => { el.classList.remove('glint'); void el.offsetWidth; el.classList.add('glint'); setTimeout(() => el.classList.remove('glint'), 1100); }, delay);
}
// Zahl zählt sanft hoch
function countUp(el, to, ms = 800, delay = 0) {
  if (!el) return;
  if (calm() || to < 2) { el.textContent = to; return; }
  el.textContent = '0';
  setTimeout(() => {
    const t0 = performance.now();
    const step = now => { const k = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - k, 3); el.textContent = Math.round(to * e); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }, delay);
}
const LOCK = '<svg class="lock" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';


// ---------------------------------------------------------------- Passform: nichts darf überstehen
// Misst jedes Kürzel und jeden Namen in seiner Kachel und verkleinert die Schrift, bis es passt.
const FIT = [
  ['.med em', el => el.parentElement.clientWidth * 0.8, 6],
  ['.el em', el => el.parentElement.clientWidth - 12, 9],
  ['.el span', el => el.clientWidth, 9, true],
  ['.feat .fsym', el => el.parentElement.clientWidth - 28, 18],
  ['.card:not(.basis) b', el => el.clientWidth, 12, true],
  ['.card.basis b', el => el.clientWidth, 9],
  ['.card:not(.basis) small', el => el.clientWidth, 9, true],
  ['.card.basis small', el => el.clientWidth, 8],
  ['.heroviz .node', () => 200, 10],
  ['.bartitle b', el => el.clientWidth, 13],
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
    if (wrap && textW(el) > lim - 1) {
      el.style.fontSize = ''; el.classList.add('wrap');
      // Auch umgebrochen zu lang (z. B. drei Zeilen nötig): Schrift weiter verkleinern
      let f2 = parseFloat(getComputedStyle(el).fontSize), g2 = 30;
      while ((el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1) && f2 > min - 1.5 && g2--) { f2 -= 0.5; el.style.fontSize = f2 + 'px'; }
    }
  }
}
window.__fitText = fitText;

// ---------------------------------------------------------------- Startseite
// Startszene: wechselt alle paar Sekunden ihr Beispiel (Zutaten fliessen ins Ding)
const HERO = [
  { goal: 'glas', ins: ['sand', 'pottasche', 'feuer'] },
  { goal: 'brot', ins: ['mehl', 'sauerteig', 'wasser'] },
  { goal: 'bronze', ins: ['kupfer', 'zinn', 'holzkohle'] },
  { goal: 'seife', ins: ['fett', 'lauge', 'salz'] },
  { goal: 'papier', ins: ['stoff', 'leim', 'wasser'] },
];
let heroI = 0, heroTimer = 0;
function heroStage(i) {
  const H = HERO[i], ys = [14, 62, 110], gx = 250, gy = 50;
  const paths = H.ins.map((id, k) => {
    const x1 = 128, y1 = ys[k] + 22, x2 = gx - 4, y2 = gy + 31;
    return { id, d: `M${x1},${y1} C${x1 + 60},${y1} ${x2 - 60},${y2} ${x2},${y2}` };
  });
  return `<div class="stage">
    <svg viewBox="0 0 340 168" width="340" height="168"><defs>${paths.map((p, k) => `<linearGradient id="hg${i}_${k}" x1="0" x2="1"><stop offset="0" stop-color="${col(p.id)}"/><stop offset="1" stop-color="${col(H.goal)}"/></linearGradient>`).join('')}</defs>
      ${paths.map((p, k) => `<path class="hp" d="${p.d}" stroke="url(#hg${i}_${k})" style="animation-delay:${250 + k * 120}ms"/>
        <circle r="2.6" fill="${col(p.id)}" class="hdot"><animateMotion dur="2.4s" begin="${k * .5}s" repeatCount="indefinite" path="${p.d}"/></circle>
        <circle r="2" fill="${col(p.id)}" class="hdot" opacity=".6"><animateMotion dur="2.4s" begin="${k * .5 + 1.2}s" repeatCount="indefinite" path="${p.d}"/></circle>`).join('')}
    </svg>
    ${H.ins.map((id, k) => `<div class="node" style="left:24px;top:${ys[k]}px;animation-delay:${k * 90}ms">${med(id)}${esc(hy(BY_ID[id].name))}</div>`).join('')}
    <div class="node goal" style="left:${gx}px;top:${gy - 12}px;animation-delay:420ms">${med(H.goal, 'big')}${esc(hy(BY_ID[H.goal].name))}</div>
  </div><span class="cap"><span class="hdots">${HERO.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</span>Live · tippen</span>`;
}
function renderHero(i = heroI, animate = false) {
  const box = $('#heroviz');
  const put = () => { heroI = i; box.innerHTML = heroStage(i); fitText(box); glint(box.querySelector('.goal .med'), 900); };
  if (animate && !calm()) { box.classList.add('swap'); setTimeout(() => { put(); box.classList.remove('swap'); }, 380); } else put();
  box.onclick = () => go(HERO[heroI].goal, 'needs', box.querySelector('.goal .med'));
}
function heroCycle(on) {
  clearInterval(heroTimer);
  if (on) heroTimer = setInterval(() => { if (!document.hidden && !$('#home').classList.contains('hidden')) renderHero((heroI + 1) % HERO.length, true); }, 6500);
}

// Periodensystem: nach Kategorie gruppiert (oder nach Art, falls keine Kategorien vorhanden)
const CAT_ORDER = ['Lebensmittel','Elektronik','Energie','Transport','Bau','Metall','Chemie','Kunststoff','Textil','Medizin','Kommunikation','Werkstatt','Landwirtschaft','Urtechnik','Alltag'];
let CAT = 'Alle';
const tile = (n, k) => `<button class="el ${n.type === 'tool' ? 'tool' : ''}" data-id="${n.id}" style="--c:${col(n.id)};animation-delay:${Math.min(500, k * 10)}ms">
  <i>${tier(n.id)}</i><em class="${isLong(n.id) ? 'long' : ''}">${symHTML(n.id)}</em><span>${esc(hy(n.name))}</span></button>`;
let PVIEW = 'stufe', CELL = null, MATRIX_BUILT = false, matrixObs = null;
const TIERNAME = t => (t === 0 ? 'Aus der Natur' : t === 1 ? 'Erste Verarbeitung' : t >= 8 ? 'Hochtechnologie' : '');
function renderTable(cat) {
  CAT = cat;
  const hasCat = NODES.some(n => n.category);
  const pool = !hasCat || cat === 'Alle' ? NODES : NODES.filter(n => n.category === cat);
  const sortT = (a, b) => tier(a.id) - tier(b.id) || a.name.localeCompare(b.name);
  const cats = hasCat ? CAT_ORDER.filter(c => NODES.some(n => n.category === c)) : [];
  $('#cats').innerHTML = cats.length ? ['Alle', ...cats].map(c => `<button class="cat ${c === cat ? 'on' : ''}" data-cat="${c}">${c}<span>${c === 'Alle' ? NODES.length : NODES.filter(n => n.category === c).length}</span></button>`).join('') : '';
  $('#cats').querySelectorAll('[data-cat]').forEach(b => b.onclick = () => { CELL = null; renderTable(b.dataset.cat); b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); });
  $('#pview').dataset.m = PVIEW;
  let k = 0, html = '';
  if (PVIEW === 'stufe') {
    // Raster: Spalten = Art, Zeilen = Stufe (oben die komplexesten Dinge). Ergibt die «Pyramide» der Zivilisation.
    const types = Object.keys(TYPES), maxT = Math.max(0, ...pool.map(n => tier(n.id)));
    let m = `<div class="pmatrix ${MATRIX_BUILT ? 'built quick' : ''}"><div class="pm-row pm-head"><span></span>${types.map(t => `<span style="--c:${TYPES[t].color}"><i></i>${TYPES[t].label}</span>`).join('')}</div>`;
    for (let t = maxT; t >= 0; t--) {
      m += `<div class="pm-row" style="--r:${t}"><b>${t}</b>` + types.map(ty => {
        const items = pool.filter(n => tier(n.id) === t && n.type === ty), key = t + '|' + ty;
        if (!items.length) return '<span class="pc empty"></span>';
        return `<button class="pc ${CELL === key ? 'on' : ''}" data-cell="${key}" style="--c:${TYPES[ty].color}" aria-label="Stufe ${t}, ${TYPES[ty].label}: ${items.length}">
          ${items.slice(0, 11).map((_, j) => `<i style="--k:${j}"></i>`).join('')}${items.length > 11 ? `<small>+${items.length - 11}</small>` : ''}</button>`;
      }).join('') + '</div>';
    }
    m += `<p class="pm-cap">Unten die Rohstoffe aus der Natur, oben die komplexesten Dinge. Jeder Punkt ist ein Ding – tippe auf ein Feld.</p></div>`;
    html += m;
    const shown = CELL ? pool.filter(n => tier(n.id) + '|' + n.type === CELL) : pool;
    if (CELL) {
      const [t, ty] = CELL.split('|');
      html += `<div class="tsec"><span class="tdot" style="--c:${TYPES[ty].color}"></span>Stufe ${t} · ${PLURAL[ty]}<span class="n">${shown.length}</span><button class="clear" data-clear>Alle zeigen ✕</button></div>
        <div class="ptable">${shown.sort(sortT).map(n => tile(n, k++)).join('')}</div>`;
    } else {
      for (let t = maxT; t >= 0; t--) {
        const list = shown.filter(n => tier(n.id) === t).sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name));
        if (!list.length) continue;
        html += `<div class="tsec"><span class="tier">${t}</span>Stufe ${t}${TIERNAME(t) ? ` · ${TIERNAME(t)}` : ''}<span class="n">${list.length}</span></div>
          <div class="ptable">${list.map(n => tile(n, k++)).join('')}</div>`;
      }
    }
  } else {
    let groups;
    if (!hasCat) groups = Object.entries(TYPES).map(([t, info]) => [PLURAL[t], info.color, NODES.filter(n => n.type === t)]);
    else if (cat === 'Alle') groups = CAT_ORDER.map(c => [c, null, NODES.filter(n => n.category === c)]);
    else groups = Object.entries(TYPES).map(([t, info]) => [PLURAL[t], info.color, pool.filter(n => n.type === t)]);
    html = groups.filter(g => g[2].length).map(([label, color, list]) => `
      <div class="tsec">${color ? `<span class="tdot" style="--c:${color}"></span>` : ''}${label}<span class="n">${list.length}</span></div>
      <div class="ptable">${list.sort(sortT).map(n => tile(n, k++)).join('')}</div>`).join('');
  }
  $('#bytype').innerHTML = html;
  $('#bytype').querySelectorAll('[data-id]').forEach(b => b.onclick = () => go(b.dataset.id, 'needs', b));
  $('#bytype').querySelectorAll('[data-cell]').forEach(b => b.onclick = () => {
    CELL = CELL === b.dataset.cell ? null : b.dataset.cell; buzz(6); renderTable(CAT);
    const sec = $('#bytype .tsec'); sec && sec.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
  $('#bytype').querySelector('[data-clear]')?.addEventListener('click', () => { CELL = null; renderTable(CAT); });
  fitText($('#bytype'));
  // Beim ersten Hineinscrollen wächst das Raster Zeile für Zeile von unten nach oben
  const pm = $('#bytype .pmatrix');
  if (pm && !MATRIX_BUILT) {
    if (calm() || !('IntersectionObserver' in window)) { pm.classList.add('built', 'quick'); MATRIX_BUILT = true; }
    else {
      matrixObs?.disconnect();
      matrixObs = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { pm.classList.add('built'); MATRIX_BUILT = true; matrixObs.disconnect(); } }, { threshold: 0.35 });
      matrixObs.observe(pm);
    }
  }
}
document.querySelectorAll('#pview button').forEach(b => b.onclick = () => { PVIEW = b.dataset.m; CELL = null; renderTable(CAT); });

function renderHome() {
HERO.splice(0, HERO.length, ...HERO.filter(h => BY_ID[h.goal] && h.ins.every(k => BY_ID[k])));
  renderHero(0); heroCycle(true);
  $('#featured').innerHTML = FEATURED.map((id, i) => {
    const n = BY_ID[id], a = ancestors(id).size;
    return `<button class="feat" data-id="${id}" style="--c:${col(id)};animation-delay:${i * 50}ms">
      <span class="top"><span>${String(tier(id)).padStart(2, '0')}</span><span>${TYPES[n.type].label}</span></span>
      <span class="fsym ${isLong(id) ? 'long' : ''}">${symHTML(id)}</span><b>${esc(hy(n.name))}</b><small>${a} Bausteine · Stufe ${tier(id)}</small></button>`;
  }).join('');
  $('#total').textContent = `${NODES.length} Dinge`;
  renderTable('Alle');
  document.querySelectorAll('#home [data-id]').forEach(b => b.onclick = () => go(b.dataset.id, 'needs', b));
  const q = $('#q');
  q.oninput = () => {
    const s = q.value.trim().toLowerCase();
    const hits = s ? NODES.filter(n => n.name.toLowerCase().includes(s) || sym(n.id).toLowerCase() === s).slice(0, 8) : [];
    $('#results').innerHTML = hits.map((n, i) => `<button class="res" data-id="${n.id}" style="animation-delay:${i * 30}ms">${med(n.id)}<b>${esc(hy(n.name))}</b><small>${TYPES[n.type].label} · Stufe ${tier(n.id)}</small></button>`).join('');
    document.querySelectorAll('#results [data-id]').forEach(b => b.onclick = () => go(b.dataset.id, 'needs', b.querySelector('.med')));
    fitText($('#results'));
  };
}

// ---------------------------------------------------------------- Layout
const phone = () => innerWidth < 640;
const DIM = () => phone()
  ? { cw: 146, ch: 58, rw: 250, rh: 90, bw: 116, bh: 42, gx: 10, gy: 76, rowgap: 12, per: 3, bper: 3 }
  : { cw: 184, ch: 64, rw: 280, rh: 96, bw: 128, bh: 44, gx: 18, gy: 90, rowgap: 18, per: 6, bper: 6 };
const kidsOf = (id, mode) => (mode === 'needs' ? (isTool(id) && id !== S.root ? [] : inputsOf(BY_ID[id])) : USED_BY[id] || []);

// Welche Kinder ein Knoten gerade zeigt: aufgeklappt (S.open) oder entlang der Reise (S.tour)
function kidsFn() {
  const { mode, open, tour } = S;
  if (tour) return id => {
    const k = tour.chain.indexOf(id);
    if (k < 0) return [];
    if (k === tour.i) return kidsOf(id, mode);
    return k > 0 ? [tour.chain[k - 1]] : [];
  };
  return id => (open.has(id) ? kidsOf(id, mode) : []);
}

function layout(root, kids) {
  const all = closure(root, kids);
  const pc = new Map();
  for (const u of [root, ...all]) for (const c of kids(u)) pc.set(c, (pc.get(c) || 0) + 1);
  // Grundstoffe, die fast überall gebraucht werden, kommen in eine eigene Leiste statt in Dutzende Linien
  const basis = new Set();
  if (S.mode === 'needs' && !S.tour && all.size > 14)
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
      const isTool = S.mode === 'needs' ? (BY_ID[u].tools || []).includes(c) : (BY_ID[c].tools || []).includes(u);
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
  // Feste Mitte: die Hauptkarte bleibt horizontal immer am selben Ort, damit nichts springt
  const W0 = 2400, top = phone() ? 128 : 140;
  for (const p of pos.values()) { p.x += W0 / 2; p.y += top; }
  let maxY = 0, minX = Infinity, maxX = -Infinity;
  for (const p of pos.values()) { maxY = Math.max(maxY, p.y + p.h); minX = Math.min(minX, p.x - p.w / 2); maxX = Math.max(maxX, p.x + p.w / 2); }
  return { pos, edges, basis, basisUsers, dockY: dockY === null ? null : dockY + top, W: W0, H: maxY + 90, minX, maxX, maxY };
}

// ---------------------------------------------------------------- Baum zeichnen
const S = { root: null, mode: 'needs', L: null, scale: 1, tx: 0, ty: 0, sel: null, open: new Set(), tour: null, edgeKeys: new Set() };
const world = $('#world'), vp = $('#viewport');
const apply = () => { world.style.transform = `translate(${S.tx}px,${S.ty}px) scale(${S.scale})`; };
const buzz = (ms = 8) => { try { navigator.vibrate?.(ms); } catch {} };
let partTimer = 0;

function edgeGeom(e) {
  const a = S.L.pos.get(e.from), b = S.L.pos.get(e.to);
  const x1 = a.x, y1 = a.y, x2 = b.x, y2 = b.y + b.h;
  const k = Math.max(30, (y1 - y2) * 0.5);
  return { x1, y1, x2, y2, d: `M${x1},${y1} C${x1},${y1 - k} ${x2},${y2 + k} ${x2},${y2}` };
}

function cardParts(id, p) {
  const m = BY_ID[id], isRoot = id === S.root, L = S.L;
  const kc = kidsOf(id, S.mode).length;
  let sub;
  if (isRoot) sub = `${TYPES[m.type].label}${m.era ? ' · ' + m.era : ''}`;
  else if (p.basis) sub = `für ${L.basisUsers.get(id).size}`;
  else if (S.mode === 'needs' && m.type === 'tool' && inputsOf(m).length) sub = 'Werkzeug · eigener Baum';
  else sub = `${TYPES[m.type].label}${kc ? ` · ${S.mode === 'needs' ? 'aus' : 'für'} ${kc}` : ''}`;
  const open = S.tour ? false : S.open.has(id);
  const tog = !isRoot && !p.basis && !S.tour && kc ? `<span class="tog ${open ? 'on' : ''} ${S.flip === id ? 'flip' : ''}" data-tog="${id}">${open ? '−' : '+' + kc}</span>` : '';
  const cls = ['card', m.type === 'tool' ? 'tool' : '', isRoot ? 'root' : '', p.basis ? 'basis' : '', open ? 'isopen' : ''].join(' ');
  return { cls, html: `${med(id)}<span class="txt"><b>${esc(hy(m.name))}</b><small>${esc(sub)}</small></span>${m.safety ? LOCK : ''}${tog}` };
}

// Zeichnet den sichtbaren Teil des Baums. Bestehende Karten gleiten an ihren neuen Platz,
// neue wachsen aus der Karte «from» heraus, wegfallende schrumpfen in sie hinein.
function draw({ initial = false, from = null } = {}) {
  const { root, mode } = S;
  const prev = S.L ? S.L.pos : null;
  const L = S.L = layout(root, kidsFn());
  if (!S.tour) for (const o of [...S.open]) if (!L.pos.has(o)) S.open.delete(o);
  const n = BY_ID[root];
  $('#tname').textContent = n.name;
  fitText($('.bar'));
  $('#ttype').textContent = mode === 'needs' ? `${ancestors(root).size} Bausteine · Stufe ${tier(root)}` : `führt zu ${descendants(root).size} Dingen`;
  $('#mode').dataset.m = mode;
  world.style.width = L.W + 'px'; world.style.height = L.H + 'px';
  const settle = initial ? 0 : 420;

  // Verbindungen: neue zeichnen sich ein, nachdem die Karten angekommen sind
  const svg = $('#edges');
  svg.setAttribute('width', L.W); svg.setAttribute('height', L.H);
  svg.classList.remove('focus');
  const keys = new Set(), grads = [], halos = [], lines = [], nubs = [];
  L.edges.forEach((e, i) => {
    const key = e.from + '>' + e.to; keys.add(key);
    const isNew = initial || !S.edgeKeys.has(key);
    const g = edgeGeom(e), a = L.pos.get(e.from);
    const ca = col(e.from), cb = col(e.to);
    grads.push(`<linearGradient id="g${i}" gradientUnits="userSpaceOnUse" x1="${g.x1}" y1="${g.y1}" x2="${g.x2}" y2="${g.y2}"><stop offset="0" stop-color="${ca}"/><stop offset="1" stop-color="${cb}"/></linearGradient>`);
    const delay = initial ? a.L * 85 + 140 : settle;
    halos.push(`<path class="halo" data-i="${i}" d="${g.d}" stroke="url(#g${i})"/>`);
    lines.push(`<path class="e ${isNew ? 'draw' : ''} ${e.tool ? 'tool' : ''}" data-i="${i}" d="${g.d}" stroke="url(#g${i})" style="animation-delay:${delay}ms"/>`);
    nubs.push(`<circle class="nub" data-i="${i}" cx="${g.x1}" cy="${g.y1}" r="2.8" stroke="${ca}" style="animation-delay:${isNew ? delay : 0}ms"/>
      <circle class="nub" data-i="${i}" cx="${g.x2}" cy="${g.y2}" r="2.8" stroke="${cb}" style="animation-delay:${isNew ? delay + 600 : 0}ms"/>`);
  });
  S.edgeKeys = keys;
  if (!initial) { svg.classList.add('moving'); setTimeout(() => svg.classList.remove('moving'), settle); }
  svg.innerHTML = `<defs>${grads.join('')}</defs><g>${halos.join('')}</g><g>${lines.join('')}</g><g>${nubs.join('')}</g><g id="parts"></g>`;
  svg.querySelectorAll('path.e.draw').forEach(p => {
    p.style.setProperty('--len', Math.ceil(p.getTotalLength()) + 1);
    p.addEventListener('animationend', () => p.classList.remove('draw'), { once: true });
  });

  // Karten abgleichen
  const box = $('#cards');
  if (initial) box.innerHTML = '';
  box.querySelectorAll('.docklabel').forEach(d => d.remove());
  const existing = new Map([...box.querySelectorAll('.card:not(.leave)')].map(c => [c.dataset.id, c]));
  const origin = from && (L.pos.get(from) || prev?.get(from));
  let i = 0;
  for (const [id, p] of L.pos) {
    const { cls, html } = cardParts(id, p);
    let c = existing.get(id);
    const place = el => { el.style.left = p.x - p.w / 2 + 'px'; el.style.top = p.y + 'px'; el.style.setProperty('--w', p.w + 'px'); el.style.setProperty('--h', p.h + 'px'); };
    if (c) {
      existing.delete(id);
      c.className = cls; c.innerHTML = html; c.style.animation = 'none'; place(c);
    } else {
      c = document.createElement('button');
      c.dataset.id = id; c.className = cls; c.innerHTML = html;
      c.style.setProperty('--c', col(id));
      if (!initial && origin) {
        c.style.animation = 'none';
        c.style.left = origin.x - p.w / 2 + 'px'; c.style.top = origin.y + 'px';
        c.style.setProperty('--w', p.w + 'px'); c.style.setProperty('--h', p.h + 'px');
        c.classList.add('enter');
        box.appendChild(c);
        c.getBoundingClientRect();
        const delay = 40 + (i % 8) * 35;
        setTimeout(() => { c.classList.remove('enter'); place(c); }, delay);
      } else {
        c.style.animationDelay = `${p.L * 85 + (i % 6) * 22}ms`;
        place(c); box.appendChild(c);
      }
      c.addEventListener('click', ev => onCardTap(ev, id));
    }
    i++;
  }
  existing.forEach(c => {
    if (origin) { c.style.left = origin.x - parseFloat(c.style.getPropertyValue('--w')) / 2 + 'px'; c.style.top = origin.y + 'px'; }
    c.classList.add('leave'); setTimeout(() => c.remove(), 450);
  });
  if (L.dockY !== null) {
    const w = phone() ? 340 : 520;
    box.insertAdjacentHTML('beforeend', `<div class="docklabel" style="left:${(L.W - w) / 2}px;top:${L.dockY}px;width:${w}px;animation-delay:${settle + 200}ms">Grundstoffe · fast überall dabei</div>`);
  }
  fitText(box);
  if (S.flip) { glint(box.querySelector(`.card[data-id="${S.flip}"] .med`), 150); S.flip = null; }
  $('#allbtn').textContent = S.open.size > 1 ? 'Alles zuklappen' : 'Alles aufklappen';
  $('#tourbtn').classList.toggle('hidden', mode !== 'needs' || !inputsOf(n).length);

  clearTimeout(partTimer);
  if (!S.tour) partTimer = setTimeout(() => particles(rootEdges()), initial ? 1100 : settle + 500);
}
const renderTree = () => draw({ initial: true });
const rootEdges = () => S.L.edges.map((e, i) => (S.mode === 'needs' ? e.to : e.from) === S.root ? i : -1).filter(i => i >= 0);

function onCardTap(ev, id) {
  if (moved) return;
  const tog = ev.target.closest('[data-tog]');
  if (S.tour) { endTour(false); return; }
  if (tog) { ev.stopPropagation(); S.open.has(id) ? collapse(id) : expand(id); return; }
  const kc = kidsOf(id, S.mode).length;
  if (id !== S.root && kc && !S.open.has(id) && !S.L.basis.has(id)) expand(id);
  else select(id);
}
function expand(id) {
  S.open.add(id); buzz(8); hint(false); S.flip = id;
  draw({ from: id });
  const ids = [id, ...kidsOf(id, S.mode).filter(k => S.L.pos.has(k))];
  setTimeout(() => camFocus(ids), 60);
}
function collapse(id) {
  S.open.delete(id); buzz(5); S.flip = id;
  draw({ from: id });
  setTimeout(() => camFocus([id, S.root]), 60);
}
function toggleAll() {
  if (S.open.size > 1) { S.open = new Set([S.root]); draw({ from: S.root }); setTimeout(() => camFocus([...S.L.pos.keys()], { max: defScale() }), 60); }
  else { S.open = new Set([S.root, ...closure(S.root, x => kidsOf(x, S.mode))]); draw({ from: S.root }); setTimeout(fit, 80); }
  buzz(10);
}

function particles(idx) {
  const g = $('#parts'); if (!g) return;
  g.innerHTML = '';
  idx.forEach((i, k) => {
    const e = S.L.edges[i]; if (!e) return;
    const { d } = edgeGeom(e);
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

// ---------------------------------------------------------------- Kamera
const defScale = () => (phone() ? Math.min(0.9, (innerWidth - 8) / (3 * 156)) : 1);
let camAnim = 0;
function camTo(tx, ty, scale, ms = 650) {
  cancelAnimationFrame(camAnim);
  if (!ms) { S.tx = tx; S.ty = ty; S.scale = scale; apply(); return; }
  const a = { tx: S.tx, ty: S.ty, s: S.scale }, t0 = performance.now();
  const ease = t => 1 - Math.pow(1 - t, 3);
  const step = now => {
    const t = Math.min(1, (now - t0) / ms), k = ease(t);
    S.tx = a.tx + (tx - a.tx) * k; S.ty = a.ty + (ty - a.ty) * k; S.scale = a.s + (scale - a.s) * k; apply();
    if (t < 1) camAnim = requestAnimationFrame(step);
  };
  camAnim = requestAnimationFrame(step);
}
// Bringt die genannten Karten mittig in den freien Bereich (zwischen Kopfzeile und unterer Leiste)
function camFocus(ids, { max = defScale(), ms = 650, bottom = null } = {}) {
  const r = vp.getBoundingClientRect();
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const id of ids) { const p = S.L.pos.get(id); if (!p) continue; x0 = Math.min(x0, p.x - p.w / 2); x1 = Math.max(x1, p.x + p.w / 2); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y + p.h); }
  if (x0 === Infinity) return;
  const top = 118, bot = bottom ?? (S.tour ? 230 : 96), pad = 14;
  const aw = r.width - pad * 2, ah = r.height - top - bot;
  const s = Math.max(0.3, Math.min(max, aw / (x1 - x0), ah / (y1 - y0)));
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  // Passt alles hinein, oben ausrichten statt in der Mitte schweben lassen
  const free = ah - (y1 - y0) * s;
  const ty = free > 0 ? top + Math.min(free / 2, 28) - y0 * s : top + ah / 2 - cy * s;
  camTo(r.width / 2 - cx * s, ty, s, ms);
}
function home() { camFocus([...S.L.pos.keys()], { ms: 0 }); }
function fit() {
  const L = S.L;
  const r = vp.getBoundingClientRect(), top = 118, bot = 96;
  const s = Math.min(1, (r.width - 16) / (L.maxX - L.minX + 40), (r.height - top - bot) / (L.maxY - L.pos.get(S.root).y + 20));
  camTo(r.width / 2 - ((L.minX + L.maxX) / 2) * s, top - (L.pos.get(S.root).y - 6) * s, s);
}

function select(id) {
  const src = document.querySelector(`#cards .card[data-id="${id}"] .med`);
  if (src && canVT() && !S.tour) {
    src.style.viewTransitionName = 'ur-med';
    document.documentElement.classList.add('vt-sheet');
    const vt = document.startViewTransition(() => { src.style.viewTransitionName = ''; doSelect(id, true); const m = $('#sheetbody .dhead .med'); if (m) m.style.viewTransitionName = 'ur-med'; });
    vt.finished.finally(() => { document.documentElement.classList.remove('vt-sheet'); const m = $('#sheetbody .dhead .med'); if (m) m.style.viewTransitionName = ''; });
    return;
  }
  doSelect(id, false);
}
function doSelect(id, instant) {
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
  openSheet(id, instant);
}
function clearSel() {
  if (!S.sel) return;
  S.sel = null;
  $('#edges').classList.remove('focus');
  document.querySelectorAll('#edges .hl').forEach(p => p.classList.remove('hl'));
  document.querySelectorAll('#cards .card').forEach(c => c.classList.remove('dim', 'hl'));
  if (S.L) particles(rootEdges());
}

// ---------------------------------------------------------------- Die Reise
// Folgt der längsten Kette vom Rohstoff zum Ziel und erzählt sie Schritt für Schritt.
function tourChain(root) {
  const chain = [root];
  for (let cur = root; ;) {
    const n = BY_ID[cur];
    // Hauptbestandteil = erster Eintrag in «braucht» (so sind die Daten geordnet); sonst das Werkzeug mit der längsten Kette
    const next = n.needs?.[0] ?? (n.tools || []).reduce((a, b) => (a && tier(a) >= tier(b) ? a : b), null);
    if (!next) break;
    cur = next;
    chain.push(cur);
  }
  return chain.reverse();
}
const names = ids => {
  const ns = ids.map(i => BY_ID[i].name);
  return ns.length > 1 ? ns.slice(0, -1).join(', ') + ' und ' + ns.at(-1) : ns[0] || '';
};
const firstSentence = t => (t || '').split(/(?<=[.!?])\s/)[0];
const STEP_MS = 5600;
let tourTimer = 0;

// Finale: alle Wege leuchten auf, Lichtpunkte fliessen von den Rohstoffen bis ins Ziel
function finale() {
  const svg = $('#edges');
  svg.classList.add('finale');
  svg.querySelectorAll('.e, .nub, .halo').forEach(p => p.classList.add('hl'));
  document.querySelectorAll('#cards .card').forEach(c => c.classList.remove('dim'));
  setTimeout(() => particles(S.L.edges.map((_, i) => i)), 250);
  const root = $('#cards .card.root');
  if (root) { root.classList.add('hl', 'celebrate'); glint(root.querySelector('.med'), 500); }
  buzz([14, 70, 22]);
  setTimeout(() => camFocus([...S.L.pos.keys()], { max: defScale(), ms: 1400 }), 200);
}
function startTour() {
  if (S.mode !== 'needs') return;
  closeSheet();
  S.tour = { chain: tourChain(S.root), i: 0, playing: true };
  $('#tree').classList.add('touring');
  $('#tour').classList.remove('hidden');
  buzz(12);
  tourStep(0, true);
}
function tourStep(i, first = false) {
  const t = S.tour; if (!t) return;
  t.i = Math.max(0, Math.min(t.chain.length - 1, i));
  const id = t.chain[t.i], n = BY_ID[id], last = t.i === t.chain.length - 1;
  $('#edges').classList.remove('finale');
  draw(first ? { initial: true } : { from: id });
  // Hervorheben: bisheriger Weg und aktuelle Zutaten
  const stamp = (t.stamp = (t.stamp || 0) + 1);
  setTimeout(() => {
    if (S.tour !== t || t.stamp !== stamp) return;
    const svg = $('#edges'); svg.classList.add('focus');
    const onPath = new Set(t.chain.slice(0, t.i + 1)), idx = [];
    S.L.edges.forEach((e, k) => {
      const on = (onPath.has(e.from) && onPath.has(e.to)) || e.to === id;
      if (e.to === id) idx.push(k);
      svg.querySelectorAll(`[data-i="${k}"]`).forEach(p => p.classList.toggle('hl', on));
    });
    document.querySelectorAll('#cards .card').forEach(c => {
      const cid = c.dataset.id;
      c.classList.toggle('hl', cid === id);
      c.classList.toggle('dim', !(onPath.has(cid) || kidsOf(id, 'needs').includes(cid)));
    });
    particles(idx);
    if (last) finale();
  }, first ? 900 : 460);
  const focus = [id, ...kidsOf(id, 'needs').filter(k => S.L.pos.has(k))];
  if (t.chain[t.i + 1]) focus.push(t.chain[t.i + 1]);
  setTimeout(() => { if (S.tour === t && t.stamp === stamp) camFocus(focus, { max: phone() ? 0.95 : 1.05, ms: first ? 0 : 800 }); }, first ? 0 : 80);

  // Untertitel
  const needs = (n.needs || []), tools = (n.tools || []);
  let text;
  if (t.i === 0) text = `Alles beginnt mit ${n.name}. ${firstSentence(n.desc)}`;
  else {
    text = needs.length ? `Aus ${names(needs)} entsteht ${n.name}` : `${n.name} entsteht`;
    text += tools.length ? `, mit ${names(tools)}. ` : '. ';
    text += last ? `Ziel erreicht: §N§ Bausteine über ${tier(id)} Stufen.` : firstSentence(n.desc);
  }
  $('#tstep').textContent = `Schritt ${t.i + 1} von ${t.chain.length}`;
  $('#tmed').innerHTML = med(id);
  $('#tname2').textContent = hy(n.name);
  $('#ttext').innerHTML = esc(text).replace('§N§', '<b class="cnt">0</b>');
  if (last) countUp($('#ttext .cnt'), ancestors(id).size, 1200, first ? 600 : 1100);
  $('#tprev').disabled = t.i === 0;
  $('#tnext').textContent = last ? '↺' : '›';
  $('#tour').style.setProperty('--c', col(id));
  fitText($('#tour'));
  buzz(6);
  runTimer();
}
function runTimer() {
  const t = S.tour; clearTimeout(tourTimer);
  const bar = $('#tour .tbar i');
  bar.style.transition = 'none'; bar.style.width = '0%'; bar.getBoundingClientRect();
  $('#tplay').innerHTML = t.playing ? PAUSE : PLAY;
  if (t.i === t.chain.length - 1) { bar.style.width = '100%'; $('#tplay').innerHTML = PLAY; return; }
  if (!t.playing) return;
  bar.style.transition = `width ${STEP_MS}ms linear`; bar.style.width = '100%';
  tourTimer = setTimeout(() => tourStep(t.i + 1), STEP_MS);
}
function endTour(back = true) {
  clearTimeout(tourTimer);
  if (!S.tour) return;
  S.tour = null;
  $('#tree').classList.remove('touring');
  $('#tour').classList.add('hidden');
  S.open = new Set([S.root]);
  draw({ from: S.root });
  setTimeout(() => camFocus([...S.L.pos.keys()]), 60);
}
const PLAY = '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z"/></svg>';
const PAUSE = '<svg viewBox="0 0 24 24"><path d="M7.5 5.5h3v13h-3zM13.5 5.5h3v13h-3z"/></svg>';
$('#tourbtn').onclick = startTour;
$('#allbtn').onclick = toggleAll;
$('#tclose').onclick = () => endTour();
$('#tprev').onclick = () => { S.tour.playing = false; tourStep(S.tour.i - 1); };
$('#tnext').onclick = () => { const t = S.tour; if (t.i === t.chain.length - 1) { t.playing = true; tourStep(0); } else { tourStep(t.i + 1); } };
$('#tplay').onclick = () => { const t = S.tour; t.playing = !t.playing; if (t.playing && t.i === t.chain.length - 1) tourStep(0); else runTimer(); };

// Einmaliger Hinweis beim ersten Baum
function hint(show) {
  const h = $('#hint'); if (!h) return;
  if (!show) { h.classList.add('hidden'); try { localStorage.setItem('ur_hint', '1'); } catch {} return; }
  let seen = false; try { seen = !!localStorage.getItem('ur_hint'); } catch {}
  if (seen || S.mode !== 'needs') return;
  h.classList.remove('hidden');
  setTimeout(() => hint(false), 7000);
}

// ---------------------------------------------------------------- Verschieben & Zoomen
const ptrs = new Map();
let moved = false, startDist = 0, startScale = 1, startMid = null, startT = null;
vp.addEventListener('pointerdown', e => {
  cancelAnimationFrame(camAnim);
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
// Schwung: nach dem Loslassen gleitet die Ansicht sanft aus
let vel = { x: 0, y: 0, t: 0 }, glide = 0;
vp.addEventListener('pointermove', e => {
  if (ptrs.size !== 1 || !moved) return;
  const now = performance.now(), dt = Math.max(1, now - vel.t);
  vel = { x: 0.8 * (e.movementX / dt) + 0.2 * vel.x, y: 0.8 * (e.movementY / dt) + 0.2 * vel.y, t: now };
});
const up = e => {
  const wasPan = ptrs.size === 1 && moved;
  ptrs.delete(e.pointerId);
  if (!wasPan || performance.now() - vel.t > 80) return;
  let vx = vel.x * 16, vy = vel.y * 16;
  cancelAnimationFrame(glide);
  const stepG = () => {
    vx *= 0.92; vy *= 0.92;
    if (Math.hypot(vx, vy) < 0.3) return;
    S.tx += vx; S.ty += vy; apply(); glide = requestAnimationFrame(stepG);
  };
  glide = requestAnimationFrame(stepG);
};
vp.addEventListener('pointerdown', () => cancelAnimationFrame(glide));
vp.addEventListener('pointerup', up); vp.addEventListener('pointercancel', up);
vp.addEventListener('wheel', e => {
  e.preventDefault(); cancelAnimationFrame(camAnim);
  const r = vp.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
  const ns = Math.min(2.2, Math.max(0.2, S.scale * Math.exp(-e.deltaY * 0.0015)));
  S.tx = mx - (mx - S.tx) * ns / S.scale; S.ty = my - (my - S.ty) * ns / S.scale; S.scale = ns; apply();
}, { passive: false });

// ---------------------------------------------------------------- Detailblatt
// Mini-Baum: Bestandteile fliessen sichtbar ins Ding (wie die Szene auf der Startseite)
function miniTree(id) {
  const n = BY_ID[id], ins = [...(n.needs || []), ...(n.tools || [])].slice(0, 6);
  if (!ins.length || n.safety === 1) return '';
  const W = 330, H = 178, top = 6, gy = 98, step = W / ins.length, mw = Math.min(64, step - 6);
  const tx = W / 2, ty = top + 46;
  const paths = ins.map((k, i) => {
    const x = step * i + step / 2, y = gy;
    return { k, x, d: `M${x},${y} C${x},${y - 34} ${tx},${ty + 34} ${tx},${ty}`, tool: (n.tools || []).includes(k) };
  });
  return `<div class="mini"><div class="mstage" style="width:${W}px;height:${H}px">
    <svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><defs>${paths.map((p, i) => `<linearGradient id="mg${i}" gradientUnits="userSpaceOnUse" x1="0" y1="${gy}" x2="0" y2="${ty}"><stop offset="0" stop-color="${col(p.k)}"/><stop offset="1" stop-color="${col(id)}"/></linearGradient>`).join('')}</defs>
      ${paths.map((p, i) => `<path d="${p.d}" stroke="url(#mg${i})" class="${p.tool ? 'tool' : ''}" style="animation-delay:${200 + i * 70}ms"/>
        ${p.tool ? '' : `<circle r="2.4" fill="${col(p.k)}"><animateMotion dur="2.2s" begin="${(i * 0.35).toFixed(2)}s" repeatCount="indefinite" path="${p.d}"/></circle>`}`).join('')}
    </svg>
    <span class="mtop" style="left:${tx}px;top:${top}px">${med(id)}</span>
    ${paths.map((p, i) => `<button class="min" data-go="${p.k}" style="left:${p.x}px;top:${gy}px;width:${mw}px;animation-delay:${i * 50}ms">${med(p.k, 'xs')}<small>${esc(hy(BY_ID[p.k].name))}</small></button>`).join('')}
  </div></div>`;
}
const chip = id => `<button class="chip" data-go="${id}">${med(id, 'xs')}<span>${esc(hy(BY_ID[id].name))}</span></button>`;
function openSheet(id, instant = false) {
  const n = BY_ID[id], t = TYPES[n.type], used = USED_BY[id] || [];
  const locked = n.safety === 1;
  $('#sheetbody').innerHTML = `
    <div class="dhead">${med(id, 'big')}
      <div><span class="pill" style="--c:${t.color}"><span class="tdot"></span>${t.label}${n.era ? ` <span class="era">${esc(n.era)}</span>` : ''}</span><h3>${esc(hy(n.name))}</h3></div></div>
    <div class="stats"><div><b>${tier(id)}</b><span>Stufe</span></div><div><b>${ancestors(id).size}</b><span>Bausteine</span></div><div><b>${descendants(id).size}</b><span>führt zu</span></div></div>
    ${miniTree(id)}
    <p class="desc">${esc(n.desc || '')}</p>
    <span class="autonote ${n.checked ? 'ok' : ''}">${n.checked ? '✓ Auf Vollständigkeit und Korrektheit geprüft' : 'Prüfung auf Vollständigkeit und Korrektheit ausstehend'}</span>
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
  $('#sheetbody').querySelectorAll('[data-go]').forEach(b => b.onclick = () => go(b.dataset.go, S.mode || 'needs', b.querySelector('.med')));
  $('#sheetbody').querySelectorAll('[data-tree]').forEach(b => b.onclick = () => { closeSheet(); go(id, b.dataset.tree); });
  $('#scrim').classList.remove('hidden');
  fitText($('#sheetbody'));
  const sh = $('#sheet');
  sh.scrollTop = 0;
  if (instant) { sh.style.transition = 'none'; sh.classList.add('open'); void sh.offsetWidth; requestAnimationFrame(() => (sh.style.transition = '')); }
  else requestAnimationFrame(() => sh.classList.add('open'));
  sh.querySelectorAll('.stats b').forEach((b, i) => countUp(b, +b.textContent, 700, (instant ? 450 : 250) + i * 90));
  glint(sh.querySelector('.dhead .med'), instant ? 650 : 450);
}
function closeSheet() { $('#sheet').classList.remove('open'); $('#scrim').classList.add('hidden'); clearSel(); }
$('#scrim').onclick = closeSheet;
// Blatt folgt dem Finger und schliesst, wenn man weit oder schnell genug zieht
let drag = null;
const SH = $('#sheet');
SH.addEventListener('touchstart', e => { drag = SH.scrollTop <= 0 ? { y0: e.touches[0].clientY, dy: 0, t0: performance.now() } : null; }, { passive: true });
SH.addEventListener('touchmove', e => {
  if (!drag) return;
  const dy = e.touches[0].clientY - drag.y0;
  if (dy <= 0 && drag.dy <= 0) { drag = null; return; }
  drag.dy = Math.max(0, dy);
  SH.style.transition = 'none'; SH.style.transform = `translateY(${drag.dy}px)`;
  $('#scrim').style.opacity = String(Math.max(0, 1 - drag.dy / 420));
}, { passive: true });
SH.addEventListener('touchend', () => {
  if (!drag) return;
  const v = drag.dy / Math.max(1, performance.now() - drag.t0);
  SH.style.transition = ''; SH.style.transform = ''; $('#scrim').style.opacity = '';
  if (drag.dy > 120 || (drag.dy > 40 && v > 0.5)) closeSheet();
  drag = null;
});

// ---------------------------------------------------------------- Navigation
// Navigation mit fliessendem Übergang: die angetippte Kachel verwandelt sich in die Hauptkarte
const canVT = () => document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches;
function go(id, mode, src) {
  const hash = `#/${id}/${mode}`;
  if (!src || !canVT()) { location.hash = hash; return; }
  src.style.viewTransitionName = 'ur-hero';
  const vt = document.startViewTransition(() => {
    src.style.viewTransitionName = '';
    history.pushState(null, '', hash);
    route();
    const root = $('#cards .card.root');
    if (root) { root.style.animation = 'none'; root.style.viewTransitionName = 'ur-hero'; }
  });
  vt.finished.finally(() => { const r = $('#cards .card.root'); if (r) r.style.viewTransitionName = ''; });
}
function goHome() {
  if (!canVT()) { location.hash = ''; return; }
  document.startViewTransition(() => { history.pushState(null, '', location.pathname + location.search); route(); });
}
let homeY = 0;
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
function route() {
  if ($('#sheet').classList.contains('open')) closeSheet();
  const [, id, mode] = location.hash.split('/');
  if (id && BY_ID[id]) {
    // Stelle auf der Startseite merken, bevor sie ausgeblendet wird
    if (!$('#home').classList.contains('hidden')) homeY = scrollY;
    $('#home').classList.add('hidden'); $('#tree').classList.remove('hidden');
    clearTimeout(tourTimer); S.tour = null; $('#tree').classList.remove('touring'); $('#tour').classList.add('hidden');
    S.root = id; S.mode = mode === 'leads' ? 'leads' : 'needs';
    S.open = new Set([id]); S.edgeKeys = new Set();
    let visits = 0; try { visits = +localStorage.getItem('ur_visits') || 0; localStorage.setItem('ur_visits', visits + 1); } catch {}
    $('#tree').classList.toggle('nolegend', visits >= 3);
    renderTree(); home();
    setTimeout(() => hint(true), 1400);
  } else {
    clearTimeout(partTimer); clearTimeout(tourTimer); S.tour = null;
    const wasHidden = $('#home').classList.contains('hidden');
    $('#tree').classList.add('hidden'); $('#home').classList.remove('hidden');
    fitText($('#home'));
    // Zurück an die Stelle, an der man war
    if (wasHidden) { scrollTo(0, homeY); requestAnimationFrame(() => scrollTo(0, homeY)); }
  }
}
$('#back').onclick = () => { closeSheet(); goHome(); };
$('#fit').onclick = fit;
document.querySelectorAll('#mode button').forEach(b => b.onclick = () => go(S.root, b.dataset.m));
$('#legend').innerHTML = Object.values(TYPES).map(t => `<span><span class="tdot" style="--c:${t.color}"></span>${t.label}</span>`).join('') + '<span><span class="dash"></span>Werkzeug</span>';
window.addEventListener('hashchange', route);
let lastW = innerWidth;
window.addEventListener('resize', () => {
  if (Math.abs(innerWidth - lastW) < 40) return;
  lastW = innerWidth;
  if (S.root && !$('#tree').classList.contains('hidden')) { renderTree(); home(); }
});

renderHome();
route();
document.fonts?.ready.then(() => fitText());
// Frische Daten im Hintergrund: Startseite still aktualisieren, Baum beim nächsten Öffnen
if (BOOT.cached) BOOT.refresh.then(changed => {
  if (!changed) return;
  for (const k in TIER) delete TIER[k];
  // Nur die Daten-Teile austauschen; Szene und Entdecken bleiben ruhig stehen
  $('#total').textContent = `${NODES.length} Dinge`;
  renderTable(CAT);
});
