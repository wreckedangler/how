import { atlasGraphics, fitText } from './atlas-graphics.js';
import {get, mark, solved} from './progress.js';
import { NODES, SYM, TYPES, PLURAL, load } from './store.js';
import { exercise, shuffle } from './exercise.js';
import { paths } from './paths.js';

const source = load();
if (!source.cached) await source.refresh;
// Keep the catalogue consistent throughout a learning session.
const nodes = [...NODES].sort((a,b)=>a.name.localeCompare(b.name,'de'));
const byId = new Map(nodes.map(n=>[n.id,n]));
const symbols = {...SYM};
const available = paths.filter(p=>p.stops.every(([id])=>byId.has(id)));
const root = document.querySelector('#lesson');
const esc = v => String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const done = p => get('abschluss.'+p.id);
const stationKey = (p,i) => 'station.'+p.id+'.'+p.stops[i][0];
const position = p => {
  const i = p.stops.findIndex((_,i)=>!get(stationKey(p,i)));
  return i < 0 ? p.stops.length : i;
};
const { med: token, tile } = atlasGraphics(id => byId.get(id), id => symbols[id]);
// Drei Stationen als Kette; in einer Station: erledigt, jetzt, noch offen
const line = (p,now) => '<div class="specimens'+(now===undefined?'':' progress')+'"'+(now===undefined?'':' aria-label="Station '+(now+1)+' von '+p.stops.length+'"')+'>'+p.stops.map(([id],i)=>now===undefined?token(id):'<span class="stop '+(i<now?'done':i===now?'now':'next')+'"'+(i===now?' aria-current="step"':'')+'>'+token(id)+'</span>').join('<i aria-hidden="true"></i>')+'</div>';
const link = (href,label) => '<a class="pillbtn dark" href="#'+href+'">'+label+'</a>';
const header = (title,sub,kicker) => '<div class="learnhead">'+(kicker?'<p class="kicker">'+kicker+'</p>':'')+'<h1 tabindex="-1">'+title+'</h1>'+(sub?'<p>'+sub+'</p>':'')+'</div>';
const icon = (name,cls='') => '<svg class="navmark '+cls+'" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="icons/navigation.svg#'+name+'"></use></svg>';
const crumb = (href,label) => '<a class="crumb" href="#'+href+'">'+icon('back')+label+'</a>';
const chip = id => '<span class="chip">'+token(id,'xs')+'<span>'+esc(byId.get(id).name)+'</span></span>';
const pathUrl = (p,i=position(p)) => 'pfad/'+p.id+'/'+i;
let filter='alle', query='';
function library() {
  root.innerHTML=header('Die <em>Lernwerkstatt.</em>','Folge einem Material durch drei Stationen. Halte deine Beobachtungen auf Papier fest und prüfe danach, was du aus dem Gedächtnis erklären kannst.')+
    '<div class="pathlist">'+available.map(p=>{
      const i=position(p);
      return '<a class="pathcard" style="--accent:'+p.color+'" href="#'+(done(p)?'bilanz/'+p.id:pathUrl(p))+'">'+line(p)+'<span class="kicker">'+p.time+' Min. · '+(done(p)?'Abgeschlossen':i?i+' von 3 Stationen':'3 Stationen')+'</span><h2>'+p.title+'</h2><p>'+p.goal+'</p>'+icon('back','forward go')+'</a>';
    }).join('')+'</div><p class="fine">Jede Station mit Zeichenauftrag fürs Lernheft. Zeitangaben sind Richtwerte. Die fachliche Freigabe durch eine Lehrperson steht aus.</p>';
}
function collection() {
  const count=nodes.filter(n=>solved(n.id)).length;
  root.innerHTML=header('Meine <em>Sammlung.</em>','Wähle ein Feld zum Üben. Dein Fortschritt bleibt in diesem Browser.',count+' von '+nodes.length+' Dingen gelöst')+
    '<progress aria-label="Gelöste Dinge" value="'+count+'" max="'+nodes.length+'"></progress><div class="filters"><input type="search" aria-label="Sammlung durchsuchen" placeholder="Ding suchen …"><select aria-label="Lernstand"><option value="alle">Alle Dinge</option><option value="offen">Noch offen</option><option value="fertig">Gelöst</option></select></div><div id="fields"></div>';
  const input=root.querySelector('input'),select=root.querySelector('select');
  input.value=query; select.value=filter;
  function fields(){
    const filtered=nodes.filter(n=>n.name.toLocaleLowerCase('de').includes(query.trim().toLocaleLowerCase('de')) && (filter==='alle'||Boolean(solved(n.id))===(filter==='fertig')));
    root.querySelector('#fields').innerHTML=Object.entries(TYPES).map(([type,info])=>{
      const group=filtered.filter(n=>n.type===type);
      return group.length?'<h2 class="tsec"><span class="tdot" style="--c:'+info.color+'"></span>'+(PLURAL[type]||info.label)+'<span class="n">'+group.length+'</span></h2><div class="ptable">'+group.map((n,i)=>tile(n,i)).join('')+'</div>':'';
    }).join('') || '<p>Keine passenden Dinge. Ändere den Suchbegriff oder den Lernstand.</p>';
    for (const b of root.querySelectorAll('.ptable [data-id]')) {
      b.classList.add('field');
      b.classList.toggle('owned',Boolean(solved(b.dataset.id)));
      b.onclick=()=>{location.hash='ding/'+encodeURIComponent(b.dataset.id);};
    }
    fitText(root.querySelector('#fields'));
  }
  input.oninput=()=>{query=input.value;fields();}; select.onchange=()=>{filter=select.value;fields();};fields();
}
function station(p,i) {
  if(i===p.stops.length){transfer(p);return;}
  const [id,title,reading,task]=p.stops[i], n=byId.get(id);
  const build=exercise(n,nodes,'build');
  const ingredients=build.title==='Bau es selbst'
    ? '<div class="dsec">Braucht</div><div class="chips">'+build.answers.map(chip).join('')+'</div>'
    : '';
  root.innerHTML=crumb('pfade','Lernpfade')+header(title,'',p.title+' · Station '+(i+1)+' von 3')+
    '<article class="reading" style="--accent:'+p.color+'">'+line(p,i)+'<h2>'+esc(n.name)+'</h2><p>'+reading+'</p>'+ingredients+'<aside><strong>In dein Lernheft</strong><p>'+task+'</p></aside>'+link('uebung/'+p.id+'/'+i,'Zur Gedächtnisaufgabe')+'</article>';
}
function transfer(p) {
  const [prompt,...responses]=p.transfer;
  play({title:'Der Rückblick',prompt,answers:['0'],options:shuffle(responses.map((v,i)=>[String(i),v]))},p.title,()=>mark('abschluss.'+p.id),link('bilanz/'+p.id,'Zur Zusammenfassung'),'pfade');
}
function summary(p) {
  root.innerHTML=header('Pfad <em>abgeschlossen.</em>','',p.title)+'<article class="reading" style="--accent:'+p.color+'">'+line(p)+'<h2>Das kannst du jetzt erklären</h2><p>'+p.summary+'</p><aside><strong>Erzähl es weiter</strong><p>'+p.goal+' Nutze deine Zeichnungen und die drei Stationen für eine Erklärung in eigenen Worten.</p></aside>'+link('sammlung','Zur Sammlung')+'<nav class="practice-links"><a href="#'+pathUrl(p,0)+'">Pfad wiederholen</a></nav></article>';
}
function play(q,context,onSolve,next,back,decoration='') {
  let selected=[],pass=false;
  const backLabel=back==='sammlung'?'Sammlung':back==='pfade'?'Lernpfade':'Station '+(Number(back.split('/')[2])+1);
  root.innerHTML=crumb(back,backLabel)+header(q.title,'',esc(context))+'<article class="bench">'+decoration+'<h2>'+esc(q.prompt)+'</h2><p class="fine">Tippe Karten an oder ziehe sie ins Feld. Durch Antippen im Feld nimmst du sie zurück.</p><div class="drop" aria-label="Antwortfeld"></div><div class="options"></div><p role="status" class="feedback"></p><div class="actions"><button class="pillbtn dark" id="check">Antwort prüfen</button></div></article>';
  const drop=root.querySelector('.drop'), options=root.querySelector('.options'), feedback=root.querySelector('.feedback'),check=root.querySelector('#check');
  const labels=new Map(q.options);
  const cardLabel=id=>!q.ordered && byId.has(id) && decoration ? token(id,'xs')+esc(labels.get(id)) : esc(labels.get(id));
  function redraw(focusId){
    drop.innerHTML=selected.map((id,i)=>'<button data-remove="'+esc(id)+'" aria-label="'+esc(labels.get(id))+' entfernen">'+(q.ordered?(i+1)+'. ':'')+cardLabel(id)+' ×</button>').join('')+'<span class="vacancies" aria-hidden="true">'+Array.from({length:q.answers.length-selected.length},()=>'<i>+</i>').join('')+'</span><small>'+selected.length+' / '+q.answers.length+' gewählt</small>';
    options.innerHTML=q.options.filter(([id])=>!selected.includes(id)).map(([id,label])=>'<button draggable="true" data-add="'+esc(id)+'">'+cardLabel(id)+'</button>').join('');
    check.disabled=selected.length!==q.answers.length;
    if(focusId) [...root.querySelectorAll('[data-add],[data-remove]')].find(b=>(b.dataset.add||b.dataset.remove)===focusId)?.focus();
  }
  function add(id){
    if(pass||!labels.has(id)||selected.includes(id))return;
    if(selected.length>=q.answers.length){feedback.textContent='Das Feld ist voll. Nimm zuerst eine Karte zurück.';return;}
    selected.push(id);feedback.textContent='';redraw(id);
  }
  options.onclick=e=>{const b=e.target.closest('[data-add]');if(b)add(b.dataset.add);};
  options.ondragstart=e=>{const b=e.target.closest('[data-add]');if(b)e.dataTransfer.setData('text/plain',b.dataset.add);};
  drop.ondragover=e=>e.preventDefault();
  drop.ondrop=e=>{e.preventDefault();add(e.dataTransfer.getData('text/plain'));};
  drop.onclick=e=>{const b=e.target.closest('[data-remove]');if(!pass&&b){selected=selected.filter(id=>id!==b.dataset.remove);feedback.textContent='';redraw(b.dataset.remove);}};
  check.onclick=()=>{
    const correct=q.answers.every((id,i)=>q.ordered?selected[i]===id:selected.includes(id));
    if(!correct){
      const kept=selected.filter((id,i)=>q.ordered?false:q.answers.includes(id));
      feedback.textContent=q.ordered?'Die Reihenfolge stimmt noch nicht. Beginne mit dem ersten Schritt.':kept.length?'Die passenden Karten bleiben liegen. Ergänze die fehlenden.':'Versuche es noch einmal. Schau bei Bedarf über «Zurück» nach.';
      selected=kept;redraw();options.querySelector('button')?.focus();return;
    }
    pass=true;onSolve();drop.classList.add('correct');drop.querySelectorAll('button').forEach(b=>{b.disabled=true;b.lastChild.textContent=b.lastChild.textContent.replace(/ ×$/,'');});
    options.hidden=true;feedback.textContent='Richtig gelöst. '+(decoration?'Deine Sammlung ist aktualisiert.':'');root.querySelector('.actions').innerHTML=next;root.querySelector('.actions a')?.focus();
  };
  redraw();
}
function route() {
  const [page='pfade',arg,idx]=location.hash.slice(1).split('/');
  let decoded;
  try { decoded=decodeURIComponent(arg||''); } catch { decoded=''; }
  const p=available.find(p=>p.id===arg);
  const i=Number(idx);
  const pathPage=p&&Number.isInteger(i)&&i>=0&&i<=position(p);
  document.querySelectorAll('.learnnav a').forEach((a,j)=>{if(j===Number(['ding','sammlung'].includes(page)))a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});
  if(page==='sammlung')collection();
  else if(page==='bilanz'&&p&&done(p))summary(p);
  else if(page==='pfad'&&pathPage)station(p,i);
  else if((page==='uebung'&&pathPage&&i<p.stops.length)||page==='ding'&&byId.has(decoded)){
    const guided=page==='uebung',id=guided?p.stops[i][0]:decoded,n=byId.get(id);
    const mode=guided?['build','missing','order'][i]:idx;
    const question=exercise(n,nodes,mode);
    const base='ding/'+encodeURIComponent(id);
    const variants=guided?'':[...new Map(['build','missing','order'].map(m=>[exercise(n,nodes,m).title,m])).entries()]
      .filter(([title])=>title!==question.title)
      .map(([title,m])=>'<a href="#'+base+'/'+m+'">'+title+'</a>').join('');
    const practiceLinks=guided?'':'<nav class="practice-links" aria-label="Weiter üben"><a href="index.html#/'+encodeURIComponent(id)+'/needs">Im Baum ansehen</a>'+variants+'</nav>';
    play(question,guided?p.title+' · Station '+(i+1):'Meine Sammlung',()=>{
      mark('ding.'+id);if(guided)mark(stationKey(p,i));
    },guided?link(pathUrl(p,i+1),i===2?'Zum Rückblick':'Zur nächsten Station'):link('sammlung','Zur Sammlung'),guided?pathUrl(p,i):'sammlung','<div class="target">'+token(id)+'<strong>'+esc(n.name)+'</strong></div>');
    root.insertAdjacentHTML('beforeend',practiceLinks);
  } else library();
  window.scrollTo(0,0);root.querySelector('h1')?.focus({preventScroll:true});
}
window.addEventListener('hashchange',route);
window.addEventListener('pageshow',()=>{if(location.hash==='#sammlung')collection();});
route();
