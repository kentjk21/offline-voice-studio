import {KokoroTTS, env as kEnv} from '../vendor/kokoro.web.js';
import {pipeline, env} from '../vendor/transformers.min.js';
const root = new URL('../', import.meta.url).href;
const net = self.fetch.bind(self);
// Send every model request to the local models folder instead of the internet
const toLocal = async (u, o) => {
  const url = String(u.url || u), local = url.replace(/^https:\/\/huggingface\.co\/(.+?)\/resolve\/main\//, root + 'models/$1/');
  const r = await net(local, o);
  // If this site does not have the voice file, get it from the original source
  return r.ok || local === url ? r : net(url, o);
};
// A mixed voice is a weighted average of two real voice files
self.fetch = async (u, o) => {
  const m = String(u.url || u).match(/^(.*\/)[ab]~(\w+)~(\w+)~(\d+)\.bin$/);
  if (!m) return toLocal(u, o);
  const [x, y] = await Promise.all([m[2], m[3]].map(async n => { const r = await toLocal(`${m[1]}${n}.bin`); if (!r.ok) throw new Error('Missing voice file ' + n); return new Float32Array(await r.arrayBuffer()); }));
  const w = m[4] / 100;
  return new Response(x.map((v, i) => v * w + y[i] * (1 - w)));
};
env.backends.onnx.wasm.wasmPaths = kEnv.wasmPaths = root + 'vendor/';
let kokoro, tagalog;
onmessage = async ({data: {parts, voice, speed}}) => {
  try {
    const out = []; let rate;
    for (const [i, p] of parts.entries()) {
      let r;
      if (voice.startsWith('tl')) {
        tagalog ||= await pipeline('text-to-speech', 'bernettorlando/mms-tts-tgl-ONNX-q8', {dtype: 'q8'});
        r = await tagalog(p.text);
      } else {
        kokoro ||= await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', {dtype: 'q8', device: 'wasm'});
        kokoro._validate_voice = id => id[0];
        r = await kokoro.generate(p.text, {voice, speed});
      }
      rate = r.sampling_rate;
      out.push(r.audio, new Float32Array(Math.round(rate * p.pause)));
      postMessage({progress: (i + 1) / parts.length});
    }
    postMessage({out, rate});
  } catch (e) { postMessage({error: e.message}); }
};
