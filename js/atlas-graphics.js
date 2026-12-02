import { TYPES } from './store.js';
import { solved } from './progress.js';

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
export const hy = name => name.split(/(\s|-)/).map(hyWord).join('');
export const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function atlasGraphics(node, symbol) {
  const col = id => TYPES[node(id).type].color;
  const sym = id => symbol(id) || node(id).name.slice(0, 2);
  // Formeln: tiefgestellte Ziffern mit den Ziffern der Schrift setzen (Fraunces hat keine ₂-Zeichen)
  const SUBS = '₀₁₂₃₄₅₆₇₈₉';
  const symHTML = id => esc(sym(id)).replace(/[₀-₉]+/g, m => `<sub>${[...m].map(c => SUBS.indexOf(c)).join('')}</sub>`).replace(/⁻/g, '<sup>−</sup>');
  const isLong = id => sym(id).replace(/[₀-₉()]/g, '').length > 3 || sym(id).length > 4;
  const TIER = {};
  // Stufe = Verarbeitungsschritte entlang der Bestandteile (Werkzeuge verlängern die Kette nicht)
  const tier = id => {
    if (id in TIER) return TIER[id];
    const n = node(id), needs = n.needs || [];
    return (TIER[id] = needs.length ? 1 + Math.max(...needs.map(tier)) : (n.tools || []).length ? 1 : 0);
  };

  const med = (id, cls = '') => `<span class="med ${cls} ${isLong(id) ? 'long' : ''} ${sym(id).length >= 3 ? 'mid' : ''}" style="--c:${col(id)}"><i>${tier(id)}</i><em>${symHTML(id)}</em></span>`;
  const tile = (n, k) => `<button class="el ${n.type === 'tool' ? 'tool' : ''}" data-id="${n.id}" style="--c:${col(n.id)};animation-delay:${Math.min(500, k * 10)}ms">
    <i>${tier(n.id)}</i>${solved(n.id) ? '<b class="learned-tick" aria-label="Übung gelöst">✓</b>' : ''}<em class="${isLong(n.id) ? 'long' : ''}">${symHTML(n.id)}</em><span>${esc(hy(n.name))}</span></button>`;
  return { col, sym, symHTML, isLong, tier, med, tile, resetTiers() {
    for (const id in TIER) delete TIER[id];
  } };
}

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
export function fitText(scope = document) {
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
