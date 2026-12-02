import { TYPES } from './store.js';

// Only these editorially selected entries use the process sequence from the atlas.
const sequences = new Set(['mehl', 'brot']);
const buildable = new Set(['brot','sauerteig','mehl','stoff','faden','spindel','webstuhl','topf','ziegel','glas','glasflasche','papier','schoepfsieb','linse','muehle','gussform','kupferdraht','leder',
  'holzbrett','holzfass','zahnrad','kette','naehmaschine','gummi','zement','beton','stahlbeton','fensterglas',
  'dachziegel','fliese','porzellan','asphalt','strasse','moebel','haus','toilette','wasserleitung','schuh',
  'nagel','schraube','schere','naehnadel','muenze','schmuck','glocke','konservendose','kerze','tinte',
  'bleistift','buch','zeitung','lettern','kompass','uhr','spiegel','brille','mikroskop','fernrohr','zahnpasta',
  'pflaster','bratpfanne','kochtopf','besteck','tasse','fussball','gitarre','kabel','lautsprecher','telefon',
  'mikrochip','glasfaser','leiterplatte','radio','bildschirm','computer','smartphone','solarzelle','rad','karren',
  'reifen','fahrrad','auto','traktor','schiene','lokomotive','segelschiff','schiff','kuehlschrank','waschmaschine',
  'zahnbuerste','plastiktuete','pet_flasche']);
const ordinary = n => !n.safety && !n.warn && (buildable.has(n.id) || ['Lebensmittel','Textil'].includes(n.category));
export const shuffle = items => {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};
export function exercise(node, nodes, requested = 'build') {
  const names = new Map(nodes.map(n => [n.id, n.name]));
  const needs = [...new Set(node.needs || [])].filter(id => names.has(id));
  const choices = (answers, exclude) => {
    const used = new Set([...exclude, node.id].map(id => names.get(id)));
    const others = shuffle(nodes.filter(n => ['raw','material','product'].includes(n.type) && !n.warn && !n.safety));
    const distractors = [];
    for (const n of others) {
      if (used.has(n.name)) continue;
      used.add(n.name);
      distractors.push(n.id);
      if (distractors.length === 3) break;
    }
    return shuffle([...answers, ...distractors]).map(id => [id, names.get(id)]);
  };
  if (requested === 'order' && ordinary(node) && sequences.has(node.id) && node.steps?.length > 1) {
    const answers = node.steps.map((_,i) => String(i));
    const options = shuffle(answers);
    if (options.every((v,i) => v === answers[i])) options.reverse();
    return {title:'Was kommt zuerst?', prompt:'Lege die Schritte in die Reihenfolge des Atlas.', ordered:true, answers, options:options.map(i => [i,node.steps[i]])};
  }
  if (ordinary(node) && needs.length) {
    const missing = requested === 'missing' && needs.length > 1;
    const answers = missing ? shuffle(needs).slice(0,1) : needs;
    const known = needs.filter(id => !answers.includes(id)).map(id => names.get(id));
    return {title:missing ? 'Was fehlt?' : 'Bau es selbst', prompt:missing ? 'Schon bereit liegen ' + known.join(', ') + '. Was fehlt laut Atlas?' : 'Welche Ausgangsstoffe nennt der Atlas für dieses Ding? Werkzeuge bleiben draussen.', answers, options:choices(answers,[...needs,...(node.tools||[])])};
  }
  const uses = nodes.filter(n => n.needs?.includes(node.id));
  const eligible = uses.filter(ordinary);
  if (!node.warn && !node.safety && eligible.length) {
    const answers = [shuffle(eligible)[0].id];
    return {title:'Was entsteht daraus?', prompt:'Welches dieser Dinge nutzt ' + node.name + ' im Atlas direkt als Ausgangsstoff?', answers, options:choices(answers,uses.map(n=>n.id))};
  }
  return {title:'Ordne es ein', prompt:'Welche Rolle hat dieses Ding im Periodensystem von Ursprung?', answers:[node.type],options:shuffle(Object.entries(TYPES).map(([id,t])=>[id,t.label]))};
}
