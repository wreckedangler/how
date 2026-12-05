import {units} from './units.js';

import {BY_ID,SYM} from './store.js';
import {atlasGraphics} from './atlas-graphics.js';
import {shuffle} from './exercise.js';
import {paths} from './paths.js';

const {med}=atlasGraphics(id=>BY_ID[id],id=>SYM[id]);
const root=document.querySelector('#unit');
const card=id=>med(id,'xs')+' '+BY_ID[id].name;
const section=(title,body)=>'<section><h2>'+title+'</h2>'+body+'</section>';
const paragraph=text=>'<p>'+text+'</p>';
const curriculum='https://so.lehrplan.ch/container/SO_DE_Fachbereich_NMG.pdf#page=46';
function guide(u){
  return section('Vor der Stunde',paragraph(u.goal)+paragraph('<strong>Bereitlegen</strong> · '+u.material)+paragraph('Zu zweit an einem Gerät oder gemeinsam am Beamer. Ohne Bildschirm erhält jedes Paar den Kinderbogen.'))+
    section('25 Minuten Unterricht', '<ol><li><b>5 Min. · Vermutung</b><p>'+u.observe+' Lass zwei verschiedene Vermutungen stehen.</p></li><li><b>15 Min. · Untersuchen und begründen</b><p>'+u.pair+' Öffne danach die Erklärung und vergleicht sie mit euren Beobachtungen.</p></li><li><b>5 Min. · Einzeln zeigen</b><p>'+u.exit+'</p></li></ol>')+
    section('Worauf du achten kannst',paragraph(u.criterion)+paragraph('Eine mögliche Erklärung: '+u.example)+paragraph('Typische Vorstellung: '+u.misconception))+
    section('In der Folgestunde · 3 Minuten',paragraph(u.later)+paragraph('<b>Erwartung</b> · '+u.laterAnswer))+
    section('Einordnung',paragraph(u.curriculum+' <a href="'+curriculum+'">Lehrplan 21 Solothurn</a>')+paragraph('Unterrichtsentwurf · Version 1.0 · Externe fachliche Freigabe und Erprobung stehen aus.'));
}
function handout(u){
  return section('1 · Schau genau hin',paragraph(u.observe)+'<div class="sketch"></div>')+
    section('2 · Lege den Herstellungsbaum',paragraph(u.tree+' Schneide die Karten unten aus oder trage ihre Namen ein.')+slots(u,false)+paragraph(u.pair))+
    section('3 · Erkläre mit einer Zeichnung',paragraph(u.exit)+'<div class="sketch large"></div>')+
    section('Karten zum Ausschneiden','<div class="bank">'+[1,2,0].map(i=>'<span>'+card(u.cards[i])+'</span>').join('')+'</div>');
}
function slots(u,interactive){
  return '<div class="branches">'+u.labels.map((label,i)=>'<div><small>'+label+'</small>'+(interactive?'<button data-slot="'+i+'" aria-label="'+label+'">Hier einsetzen</button>':'<div class="write"></div>')+'</div>').join('')+'</div>';
}
const backIcon='<svg class="navmark back" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="icons/navigation.svg#back"></use></svg>';
const nextIcon='<svg class="navmark forward go" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="icons/navigation.svg#back"></use></svg>';
// Übersicht: alle Unterrichtspakete als Karten, gleich aufgebaut wie die Lernpfade
function overview(){
  document.title='Unterrichten · Ursprung';
  root.innerHTML='<div class="learnhead"><p class="kicker">Für Lehrpersonen · ab der 3. Klasse</p><h1 tabindex="-1">Für den <em>Unterricht.</em></h1><p>Je eine Lektion von 25 Minuten mit Partnerauftrag, Kinderbogen, Handreichung und einer kurzen Wiederholung in der Folgestunde.</p></div><div class="pathlist">'+
    Object.entries(units).map(([id,u])=>{
      const p=paths.find(p=>p.id===id);
      const chain=p?'<div class="specimens">'+p.stops.map(([s])=>BY_ID[s]?med(s):'').join('<i aria-hidden="true"></i>')+'</div>':'';
      return '<a class="pathcard" style="--accent:'+(p?p.color:'#b8892c')+'" href="#'+id+'">'+chain+'<span class="kicker">25 Min. · '+esc(u.title)+'</span><h2>'+esc(u.question)+'</h2><p>'+esc(u.goal)+'</p>'+nextIcon+'</a>';
    }).join('')+'</div><p class="fine">Unterrichtsentwürfe · Externe fachliche Freigabe und Erprobung stehen aus.</p>';
  root.querySelector('h1').focus({preventScroll:true});scrollTo(0,0);
}
const esc=v=>String(v).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function route(){
  const [slug,view]=location.hash.slice(1).split('/');
  if(!Object.hasOwn(units,slug)){overview();return;}
  const id=slug,u=units[id];
  document.title=u.title+' · Ursprung';
  const go=(v,label)=>'<a class="pillbtn dark" href="#'+id+'/'+v+'">'+label+'</a>';
  const go2=(v,label)=>'<a class="pillbtn" href="#'+id+'/'+v+'">'+label+'</a>';
  const pdf=(file,label)=>'<a class="pillbtn" href="material/'+id+'-'+file+'.pdf">'+label+'</a>';
  let body='';
  if(view==='kinderbogen') body=handout(u);
  else if(view==='handreichung') body=guide(u);
  else if(view==='auftrag'){
    body=section('Was vermutest du?',paragraph(u.observe))+section(u.tree,paragraph('Tippe eine Karte an und dann den passenden Platz. Du kannst deine Wahl bis zur Prüfung ändern.')+'<div class="bank">'+shuffle(u.cards).map(c=>'<button data-card="'+c+'" aria-pressed="false">'+card(c)+'</button>').join('')+'</div>'+slots(u,true)+'<p role="status" id="message"></p><button class="pillbtn dark" id="check" disabled>Baum prüfen</button>')+
      '<div id="explain" hidden>'+section('Erklärt einander den Weg',paragraph(u.story)+paragraph(u.pair))+section('Jetzt du',paragraph(u.exit))+'<div class="unitactions">'+go('familie','Zu Hause weiterforschen')+'<a class="pillbtn" href="lernen.html#pfad/'+u.next+'/0">'+u.nextLabel+'</a></div></div>';
  } else if(view==='rueckblick')body=section('Aus dem Gedächtnis',paragraph(u.later)+'<details><summary>Nach dem Erklären vergleichen</summary>'+paragraph(u.laterAnswer)+'</details>');
  else if(view==='familie')body=section('Fünf Minuten zu Hause',paragraph(u.family)+'<details><summary>Gemeinsam nachschauen</summary>'+paragraph(u.story)+'</details>');
  else body='<div class="unitactions">'+go('auftrag','Partner- oder Beamerauftrag starten')+go2('rueckblick','Folgestunde öffnen')+go2('familie','Familienentdeckung')+'</div><div class="unitactions">'+pdf('kinderbogen','Kinderbogen · PDF')+pdf('handreichung','Handreichung · PDF')+'</div>'+guide(u);
  const titles={kinderbogen:'Kinderbogen',handreichung:'Handreichung',auftrag:'Partnerauftrag',rueckblick:'Folgestunde',familie:'Familienentdeckung'};
  root.innerHTML=(view?'<a class="crumb" href="#'+id+'">'+backIcon+'Unterrichtspaket</a>':'<a class="crumb" href="#">'+backIcon+'Alle Pakete</a>')+'<div class="learnhead"><p class="kicker">'+u.title+' · '+(titles[view]||'Unterrichtspaket · ab der 3. Klasse')+'</p><h1 tabindex="-1">'+u.question+'</h1></div><article class="unitbody">'+body+'</article>';
  if(view==='auftrag')bindTree(u);
  root.querySelector('h1').focus({preventScroll:true});scrollTo(0,0);
}
function bindTree(u){
  let active=null,values=[null,null,null],assisted=false;
  const check=root.querySelector('#check'),message=root.querySelector('#message');
  const cards=[...root.querySelectorAll('[data-card]')],slots=[...root.querySelectorAll('[data-slot]')];
  function draw(){
    for(const b of cards)b.setAttribute('aria-pressed',String(active===b.dataset.card));
    slots.forEach((b,i)=>{b.innerHTML=values[i]?card(values[i]):'Hier einsetzen';b.setAttribute('aria-label',u.labels[i]+', '+(values[i]?BY_ID[values[i]].name:'leer'));});
    check.disabled=!values.every(Boolean);
  }
  for(const b of cards)b.onclick=()=>{active=b.dataset.card;message.textContent=BY_ID[active].name+' gewählt. Tippe jetzt auf einen Platz.';draw();};
  slots.forEach((b,i)=>b.onclick=()=>{
    if(!active){message.textContent='Wähle zuerst eine der drei Karten.';return;}
    values=values.map(v=>v===active?null:v);values[i]=active;active=null;message.textContent='';draw();
  });
  check.onclick=()=>{
    const wrong=values.findIndex((v,i)=>v!==u.cards[i]);
    if(wrong>=0){assisted=true;message.textContent=u.labels[wrong]+': '+u.hints[wrong];return;}
    message.textContent=assisted?'Mit Hinweis richtig zugeordnet. Erkläre jetzt eine Verbindung.':'Selbstständig richtig zugeordnet. Erkläre jetzt eine Verbindung.';
    for(const b of [...cards,...slots,check])b.disabled=true;
    root.querySelector('#explain').hidden=false;
  };
}
window.addEventListener('hashchange',route);route();
