/* 경비/정산 · receipts → OCR → KRW at that day's rate → settle-up (목록은 시트 '경비' 탭, 영수증은 드라이브 폴더) */
(() => {
  'use strict';
  const S = window.QSHARE, esc = S.esc;
  const $ = (q, r = document) => r.querySelector(q);
  const POLL_MS = 30000, MAX_EDGE = 2200, QUALITY = 0.85;
  const CATS = [['식비', '🍽️'], ['교통', '🚕'], ['숙박', '🏨'], ['입장·체험', '🎟️'], ['쇼핑·선물', '🛍️'], ['통신', '📶'], ['기타', '📎']];
  const PAYS = [['법인카드', '🏢'], ['개인카드', '💳'], ['현금', '💵']];
  const CURS = [['USD', '달러 $'], ['KRW', '원 ₩'], ['CAD', '캐나다 달러'], ['JPY', '엔 ¥'], ['EUR', '유로 €'], ['GBP', '파운드 £']];
  const SYM = { USD: '$', KRW: '₩', CAD: 'C$', JPY: '¥', EUR: '€', GBP: '£' };
  const icon = (c) => (CATS.find(x => x[0] === c) || CATS[6])[1];
  const F = ['id', 'date', 'merchant', 'cat', 'cur', 'amount', 'tip', 'rate', 'krw', 'payer', 'pay', 'split', 'memo', 'file', 'state', 'by', 'at', 'mod'];
  const toObj = (r) => Object.fromEntries(F.map((k, i) => [k, r[i] || '']));
  const num = (v) => { const n = Number(String(v ?? '').replace(/,/g, '')); return Number.isFinite(n) ? n : 0; };
  const won = (n) => '₩' + Math.round(n).toLocaleString('ko-KR');
  const money = (n, c) => (SYM[c] || c + ' ') + (c === 'KRW' || c === 'JPY' ? Math.round(n).toLocaleString('ko-KR') : n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const dayName = (s) => { const d = new Date(s + 'T12:00:00'); return isNaN(d) ? '날짜 없음' : `${d.getMonth() + 1}/${d.getDate()}(${'일월화수목금토'[d.getDay()]})`; };
  const newId = () => 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const thumb = (id, w = 400) => `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w${w}`;
  const splitOf = (x) => x.split ? x.split.split(',').map(s => s.trim()).filter(Boolean) : [];

  let rows = [], view = 'list', who = 'all', active = false, built = false, timer = 0, loaded = false;
  const overlay = new Map();       // 방금 저장·삭제한 내용 (시트에 반영될 때까지 잠깐 우선)
  let queue = [], sending = false; // 아직 못 보낸 영수증 (기기에 보관)
  const urls = new Map();

  /* ── 환율: 영수증 날짜 기준 (Frankfurter, 안 되면 예비 주소) ── */
  const fx = new Map(), fxWait = new Map();
  function rateNow(cur, date) { return cur === 'KRW' ? { r: 1, d: date } : fx.get(cur + date) || null; }
  function getRate(cur, date) {
    if (cur === 'KRW') return Promise.resolve({ r: 1, d: date });
    if (!/^[A-Z]{3}$/.test(cur) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return Promise.resolve(null);
    const k = cur + date;
    if (fx.has(k)) return Promise.resolve(fx.get(k));
    if (fxWait.has(k)) return fxWait.get(k);
    const job = (async () => {
      const saved = S.store.get('qa_fx_' + k);
      if (saved) { try { const v = JSON.parse(saved); if (v.r > 0) { fx.set(k, v); return v; } } catch (e) {} }
      const grab = async (u) => { const r = await fetch(u); if (!r.ok) throw r.status; return r.json(); };
      let v = null;
      const base = `https://api.frankfurter.dev/v2/rate/${cur.toLowerCase()}/krw`;
      const future = date > ymd(new Date());
      try { const j = await grab(future ? base : `${base}?date=${date}`); v = { r: +j.rate, d: j.date }; } catch (e) {}
      if (!v) { try { const j = await grab(base); v = { r: +j.rate, d: j.date }; } catch (e) {} }
      if (!v) { try { const c = cur.toLowerCase(); const j = await grab(`https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${future ? 'latest' : date}/v1/currencies/${c}.json`); v = { r: +j[c].krw, d: j.date }; } catch (e) {} }
      if (!v || !(v.r > 0)) return null;
      v.r = Math.round(v.r * 10000) / 10000; v.est = v.d !== date;
      fx.set(k, v);
      if (!v.est && Date.now() - Date.parse(date + 'T00:00:00Z') > 3 * 864e5) S.store.set('qa_fx_' + k, JSON.stringify(v));
      return v;
    })().finally(() => fxWait.delete(k));
    fxWait.set(k, job);
    return job;
  }
  // 저장된 환율이 있으면 그 값, 없으면(확인 전) 그날 환율로 바로 계산
  function krwOf(x) {
    const a = num(x.amount); if (!a) return 0;
    if (num(x.krw)) return num(x.krw);
    const r = num(x.rate) || (rateNow(x.cur, x.date) || {}).r || 0;
    return Math.round(a * r);
  }
  async function fillRates() {
    const need = rows.filter(x => num(x.amount) && !num(x.krw) && !rateNow(x.cur, x.date));
    if (!need.length) return;
    await Promise.all(need.map(x => getRate(x.cur, x.date))); paint();
  }

  /* ── 못 보낸 영수증 보관함 (인터넷이 끊겨도 잃어버리지 않게) ── */
  const db = () => new Promise((res, rej) => { const o = indexedDB.open('qa_expense', 1); o.onupgradeneeded = () => o.result.createObjectStore('q', { keyPath: 'id' }); o.onsuccess = () => res(o.result); o.onerror = () => rej(o.error); });
  async function dbDo(mode, fn) {
    try { const d = await db(); return await new Promise((res, rej) => { const t = d.transaction('q', mode), r = fn(t.objectStore('q')); t.oncomplete = () => { d.close(); res(r && r.result); }; t.onerror = () => { d.close(); rej(t.error); }; }); } catch (e) { return null; }
  }

  async function load() {
    const r = await S.read(S.TAB.exp, null, 'ID');
    const live = $('#exLive');
    if (r === null) { live.textContent = '연결이 잠시 불안정해요 · Retrying'; live.parentElement.classList.add('err'); loaded = true; return paint(); }
    live.parentElement.classList.remove('err');
    const map = new Map(r.filter(x => x[0]).map(x => [x[0], toObj(x)]));
    overlay.forEach((o, id) => {
      const s = map.get(id);
      if (Date.now() - o.t > 60000 || (o.x ? (s && s.mod >= o.x.mod) : !s)) return overlay.delete(id);
      if (o.x) map.set(id, o.x); else map.delete(id);
    });
    rows = [...map.values()]; loaded = true; sortRows();
    live.textContent = `실시간 연동 · Live ${new Date().toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })}`;
    paint(); fillRates();
  }
  const sortRows = () => rows.sort((a, b) => String(b.date).localeCompare(a.date) || String(b.at).localeCompare(a.at));
  function upsert(x) { overlay.set(x.id, { x, t: Date.now() }); rows = rows.filter(y => y.id !== x.id).concat(x); sortRows(); paint(); fillRates(); }

  /* ── 영수증 줄이기 + 보내기 ── */
  const b64 = (blob) => new Promise((r, j) => { const f = new FileReader(); f.onload = () => r(String(f.result).split(',')[1]); f.onerror = j; f.readAsDataURL(blob); });
  async function toBitmap(blob) {
    try { return await createImageBitmap(blob, { imageOrientation: 'from-image' }); }
    catch (e) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(blob); }); }
  }
  async function shrink(blob, from = 0) {        // from: 위에서부터 잘라 낼 비율 (긴 영수증 아래쪽만 다시 읽을 때)
    const bmp = await toBitmap(blob), sy = Math.round(bmp.height * from), h0 = bmp.height - sy;
    // 긴 영수증은 글자가 뭉개지지 않게 폭을 1000px 이상 지켜요
    const k = Math.min(1, Math.max(MAX_EDGE / Math.max(bmp.width, h0), 1000 / bmp.width));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(h0 * k);
    c.getContext('2d').drawImage(bmp, 0, sy, bmp.width, h0, 0, 0, c.width, c.height);
    return new Promise(r => c.toBlob(r, 'image/jpeg', QUALITY));
  }
  async function addFiles(files, shotNow) {
    if (!(await S.ensureName())) return;
    let bad = 0; const added = [];
    for (const f of files) {
      const pdf = f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
      let blob = f;
      if (pdf) { if (f.size > 10 * 1024 ** 2) { bad++; continue; } }
      else { try { blob = await shrink(f); if (!blob) throw 0; } catch (e) { bad++; continue; } }
      const q = { id: newId(), blob, mime: pdf ? 'application/pdf' : 'image/jpeg', name: S.getName(), pay: S.store.get('qa_pay') || '개인카드', shot: ymd(shotNow || !f.lastModified ? new Date() : new Date(f.lastModified)), t: Date.now(), tries: 0 };
      await dbDo('readwrite', st => st.put(q)); queue.push(q); added.push(q.id); paint();
    }
    if (bad) S.toast(`${bad}개는 열 수 없는 형식이거나 너무 커서 건너뛰었어요 (사진 또는 10MB 이하 PDF)`);
    if (added.length) { view = 'list'; paint(); flush(added.length === 1 ? added[0] : null); }
  }
  async function flush(openId) {
    if (sending) { if (openId) flush.next = openId; return; }
    sending = true; let done = 0, open = openId;
    try {
      for (let q; (q = queue.find(x => !x.stop && !(x.wait > Date.now())));) {
        q.now = true; paint();
        const r = await S.call({ action: 'receipt', id: q.id, name: q.name, mime: q.mime, shot: q.shot, pay: q.pay, data: await b64(q.blob) });
        q.now = false;
        if (r && r.ok && r.row) {
          let row = r.row, found = r.found;
          if (r.more && q.mime !== 'application/pdf') {
            const tail = await shrink(q.blob, 0.6);
            const m = await S.call({ action: 'receiptmore', id: q.id, shot: q.shot, data: await b64(tail) });
            if (m && m.ok && m.row) { row = m.row; found = m.found; }
          }
          queue = queue.filter(x => x !== q); await dbDo('readwrite', st => st.delete(q.id));
          const x = toObj(row); upsert(x); done++;
          if (flush.next) { open = flush.next; flush.next = null; }
          if (open === q.id && active && !$('#exEdit').classList.contains('show')) openEdit(x, found);
        } else { q.tries++; q.wait = Date.now() + (r && r.busy ? 15000 : 20000); if (r && !r.ok && q.tries >= 3) q.stop = true; await dbDo('readwrite', st => st.put(strip(q))); }
        paint();
      }
    } finally { sending = false; paint(); }
    if (done > 1) S.toast(`영수증 ${done}장을 읽었어요. 노란 표시를 눌러 확인해 주세요 🧾`);
    if (queue.some(x => !x.stop)) setTimeout(() => active && flush(), 21000);
  }
  const strip = (q) => ({ id: q.id, blob: q.blob, mime: q.mime, name: q.name, pay: q.pay, shot: q.shot, t: q.t, tries: q.tries });

  /* ── 계산 ── */
  const shown = () => rows.filter(x => who === 'all' || x.payer === who);
  const sum = (a) => a.reduce((s, x) => s + krwOf(x), 0);
  function dupIds() {
    const m = {}; rows.forEach(x => { if (num(x.amount)) (m[[x.date, x.cur, num(x.amount)]] ||= []).push(x.id); });
    return new Set(Object.values(m).filter(a => a.length > 1).flat());
  }
  // 나눠 낼 비용: 법인카드는 빼고, 함께 나눌 사람 수로 똑같이 나눠서 누가 누구에게 보낼지 가장 적은 횟수로
  function settle() {
    const bal = {}, used = rows.filter(x => x.pay !== '법인카드' && x.payer && splitOf(x).length && krwOf(x));
    used.forEach(x => { const p = splitOf(x), a = krwOf(x); bal[x.payer] = (bal[x.payer] || 0) + a; p.forEach(n => { bal[n] = (bal[n] || 0) - a / p.length; }); });
    const plus = [], minus = [];
    Object.entries(bal).forEach(([n, v]) => { if (v > 0.5) plus.push([n, v]); else if (v < -0.5) minus.push([n, -v]); });
    plus.sort((a, b) => b[1] - a[1]); minus.sort((a, b) => b[1] - a[1]);
    const out = [];
    for (let i = 0, j = 0; i < minus.length && j < plus.length;) {
      const v = Math.min(minus[i][1], plus[j][1]); if (Math.round(v) > 0) out.push([minus[i][0], plus[j][0], Math.round(v)]);
      minus[i][1] -= v; plus[j][1] -= v; if (minus[i][1] < 0.5) i++; if (plus[j][1] < 0.5) j++;
    }
    return { out, used: used.length, total: sum(used) };
  }

  /* ── 그리기 ── */
  function paint() {
    if (!built) return;
    const names = [...new Set([...S.NAMES, ...rows.map(x => x.payer)].filter(Boolean))];
    if (who !== 'all' && !names.includes(who)) names.push(who);
    $('#exWho').innerHTML = `<option value="all">모두의 경비</option>` + names.map(n => `<option ${who === n ? 'selected' : ''}>${esc(n)}</option>`).join('');
    document.querySelectorAll('#exTabs button').forEach(b => b.classList.toggle('on', b.dataset.v === view));
    const list = shown();
    $('#exBody').innerHTML = view === 'list' ? listHtml(list) : view === 'stat' ? statHtml(list) : settleHtml(list);
    // 아래 실시간 합계
    const by = {}; list.forEach(x => { if (num(x.amount)) by[x.cur] = (by[x.cur] || 0) + num(x.amount); });
    const today = ymd(new Date()), td = sum(list.filter(x => x.date === today)), wait = list.filter(x => x.state !== '확인됨').length;
    const noRate = list.filter(x => num(x.amount) && !krwOf(x)).length;
    $('#exTotal').innerHTML = `<div><small>${who === 'all' ? '모두의 총 경비' : esc(who) + ' 님 총 경비'} · ${list.length}건</small><b>${won(sum(list))}</b></div>
      <div class="r"><span>${Object.entries(by).map(([c, v]) => esc(money(v, c))).join(' + ') || '아직 없음'}</span><small>${noRate ? `환율 불러오는 중 ${noRate}건 · ` : ''}${wait ? `확인 필요 ${wait}건 포함 · ` : ''}오늘 ${won(td)}</small></div>`;
  }
  function listHtml(list) {
    const dup = dupIds();
    const q = queue.map(x => {
      if (!urls.has(x.id) && x.mime !== 'application/pdf') urls.set(x.id, URL.createObjectURL(x.blob));
      return `<div class="ex-it wait"><span class="ex-th">${urls.has(x.id) ? `<img src="${urls.get(x.id)}" alt="">` : '📄'}</span>
        <div class="ex-mid"><b>${x.now ? '영수증을 읽는 중…' : x.stop ? '읽지 못했어요' : sending ? '차례를 기다리는 중' : '인터넷 연결을 기다리는 중'}</b><small>${x.now ? '10초쯤 걸려요' : '이 기기에 안전하게 보관 중이에요'}</small></div>
        ${x.now ? '<i class="ex-spin"></i>' : `<div class="ex-qb"><button type="button" data-retry="${esc(x.id)}">다시</button><button type="button" data-drop="${esc(x.id)}">빼기</button></div>`}</div>`;
    }).join('');
    if (!list.length) return q + (loaded ? (q ? '' : `<div class="ph-empty">🧾<p>${who === 'all' ? '아직 등록된 경비가 없어요. 첫 영수증을 찍어 보세요!' : '이 사람이 결제한 경비가 아직 없어요'}</p></div>`) : '<div class="ph-empty"><p>불러오는 중…</p></div>');
    const g = {}; list.forEach(x => { (g[x.date || ''] ||= []).push(x); });
    return q + Object.keys(g).sort().reverse().map(d => `
      <div class="ex-day"><b>${esc(dayName(d))}</b><span>${won(sum(g[d]))}</span></div>` + g[d].map(x => {
        const a = num(x.amount), n = splitOf(x).length, k = krwOf(x);
        return `<button type="button" class="ex-it ${x.state !== '확인됨' ? 'chk' : ''}" data-edit="${esc(x.id)}">
          <span class="ex-th">${icon(x.cat)}</span>
          <div class="ex-mid"><b>${esc(x.merchant || '상호를 입력해 주세요')}</b>
            <small>${esc(x.payer)} · ${esc(x.pay)}${n ? ` · 👥 ${n}명` : ''}${x.file ? ' · 🧾' : ''}${x.memo ? ' · ' + esc(x.memo) : ''}</small>
            ${x.state !== '확인됨' ? '<em class="y">확인 필요</em>' : ''}${dup.has(x.id) ? '<em class="o">중복일 수 있어요</em>' : ''}</div>
          <div class="ex-amt"><b>${a ? (k ? won(k) : '…') : '금액 입력'}</b>${a && x.cur !== 'KRW' ? `<small>${esc(money(a, x.cur))}</small>` : ''}</div></button>`;
      }).join('')).join('');
  }
  function bars(pairs) {
    const max = Math.max(1, ...pairs.map(p => p[1])), all = pairs.reduce((s, p) => s + p[1], 0) || 1;
    return pairs.map(([n, v]) => `<div class="ex-bar"><span>${esc(n)}</span><i><u style="width:${(v / max * 100).toFixed(1)}%"></u></i><b>${won(v)}<small>${Math.round(v / all * 100)}%</small></b></div>`).join('');
  }
  const group = (list, f) => { const m = {}; list.forEach(x => { const k = f(x) || '미정'; m[k] = (m[k] || 0) + krwOf(x); }); return Object.entries(m); };
  function statHtml(list) {
    if (!list.length) return '<div class="ph-empty">📊<p>경비를 등록하면 분류별·날짜별로 보여 드려요</p></div>';
    const days = new Set(list.map(x => x.date)).size, desc = (a, b) => b[1] - a[1];
    return `<div class="ex-card"><h3>분류별</h3>${bars(group(list, x => x.cat).sort(desc).map(([k, v]) => [icon(k) + ' ' + k, v]))}</div>
      <div class="ex-card"><h3>날짜별 <small>하루 평균 ${won(sum(list) / days)}</small></h3>${bars(group(list, x => x.date).sort((a, b) => a[0].localeCompare(b[0])).map(([k, v]) => [dayName(k), v]))}</div>
      ${who === 'all' ? `<div class="ex-card"><h3>결제한 사람별</h3>${bars(group(list, x => x.payer).sort(desc))}</div>` : ''}`;
  }
  function settleHtml(list) {
    const ppl = [...new Set(list.map(x => x.payer || '미정'))].sort((a, b) => a.localeCompare(b, 'ko')), c = (n, p) => sum(list.filter(x => (x.payer || '미정') === n && (!p || x.pay === p)));
    const wait = list.filter(x => x.state !== '확인됨').length, st = settle();
    return `${wait ? `<p class="ex-warn">⚠️ 아직 확인하지 않은 영수증이 ${wait}건 있어요. 정산 전에 금액과 날짜를 확인해 주세요.</p>` : ''}
      <div class="ex-card"><h3>누가 얼마를 냈나요 <small>결제수단별</small></h3>${list.length ? `<div class="ex-tbw"><table class="ex-tb"><tr><th>이름</th><th>합계</th>${PAYS.map(p => `<th>${p[0]}</th>`).join('')}</tr>
        ${ppl.map(n => `<tr><td>${esc(n)}</td><td><b>${won(c(n))}</b></td>${PAYS.map(p => `<td>${c(n, p[0]) ? won(c(n, p[0])) : '–'}</td>`).join('')}</tr>`).join('')}</table></div>` : '<p class="muted">아직 경비가 없어요</p>'}</div>
      <div class="ex-card"><h3>함께 쓴 비용 나누기 <small>법인카드 제외</small></h3>${st.used ? `<p class="muted">함께 나눌 사람을 고른 경비 ${st.used}건 · ${won(st.total)}</p>` + (st.out.length ? st.out.map(([a, b, v]) => `<div class="ex-send"><b>${esc(a)}</b><span>→</span><b>${esc(b)}</b><strong>${won(v)}</strong></div>`).join('') : '<p>서로 주고받을 금액이 없어요 👏</p>') : '<p class="muted">경비를 등록할 때 「함께 나눌 사람」을 고르면, 누가 누구에게 얼마를 보내면 되는지 자동으로 계산해요.</p>'}</div>
      <div class="ex-card"><h3>내보내기 <small>${who === 'all' ? '모두의 경비' : esc(who) + ' 님 경비'} ${list.length}건</small></h3>
        <div class="ex-out"><button type="button" data-print>🖨 정산서 인쇄 · PDF<small>내역표 + 영수증 사진</small></button><button type="button" data-csv>⬇ 엑셀 파일<small>CSV로 저장</small></button><button type="button" data-copy>📋 표 복사<small>엑셀 · 한글에 붙여넣기</small></button></div></div>`;
  }

  /* ── 내보내기 ── */
  const HEADS = ['번호', '날짜', '상호', '분류', '통화', '금액', '환율', '원화', '결제한 사람', '결제수단', '함께 나눌 사람', '메모'];
  function table() {
    return shown().slice().sort((a, b) => a.date.localeCompare(b.date) || a.at.localeCompare(b.at)).map((x, i) =>
      [i + 1, x.date, x.merchant, x.cat, x.cur, num(x.amount), x.cur === 'KRW' ? 1 : num(x.rate) || (rateNow(x.cur, x.date) || {}).r || '', krwOf(x), x.payer, x.pay, splitOf(x).join(', '), x.memo]);
  }
  function csv() {
    const safe = (v) => { let s = String(v ?? ''); if (typeof v === 'string' && /^[=+\-@]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const t = table(), body = [HEADS, ...t, ['', '', '합계', '', '', '', '', t.reduce((s, r) => s + r[7], 0), '', '', '', '']].map(r => r.map(safe).join(',')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + body], { type: 'text/csv;charset=utf-8' }));
    a.download = `KMU_AHEAD_2027_경비_${who === 'all' ? '전체' : who}_${ymd(new Date()).replace(/-/g, '')}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  const tableHtml = () => { const t = table(), n = (v) => typeof v === 'number' ? v.toLocaleString('ko-KR', { maximumFractionDigits: 4 }) : esc(v); return `<table border="1" cellspacing="0" cellpadding="4" style="border-collapse:collapse"><tr>${HEADS.map(h => `<th>${h}</th>`).join('')}</tr>${t.map(r => `<tr>${r.map((v, i) => `<td${i === 5 || i === 6 || i === 7 ? ' align="right"' : ''}>${n(v)}</td>`).join('')}</tr>`).join('')}<tr><td colspan="7" align="right"><b>합계</b></td><td align="right"><b>${n(t.reduce((s, r) => s + r[7], 0))}</b></td><td colspan="4"></td></tr></table>`; };
  async function copyTable() {
    const text = [HEADS, ...table()].map(r => r.join('\t')).join('\n');
    try { await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([tableHtml()], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })]); }
    catch (e) { try { await navigator.clipboard.writeText(text); } catch (e2) { return S.toast('복사하지 못했어요. 엑셀 파일로 저장해 주세요'); } }
    S.toast('표를 복사했어요 📋');
  }
  async function printDoc() {
    const list = shown().slice().sort((a, b) => a.date.localeCompare(b.date) || a.at.localeCompare(b.at));
    if (!list.length) return S.toast('인쇄할 경비가 없어요');
    S.toast('영수증 사진을 모으는 중이에요…');
    const box = $('#exPrint');
    box.innerHTML = `<h1>KMU AHEAD 2027 경비 정산서</h1><p>${who === 'all' ? '전체' : esc(who)} · ${list.length}건 · 합계 <b>${won(sum(list))}</b> · 환율은 영수증 날짜 기준 · ${ymd(new Date())} 출력</p>${tableHtml()}
      <div class="ex-pr">${list.map((x, i) => x.file ? `<figure><img src="${thumb(x.file, 1000)}" referrerpolicy="no-referrer" alt=""><figcaption>${i + 1}. ${esc(x.date)} ${esc(x.merchant)} · ${esc(money(num(x.amount), x.cur))} (${won(krwOf(x))})</figcaption></figure>` : '').join('')}</div>`;
    await Promise.race([Promise.all([...box.querySelectorAll('img')].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; }))), new Promise(r => setTimeout(r, 15000))]);
    document.body.classList.add('ex-printing');
    const off = () => { document.body.classList.remove('ex-printing'); removeEventListener('afterprint', off); };
    addEventListener('afterprint', off); window.print();
  }

  /* ── 확인·고치기 창 ── */
  let cur = null, manual = false, seq = 0;
  function openEdit(x, found) {
    const isNew = !x; seq++;
    cur = x ? { ...x } : { id: newId(), date: ymd(new Date()), merchant: '', cat: '식비', cur: S.store.get('qa_cur') || 'USD', amount: '', tip: '', rate: '', krw: '', payer: S.getName(), pay: S.store.get('qa_pay') || '개인카드', split: '', memo: '', file: '', state: '', by: S.getName(), at: new Date().toISOString() };
    cur.isNew = isNew; manual = false; delete cur.base;
    const sp = splitOf(cur), names = [...new Set([...S.NAMES, S.getName(), cur.payer, ...sp].filter(Boolean))], unsure = (k) => found && !found[k] ? ' unsure' : '';
    const curs = CURS.some(c => c[0] === cur.cur) ? CURS : CURS.concat([[cur.cur, cur.cur]]);
    const own = !isNew && (S.getName() === cur.by || S.getName() === cur.payer);
    $('#exEdit').innerHTML = `<form class="ex-form">
      <div class="ex-fh"><h3>${isNew ? '경비 직접 입력' : cur.state !== '확인됨' ? '영수증에서 읽은 내용이에요' : '경비 고치기'}</h3><button type="button" data-close aria-label="닫기">✕</button></div>
      ${cur.file ? `<a class="ex-pic" href="https://drive.google.com/file/d/${encodeURIComponent(cur.file)}/view" target="_blank" rel="noopener"><img src="${urls.get(cur.id) || thumb(cur.file, 800)}" referrerpolicy="no-referrer" alt="영수증"><span>눌러서 크게 보기</span></a>` : ''}
      ${found && Object.values(found).some(v => !v) ? '<p class="ex-warn">노란 칸은 영수증에서 또렷이 읽지 못했어요. 직접 확인해 주세요.</p>' : ''}
      <div class="ex-r2"><label class="big${unsure('amount')}">총액 <small>팁 포함</small><input name="amount" inputmode="decimal" autocomplete="off" value="${esc(cur.amount)}" placeholder="0.00"></label>
        <label class="${unsure('cur')}">통화<select name="cur">${curs.map(c => `<option value="${esc(c[0])}" ${c[0] === cur.cur ? 'selected' : ''}>${esc(c[1])}</option>`).join('')}</select></label></div>
      <div class="ex-tip"><span>팁이 빠졌다면</span>${[15, 18, 20].map(p => `<button type="button" data-tip="${p}">+${p}%</button>`).join('')}<input name="tip" inputmode="decimal" autocomplete="off" value="${esc(cur.tip)}" placeholder="포함된 팁" aria-label="포함된 팁"></div>
      <div class="ex-krw"><label>원화<input name="krw" inputmode="numeric" autocomplete="off"></label><p id="exFx"></p></div>
      <div class="ex-r2"><label class="${unsure('date')}">날짜<input type="date" name="date" value="${esc(cur.date)}"></label><label class="${unsure('merchant')}">상호<input name="merchant" maxlength="80" autocomplete="off" value="${esc(cur.merchant)}" placeholder="예: In-N-Out Burger"></label></div>
      <div class="ex-l">분류<div class="ex-ch" data-g="cat">${CATS.map(c => `<button type="button" data-v="${c[0]}" class="${c[0] === cur.cat ? 'on' : ''}">${c[1]} ${c[0]}</button>`).join('')}</div></div>
      <div class="ex-l">결제수단<div class="ex-ch" data-g="pay">${PAYS.map(c => `<button type="button" data-v="${c[0]}" class="${c[0] === cur.pay ? 'on' : ''}">${c[1]} ${c[0]}</button>`).join('')}</div></div>
      <div class="ex-l">결제한 사람<div class="ex-ch" data-g="payer">${names.map(n => `<button type="button" data-v="${esc(n)}" class="${n === cur.payer ? 'on' : ''}">${esc(n)}</button>`).join('')}</div></div>
      <div class="ex-l">함께 나눌 사람 <small>밥값처럼 나눠 낼 때만 골라요 · 낸 사람도 포함</small><div class="ex-ch" data-g="split"><button type="button" data-all>전체</button>${names.map(n => `<button type="button" data-v="${esc(n)}" class="${sp.includes(n) ? 'on' : ''}">${esc(n)}</button>`).join('')}</div><p id="exPer"></p></div>
      <label>메모<input name="memo" maxlength="300" autocomplete="off" value="${esc(cur.memo)}" placeholder="예: 팀 점심 4명"></label>
      <div class="ex-fb">${own ? '<button type="button" class="exdel" data-del>지우기</button>' : ''}<button type="submit" class="btn-main">${cur.state !== '확인됨' && !isNew ? '확인하고 저장' : '저장'}</button></div></form>`;
    $('#exEdit').classList.add('show'); $('#exEdit').scrollTop = 0; document.body.classList.add('ex-editing');
    // 이미 저장한 원화가 그날 환율과 다르면 직접 고친 값이므로 지켜요
    if (num(cur.krw)) { manual = true; inp('krw').value = Math.round(num(cur.krw)).toLocaleString('ko-KR');
      const s = seq; getRate(cur.cur, cur.date).then(r => { if (s === seq && r && Math.abs(Math.round(num(cur.amount) * r.r) - num(cur.krw)) <= 2) { manual = false; calc(); } else if (s === seq) calc(); }); }
    calc();
  }
  const inp = (n) => $(`#exEdit [name=${n}]`);
  const pick = (g) => [...document.querySelectorAll(`#exEdit [data-g=${g}] .on[data-v]`)].map(b => b.dataset.v);
  function per() { const n = pick('split').length, k = num(inp('krw').value); $('#exPer').textContent = n && k ? `${n}명 · 한 사람당 ${won(k / n)}` : ''; }
  async function calc() {
    const s = seq, a = num(inp('amount').value), c = inp('cur').value, d = inp('date').value, note = $('#exFx');
    if (manual) { const k = num(inp('krw').value); note.innerHTML = a && k ? `직접 입력한 금액 · 1 ${esc(c)} = ${(k / a).toLocaleString('ko-KR', { maximumFractionDigits: 2 })}원 <button type="button" data-auto>그날 환율로</button>` : ''; return per(); }
    if (!rateNow(c, d)) note.textContent = '그날 환율을 불러오는 중…';
    const r = await getRate(c, d);
    if (s !== seq || manual || !note.isConnected || inp('cur').value !== c || inp('date').value !== d) return;
    if (!r) { note.textContent = '환율을 불러오지 못했어요. 원화를 직접 적어도 돼요.'; return per(); }
    const a2 = num(inp('amount').value);
    inp('krw').value = a2 ? Math.round(a2 * r.r).toLocaleString('ko-KR') : '';
    note.textContent = c === 'KRW' ? '' : `${r.d.slice(5).replace('-', '/')} 환율 1 ${c} = ${r.r.toLocaleString('ko-KR', { maximumFractionDigits: 2 })}원${r.est ? ' (가장 가까운 날)' : ''} · 카드 청구액으로 고쳐도 돼요`;
    per();
  }
  async function save() {
    const a = num(inp('amount').value), d = inp('date').value;
    if (!(a > 0)) { inp('amount').focus(); return S.toast('금액을 입력해 주세요'); }
    if (!d) { inp('date').focus(); return S.toast('날짜를 골라 주세요'); }
    if (!pick('payer').length) return S.toast('결제한 사람을 골라 주세요');
    const s = seq, btn = $('#exEdit [type=submit]'); btn.disabled = true;
    if (!manual) await getRate(inp('cur').value, d).then(calc);
    if (s !== seq) return;
    const k = num(inp('krw').value), now = new Date().toISOString();
    const x = { ...cur, date: d, merchant: inp('merchant').value.trim(), cat: pick('cat')[0] || '기타', cur: inp('cur').value, amount: String(a), tip: num(inp('tip').value) ? String(num(inp('tip').value)) : '', rate: k ? String(Math.round(k / a * 10000) / 10000) : '', krw: k ? String(Math.round(k)) : '', payer: pick('payer')[0], pay: pick('pay')[0] || '개인카드', split: pick('split').join(','), memo: inp('memo').value.trim(), state: '확인됨', mod: now };
    if (!manual) { const r = rateNow(x.cur, d); if (r) x.rate = String(r.r); }
    delete x.isNew; delete x.base;
    const r = await S.call({ action: 'exp', name: S.getName(), exp: x }, 40000);
    if (s !== seq) return;
    if (!r || !r.ok) { btn.disabled = false; return S.toast('저장하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요'); }
    S.store.set('qa_pay', x.pay); S.store.set('qa_cur', x.cur);
    closeEdit(); upsert(x); S.toast('저장했어요 ✅');
  }
  async function del(btn) {
    if (!btn.dataset.sure) { btn.dataset.sure = 1; btn.textContent = '한 번 더 누르면 지워요'; setTimeout(() => { if (btn.isConnected) { delete btn.dataset.sure; btn.textContent = '지우기'; } }, 4000); return; }
    btn.disabled = true; const id = cur.id, r = await S.call({ action: 'expdel', id, name: S.getName() }, 40000);
    if (!r || !r.ok) { btn.disabled = false; return S.toast('지우지 못했어요. 잠시 뒤 다시 시도해 주세요'); }
    overlay.set(id, { x: null, t: Date.now() }); rows = rows.filter(x => x.id !== id); closeEdit(); paint(); S.toast('지웠어요');
  }
  const closeEdit = () => { seq++; document.body.classList.remove('ex-editing'); const e = $('#exEdit'); if (e) { e.classList.remove('show'); e.innerHTML = ''; } };

  function build() {
    const root = $('#expense');
    root.innerHTML = `<div class="ex-col">
      <header class="feed-top"><div class="brand-kicker">KMU AHEAD 2027 · 경비/정산</div>
        <h1>경비 · 영수증 <span>Expenses &amp; receipts</span></h1>
        <p class="feed-sub">영수증을 찍으면 날짜·금액·통화를 읽어서 그날 환율로 계산해요.<br><span>링크를 아는 사람은 내역과 영수증을 볼 수 있어요. 카드번호 전체나 서명이 보이면 가리고 찍어 주세요.</span></p>
        <div class="feed-meta"><div class="live"><i></i><b id="exLive">불러오는 중 · Loading</b></div><button class="me-chip" id="exMe" type="button"></button></div></header>
      <div class="ex-add"><button type="button" class="hot" data-cam>📷<b>영수증 찍기</b></button><button type="button" data-file>🖼️<b>사진·PDF 올리기</b></button><button type="button" data-new>✍️<b>직접 입력</b></button></div>
      <div class="feed-bar ex-bar"><div class="chips" id="exTabs"><button data-v="list">내역</button><button data-v="stat">통계</button><button data-v="settle">정산</button></div><select id="exWho" aria-label="결제한 사람"></select></div>
      <div id="exBody"></div>
      <input type="file" id="exCam" accept="image/*" capture="environment" hidden aria-label="영수증 촬영"><input type="file" id="exFile" accept="image/*,application/pdf" multiple hidden aria-label="영수증 파일"></div>
      <div class="ex-total" id="exTotal" aria-live="polite"></div>
      <div class="ex-edit" id="exEdit" role="dialog" aria-modal="true"></div><div id="exPrint"></div>`;
    const me = () => { const n = S.getName(); $('#exMe').innerHTML = n ? `나 <b>${esc(n)}</b> <i>✎</i>` : '이름 정하기 <i>✎</i>'; };
    root.addEventListener('click', async (e) => {
      const t = e.target, h = (s) => t.closest(s); let b;
      if (h('[data-cam]') || h('[data-file]')) { const box = h('[data-cam]') ? '#exCam' : '#exFile'; if (!S.getName() && !(await S.askName())) return; return $(box).click(); }
      if (h('[data-new]')) { if (!(await S.ensureName())) return; return openEdit(null); }
      if (h('#exMe')) return S.askName();
      if ((b = h('#exTabs button'))) { view = b.dataset.v; return paint(); }
      if ((b = h('[data-edit]'))) { if (!(await S.ensureName())) return; const x = rows.find(y => y.id === b.dataset.edit); return x && openEdit(x); }
      if ((b = h('[data-retry]'))) { const q = queue.find(x => x.id === b.dataset.retry); if (q) { q.stop = false; q.wait = 0; q.tries = 0; flush(q.id); } return; }
      if ((b = h('[data-drop]'))) { const id = b.dataset.drop; queue = queue.filter(x => x.id !== id); await dbDo('readwrite', st => st.delete(id)); return paint(); }
      if (h('[data-csv]')) return csv(); if (h('[data-copy]')) return copyTable(); if (h('[data-print]')) return printDoc();
      if (h('[data-close]') || t === $('#exEdit')) return closeEdit();
      if ((b = h('[data-del]'))) return del(b);
      if (h('[data-auto]')) { manual = false; return calc(); }
      if ((b = h('[data-tip]'))) { const old = num(inp('tip').value), tot = num(inp('amount').value); cur.base ??= tot - old; if (!(cur.base > 0)) return; const tip = Math.round(cur.base * b.dataset.tip) / 100; inp('tip').value = tip.toFixed(2); inp('amount').value = (cur.base + tip).toFixed(2); manual = false; return calc(); }
      if ((b = h('.ex-ch button'))) {
        const g = b.parentElement;
        if (g.dataset.g !== 'split') { g.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); return; }
        const all = [...g.querySelectorAll('[data-v]')];
        if ('all' in b.dataset) { const on = !all.every(x => x.classList.contains('on')); all.forEach(x => x.classList.toggle('on', on)); } else b.classList.toggle('on');
        per();
      }
    });
    root.addEventListener('submit', (e) => { e.preventDefault(); save(); });
    root.addEventListener('input', (e) => {
      const n = e.target.name; if (!n || !e.target.closest('#exEdit')) return;
      if (n === 'krw') { manual = !!num(e.target.value); return calc(); }
      if (n === 'amount') delete cur.base;
      if (['amount', 'cur', 'date'].includes(n)) { manual = false; calc(); }
    });
    $('#exWho').addEventListener('change', (e) => { who = e.target.value; paint(); });
    $('#exCam').addEventListener('change', (e) => { const f = [...e.target.files]; e.target.value = ''; if (f.length) addFiles(f, true); });
    $('#exFile').addEventListener('change', (e) => { const f = [...e.target.files]; e.target.value = ''; if (f.length) addFiles(f, false); });
    addEventListener('online', () => { queue.forEach(q => { q.wait = 0; }); if (queue.length) flush(); });
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && active) closeEdit(); });
    S.onName(me); me();
    dbDo('readonly', st => st.getAll()).then(a => { if (a && a.length) { const have = new Set(queue.map(q => q.id)); queue = a.filter(q => !have.has(q.id)).concat(queue); paint(); flush(); } });
  }
  function enter() {
    document.body.classList.add('mode-expense'); active = true;
    if (!built) { build(); built = true; paint(); }
    load(); if (queue.length) flush();
    clearInterval(timer); timer = setInterval(() => { if (!document.hidden) load(); }, POLL_MS);
  }
  function exit() { document.body.classList.remove('mode-expense'); active = false; clearInterval(timer); closeEdit(); }
  window.QEXPENSE = { enter, exit };
})();
