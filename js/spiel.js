// «Erschaffe die Welt» – das Spiel zum Periodensystem der Dinge.
// Man beginnt mit der Natur und stellt nach den echten Rezepten der Datenbank Ding um Ding her.
// Regeln:
//  · In Reichweite ist ein Ding, wenn alle seine Werkzeuge und Zwischenprodukte schon erschaffen sind.
//    Rohstoffe liefert die Natur: Sie tauchen auf, sobald ein Ding in Reichweite sie braucht.
//  · Auf der Werkbank müssen genau seine Bestandteile und Werkzeuge liegen, dann entsteht es.
//  · Gefährliche Stoffe (safety 1) werden nicht gespielt, sondern beim Erreichen still freigegeben.
import { atlasGraphics, esc, hy, fitText } from './atlas-graphics.js';
import * as STORE from './store.js';
const { TYPES, PLURAL } = STORE;

const BOOT = STORE.load();
if (!BOOT.cached) await BOOT.refresh;

// Live-Verweise auf die Daten: Nach einer Aktualisierung zeigen alle Funktionen auf den neuen Stand
const { col, symHTML, isLong, tier, med, resetTiers } = atlasGraphics(id => STORE.BY_ID[id], id => STORE.SYM[id]);

const $ = s => document.querySelector(s);
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const buzz = (ms = 8) => { try { navigator.vibrate?.(ms); } catch {} };
const ins = n => [...new Set([...(n.needs || []), ...(n.tools || [])])];
const isRaw = n => n.type === 'raw';
const node = id => STORE.BY_ID[id];
const all = () => STORE.NODES;
const ORDER = ['raw', 'energy', 'tool', 'material', 'product'];
const LABEL = t => TYPES[t].label;
// Meilensteine: die grossen Wendepunkte der Technik, als Leitfaden durch das Spiel
const MILES = ['feuer', 'topf', 'kupfer', 'bronze', 'eisen', 'glas', 'papier', 'stahl', 'dampfmaschine', 'gluehbirne', 'mikrochip', 'smartphone'];
const START = 'feuer';

// ---------------------------------------------------------------- Spielstand
const KEY = 'ursprung.welt.v1';
const S = { found: new Set(), seen: new Set(), master: new Set(), fresh: new Set(), hints: 0, pin: null, intro: false,
  bench: [], slips: 0, hinted: false, filter: 'alle', q: '', reachAll: false };
function restore() {
  let d = null;
  try { d = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch {}
  if (!d) return;
  for (const k of ['found', 'seen', 'master', 'fresh']) S[k] = new Set((d[k] || []).filter(id => node(id)));
  S.hints = d.hints || 0; S.intro = !!d.intro; S.pin = d.pin && node(d.pin) ? d.pin : null;
}
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ found: [...S.found], seen: [...S.seen], master: [...S.master], fresh: [...S.fresh],
      hints: S.hints, intro: S.intro, pin: S.pin }));
  } catch {}
}
const has = id => { const n = node(id); return !!n && (isRaw(n) ? S.seen.has(id) : S.found.has(id)); };
const reachable = n => !isRaw(n) && !S.found.has(n.id) && ins(n).every(i => isRaw(node(i)) || S.found.has(i));
let REACH = [];
// Welt nachführen: Rohstoffe der Natur aufdecken, Gefährliches still freigeben, bis sich nichts mehr ändert
function sync() {
  const first = !S.seen.size; // Beim allerersten Mal ist alles neu: dann keine Markierungen
  const out = { raws: [], auto: [] };
  for (let guard = 0; guard < 400; guard++) {
    REACH = all().filter(reachable);
    let changed = false;
    for (const n of REACH) {
      for (const i of ins(n)) if (isRaw(node(i)) && !S.seen.has(i)) { S.seen.add(i); S.fresh.add(i); out.raws.push(i); }
      if (n.safety === 1 || !ins(n).length) { S.found.add(n.id); S.fresh.add(n.id); out.auto.push(n.id); changed = true; }
    }
    if (!changed) break;
  }
  REACH = all().filter(reachable);
  if (first) S.fresh.clear();
  return out;
}

