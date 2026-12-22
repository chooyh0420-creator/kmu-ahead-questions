/* 통역 · ① 질문을 영어로 대신 읽어 주기 ② 상대방 영어 → 한국어 실시간 자막 ③ 자주 쓰는 말
   음성 인식: 브라우저 기본 기능 / 번역: 브라우저 내장 번역 또는 저장 프로그램(구글 번역) / 전부 무료 */
(() => {
  'use strict';
  const S = window.QSHARE, D = window.QTALK_DATA, esc = S.esc;
  const $ = (q, r = document) => r.querySelector(q), $$ = (q, r = document) => [...r.querySelectorAll(q)];
  const MERGED_ID = '1uKp4isPGqiZSr0HOPTajyXAbAL3gTqFtXPJTODulEjE';
  const ORGS = [['stanford', 'Stanford', /stanford|스탠/i], ['berkeley', 'UC Berkeley', /berkeley|버클리/i], ['minerva', 'Minerva', /minerva|미네르바/i], ['openai', 'OpenAI', /openai/i], ['google', 'Google', /google|구글/i]];
  const DAY_ORG = { '1/20': 'stanford', '1/21': 'minerva', '1/22': 'berkeley', '1/25': 'openai', '1/26': 'google' };
  const orgName = (k) => (ORGS.find(o => o[0] === k) || [, k])[1];
  const UA = navigator.userAgent, ANDROID = /Android/i.test(UA), INAPP = /KAKAOTALK|NAVER\(|Instagram|FBAN|FBAV/i.test(UA);
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition, OWN = window.QASR?.supported, CAN = SR || OWN;
  // 크롬·엣지·사파리·삼성 인터넷만 브라우저 음성 인식을 쓸 수 있어요. 그 밖의 브라우저(Aside, 웨일, 브레이브 등)는 기능이 있는 척만 해서, 사이트가 직접 받아 적어요
  const BR = (navigator.userAgentData?.brands || []).map(b => b.brand).join(), FORK = /Chromium/.test(BR) && !/Google Chrome|Microsoft Edge|Samsung/.test(BR);
  let own = !!OWN && (!SR || FORK || S.store.get('qa_asr') === 'own');
  const pad = (n) => String(n).padStart(2, '0'), hm = (t) => { const d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  const ymd = (t) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const hash = (s) => { let x = 5381; for (const c of String(s).replace(/\s+/g, '')) x = ((x * 33) ^ c.charCodeAt(0)) >>> 0; return x; };

  let tab = 'ask', org = '', mineOnly = false, qs = D.q.map(q => ({ ...q, k: orgKey(q.org) })), built = false, active = false;
  function orgKey(s) { const f = ORGS.filter(o => o[2].test(s)); return f.length === 1 ? f[0][0] : 'all'; }

  /* ── 번역 ── */
  const cache = new Map(); let local = {};
  async function localTr(from, to) {
    if (!('Translator' in window)) return null;
    const k = from + to; if (k in local) return local[k];
    try {
      const a = await Translator.availability({ sourceLanguage: from, targetLanguage: to });
      if (a === 'unavailable') return (local[k] = null);
      if (a !== 'available' && !navigator.userActivation?.isActive) return null;       // 처음 한 번은 버튼을 누를 때 내려받아요
      return (local[k] = await Translator.create({ sourceLanguage: from, targetLanguage: to }));
    } catch (e) { return null; }
  }
  // quick: 말하는 도중의 임시 번역(빠른 쪽), 아니면 정확한 쪽 먼저
  async function tr(text, from, to, quick) {
    text = text.trim(); if (!text) return '';
    const k = from + to + text; if (cache.has(k)) return cache.get(k);
    const viaLocal = async () => { const t = await localTr(from, to); if (!t) return null; try { return await t.translate(text); } catch (e) { return null; } };
    const viaServer = async () => { const r = await S.call({ action: 'tr', q: text.slice(0, 1800), from, to }, 9000); return r && r.ok ? r.t : null; };
    let out = null;
    if (quick) { out = await viaLocal(); if (!out && !local[from + to]) out = await viaServer(); return out; }
    out = (navigator.onLine ? await viaServer() : null) || await viaLocal();
    if (out) cache.set(k, out);
    return out;
  }

  /* ── 읽어 주기 ── */
  let voices = [];
  const loadVoices = () => { try { voices = speechSynthesis.getVoices(); } catch (e) {} };
  if ('speechSynthesis' in window) { loadVoices(); speechSynthesis.addEventListener?.('voiceschanged', loadVoices); }
  function bestVoice() {
    const en = voices.filter(v => /^en[-_]US/i.test(v.lang)), rank = [/natural|neural|premium|enhanced/i, /google us english/i, /samantha|ava|allison|aria|jenny|zira/i];
    for (const r of rank) { const v = en.find(x => r.test(x.name)); if (v) return v; }
    return en[0] || voices.find(v => /^en/i.test(v.lang)) || null;
  }
  let rate = +(S.store.get('qa_rate') || 0.9);
  // 준비된 문장은 원어민 음성 파일로, 그때그때 만든 문장은 기기의 목소리로 읽어요
  const VO = D.vo || {}, voKey = (t) => ('0000000' + hash(t).toString(16)).slice(-8), packs = {}, SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='; let vo = null, voNo = 0;
  const pack = (n) => packs[n] ||= fetch(`voice-${n}.bin?v=1`).then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(b => (packs[n].b = b)).catch(() => { delete packs[n]; return null; });
  const warm = () => [...new Set(deck.map(d => VO[voKey(d.en)]?.[0]).filter(Boolean))].forEach(pack);      // 보이는 문장의 음성을 미리 받아 둬요
  async function say(text, onend) {
    const v = VO[voKey(text)]; hush(); if (!v) return sayTTS(text, onend);
    const no = ++voNo, off = () => $$('.tk-say.on').forEach(b => b.classList.remove('on')), tts = () => { if (no === voNo) sayTTS(text, onend); }; off(); vo = vo || new Audio();
    let buf = packs[v[0]]?.b; if (!buf) { vo.src = SILENT; vo.play().catch(() => {}); buf = await pack(v[0]); if (no !== voNo) return; if (!buf) return tts(); }      // 아이폰은 누르는 순간 재생을 시작해 둬야 소리가 나요
    if (vo._u) URL.revokeObjectURL(vo._u); vo.src = vo._u = URL.createObjectURL(new Blob([buf.slice(v[1], v[1] + v[2])], { type: 'audio/mpeg' })); vo.playbackRate = vo.defaultPlaybackRate = rate / 0.9;
    vo.onended = () => { off(); onend && onend(); }; vo.onerror = tts; vo.play().catch((e) => { if (e.name !== 'AbortError') tts(); });
  }
  function sayTTS(text, onend) {
    if (!('speechSynthesis' in window)) { S.toast('이 브라우저는 읽어 주기를 지원하지 않아요. 크롬이나 사파리로 열어 주세요'); onend && onend(); return; }
    speechSynthesis.cancel(); $$('.tk-say.on').forEach(b => b.classList.remove('on'));
    if (voices.length && !bestVoice() && !say.told) { say.told = 1; S.toast('이 브라우저에는 영어 음성이 없어서 발음이 어색할 수 있어요. 휴대폰이나 크롬에서 들어 보세요'); }
    const u = new SpeechSynthesisUtterance(text); u.lang = 'en-US'; u.rate = rate; const v = bestVoice(); if (v) u.voice = v;
    let done = false; const fin = () => { if (done) return; done = true; $$('.tk-say.on').forEach(b => b.classList.remove('on')); onend && onend(); };
    u.onend = fin; u.onerror = fin; setTimeout(fin, 2500 + text.length * 130 / rate);
    speechSynthesis.speak(u);
  }
  const hush = () => { voNo++; try { speechSynthesis.cancel(); } catch (e) {} if (vo) { vo.onended = vo.onerror = null; vo.pause(); } };

  /* ── ① 질문 목록 ── */
  async function loadQs() {
    const r = await S.read('④현장질문(알짜)', MERGED_ID); if (!r || !r.length) return;
    const by = Object.fromEntries(D.q.map(q => [q.no, q]));
    qs = r.filter(x => x[0] && x[3]).map(x => {
      const b = by[x[0]], same = b && b.h === hash(x[3]), en = (x[4] || '').trim();
      // 시트에 영어가 적혀 있으면 그걸, 아니면 다듬어 둔 문장, 질문이 바뀌었으면 자동 번역
      const p = same && b.p.length > 1 ? b.p : en ? [[x[3], en]] : same ? b.p : split(x[3]).map(s => [s, '']);
      return { no: x[0], org: x[1], who: x[2], pri: x[5], k: orgKey(x[1]), p, auto: !same && !en };
    });
    if (tab === 'ask') paintAsk();
  }
  const split = (s) => s.replace(/\r/g, '').replace(/\s*(?=[①-⑩])/g, '\n').replace(/([?？.])\s+(?=\S)/g, '$1\n').split('\n').map(x => x.replace(/^[①-⑩]\s*/, '').trim()).filter(x => x.length > 3);
  const partsOf = (q, k) => q.p.filter(p => !p[2] || p[2].includes(k));
  function visible() {
    const me = S.getName(), f = (q) => (!mineOnly || !me || q.who.includes(me)) && partsOf(q, org).length;
    return [qs.filter(q => q.k === org && f(q)), qs.filter(q => q.k === 'all' && f(q))];
  }
  let deck = [];      // 크게 보기에서 넘겨 볼 문장들
  function paintAsk() {
    const [own, com] = visible(); deck = [];
    const card = (q) => `<article class="tk-q"><div class="tk-qh"><b>${esc(q.no)}</b>${q.pri ? `<span>${esc(q.pri)}</span>` : ''}<span>${esc(q.who)}</span>${q.auto ? '<span class="auto">자동 번역</span>' : ''}</div>
      ${partsOf(q, org).map(p => { const i = deck.push({ ko: p[0], en: p[1], no: q.no }) - 1; return row(i); }).join('')}</article>`;
    const blocks = [own.length ? `<h3 class="tk-h">${esc(orgName(org))}에 물어볼 것</h3>` + own.map(card).join('') : '', com.length ? '<h3 class="tk-h">어느 기관에나 물어볼 것</h3>' + com.map(card).join('') : ''].join('');
    $('#tkBody').innerHTML = `<div class="chips tk-orgs">${ORGS.map(o => `<button type="button" data-org="${o[0]}" class="${o[0] === org ? 'on' : ''}">${o[1]}</button>`).join('')}</div>
      <label class="tk-mine"><input type="checkbox" id="tkMine" ${mineOnly ? 'checked' : ''}> 내 질문만 보기</label>${blocks || '<p class="tk-none">여기에 해당하는 질문이 없어요</p>'}${typeBox()}`;
    fillAuto(); warm();
  }
  const row = (i) => `<div class="tk-row" data-i="${i}"><button type="button" class="tk-txt" data-show="${i}"><span class="ko">${esc(deck[i].ko)}</span><span class="e" lang="en">${deck[i].en ? esc(deck[i].en) : '영어로 바꾸는 중…'}</span></button><button type="button" class="tk-say" data-say="${i}" aria-label="영어로 읽어 주기">🔊</button></div>`;
  async function fillAuto() {
    for (const d of deck.filter(x => !x.en)) {
      const t = await tr(d.ko, 'ko', 'en'); d.en = t || '';
      const el = $(`.tk-row[data-i="${deck.indexOf(d)}"] .e`); if (el) el.textContent = t || '번역하지 못했어요. 인터넷을 확인해 주세요';
    }
  }
  const typeBox = () => `<form class="tk-type"><h3 class="tk-h">직접 적어서 물어보기</h3><div><textarea rows="2" maxlength="400" placeholder="한국어로 적으면 영어로 바꿔서 읽어 줘요"></textarea><button type="submit" class="btn-main">영어로 바꾸기</button></div></form>`;

  /* ── ③ 자주 쓰는 말 ── */
  function paintPh() {
    deck = [];
    $('#tkBody').innerHTML = D.ph.map(g => `<h3 class="tk-h">${esc(g[0])}</h3><article class="tk-q">${g[1].map(p => { const i = deck.push({ ko: p[0], en: p[1] }) - 1; return row(i); }).join('')}</article>`).join('') + typeBox(); warm();
  }

  /* ── 크게 보여 주기 ── */
  let si = 0, flip = false;
  function show(i) {
    si = i; const d = deck[i], o = $('#tkShow'); if (!d) return;
    o.classList.add('show'); o.classList.toggle('flip', flip); document.body.classList.add('tk-open');
    $('.tkbig', o).textContent = d.en || '…'; $('.ko', o).textContent = d.ko; $('.n', o).textContent = `${i + 1} / ${deck.length}`;
    $('.tkbig', o).style.fontSize = d.en.length > 170 ? 'clamp(22px,4.4vmin + 6px,46px)' : d.en.length > 90 ? 'clamp(26px,5.4vmin + 6px,58px)' : 'clamp(32px,7vmin + 6px,76px)';
    $$('[data-rate]', o).forEach(b => b.classList.toggle('on', +b.dataset.rate === rate));
  }
  const hide = () => { $('#tkShow').classList.remove('show'); document.body.classList.remove('tk-open'); hush(); };

  /* ── ② 실시간 자막 ── */
  let cap = null, rec = null, run = false, mode = 'en', interim = '', interimKo = '', lastTr = 0, lastWords = 0, stillT = 0, skip = false, wake = null, fails = 0, speaking = false, big = +(S.store.get('qa_cap') || 22);
  const KEEP = 'qa_tk_live';
  const newCap = () => ({ id: Date.now().toString(36), at: Date.now(), org: org || '', ok: 0, lines: [], end: 0 });
  const keep = () => { cap.end = Date.now(); S.store.set(KEEP, JSON.stringify(cap)); };
  function loadCap() { try { const c = JSON.parse(S.store.get(KEEP) || 'null'); if (c && Array.isArray(c.lines)) cap = c; } catch (e) {} }
  function paintCap() {
    const has = cap && cap.lines.length, L = cap ? cap.lines : [];
    $('#tkBody').innerHTML = `
      ${!CAN ? `<p class="ex-warn">이 브라우저에서는 자막을 켤 수 없어요. 안드로이드는 <b>크롬</b>, 아이폰은 <b>사파리</b>로 열어 주세요.</p>` : ''}
      <div class="tk-cap" id="tkCap" style="--fs:${big}px">${has ? L.map(line).join('') : `<div class="tk-guide"><b>상대방이 영어로 말하면 한국어 자막이 떠요</b><p>휴대폰을 말하는 분 가까이에 두면 더 잘 알아들어요.<br>아래 「내가 말하기」를 누르면 한국어를 영어로 바꿔서 읽어 줘요.</p>${own ? '<p>처음 한 번은 준비하는 데 잠깐 걸려요. 그다음부터는 바로 켜져요.</p>' : ''}</div>`}
        <div class="tk-now" id="tkNow" hidden></div></div>
      <div class="tk-tools"><button type="button" data-fs="-2">가 작게</button><button type="button" data-fs="2">가 크게</button><button type="button" data-typ>⌨️ 적어서 말하기</button>${SR && OWN && !FORK ? `<button type="button" data-eng>${own ? '브라우저 인식으로' : '자막이 안 나와요'}</button>` : ''}${has ? '<button type="button" data-end>📝 끝내고 저장</button><button type="button" data-new>새로 시작</button>' : ''}</div><form class="tk-typ" id="tkTyp" hidden><input maxlength="400" placeholder="한국어로 적어 주세요" enterkeyhint="send"><button type="submit">영어로 말하기</button>${own ? `<small>${/Windows/.test(UA) ? '윈도우키 + H를 누르면 말로도 적을 수 있어요' : '키보드의 마이크를 누르면 말로도 적을 수 있어요'}</small>` : ''}</form>`;
    paintNow(); bottom(true);
  }
  function line(l, i) {
    if (l.q) return `<div class="tk-l ask"><small>${hm(l.t)} · 우리 질문</small><p>${esc(l.ko)}</p><span lang="en">${esc(l.en)}</span></div>`;
    if (l.me) return `<div class="tk-l me"><small>${hm(l.t)} · 내가 한 말</small><p lang="en">${l.en ? esc(l.en) : '…'}</p><span>${esc(l.ko)}</span></div>`;
    return `<div class="tk-l" data-l="${i}"><p>${l.ko ? esc(l.ko) : l.bad ? '<button type="button" data-re="' + i + '">번역 다시 하기</button>' : '…'}</p><span lang="en">${esc(l.en)}</span></div>`;
  }
  function addLine(l) {
    cap.lines.push(l); keep();
    const box = $('#tkCap'); if (!box || tab !== 'cap') return;
    $('.tk-guide', box)?.remove(); $('#tkNow').insertAdjacentHTML('beforebegin', line(l, cap.lines.length - 1)); bottom();
    if (cap.lines.length === 1) { const sc = box.scrollTop; paintCap(); $('#tkCap').scrollTop = sc; bottom(true); }
  }
  function redraw(i) { const box = $('#tkCap'); if (!box || tab !== 'cap') return; const els = $$('.tk-l', box); if (els[i]) { els[i].outerHTML = line(cap.lines[i], i); bottom(); } }
  function bottom(force) { const b = $('#tkCap'); if (b && (force || b.scrollHeight - b.scrollTop - b.clientHeight < 260)) b.scrollTop = b.scrollHeight; }
  function paintNow() {
    const n = $('#tkNow'); if (n) { n.hidden = !interim; n.innerHTML = interim ? (mode === 'ko' ? `<p>${esc(interim)}</p>` : `${interimKo ? `<p>${esc(interimKo)}</p>` : ''}<span lang="en">${esc(interim)}</span>`) : ''; if (interim) bottom(); }
    const b = $('#tkBar'); if (!b) return;
    b.hidden = tab !== 'cap' || !CAN;
    $('[data-listen]', b).innerHTML = run && mode === 'en' ? '<i class="tk-dot"></i>듣는 중 · 멈추기' : '🎧 상대방 말 듣기';
    $('[data-listen]', b).classList.toggle('on', run && mode === 'en');
    $('[data-speak]', b).innerHTML = run && mode === 'ko' ? '<i class="tk-dot"></i>한국어로 말하세요' : '🗣️ 내가 말하기';
    $('[data-speak]', b).classList.toggle('on', run && mode === 'ko');
  }
  let carry = null;      // 쉬지 않고 이어진 말은 앞줄에 붙여서 문장째로 번역해요
  async function commit(text, more) {
    text = text.replace(/\s+/g, ' ').trim(); interim = ''; interimKo = ''; lastWords = 0; paintNow(); if (!text) return;
    if (mode === 'ko') return spoke(text);
    const c = cap, pl = carry && cap.lines[cap.lines.length - 1] === carry && carry.en.length + text.length < 260 ? carry : null;
    const l = pl || { t: Date.now(), en: text, ko: '' }; if (pl) l.en = l.en.replace(/[.,…]+$/, '') + ' ' + (/^(I\b|[A-Z]{2})/.test(text) ? text : text[0].toLowerCase() + text.slice(1)); else addLine(l);
    text = l.en; carry = more ? l : null; const i = cap.lines.indexOf(l), was = l.ko; if (pl) redraw(i);
    // 브라우저 안의 번역이 있으면 먼저 바로 보여 주고, 더 정확한 번역이 오면 바꿔요
    if (local.enko) tr(text, 'en', 'ko', true).then(q => { if (q && l.en === text && l.ko === was && c === cap) { l.ko = q; redraw(i); } });
    const k = await tr(text, 'en', 'ko'); if (l.en !== text) return; l.ko = k || l.ko; l.bad = !l.ko; if (c === cap) { keep(); redraw(i); }
  }
  async function spoke(text) {
    const back = resume; stop(true);
    const l = { t: Date.now(), me: 1, ko: text, en: '' }; addLine(l); const i = cap.lines.length - 1;
    l.en = await tr(text, 'ko', 'en') || ''; keep(); redraw(i);
    if (!l.en) { S.toast('영어로 바꾸지 못했어요. 다시 한번 눌러 주세요'); if (back) start('en'); return; }
    speaking = true; say(l.en, () => { speaking = false; if (back && active && tab === 'cap') start('en'); });
  }
  let resume = false;
  function make() {
    const r = own ? new QASR() : new SR(); r.lang = mode === 'ko' ? 'ko-KR' : 'en-US'; r.interimResults = true; r.maxAlternatives = 1; r.continuous = mode === 'en' && !ANDROID;
    let used = 0;
    r.onresult = (e) => {
      if (r !== rec) return; fails = 0; clearTimeout(deaf); let tmp = '';
      for (let i = Math.max(e.resultIndex, used); i < e.results.length; i++) {
        const x = e.results[i], t = x[0].transcript;
        if (x.isFinal) { used = i + 1; if (skip) { skip = false; continue; } commit(t, x.more); if (r !== rec) return; } else tmp += t;
      }
      if (skip) return;
      interim = tmp.trim(); paintNow();
      clearTimeout(stillT);
      if (!interim) return;
      if (!r.own) // 말이 멈췄는데 '끝'이라고 알려 주지 않는 기기(아이폰 등)는 잠시 기다렸다가 한 줄로 확정
      stillT = setTimeout(() => { if (r !== rec || !interim) return; const t = interim; skip = true; commit(t); try { r.stop(); } catch (e2) {} }, mode === 'ko' ? 1700 : 2200);
      const w = interim.split(/\s+/).length;
      if (mode === 'en' && w - lastWords >= (local.enko ? 4 : 10) && Date.now() - lastTr > (local.enko ? 700 : 5000)) {
        lastTr = Date.now(); lastWords = w; const src = interim;
        tr(src, 'en', 'ko', true).then(k => { if (k && interim && interim.startsWith(src.slice(0, 12))) { interimKo = k; paintNow(); } });
      }
    };
    r.onerror = (e) => {
      if (r !== rec) return;
      if (e.error === 'not-allowed' || (e.error === 'service-not-allowed' && !OWN)) { stop(); alertBar('마이크를 쓸 수 없어요. 주소창 옆 자물쇠(또는 설정)에서 이 사이트의 <b>마이크를 허용</b>해 주세요. 아이폰은 설정에서 <b>받아쓰기</b>도 켜져 있어야 해요.'); }
      else if (OWN && !own && /network|service|language/.test(e.error)) { useOwn(); }
      else if (e.error === 'load') { stop(); alertBar('음성 인식 자료를 내려받지 못했어요. 인터넷을 확인하고 다시 눌러 주세요.'); }
      else if (e.error === 'network') { fails++; if (fails > 3) { stop(); alertBar('음성 인식 서버에 연결되지 않아요. 인터넷을 확인하고 다시 눌러 주세요.'); } }
      else if (e.error === 'audio-capture') { stop(); alertBar('마이크를 찾지 못했어요.'); }
    };
    // 말소리는 들리는데 글자가 안 오는 브라우저도 있어요
    r.onspeechstart = () => { clearTimeout(deaf); if (OWN && !own) deaf = setTimeout(() => { if (r === rec) alertBar('자막이 안 나오나요? <button type="button" class="tk-out" data-eng>다른 방식으로 듣기</button>'); }, 9000); };
    r.onend = () => {
      if (r !== rec) return; skip = false; clearTimeout(stillT);
      if (interim) { const t = interim; commit(t); if (r !== rec) return; }
      if (!run) return;
      if (mode === 'ko') { const back = resume; stop(true); if (back) start('en'); else paintNow(); return; }
      setTimeout(() => { if (run && r === rec) { rec = make(); try { rec.start(); } catch (e) {} } }, fails ? 1200 : 120);
    };
    return r;
  }
  let deaf = 0;
  // 휴대폰 데이터로 큰 자료를 갑자기 받지 않게, 휴대폰에서는 먼저 물어봐요
  function useOwn(yes) {
    if (!yes && /Android|iPhone|iPad|Mobile/i.test(UA) && !S.store.get('qa_asr_got')) { stop(); return alertBar('이 브라우저의 음성 인식이 응답하지 않아요. 인터넷을 확인하고 다시 눌러 보시거나, <button type="button" class="tk-out" data-own>사이트가 직접 받아 적기</button>를 눌러 주세요 (처음 한 번 약 150MB를 받아요. 와이파이에서 권해요).'); }
    own = true; S.store.set('qa_asr', 'own'); S.toast('이 브라우저의 음성 인식이 응답하지 않아서, 사이트가 직접 받아 적을게요'); start(mode); }
  if (OWN) QASR.onprogress = (pct, mb) => { if (pct === null && run) S.store.set('qa_asr_got', '1'); if (!run && pct !== null) return; alertBar(pct === null ? '' : pct >= 99 ? '거의 다 됐어요. 음성 인식을 켜는 중이에요… 지금부터 하는 말도 놓치지 않고 받아 적어요.' : `음성 인식을 준비하고 있어요 <b>${pct}%</b> · 자료 약 ${mb}MB를 처음 한 번만 받아요. 와이파이에서 미리 받아 두시면 좋아요.`); };
  function start(m) {
    if (!CAN) return; clearTimeout(deaf); hush(); if (!cap) cap = newCap();
    mode = m; run = true; skip = false; carry = null; interim = interimKo = ''; lastWords = 0; const old = rec; rec = null; try { old && old.abort(); } catch (e) {}
    rec = make(); try { rec.start(); } catch (e) { run = false; } alertBar(''); paintNow();
    if (m === 'en') localTr('en', 'ko'); else localTr('ko', 'en');
    navigator.wakeLock?.request('screen').then(w => { wake = w; }).catch(() => {});
  }
  function stop(soft) {
    run = false; clearTimeout(stillT); clearTimeout(deaf); const r = rec; rec = null; try { r && r.abort(); } catch (e) {}
    if (interim && !soft && mode === 'en') { const t = interim; commit(t); } interim = interimKo = '';
    if (!soft) { try { wake && wake.release(); } catch (e) {} wake = null; } paintNow();
  }
  const alertBar = (h) => { const a = $('#tkAlert'); if (a) { a.innerHTML = h; a.hidden = !h; } };
  // 녹음과 마찬가지로 상대방 동의를 먼저 받아요
  function wantListen() {
    if (run && mode === 'en') return stop();
    if (cap && cap.ok) return start('en');
    $('#tkOk small').textContent = own ? '말소리는 이 기기 안에서만 글자로 바뀌고 밖으로 나가지 않아요. 글자는 번역하려고 구글 번역으로 보내요.' : '말소리는 글자로 바꾸기 위해 구글(크롬)이나 애플(사파리) 서버로 전송돼요. 소리는 우리 쪽에 저장되지 않아요.';
    $('#tkOk').classList.add('show');
  }

  /* ── 저장 ── */
  const capOrg = () => cap.org || org;
  function openSave() {
    stop(); const b = $('#tkSave'), n = cap.lines.filter(l => !l.q).length;
    $('[name=org]', b).value = capOrg(); $('[name=title]', b).value = `${orgName(capOrg()) || '현장'} 방문 대화`;
    $('.sum', b).textContent = `${hm(cap.at)} ~ ${hm(cap.lines[cap.lines.length - 1].t)} · ${n}줄`; b.classList.add('show');
  }
  const mdLine = (l) => l.q ? `\n## ❓ ${l.ko}` : l.me ? `- **${hm(l.t)} (우리)** ${l.ko}` : `- **${hm(l.t)}** ${l.ko || l.en}`;
  function build(title) {
    const head = `# [현장] ${title}\n- 자동 자막 기록이에요. 음성 인식과 자동 번역이라 틀린 부분이 있을 수 있어요.\n- 상대방 동의 확인: ${cap.ok ? hm(cap.ok) : '확인 안 함'}\n`;
    const parts = []; let cur = '';
    for (const l of cap.lines) { const s = mdLine(l) + '\n'; if (cur.length + s.length > 38000) { parts.push(cur); cur = ''; } cur += s; }
    parts.push(cur); return parts.map((p, i) => ({ title: `[현장] ${title}${parts.length > 1 ? ` (${i + 1}/${parts.length})` : ''}`, summary: head + '\n' + p }));
  }
  const both = () => cap.lines.map(l => l.q ? `\n[질문] ${l.ko}\n       ${l.en}` : `${hm(l.t)} ${l.me ? '[우리] ' : ''}${l.en}\n      ${l.ko}`).join('\n');
  async function saveMeet(btn) {
    const b = $('#tkSave'), title = ($('[name=title]', b).value.trim() || '현장 대화').slice(0, 80); btn.disabled = true; btn.textContent = '저장하는 중…';
    let ok = true;
    for (const p of build(title)) { const r = await S.call({ cid: `m${cap.at.toString(36)}-${hash(p.title + p.summary).toString(36)}`, date: ymd(cap.at), start: hm(cap.at), end: hm(cap.lines[cap.lines.length - 1].t), title: p.title, summary: p.summary }, 40000); if (!r || !r.ok) { ok = false; break; } }
    btn.disabled = false; btn.textContent = '회의내용에 올리기';
    if (!ok) return S.toast('저장하지 못했어요. 기록은 이 휴대폰에 그대로 있으니 잠시 뒤 다시 눌러 주세요');
    cap.saved = Date.now(); keep(); b.classList.remove('show'); S.toast('회의내용에 올렸어요 📝 「회의」 메뉴에서 볼 수 있어요');
  }
  async function copy(t, msg) { try { await navigator.clipboard.writeText(t); S.toast(msg); } catch (e) { S.toast('복사하지 못했어요. 파일로 받아 주세요'); } }

  /* ── 화면 ── */
  function paint() {
    $$('#tkTabs button').forEach(b => b.classList.toggle('on', b.dataset.t === tab));
    $('#talk').classList.toggle('cap', tab === 'cap');
    if (tab === 'ask') paintAsk(); else if (tab === 'cap') paintCap(); else paintPh(); paintNow();
  }
  function build0() {
    const root = $('#talk');
    root.innerHTML = `<div class="tk-col">
      <header class="feed-top"><div class="brand-kicker">KMU AHEAD 2027 · 통역</div><h1>영어, 휴대폰이 도와줘요 <span>Interpreter</span></h1></header>
      ${INAPP ? `<p class="ex-warn">카카오톡 같은 앱 안에서 연 화면이라 소리와 마이크가 안 될 수 있어요. <button type="button" class="tk-out" data-out>크롬 · 사파리로 열기</button></p>` : ''}
      <div class="chips tk-tabs" id="tkTabs"><button type="button" data-t="ask">🗣️ 대신 물어보기</button><button type="button" data-t="cap">🎧 현장 자막</button><button type="button" data-t="ph">💬 자주 쓰는 말</button></div>
      <p class="ex-warn" id="tkAlert" hidden></p><div id="tkBody"></div></div>
      <div class="tk-bar" id="tkBar" hidden><button type="button" data-listen></button><button type="button" data-speak></button></div>`;
    document.body.insertAdjacentHTML('beforeend', `
      <div class="tk-show" id="tkShow" role="dialog" aria-modal="true"><div class="top"><span class="n"></span><button type="button" data-flip>↻ 상대방 쪽으로 돌리기</button><button type="button" data-x aria-label="닫기">✕</button></div>
        <div class="mid"><p class="tkbig" lang="en"></p></div><p class="ko"></p>
        <div class="bot"><button type="button" data-go="-1" aria-label="이전">‹</button><button type="button" class="tkplay tk-say" data-play>🔊 영어로 읽어 주기</button><button type="button" data-go="1" aria-label="다음">›</button></div>
        <div class="sub"><button type="button" data-rate="0.75">천천히</button><button type="button" data-rate="0.9">보통</button><button type="button" data-rate="1.05">빠르게</button>${CAN ? '<button type="button" class="ans" data-ans>🎧 답을 자막으로 듣기</button>' : ''}</div></div>
      <div class="ph-up tk-ok" id="tkOk" role="dialog" aria-modal="true"><div class="ph-up-card"><h3>먼저 허락을 받아 주세요</h3>
        <p>캘리포니아에서는 비공개 대화를 기록하려면 <b>참석자 모두의 동의</b>가 필요해요. 아래 문장을 읽어 주고 확인해 주세요.</p>
        <blockquote lang="en">${esc(D.ph[1][1][0][1])}</blockquote><button type="button" class="tk-read tk-say" data-okread>🔊 영어로 읽어 주기</button>
        <small>말소리는 글자로 바꾸기 위해 구글(크롬)이나 애플(사파리) 서버로 전송돼요. 소리는 우리 쪽에 저장되지 않아요.</small>
        <div class="ph-up-btns"><button type="button" class="lnk" data-okx>취소</button><button type="button" class="btn-main" data-okgo>모두 괜찮다고 했어요</button></div></div></div>
      <div class="ph-up tk-save" id="tkSave" role="dialog" aria-modal="true"><div class="ph-up-card"><h3>대화 기록 저장 <small class="sum"></small></h3>
        <label>기관<select name="org"><option value="">기타</option>${ORGS.map(o => `<option value="${o[0]}">${o[1]}</option>`).join('')}</select></label><label>제목<input name="title" maxlength="80"></label>
        <p class="tk-pub">회의내용에 올리면 사이트 주소를 아는 사람이 볼 수 있어요. 공개하기 어려운 이야기가 있었다면 파일로만 받아 두세요.</p>
        <button type="button" class="btn-main" data-up>회의내용에 올리기</button>
        <div class="tk-two"><button type="button" data-file>⬇ 영어+한국어 파일</button><button type="button" data-ai>📋 AI 요약용으로 복사</button></div><button type="button" class="lnk" data-savex>닫기</button></div></div>`);
    root.addEventListener('click', async (e) => {
      const h = (s) => e.target.closest(s); let b;
      if ((b = h('#tkTabs button'))) { if (run) stop(); tab = b.dataset.t; hush(); return paint(); }
      if ((b = h('[data-org]'))) { org = b.dataset.org; S.store.set('qa_tk_org', org); return paintAsk(); }
      if ((b = h('[data-say]'))) { const d = deck[+b.dataset.say]; if (d.en) { say(d.en); b.classList.add('on'); } return; }
      if ((b = h('[data-show]'))) return show(+b.dataset.show);
      if (h('[data-listen]')) return wantListen();
      if (h('[data-typ]')) { const f = $('#tkTyp'); f.hidden = !f.hidden; if (!f.hidden) $('input', f).focus(); return; }
      if (h('[data-eng]')) { own = !own; S.store.set('qa_asr', own ? 'own' : ''); const on = run; if (on) stop(); paintCap(); if (on) start('en'); else S.toast(own ? '사이트가 직접 받아 적는 방식으로 바꿨어요' : '브라우저의 음성 인식으로 바꿨어요'); return; }
      if (h('[data-own]')) return useOwn(true);
      if (h('[data-speak]')) { if (run && mode === 'ko') return stop(); if (own) { const f = $('#tkTyp'); f.hidden = false; return $('input', f).focus(); } resume = run && mode === 'en'; try { speechSynthesis.speak(new SpeechSynthesisUtterance(' ')); } catch (e2) {} return start('ko'); }
      if ((b = h('[data-fs]'))) { big = Math.max(16, Math.min(44, big + +b.dataset.fs)); S.store.set('qa_cap', big); $('#tkCap').style.setProperty('--fs', big + 'px'); return bottom(true); }
      if ((b = h('[data-re]'))) { const l = cap.lines[+b.dataset.re]; b.textContent = '번역하는 중…'; l.ko = await tr(l.en, 'en', 'ko') || ''; l.bad = !l.ko; keep(); return redraw(+b.dataset.re); }
      if (h('[data-end]')) return openSave();
      if ((b = h('[data-new]'))) { if (!cap.saved && !b.dataset.sure) { b.dataset.sure = 1; b.textContent = '저장 안 한 기록이 지워져요. 한 번 더 누르기'; setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = '새로 시작'; } }, 4000); return; } stop(); cap = null; S.store.set(KEEP, ''); return paintCap(); }
      if (h('[data-out]')) { if (/KAKAOTALK/i.test(UA)) location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(location.href); else copy(location.href, '주소를 복사했어요. 크롬이나 사파리에 붙여 넣어 주세요'); }
    });
    root.addEventListener('change', (e) => { if (e.target.id === 'tkMine') { mineOnly = e.target.checked; if (mineOnly && !S.getName()) S.askName().then(() => { mineOnly = !!S.getName(); paintAsk(); }); else paintAsk(); } });
    // 받아쓰기로 한국어를 말하는 동안에는 자막을 잠시 쉬어요
    let held = false, sent = false;
    root.addEventListener('focusin', (e) => { if (e.target.closest('#tkTyp') && own && run) { held = true; stop(true); } });
    root.addEventListener('focusout', (e) => { if (!e.target.closest('#tkTyp input') || sent || !held) return; setTimeout(() => { if (held && !$('#tkTyp input')?.value && document.activeElement?.closest?.('#tkTyp') == null) { held = false; if (active && tab === 'cap' && !run) start('en'); } }, 300); });
    root.addEventListener('submit', async (e) => {
      e.preventDefault(); if (e.target.id === 'tkTyp') { const q = $('input', e.target), v = q.value.trim(); if (!v) return; q.value = ''; sent = true; q.blur(); sent = false; if (!cap) cap = newCap(); resume = held || (run && mode === 'en'); held = false; try { speechSynthesis.speak(new SpeechSynthesisUtterance(' ')); } catch (e2) {} return spoke(v); }
      const f = e.target.closest('.tk-type'); if (!f) return; const v = $('textarea', f).value.trim(), btn = $('button', f); if (!v) return;
      btn.disabled = true; btn.textContent = '바꾸는 중…'; const t = await tr(v, 'ko', 'en'); btn.disabled = false; btn.textContent = '영어로 바꾸기';
      if (!t) return S.toast('영어로 바꾸지 못했어요. 인터넷을 확인해 주세요'); deck.push({ ko: v, en: t }); show(deck.length - 1);
    });
    $('#tkShow').addEventListener('click', (e) => {
      const h = (s) => e.target.closest(s); let b;
      if (h('[data-x]')) return hide();
      if (h('[data-flip]')) { flip = !flip; return show(si); }
      if ((b = h('[data-go]'))) { hush(); return show((si + +b.dataset.go + deck.length) % deck.length); }
      if ((b = h('[data-play]'))) { say(deck[si].en); return b.classList.add('on'); }
      if ((b = h('[data-rate]'))) { rate = +b.dataset.rate; S.store.set('qa_rate', rate); show(si); return say(deck[si].en); }
      if (h('[data-ans]')) { const d = deck[si]; hide(); tab = 'cap'; if (!cap) cap = newCap(); if (!cap.org) cap.org = org; const last = cap.lines[cap.lines.length - 1]; paint(); if (!last || last.en !== d.en || !last.q) addLine({ t: Date.now(), q: 1, ko: d.ko, en: d.en }); if (!(run && mode === 'en')) wantListen(); }
    });
    $('#tkOk').addEventListener('click', (e) => { const h = (s) => e.target.closest(s), b = h('[data-okread]'); if (b) { say(D.ph[1][1][0][1]); return b.classList.add('on'); } if (h('[data-okgo]')) { if (!cap) cap = newCap(); cap.ok = Date.now(); keep(); $('#tkOk').classList.remove('show'); return start('en'); } if (h('[data-okx]') || e.target.id === 'tkOk') { hush(); $('#tkOk').classList.remove('show'); } });
    $('#tkSave').addEventListener('click', (e) => {
      const h = (s) => e.target.closest(s), b = h('[data-up]'), t = $('#tkSave [name=title]').value.trim() || '현장 대화'; if (b) return saveMeet(b);
      if (h('[data-file]')) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + `${t}\n${ymd(cap.at)} ${hm(cap.at)}\n자동 자막 기록 (틀린 부분이 있을 수 있어요)\n\n` + both()], { type: 'text/plain;charset=utf-8' })); a.download = `현장자막_${t.replace(/[^\w가-힣 ._-]/g, '')}_${ymd(cap.at)}.txt`; a.click(); cap.saved = Date.now(); keep(); return; }
      if (h('[data-ai]')) return copy(`아래는 해외 기관 방문 중 자동 자막으로 받아 적은 대화야. 음성 인식 오류를 감안해서, 대화에 있는 내용만으로 한국어로 정리해 줘.\n형식: 1) 한 줄 요약 2) 질문별 답변 3) 숫자·고유명사(확실하지 않으면 '확인 필요' 표시) 4) 우리 대학 시사점\n\n방문: ${t} (${ymd(cap.at)})\n\n${both()}`, 'AI에 붙여 넣으면 정리해 줘요 📋');
      if (h('[data-savex]') || e.target.id === 'tkSave') $('#tkSave').classList.remove('show');
    });
    $('#tkSave [name=org]').addEventListener('change', (e) => { cap.org = e.target.value; $('#tkSave [name=title]').value = `${orgName(cap.org) || '현장'} 방문 대화`; });
    addEventListener('keydown', (e) => { if (!$('#tkShow').classList.contains('show')) return; if (e.key === 'Escape') hide(); if (e.key === 'ArrowRight') show((si + 1) % deck.length); if (e.key === 'ArrowLeft') show((si - 1 + deck.length) % deck.length); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && run) navigator.wakeLock?.request('screen').then(w => { wake = w; }).catch(() => {}); });
  }
  function enter() {
    document.body.classList.add('mode-talk'); active = true;
    const n = new Date(), day = n.getFullYear() === 2027 ? DAY_ORG[`${n.getMonth() + 1}/${n.getDate()}`] : ''; org = day || org || S.store.get('qa_tk_org') || 'stanford';
    if (!built) { built = true; loadCap(); build0(); loadQs(); }
    paint();
  }
  function exit() { document.body.classList.remove('mode-talk'); active = false; if (run) stop(); hush(); $('#tkBar').hidden = true; hide(); $('#tkOk').classList.remove('show'); $('#tkSave').classList.remove('show'); }
  window.QTALK = { enter, exit };
})();
