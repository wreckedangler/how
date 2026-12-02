const key = s => 'ursprung.lernen.v1.' + s;
const memory = new Map();
export function get(s) {
  try { return memory.get(s) || localStorage.getItem(key(s)); } catch { return memory.get(s); }
}
export function mark(s) {
  memory.set(s,'1');
  try { localStorage.setItem(key(s),'1'); } catch { const note=document.querySelector('#storage-note'); if(note) note.textContent='Dein Browser erlaubt gerade nur Fortschritt für diese Sitzung.'; }
}
export const solved = id => get('ding.'+id);