// ---------------------------------------------------------------- Hilfen
// Rätseltext: die Beschreibung ohne den Namen des Dings
function riddle(n) {
  const toks = n.name.toLowerCase().split(/[^a-zäöüß]+/).filter(t => t.length >= 3);
  const stems = toks.map(t => (t.length <= 4 ? t : t.slice(0, Math.max(4, t.length - 2))));
  const text = n.desc || `Ein Ding aus dem Bereich ${n.category || LABEL(n.type)}.`;
  return esc(text).replace(/[A-Za-zÄÖÜäöüß]+/g, w => {
    const lw = w.toLowerCase();
    const hit = stems.some(s => (s.length >= 4 ? lw.includes(s) : lw === s || (lw.startsWith(s) && lw.length <= s.length + 2)));
    return hit ? `<span class="redact" aria-label="verdeckt">${' '.repeat(Math.min(10, Math.max(4, w.length)))}</span>` : w;
  });
}
// Was fehlt noch bis zu einem Ding (inklusive Werkzeuge, ohne Rohstoffe)
function missing(id) {
  const seen = new Set(), q = [id];
  while (q.length) {
    const x = q.pop(); if (seen.has(x)) continue;
    const n = node(x); if (!n || isRaw(n) || S.found.has(x)) continue;
    seen.add(x); q.push(...ins(n));
  }
  return seen;
}
const nextMile = () => MILES.find(id => node(id) && !S.found.has(id));
const typeCount = n => {
  const k = { needs: (n.needs || []).length, tools: (n.tools || []).length };
  const a = [];
  if (k.needs) a.push(k.needs === 1 ? '1 Bestandteil' : `${k.needs} Bestandteile`);
  if (k.tools) a.push(k.tools === 1 ? '1 Werkzeug' : `${k.tools} Werkzeuge`);
  return a.join(' + ');
};
const chip = (id, cls = '') => `<span class="chip ${cls}" data-id="${id}">${med(id, 'xs')}<span>${esc(node(id).name)}</span></span>`;
const fits = n => S.bench.every(b => ins(n).includes(b));
const same = (a, b) => a.length === b.length && a.every(x => b.includes(x));

// ---------------------------------------------------------------- Kopf: Fortschritt und Meilensteine
function renderHead() {
  const total = all().filter(n => !isRaw(n)).length;
  const found = [...S.found].filter(id => node(id) && !isRaw(node(id))).length;
  $('#nfound').textContent = found;
  $('#ntotal').textContent = total;
  $('#nmaster').innerHTML = S.master.size ? `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/></svg>${S.master.size} Meisterstück${S.master.size === 1 ? '' : 'e'}` : '';
  $('#gbar').style.transform = `scaleX(${total ? Math.max(0.004, found / total) : 0})`;
  $('#share').hidden = found < 1;
  const nx = nextMile();
  const ms = MILES.filter(id => node(id));
  $('#miles').innerHTML = ms.map((id, k) => {
    const done = S.found.has(id), now = id === nx;
    return `<button class="mile ${done ? 'done' : ''} ${now ? 'now' : ''}" data-id="${id}" style="--c:${col(id)}" ${done ? '' : 'tabindex="-1"'} aria-label="${done ? esc(node(id).name) : now ? 'Nächster Meilenstein: ' + esc(node(id).name) : 'Meilenstein ' + (k + 1)}">
      ${done ? med(id, 'xs') : `<span class="mdot">${now ? '<em>?</em>' : ''}</span>`}</button>`;
  }).join('<i class="mline"></i>');
  const el = $('#nextmile');
  if (!nx) { el.innerHTML = 'Alle Meilensteine erreicht. Die Welt gehört dir.'; return; }
  const m = missing(nx).size;
  el.innerHTML = `Nächster Meilenstein: <b>${esc(node(nx).name)}</b> · ${m === 1 ? 'nur noch dieses eine Ding' : `noch ${m} Dinge entfernt`}`;
}

