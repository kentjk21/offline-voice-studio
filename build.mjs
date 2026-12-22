// Vercel runs this while publishing: copies the app into dist/ and puts the voice files beside it
import {cp, mkdir, writeFile} from 'node:fs/promises';
import path from 'node:path';
await mkdir('dist', {recursive: true});
for (const f of ['index.html', 'manifest.json', 'icon.svg', 'sw.js', 'files.json', 'css', 'js', 'vendor'])
  await cp(f, 'dist/' + f, {recursive: true});
const males = 'am_adam am_echo am_eric am_fenrir am_liam am_michael am_onyx am_puck am_santa bm_daniel bm_fable bm_george bm_lewis'.split(' ');
const keep = f => f.startsWith('voices/') ? males.includes(f.slice(7, -4)) : f.startsWith('onnx/') ? f === 'onnx/model_quantized.onnx' : f.endsWith('.json');
const get = async url => { const r = await fetch(url); if (!r.ok) throw new Error(r.status + ' ' + url); return r; };
for (const repo of ['onnx-community/Kokoro-82M-v1.0-ONNX', 'bernettorlando/mms-tts-tgl-ONNX-q8']) {
  const {siblings} = await (await get(`https://huggingface.co/api/models/${repo}`)).json();
  for (const {rfilename: f} of siblings.filter(s => keep(s.rfilename))) {
    console.log('Adding', repo, f);
    const out = path.join('dist/models', repo, f);
    await mkdir(path.dirname(out), {recursive: true});
    await writeFile(out, Buffer.from(await (await get(`https://huggingface.co/${repo}/resolve/main/${f}`)).arrayBuffer()));
  }
}
