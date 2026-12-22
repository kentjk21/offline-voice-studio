const $ = s => document.querySelector(s);
const voices = [{id:'tl', name:'Tagalog voice', lang:'tl', note:'Filipino pronunciation. Also used for Taglish.'},
  ...'am_adam am_echo am_eric am_fenrir am_liam am_michael am_onyx am_puck am_santa bm_daniel bm_fable bm_george bm_lewis'.split(' ')
  .map(id => ({id, lang:'en', name:id[3].toUpperCase() + id.slice(4), note:(id[0] === 'a' ? 'American' : 'British') + ' English'}))];
const cap = id => id[3].toUpperCase() + id.slice(4);
// Mixed voices: name, first voice, second voice, share of the first (%)
('Marcus adam onyx 60,Julian michael puck 55,Rafael fenrir echo 60,Dominic onyx michael 65,Adrian liam eric 50,Victor onyx fenrir 50,' +
 'Caleb puck liam 60,Nathan echo michael 40,Gabriel michael adam 70,Xavier eric onyx 45,Elias liam michael 35,Roman fenrir onyx 70,' +
 'Miles puck echo 50,Damian adam fenrir 40,Theo eric puck 55,Lucas michael liam 60,Silas onyx echo 55,Andre fenrir michael 45')
 .split(',').forEach(s => { const [name, x, y, w] = s.split(' '); voices.push({id:`a~am_${x}~am_${y}~${w}`, lang:'en', name, note:`American English. Mix of ${cap('am_' + x)} and ${cap('am_' + y)}.`}); });
('Arthur george lewis 50,Oliver daniel fable 55,Edmund george daniel 65,Hugo fable lewis 45,Winston lewis george 70,Jasper daniel george 40')
 .split(',').forEach(s => { const [name, x, y, w] = s.split(' '); voices.push({id:`b~bm_${x}~bm_${y}~${w}`, lang:'en', name, note:`British English. Mix of ${cap('bm_' + x)} and ${cap('bm_' + y)}.`}); });
[['Lakan', .88, 'much deeper and slower'], ['Bayani', .94, 'a bit deeper and slower'], ['Amado', 1.06, 'a bit higher and faster'], ['Isko', 1.12, 'higher and faster']]
  .forEach(([name, factor, how]) => voices.push({id:'tl_' + name, lang:'tl', name, factor, note:'Tagalog voice, ' + how + '.'}));
const prefs = JSON.parse(localStorage.getItem('prefs') || '{}');
const save = () => localStorage.setItem('prefs', JSON.stringify(prefs));
prefs.favs ||= [];
let voice = prefs.voice || 'tl', worker, url;
const say = t => $('#msg').textContent = t;
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

