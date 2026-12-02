// Datenquelle: live aus Supabase, mit den lokalen Daten als Rückfall (offline / Fehler)
import * as LOCAL from '../data/graph.js';

const URL = 'https://tzobvtmmondyjhfnniah.supabase.co';
const KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InR6b2J2dG1tb25keWpoZm5uaWFoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxMzEzMDEsImV4cCI6MjExMTcwNzMwMX0.Lam20Ast7uI_lJHnvyKAwtsBLWCoULjRereR1twZnIE'; // öffentlicher Lese-Schlüssel (RLS: nur lesen)

export const TYPES = LOCAL.TYPES;
export const PLURAL = LOCAL.PLURAL;
export const inputsOf = n => [...(n.needs || []), ...(n.tools || [])];
export let NODES = LOCAL.NODES;
export let SYM = { ...LOCAL.SYM };
export let BY_ID = {};
export let USED_BY = {};
export let FEATURED = LOCAL.FEATURED;
export let SOURCE = 'lokal';

function index() {
  BY_ID = Object.fromEntries(NODES.map(n => [n.id, n]));
  // Verweise auf unbekannte Dinge still entfernen, damit nie ein Baum bricht
  for (const n of NODES) { n.needs = (n.needs || []).filter(i => BY_ID[i]); n.tools = (n.tools || []).filter(i => BY_ID[i]); }
  USED_BY = {};
  for (const n of NODES) for (const i of inputsOf(n)) (USED_BY[i] ||= []).push(n.id);
  FEATURED = LOCAL.FEATURED.filter(id => BY_ID[id]);
}

// Nur die Felder, die die App braucht (kleinere Antwort = schneller)
const COLS = 'id,name,type,sym,era,descr,needs,tools,cond,steps,warn,safety,auto,checked_at,category';
const CACHE_KEY = 'ur_data_v1';

async function fetchAll() {
  const rows = [], page = 1000;
  for (let from = 0; ; from += page) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 8000);
    const r = await fetch(`${URL}/rest/v1/things?select=${COLS}&order=id`, {
      headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, Range: `${from}-${from + page - 1}` }, signal: ctl.signal, cache: 'no-cache' });
    clearTimeout(t);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const chunk = await r.json();
    rows.push(...chunk);
    if (chunk.length < page) return rows;
  }
}
function apply(rows) {
  NODES = rows.map(r => ({ id: r.id, name: r.name, type: r.type, era: r.era, desc: r.descr, needs: r.needs, tools: r.tools,
    cond: r.cond, steps: r.steps, warn: r.warn, safety: r.safety, auto: r.auto, checked: !!r.checked_at, category: r.category }));
  SYM = Object.fromEntries(rows.map(r => [r.id, r.sym]));
  index();
}

// Startet sofort: Mit gespeicherten Daten (vom letzten Besuch) ist die App ohne Wartezeit da.
// Die frischen Daten kommen im Hintergrund; «refresh» meldet, ob sich etwas geändert hat.
export function load() {
  let cachedText = null;
  try { cachedText = localStorage.getItem(CACHE_KEY); } catch {}
  if (cachedText) { try { apply(JSON.parse(cachedText)); SOURCE = 'cache'; } catch { cachedText = null; } }
  const refresh = fetchAll().then(rows => {
    if (!rows.length) return false;
    const text = JSON.stringify(rows);
    if (text === cachedText) { SOURCE = 'live'; return false; }
    apply(rows); SOURCE = 'live';
    try { localStorage.setItem(CACHE_KEY, text); } catch {}
    return true;
  }).catch(e => { console.warn('Supabase nicht erreichbar, nutze gespeicherte/lokale Daten', e); return false; });
  return { cached: !!cachedText, refresh };
}
index();