// ---------------------------------------------------------------- In Reichweite: Rätselkarten
let PATH = new Set();
function renderReach() {
  const nx = nextMile();
  PATH = nx ? missing(nx) : new Set();
  const free = !S.pin && S.bench.length;
  const list = [...REACH].sort((a, b) =>
    (b.id === S.pin) - (a.id === S.pin) || (free ? fits(b) - fits(a) : 0) || PATH.has(b.id) - PATH.has(a.id) || tier(a.id) - tier(b.id) || a.id.localeCompare(b.id));
  $('#reach').classList.toggle('grid', S.reachAll);
  $('#reachall').textContent = S.reachAll ? 'Als Reihe' : `Alle ${REACH.length} zeigen`;
  $('#reachall').hidden = REACH.length < 5;
  $('#reach').innerHTML = list.map((n, k) => {
    const on = n.id === S.pin, off = free && !fits(n);
    const got = S.bench.filter(b => ins(n).includes(b)).length, need = ins(n).length;
    return `<button class="sil ${on ? 'on' : ''} ${off ? 'off' : ''}" role="listitem" data-id="${n.id}" style="--c:${col(n.id)};animation-delay:${Math.min(400, k * 35)}ms" aria-label="Rätsel: ${esc(LABEL(n.type))}, ${esc(n.category || '')}">
      <span class="stop"><span>${esc(n.category || '')}</span>${PATH.has(n.id) ? '<b class="spur" title="Auf dem Weg zum nächsten Meilenstein">Weg</b>' : ''}</span>
      <span class="smed"><em>?</em></span>
      <span class="sty">${esc(LABEL(n.type))}</span>${n.era ? `<span class="sera">${esc(n.era)}</span>` : ''}
      <span class="dots">${Array.from({ length: need }, (_, i) => `<i class="${i < (free || on ? got : 0) ? 'f' : ''}"></i>`).join('')}</span>
    </button>`;
  }).join('') || `<p class="empty">Nichts mehr in Reichweite. Du hast alles erschaffen, was diese Welt kennt.</p>`;
}

// Der Auftrag: ein angeheftetes Rätsel mit Plätzen für Bestandteile und Werkzeuge
function renderTask() {
  const box = $('#task');
  const n = S.pin && node(S.pin);
  if (!n) { box.innerHTML = ''; box.className = ''; return; }
  const slot = (ids, kind) => {
    const filled = S.bench.filter(b => ids.includes(b));
    return ids.map((id, i) => {
      const f = filled[i];
      return f ? `<span class="slot f" style="--c:${col(f)}">${med(f, 'xs')}<span>${esc(node(f).name)}</span></span>`
        : `<span class="slot" style="--c:${col(id)}"><span class="ring"></span><span>${kind === 'tool' && node(id).type !== 'tool' ? 'als Werkzeug' : esc(LABEL(node(id).type))}</span></span>`;
    }).join('');
  };
  const needs = n.needs || [], tools = (n.tools || []).filter(t => !needs.includes(t));
  box.className = 'task';
  box.style.setProperty('--c', col(n.id));
  box.innerHTML = `<div class="thead2">
      <span class="smed"><em>?</em></span>
      <div><p class="kicker">${esc(LABEL(n.type))}${n.category ? ' · ' + esc(n.category) : ''}${n.era ? ' · ' + esc(n.era) : ''}</p>
      <p class="tq">Welches Ding ist gemeint?</p></div>
      <button class="iconbtn tclose" id="unpin" aria-label="Rätsel loslassen"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
    </div>
    <p class="rid">${riddle(n)}</p>
    ${needs.length ? `<p class="slabel">Bestandteile</p><div class="slots">${slot(needs, 'need')}</div>` : ''}
    ${tools.length ? `<p class="slabel">Werkzeuge</p><div class="slots">${slot(tools, 'tool')}</div>` : ''}
    <div class="tfoot"><span>${esc(typeCount(n))}</span><button class="pillbtn" id="hintbtn"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/></svg>Tipp</button></div>`;
}