const db = new Promise((ok, no) => { const r = indexedDB.open('tinig', 1); r.onupgradeneeded = () => r.result.createObjectStore('h', {keyPath:'id'}); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const tx = async (fn, mode = 'readonly') => { const t = (await db).transaction('h', mode), r = fn(t.objectStore('h')); return new Promise((ok, no) => { t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); }); };

function sync() {
  const lang = $('#lang').value, want = lang === 'en' ? 'en' : 'tl';
  if (voices.find(v => v.id === voice).lang !== want) voice = want === 'tl' ? 'tl' : 'am_michael';
  $('#current').textContent = 'Voice: ' + voices.find(v => v.id === voice).name;
  $('#speed').disabled = want === 'tl';
  if (want === 'tl') $('#speed').value = 1;
  $('#speedOut').textContent = want === 'tl' ? 'use Playback speed for this voice' : $('#speed').value + 'x';
  const t = $('#text').value, words = t.trim() ? t.trim().split(/\s+/).length : 0;
  $('#count').textContent = `${t.length} of 20,000 characters, ${words} words, about ${Math.ceil(words / 150)} min of speech`;
  cards();
}
function pick(id) { voice = id; const v = voices.find(v => v.id === id); if (v.lang === 'en') $('#lang').value = 'en'; else if ($('#lang').value === 'en') $('#lang').value = 'tl'; sync(); }
function cards() {
  const q = $('#vsearch').value.toLowerCase(), f = $('#vfilter').value, fav = v => prefs.favs.includes(v.id);
  $('#cards').replaceChildren(...voices.filter(v => (!f || v.lang === f) && (v.name + v.note).toLowerCase().includes(q))
    .sort((a, b) => fav(b) - fav(a) || a.name.localeCompare(b.name))
    .map(v => el('div', {className:'card' + (v.id === voice ? ' sel' : '')}, el('b', {textContent:v.name}), el('p', {textContent:v.note}), el('div', {className:'row'},
      el('button', {textContent:'Preview', onclick:() => { pick(v.id); location.hash = 'tts'; run(v.lang === 'tl' ? 'Kumusta! Ganito ang tunog ng boses ko.' : 'Hello! This is how my voice sounds.', false); }}),
      el('button', {textContent:'Select', onclick:() => { pick(v.id); location.hash = 'tts'; }}),
      el('button', {textContent:fav(v) ? '★ Favorite' : '☆ Favorite', onclick:() => { prefs.favs = fav(v) ? prefs.favs.filter(x => x !== v.id) : [...prefs.favs, v.id]; save(); cards(); }})))));
}
// Cut long text into short pieces, keeping pauses between sentences and paragraphs
const split = text => text.split(/\n\s*\n/).flatMap(par => {
  const bits = (par.match(/[^.!?\n]+[.!?]*/g) || []).flatMap(s => s.match(/.{1,200}(\s|$)|\S+?(\s|$)/g) || []).map(s => ({text:s.trim(), pause:.25})).filter(b => b.text);
  if (bits.length) bits.at(-1).pause = .7;
  return bits;
});
function wav(chunks, rate) {
  const n = chunks.reduce((a, c) => a + c.length, 0), v = new DataView(new ArrayBuffer(44 + n * 2));
  const str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 2, true);
  let o = 44; for (const c of chunks) for (const x of c) { v.setInt16(o, Math.max(-1, Math.min(1, x)) * 32767, true); o += 2; }
  return {blob:new Blob([v], {type:'audio/wav'}), seconds:n / rate};
}
const fileName = d => { const p = x => String(x).padStart(2, '0'); return `GeneratedVoice_${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}.wav`; };
function play(blob, date) {
  URL.revokeObjectURL(url); url = URL.createObjectURL(blob);
  $('#audio').src = url; $('#audio').playbackRate = +$('#rate').value;
  Object.assign($('#download'), {href:url, download:fileName(date)});
  $('#player').hidden = false; $('#audio').play().catch(() => say('Ready. Press play.'));
}
function done() { $('#go').disabled = false; $('#cancel').hidden = $('#bar').hidden = true; }
function run(text, keep = true) {
  if ($('#go').disabled) return;
  const parts = split(text);
  if (!parts.length) return say('Please type some text first.');
  if (voice.startsWith('tl') && /\d/.test(text)) return say('The Tagalog voice can skip numbers. Please spell them out, for example “dalawampu” instead of 20.');
  const meta = {text, voice, lang:$('#lang').value, speed:+$('#speed').value};
  $('#go').disabled = true; $('#cancel').hidden = $('#bar').hidden = false; $('#bar').value = 0; say('Loading the voice. The first time takes longer.');
  worker ||= new Worker('js/tts-worker.js', {type:'module'});
  const fail = why => { say('Could not make the audio. Check your internet connection if this is your first time using this voice. Details: ' + why); worker.terminate(); worker = null; done(); };
  worker.onerror = e => fail(e.message || 'the speech engine did not start');
  worker.onmessage = async ({data}) => {
    if (data.error) return fail(data.error);
    if (data.progress) { $('#bar').value = data.progress; return say('Making audio: ' + Math.round(data.progress * 100) + '%'); }
    const {blob, seconds} = wav(data.out, Math.round(data.rate * (voices.find(v => v.id === meta.voice).factor || 1))), id = Date.now();
    done(); play(blob, new Date(id)); say('Done.');
    if (keep) try { await tx(s => s.put({id, ...meta, seconds, blob}), 'readwrite'); history(); }
      catch { say('Audio is ready, but it could not be saved to History. Your storage may be full.'); }
  };
  worker.postMessage({parts, voice, speed:meta.speed});
}
async function history() {
  const q = $('#hsearch').value.toLowerCase(), all = (await tx(s => s.getAll())).reverse().filter(r => r.text.toLowerCase().includes(q));
  $('#list').replaceChildren(...all.length ? all.map(r => el('div', {className:'card'}, el('p', {textContent:r.text.slice(0, 200)}),
    el('small', {textContent:`${voices.find(v => v.id === r.voice)?.name}, ${r.lang === 'tl' ? 'Tagalog' : r.lang === 'en' ? 'English' : 'Taglish'}, speed ${r.speed}x, ${r.seconds.toFixed(1)} seconds, ${new Date(r.id).toLocaleString()}`}),
    el('div', {className:'row'}, el('button', {textContent:'Play', onclick:() => { location.hash = 'tts'; play(r.blob, new Date(r.id)); }}),
      el('button', {textContent:'Download', onclick:() => { const u = URL.createObjectURL(r.blob); el('a', {href:u, download:fileName(new Date(r.id))}).click(); setTimeout(() => URL.revokeObjectURL(u), 1000); }}),
      el('button', {textContent:'Delete', onclick:async () => { await tx(s => s.delete(r.id), 'readwrite'); history(); }})))) : [el('p', {textContent:'No saved audio found.'})]);
  const e = await navigator.storage?.estimate();
  if (e) $('#status').textContent = `Storage used: ${(e.usage / 1e6).toFixed(0)} MB.`;
}
function route() { const id = location.hash.slice(1) || 'tts'; document.querySelectorAll('section').forEach(s => s.hidden = s.id !== id); document.querySelectorAll('nav a').forEach(a => a.className = a.hash === '#' + id ? 'on' : ''); }
addEventListener('hashchange', route);
$('#text').oninput = $('#lang').onchange = $('#speed').oninput = sync;
$('#vsearch').oninput = $('#vfilter').onchange = cards;
$('#hsearch').oninput = history;
$('#go').onclick = () => run($('#text').value);
$('#cancel').onclick = () => { worker.terminate(); worker = null; done(); say('Cancelled.'); };
$('#paste').onclick = async () => { try { $('#text').value += await navigator.clipboard.readText(); sync(); } catch { say('Your browser blocked pasting. Press Ctrl+V in the box.'); } };
$('#clear').onclick = () => { $('#text').value = ''; sync(); };
$('#stop').onclick = () => { $('#audio').pause(); $('#audio').currentTime = 0; };
$('#rate').onchange = () => $('#audio').playbackRate = +$('#rate').value;
$('#theme').onclick = () => { prefs.light = document.documentElement.classList.toggle('light'); save(); };
$('#keep').onclick = () => { Object.assign(prefs, {voice, lang:$('#lang').value, speed:$('#speed').value}); save(); $('#status').textContent = 'Defaults saved.'; };
document.querySelectorAll('.wipe').forEach(b => b.onclick = async () => { if (confirm('Delete all saved audio?')) { await tx(s => s.clear(), 'readwrite'); history(); } });
document.documentElement.classList.toggle('light', !!prefs.light);
$('#lang').value = prefs.lang || 'tl'; $('#speed').value = prefs.speed || 1;
route(); sync(); history();
navigator.serviceWorker?.register('sw.js');
