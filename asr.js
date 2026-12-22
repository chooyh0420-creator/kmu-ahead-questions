/* 어떤 브라우저에서도 되는 받아쓰기 · 브라우저의 음성 인식과 같은 모양(onresult, start, abort)으로 쓸 수 있어요 */
(() => {
  'use strict';
  const RATE = 16000, FR = 512, MS = FR / RATE * 1000;     // 한 조각 32ms
  let jobNo = 0, mic = null, micP = null, closeT = 0, active = null, vadW = null, vadP = null, gen = 0; const asr = {};
  const WORKLET = `class C extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(${FR});this.n=0;this.k=sampleRate/${RATE};this.pos=0;this.sum=0;this.cnt=0}
    put(v){this.b[this.n++]=v;if(this.n===${FR}){this.port.postMessage(this.b,[this.b.buffer]);this.b=new Float32Array(${FR});this.n=0}}
    process(i){const c=i[0]&&i[0][0];if(!c)return true;if(this.k===1){for(const v of c)this.put(v)}else for(const v of c){this.sum+=v;this.cnt++;this.pos++;if(this.pos>=this.k){this.pos-=this.k;this.put(this.sum/this.cnt);this.sum=0;this.cnt=0}}return true}}registerProcessor('cap16',C)`;
  function worker(first, on) {
    const w = new Worker('asr-worker.js', { type: 'module' });
    const ready = new Promise((ok, no) => { w.onerror = (e) => no(new Error('worker ' + (e.message || ''))); w.onmessage = (e) => { const d = e.data; if (d.t === 'ready') ok(d); else if (d.t === 'err' && d.at === first.t) no(new Error(d.msg)); else on(d); }; });
    w.postMessage(first); return { w, ready };
  }
  function vad() {
    if (!vadP) { vadW = worker({ t: 'vad' }, (d) => { if (d.t === 'p' && active && d.g === gen) active._frame(d.a, d.p); }); vadP = vadW.ready.catch(e => { vadP = null; throw e; }); }
    return vadP;
  }
  function model(lang) {
    if (asr[lang]) return asr[lang]; const o = asr[lang] = { on: null, prog: null };
    const k = worker({ t: 'asr', lang }, (d) => { if (d.t === 'load') QASR.onprogress?.(d.pct, d.mb, lang); else o.on?.(d); });
    o.w = k.w; o.p = k.ready.then(d => { o.ok = true; o.dev = d.dev; QASR.onprogress?.(null, 0, lang); return o; }, e => { delete asr[lang]; QASR.onprogress?.(null, 0, lang); throw e; }); return o;
  }
  async function openMic() {
    clearTimeout(closeT); if (mic) { mic.ctx.resume?.(); return mic; } if (micP) return micP;
    micP = (async () => {
      const st = QASR.stream || await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      let ctx, src; const AC = window.AudioContext || window.webkitAudioContext;
      try { ctx = new AC({ sampleRate: RATE }); src = ctx.createMediaStreamSource(st); } catch (e) { ctx = new AC(); src = ctx.createMediaStreamSource(st); }
      const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' })); await ctx.audioWorklet.addModule(url); URL.revokeObjectURL(url);
      const n = new AudioWorkletNode(ctx, 'cap16', { numberOfOutputs: 1 }), mute = ctx.createGain(); mute.gain.value = 0; src.connect(n); n.connect(mute); mute.connect(ctx.destination); ctx.resume?.();
      n.port.onmessage = (e) => { if (active && active.live && vadW) vadW.w.postMessage({ t: 'f', a: e.data, g: gen }, [e.data.buffer]); };
      return (mic = { st, ctx });
    })();
    try { return await micP; } finally { micP = null; }
  }
  function closeMic() { clearTimeout(closeT); closeT = setTimeout(() => { if (active || !mic) return; if (mic.st !== QASR.stream) mic.st.getTracks().forEach(t => t.stop()); mic.ctx.close(); mic = null; }, 1500); }
  const tidy = (s) => s.replace(/\s+/g, ' ').replace(/\b(\S.{0,40}?)(?:[\s,.]+\1\b){2,}/gi, '$1').trim();

  class QASR {
    constructor() { this.lang = 'en-US'; this.own = true; this.res = []; this.pre = []; this.seg = []; this.pr = []; this.talk = false; this.sil = 0; this.fin = []; this.busy = 0; this.seen = 0; this.sid = 0; }
    start() {
      active = this; gen++; const ko = /^ko/.test(this.lang); this.ko = ko; this.dead = false;
      (async () => {
        try { await openMic(); } catch (e) { return this._err(/NotAllowed|Security/.test(e.name) ? 'not-allowed' : /NotFound|Overconstrained/.test(e.name) ? 'audio-capture' : 'mic', e); }
        if (this.dead) return; this.onstart?.();
        try { // 인식 자료를 받는 동안 한 말도 모아 두었다가 이어서 받아 적어요
          const m = model(ko ? 'ko' : 'en'); m.p.catch(() => {}); await vad(); if (this.dead) return; vadW.w.postMessage({ t: 'reset' }); this.live = true;
          await m.p; if (this.dead) return; this.m = m; m.on = (d) => this._text(d); this.onready?.(); this._pump();
        } catch (e) { return this._err('load', e); }
      })();
    }
    _err(error, e) { if (this.dead) return; console.warn('QASR', error, e); this.onerror?.({ error, message: String(e?.message || e) }); this.abort(); }
    abort() { if (this.dead) return; this.dead = true; this.live = false; if (active === this) active = null; closeMic(); setTimeout(() => this.onend?.(), 0); }
    stop() { if (this.dead) return; if (this.talk) this._cut(this.seg.length, true); this.ending = true; if (!this.m) return this.abort(); this._pump(); }
    _frame(a, p) {
      if (!this.live) return;
      if (!this.talk) { this.pre.push(a); if (this.pre.length > 12) this.pre.shift(); if (p > .5) { this.talk = true; this.seg = this.pre; this.pr = this.seg.map(() => 1); this.pre = []; this.sil = 0; this.seen = 0; this.sid++; } return; }
      this.seg.push(a); this.pr.push(p); this.sil = p < .35 ? this.sil + 1 : 0; const dur = this.seg.length * MS, gap = this.sil * MS;
      if (gap > (this.ko ? 1100 : dur > 6000 ? 380 : 620)) this._cut(this.seg.length, true);
      else if (dur > (this.ko ? 26000 : 11000)) {        // 쉬지 않고 말하면 가장 조용한 틈에서 끊어요
        const n = this.seg.length, from = n - Math.round(4500 / MS); let b = n, bv = 9; for (let i = from; i < n - 6; i++) { const v = this.pr[i - 1] + this.pr[i] + this.pr[i + 1]; if (v < bv - .01) { bv = v; b = i; } } this._cut(b, false);
      }
      this._pump();
    }
    _cut(n, end) {
      const part = this.seg.slice(0, n), voiced = this.pr.slice(0, n).filter(x => x > .5).length * MS;
      if (end) { this.talk = false; this.pre = this.seg.slice(-4); this.seg = []; this.pr = []; } else { this.seg = this.seg.slice(n); this.pr = this.pr.slice(n); this.seen = 0; this.sid++; }
      if (voiced > 220) { this.fin.push(part); if (this.ko) this.onwriting?.(); } else this._emit('', false);
    }
    _join(fs) { const o = new Float32Array(fs.length * FR); fs.forEach((f, i) => o.set(f, i * FR)); return o; }
    _pump() {
      if (this.busy || this.dead || !this.m) return;
      if (this.fin.length) { this.busy = 1; return this._run(this.fin.shift(), true); }
      if (this.ending) return this.abort();
      if (!this.ko && this.talk && this.seg.length * MS > 900 && (this.seg.length - this.seen) * MS > 650) { this.busy = 1; this.seen = this.seg.length; this.job = this.sid; return this._run(this.seg, false); }
    }
    _run(fs, fin) { const a = this._join(fs); this.isFin = fin; this.jid = ++jobNo; this.m.w.postMessage({ t: 'run', id: this.jid, a }, [a.buffer]); }
    _text(d) {
      if (this.dead || d.id !== this.jid || (d.t !== 'text' && d.t !== 'err')) return; this.busy = 0; const s = d.t === 'text' ? tidy(d.text) : ''; QASR.ms = d.ms;
      if (this.isFin) this._emit(s, !!s); else if (this.talk && this.job === this.sid && !this.fin.length) this._emit(s, false);
      this._pump();
    }
    _emit(transcript, isFinal) { const i = this.res.length && !this.res[this.res.length - 1].isFinal ? this.res.length - 1 : this.res.length, x = [{ transcript, confidence: 1 }]; x.isFinal = isFinal; this.res[i] = x; this.onresult?.({ resultIndex: i, results: this.res }); }
  }
  QASR.supported = !!(navigator.mediaDevices?.getUserMedia && window.AudioWorkletNode && window.Worker && window.WebAssembly);
  QASR.loaded = (l) => !!asr[l]?.ok;
  window.QASR = QASR;
})();