// ---------------------------------------------------------------- Deine Welt: Inventar
function renderFilter() {
  const mine = all().filter(n => has(n.id));
  const cnt = t => mine.filter(n => n.type === t).length;
  const tabs = [['alle', 'Alles', mine.length], ...ORDER.filter(t => cnt(t)).map(t => [t, t === 'raw' ? 'Natur' : PLURAL[t], cnt(t)])];
  if (!tabs.some(([k]) => k === S.filter)) S.filter = 'alle';
  $('#wfilter').innerHTML = tabs.map(([k, l, c]) => `<button class="cat ${S.filter === k ? 'on' : ''}" role="tab" aria-selected="${S.filter === k}" data-f="${k}">${l}<span>${c}</span></button>`).join('');
  $('#worldn').textContent = `${mine.length} Dinge`;
}
function tileHTML(n, k) {
  return `<button class="el wt ${n.type === 'tool' ? 'tool' : ''} ${S.bench.includes(n.id) ? 'on' : ''} ${S.fresh.has(n.id) ? 'new' : ''}" data-id="${n.id}" style="--c:${col(n.id)};animation-delay:${Math.min(300, k * 8)}ms">
    <i>${tier(n.id)}</i><em class="${isLong(n.id) ? 'long' : ''}">${symHTML(n.id)}</em><span>${esc(hy(n.name))}</span></button>`;
}
function renderWorld() {
  renderFilter();
  const q = S.q.trim().toLowerCase();
  const mine = all().filter(n => has(n.id) && (S.filter === 'alle' || n.type === S.filter) && (!q || n.name.toLowerCase().includes(q)))
    .sort((a, b) => a.name.localeCompare(b.name, 'de'));
  const groups = ORDER.map(t => [t, mine.filter(n => n.type === t)]).filter(([, l]) => l.length);
  let k = 0;
  $('#inv').innerHTML = groups.map(([t, l]) => `<div class="wgroup">
      <p class="tsec" style="--c:${TYPES[t].color}"><span class="tdot"></span>${t === 'raw' ? 'Natur' : PLURAL[t]}<span class="n">${l.length}</span>${t === 'raw' ? '<small>frei verfügbar</small>' : ''}</p>
      <div class="wgrid">${l.map(n => tileHTML(n, k++)).join('')}</div></div>`).join('')
    || `<p class="empty">${q ? 'Nichts gefunden. Vielleicht hast du es noch nicht erschaffen?' : 'Noch leer.'}</p>`;
  fitText($('#inv'));
}

