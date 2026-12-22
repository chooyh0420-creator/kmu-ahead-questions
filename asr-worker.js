/* 음성 인식 일꾼 · 이 기기 안에서 말소리를 글자로 바꿔요 (소리는 밖으로 나가지 않아요)
   영어: Moonshine Base (MIT) / 말소리 구분: Silero VAD (MIT) */
import { AutoModel, Tensor, pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js';
const MODELS = {
  en: { id: 'onnx-community/moonshine-base-ONNX', gpu: { encoder_model: 'fp32', decoder_model_merged: 'q4' }, cpu: { encoder_model: 'fp32', decoder_model_merged: 'q8' }, mb: { gpu: 154, cpu: 123 } }
};
// 사이트가 _headers 설정으로 '격리'되어 있으면 CPU 코어를 여러 개 써서 몇 배 빨라요
const threads = (n) => { env.backends.onnx.wasm.numThreads = self.crossOriginIsolated ? Math.max(1, Math.min(n, Math.floor((navigator.hardwareConcurrency || 2) / 2) - 1)) : 1; };
let vad = null, state = null, sr = null, pipe = null, M = null, dev = 'cpu', chain = Promise.resolve();
const reset = () => { state = new Tensor('float32', new Float32Array(256), [2, 1, 128]); };
async function gpu() { try { return !!(navigator.gpu && await navigator.gpu.requestAdapter()); } catch (e) { return false; } }
async function loadAsr(lang, d) {
  M = MODELS[lang]; dev = d; const got = {}, all = M.mb[d] * 1e6;
  pipe = await pipeline('automatic-speech-recognition', M.id, { device: d === 'gpu' ? 'webgpu' : 'wasm', dtype: M[d], progress_callback: (p) => {
    if (p.status !== 'progress' || !p.file) return; got[p.file] = p.loaded || 0;
    postMessage({ t: 'load', pct: Math.min(99, Math.round(Object.values(got).reduce((a, b) => a + b, 0) / all * 100)), mb: M.mb[d] });
  } });
  await pipe(new Float32Array(16000), M.opt);      // 첫 실행이 느려서 미리 한 번 돌려 둬요
}
async function handle(m) {
  if (m.t === 'vad') { threads(1); vad = await AutoModel.from_pretrained('onnx-community/silero-vad', { config: { model_type: 'custom' }, dtype: 'fp32' }); sr = new Tensor('int64', [16000], []); reset(); return postMessage({ t: 'ready' }); }
  if (m.t === 'reset') return reset();
  if (m.t === 'f') { const r = await vad({ input: new Tensor('float32', m.a, [1, m.a.length]), sr, state }); state = r.stateN; return postMessage({ t: 'p', p: r.output.data[0], a: m.a, g: m.g }, [m.a.buffer]); }
  if (m.t === 'asr') {
    threads(m.n || 4);
    const g = !m.cpu && await gpu();
    try { await loadAsr(m.lang, g ? 'gpu' : 'cpu'); } catch (e) { if (!g) throw e; await loadAsr(m.lang, 'cpu'); }
    return postMessage({ t: 'ready', dev, threads: env.backends.onnx.wasm.numThreads });
  }
  if (m.t === 'run') { const t0 = performance.now(), r = await pipe(m.a, M.opt); return postMessage({ t: 'text', id: m.id, text: r.text || '', ms: Math.round(performance.now() - t0) }); }
}
onmessage = (e) => { chain = chain.then(() => handle(e.data)).catch((x) => postMessage({ t: 'err', id: e.data.id, at: e.data.t, msg: String((x && x.message) || x) })); };