// ---------------------------------------------------------------- Werkbank
let STAT = null; // vorübergehende Meldung
function renderBench() {
  const box = $('#bitems');
  const n = S.pin && node(S.pin);
  const lead = n ? `<span class="bgoal" style="--c:${col(n.id)}"><span class="smed sm"><em>?</em></span><span class="bprog"><b>${S.bench.length}</b>/${ins(n).length}</span></span>` : '';
  box.innerHTML = lead + (S.bench.length ? S.bench.map(id => `<button class="chip bchip" data-id="${id}" aria-label="${esc(node(id).name)} wegnehmen">${med(id, 'xs')}<span>${esc(node(id).name)}</span></button>`).join('')
    : `<span class="bempty">${n ? 'Lege passende Dinge aus deiner Welt hierher.' : 'Tippe unten auf Dinge deiner Welt – oder oben auf ein Rätsel.'}</span>`);
  $('#bclear').hidden = !S.bench.length;
  const st = $('#bstat');
  st.classList.remove('bad', 'good');
  if (STAT) { st.innerHTML = STAT.html; st.classList.add(STAT.cls); return; }
  if (n) st.textContent = `${ins(n).length - S.bench.length} fehlen noch`;
  else if (S.bench.length) { const c = REACH.filter(fits).length; st.textContent = c === 1 ? 'Passt zu einem Rätsel' : `Passt zu ${c} Rätseln`; }
  else st.textContent = '';
}
let statTimer = 0;
function say(html, cls = 'bad', ms = 2600) {
  STAT = { html, cls }; clearTimeout(statTimer);
  statTimer = setTimeout(() => { STAT = null; renderBench(); }, ms);
  renderBench();
}
function renderAll() { renderHead(); renderTask(); renderReach(); renderWorld(); renderBench(); }
function renderPlay() { renderTask(); renderReach(); renderBench(); for (const t of document.querySelectorAll('#inv .wt')) t.classList.toggle('on', S.bench.includes(t.dataset.id)); }

// Ding von der Kachel zur Werkbank fliegen lassen
function fly(from, id) {
  if (calm() || !from) return;
  const a = from.getBoundingClientRect(), tray = $('#bitems').getBoundingClientRect();
  const g = document.createElement('div');
  g.className = 'flyer'; g.innerHTML = med(id);
  Object.assign(g.style, { left: a.left + a.width / 2 - 22 + 'px', top: a.top + a.height / 2 - 22 + 'px' });
  document.body.append(g);
  const dx = Math.min(tray.right - 60, tray.left + 40 + S.bench.length * 90) - (a.left + a.width / 2), dy = tray.top + tray.height / 2 - (a.top + a.height / 2);
  g.animate([{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: `translate(${dx * .5}px,${dy * .5 - 60}px) scale(.9)`, opacity: 1, offset: .5 },
    { transform: `translate(${dx}px,${dy}px) scale(.55)`, opacity: .2 }], { duration: 520, easing: 'cubic-bezier(.3,.7,.3,1)' }).onfinish = () => g.remove();
}
function shake(el) { if (!el || calm()) return; el.classList.remove('nope'); void el.offsetWidth; el.classList.add('nope'); }

function put(id, from) {
  if (S.fresh.delete(id)) from?.classList.remove('new');
  if (S.bench.includes(id)) { S.bench = S.bench.filter(b => b !== id); buzz(5); STAT = null; renderPlay(); save(); return; }
  const n = node(id), pin = S.pin && node(S.pin);
  const ok = pin ? ins(pin).includes(id) : REACH.some(r => [...S.bench, id].every(b => ins(r).includes(b)));
  if (!ok) {
    S.slips++; shake(from); buzz([10, 40, 10]);
    say(pin ? `<b>${esc(n.name)}</b> gehört nicht dazu.` : S.bench.length ? `<b>${esc(n.name)}</b> passt nicht zu dieser Kombination.` : `<b>${esc(n.name)}</b> braucht gerade kein Rätsel in Reichweite.`);
    return;
  }
  fly(from, id); buzz(8);
  S.bench.push(id); STAT = null;
  const done = (pin ? [pin] : REACH).filter(r => same(ins(r), S.bench));
  renderPlay(); save();
  if (done.length) setTimeout(() => create(done), calm() ? 0 : 380);
}

function hint() {
  const n = S.pin && node(S.pin); if (!n) return;
  const miss = ins(n).filter(i => !S.bench.includes(i));
  if (!miss.length) return;
  // Zuerst den Rohstoff oder das Werkzeug verraten, das am wenigsten offensichtlich ist: das tiefste
  const id = miss.sort((a, b) => tier(b) - tier(a))[0];
  S.hinted = true; S.hints++;
  const tile = document.querySelector(`#inv .wt[data-id="${id}"]`);
  say(`Tipp: <b>${esc(node(id).name)}</b> gehört dazu.`, 'good', 3200);
  put(id, tile);
}

// ---------------------------------------------------------------- Erschaffen
function create(list) {
  const before = new Set(REACH.map(n => n.id));
  const master = S.slips === 0 && !S.hinted;
  for (const n of list) { S.found.add(n.id); S.fresh.add(n.id); if (master) S.master.add(n.id); }
  const wasPin = S.pin;
  S.bench = []; S.slips = 0; S.hinted = false; STAT = null;
  if (list.some(n => n.id === wasPin)) S.pin = null;
  const out = sync();
  const fresh = REACH.filter(n => !before.has(n.id));
  save();
  renderAll();
  buzz([14, 70, 22]);
  reveal(list[0], { master, fresh, raws: out.raws, auto: out.auto.filter(id => !list.some(n => n.id === id)), more: list.slice(1) });
}

// Enthüllung: das neue Ding als grosse Karte
function reveal(n, { master = false, fresh = [], raws = [], auto = [], more = [], replay = false } = {}) {
  const mile = MILES.includes(n.id);
  const needs = n.needs || [], tools = (n.tools || []).filter(t => !needs.includes(t));
  const news = [];
  if (fresh.length) news.push(`<div class="rvn"><p class="slabel">Neu in Reichweite</p><div class="rvsil">${fresh.slice(0, 8).map(f => `<span class="smed sm" style="--c:${col(f.id)}"><em>?</em></span>`).join('')}${fresh.length > 8 ? `<span class="more">+${fresh.length - 8}</span>` : ''}</div><p class="rvsub">${fresh.length === 1 ? 'Ein neues Rätsel wartet.' : `${fresh.length} neue Rätsel warten.`}</p></div>`);
  if (raws.length) news.push(`<div class="rvn"><p class="slabel">Die Natur gibt dir</p><div class="chips">${raws.map(id => chip(id)).join('')}</div></div>`);
  if (auto.length) news.push(`<div class="rvn"><p class="slabel">Freigegeben</p><div class="chips">${auto.map(id => chip(id)).join('')}</div><p class="rvsub">Gefährliche Stoffe stellst du hier nicht selbst her, sie werden dir bereitgestellt.</p></div>`);
  if (more.length) news.push(`<div class="rvn"><p class="slabel">Gleichzeitig entstanden</p><div class="chips">${more.map(m => chip(m.id)).join('')}</div></div>`);
  const L = $('#layer');
  L.innerHTML = `<div class="rv" style="--c:${col(n.id)}" role="dialog" aria-modal="true" aria-labelledby="rvname">
    <canvas class="sparks"></canvas>
    <div class="rvcard">
      <p class="kicker">${replay ? 'Aus deiner Welt' : mile ? 'Meilenstein erreicht' : 'Neu erschaffen'}</p>
      <div class="rvmed">${med(n.id, 'big')}</div>
      <h2 id="rvname">${esc(hy(n.name))}</h2>
      <p class="rvmeta">${esc(LABEL(n.type))} · Stufe ${tier(n.id)}${n.category ? ' · ' + esc(n.category) : ''}</p>
      ${master && !replay ? '<p class="seal"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/></svg>Meisterstück · ohne Fehlgriff und Tipp</p>' : ''}
      ${n.desc ? `<p class="rvdesc">${esc(n.desc)}</p>` : ''}
      <div class="rvrec">
        ${needs.length ? `<div><p class="slabel">Bestandteile</p><div class="chips">${needs.map(id => chip(id)).join('')}</div></div>` : ''}
        ${tools.length ? `<div><p class="slabel">Werkzeuge</p><div class="chips">${tools.map(id => chip(id)).join('')}</div></div>` : ''}
      </div>
      ${news.join('')}
      <div class="rvact"><a class="btn" href="index.html#/${n.id}/needs">Im Periodensystem</a><button class="btn primary" id="rvgo">${replay ? 'Schliessen' : 'Weiter'}</button></div>
    </div></div>`;
  fitText(L);
  const rv = L.querySelector('.rv');
  requestAnimationFrame(() => rv.classList.add('in'));
  const close = () => { rv.classList.remove('in'); rv.classList.add('out'); setTimeout(() => { L.innerHTML = ''; }, calm() ? 0 : 260); document.removeEventListener('keydown', esc_); };
  const esc_ = e => { if (e.key === 'Escape' || e.key === 'Enter') close(); };
  document.addEventListener('keydown', esc_);
  rv.addEventListener('click', e => { if (e.target === rv || e.target.closest('#rvgo')) close(); });
  setTimeout(() => L.querySelector('#rvgo')?.focus({ preventScroll: true }), 50);
  const m = L.querySelector('.rvmed .med');
  if (!calm() && m) setTimeout(() => { m.classList.add('glint'); }, 520);
  if (!replay) sparks(rv.querySelector('.sparks'), col(n.id), mile ? 110 : 56, m);
}

// Funkenregen in der Farbe des Dings
function sparks(cv, color, count, from) {
  if (!cv || calm()) return;
  const dpr = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight;
  cv.width = W * dpr; cv.height = H * dpr; const c = cv.getContext('2d'); c.scale(dpr, dpr);
  const r = from?.getBoundingClientRect(), cx = r ? r.left + r.width / 2 : W / 2, cy = r ? r.top + r.height / 2 : H * 0.3;
  const gold = '#d9b76a';
  const P = Array.from({ length: count }, () => {
    const a = Math.random() * Math.PI * 2, v = 2 + Math.random() * 6.5;
    return { x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2.5, r: .8 + Math.random() * 2.2, life: 0, max: 26 + Math.random() * 34, c: Math.random() < .35 ? gold : color };
  });
  const t0 = performance.now();
  const step = () => {
    c.clearRect(0, 0, W, H);
    let alive = 0;
    for (const p of P) {
      if (p.life++ > p.max) continue; alive++;
      p.vx *= .985; p.vy = p.vy * .985 + .11; p.x += p.vx; p.y += p.vy;
      c.globalAlpha = Math.max(0, 1 - p.life / p.max); c.fillStyle = p.c;
      c.beginPath(); c.arc(p.x, p.y, p.r, 0, Math.PI * 2); c.fill();
    }
    if (alive && performance.now() - t0 < 4000) requestAnimationFrame(step); else c.clearRect(0, 0, W, H);
  };
  setTimeout(() => requestAnimationFrame(step), 260);
}

// ---------------------------------------------------------------- Einstieg
function intro() {
  const L = $('#layer');
  const demo = ['holz', 'feuerstein', 'pyrit'].filter(id => node(id));
  L.innerHTML = `<div class="rv intro" role="dialog" aria-modal="true" aria-labelledby="inh">
    <div class="rvcard">
      <div class="inviz">${demo.map((id, i) => `<span class="ini" style="animation-delay:${200 + i * 160}ms">${med(id)}</span>`).join('<i class="iplus">+</i>')}<i class="iarrow"></i><span class="ini goal" style="animation-delay:900ms"><span class="smed" style="--c:${TYPES.energy.color}"><em>?</em></span></span></div>
      <p class="kicker">Ursprung · Das Spiel</p>
      <h2 id="inh">Erschaffe <em>die Welt.</em></h2>
      <p class="rvdesc">Du beginnst mit nichts als der Natur. Kombiniere Rohstoffe und Werkzeuge nach echten Rezepten – vom ersten Feuer bis zum Smartphone.</p>
      <ol class="rules">
        <li><span><b>Wähle ein Rätsel.</b> Die Beschreibung verrät, welches Ding gemeint ist.</span></li>
        <li><span><b>Lege auf die Werkbank,</b> was es braucht: Bestandteile und Werkzeuge.</span></li>
        <li><span><b>Stimmt das Rezept,</b> entsteht etwas Neues – und deine Welt wächst.</span></li>
      </ol>
      <div class="rvact one"><button class="btn primary" id="rvgo">Mit dem Feuer beginnen</button></div>
    </div></div>`;
  const rv = L.querySelector('.rv');
  requestAnimationFrame(() => rv.classList.add('in'));
  L.querySelector('#rvgo').addEventListener('click', () => {
    S.intro = true; if (node(START) && REACH.some(n => n.id === START)) S.pin = START; save();
    rv.classList.remove('in'); rv.classList.add('out');
    setTimeout(() => { L.innerHTML = ''; renderAll(); $('#task').scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'start' }); }, calm() ? 0 : 260);
  });
}

// ---------------------------------------------------------------- Bedienung
$('#reach').addEventListener('click', e => {
  const b = e.target.closest('.sil'); if (!b) return;
  const id = b.dataset.id;
  S.pin = S.pin === id ? null : id;
  // Was auf der Werkbank nicht zum neuen Rätsel passt, wandert zurück
  if (S.pin) S.bench = S.bench.filter(x => ins(node(S.pin)).includes(x));
  S.slips = 0; S.hinted = false; STAT = null; buzz(6); save();
  renderPlay();
  if (S.pin) requestAnimationFrame(() => $('#task').scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'nearest' }));
});
$('#task').addEventListener('click', e => {
  if (e.target.closest('#unpin')) { S.pin = null; save(); renderPlay(); }
  else if (e.target.closest('#hintbtn')) hint();
});
$('#reachall').addEventListener('click', () => { S.reachAll = !S.reachAll; renderReach(); });
$('#inv').addEventListener('click', e => { const t = e.target.closest('.wt'); if (t) put(t.dataset.id, t); });
$('#bitems').addEventListener('click', e => { const c = e.target.closest('.bchip'); if (c) put(c.dataset.id, null); });
$('#bclear').addEventListener('click', () => { S.bench = []; STAT = null; buzz(5); renderPlay(); });
$('#wfilter').addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; S.filter = b.dataset.f; renderWorld(); });
$('#wq').addEventListener('input', e => { S.q = e.target.value; renderWorld(); });
$('#miles').addEventListener('click', e => { const b = e.target.closest('.mile.done'); if (b) reveal(node(b.dataset.id), { replay: true }); });
$('#reset').addEventListener('click', () => {
  if (!confirm('Deine ganze Welt löschen und von vorne beginnen?')) return;
  Object.assign(S, { found: new Set(), seen: new Set(), master: new Set(), fresh: new Set(), hints: 0, pin: null, intro: false, bench: [], slips: 0, hinted: false });
  save(); sync(); renderAll(); scrollTo({ top: 0 }); intro();
});
$('#share').addEventListener('click', async () => {
  const found = [...S.found].filter(id => !isRaw(node(id)));
  const last = [...S.found].reverse().map(node).find(n => n && !isRaw(n));
  const text = `Ich habe in «Ursprung» schon ${found.length} Dinge aus dem Nichts erschaffen${last ? ', zuletzt ' + last.name : ''}. Schaffst du es bis zum Smartphone?`;
  const url = new URL('spiel.html', location.href).href;
  try {
    if (navigator.share) await navigator.share({ title: 'Erschaffe die Welt', text, url });
    else { await navigator.clipboard.writeText(text + ' ' + url); say('Link kopiert.', 'good', 2000); }
  } catch {}
});

// ---------------------------------------------------------------- Start
restore();
sync();
save();
renderAll();
if (!S.intro) intro();
// Frische Daten aus der Datenbank: Welt neu berechnen, Fortschritt bleibt
BOOT.refresh.then(changed => { if (!changed) return; resetTiers(); restore(); sync(); save(); renderAll(); });
